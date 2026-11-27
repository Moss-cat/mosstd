/* =========================================================
   HEXWAR · 联机层（PeerJS P2P，房主权威）
   ========================================================= */
(function (HW) {
  'use strict';

  const C = HW.C;
  const G = HW.G;
  const U = function () { return HW.UI; };

  const Net = { peer: null, host: false, conns: {}, conn: null, code: '', ready: false };

  /* ---------------- 工具 ---------------- */
  function cleanName(n) {
    const s = String(n == null ? '' : n).trim().slice(0, 8);
    return s || '指挥官';
  }
  function validRace(r) { return C.RACE_BY_ID[r] ? r : C.RACES[0].id; }
  function randCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }
  function ensureName() {
    const val = String(G.name || '').trim();
    if (!val) { U().toast('先给自己起个名字'); const el = document.getElementById('pname'); if (el) el.focus(); return false; }
    return true;
  }
  function sendTo(id, msg) {
    const c = Net.conns[id];
    if (!c || !c.open) return;
    try { c.send(msg); } catch (e) { /* 忽略 */ }
  }

  /* ---------------- 大厅 ---------------- */
  function newLobby(name) {
    return {
      code: '', teamMode: 'ffa',
      players: [{ id: 'host', name: name, race: G.race, team: 0, ready: false, connected: true, host: true }]
    };
  }

  function broadcastLobby() {
    if (!G.lobby) return;
    Object.keys(Net.conns).forEach(function (id) {
      const c = Net.conns[id];
      if (!c || !c.open) return;
      if (!G.lobby.players.some(function (p) { return p.id === id; })) return;
      try { c.send({ t: 'lobby', lobby: G.lobby, you: id }); } catch (e) { /* 忽略 */ }
    });
    U().renderLobby();
  }

  function hostAddGuest(conn, msg) {
    if (!G.lobby || G.state) return;
    const id = conn.peer;
    if (!G.lobby.players.some(function (p) { return p.id === id; })) {
      if (G.lobby.players.length >= 4) {
        try { conn.send({ t: 'deny', reason: '房间已满（最多 4 人）' }); } catch (e) { /* 忽略 */ }
        setTimeout(function () { try { conn.close(); } catch (e) { /* 忽略 */ } }, 400);
        return;
      }
      const idx = G.lobby.players.length;
      G.lobby.players.push({
        id: id, name: cleanName(msg.name), race: validRace(msg.race),
        team: G.lobby.teamMode === 'team' ? idx % 2 : idx,
        ready: false, connected: true
      });
      Net.conns[id] = conn;
    }
    broadcastLobby();
  }

  function hostOnData(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (G.state) {
      if (msg.t === 'hello') return;
      hostGameCmd(conn.peer, msg);
      return;
    }
    if (!G.lobby) return;
    if (msg.t === 'hello') { hostAddGuest(conn, msg); return; }
    const seat = G.lobby.players.find(function (p) { return p.id === conn.peer; });
    if (!seat) return;
    if (msg.t === 'race') { seat.race = validRace(msg.race); broadcastLobby(); }
    else if (msg.t === 'ready') { seat.ready = !!msg.v; broadcastLobby(); }
    else if (msg.t === 'team' && G.lobby.teamMode === 'team') {
      seat.team = msg.team === 1 ? 1 : 0;
      broadcastLobby();
    }
  }

  function hostConnClose(conn) {
    const id = conn.peer;
    delete Net.conns[id];
    if (G.state) {
      const p = C.playerById(G.state, id);
      if (p && p.connected) {
        p.connected = false;
        p.ready = false;
        G.state.log.push(p.name + ' 断开连接，军队留在原地');
        broadcastState();
        U().renderAll();
      }
      return;
    }
    if (G.lobby) {
      const idx = G.lobby.players.findIndex(function (p) { return p.id === id; });
      if (idx >= 0) G.lobby.players.splice(idx, 1);
      broadcastLobby();
    }
  }

  /* ---------------- 创建房间 ---------------- */
  function createRoom() {
    if (!ensureName()) return;
    resetNet();
    G.mode = 'host';
    G.myId = 'host';
    startHostPeer(0);
  }

  function startHostPeer(attempt) {
    const code = randCode();
    const peer = new Peer('hexwar-' + code, { debug: 0 });
    Net.peer = peer;
    Net.host = true;
    Net.code = code;
    U().setNetState('正在创建房间…');
    peer.on('open', function () {
      if (peer !== Net.peer) return;
      Net.ready = true;
      G.roomCode = code;
      G.lobby = newLobby(G.name);
      G.lobby.code = code;
      U().setNetState('房间已就绪，等待玩家');
      U().showRoom();
      U().renderLobby();
    });
    peer.on('connection', function (conn) {
      conn.on('data', function (d) { hostOnData(conn, d); });
      conn.on('close', function () { hostConnClose(conn); });
      conn.on('error', function () { /* 忽略 */ });
    });
    peer.on('error', function (err) {
      if (err && err.type === 'unavailable-id' && attempt < 3) {
        try { peer.destroy(); } catch (e) { /* 忽略 */ }
        startHostPeer(attempt + 1);
        return;
      }
      U().setNetState('联机服务异常：' + ((err && (err.type || err.message)) || '未知错误'));
    });
    peer.on('disconnected', function () {
      if (peer !== Net.peer) return;
      U().setNetState('信令服务器断开，正在重连…');
      try { peer.reconnect(); } catch (e) { /* 忽略 */ }
    });
  }

  /* ---------------- 加入房间 ---------------- */
  function joinRoom(code) {
    if (!ensureName()) return;
    code = String(code || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) { U().toast('请输入 4 位房间码'); return; }
    resetNet();
    G.mode = 'guest';
    G.roomCode = code;
    G.lobby = null;
    const peer = new Peer({ debug: 0 });
    Net.peer = peer;
    Net.host = false;
    U().setNetState('正在连接房间 ' + code + '…');
    peer.on('open', function () {
      if (peer !== Net.peer) return;
      const conn = peer.connect('hexwar-' + code, { reliable: true });
      Net.conn = conn;
      conn.on('open', function () {
        Net.ready = true;
        try { conn.send({ t: 'hello', name: G.name, race: G.race }); } catch (e) { /* 忽略 */ }
        U().setNetState('已连接，等待房主');
      });
      conn.on('data', function (d) { guestOnData(d); });
      conn.on('close', function () {
        if (G.mode !== 'guest') return;
        U().toast('与房主的连接已断开');
        setTimeout(function () { location.reload(); }, 1300);
      });
      conn.on('error', function () { /* 忽略 */ });
    });
    peer.on('error', function (err) {
      if (err && err.type === 'peer-unavailable') {
        U().toast('房间不存在或已关闭');
        U().setNetState('加入失败');
        resetNet();
        G.mode = null;
      } else {
        U().setNetState('连接异常：' + ((err && (err.type || err.message)) || '未知错误'));
      }
    });
    setTimeout(function () {
      if (!Net.ready && G.mode === 'guest') {
        U().toast('连接超时，请检查房间码或网络');
        U().setNetState('连接超时');
      }
    }, 9000);
  }

  function guestOnData(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'lobby') {
      G.lobby = msg.lobby;
      G.myId = msg.you;
      G.roomCode = msg.lobby.code;
      U().showRoom();
      U().renderLobby();
      U().setNetState('已加入房间 ' + msg.lobby.code);
      return;
    }
    if (msg.t === 'deny') {
      U().toast(msg.reason || '无法加入房间');
      U().setNetState('加入被拒绝');
      return;
    }
    if (msg.t === 'start') {
      G.state = msg.state;
      G.myId = msg.you;
      G.mode = 'guest';
      U().enterGame();
      U().setNetState('对局进行中');
      return;
    }
    if (msg.t === 'state') {
      G.state = msg.state;
      if (msg.state && msg.state.you) G.myId = msg.state.you;
      U().renderAll();
      return;
    }
    if (msg.t === 'toast') U().toast(msg.msg || '');
  }

  /* ---------------- 开战 ---------------- */
  function startHostGame() {
    if (G.mode !== 'host' || !G.lobby) return;
    const seats = G.lobby.players.filter(function (p) { return p.connected; });
    if (seats.length < 2) { U().toast('至少需要 2 名玩家'); return; }
    if (!seats.every(function (p) { return p.ready; })) { U().toast('还有玩家没有准备'); return; }
    if (G.lobby.teamMode === 'team') {
      const a = seats.filter(function (p) { return p.team === 0; }).length;
      const b = seats.filter(function (p) { return p.team === 1; }).length;
      if (a !== b) { U().toast('2v2 需要两队人数相同，点队伍标记可换队'); return; }
    }
    const st = C.createGame(seats.map(function (p) {
      return { id: p.id, name: p.name, race: p.race, team: p.team };
    }), { teamMode: G.lobby.teamMode });
    st.you = 'host';
    G.state = st;
    G.mode = 'host';
    G.myId = 'host';
    G.roomCode = G.lobby.code;
    Object.keys(Net.conns).forEach(function (id) {
      if (!seats.some(function (p) { return p.id === id; })) return;
      const copy = JSON.parse(JSON.stringify(st));
      copy.you = id;
      sendTo(id, { t: 'start', state: copy, you: id });
    });
    U().enterGame();
    startClock();
    broadcastState();
    U().renderAll();
  }

  function startSolo() {
    if (!ensureName()) return;
    resetNet();
    G.mode = 'solo';
    G.myId = 'host';
    const aiRace = C.RACES[Math.floor(Math.random() * C.RACES.length)].id;
    const seats = [
      { id: 'host', name: G.name, race: G.race, team: 0 },
      { id: 'ai', name: '铁砧 AI', race: aiRace, team: 1 }
    ];
    G.state = C.createGame(seats, { teamMode: 'ffa' });
    G.state.you = 'host';
    G.state.players[1].connected = true;
    U().setNetState('单机练习');
    U().enterGame();
    startClock();
    scheduleAi();
    U().renderAll();
  }

  /* ---------------- 对局指令 ---------------- */
  function hostGameCmd(pid, msg) {
    const st = G.state;
    if (!st) return;
    const err = C.applyCmd(st, pid, msg);
    if (err) {
      sendTo(pid, { t: 'toast', msg: err });
      return;
    }
    broadcastState();
    U().renderAll();
  }

  function sendCmd(cmd) {
    if (G.mode === 'guest') {
      if (Net.conn && Net.conn.open) Net.conn.send(cmd);
      else U().toast('连接已断开');
      return;
    }
    const st = G.state;
    if (!st) return;
    const err = C.applyCmd(st, G.myId, cmd);
    if (err) { U().toast(err); return; }
    U().renderAll();
    broadcastState();
  }

  function broadcastState() {
    const st = G.state;
    if (G.mode !== 'host' || !st) return;
    Object.keys(Net.conns).forEach(function (id) {
      const c = Net.conns[id];
      if (!c || !c.open) return;
      const copy = Object.assign({}, st);
      copy.you = id;
      try { c.send({ t: 'state', state: copy }); } catch (e) { /* 忽略 */ }
    });
  }

  /* ---------------- 时钟 ---------------- */
  function startClock() {
    stopClock();
    G.lastSec = -1;
    G.readyAt = 0;
    G.clock = setInterval(function () {
      const st = G.state;
      if (!st) return;
      if (st.phase !== 'plan') return;
      st.timeLeft = Math.max(0, Math.ceil((st.endsAt - Date.now()) / 1000));
      if (st.timeLeft !== G.lastSec) {
        G.lastSec = st.timeLeft;
        U().renderTop();
        broadcastState();
      }
      if (st.timeLeft <= 0) { beginResolve(); return; }
      const actors = st.players.filter(function (p) { return p.alive && p.connected; });
      if (actors.length && actors.every(function (p) { return p.ready; })) {
        if (!G.readyAt) G.readyAt = Date.now();
        else if (Date.now() - G.readyAt > 500) beginResolve();
      } else {
        G.readyAt = 0;
      }
    }, 250);
  }

  function stopClock() {
    if (G.clock) clearInterval(G.clock);
    G.clock = null;
  }

  function beginResolve() {
    const st = G.state;
    if (!st || st.phase !== 'plan') return;
    st.phase = 'resolve';
    G.readyAt = 0;
    broadcastState();
    U().renderAll();
    const target = st;
    setTimeout(function () {
      if (G.state !== target) return;
      C.resolveRound(target);
      broadcastState();
      U().renderAll();
      if (target.phase === 'plan') scheduleAi();
    }, 1000);
  }

  function scheduleAi() {
    if (G.mode !== 'solo') return;
    clearTimeout(G.aiTimer);
    G.aiTimer = setTimeout(function () {
      const st = G.state;
      if (!st || st.phase !== 'plan') return;
      const ai = st.players.find(function (p) { return p.id === 'ai'; });
      if (ai && ai.alive) {
        C.aiTakeTurn(st, 'ai');
        U().renderAll();
        broadcastState();
      }
    }, 900);
  }

  /* ---------------- 设置与退出 ---------------- */
  function resetNet() {
    stopClock();
    clearTimeout(G.aiTimer);
    G.aiTimer = null;
    G.state = null;
    G.lobby = null;
    G.you = null;
    Object.keys(Net.conns).forEach(function (id) {
      try { Net.conns[id].close(); } catch (e) { /* 忽略 */ }
    });
    Net.conns = {};
    if (Net.conn) { try { Net.conn.close(); } catch (e) { /* 忽略 */ } }
    Net.conn = null;
    if (Net.peer) { const p = Net.peer; Net.peer = null; try { p.destroy(); } catch (e) { /* 忽略 */ } }
    Net.ready = false;
  }

  function selectRace(id) {
    if (!C.RACE_BY_ID[id]) return;
    G.race = id;
    try { localStorage.setItem('hexwar_race', id); } catch (e) { /* 忽略 */ }
    if (G.lobby) {
      if (G.mode === 'host') {
        const me = G.lobby.players.find(function (p) { return p.id === 'host'; });
        if (me) me.race = id;
        broadcastLobby();
      } else if (G.mode === 'guest' && Net.conn && Net.conn.open) {
        Net.conn.send({ t: 'race', race: id });
      }
    }
    U().renderLobby();
  }

  function setMode(mode) {
    if (G.mode !== 'host' || !G.lobby || G.state) return;
    G.lobby.teamMode = mode === 'team' ? 'team' : 'ffa';
    G.lobby.players.forEach(function (p, i) {
      p.team = G.lobby.teamMode === 'team' ? i % 2 : i;
    });
    broadcastLobby();
  }

  function toggleTeam(id) {
    if (G.mode !== 'host' || !G.lobby || G.lobby.teamMode !== 'team' || G.state) return;
    const p = G.lobby.players.find(function (x) { return x.id === id; });
    if (!p) return;
    p.team = p.team === 0 ? 1 : 0;
    broadcastLobby();
  }

  function toggleLobbyReady() {
    if (!G.lobby) return;
    if (G.mode === 'host') {
      const me = G.lobby.players.find(function (p) { return p.id === 'host'; });
      if (me) me.ready = !me.ready;
      broadcastLobby();
    } else if (G.mode === 'guest' && Net.conn && Net.conn.open) {
      const me = G.lobby.players.find(function (p) { return p.id === G.myId; });
      Net.conn.send({ t: 'ready', v: me ? !me.ready : true });
    }
  }

  function toggleGameReady() {
    const st = G.state;
    if (!st || st.phase !== 'plan') { U().toast('当前不是规划阶段'); return; }
    const me = C.playerById(st, G.myId);
    if (!me || !me.alive) return;
    sendCmd({ t: 'ready', v: !me.ready });
  }

  function leave() {
    const ok = window.confirm('确定退出对局并返回大厅？');
    if (!ok) return;
    location.reload();
  }

  HW.NET = {
    createRoom: createRoom, joinRoom: joinRoom, startHostGame: startHostGame,
    startSolo: startSolo, sendCmd: sendCmd, broadcastState: broadcastState,
    selectRace: selectRace, setMode: setMode, toggleTeam: toggleTeam,
    toggleLobbyReady: toggleLobbyReady, toggleGameReady: toggleGameReady,
    leave: leave, resetNet: resetNet,
    info: function () {
      return {
        mode: G.mode, code: Net.code, ready: Net.ready,
        guests: Object.keys(Net.conns).length
      };
    }
  };
})(window.HW = window.HW || {});

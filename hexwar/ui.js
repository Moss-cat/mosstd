/* =========================================================
   HEXWAR · 界面：大厅、侧栏、战报、结算
   ========================================================= */
(function (HW) {
  'use strict';

  const C = HW.C;
  const G = HW.G;

  let el = {};
  let toastTimer = 0;

  const esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  const sfx = function (name, vol) {
    try { if (window.SFX && SFX.play) SFX.play(name, vol == null ? .3 : vol); } catch (e) { /* 忽略 */ }
  };

  function toast(msg) {
    if (!el.toast || !msg) return;
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('show'); }, 2200);
  }

  function setNetState(text) {
    if (el.netState) el.netState.textContent = text || '';
  }

  function syncName() {
    if (!el.pname) return;
    G.name = el.pname.value.trim().slice(0, 8);
    try { localStorage.setItem('hexwar_name', G.name); } catch (e) { /* 忽略 */ }
  }

  /* ---------------- 种族卡 ---------------- */
  function buildRaces() {
    el.races.innerHTML = C.RACES.map(function (r) {
      return '<button class="race-card" data-race="' + r.id + '" style="--c:' + r.color + '">' +
        '<span class="rc-glyph">' + r.glyph + '</span>' +
        '<div><b>' + r.name + '</b><em>' + r.tag + '</em><p>' + r.desc + '</p></div>' +
        '</button>';
    }).join('');
    el.races.addEventListener('click', function (e) {
      const b = e.target.closest('.race-card');
      if (!b) return;
      HW.NET.selectRace(b.dataset.race);
      sfx('select', .2);
    });
  }

  /* ---------------- 大厅 ---------------- */
  function seatHTML(p, i, lobby) {
    const race = C.RACE_BY_ID[p.race] || C.RACES[0];
    let teamTag = '';
    if (lobby.teamMode === 'team') {
      const clickable = G.mode === 'host';
      teamTag = '<button class="s-team' + (clickable ? ' clickable' : '') + '" data-id="' + p.id + '"' +
        ' style="color:' + (p.team === 0 ? '#4cc9f0' : '#ff6b8a') + '">' +
        (p.team === 0 ? '甲队' : '乙队') + '</button>';
    }
    return '<div class="seat">' +
      '<span class="dot" style="background:' + C.SEAT_COLORS[i] + '"></span>' +
      '<span class="s-name">' + esc(p.name) + '</span>' +
      (p.id === 'host' ? '<span class="s-tag host">房主</span>' : '') +
      teamTag +
      '<span class="s-race">' + race.name + '</span>' +
      '<span class="s-tag ' + (p.ready ? 'ready' : 'wait') + '">' + (p.ready ? '已准备' : '未准备') + '</span>' +
      '</div>';
  }

  function renderLobby() {
    if (!el.lobby) return;
    const cards = el.races.querySelectorAll('.race-card');
    for (let i = 0; i < cards.length; i++) {
      cards[i].classList.toggle('on', cards[i].dataset.race === G.race);
    }
    const lobby = G.lobby;
    el.roomPanel.classList.toggle('hidden', !lobby);
    if (!lobby) {
      el.roomPanel.classList.add('hidden');
      el.entryPanel.classList.remove('hidden');
      return;
    }
    el.entryPanel.classList.add('hidden');
    el.roomCode.textContent = lobby.code || G.roomCode || '----';

    const modeBtns = el.modeRow.querySelectorAll('.mode-btn');
    for (let i = 0; i < modeBtns.length; i++) {
      modeBtns[i].classList.toggle('active', modeBtns[i].dataset.mode === lobby.teamMode);
      modeBtns[i].disabled = G.mode !== 'host';
    }

    let html = '';
    lobby.players.forEach(function (p, i) { html += seatHTML(p, i, lobby); });
    for (let i = lobby.players.length; i < 4; i++) html += '<div class="seat empty">空位 · 等待玩家</div>';
    el.seatList.innerHTML = html;

    const me = lobby.players.find(function (p) { return p.id === G.myId; });
    el.btnReadyLobby.textContent = me && me.ready ? '取消准备' : '准备';
    el.btnStart.classList.toggle('hidden', G.mode !== 'host');
    el.btnStart.disabled = !(G.mode === 'host' && lobby.players.length >= 2 && lobby.players.every(function (p) { return p.ready; }));

    let hint = '';
    if (G.mode === 'guest') {
      hint = lobby.players.every(function (p) { return p.ready; }) ? '全员已准备，等待房主开始' : '选择种族后点击准备，等待房主开战';
    } else if (lobby.players.length < 2) {
      hint = '把房间码或邀请链接发给朋友，至少 2 人开战';
    } else if (!lobby.players.every(function (p) { return p.ready; })) {
      hint = '还有玩家没有准备';
    } else {
      hint = lobby.teamMode === 'team' ? '两队人数需相同，点队伍标记可换队' : '可以开始对局了';
    }
    el.lobbyHint.textContent = hint;
  }

  function showRoom() {
    el.roomPanel.classList.remove('hidden');
    el.entryPanel.classList.add('hidden');
    el.joinRow.classList.add('hidden');
  }

  function copyCode() {
    const code = G.roomCode || (G.lobby && G.lobby.code);
    if (!code) return;
    const link = location.origin + location.pathname + '?room=' + code;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(function () {
        toast('邀请链接已复制：' + code);
      }, function () { toast('房间码：' + code); });
    } else {
      toast('房间码：' + code);
    }
  }

  /* ---------------- 画面切换 ---------------- */
  function enterGame() {
    el.lobby.classList.add('hidden');
    el.game.classList.remove('hidden');
    G.screen = 'game';
    G.selArmy = null;
    G.buildType = null;
    G.skillTarget = null;
    G.overShown = false;
    renderAll();
    setTimeout(function () { HW.RENDER.resetView(); }, 30);
    sfx('select', .25);
  }

  /* ---------------- 对局侧栏 ---------------- */
  function renderTop() {
    const st = G.state;
    if (!st) return;
    el.roundNo.textContent = '第 ' + st.round + ' 回合';
    el.phaseName.textContent = st.phase === 'plan' ? '规划阶段'
      : st.phase === 'resolve' ? '战斗结算' : '对局结束';
    updateTimer(true);
  }

  let lastTimer = '';
  function updateTimer(force) {
    const st = G.state;
    if (!st || !el.timer) return;
    let text = '--';
    let warn = false;
    if (st.phase === 'plan') {
      const sec = Math.max(0, Math.ceil((st.endsAt - Date.now()) / 1000));
      text = String(sec);
      warn = sec <= 10;
    } else if (st.phase === 'resolve') {
      text = '··';
    } else if (st.phase === 'over') {
      text = '—';
    }
    if (text !== lastTimer || force) {
      lastTimer = text;
      el.timer.textContent = text;
      el.timer.classList.toggle('warn', warn);
    }
  }

  function renderYou() {
    const st = G.state;
    const me = C.playerById(st, G.myId);
    if (!me) { el.youCard.innerHTML = '<div class="you-race">正在同步战场…</div>'; return; }
    const race = C.RACE_BY_ID[me.race] || C.RACES[0];
    el.youCard.innerHTML =
      '<div class="you-top">' +
        '<div class="you-glyph" style="background:' + race.color + '">' + race.glyph + '</div>' +
        '<div><div class="you-name">' + esc(me.name) + '</div>' +
        '<div class="you-race">' + race.name + ' · ' + race.tag + '</div></div>' +
        '<div class="you-gold">' + me.gold + '<em>黄金</em></div>' +
      '</div>' +
      '<div class="you-stats">' +
        '<span>主塔 Lv.' + me.baseLvl + '<b>' + Math.max(0, Math.round(me.base.hp)) + ' / ' + me.base.maxHp + '</b></span>' +
        '<span>军队 Lv.' + me.armyLvl + '<b>' + st.armies.filter(function (a) { return a.owner === me.id; }).length + ' / ' + C.MAX_ARMIES + '</b></span>' +
        '<span>状态<b>' + (me.alive ? (me.ready ? '已准备' : '作战中') : '已淘汰') + '</b></span>' +
      '</div>' +
      (function () {
        const b = me.buff || {};
        const tags = [];
        if (b.atk) tags.push('攻击 ' + (b.atk > 0 ? '+' : '') + Math.round(b.atk * 100) + '%');
        if (b.def) tags.push('防御 ' + (b.def > 0 ? '+' : '') + Math.round(b.def * 100) + '%');
        if (b.move) tags.push('移动 ' + (b.move > 0 ? '+' : '') + b.move);
        if (b.mine) tags.push('挖矿 +' + b.mine);
        if (b.tower) tags.push('塔伤 ' + (b.tower > 0 ? '+' : '') + Math.round(b.tower * 100) + '%');
        if (b.range) tags.push('塔程 +' + b.range);
        return tags.length ? '<div class="buff-row">' + tags.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' : '';
      })();
  }

  function renderArmies() {
    const st = G.state;
    const me = C.playerById(st, G.myId);
    if (!me) { el.armyList.innerHTML = ''; return; }
    const list = st.armies.filter(function (a) { return a.owner === me.id; });
    if (!list.length) {
      el.armyList.innerHTML = '<p class="hint">暂无军队。可以招募一支新的步兵队。</p>';
      return;
    }
    el.armyList.innerHTML = list.map(function (a) {
      const pct = Math.max(0, Math.round(a.men / a.maxMen * 100));
      const spd = C.speedOf(st, a);
      const used = C.routeLen(st, a);
      const route = a.wps.length
        ? '路线 ' + (used === Infinity ? '?' : used) + ' / ' + spd + ' 格'
        : '速度 ' + spd + ' 格 · 驻守';
      return '<button class="army' + (G.selArmy === a.id ? ' on' : '') + '" data-army="' + a.id + '">' +
        '<span class="a-dot" style="color:' + me.color + ';background:' + me.color + '"></span>' +
        '<span class="a-body"><b>' + a.men + '<i>/' + a.maxMen + '</i></b>' +
        '<span class="bar"><i style="width:' + pct + '%"></i></span>' +
        '<em>' + route + (a.slow > 0 ? ' · 减速' : '') + '</em></span>' +
        '</button>';
    }).join('');
  }

  function renderShop() {
    const st = G.state;
    const me = C.playerById(st, G.myId);
    if (!me) { el.shop.innerHTML = ''; return; }
    const canAct = st.phase === 'plan' && me.alive;
    el.shop.innerHTML = Object.keys(C.TOWER_TYPES).map(function (t) {
      const def = C.TOWER_TYPES[t];
      const cost = C.towerCost(me, t);
      return '<button class="shop-btn' + (G.buildType === t ? ' on' : '') + '" data-tower="' + t + '"' +
        (!canAct || me.gold < cost ? ' disabled' : '') + '>' +
        '<b><i style="background:' + def.color + '">' + def.glyph + '</i>' + def.name + '</b>' +
        '<span>' + cost + ' 金 · ' + def.desc + '</span>' +
        '</button>';
    }).join('');
  }

  function renderUpgrades() {
    const st = G.state;
    const me = C.playerById(st, G.myId);
    if (!me) { el.upgrades.innerHTML = ''; return; }
    const canAct = st.phase === 'plan' && me.alive;
    const bCost = C.baseUpCost(me), aCost = C.armyUpCost(me), nCost = C.armyCost(me);
    const maxArmy = st.armies.filter(function (a) { return a.owner === me.id; }).length >= C.MAX_ARMIES;
    el.upgrades.innerHTML =
      '<button class="up-btn" data-up="base"' + (!canAct || me.baseLvl >= 4 || me.gold < bCost ? ' disabled' : '') + '>' +
        '<b>升级主塔</b><em>Lv.' + me.baseLvl + '</em>' +
        '<span>' + (me.baseLvl >= 4 ? '已满级' : bCost + ' 金') + '</span></button>' +
      '<button class="up-btn" data-up="army"' + (!canAct || me.armyLvl >= 5 || me.gold < aCost ? ' disabled' : '') + '>' +
        '<b>强化军队</b><em>Lv.' + me.armyLvl + '</em>' +
        '<span>' + (me.armyLvl >= 5 ? '已满级' : aCost + ' 金') + '</span></button>' +
      '<button class="up-btn" data-up="buy"' + (!canAct || maxArmy || me.gold < nCost ? ' disabled' : '') + '>' +
        '<b>招募步兵队</b><em>+1 支</em>' +
        '<span>' + (maxArmy ? '已达上限' : nCost + ' 金') + '</span></button>';
  }

  function renderSkills() {
    const st = G.state;
    const me = C.playerById(st, G.myId);
    if (!me) { el.skills.innerHTML = ''; return; }
    const canAct = st.phase === 'plan' && me.alive;
    el.skills.innerHTML = C.skillsOf(me.race).map(function (sk) {
      const locked = me.baseLvl < sk.lvl;
      const used = (me.used || []).indexOf(sk.id) >= 0;
      const lack = me.gold < sk.cost;
      const on = G.skillTarget === sk.id;
      const dis = !canAct || locked || used || lack;
      const tag = locked ? 'Lv.' + sk.lvl + ' 解锁' : used ? '本回合已用' : sk.cost + ' 金';
      return '<button class="skill-btn' + (on ? ' on' : '') + '" data-skill="' + sk.id + '"' + (dis ? ' disabled' : '') + '>' +
        '<div class="sk-top"><b>' + esc(sk.name) + '</b><em class="sk-lv">Lv.' + sk.lvl + '</em><span>' + tag + '</span></div>' +
        '<p>' + esc(sk.desc) + '</p>' +
        (sk.target === 'tile' && !locked && !used ? '<i class="sk-target">点按后选择地块</i>' : '') +
        '</button>';
    }).join('');
  }

  function renderMini() {
    const st = G.state;
    el.playersMini.innerHTML = st.players.map(function (p) {
      const pct = Math.max(0, Math.round(p.base.hp / p.base.maxHp * 100));
      const cls = ['p-row'];
      if (!p.alive) cls.push('dead');
      if (p.ready) cls.push('ready');
      if (p.id === G.myId) cls.push('me');
      return '<div class="' + cls.join(' ') + '">' +
        '<span class="p-dot" style="background:' + p.color + '"></span>' +
        '<span class="p-name">' + esc(p.name) + (p.connected === false ? ' ⨯' : '') + '</span>' +
        '<span class="p-gold">' + p.gold + '</span>' +
        '<span class="p-hp"><i style="width:' + pct + '%;background:' + (pct > 45 ? '#7ec850' : pct > 20 ? '#ffd166' : '#ff5f7e') + '"></i></span>' +
        '</div>';
    }).join('');
  }

  function renderLog() {
    const st = G.state;
    const lines = st.log.slice(-12).reverse();
    el.log.innerHTML = lines.map(function (s) { return '<p>' + esc(s) + '</p>'; }).join('');
  }

  function renderHints() {
    const st = G.state;
    if (!st) return;
    const me = C.playerById(st, G.myId);
    let text;
    if (st.phase === 'resolve') text = '结算中：移动、交战、塔击、攻城依次进行…';
    else if (st.phase === 'over') text = '对局结束，点击返回大厅';
    else if (!me || !me.alive) text = '你已出局，正在观战';
    else if (G.skillTarget) {
      const sk = C.skillsOf(me.race).find(function (x) { return x.id === G.skillTarget; });
      text = sk ? '技能目标：点击地块释放「' + sk.name + '」 · 右键取消' : '选择技能目标';
    }
    else if (G.buildType) text = '建造 ' + C.TOWER_TYPES[G.buildType].name + '：点击主塔 4 格内的空地块 · 右键取消';
    else if (G.selArmy) {
      const a = st.armies.find(function (x) { return x.id === G.selArmy; });
      if (!a) text = '选择一支军队';
      else {
        const spd = C.speedOf(st, a);
        const used = C.routeLen(st, a);
        text = '速度 ' + spd + ' 格 · 已规划 ' + (used === Infinity ? '?' : used) + ' 格：点地块加路点 · 右键撤销';
      }
    } else text = '点击我方军队选中，按速度规划本回合路线';
    el.boardHint.textContent = text;
    el.boardHint.classList.toggle('on', !!G.buildType || !!G.selArmy || !!G.skillTarget);
  }

  function updateOver() {
    const st = G.state;
    if (!st) return;
    if (st.phase !== 'over') { el.over.classList.add('hidden'); return; }
    const winners = st.winner || [];
    const mine = winners.indexOf(G.myId) >= 0;
    el.over.classList.remove('hidden');
    el.overTitle.textContent = winners.length ? (mine ? '胜利' : '败北') : '平局';
    const names = st.players.filter(function (p) { return winners.indexOf(p.id) >= 0; }).map(function (p) { return p.name; }).join('、');
    el.overSub.textContent = names ? names + ' 摧毁了所有敌方主塔。' : '所有主塔都已倒塌。';
    if (!G.overShown) {
      G.overShown = true;
      sfx(mine ? 'win' : 'lose', .45);
    }
  }

  function renderAll() {
    if (!G.state) return;
    const ph = G.state.phase;
    if (ph !== 'plan' && G.skillTarget) G.skillTarget = null;
    if (G.lastPhase !== ph) {
      if (ph === 'resolve') sfx('alarm', .28);
      else if (ph === 'plan' && G.lastPhase === 'resolve') sfx('coin', .22);
      G.lastPhase = ph;
    }
    renderTop();
    renderYou();
    renderArmies();
    renderShop();
    renderSkills();
    renderUpgrades();
    renderMini();
    renderLog();
    renderHints();
    updateOver();
  }

  /* ---------------- 启动 ---------------- */
  function init() {
    el = {
      lobby: document.getElementById('lobby'),
      game: document.getElementById('game'),
      entryPanel: document.getElementById('entryPanel'),
      races: document.getElementById('races'),
      pname: document.getElementById('pname'),
      btnCreate: document.getElementById('btnCreate'),
      btnJoinToggle: document.getElementById('btnJoinToggle'),
      joinRow: document.getElementById('joinRow'),
      roomInput: document.getElementById('roomInput'),
      btnJoinGo: document.getElementById('btnJoinGo'),
      btnSolo: document.getElementById('btnSolo'),
      roomPanel: document.getElementById('roomPanel'),
      roomCode: document.getElementById('roomCode'),
      btnCopy: document.getElementById('btnCopy'),
      btnLeaveRoom: document.getElementById('btnLeaveRoom'),
      modeRow: document.getElementById('modeRow'),
      seatList: document.getElementById('seatList'),
      btnReadyLobby: document.getElementById('btnReadyLobby'),
      btnStart: document.getElementById('btnStart'),
      lobbyHint: document.getElementById('lobbyHint'),
      netState: document.getElementById('netState'),
      roundNo: document.getElementById('roundNo'),
      phaseName: document.getElementById('phaseName'),
      timer: document.getElementById('timer'),
      boardHint: document.getElementById('boardHint'),
      youCard: document.getElementById('youCard'),
      armyList: document.getElementById('armyList'),
      shop: document.getElementById('shop'),
      skills: document.getElementById('skills'),
      upgrades: document.getElementById('upgrades'),
      playersMini: document.getElementById('playersMini'),
      log: document.getElementById('log'),
      btnReady: document.getElementById('btnReady'),
      btnLeave: document.getElementById('btnLeave'),
      btnHome: document.getElementById('btnHome'),
      over: document.getElementById('over'),
      overTitle: document.getElementById('overTitle'),
      overSub: document.getElementById('overSub'),
      btnBack: document.getElementById('btnBack'),
      toast: document.getElementById('toast')
    };

    let savedName = '';
    let savedRace = '';
    try {
      savedName = localStorage.getItem('hexwar_name') || '';
      savedRace = localStorage.getItem('hexwar_race') || '';
    } catch (e) { /* 忽略 */ }
    G.name = savedName;
    if (C.RACE_BY_ID[savedRace]) G.race = savedRace;
    el.pname.value = G.name;
    el.pname.addEventListener('input', function () {
      syncName();
      try { localStorage.setItem('hexwar_race', G.race); } catch (e) { /* 忽略 */ }
    });

    buildRaces();

    el.btnCreate.addEventListener('click', function () { syncName(); HW.NET.createRoom(); });
    el.btnJoinToggle.addEventListener('click', function () {
      el.joinRow.classList.toggle('hidden');
      if (!el.joinRow.classList.contains('hidden')) el.roomInput.focus();
    });
    el.btnJoinGo.addEventListener('click', function () { syncName(); HW.NET.joinRoom(el.roomInput.value); });
    el.roomInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { syncName(); HW.NET.joinRoom(el.roomInput.value); } });
    el.roomInput.addEventListener('input', function () {
      el.roomInput.value = el.roomInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    });
    el.btnSolo.addEventListener('click', function () { syncName(); HW.NET.startSolo(); });
    el.btnCopy.addEventListener('click', copyCode);
    el.btnLeaveRoom.addEventListener('click', function () {
      if (window.confirm('确定离开房间？')) location.reload();
    });

    el.modeRow.addEventListener('click', function (e) {
      const b = e.target.closest('.mode-btn');
      if (!b || b.disabled) return;
      if (G.mode !== 'host') { toast('只有房主可以切换模式'); return; }
      HW.NET.setMode(b.dataset.mode);
    });

    el.seatList.addEventListener('click', function (e) {
      const t = e.target.closest('.s-team.clickable');
      if (!t) return;
      HW.NET.toggleTeam(t.dataset.id);
    });

    el.btnReadyLobby.addEventListener('click', function () { HW.NET.toggleLobbyReady(); });
    el.btnStart.addEventListener('click', function () { HW.NET.startHostGame(); });

    el.btnReady.addEventListener('click', function () { HW.NET.toggleGameReady(); });
    el.btnLeave.addEventListener('click', function () { HW.NET.leave(); });
    if (el.btnHome) el.btnHome.addEventListener('click', function () { HW.RENDER.resetView(); });
    el.btnBack.addEventListener('click', function () { location.reload(); });

    el.armyList.addEventListener('click', function (e) {
      const b = e.target.closest('.army');
      if (!b) return;
      G.selArmy = G.selArmy === b.dataset.army ? null : b.dataset.army;
      G.buildType = null;
      G.skillTarget = null;
      renderArmies();
      renderShop();
      renderSkills();
      renderHints();
      sfx('select', .2);
    });

    el.shop.addEventListener('click', function (e) {
      const b = e.target.closest('.shop-btn');
      if (!b || b.disabled) return;
      const t = b.dataset.tower;
      G.buildType = G.buildType === t ? null : t;
      G.selArmy = null;
      G.skillTarget = null;
      renderArmies();
      renderShop();
      renderSkills();
      renderHints();
      sfx('click', .2);
    });

    el.skills.addEventListener('click', function (e) {
      const b = e.target.closest('.skill-btn');
      if (!b || b.disabled) return;
      const st = G.state;
      const me = C.playerById(st, G.myId);
      if (!me) return;
      const sk = C.skillsOf(me.race).find(function (x) { return x.id === b.dataset.skill; });
      if (!sk) return;
      if (sk.target === 'tile') {
        G.skillTarget = G.skillTarget === sk.id ? null : sk.id;
        G.buildType = null;
        G.selArmy = null;
        renderArmies();
        renderShop();
        renderSkills();
        renderHints();
        sfx('click', .2);
        if (G.skillTarget) toast('点击地块释放「' + sk.name + '」，右键取消');
        return;
      }
      HW.NET.sendCmd({ t: 'skill', id: sk.id });
      sfx('select', .3);
    });

    el.upgrades.addEventListener('click', function (e) {
      const b = e.target.closest('[data-up]');
      if (!b || b.disabled) return;
      const what = b.dataset.up;
      HW.NET.sendCmd(what === 'buy' ? { t: 'buy' } : { t: 'upgrade', what: what });
      sfx('buy', .25);
    });

    try {
      const params = new URLSearchParams(location.search);
      const room = (params.get('room') || '').toUpperCase();
      if (/^[A-Z0-9]{4}$/.test(room)) {
        el.joinRow.classList.remove('hidden');
        el.roomInput.value = room;
      }
    } catch (e) { /* 忽略 */ }

    HW.RENDER.init();
    renderLobby();
    HW.RENDER.layout();
    requestAnimationFrame(HW.RENDER.loop);
  }

  HW.UI = {
    init: init,
    renderLobby: renderLobby,
    showRoom: showRoom,
    renderAll: renderAll,
    renderTop: renderTop,
    renderArmies: renderArmies,
    renderShop: renderShop,
    renderSkills: renderSkills,
    renderHints: renderHints,
    updateTimer: updateTimer,
    enterGame: enterGame,
    setNetState: setNetState,
    toast: toast,
    sfx: sfx
  };
})(window.HW = window.HW || {});

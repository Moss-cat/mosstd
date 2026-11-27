/* =========================================================
   像素音效 + 背景音乐：三个页面共用
   用法：SFX.play('click')，SFX.toggle() 切换音效
        SFX.music(true/false) 开关背景音乐
   ========================================================= */
(function () {
  var NAMES = ['click', 'click2', 'hover', 'select', 'plant', 'fuse', 'merge', 'sun', 'coin', 'buy', 'sell',
    'shoot', 'shoot2', 'laser', 'freeze', 'hit', 'pop', 'boom', 'boom2', 'thunder', 'zombie', 'bite',
    'alarm', 'heal', 'boss', 'levelup', 'wave', 'whoosh', 'win', 'lose', 'error'];
  var script = document.currentScript;
  var base = script ? new URL('sfx/', script.src).href : 'assets/sfx/';
  var pool = {};
  var muted = false;
  var musicMuted = false;
  try {
    muted = localStorage.getItem('mosstd_sfx') === 'off';
    musicMuted = localStorage.getItem('mosstd_bgm') === 'off';
  } catch (e) { /* 忽略 */ }

  NAMES.forEach(function (n) { pool[n] = null; });

  /* 首次播放时才加载，避免开局几十个音频同时请求触发平台限流 */
  function source(name) {
    if (!pool[name]) {
      var a = new Audio(base + name + '.wav');
      a.preload = 'auto';
      pool[name] = a;
    }
    return pool[name];
  }

  function play(name, vol, rate) {
    if (muted) return;
    if (!Object.prototype.hasOwnProperty.call(pool, name)) return;
    var src = source(name);
    if (!src) return;
    try {
      var a = src.cloneNode();
      a.volume = vol == null ? .45 : vol;
      if (rate) a.playbackRate = rate;
      var p = a.play();
      if (p && p.catch) p.catch(function () { /* 自动播放限制 */ });
    } catch (e) { /* 忽略 */ }
  }

  /* ---------------- 背景音乐 ---------------- */
  var TRACKS = { home: 'bgm_home', trees: 'bgm_trees', chip: 'bgm_chip' };
  var music = { el: null, started: false, vol: .16 };

  function pageKey() {
    var p = location.pathname.replace(/\\/g, '/');
    if (/\/trees\//.test(p)) return 'trees';
    if (/\/chiptd\//.test(p)) return 'chip';
    if (/\/hexwar\//.test(p)) return 'chip';
    return 'home';
  }

  function musicEl() {
    if (music.el) return music.el;
    var key = pageKey();
    var a = new Audio(base + (TRACKS[key] || TRACKS.home) + '.wav');
    a.loop = true;
    a.preload = 'auto';
    a.volume = music.vol;
    music.el = a;
    return a;
  }

  function startMusic() {
    if (musicMuted || music.started) return;
    var a = musicEl();
    try {
      var p = a.play();
      if (p && p.then) {
        p.then(function () { music.started = true; }).catch(function () { /* 等待下一次交互 */ });
      } else {
        music.started = true;
      }
    } catch (e) { /* 忽略 */ }
  }

  function stopMusic() {
    if (music.el) music.el.pause();
    music.started = false;
  }

  function setMusic(on) {
    musicMuted = !on;
    try { localStorage.setItem('mosstd_bgm', musicMuted ? 'off' : 'on'); } catch (e) { /* 忽略 */ }
    if (musicMuted) stopMusic();
    else startMusic();
    label();
  }

  function toggleMusic() {
    setMusic(musicMuted);
    if (!musicMuted) play('click', .3);
  }

  var sfxBtn = null;
  var bgmBtn = null;

  function label() {
    if (sfxBtn) sfxBtn.textContent = muted ? '音效 关' : '音效 开';
    if (bgmBtn) bgmBtn.textContent = musicMuted ? '音乐 关' : '音乐 开';
  }

  function button(id, bottom, text, onClick, color) {
    var b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.title = id === 'sfxToggle' ? '切换音效（M）' : '切换背景音乐（N）';
    b.style.cssText = 'position:fixed;right:14px;bottom:' + bottom + 'px;z-index:9999;padding:7px 12px;' +
      'border-radius:999px;border:1px solid ' + color + ';background:rgba(9,20,15,.85);color:#9fc7ae;' +
      'font:11px/1 Consolas,monospace;letter-spacing:.5px;cursor:pointer;backdrop-filter:blur(4px)';
    b.textContent = text;
    b.onclick = onClick;
    document.body.appendChild(b);
    return b;
  }

  function makeButtons() {
    if (!sfxBtn && document.body) {
      sfxBtn = button('sfxToggle', 56, '音效 开', function () {
        muted = !muted;
        try { localStorage.setItem('mosstd_sfx', muted ? 'off' : 'on'); } catch (e) { /* 忽略 */ }
        label();
        if (!muted) play('click', .3);
      }, '#2b4a37');
      bgmBtn = button('bgmToggle', 96, '音乐 开', toggleMusic, '#3a4a6a');
      label();
    }
  }

  /* 浏览器要求用户交互后才能出声：第一次点击/按键再开始播放 BGM */
  function wake() {
    startMusic();
  }

  document.addEventListener('pointerdown', function (e) {
    wake();
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#sfxToggle') || t.closest('#bgmToggle')) return;
    if (t.closest('button,a,.card,.seed,.lvl,.hand-card')) play('select', .18);
  }, true);

  document.addEventListener('keydown', function (e) {
    wake();
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'm' || e.key === 'M') {
      muted = !muted;
      try { localStorage.setItem('mosstd_sfx', muted ? 'off' : 'on'); } catch (err) { /* 忽略 */ }
      label();
      if (!muted) play('click', .3);
    } else if (e.key === 'n' || e.key === 'N') {
      toggleMusic();
    }
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stopMusic();
    else if (!musicMuted) startMusic();
  });

  window.SFX = {
    play: play,
    toggle: function () {
      muted = !muted;
      try { localStorage.setItem('mosstd_sfx', muted ? 'off' : 'on'); } catch (e) { /* 忽略 */ }
      label();
      if (!muted) play('click', .3);
    },
    music: setMusic,
    muted: function () { return muted; },
    musicMuted: function () { return musicMuted; },
    state: function () { return { sfx: !muted, music: !musicMuted, playing: music.started }; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', makeButtons);
  } else {
    makeButtons();
  }
})();

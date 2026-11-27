/* =========================================================
   HEXWAR · 启动
   ========================================================= */
(function (HW) {
  'use strict';

  function boot() {
    try {
      const race = localStorage.getItem('hexwar_race');
      if (race && HW.C.RACE_BY_ID[race]) HW.G.race = race;
      const name = localStorage.getItem('hexwar_name');
      if (name) HW.G.name = name;
    } catch (e) { /* 忽略 */ }
    HW.UI.init();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.HW = window.HW || {});

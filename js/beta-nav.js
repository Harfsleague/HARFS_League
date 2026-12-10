// ============================================================
// FLOATING HEADER  (the main mode)   Settings → Appearance → "Previous theme" goes back to the old look
// ------------------------------------------------------------
// It used to be a beta switch (off by default); since v157 it is ON for everybody and the old look (with the bottom bar)
// is one button away: Appearance → "Previous theme". The choice is saved on this device.
// While it is on (body.beta-nav):
//   • the bottom bar is gone;
//   • Profile is a round bubble (the team picture) on the LEFT of the HARFS capsule — exactly as big as the music CD on its right;
//   • Season is the first shortcut on Home, right under "Overall Ranking and Trophies";
//   • tapping the HARFS capsule goes Home (holding it for 2 s still opens Federation);
//   • the mini player always lives at the top (the CD) — see miniPosSync() in js/audio.js.
// Switch to the previous theme and everything is back as it was.
// ============================================================
const BETA_NAV_KEY = 'harfsClassicNav';     // '1' = this device went back to the previous theme (the old beta key 'harfsBetaNav' is not used any more)
let betaNavOn = true;                      // floating header = the main mode
let betaNavRoute = '';
try{ betaNavOn = localStorage.getItem(BETA_NAV_KEY) !== '1'; }catch(e){}
document.body.classList.toggle('beta-nav', betaNavOn);

// ---- the Profile bubble: placed from the HARFS capsule (same maths as the CD, mirrored) ----
function betaNavPlace(){
    const b = document.getElementById('hero-prof'), hd = document.getElementById('hero-logo-container');
    if(!b || !hd || !betaNavOn) return;
    const host = b.parentElement || document.body, hr = host.getBoundingClientRect(), hb = hd.getBoundingClientRect();
    const hv = (hb && hb.height) ? hb : { left: hr.left + hr.width / 2 - 100, top: hr.top + 12, height: 44 };
    const left = Math.max(8, hv.left - hr.left - 10 - 44);
    // while the bubble is tucked away its place changes instantly, so it always comes out of the HARFS capsule (never slides in from elsewhere)
    if(!document.body.classList.contains('hero-prof-on')){
        b.classList.add('hp-snap'); clearTimeout(b._snapT); b._snapT = setTimeout(() => b.classList.remove('hp-snap'), 1200);
    }
    b.style.setProperty('--hp-left', Math.round(left) + 'px');
    b.style.setProperty('--hp-top', Math.round(hv.top - hr.top + (hv.height - 42) / 2) + 'px');
}

// ---- show / hide the bubble, team picture, active ring ----
function betaNavSync(route){
    if(typeof route === 'string') betaNavRoute = route;
    const b = document.getElementById('hero-prof'); if(!b) return;
    const nav = document.getElementById('bottom-navigation');
    const logged = (typeof loggedInTeam !== 'undefined') && !!loggedInTeam;
    const on = betaNavOn && logged && !!nav && nav.classList.contains('active') && !document.body.classList.contains('game-fs');
    const img = document.getElementById('hero-prof-logo');
    if(logged && img){
        const src = (typeof teamLogoUrl === 'function') ? teamLogoUrl(loggedInTeam) : '';
        if(src && img.getAttribute('src') !== src) img.src = src;
    }
    b.classList.toggle('has-logo', logged);
    b.classList.toggle('active', betaNavRoute === 'settings' || betaNavRoute === 'admin');
    b.classList.toggle('hp-disabled', betaNavRoute === 'admin');            // the admin panel can only be left with its own exit button
    betaNavPlace();
    document.body.classList.toggle('hero-prof-on', !!on);
    document.body.classList.toggle('prof-away', betaNavOn && (betaNavRoute === 'settings' || betaNavRoute === 'admin'));   // you are already on Profile: the bubble goes back under the HARFS capsule
    if(betaNavOn && betaNavRoute === 'main-league') betaNavLoadSeason();
    betaNavFitHome();
}

// ---- Home without scrolling: the 4 shortcut rows share the height that is left under the podium (CSS reads --ov-h) ----
function betaNavFitHome(){
    const sc = document.getElementById('main-league-screen'), tiles = sc && sc.querySelector('.ov-tiles'); if(!sc || !tiles) return;
    if(!betaNavOn){ tiles.style.removeProperty('--ov-h'); tiles.classList.remove('ov-compact'); return; }
    if(getComputedStyle(sc).display === 'none') return;
    const cs = getComputedStyle(tiles), gap = parseFloat(cs.rowGap) || 8, padB = parseFloat(getComputedStyle(sc).paddingBottom) || 0;
    const top = tiles.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
    const rows = 4;                                                     // Season · Magazine · Cards + Chat · Moments + Game + Records
    const avail = sc.clientHeight - top - padB - 4;
    const h = Math.max(50, Math.min(104, Math.floor((avail - gap * (rows - 1)) / rows)));
    tiles.style.setProperty('--ov-h', h + 'px');
    tiles.classList.toggle("ov-compact", h < 80);
}

// ---- Season card on Home: a little live table (top 3) next to the tile ----
let betaSeasonLoadedAt = 0;
function ovSeasonRender(){
    const box = document.getElementById('ov-season-ext'); if(!box) return;
    let rows = [];
    try{
        rows = Object.values(leagueData || {}).filter(t => t && t.name)
            .sort((a, b) => (b.Pts - a.Pts) || ((b.GF - b.GA) - (a.GF - a.GA)) || (b.GF - a.GF)).slice(0, 4);
    }catch(e){ rows = []; }
    let html;
    if(!rows.length){
        html = '<div class="ovs-empty"><i class="fas fa-table"></i><span>League table</span></div>';
    } else {
        const head = '<div class="ovs-tr ovs-th"><span class="k">#</span><span class="n">TEAM</span><span class="p">P</span><span class="w">W</span><span class="d">D</span><span class="l">L</span><span class="g">GD</span><span class="t">PT</span></div>';
        const body = rows.map((t, i) => {
            const gd = (t.GF || 0) - (t.GA || 0);
            return `<div class="ovs-tr r${i + 1}"><span class="k"><b>${i + 1}</b></span>
                <span class="n"><img src="${teamLogoUrl(t.name)}" alt="" draggable="false" onerror="this.style.opacity='.3'"><em>${escapeHtml(teamShort(t.name))}</em></span>
                <span class="p">${t.P || 0}</span><span class="w">${t.W || 0}</span><span class="d">${t.D || 0}</span><span class="l">${t.L || 0}</span>
                <span class="g ${gd > 0 ? 'pos' : gd < 0 ? 'neg' : ''}">${gd > 0 ? '+' : ''}${gd}</span><span class="t"><b>${t.Pts || 0}</b></span></div>`;
        }).join('');
        html = `<div class="ovs-table">${head}${body}</div>`;
    }
    if(box._h === html) return;          // unchanged → keep the DOM (no flicker)
    box._h = html; box.innerHTML = html;
}
function betaNavLoadSeason(force){
    if(!betaNavOn) return;
    ovSeasonRender();
    betaNavFitHome();
    if(!force && Date.now() - betaSeasonLoadedAt < 45000) return;
    betaSeasonLoadedAt = Date.now();
    if(typeof loadLeagueDataFromGitHub === 'function'){
        try{ Promise.resolve(loadLeagueDataFromGitHub(() => ovSeasonRender())).then(ovSeasonRender).catch(() => {}); }catch(e){}
    }
}

// ---- the switch in Appearance ----
const BETA_NAV_TXT = {
    en:{ prevT:'Previous theme', prevS:'Bring back the bottom bar', prevB:'Switch', newT:'New theme (Floating header)', newS:'No bottom bar · Profile beside HARFS · Season on Home', newB:'Switch back', toastPrev:'Previous theme is on', toastNew:'New theme is on' },
    fa:{ prevT:'قالب قبلی', prevS:'برگشت به نوار پایین و ظاهر قبلی', prevB:'تغییر', newT:'قالب جدید (هدر شناور)', newS:'بدون نوار پایین · پروفایل کنار حرفس · فصل در خانه', newB:'برگشت', toastPrev:'قالب قبلی فعال شد', toastNew:'قالب جدید فعال شد' },
    es:{ prevT:'Tema anterior', prevS:'Recupera la barra inferior', prevB:'Cambiar', newT:'Tema nuevo (cabecera flotante)', newS:'Sin barra inferior · Perfil junto a HARFS · Temporada en Inicio', newB:'Volver', toastPrev:'Tema anterior activado', toastNew:'Tema nuevo activado' }
};
function betaNavTxt(){ const l = (typeof getAppLanguage === 'function') ? getAppLanguage() : 'en'; return BETA_NAV_TXT[l] || BETA_NAV_TXT.en; }
function betaNavSyncUI(){
    const r = document.getElementById('ap-beta-nav-row'); if(!r) return;
    const L = betaNavTxt();
    // floating = the main mode, so the button offers the OLD look; once on the old look it offers the way back
    const set = (id, v) => { const el = document.getElementById(id); if(el && el.textContent !== v) el.textContent = v; };
    set('ap-beta-nav-title', betaNavOn ? L.prevT : L.newT);
    set('ap-beta-nav-sub', betaNavOn ? L.prevS : L.newS);
    set('ap-beta-nav-btn-t', betaNavOn ? L.prevB : L.newB);
    const ic = document.getElementById('ap-beta-nav-ic'); if(ic) ic.className = betaNavOn ? 'fas fa-clock-rotate-left' : 'fas fa-wand-magic-sparkles';
}
function betaNavSet(on){
    betaNavOn = !!on;
    try{ localStorage.setItem(BETA_NAV_KEY, betaNavOn ? '0' : '1'); }catch(e){}
    document.body.classList.toggle('beta-nav', betaNavOn);
    if(typeof miniPosSync === 'function') miniPosSync();
    if(typeof syncMusicPersonalizeUI === 'function') syncMusicPersonalizeUI();     // the "Bottom bar" mini-player choice exists only on the previous theme
    betaNavSync();
    if(typeof miniMusicRefresh === 'function') miniMusicRefresh();
    if(betaNavOn) betaNavLoadSeason(true);
    betaNavSyncUI();
    betaNavFitHome();
    // the bar leaves / returns: the Season | Cup pill and the dock re-measure once it has moved
    [60, 400, 900].forEach(ms => setTimeout(() => { betaNavPlace(); betaNavFitHome(); if(typeof miniMusicPlace === 'function' && typeof miniPos !== 'undefined' && miniPos === 'top') miniMusicPlace(); }, ms));
}
function toggleBetaNav(){
    if(typeof haptic === 'function') haptic([8]);
    betaNavSet(!betaNavOn);
    if(typeof showToast === 'function'){ const L = betaNavTxt(); showToast(betaNavOn ? L.toastNew : L.toastPrev, 'info', 1800); }
}

// ---- tap the HARFS capsule = Home (a hold of 2 s still opens Federation: a tap is short and does not move) ----
(function betaNavCapsuleTap(){
    const el = document.getElementById('hero-logo-container'); if(!el) return;
    let sx = 0, sy = 0, t0 = 0, moved = false, armed = false;
    el.addEventListener('pointerdown', e => {
        armed = betaNavOn && el.classList.contains('in-header') && !el.classList.contains('showing-notif') && !el.classList.contains('capsule-locked') && (typeof loggedInTeam !== 'undefined') && !!loggedInTeam;
        if(e.pointerType === 'mouse' && e.button !== 0) armed = false;
        sx = e.clientX; sy = e.clientY; t0 = Date.now(); moved = false;
    });
    el.addEventListener('pointermove', e => { if(Math.hypot(e.clientX - sx, e.clientY - sy) > 10) moved = true; });
    el.addEventListener('pointerup', () => {
        if(!armed || moved || Date.now() - t0 > 450) { armed = false; return; }
        armed = false;
        // the Music page is a sheet laid over whatever page is underneath: the capsule closes it and goes Home like on every other page
        const ms = document.getElementById('music-screen');
        if(ms && ms.classList.contains('active')){
            if(typeof mpSheetClose === 'function') mpSheetClose();
            if(betaNavRoute !== 'main-league' && typeof navigate === 'function') navigate('main-league');
            return;
        }
        if(betaNavRoute === 'main-league'){
            const sc = document.getElementById('main-league-screen');
            if(sc && sc.scrollTo) sc.scrollTo({ top: 0, behavior: 'smooth' });
        } else if(typeof navigate === 'function'){
            navigate('main-league');
        }
    });
    el.addEventListener('pointercancel', () => { armed = false; });
})();

// ---- keep in step with the rest of the app ----
(function betaNavWatch(){
    let raf = 0;
    const again = () => { if(raf) return; raf = requestAnimationFrame(() => { raf = 0; betaNavSync(); }); };
    const start = () => {
        const nav = document.getElementById('bottom-navigation');
        if(nav) try{ new MutationObserver(again).observe(nav, { attributes: true, attributeFilter: ['class'] }); }catch(e){}
        try{ new MutationObserver(again).observe(document.body, { attributes: true, attributeFilter: ['class'] }); }catch(e){}
        window.addEventListener('resize', again);
        try{
            const ro = new ResizeObserver(() => betaNavFitHome());
            const sc = document.getElementById('main-league-screen'), fr = sc && sc.querySelector('.ov-podium-frame');
            if(sc) ro.observe(sc); if(fr) ro.observe(fr);
        }catch(e){}
        betaNavSyncUI(); betaNavSync();
        if(betaNavOn) ovSeasonRender();
    };
    if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

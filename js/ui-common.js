// ============================================================
// ui-common.js  —  UI-COMMON — shared helpers, music toggle, toast, confirm dialog, date/time, swipe routes, startup animation, nav wiring
// Loaded as a classic (non-module) script — shares the global scope
// with every other file below, in load order, exactly as this code
// used to run when it was one inline <script> block.
// ============================================================
// ============================================================
// SHARED HELPERS (used by many screens — keep them in this early-loaded file)
// ===========================================================
function escapeHtml(s){
    return (s==null ? '' : String(s))
        .replace(/&/g,'&amp;')
        .replace(/</g,'&lt;')
        .replace(/>/g,'&gt;')
        .replace(/"/g,'&quot;')
        .replace(/'/g,'&#39;');
}
function timeAgo(ts, { fa=false, empty='—' }={}){
    if(!ts) return empty;
    const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if(fa){
        if(s < 60) return 'همین الان';
        if(s < 3600) return Math.round(s / 60).toLocaleString('fa-IR') + ' دقیقه پیش';
        if(s < 86400) return Math.round(s / 3600).toLocaleString('fa-IR') + ' ساعت پیش';
        return Math.round(s / 86400).toLocaleString('fa-IR') + ' روز پیش';
    }
    if(s < 60) return 'just now';
    if(s < 3600) return Math.round(s / 60) + ' min ago';
    if(s < 86400) return Math.round(s / 3600) + ' h ago';
    return Math.round(s / 86400) + ' d ago';
}
function compressImage(base64,maxW,maxH,quality){
    return new Promise(resolve=>{
        const img=new Image();
        img.onload=()=>{
            let w=img.width,h=img.height;
            if(w>maxW){h=Math.round(h*maxW/w);w=maxW;}
            if(h>maxH){w=Math.round(w*maxH/h);h=maxH;}
            const canvas=document.createElement('canvas');
            canvas.width=w;canvas.height=h;
            canvas.getContext('2d').drawImage(img,0,0,w,h);
            resolve(canvas.toDataURL('image/jpeg',quality));
        };
        img.onerror=()=>resolve(base64);
        img.src=base64;
    });
}

// ============================================================
// MUSIC TOGGLE (hold on HARFS capsule)
// ============================================================
let musicMuted = localStorage.getItem('music') === 'off';

// Where the HARFS capsule really sits: ignores the press shrink (:active) and the lift while Federation is open,
// so the Profile and CD bubbles beside it stay still.
function heroRect(hd){
    const r = hd.getBoundingClientRect(); if(!r.height) return r;
    const w = hd.offsetWidth, h = hd.offsetHeight, ty = parseFloat((getComputedStyle(hd).translate || '').split(' ')[1]) || 0;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2 - ty;
    return { left:cx - w / 2, right:cx + w / 2, top:cy - h / 2, bottom:cy + h / 2, width:w, height:h };
}

function haptic(pattern=[10]){ /* vibrate removed — no-op */ }

function toggleMusic(){
    musicMuted = !musicMuted;
    localStorage.setItem('music', musicMuted ? 'off' : 'on');
    const bg = document.getElementById('background-music');
    if(musicMuted){
        if(bg) bg.pause();
    } else {
        if(bg && bg.src){
            bg.play().catch(()=>{});
        } else {
            loadPlaylistFromGitHub().then(()=>{
                playTrack(pickStartTrackIndex());
            });
        }
        backgroundMusicStarted = true;
    }
    showToast(musicMuted ? 'Music off' : 'Music on', musicMuted ? 'pause' : 'play', 1800);
}

// The HARFS capsule in the header is purely decorative now — Settings
// lives in the bottom nav, so there's no hold-gesture action on it
// anymore (this used to open the old Settings modal).

// ============================================================
// NOTIFICATIONS — shown inside the HARFS capsule itself (see
// .hero-capsule-brand / .hero-capsule-notif in css/styles.css): the
// wordmark fades down and out, the message crossfades in from above
// in the same spot, then it reverses once the message's time is up.
// Same showToast(msg, type, dur) signature as the old standalone toast
// pill it replaces, so none of its ~80 call sites needed to change.
// Queued (one at a time) since there's now only a single message slot.
// ============================================================
const TOAST_META = {
    success: { icon:'fa-check-circle',   label:'Success' },
    error:   { icon:'fa-exclamation-circle', label:'Error' },
    info:    { icon:'fa-info-circle',    label:'Info' },
    play:    { icon:'fa-play',           label:'Info' },   // "Music on"
    pause:   { icon:'fa-pause',          label:'Info' },   // "Music off"
    music:   { icon:'fa-music',          label:'Now Playing' },
    // connection notices: a Wi-Fi sign instead of the round "!" / tick (off + "!" = disconnected, on + small up/down arrows attached like a subscript = connected)
    netoff:  { label:'Offline', html:'<svg class="net-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 8.6a14 14 0 0 1 18 0" opacity=".8"/><path d="M5.4 12.3a9 9 0 0 1 11.2 0" opacity=".8"/><path d="M8.8 16a4.2 4.2 0 0 1 4.4 0" opacity=".8"/><circle cx="11" cy="19.6" r=".9" fill="currentColor" stroke="none" opacity=".8"/><path d="M21 11v4.6"/><circle cx="21" cy="19.6" r="1.1" fill="currentColor" stroke="none"/></svg>' },
    neton:   { label:'Online',  html:'<svg class="net-ic" viewBox="0 0 26 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 8.6a14 14 0 0 1 18 0"/><path d="M5.4 12.3a9 9 0 0 1 11.2 0"/><path d="M8.8 16a4.2 4.2 0 0 1 4.4 0"/><circle cx="11" cy="19.6" r=".9" fill="currentColor" stroke="none"/><g stroke-width="1.7" transform="translate(-5 0)"><path d="M23.2 21v-7M21 16.2l2.2-2.2 2.2 2.2"/><path d="M27.8 14v7M25.6 18.8l2.2 2.2 2.2-2.2"/></g></svg>' },
};
const NOTIF_SWAP_MS = 380; // must match .hero-capsule-face's transition duration in css, plus a little slack
let _notifQueue = [];
let _notifShowing = false;
function showToast(msg, type='info', dur=2800){
    haptic(type==='success'||type==='neton'?[8,40,8]:[12]);
    _notifQueue.push({msg, type, dur});
    _processNotifQueue();
}
// ---- Pixel equaliser: the little 4x4 pixel square used beside the song name in the "Now Playing" bubble AND on the playing row in the playlist.
//      One shared timer moves every mounted box (each box keeps its own levels); the timer stops when no box is left on screen. ----
const NPX_COLS=4, NPX_ROWS=4;
const _npxBoxes=new Set(); let _npxTimer=0;
function _npxStill(){
    return document.body.classList.contains('perf-no-anim') || document.body.classList.contains('lite-mode') || document.documentElement.classList.contains('lite-mode') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
}
function _npxPaint(box){
    const lv=box._lvl; if(!lv) return;
    box.querySelectorAll('.npx-col').forEach((col,c)=>{
        [...col.children].forEach((cell,r)=>cell.classList.toggle('on', r<lv[c]));
    });
}
function _npxBuild(box){
    if(!box.firstChild){
        for(let c=0;c<NPX_COLS;c++){
            const col=document.createElement('div'); col.className='npx-col';
            for(let r=0;r<NPX_ROWS;r++){ const cell=document.createElement('i'); cell.className='npx-cell'; cell.style.setProperty('--k', r/(NPX_ROWS-1)); col.appendChild(cell); }
            box.appendChild(col);
        }
    }
    box._lvl=[2,4,3,1]; _npxPaint(box);
}
function _npxStopTimer(){ if(_npxTimer){ clearInterval(_npxTimer); _npxTimer=0; } }
function _npxTick(){
    if(document.hidden) return;
    _npxBoxes.forEach(box=>{
        if(!box.isConnected){ _npxBoxes.delete(box); return; }   // the playlist was re-rendered: forget the old box
        box._lvl=box._lvl.map(l=>{
            let d=Math.random()<.5?-1:1;   // always moves, one row at a time
            let n=l+d; if(n<1||n>NPX_ROWS) n=l-d;
            return Math.max(1,Math.min(NPX_ROWS,n));
        });
        _npxPaint(box);
    });
    if(!_npxBoxes.size) _npxStopTimer();
}
function npxAttach(box){
    if(!box) return;
    _npxBuild(box);
    if(_npxStill()) return;
    _npxBoxes.add(box);
    if(!_npxTimer) _npxTimer=setInterval(_npxTick,170);
}
function npxDetach(box){ if(box) _npxBoxes.delete(box); if(!_npxBoxes.size) _npxStopTimer(); }
function npxMountIn(root){ if(root) root.querySelectorAll('.pl-px').forEach(npxAttach); }
function _npxStart(){ npxAttach(document.getElementById('hero-notif-px')); }
function _npxStop(){ npxDetach(document.getElementById('hero-notif-px')); }
function _processNotifQueue(){
    if(_notifShowing || _notifQueue.length===0) return;
    const capsule = document.getElementById('hero-logo-container');
    const face = document.getElementById('hero-capsule-notif');
    if(!capsule || !face){ _notifQueue.length=0; return; } // capsule not in the DOM (shouldn't happen, but don't loop forever)
    _notifShowing = true;
    const {msg, type, dur} = _notifQueue.shift();
    const meta = TOAST_META[type] || TOAST_META.info;
    document.getElementById('hero-notif-icon').innerHTML = meta.html || `<i class="fas ${meta.icon}"></i>`;
    document.getElementById('hero-notif-label').textContent = meta.label;
    document.getElementById('hero-notif-msg').textContent = msg;
    face.className = `hero-capsule-face hero-capsule-notif toast ${type}`;
    capsule.classList.add('showing-notif');
    if(type==='music') _npxStart(); else _npxStop();
    setTimeout(()=>{
        capsule.classList.remove('showing-notif');
        _npxStop();
        setTimeout(()=>{ _notifShowing=false; _processNotifQueue(); }, NOTIF_SWAP_MS);
    }, dur);
}

// ============================================================
// CUSTOM CONFIRM
// ============================================================
let confirmResolve=null;
function showConfirm({icon='⚠️',title='Are you sure?',message='',okLabel='Confirm',okColor='green'}){
    document.getElementById('confirm-icon').textContent=icon;
    document.getElementById('confirm-title').textContent=title;
    document.getElementById('confirm-message').textContent=message;
    const btn=document.getElementById('confirm-ok-btn');
    btn.textContent=okLabel;btn.className=`confirm-btn confirm-btn-ok ${okColor}`;
    document.getElementById('custom-confirm-modal').classList.add('open');
    haptic([8]);
    return new Promise(res=>{confirmResolve=res;});
}
function resolveConfirm(val){
    document.getElementById('custom-confirm-modal').classList.remove('open');
    if(confirmResolve){confirmResolve(val);confirmResolve=null;}
}

// ============================================================
// DATE / TIME
// ============================================================
function updateCurrentDateTime(){
    if(isViewingArchive)return;
    const now=new Date();
    const t=now.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',hour12:false});
    const fa=now.toLocaleDateString('fa-IR',{year:'numeric',month:'numeric',day:'numeric'});
    const parts=toEnglishDigits(fa).split('/');
    const mon=J_MONTHS_EN[parseInt(parts[1],10)-1]||'?';
    const el=document.getElementById('current-datetime');
    if(el)el.innerHTML=`<i class="far fa-clock mr-1"></i>${t} &nbsp;|&nbsp; <i class="far fa-calendar-alt mr-1"></i>${parts[2]} ${mon}`;
}
function formatShamsiDateTime(ts){
    const d=new Date(ts);
    const t=d.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',hour12:false});
    const fa=d.toLocaleDateString('fa-IR',{month:'numeric',day:'numeric'});
    return{date:toEnglishDigits(fa),time:t};
}

// ============================================================
// SWIPE + ROUTES
// ============================================================
const ROUTES=['main-league','league','ai-chat','settings'];   // the 3rd bottom tab is the Assistant; Moments is a Hall of Fame shortcut (route 'weird')
let currentRouteIndex=1;

// ============================================================
// APP STARTUP ANIMATION — logo fades/scales in at center, then
// glides to the header (replaces the old intro video entirely).
// ============================================================
function startApp(cacheReady){
    const logo = document.getElementById('hero-logo-container');
    updateHeaderForLogin();

    // Phase 1 — capsule fades & scales in smoothly at the exact center (takes ~550ms),
    // then stays paused in the center for a full 1 second (1000ms) before gliding up.
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
        logo.classList.add('box-forming');
    }));

    // Phase 2 — snappy entrance + brief pause (700ms), then glide smoothly to header (450ms)
    setTimeout(()=>{
        logo.classList.remove('box-forming');
        logo.classList.add('in-header');
        const ready = cacheReady ? Promise.race([cacheReady, new Promise(r=>setTimeout(r,1200))]) : Promise.resolve();
        setTimeout(async()=>{
            await ready;
            document.getElementById('bottom-navigation').classList.add('active');
            if(!loggedInTeam){
                showLoginScreen();
            } else {
                navigate('main-league');
                if(typeof harfsConsumePendingOpen==='function') harfsConsumePendingOpen();   // opened from a notification
            }
        }, 450);
    }, 700);
}

// (Swiping left/right between pages was removed on purpose — pages change only through the bottom navigation.)

// ============================================================
// NAV WIRING
// ------------------------------------------------------------
// Admin is no longer a secret hold-gesture on this tab — it now
// lives inside Settings, and only for the Bayern account (see
// renderSettingsScreen() / TEAM login system below). The Assistant is the 3rd nav item;
// Moments (route 'weird') opens from the Hall of Fame shortcut row.
// ============================================================
function setupOverallHold(){
    const navMain=document.getElementById('nav-main');
    if(!navMain){ console.error('[HARFS] #nav-main not found (readyState:'+document.readyState+')'); return; }
    navMain.addEventListener('click',()=>navigate('main-league'));
}





// ---- Hold the HARFS capsule for 2 seconds → Federation & Owners (it has no button on Home any more) ----
//      While you hold, the wordmark slowly glows (CSS .holding); letting go or dragging away before 2 s cancels it.
(function heroHoldForFederation(){
    const el = document.getElementById('hero-logo-container'); if(!el) return;
    const HOLD_MS = 2000;
    let timer = null, sx = 0, sy = 0;
    function cancel(){ clearTimeout(timer); timer = null; el.classList.remove('holding'); }
    el.addEventListener('pointerdown', e=>{
        if(!el.classList.contains('in-header') || el.classList.contains('showing-notif') || !loggedInTeam) return;
        if(e.pointerType==='mouse' && e.button!==0) return;
        cancel();
        sx = e.clientX; sy = e.clientY;
        el.classList.add('holding');
        timer = setTimeout(()=>{
            timer = null; el.classList.remove('holding');
            haptic([14,40,14]);
            if(typeof openPeopleSheet==='function') openPeopleSheet();
        }, HOLD_MS);
    });
    el.addEventListener('pointermove', e=>{ if(timer && Math.hypot(e.clientX-sx, e.clientY-sy) > 14) cancel(); });
    ['pointerup','pointercancel','pointerleave'].forEach(ev=>el.addEventListener(ev, cancel));
    el.addEventListener('contextmenu', e=>e.preventDefault());
})();

// ---- "Grow out of the thing you tapped": the panel starts as a small rounded window at the tapped element's place and opens up
//      to its full size, then its sections fade in one after another. Used by the team panel (from the team card) and by
//      Federation (from the HARFS capsule). Falls back to the normal pop-in when motion is off or there is no source. ----
let fxLastTap = null;            // the team card that was tapped last (set in the capture phase, before the card's own onclick runs)
document.addEventListener('click', e=>{
    const el = e.target.closest && e.target.closest('.hof-podium-col, .ranking-card');
    fxLastTap = el ? { el, t: Date.now() } : null;
}, true);
function fxTappedRect(){ return (fxLastTap && Date.now()-fxLastTap.t < 900 && fxLastTap.el.isConnected) ? fxLastTap.el.getBoundingClientRect() : null; }
function fxExpand(overlay, panel, src, stagger){
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
    if(!overlay || !panel || !src || !panel.animate || reduce || document.body.classList.contains('perf-no-anim')) return;
    overlay.classList.add('fx-expand');                       // switches the sheet's own pop transition off while we animate
    const r = panel.getBoundingClientRect();
    if(!r.width || !r.height){ overlay.classList.remove('fx-expand'); return; }
    const w = Math.min(src.width, r.width), h = Math.min(src.height, r.height);
    const dx = (src.left + src.width/2) - (r.left + r.width/2), dy = src.top - r.top;
    const side = (r.width - w) / 2, bottom = r.height - h;
    const rad = parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 24;
    const ease = 'cubic-bezier(.22,1,.36,1)';
    const anim = panel.animate([
        { transform:`translate(${dx}px,${dy}px)`, clipPath:`inset(0px ${side}px ${bottom}px ${side}px round ${Math.min(rad, 22)}px)`, opacity:.55 },
        { transform:'translate(0,0)',             clipPath:`inset(0px 0px 0px 0px round ${rad}px)`,                                   opacity:1 }
    ], { duration:600, easing:ease });
    (stagger ? Array.from(stagger) : []).forEach((el,i)=>{
        if(el.animate) el.animate([{ opacity:0, transform:'translateY(16px)' },{ opacity:1, transform:'none' }], { duration:460, delay:260 + i*70, easing:ease, fill:'backwards' });
    });
    const done = ()=>overlay.classList.remove('fx-expand');
    anim.onfinish = done; anim.oncancel = done;
}

// ---- Bottom bar + Season League|Cup bar: ONE highlight that slides to the tab you open (instead of each tab lighting up on its own) ----
function slidingPill(navId, pillId){
    const nav = document.getElementById(navId), pill = document.getElementById(pillId);
    if(!nav || !pill) return;
    let first = true;
    function place(){
        const act = nav.querySelector('.nav-item.active');
        if(!act || !act.offsetWidth){ pill.style.opacity = '0'; return; }
        if(first){ pill.style.transition = 'none'; }
        pill.style.width = act.offsetWidth + 'px';
        pill.style.height = act.offsetHeight + 'px';
        pill.style.transform = `translate(${act.offsetLeft}px, ${act.offsetTop}px)`;
        pill.style.opacity = '1';
        if(first){ void pill.offsetWidth; pill.style.transition = ''; first = false; }
    }
    new MutationObserver(place).observe(nav, { attributes:true, attributeFilter:['class','style'], subtree:true });
    if(window.ResizeObserver) new ResizeObserver(place).observe(nav);
    window.addEventListener('resize', place);
    window.addEventListener('load', place);
    requestAnimationFrame(()=>requestAnimationFrame(place));
}
slidingPill('bottom-navigation', 'nav-pill');
slidingPill('season-subnav', 'subnav-pill');

// ============================================================
// Pull-to-reveal: a header with a small ring. While the header travels up the screen (the page is pulled down) the ring fills; when it is
// full the folded content under the header unfolds. Tapping the header does the same. Used by Season → Match History and by
// the League Records of a team.
//   cfg = { scroller(), head(), collapse(), room(), ring(), applicable?() }
// ============================================================
function pullRevealMake(cfg){
    const C = 2 * Math.PI * 19, S = { revealed:false, measured:false, from:0, to:560, down:false, snapT:0, closing:false, armed:false };
    // The ring only fills (and the section only opens) when the drag / scroll STARTS on the section's own bubble; scrolling from anywhere else leaves it empty.
    const zoneOf = ()=>{ const h = cfg.head(); return (cfg.zone && cfg.zone()) || (h && (h.closest('.team-panel-section, .season-history-card') || h)); };
    const inZone = t => { const z = zoneOf(); return !!(z && t && z.contains(t)); };
    const motionOk = ()=> !document.body.classList.contains('perf-no-anim') && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    // The ring stays EMPTY until the whole visible block (the header and what sits above the folded part) is on screen, and then fills over
    // cfg.min px of scrolling. Enough scroll room is added below so that distance always exists.
    const MIN = cfg.min || 560;
    function measure(){
        const sc = cfg.scroller(), h = cfg.head(), room = cfg.room(), box = cfg.collapse(); if(!sc || !h || !room || S.revealed) return;
        const sr = sc.getBoundingClientRect(), vh = sr.height;
        const edge = (box || h).getBoundingClientRect();          // top of the folded part = bottom of the visible block
        const blockBottom = edge.top - sr.top + sc.scrollTop;
        S.from = Math.max(0, blockBottom - vh + 28);
        S.to = S.from + MIN;
        const base = sc.scrollHeight - room.offsetHeight;
        const want = Math.ceil(Math.max(0, S.to + 14 - (base - vh)));
        // the extra scroll room must exist the moment it is needed: grow it at once (no slow height transition), only when it really changed
        if(Math.abs(room.offsetHeight - want) > 1 || room.style.height === ''){
            room.style.transition = 'none'; room.style.height = want + 'px'; void room.offsetHeight; room.style.transition = '';
        }
        S.measured = true;
    }
    function trim(){
        const sc = cfg.scroller(), room = cfg.room(); if(!sc || !room || !sc.clientHeight) return;
        const h = room.offsetHeight; if(!h) return;
        const want = Math.max(0, Math.ceil(sc.scrollTop + sc.clientHeight - (sc.scrollHeight - h)));
        if(want < h){ room.style.transition = 'none'; room.style.height = want + 'px'; }
    }
    function set(on, instant){
        S.revealed = !!on;
        const box = cfg.collapse(), room = cfg.room(), h = cfg.head();
        if(instant){ document.body.classList.add('pr-instant'); requestAnimationFrame(()=>requestAnimationFrame(()=>document.body.classList.remove('pr-instant'))); }
        if(box) box.classList.toggle('open', S.revealed);
        if(h){ h.classList.toggle('pr-done', S.revealed); if(!S.revealed) h.classList.remove('pr-full'); }
        const ring = cfg.ring && cfg.ring();
        if(ring) ring.style.strokeDashoffset = String(S.revealed ? 0 : C);
        // open: removing the pull-room at once (before the content has unfolded) made the page jump up, so it shrinks as the content takes its place
        if(S.revealed){
            const until = performance.now() + 1400;
            const step = ()=>{ if(!S.revealed) return; trim(); if(performance.now() < until) requestAnimationFrame(step); };
            step();
        }
        document.body.classList.toggle('pr-open', S.revealed);
    }
    // let go before the ring is full -> the page eases straight back to where the ring is empty again
    const uid = 'pr' + Math.random().toString(36).slice(2, 8);
    const progress = sc => Math.max(0, Math.min(1, (sc.scrollTop - S.from) / Math.max(1, S.to - S.from)));
    function snapBack(){
        if(S.down || S.revealed) return;
        if(cfg.applicable && !cfg.applicable()) return;   // e.g. Season > CUP: this section is not on screen, so lifting a finger must never pull the page back up
        const sc = cfg.scroller(); if(!sc) return;
        const p = progress(sc);
        if(p > 0.001 && (p < 1 || !S.armed)) sc.scrollTo({ top:S.from, behavior: motionOk() ? 'smooth' : 'auto' });   // not pulled from the bubble: it never counts, the page just settles back
    }
    function bindTouch(sc){
        if(sc.dataset[uid]) return; sc.dataset[uid] = '1';
        sc.addEventListener('touchstart', e=>{ S.down = true; S.armed = inZone(e.target); clearTimeout(S.snapT); }, { passive:true });
        sc.addEventListener('wheel', e=>{ S.armed = inZone(e.target); clearTimeout(S.wheelT); S.wheelT = setTimeout(()=>{ S.armed = false; }, 260); }, { passive:true });
        const up = ()=>{ S.down = false; clearTimeout(S.snapT); snapBack(); S.armed = false; };   // finger lifted: go back at once
        sc.addEventListener('touchend', up, { passive:true });
        sc.addEventListener('touchcancel', up, { passive:true });
    }
    function armSnap(p){                      // wheel / trackpad / momentum: no finger to wait for, only a very short pause
        clearTimeout(S.snapT);
        if(p <= 0.001 || (p >= 1 && S.armed)) return;
        S.snapT = setTimeout(snapBack, 110);
    }
    function sync(){
        if(S.revealed){ trim(); return; }
        if(S.closing) return;
        if(cfg.applicable && !cfg.applicable()) return;
        const sc = cfg.scroller(), h = cfg.head(); if(!sc || !h) return;
        bindTouch(sc);
        measure();    // every time: if anything above changed height since the last pull (table, form dots, a re-render, closing the section...) the scroll room is re-fitted so the ring can always reach full
        const raw = progress(sc), p = S.armed ? raw : 0;      // the ring only follows a pull that started on the bubble
        const ring = cfg.ring && cfg.ring();
        if(ring) ring.style.strokeDashoffset = String(C * (1 - p));
        h.classList.toggle('pr-full', p >= 1);
        armSnap(raw);
        if(p >= 1 && sc.scrollTop > 4){
            set(true, !motionOk());
            if(typeof haptic === 'function') haptic([10]);
        }
    }
    function reset(){ S.measured = false; clearTimeout(S.snapT); set(false, true); [0, 350, 1100].forEach(ms=>setTimeout(()=>{ measure(); sync(); }, ms)); }
    // the arrow shown once it is open folds everything back up: the ring empties and the page eases back to where it was before the pull
    function close(){
        if(!S.revealed) return;
        S.closing = true; clearTimeout(S.snapT);
        set(false);
        const sc = cfg.scroller();
        setTimeout(()=>{ S.measured = false; measure(); if(sc) sc.scrollTo({ top:S.from, behavior: motionOk() ? 'smooth' : 'auto' }); }, 60);
        setTimeout(()=>{ S.measured = false; measure(); S.closing = false; sync(); }, 1150);
    }
    function toggle(){ if(S.revealed) close(); else set(true, false); }
    return { S, measure, set, sync, reset, close, toggle };
}
// ---- Lightweight error observability (ring buffer of last 50 non-fatal errors) ----
window.__harfsErrors = window.__harfsErrors || [];
function harfsLogErr(scope, err){
    try{
        const list = window.__harfsErrors;
        list.push({ ts: Date.now(), scope: String(scope || 'app'), msg: err && err.message ? err.message : String(err || '') });
        if(list.length > 50) list.splice(0, list.length - 50);
        if(window.__harfsDebug) console.warn('[HARFS:' + scope + ']', err);
    }catch(_){}
}
// ---- Global keyboard support for role="button" interactive divs ----
if(typeof document !== 'undefined' && document.addEventListener){
    document.addEventListener('keydown', function(e){
        if(e.key !== 'Enter' && e.key !== ' ') return;
        const t = e.target;
        if(!t || !t.getAttribute || t.getAttribute('role') !== 'button') return;
        if(t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return;
        e.preventDefault();
        t.click();
    });
}

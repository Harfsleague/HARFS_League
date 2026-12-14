// ============================================================
// appearance.js  —  APPEARANCE — palette, performance toggles, playback mode, Settings panel, playlist sheet
// Loaded as a classic (non-module) script — shares the global scope
// with every other file below, in load order, exactly as this code
// used to run when it was one inline <script> block.
// ============================================================
// Version shown at the very bottom of Settings (Profile) as "HARFS v1.08". It goes up by one with every update.
const HARFS_VERSION_LABEL = "2.1";
// ============================================================
// APPEARANCE — Performance (Full/Lite) × Color Scheme (Dark/Light)
// × Palette (7 presets + Custom). Three independent axes; see
// applyAppearance() as the single source of truth.
// ============================================================
const PALETTES = [
    { id:'ocean',    label:'Ocean',     sw:['#1d4ed8','#60a5fa','#818cf8'] },
    { id:'emerald',  label:'Emerald',   sw:['#059669','#34d399','#2dd4bf'] },
    { id:'crimson',  label:'Crimson',   sw:['#b91c1c','#f87171','#fb7185'] },
    { id:'sunset',   label:'Sunset',    sw:['#c2410c','#fb923c','#f472b6'] },
    { id:'violet',   label:'Violet',    sw:['#6d28d9','#a78bfa','#e879f9'] },
    { id:'cyan',     label:'Cyan',      sw:['#0891b2','#22d3ee','#38bdf8'] },
    { id:'graphite', label:'Graphite',  sw:['#475569','#e2e8f0','#94a3b8'] },
    { id:'rose',     label:'Rose',      sw:['#be185d','#f472b6','#fb7185'] },
    { id:'gold',     label:'Gold',      sw:['#b45309','#fbbf24','#f59e0b'] },
    { id:'lime',     label:'Lime',      sw:['#4d7c0f','#a3e635','#bef264'] },
    { id:'indigo',   label:'Indigo',    sw:['#4338ca','#818cf8','#a5b4fc'] },
    { id:'frost',    label:'Frost',     sw:['#38bdf8','#e0f2fe','#7dd3fc'] },
];
const DEFAULT_CUSTOM = { primary:'#60a5fa', accent:'#818cf8', bg:'#1e1b4b' };

// ------------------------------------------------------------
// FONTS — custom fonts, dropped into the /fonts folder of this repo.
// To add a font: just push a .ttf/.otf/.woff/.woff2 file to /fonts. A
// GitHub Action (.github/workflows/fonts-manifest.yml) scans the folder
// and regenerates fonts/manifest.json automatically; loadCustomFonts()
// below reads that manifest at runtime, injects the matching @font-face
// rule, and appends it here. No manual CSS/JS edit is needed for a new
// font. The "System Default" entry always stays first and needs no file.
// ------------------------------------------------------------
const APP_FONTS = [
    { id:'system', label:'System Default', stack:"'Segoe UI', Tahoma, Geneva, Verdana, sans-serif" },
];
// Two independent font choices (Settings → Appearance):
//   currentAppFont      -> the whole app (everything except the magazine)
//   currentMagazineFont -> the Weekly Magazine screen only
// Before they were split there was a single 'appFont' key that only ever
// affected the magazine, so it is read once as the magazine font's
// starting value — nobody's saved magazine font changes.
let currentAppFont      = localStorage.getItem('appUiFont') || 'system';
let currentMagazineFont = localStorage.getItem('magazineFont') || localStorage.getItem('appFont') || 'system';

// ------------------------------------------------------------
// FONT SIZE — two independent scales (percent, 100 = normal), sitting
// right next to their matching font picker above:
//   currentAppFontSize      -> whole app, via the root <html> font-size
//                               percentage (everything else in the CSS
//                               is written in rem, so this scales it all)
//   currentMagazineFontSize -> Weekly Magazine screen only, via a CSS
//                               zoom scoped to #magazine-screen, layered
//                               on top of the app-wide scale
// ------------------------------------------------------------
const FONT_SIZE_MIN = 80, FONT_SIZE_MAX = 150, FONT_SIZE_STEP = 10;
function clampFontSize(v){ return Math.max(FONT_SIZE_MIN, Math.min(FONT_SIZE_MAX, v)); }
let currentAppFontSize      = clampFontSize(parseInt(localStorage.getItem('appFontSize'), 10) || 100);
let currentMagazineFontSize = clampFontSize(parseInt(localStorage.getItem('magazineFontSize'), 10) || 100);

// target: 'app' | 'magazine'
function adjustFontSize(target, delta){
    haptic([6]);
    if(target === 'magazine'){
        currentMagazineFontSize = clampFontSize(currentMagazineFontSize + delta);
        localStorage.setItem('magazineFontSize', currentMagazineFontSize);
    } else {
        currentAppFontSize = clampFontSize(currentAppFontSize + delta);
        localStorage.setItem('appFontSize', currentAppFontSize);
    }
    applyAppearance();
}

// Fetches fonts/manifest.json (kept up to date by the fonts-manifest
// GitHub Action — see fonts/README.md), injects one @font-face rule per
// entry (multiple files with the same `id`, e.g. a .woff2 + a .ttf
// fallback of the same font, are merged into a single rule with multiple
// src sources), and appends each font to APP_FONTS. Best-effort and
// non-blocking: if it fails or the manifest is empty, the app just keeps
// working with System Default. Re-applies the saved font and re-renders
// the Settings grid afterwards, in case the user's saved choice or an
// already-open Settings sheet needs the newly-registered font.
const FONT_FORMAT_BY_EXT = { woff2:'woff2', woff:'woff', ttf:'truetype', otf:'opentype' };
async function loadCustomFonts(){
    let manifest;
    try{
        const res = await fetch('fonts/manifest.json',{cache:'no-cache'});
        if(!res.ok) return;
        manifest = await res.json();
    }catch(e){ return; }
    if(!Array.isArray(manifest) || !manifest.length) return;

    // Group entries by id, since one font can ship as several files
    // (different formats of the same face) that should become one
    // selectable entry with automatic format fallback, not several.
    const byId = new Map();
    for(const entry of manifest){
        if(!entry || !entry.id || !entry.file || !entry.format) continue;
        if(!byId.has(entry.id)) byId.set(entry.id, { id:entry.id, label:entry.label||entry.id, files:[] });
        byId.get(entry.id).files.push({ file:entry.file, format:FONT_FORMAT_BY_EXT[entry.format]||entry.format });
    }
    if(!byId.size) return;

    const rules = [];
    for(const {id, label, files} of byId.values()){
        const src = files.map(f=>`url('fonts/${f.file}') format('${f.format}')`).join(', ');
        rules.push(`@font-face{ font-family:'${id}'; src:${src}; font-display:swap; }`);
        if(!APP_FONTS.some(f=>f.id===id)){
            APP_FONTS.push({ id, label, stack:`'${id}', 'Segoe UI', Tahoma, sans-serif` });
        }
    }
    let styleTag = document.getElementById('custom-fonts-style');
    if(!styleTag){
        styleTag = document.createElement('style');
        styleTag.id = 'custom-fonts-style';
        document.head.appendChild(styleTag);
    }
    styleTag.textContent = rules.join('\n');

    applyAppearance(); // in case the saved font choice was one of these
    renderFontGrid();  // in case Settings → Appearance is already open
}
loadCustomFonts();

let currentPalette = localStorage.getItem('palette') || 'ocean';
if(currentPalette === 'rosegold'){ currentPalette = 'ocean'; try{ localStorage.setItem('palette','ocean'); }catch(e){} }   // Rose Gold was removed from the theme list

// ------------------------------------------------------------
// PERFORMANCE — two presets: Lite (a one-tap "everything off" shortcut)
// and Custom, where Background/Motion are set by hand — each one
// groups a couple of the underlying effects that always make sense to
// move together:
//   Background Effects -> orbs + sheen  (ambient decoration)
//   Motion             -> anim             (screen transitions)
// There is no glass effect any more; blur/shadows stay in the keys only so the Lite
// preset can still switch every shadow off.
// ------------------------------------------------------------
const PERF_KEYS = ['orbs','blur','shadows','sheen','anim'];
const PERF_ALL_ON  = { orbs:true,  blur:true,  shadows:true,  sheen:true,  anim:true  };
const PERF_ALL_OFF = { orbs:false, blur:false, shadows:false, sheen:false, anim:false };
const PERF_GROUPS = {
    glass:      ['blur','shadows'],
    background: ['orbs','sheen'],
    motion:     ['anim'],
};
let performancePreset = localStorage.getItem('performancePreset')
    || (localStorage.getItem('performance')==='lite' || localStorage.getItem('lite')==='on' ? 'lite' : 'custom'); // migrates the old binary flag
if(performancePreset==='full' || performancePreset==='auto'){
    // Migrates anyone who had an earlier preset name saved: 'full' becomes
    // plain Custom with everything on (the existing default below already
    // matches that); the old 'auto' preset (and the Auto-Detect toggle that
    // used to live inside Custom) has been removed, so it also just becomes
    // plain Custom, seeded with everything on.
    performancePreset='custom';
}
let perfCustom = (()=>{
    try{
        const saved = JSON.parse(localStorage.getItem('perfCustom'));
        if(saved){
            const merged = {...PERF_ALL_ON, ...saved};
            // Normalizes any pre-existing independent values onto each
            // group's first member, so e.g. blur:true+shadows:false from
            // before this grouping existed doesn't leave the Glass toggle
            // showing "on" while shadows silently stays off underneath.
            Object.values(PERF_GROUPS).forEach(members=>{
                const val = merged[members[0]];
                members.forEach(k=>merged[k]=val);
            });
            return merged;
        }
    }catch(e){}
    return {...PERF_ALL_ON};
})();

function currentPerfValues(){
    if(performancePreset==='lite') return PERF_ALL_OFF;
    return perfCustom;
}
let customPaletteVals = (()=>{ try{ return JSON.parse(localStorage.getItem('customPalette')) || {...DEFAULT_CUSTOM}; }catch(e){ return {...DEFAULT_CUSTOM}; } })();

// Single source of truth — call after any appearance change
function applyAppearance(){
    if(currentPalette === 'custom'){
        document.body.removeAttribute('data-palette');
        writeCustomPaletteVars();
    } else {
        clearCustomPaletteVars();
        document.body.setAttribute('data-palette', currentPalette);
    }
    const p = currentPerfValues();
    document.body.classList.toggle('lite-mode', PERF_KEYS.every(k=>!p[k])); // alias when every effect is off
    document.body.classList.toggle('perf-no-orbs', !p.orbs);
    document.body.classList.toggle('perf-no-blur', !p.blur);
    document.body.classList.toggle('perf-no-shadow', !p.shadows);
    document.body.classList.toggle('perf-no-sheen', !p.sheen);
    document.body.classList.toggle('perf-no-anim', !p.anim);
    const appFont = APP_FONTS.find(f=>f.id===currentAppFont) || APP_FONTS[0];
    const magFont = APP_FONTS.find(f=>f.id===currentMagazineFont) || APP_FONTS[0];
    document.documentElement.style.setProperty('--app-font-family', appFont.stack);
    document.documentElement.style.setProperty('--magazine-font-family', magFont.stack);
    // App-wide text size: every other CSS size in this app is written in
    // rem, so scaling the root font-size percentage scales everything at
    // once. Magazine gets its own extra scale on top, via zoom, since it
    // needs to be adjustable independently of the rest of the app.
    document.documentElement.style.fontSize = currentAppFontSize + '%';
    const magScreen = document.getElementById('magazine-screen');
    if(magScreen) magScreen.style.zoom = (currentMagazineFontSize/100);
    syncSettingsUI();
    syncAppearanceUI();
    if(typeof applyAppLanguage==='function') applyAppLanguage();
    document.body.classList.add('island');
}
// target: 'app' | 'magazine'
function selectFont(target, id){
    haptic([6]);
    if(target==='magazine'){
        currentMagazineFont = id;
        localStorage.setItem('magazineFont', id);
    } else {
        currentAppFont = id;
        localStorage.setItem('appUiFont', id);
    }
    applyAppearance();
}
function renderFontGrid(){
    [['app','font-grid'],['magazine','font-grid-magazine']].forEach(([target,gridId])=>{
        const grid = document.getElementById(gridId);
        if(!grid) return;
        grid.innerHTML = APP_FONTS.map(f => `
        <div class="font-swatch" onclick="selectFont('${target}','${f.id}')" data-id="${f.id}" data-target="${target}">
            <div class="font-swatch-preview" style="font-family:${f.stack};">Aa</div>
            <span>${f.label}</span>
        </div>`).join('');
    });
}

function openAppearanceSheet(){
    document.querySelectorAll('#appearance-sheet .ap-acc.open').forEach(c => c.classList.remove('open'));
    if(typeof betaNavSyncUI==='function') betaNavSyncUI();
    renderPaletteGrid();
    renderFontGrid();
    syncAppearanceUI();
    document.getElementById('appearance-sheet').classList.add('open');
}
function closeAppearanceSheet(){
    document.getElementById('appearance-sheet').classList.remove('open');
}
// Fonts live in their own sheet (Appearance → Fonts)
function openFontSheet(){
    haptic([6]);
    renderFontGrid();
    syncAppearanceUI();
    document.getElementById('font-sheet').classList.add('open');
}
function closeFontSheet(){
    document.getElementById('font-sheet').classList.remove('open');
}
// Music has its own sheet too (Appearance → Music): HARFS Music on/off, background glow, mini player position
function openMusicSheet(){
    haptic([6]);
    syncMusicPanelUI(true);
    document.getElementById('music-settings-sheet').classList.add('open');
}
function closeMusicSheet(){
    document.getElementById('music-settings-sheet').classList.remove('open');
}
// val is 'lite' | 'custom'. Picking 'custom' just switches the source
// of truth to perfCustom/Auto-Detect (seeded from whatever was active)
// and reveals the panel below.
function setPerformance(val){
    haptic([6]);
    if(val==='custom' && performancePreset!=='custom'){
        perfCustom = {...currentPerfValues()}; // seed custom from whatever was active (blur/shadows are always on in Custom)
        localStorage.setItem('perfCustom', JSON.stringify(perfCustom));
    }
    performancePreset = val;
    localStorage.setItem('performancePreset', val);
    applyAppearance();
}
// Flips one of the three grouped switches while in Custom mode — sets
// every underlying key in that group together (see PERF_GROUPS above).
function togglePerfGroup(group){
    if(performancePreset!=='custom') return;
    haptic([6]);
    const members = PERF_GROUPS[group];
    const newVal = !perfCustom[members[0]];
    members.forEach(k => perfCustom[k] = newVal);
    localStorage.setItem('perfCustom', JSON.stringify(perfCustom));
    applyAppearance();
}
function selectPalette(id){
    haptic([6]);
    currentPalette = id;
    localStorage.setItem('palette', id);
    applyAppearance();
}
function renderPaletteGrid(){
    const grid = document.getElementById('palette-grid');
    if(!grid) return;
    let html = PALETTES.map(p => `
        <div class="palette-swatch" onclick="selectPalette('${p.id}')" data-id="${p.id}">
            <div class="palette-swatch-circle" style="background:linear-gradient(135deg,${p.sw[0]},${p.sw[1]},${p.sw[2]});"></div>
            <span>${p.label}</span>
        </div>`).join('');
    html += `
        <div class="palette-swatch" onclick="selectPalette('custom')" data-id="custom">
            <div class="palette-swatch-circle custom-circle"><i class="fas fa-sliders"></i></div>
            <span>Custom</span>
        </div>`;
    grid.innerHTML = html;
}
// Appearance drop-down rows (Theme, Performance): one open at a time, the body unrolls smoothly
function apAccToggle(id){
    haptic([6]);
    const card = document.getElementById('ap-acc-' + id); if(!card) return;
    const willOpen = !card.classList.contains('open');
    document.querySelectorAll('#appearance-sheet .ap-acc.open').forEach(c => { c.classList.remove('open'); const b = c.querySelector('.ap-acc-head'); if(b) b.setAttribute('aria-expanded', 'false'); });
    if(willOpen){ card.classList.add('open'); const b = card.querySelector('.ap-acc-head'); if(b) b.setAttribute('aria-expanded', 'true'); setTimeout(() => card.scrollIntoView({ block:'nearest', behavior:'smooth' }), 120); }
}
function apAccSync(){
    const pal = PALETTES.find(p => p.id === currentPalette);
    const cur = document.getElementById('ap-theme-current'); if(cur) cur.textContent = pal ? pal.label : 'Custom';
    const dot = document.getElementById('ap-theme-dot');
    if(dot) dot.style.background = pal ? `linear-gradient(135deg,${pal.sw[0]},${pal.sw[1]},${pal.sw[2]})` : 'conic-gradient(#f87171,#fbbf24,#34d399,#60a5fa,#a78bfa,#f87171)';
    const pf = document.getElementById('ap-perf-current'); if(pf) pf.textContent = performancePreset === 'lite' ? 'Lite' : 'Custom';
}
function syncAppearanceUI(){
    apAccSync();
    document.querySelectorAll('#perf-segmented .segmented-btn').forEach(b=>{
        b.classList.toggle('active', b.dataset.value === performancePreset);
    });
    const customPanel = document.getElementById('perf-custom-options');
    if(customPanel) customPanel.style.display = (performancePreset==='custom') ? 'block' : 'none';
    if(performancePreset==='custom'){
        Object.keys(PERF_GROUPS).forEach(group=>{
            const el = document.getElementById('perf-toggle-'+group);
            if(el) el.classList.toggle('on', !!perfCustom[PERF_GROUPS[group][0]]);
        });
    }
    document.querySelectorAll('.palette-swatch').forEach(el=>{
        el.classList.toggle('selected', el.dataset.id === currentPalette);
    });
    document.querySelectorAll('.font-swatch').forEach(el=>{
        el.classList.toggle('selected', el.dataset.id === (el.dataset.target==='magazine' ? currentMagazineFont : currentAppFont));
    });
    const fontCur = document.getElementById('ap-font-current');
    if(fontCur){ const f = APP_FONTS.find(x => x.id === currentAppFont); fontCur.textContent = f ? f.label : ''; }
    const appSizeVal = document.getElementById('app-font-size-value');
    if(appSizeVal) appSizeVal.textContent = currentAppFontSize + '%';
    const appMinus = document.getElementById('app-font-size-minus'), appPlus = document.getElementById('app-font-size-plus');
    if(appMinus) appMinus.disabled = currentAppFontSize <= FONT_SIZE_MIN;
    if(appPlus) appPlus.disabled = currentAppFontSize >= FONT_SIZE_MAX;
    const magSizeVal = document.getElementById('magazine-font-size-value');
    if(magSizeVal) magSizeVal.textContent = currentMagazineFontSize + '%';
    const magMinus = document.getElementById('magazine-font-size-minus'), magPlus = document.getElementById('magazine-font-size-plus');
    if(magMinus) magMinus.disabled = currentMagazineFontSize <= FONT_SIZE_MIN;
    if(magPlus) magPlus.disabled = currentMagazineFontSize >= FONT_SIZE_MAX;
    const editor = document.getElementById('custom-palette-editor');
    if(editor) editor.style.display = (currentPalette === 'custom') ? 'block' : 'none';
    if(currentPalette === 'custom'){
        const pi=document.getElementById('custom-primary-input'), ai=document.getElementById('custom-accent-input'), bi=document.getElementById('custom-bg-input');
        if(pi) pi.value = customPaletteVals.primary;
        if(ai) ai.value = customPaletteVals.accent;
        if(bi) bi.value = customPaletteVals.bg;
    }
}


// ---- Custom palette: derive a full variable set from 3 picked colors ----
function hexToRgb(hex){
    hex = hex.replace('#','');
    if(hex.length===3) hex = hex.split('').map(c=>c+c).join('');
    const n = parseInt(hex,16);
    return { r:(n>>16)&255, g:(n>>8)&255, b:n&255 };
}
function rgbToHex(r,g,b){
    return '#' + [r,g,b].map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
}
function rgbToHsl(r,g,b){
    r/=255; g/=255; b/=255;
    const max=Math.max(r,g,b), min=Math.min(r,g,b);
    let h,s,l=(max+min)/2;
    if(max===min){ h=s=0; }
    else{
        const d=max-min;
        s = l>0.5 ? d/(2-max-min) : d/(max+min);
        switch(max){
            case r: h=(g-b)/d+(g<b?6:0); break;
            case g: h=(b-r)/d+2; break;
            default: h=(r-g)/d+4;
        }
        h/=6;
    }
    return { h:h*360, s:s*100, l:l*100 };
}
function hslToRgb(h,s,l){
    h/=360; s/=100; l/=100;
    let r,g,b;
    if(s===0){ r=g=b=l; }
    else{
        const hue2rgb=(p,q,t)=>{
            if(t<0)t+=1; if(t>1)t-=1;
            if(t<1/6) return p+(q-p)*6*t;
            if(t<1/2) return q;
            if(t<2/3) return p+(q-p)*(2/3-t)*6;
            return p;
        };
        const q = l<0.5 ? l*(1+s) : l+s-l*s;
        const p = 2*l-q;
        r=hue2rgb(p,q,h+1/3); g=hue2rgb(p,q,h); b=hue2rgb(p,q,h-1/3);
    }
    return { r:r*255, g:g*255, b:b*255 };
}
function hexToHsl(hex){ const {r,g,b}=hexToRgb(hex); return rgbToHsl(r,g,b); }
function hslToHex(h,s,l){ const {r,g,b}=hslToRgb(h,s,l); return rgbToHex(r,g,b); }
function lighten(hex, targetL){ const hsl=hexToHsl(hex); return hslToHex(hsl.h, Math.max(hsl.s,35), targetL); }

function writeCustomPaletteVars(){
    const c = customPaletteVals;
    const pr = hexToRgb(c.primary);
    const bgHsl = hexToHsl(c.bg);
    const bgFrom = hslToHex(bgHsl.h, Math.min(Math.max(bgHsl.s,35),75), 16);
    const bgMid  = hslToHex(bgHsl.h, Math.min(Math.max(bgHsl.s,25),55), 8);
    const bgTo   = hslToHex(bgHsl.h, Math.min(Math.max(bgHsl.s,20),45), 2);
    const orb3   = hslToHex(bgHsl.h, 55, 42);
    const heroSub = lighten(c.primary, 80);
    const s = document.body.style;
    s.setProperty('--bg', bgMid);
    s.setProperty('--bg-from', bgFrom);
    s.setProperty('--bg-mid', bgMid);
    s.setProperty('--bg-to', bgTo);
    s.setProperty('--orb1', c.primary);
    s.setProperty('--orb2', c.accent);
    s.setProperty('--orb3', orb3);
    s.setProperty('--primary', c.primary);
    s.setProperty('--primary-glow', `rgba(${pr.r},${pr.g},${pr.b},0.35)`);
    s.setProperty('--accent', c.accent);
    s.setProperty('--header-text', lighten(c.primary, 84));
    s.setProperty('--nav-active-bg', `rgba(${pr.r},${pr.g},${pr.b},0.20)`);
    s.setProperty('--nav-active-color', c.primary);
    s.setProperty('--nav-active-border', `rgba(${pr.r},${pr.g},${pr.b},0.45)`);
    s.setProperty('--hero-grad', `linear-gradient(135deg,#fff 0%,${heroSub} 50%,${c.accent} 100%)`);
    s.setProperty('--hero-sub', heroSub);
    s.setProperty('--table-rank1-bg', 'rgba(251,191,36,0.07)');
    s.setProperty('--particle-color', `${pr.r},${pr.g},${pr.b}`);
}
function clearCustomPaletteVars(){
    ['--bg','--bg-from','--bg-mid','--bg-to','--orb1','--orb2','--orb3','--primary','--primary-glow','--accent',
     '--header-text','--nav-active-bg','--nav-active-color','--nav-active-border','--hero-grad','--hero-sub',
     '--table-rank1-bg','--particle-color'].forEach(p=>document.body.style.removeProperty(p));
}
function applyCustomPalette(){
    customPaletteVals = {
        primary: document.getElementById('custom-primary-input').value,
        accent:  document.getElementById('custom-accent-input').value,
        bg:      document.getElementById('custom-bg-input').value,
    };
    localStorage.setItem('customPalette', JSON.stringify(customPaletteVals));
    if(currentPalette === 'custom') writeCustomPaletteVars();
}

// ============================================================
// PLAYBACK MODE — 'shuffle' | 'sequential' | 'single'
// ============================================================
let playbackMode = localStorage.getItem('playbackMode') || 'shuffle';
const PLAYBACK_MODES = {
    shuffle:    { icon:'fa-random',        label:'Shuffle'    },
    sequential: { icon:'fa-list-ol',        label:'Sequential' },
    single:     { icon:'fa-repeat',         label:'Repeat One' }
};

// ============================================================
// SETTINGS PANEL
// ============================================================
function syncSettingsUI(){
    const musicIcon=document.getElementById('settings-music-icon');
    const musicLabel=document.getElementById('settings-music-label');
    if(musicIcon&&musicLabel){
        musicIcon.className = musicMuted ? 'fas fa-volume-mute' : 'fas fa-music';
        musicLabel.textContent = musicMuted ? 'Music: Off' : 'Music: On';
        document.getElementById('settings-music-tile').classList.toggle('active', !musicMuted);
    }
    const modeIcon=document.getElementById('settings-mode-icon');
    const modeLabel=document.getElementById('settings-mode-label');
    if(modeIcon&&modeLabel){
        const m=PLAYBACK_MODES[playbackMode]||PLAYBACK_MODES.shuffle;
        modeIcon.className = 'fas '+m.icon;
        modeLabel.textContent = m.label;
    }
    if(typeof renderMusicPlayerUI==='function') renderMusicPlayerUI();
    syncAiAssistantUI();
    syncMusicPanelUI();
}

// ============================================================
// HARFS ASSISTANT on/off — hides the entry card on Overall (and blocks
// opening the chat) when switched off. Saved on this device.
// ============================================================
localStorage.removeItem('aiAssistant');   // the on/off switch was removed from Appearance — the Assistant is always available
let aiAssistantEnabled = true;
function syncAiAssistantUI(){
    document.body.classList.toggle('ai-disabled', !aiAssistantEnabled);
    const t=document.getElementById('ai-assistant-toggle');
    if(t) t.classList.toggle('on', aiAssistantEnabled);
}
function toggleAiAssistant(){
    haptic([8]);
    aiAssistantEnabled = !aiAssistantEnabled;
    localStorage.setItem('aiAssistant', aiAssistantEnabled ? 'on' : 'off');
    syncAiAssistantUI();
    showToast(aiAssistantEnabled ? 'HARFS Assistant on' : 'HARFS Assistant off', 'info', 1600);
}
syncAiAssistantUI(); // apply the saved choice on startup

// ============================================================
// HARFS MUSIC — always on (it used to be a beta switch). Settings: Appearance → Music.
// Saved on this device ('musicBeta' = 'on').
// ============================================================
let musicPanelEnabled = true;   // HARFS Music is a normal feature now (no beta switch)
function isMusicAdmin(){   // kept for older callers; the beta switch (not the account) now decides who sees Music
    return true;
}
function syncMusicPanelUI(instant){
    document.body.classList.toggle('music-panel-disabled', !musicPanelEnabled);
    const t = document.getElementById('music-panel-toggle');
    if(t) t.classList.toggle('on', musicPanelEnabled);
    if(typeof miniMusicRefresh === 'function') miniMusicRefresh();
    const pill = document.getElementById('ap-music-current'); if(pill) pill.textContent = (typeof miniPos !== 'undefined' && miniPos === 'top') ? 'CD' : '';
    if(typeof syncMusicPersonalizeUI === 'function') syncMusicPersonalizeUI();
}
function toggleMusicPanelVisibility(){
    haptic([8]);
    musicPanelEnabled = !musicPanelEnabled;
    localStorage.setItem('musicBeta', musicPanelEnabled ? 'on' : 'off');
    syncMusicPanelUI();
    const l = (typeof getAppLanguage==='function') ? getAppLanguage() : 'en';
    const msg = l==='fa'
        ? (musicPanelEnabled ? 'حرفس میوزیک (بتا) فعال شد' : 'حرفس میوزیک غیرفعال شد')
        : l==='es'
            ? (musicPanelEnabled ? 'HARFS Music (beta) activado' : 'HARFS Music desactivado')
            : (musicPanelEnabled ? 'HARFS Music (beta) on' : 'HARFS Music off');
    showToast(msg, 'info', 1600);
}
syncMusicPanelUI(true); // apply the saved choice on startup (no animation)

// Music page background glow (the moving colour blobs behind the player) — can be switched off here or from the Music page menu. Saved on this device.
let musicAmbientEnabled = localStorage.getItem('musicAmbient') !== 'off';
function syncMusicAmbientUI(){
    document.body.classList.toggle('mp-ambient-off', !musicAmbientEnabled);
    ['music-ambient-toggle','mp-menu-ambient-toggle'].forEach(id => { const t = document.getElementById(id); if(t) t.classList.toggle('on', musicAmbientEnabled); });
}
function toggleMusicAmbient(){
    haptic([8]);
    musicAmbientEnabled = !musicAmbientEnabled;
    localStorage.setItem('musicAmbient', musicAmbientEnabled ? 'on' : 'off');
    syncMusicAmbientUI();
    if(typeof mpSyncPlayerUI === 'function') mpSyncPlayerUI();
    showToast(musicAmbientEnabled ? 'Music background glow on' : 'Music background glow off', 'info', 1400);
}
syncMusicAmbientUI();

// ============================================================
// APP UPDATE — when a newer version has been published, a button appears at the bottom of Profile.
// Detected two ways: the service worker installs a new copy, or js/config.js on the server names a newer APP_VERSION.
// Nothing reloads by itself — the person taps the button when ready.
// ============================================================
const harfsUpdate = { ready:false, sw:false, state:'checking', busy:false, checking:false, compact:false, ct:0 };
const HARFS_UPD_T = {
    en:{ checking:'', latest:'', ready:'Tap to update', busy:'' },
    fa:{ checking:'', latest:'', ready:'برای به‌روزرسانی بزن', busy:'' },
    es:{ checking:'', latest:'', ready:'Toca para actualizar', busy:'' }
};
// spinner <-> tick <-> cloud: the old icon turns and shrinks away, the new one turns in. The bubble changes state at the same
// moment, so the spinner keeps spinning until it is gone.
function harfsUpdSwap(b, ic, cls, st){
    const key = cls + st; if(b._want === key) return; b._want = key;
    clearTimeout(b._t); if(b._out){ b._out.cancel(); b._out = null; }
    const apply = () => {
        ic.className = cls;
        if(b.dataset.state !== st){ b.dataset.state = st; const w = b.querySelector('.pf-upd-ic'); if(w){ w.classList.remove('pop'); void w.offsetWidth; w.classList.add('pop'); } }
    };
    const calm = document.hidden || !ic.animate || document.body.classList.contains('perf-no-anim') || document.body.classList.contains('lite-mode')
        || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if(calm || ic.className === cls){ apply(); return; }
    b._out = ic.animate([{ opacity:1, scale:'1', rotate:'0deg' }, { opacity:0, scale:'.25', rotate:'120deg' }], { duration:260, easing:'cubic-bezier(.5,0,.75,0)', fill:'forwards' });
    b._t = setTimeout(() => {
        apply(); b._out.cancel(); b._out = null;
        ic.animate([{ opacity:0, scale:'.25', rotate:'-120deg' }, { opacity:1, scale:'1', rotate:'0deg' }], { duration:460, easing:'cubic-bezier(.22,1.25,.36,1)' });
    }, 260);
}
function harfsUpdateUI(){
    document.body.classList.toggle('upd-ready', !!harfsUpdate.ready);
    const b = document.getElementById('settings-update-btn'); if(!b) return;
    const st = harfsUpdate.busy ? 'busy' : harfsUpdate.ready ? 'ready' : (harfsUpdate.checking ? 'checking' : 'latest');
    const l = getAppLanguage(), T = HARFS_UPD_T[l] || HARFS_UPD_T.en;
    const lbl = document.getElementById('settings-update-lbl'), ic = document.getElementById('settings-update-ic');
    if(lbl && lbl.textContent !== T[st]){ lbl.textContent = T[st]; lbl.classList.remove('swap'); void lbl.offsetWidth; lbl.classList.add('swap'); }
    harfsUpdate.compact = false; b.classList.remove('compact');
    const icon = 'fas ' + (st === 'latest' ? 'fa-circle-check' : st === 'ready' ? 'fa-cloud-arrow-down' : 'fa-rotate-right');
    if(ic) harfsUpdSwap(b, ic, icon, st); else b.dataset.state = st;
    harfsUpdate.state = st;
}
function harfsMarkUpdateReady(viaSw){
    if(viaSw) harfsUpdate.sw = true;
    if(harfsUpdate.ready) return;
    harfsUpdate.ready = true; harfsUpdateUI();
}
async function harfsCheckUpdate(){
    if(harfsUpdate.checking || harfsUpdate.busy) return;
    harfsUpdate.checking = true; harfsUpdateUI();
    const t0 = Date.now();
    try{
        const reg = ('serviceWorker' in navigator) ? await navigator.serviceWorker.getRegistration() : null;
        if(reg){ reg.update().catch(()=>{}); if(reg.waiting && navigator.serviceWorker.controller) harfsMarkUpdateReady(true); }
    }catch(e){}
    try{
        const res = await fetch('js/config.js?u=' + Date.now(), { cache:'no-store' });
        if(res.ok){
            const m = (await res.text()).match(/APP_VERSION\s*=\s*"v(\d+)"/), cur = String(APP_VERSION).match(/(\d+)/);
            if(m && cur && parseInt(m[1],10) > parseInt(cur[1],10)) harfsMarkUpdateReady(false);
        }
    }catch(e){}
    const wait = 1300 - (Date.now() - t0); if(wait > 0) await new Promise(r => setTimeout(r, wait));   // the spinner is always seen for a moment
    harfsUpdate.checking = false; harfsUpdateUI();
}
function harfsUpdateTap(){
    if(typeof haptic === 'function') haptic([8]);
    if(harfsUpdate.ready) harfsApplyUpdate(); else harfsCheckUpdate();
}
async function harfsApplyUpdate(){
    if(harfsUpdate.busy) return;
    harfsUpdate.busy = true; harfsUpdateUI();
    try{
        if(!harfsUpdate.sw && 'serviceWorker' in navigator){
            const reg = await navigator.serviceWorker.getRegistration();
            if(reg){
                await reg.update().catch(()=>{});
                if(reg.waiting) reg.waiting.postMessage({ type:'SKIP_WAITING' });
                await new Promise(r => { const f = () => r(); navigator.serviceWorker.addEventListener('controllerchange', f, { once:true }); setTimeout(f, 3500); });
            }
        }
    }catch(e){}
    location.reload();
}
if('serviceWorker' in navigator){
    navigator.serviceWorker.getRegistration().then(reg => {
        if(!reg) return;
        reg.addEventListener('updatefound', () => {
            const w = reg.installing; if(!w) return;
            w.addEventListener('statechange', () => { if((w.state === 'installed' || w.state === 'activated') && navigator.serviceWorker.controller) harfsMarkUpdateReady(true); });
        });
    }).catch(()=>{});
    // a new worker that took over while this page keeps running the old files
    let hadCtl = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if(hadCtl) harfsMarkUpdateReady(true); hadCtl = true; });
}
window.addEventListener('load', () => setTimeout(harfsCheckUpdate, 4000));
document.addEventListener('visibilitychange', () => { if(!document.hidden) harfsCheckUpdate(); });
setInterval(harfsCheckUpdate, 20*60*1000);

// Populates the Settings screen each time it's navigated to: team
// badge, admin tile visibility (Bayern only), current toggle states.
function renderSettingsScreen(){
    if(typeof harfsUpdateUI === 'function'){ harfsUpdateUI(); setTimeout(harfsCheckUpdate, 350); }
    initMusicPlayer();
    if(!PLAYLIST.length && typeof loadPlaylistFromGitHub==='function') loadPlaylistFromGitHub().then(renderMusicPlayerUI);
    syncSettingsUI();
    syncAppearanceUI();
    const badgeLogo=document.getElementById('settings-team-badge-logo');
    const badgeName=document.getElementById('settings-team-badge-name');
    const subtitle=document.getElementById('settings-account-subtitle');
    const logoutTile=document.getElementById('settings-logout-tile');
    harfsUpdateUI();
    const verEl=document.getElementById('settings-app-version'); if(verEl) verEl.textContent='HARFS v'+HARFS_VERSION_LABEL;
    const signinTile=document.getElementById('settings-signin-tile');
    if(loggedInTeam){
        if(badgeLogo) badgeLogo.src=`${teamLogoUrl(loggedInTeam)}`;
        if(badgeName) badgeName.textContent=TEAM_DISPLAY_NAMES[loggedInTeam]||loggedInTeam;
        if(subtitle) subtitle.textContent=SYMBOLIC_ROLES[loggedInTeam]||'HARFS League Account';
        if(logoutTile) logoutTile.style.display='flex';
        const devTile=document.getElementById('settings-devices-tile'); if(devTile) devTile.style.display='flex';
        const nTile=document.getElementById('settings-notif-tile'); if(nTile) nTile.style.display='flex';
        if(signinTile) signinTile.style.display='none';
    } else {
        // Logged out (the login screen is showing; there is no guest mode)
        if(badgeLogo) badgeLogo.removeAttribute('src');
        if(badgeName) badgeName.textContent='—';
        if(subtitle) subtitle.textContent='Not signed in';
        if(logoutTile) logoutTile.style.display='none';
        const devTile2=document.getElementById('settings-devices-tile'); if(devTile2) devTile2.style.display='none';
        const nTile2=document.getElementById('settings-notif-tile'); if(nTile2) nTile2.style.display='none';
        if(signinTile) signinTile.style.display='flex';
    }
    const adminSection=document.getElementById('settings-admin-section');
    if(adminSection) adminSection.style.display = (loggedInTeam==='Bayern') ? 'block' : 'none';
    const toolsSection=document.getElementById('settings-tools-section');
    if(toolsSection) toolsSection.style.display = (loggedInTeam && loggedInTeam!=='Bayern' && hasAnyTool()) ? 'flex' : 'none';
    const editToggle=document.getElementById('admin-edit-mode-toggle');
    if(editToggle) editToggle.classList.toggle('on', isAdminUnlocked);
    if(typeof renderLanguageGrid==='function') renderLanguageGrid();
    if(typeof applyAppLanguage==='function') applyAppLanguage();
}
// Flips Edit Mode on/off — this is the single switch for the
// Pin/Edit/Delete controls on Memories cards (see isAdminUnlocked usages).
function toggleAdminEditMode(){
    haptic([8]);
    isAdminUnlocked = !isAdminUnlocked;
    const editToggle=document.getElementById('admin-edit-mode-toggle');
    if(editToggle) editToggle.classList.toggle('on', isAdminUnlocked);
    showToast(isAdminUnlocked ? 'Edit Mode on' : 'Edit Mode off', 'info', 1600);
    // Refresh anything already on screen that depends on this flag
    if(document.getElementById('weird-screen')?.classList.contains('active')) renderWeirdEvents();
    if(typeof renderMbaSeasonView==='function') renderMbaSeasonView(); // CUP ✏️ buttons follow Edit Mode
    if(document.getElementById('magazine-screen')?.classList.contains('active') && typeof renderMagazineIssueNav==='function') renderMagazineIssueNav();
}

// ============================================================
// PLAYLIST SHEET — lists every track from PLAYLIST (same source the
// auto-player uses), lets the user tap one to play it immediately,
// and highlights whichever track is currently playing.
// ============================================================
function openPlaylistSheet(){
    haptic([6]);
    document.getElementById('playlist-sheet').classList.add('open');
    renderPlaylistSheet();
    if(!PLAYLIST.length){
        loadPlaylistFromGitHub().then(renderPlaylistSheet);
    }
}
function closePlaylistSheet(){
    haptic([6]);
    document.getElementById('playlist-sheet').classList.remove('open');
}
let playlistPicked = -1;   // the row just tapped → plays the pick animation once
function renderPlaylistSheet(){
    // the same list is drawn in the old sheet and in the bubble under the player (scroll position survives a re-draw)
    // Benyamin's songs are not part of it: they only live in HARFS Music (Home).
    const idxs = PLAYLIST.length ? profileIdxList() : [];
    [['playlist-list-container','playlist-track-count'],['mp-pl-list','mp-pl-count']].forEach(([listId,cntId])=>{
        const container=document.getElementById(listId); if(!container) return;
        const cnt=document.getElementById(cntId);
        if(cnt) cnt.textContent = PLAYLIST.length ? `${idxs.length} track${idxs.length===1?'':'s'}` : 'Loading…';
        if(!PLAYLIST.length){ container.innerHTML='<div class="playlist-empty"><span class="spinner"></span></div>'; return; }
        const keep=container.scrollTop;
        container.innerHTML=idxs.map((i,n)=>{
            const t=PLAYLIST[i];
            const isPlaying = i===currentTrackIndex && backgroundMusicStarted && !musicMuted;
            return `<div class="playlist-track-item ${isPlaying?'playing':''} ${i===playlistPicked?'picked':''}" style="--i:${Math.min(n,8)}" onclick="selectPlaylistTrack(${i})">
                <div class="playlist-track-icon ${isPlaying?'px-on':''}">${isPlaying ? '<span class="pl-px"></span>' : '<i class="fas fa-music"></i>'}</div>
                <div class="playlist-track-title">${escapeHtml(t.title)}</div>
            </div>`;
        }).join('');
        container.scrollTop=keep;
        if(typeof npxMountIn==='function') npxMountIn(container);   // the playing row gets the same pixel equaliser as the Now Playing bubble
    });
}
function selectPlaylistTrack(index){
    haptic([8]);
    if(musicMuted){
        musicMuted=false;
        localStorage.setItem('music','on');
    }
    playTrack(index);
    backgroundMusicStarted=true;
    syncSettingsUI();
    playlistPicked = index;
    renderPlaylistSheet();
    playlistPicked = -1;
    const badge = document.querySelector('#playlist-sheet .profile-icon-badge');
    if(badge){ badge.classList.remove('pl-hit'); void badge.offsetWidth; badge.classList.add('pl-hit'); }
}
// ============================================================
// MUSIC PLAYER (Settings) — drives the same <audio id="background-music"> the
// rest of the app uses. Play/pause == music on/off (same flag as before, so a
// paused player stays off after a reload, exactly like the old Music tile).
// ============================================================
function getMusicVolume(){
    const v=parseFloat(localStorage.getItem('musicVolume'));
    return isFinite(v) ? Math.min(1,Math.max(0,v)) : 0.15; // 0.15 = the app's old fixed volume
}
function fmtPlayerTime(s){
    if(!isFinite(s)||s<0) return '0:00';
    const m=Math.floor(s/60), sec=Math.floor(s%60);
    return m+':'+String(sec).padStart(2,'0');
}
let mpDragging=false, mpInited=false;
function setRangeFill(el,pct){ el.style.setProperty('--p', pct+'%'); }
function playerIsPlaying(){
    const bg=document.getElementById('background-music');
    return !!(bg && !bg.paused && !bg.ended && !musicMuted);
}
function renderMusicPlayerUI(){
    const root=document.getElementById('music-player');
    if(!root) return;
    const bg=document.getElementById('background-music');
    const playing=playerIsPlaying();
    const track=PLAYLIST[currentTrackIndex];
    const title=window.nowPlayingTitle || (track&&track.title) || 'Nothing playing';
    const titleEl=document.getElementById('mp-title');
    if(titleEl && titleEl.dataset.t!==title){
        titleEl.dataset.t=title;
        titleEl.innerHTML='<span></span>'; titleEl.firstChild.textContent=title;
        requestAnimationFrame(()=>{
            const sp=titleEl.firstChild; if(!sp) return;
            const over=sp.scrollWidth-titleEl.clientWidth;
            titleEl.classList.toggle('scroll', over>4);
            titleEl.style.setProperty('--mp-shift', (-over)+'px');
        });
    }
    const mode=PLAYBACK_MODES[playbackMode]||PLAYBACK_MODES.shuffle;
    const plIdx = PLAYLIST.length ? profileIdxList() : [], plPos = plIdx.indexOf(currentTrackIndex);
    document.getElementById('mp-sub').textContent = plIdx.length
        ? (plPos >= 0 ? `Track ${plPos+1} of ${plIdx.length} · ${mode.label}` : `${plIdx.length} tracks · ${mode.label}`) : 'HARFS Playlist';
    const shB=document.getElementById('mp-shuffle-btn'), rpB=document.getElementById('mp-repeat-btn');
    if(shB) shB.classList.toggle('on', playbackMode==='shuffle');
    if(rpB) rpB.classList.toggle('on', playbackMode==='single');
    document.getElementById('mp-play-icon').className='fas '+(playing?'fa-pause':'fa-play');
    document.getElementById('mp-art').classList.toggle('playing', playing);
    const vol=document.getElementById('mp-vol');
    if(vol && document.activeElement!==vol){ const v=Math.round(getMusicVolume()*100); vol.value=v; setRangeFill(vol,v); renderVolumeBadge(v); }
    renderMusicProgress();
}
function renderMusicProgress(){
    const bg=document.getElementById('background-music');
    const seek=document.getElementById('mp-seek');
    if(!bg||!seek||mpDragging) return;
    const dur=bg.duration, ok=isFinite(dur)&&dur>0;
    seek.disabled=!ok;
    const frac=ok ? Math.min(1,bg.currentTime/dur) : 0;
    seek.value=Math.round(frac*1000);
    setRangeFill(seek, frac*100);
    document.getElementById('mp-cur').textContent=fmtPlayerTime(ok?bg.currentTime:0);
    document.getElementById('mp-dur').textContent=fmtPlayerTime(ok?dur:0);
}
function initMusicPlayer(){
    if(mpInited) return;
    const bg=document.getElementById('background-music'), root=document.getElementById('music-player');
    if(!bg||!root) return;
    mpInited=true;
    const onScreen=()=>document.getElementById('settings-screen')?.classList.contains('active');
    ['play','pause','ended','loadedmetadata','durationchange','emptied'].forEach(ev=>bg.addEventListener(ev,()=>{ if(onScreen()) renderMusicPlayerUI(); }));
    bg.addEventListener('timeupdate',()=>{ if(onScreen()) renderMusicProgress(); });
    document.addEventListener('harfs-track',()=>{ if(onScreen()) renderMusicPlayerUI(); });

    const seek=document.getElementById('mp-seek');
    seek.addEventListener('pointerdown',()=>{ mpDragging=true; });
    seek.addEventListener('input',()=>{
        mpDragging=true;
        const dur=bg.duration; if(!isFinite(dur)||dur<=0) return;
        const f=seek.value/1000;
        setRangeFill(seek,f*100);
        document.getElementById('mp-cur').textContent=fmtPlayerTime(f*dur);
    });
    seek.addEventListener('change',()=>{
        const dur=bg.duration;
        if(isFinite(dur)&&dur>0) bg.currentTime=(seek.value/1000)*dur;
        mpDragging=false; renderMusicProgress();
    });
    ['pointerup','pointercancel'].forEach(ev=>seek.addEventListener(ev,()=>{ setTimeout(()=>{ mpDragging=false; },0); }));

    const vol=document.getElementById('mp-vol');
    vol.addEventListener('input',()=>{
        const v=vol.value/100;
        bg.volume=v; localStorage.setItem('musicVolume', String(v));
        setRangeFill(vol, vol.value);
        renderVolumeBadge(vol.value);
    });
    // the app's page-swipe listens on #app-container — keep slider drags from changing pages
    ['touchstart','touchend'].forEach(ev=>root.addEventListener(ev,e=>e.stopPropagation(),{passive:true}));
}
function playerEnsureOn(){
    if(musicMuted){ musicMuted=false; localStorage.setItem('music','on'); }
    backgroundMusicStarted=true;
}
function playerTogglePlay(){
    haptic([8]);
    const bg=document.getElementById('background-music'); if(!bg) return;
    if(playerIsPlaying()){ toggleMusic(); syncSettingsUI(); return; }       // pause (= music off)
    if(musicMuted){ toggleMusic(); syncSettingsUI(); return; }              // resume / first start
    // not muted but not playing (autoplay was blocked, or nothing started yet)
    backgroundMusicStarted=true;
    if(bg.src){ bg.play().catch(()=>{}); }
    else loadPlaylistFromGitHub().then(()=>playTrack(pickStartTrackIndex()));
    syncSettingsUI();
}
function playerStep(dir){
    const go=()=>{
        if(!PLAYLIST.length) return;
        playerEnsureOn();
        const next = (dir>0 && playbackMode==='shuffle') ? profileRandom(currentTrackIndex) : profileNeighbor(dir);
        if(next==null) return;
        playTrack(next);
        syncSettingsUI();
    };
    if(PLAYLIST.length) go(); else loadPlaylistFromGitHub().then(go);
}
function playerNext(){ haptic([8]); playerStep(1); }
function playerPrev(){
    haptic([8]);
    const bg=document.getElementById('background-music');
    if(bg && bg.currentTime>3 && !musicMuted){ bg.currentTime=0; renderMusicProgress(); return; } // restart first, like most players
    playerStep(-1);
}

// shuffle / repeat-one are two toggles; neither on = play in order (same three modes as before)
function setPlaybackModeTo(m, label){
    playbackMode = m;
    localStorage.setItem('playbackMode', playbackMode);
    syncSettingsUI();
    showToast(label, 'info', 1400);
}
function toggleShuffleMode(){ haptic([6]); playbackMode==='shuffle' ? setPlaybackModeTo('sequential','Playback: In order') : setPlaybackModeTo('shuffle','Playback: Shuffle'); }
function toggleRepeatMode(){ haptic([6]); playbackMode==='single' ? setPlaybackModeTo('sequential','Playback: In order') : setPlaybackModeTo('single','Playback: Repeat One'); }
function cyclePlaybackMode(){
    const order=['shuffle','sequential','single'];
    const idx=order.indexOf(playbackMode);
    playbackMode = order[(idx+1)%order.length];
    localStorage.setItem('playbackMode', playbackMode);
    syncSettingsUI();
    showToast('Playback: '+PLAYBACK_MODES[playbackMode].label, 'info', 1600);
}

// ============================================================
// TEAM EDIT — lets the logged-in team change its own display name and
// logo. The internal team key (TEAM_NAMES / loggedInTeam / the admin
// check for 'Bayern') never changes — only the customName/customLogo
// shown everywhere via TEAM_DISPLAY_NAMES / teamLogoUrl() (see
// syncTeamDisplayNames() in config.js). The actual GitHub write happens
// on the Cloudflare Worker (POST /team-profile) using a server-side
// secret — no GitHub PAT is ever stored in this browser for this flow,
// and the Worker only ever touches the authenticated team's own record.
// ============================================================
function openTeamEditSheet(){
    if(!loggedInTeam){ showToast('Log in first','error',2000); return; }
    ensureWalletFields(loggedInTeam);
    document.getElementById('team-edit-name-input').value = TEAM_DISPLAY_NAMES[loggedInTeam] || loggedInTeam;
    const shortInput = document.getElementById('team-edit-short-input');
    shortInput.value = mainLeagueData[loggedInTeam].customShort || '';
    shortInput.placeholder = deriveShortName(TEAM_DISPLAY_NAMES[loggedInTeam] || loggedInTeam) || 'Short name';
    peLoadFromProfile(loggedInTeam); // photo gallery editor — see js/profile-photos.js
    const sheet = document.getElementById('team-edit-sheet'), hbg = document.getElementById('team-edit-header-bg');
    sheet.dataset.team = loggedInTeam;                 // accent colour of the sheet
    if(hbg) hbg.dataset.team = loggedInTeam;           // the same cover the team shows on Home (css/effects.css)
    sheet.classList.add('open');
}
function closeTeamEditSheet(){
    document.getElementById('team-edit-sheet').classList.remove('open');
}
function resetTeamEditDefaults(){
    document.getElementById('team-edit-name-input').value = SYMBOLIC_DEFAULT_NAMES[loggedInTeam] || loggedInTeam;
    document.getElementById('team-edit-short-input').value = '';
    peClearAll(); // removes every photo -> default picture on save
}
async function saveTeamEdit(){
    if(!loggedInTeam) return;
    const btn = document.getElementById('team-edit-save-btn');
    const newName = document.getElementById('team-edit-name-input').value.trim();
    if(!newName){ showToast('Name cannot be empty','error',2000); return; }
    if(!harfsSessionToken){ showToast('Session expired — please log in again','error',2600); return; }

    btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Saving...';
    try{
        const newShort = [...document.getElementById('team-edit-short-input').value.trim()].slice(0,TEAM_SHORT_MAX).join('');
        const payload = { name: newName, short: newShort || null };
        await peBuildPayload(payload); // adds payload.logo (small main avatar) + payload.photos (gallery) when photos changed
        const sentPhotos = Array.isArray(payload.photos);

        const res = await fetch(`${HARFS_AUTH_API}/team-profile`, {
            method: 'POST',
            headers: { 'Content-Type':'application/json', 'Authorization': `Bearer ${harfsSessionToken}` },
            body: JSON.stringify(payload)
        });
        const data = await res.json().catch(()=>({}));
        if(!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);

        ensureWalletFields(loggedInTeam);
        mainLeagueData[loggedInTeam].customName = data.customName;
        mainLeagueData[loggedInTeam].customLogo = data.customLogo;
        // older Workers don't know about short names and omit the field — keep what was typed
        mainLeagueData[loggedInTeam].customShort = ('customShort' in data) ? data.customShort : (newShort || null);
        let photosNote = '';
        if('customPhotos' in data) mainLeagueData[loggedInTeam].customPhotos = Array.isArray(data.customPhotos) ? data.customPhotos : [];
        else if(sentPhotos) photosNote = 'main picture saved, but the Worker is not updated for photo galleries yet';
        syncTeamDisplayNames();

        closeTeamEditSheet();
        showToast(photosNote ? `Saved — ${photosNote}` : 'Team profile updated ✅', photosNote ? 'info' : 'success', photosNote ? 4200 : 2200);
        renderSettingsScreen();
        updateHeaderForLogin();
        if(document.getElementById('main-league-screen')?.classList.contains('active')) renderMainLeagueTable();
        if(document.getElementById('league-table-screen')?.classList.contains('active')) renderLeagueTable(leagueData);
    }catch(err){
        showToast(`Save failed: ${err.message||'unknown error'}`,'error',3600);
    }finally{
        btn.disabled = false; btn.innerHTML = '<i class="fas fa-check mr-2"></i>Save';
    }
}



// ---- Music player: the volume slider lives in a little vertical pop-up that opens from the speaker button ----
function renderVolumeBadge(v){
    v = Number(v)||0;
    const ic=document.getElementById('mp-vol-icon'), pct=document.getElementById('mp-vol-pct');
    if(ic) ic.className='fas '+(v===0?'fa-volume-xmark':v<50?'fa-volume-low':'fa-volume-high');
    if(pct) pct.textContent=v;
}
function toggleVolPop(e){
    if(e) e.stopPropagation();
    haptic([6]);
    closePlaylistPop();
    const pop=document.getElementById('mp-vol-pop'), btn=document.getElementById('mp-vol-btn'); if(!pop) return;
    const open=!pop.classList.contains('open');
    pop.classList.toggle('open', open);
    if(btn){ btn.setAttribute('aria-expanded', open?'true':'false'); btn.classList.toggle('on', open); }
}
function closeVolPop(){
    const pop=document.getElementById('mp-vol-pop'), btn=document.getElementById('mp-vol-btn');
    if(pop) pop.classList.remove('open');
    if(btn){ btn.setAttribute('aria-expanded','false'); btn.classList.remove('on'); }
}
document.addEventListener('click', closeVolPop);
document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeVolPop(); });


// ---- Playlist bubble (profile → music player): grows out of the playlist button, caret points at it ----
function togglePlaylistPop(e){
    if(e) e.stopPropagation();
    haptic([6]);
    const pop=document.getElementById('mp-pl-pop'), btn=document.getElementById('mp-pl-btn');
    if(!pop || !btn) return;
    if(pop.classList.contains('open')){ closePlaylistPop(); return; }
    closeVolPop();
    const br=btn.getBoundingClientRect();
    pop.classList.toggle('down', br.top < 250);          // only when there is really no room above the icon
    renderPlaylistSheet();
    if(!PLAYLIST.length) loadPlaylistFromGitHub().then(renderPlaylistSheet);
    pop.classList.add('open','entering');
    btn.classList.add('on'); btn.setAttribute('aria-expanded','true');
    clearTimeout(pop._enterT); pop._enterT=setTimeout(()=>pop.classList.remove('entering'), 900);
    const cur=pop.querySelector('.playlist-track-item.playing');
    if(cur) setTimeout(()=>cur.scrollIntoView({ block:'nearest' }), 60);
}
function closePlaylistPop(){
    const pop=document.getElementById('mp-pl-pop'), btn=document.getElementById('mp-pl-btn');
    if(pop) pop.classList.remove('open','entering');
    if(btn){ btn.classList.remove('on'); btn.setAttribute('aria-expanded','false'); }
}
document.addEventListener('click', closePlaylistPop);
document.addEventListener('keydown', e=>{ if(e.key==='Escape') closePlaylistPop(); });


// ---- Player stage: the whole top of the player is a clean LED-matrix equaliser (canvas). ----
// Columns of small rounded squares, bottom → top fading from the theme's main colour to its accent, one falling "peak" square per column,
// a faint unlit grid behind, and a thin glowing baseline. It is lively but smooth (fast attack, softer release, time-based so it looks the same
// at any frame rate) and is deliberately NOT locked to the beat of the track.
function mpxStageMake(stage){
    if(!stage) return;
    stage.querySelectorAll('canvas').forEach(c=>c.remove());
    const cv=document.createElement('canvas'); cv.className='mpx-canvas'; stage.appendChild(cv);
    const ctx=cv.getContext('2d'); if(!ctx) return;
    const CELL=+stage.dataset.cell||8, GAP=+stage.dataset.gap||3, PITCH=CELL+GAP, PADX=+stage.dataset.padx||14, BASE=+stage.dataset.base||16;   // data-cell / data-gap: the Music page uses bigger pixels          // BASE = room under the grid for the glowing line
    let W=0,H=0,cols=0,rows=0,x0=0,amp=0,raf=0,clock=0,prev=0,cP=[56,189,248],cA=[168,85,247];
    let val=[],peak=[],hold=[],ph=[];
    const still=()=>document.body.classList.contains('perf-no-anim') || document.body.classList.contains('lite-mode') || document.documentElement.classList.contains('lite-mode') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const probe=document.createElement('canvas'); probe.width=probe.height=1; const pc=probe.getContext('2d',{ willReadFrequently:true });
    function toRGB(str,fallback){ try{ pc.clearRect(0,0,1,1); pc.fillStyle='#000'; pc.fillStyle=str; pc.fillRect(0,0,1,1); const d=pc.getImageData(0,0,1,1).data; return [d[0],d[1],d[2]]; }catch(e){ return fallback; } }
    function colors(){ const cs=getComputedStyle(stage); cP=toRGB(cs.getPropertyValue('--primary').trim()||'#38bdf8',cP); cA=toRGB(cs.getPropertyValue('--accent').trim()||'#a855f7',cA); }
    function resize(){
        const r=stage.getBoundingClientRect(); if(!r.width) return;
        const dpr=Math.min(2,window.devicePixelRatio||1); W=r.width; H=r.height;
        cv.width=Math.round(W*dpr); cv.height=Math.round(H*dpr); ctx.setTransform(dpr,0,0,dpr,0,0);
        cols=Math.max(8,Math.floor((W-PADX*2+GAP)/PITCH)); rows=Math.max(4,Math.floor((H-BASE-10+GAP)/PITCH));
        x0=(W-(cols*PITCH-GAP))/2;
        if(val.length!==cols){ val=new Array(cols).fill(0); peak=new Array(cols).fill(0); hold=new Array(cols).fill(0); ph=Array.from({length:cols},(_,i)=>({ a:Math.random()*6.28, b:Math.random()*6.28, c:.8+Math.random()*.5 })); }
    }
    const rgb=(c,a)=>`rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;
    const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t];
    function cell(x,y,fill){ ctx.fillStyle=fill; ctx.beginPath(); if(ctx.roundRect) ctx.roundRect(x,y,CELL,CELL,2.2); else ctx.rect(x,y,CELL,CELL); ctx.fill(); }
    function draw(){
        if(!W||!H) return;
        ctx.clearRect(0,0,W,H);
        const top=H-BASE-rows*PITCH+GAP;                                  // y of the top row
        for(let i=0;i<cols;i++){
            const x=x0+i*PITCH, lit=val[i]*rows, full=Math.floor(lit), part=lit-full, pk=Math.min(rows-1,Math.floor(peak[i]*rows));
            for(let r=0;r<rows;r++){
                const y=top+(rows-1-r)*PITCH, f=rows>1?r/(rows-1):0;
                const col=mix(cP,cA,Math.pow(f,1.15));
                if(r<full) cell(x,y,rgb(col,1));
                else if(r===full && part>0.04) cell(x,y,rgb(col,part));    // top square fades in/out → smooth growth
                else if(r===pk && peak[i]>0.06) cell(x,y,rgb(mix(col,[255,255,255],.45),.95));   // falling peak square
                else cell(x,y,'rgba(255,255,255,0.045)');                    // unlit grid
            }
        }
        // thin glowing baseline with a soft reflection
        const by=H-BASE/2, g=ctx.createLinearGradient(x0,0,W-x0,0);
        g.addColorStop(0,rgb(cA,0)); g.addColorStop(.2,rgb(cA,.9)); g.addColorStop(.5,rgb(cP,1)); g.addColorStop(.8,rgb(cA,.9)); g.addColorStop(1,rgb(cA,0));
        ctx.fillStyle=g; ctx.fillRect(x0,by-1,W-x0*2,2);
        const rg=ctx.createLinearGradient(0,by,0,H); rg.addColorStop(0,rgb(cP,.22*(.3+amp))); rg.addColorStop(1,rgb(cP,0));
        ctx.fillStyle=rg; ctx.fillRect(x0,by+1,W-x0*2,H-by-1);
    }
    function step(dt){
        amp += ((stage.classList.contains('playing')?1:0)-amp)*Math.min(1,dt*5);
        clock += dt;
        const t=clock, swell=0.78+0.22*Math.sin(t*0.9), kA=1-Math.exp(-dt*16), kD=1-Math.exp(-dt*6.5);
        let moving=false;
        for(let i=0;i<cols;i++){
            const u=i/(cols-1), o=ph[i];
            const n=(Math.sin(t*3.1*o.c+o.a+i*.7)*.45 + Math.sin(t*5.3-o.b+i*.38)*.3 + Math.sin(t*1.7+u*7.5)*.45 + 1.2)/2.4;   // 0..1, quick but smooth
            const env=0.38+0.62*Math.pow(Math.sin(Math.PI*(0.1+0.8*u)),.7);
            const target=Math.min(1,Math.pow(Math.max(0,n),1.25)*env*swell*1.4)*amp;
            val[i]+= (target-val[i])*(target>val[i]?kA:kD);
            if(val[i]>=peak[i]){ peak[i]=val[i]; hold[i]=.18; } else if(hold[i]>0) hold[i]-=dt; else peak[i]=Math.max(val[i],peak[i]-dt*.7);
            if(val[i]>0.01 || peak[i]>0.03) moving=true;
        }
        return moving;
    }
    function frame(now){
        raf=0;
        if(!stage.offsetWidth){ prev=0; setTimeout(()=>{ if(!raf && !still()){ resize(); raf=requestAnimationFrame(frame); } },400); return; }
        if(!W) resize();
        const playing=stage.classList.contains('playing') && !document.hidden && !document.body.classList.contains('fx-paused');
        const dt=Math.min(.05,(now-(prev||now))/1000); prev=now;
        if(!playing) stage.dataset.idle='1'; else delete stage.dataset.idle;
        const moving=step(dt);
        draw();
        if(playing || moving || amp>0.01) raf=requestAnimationFrame(frame); else prev=0;
    }
    function staticPose(){
        const on=stage.classList.contains('playing');
        for(let i=0;i<cols;i++){ const u=i/(cols-1); val[i]=on?0.22+0.4*Math.pow(Math.sin(Math.PI*(0.1+0.8*u)),1.2)*(0.6+0.4*Math.sin(i*1.3)):0; peak[i]=val[i]+(on?.12:0); }
        amp=on?1:0; draw();
    }
    function sync(){
        colors(); resize();
        if(still()){ staticPose(); return; }
        if(!raf){ prev=0; raf=requestAnimationFrame(frame); }
    }
    new MutationObserver(sync).observe(stage,{ attributes:true, attributeFilter:['class'] });
    if(window.ResizeObserver) new ResizeObserver(()=>{ resize(); if(!raf) draw(); }).observe(stage);
    document.addEventListener('visibilitychange', sync);
    sync();
}
mpxStageMake(document.getElementById('mp-art'));        // Profile player
mpxStageMake(document.getElementById('hmp-stage'));     // HARFS Music page (same equaliser)
mpxStageMake(document.getElementById('ov-music-stage')); // Home → Music tile (pixel effect while a song plays)


// ============================================================
// APP LANGUAGE SELECTOR (Appearance Sheet) — Persian 🇮🇷, English 🇬🇧, Spanish 🇪🇸
// ============================================================
const HARFS_LANG_KEY = 'harfs_lang';
const HARFS_FLAGS_SVG = {
    fa: '<svg class="lang-flag-svg" viewBox="0 0 28 20" width="24" height="17" aria-hidden="true"><rect width="28" height="20" rx="3" fill="#fff"/><path d="M0 0h28v6.67H0z" fill="#239f40"/><path d="M0 13.33h28V20H0z" fill="#da0000"/><circle cx="14" cy="10" r="2.1" fill="none" stroke="#da0000" stroke-width="1.1"/><path d="M14 7.7v4.6" stroke="#da0000" stroke-width="1"/></svg>',
    en: '<svg class="lang-flag-svg" viewBox="0 0 28 20" width="24" height="17" aria-hidden="true"><rect width="28" height="20" rx="3" fill="#012169"/><path d="M0 0l28 20M28 0L0 20" stroke="#fff" stroke-width="3.4"/><path d="M0 0l28 20M28 0L0 20" stroke="#C8102E" stroke-width="1.8"/><path d="M14 0v20M0 10h28" stroke="#fff" stroke-width="5.4"/><path d="M14 0v20M0 10h28" stroke="#C8102E" stroke-width="3.2"/></svg>',
    es: '<svg class="lang-flag-svg" viewBox="0 0 28 20" width="24" height="17" aria-hidden="true"><rect width="28" height="20" rx="3" fill="#AA151B"/><rect y="5" width="28" height="10" fill="#F1BF00"/><rect x="6.5" y="7.2" width="3.2" height="5.2" rx="1.2" fill="#AA151B"/></svg>'
};
const HARFS_LANGS = [
    { code:'fa', name:'فارسی',   sub:'ایران',   emoji:'🇮🇷' },
    { code:'en', name:'English', sub:'UK / US', emoji:'🇬🇧' },
    { code:'es', name:'Español', sub:'España',  emoji:'🇪🇸' }
];
const HARFS_I18N = {
    en: {
        nav_home:'Home', nav_season:'Season', nav_assistant:'Assistant', nav_music:'Music', nav_profile:'Profile',
        subnav_league:'League', subnav_cup:'Cup',
        ov_podium_label:'Overall Ranking and Trophies',
        ov_mag_intro:'This week’s issue',
        tile_magazine:'Magazine', tile_cards:'Cards', tile_chat:'Chat', tile_moments:'Moments', tile_game:'Game', tile_records:'Records', tile_music:'Music',
        season_title:'Season', season_current:'Current Season', season_alltime:'All Time', schedule_title:'Schedule', match_history:'Match History', mh_show:'Show match history', mh_hide:'Hide match history', filter_all:'All',
        th_team:'Team', th_p:'P', th_w:'W', th_d:'D', th_l:'L', th_gf:'GF', th_ga:'GA', th_gd:'GD', th_pt:'PT',
        moments_title:'Golden Moments',
        profile_title:'Profile', account_sub:'HARFS League Account',
        sec_appearance:'Appearance & Sound', btn_appearance:'Appearance', btn_assistant:'HARFS Assistant', btn_music_panel:'HARFS Music',
        sec_language:'Language', ap_lang_sub:'Tap to choose app language',
        sec_quick:'Quick Access', q_emergency:'Emergency', q_notif:'Notifications', q_devices:'Devices', q_tools:'Tools',
        sec_account:'Account', btn_logout:'Log Out', btn_login:'Log In / Pick a Team',
        mp_nothing:'Nothing playing', mp_playlist:'HARFS Playlist',
        ap_title:'Appearance', ap_perf:'Performance', ap_lite:'Lite', ap_custom:'Custom',
        ap_glass:'Liquid Glass', ap_glass_sub:'Frosted blur, specular rims & lens depth',
        ap_bg:'Background Effects', ap_bg_sub:'Floating orbs & shimmer',
        ap_motion:'Motion', ap_motion_sub:'Slide/fade transitions between screens',
        ap_palette:'Theme', ap_features:'Features', ap_primary:'Primary', ap_accent:'Accent', ap_background:'Background',
        ap_app_font:'App Font', ap_mag_font:'Magazine Font',
        fed_title:'Federation & Owners', fed_sub:'The people behind HARFS · tap a photo to view',
        role_pres:'Federation President', role_owner:'Team Owner', role_fan:'Fan',
        tp_trophies:'Trophy Cabinet', tp_games:'Match Highlights', tp_records:'League Records',
        cards_title:'Cards', cards_sub:'Drag a card up into the box to use it · tap to enlarge',
        pl_title:'Playlist',
        te_title:'Edit Profile', te_name:'Name', te_photos:'Photos', te_reset:'Reset', te_save:'Save',
        sess_title:'Devices & Sessions', sess_sub:'Where you are signed in',
        lite_title:'Emergency & Offline', lite_sub:'Keep working when the internet is cut',
        notif_title:'Notifications', notif_sub:'Choose what HARFS may tell you',
        pick_season:'Select Season', pick_cup:'Select CUP Edition',
        ai_title:'HARFS Assistant', ai_sub:'Table · results · trends', ai_ph:'Type your message…',
        chat_title:'Chat', chat_members:'5 Members', chat_ph:'Write a message…',
        game_hub_title:'Games Library', game_offline_ready:'Offline Ready', game_online_only:'Online',
        game_check_updates:'Check Updates', game_checking:'Checking for updates & new games…', game_checking_short:'Syncing…',
        game_up_to_date:'All games are up to date & ready offline!',
        game_updated_toast:'Game update downloaded for offline play!',
        game_new_added_toast:'New game added & cached for offline play!',
        game_offline_mode_badge:'Offline Mode', game_loading:'Loading game…',
        game_offline_first_time:'Connect to the internet once to download all games for offline play.',
        game_sync_err:'Could not check updates right now'
    },
    fa: {
        nav_home:'خانه', nav_season:'فصل', nav_assistant:'دستیار', nav_music:'موزیک', nav_profile:'پروفایل',
        subnav_league:'لیگ', subnav_cup:'جام حذفی',
        ov_podium_label:'رده‌بندی کل و جام‌های قهرمانی',
        ov_mag_intro:'شمارهٔ این هفته',
        tile_magazine:'مجله', tile_cards:'کارت‌ها', tile_chat:'چت', tile_moments:'لحظات', tile_game:'بازی', tile_records:'رکوردها', tile_music:'موزیک',
        season_title:'فصل مسابقات', season_current:'فصل جاری', season_alltime:'تمام دوران', schedule_title:'برنامه بازی‌ها', match_history:'تاریخچه بازی‌ها', mh_show:'نمایش تاریخچه بازی‌ها', mh_hide:'پنهان کردن تاریخچه بازی‌ها', filter_all:'همه',
        th_team:'تیم', th_p:'ب', th_w:'ب', th_d:'م', th_l:'ش', th_gf:'گ‌ز', th_ga:'گ‌خ', th_gd:'ت‌گ', th_pt:'امتیاز',
        moments_title:'لحظات طلایی',
        profile_title:'پروفایل', account_sub:'حساب کاربری لیگ HARFS',
        sec_appearance:'ظاهر و صدا', btn_appearance:'ظاهر', btn_assistant:'دستیار هوشمند HARFS', btn_music_panel:'حرفس میوزیک',
        sec_language:'زبان برنامه', ap_lang_sub:'برای انتخاب زبان برنامه ضربه بزنید',
        sec_quick:'دسترسی سریع', q_emergency:'اضطراری', q_notif:'اعلان‌ها', q_devices:'دستگاه‌ها', q_tools:'ابزارها',
        sec_account:'حساب کاربری', btn_logout:'خروج از حساب', btn_login:'ورود / انتخاب تیم',
        mp_nothing:'آهنگی در حال پخش نیست', mp_playlist:'پلی‌لیست HARFS',
        ap_title:'ظاهر', ap_perf:'عملکرد گرافیکی', ap_lite:'سبک (Lite)', ap_custom:'سفارشی',
        ap_glass:'شیشه مایع (Liquid Glass)', ap_glass_sub:'مات‌شدگی شیشه‌ای، لبه‌های نوری و عمق لنز',
        ap_bg:'جلوه‌های پس‌زمینه', ap_bg_sub:'گوی‌های نوری شناور و درخشش محیطی',
        ap_motion:'انیمیشن و حرکت', ap_motion_sub:'انتقال نرم بین صفحات و پنل‌ها',
        ap_palette:'تم', ap_features:'امکانات', ap_primary:'رنگ اصلی', ap_accent:'رنگ مکمل', ap_background:'پس‌زمینه',
        ap_app_font:'فونت برنامه', ap_mag_font:'فونت مجله',
        fed_title:'فدراسیون و مالکین', fed_sub:'اعضای اصلی HARFS · برای بزرگ‌نمایی روی عکس بزنید',
        role_pres:'رئیس فدراسیون', role_owner:'مالک تیم', role_fan:'هوادار',
        tp_trophies:'ویترین افتخارات', tp_games:'نتایج برجسته', tp_records:'رکوردهای لیگ',
        cards_title:'کارت‌ها', cards_sub:'کارت را به بالا داخل کادر بکشید تا استفاده شود · برای بزرگ‌نمایی بزنید',
        pl_title:'لیست پخش موزیک',
        te_title:'ویرایش پروفایل', te_name:'نام تیم', te_photos:'تصاویر پروفایل', te_reset:'بازنشانی', te_save:'ذخیره',
        sess_title:'دستگاه‌ها و نشست‌ها', sess_sub:'دستگاه‌هایی که با این حساب وارد شده‌اند',
        lite_title:'حالت اضطراری و آفلاین', lite_sub:'ادامه کار با برنامه در زمان قطعی اینترنت',
        notif_title:'اعلان‌ها', notif_sub:'انتخاب اعلان‌های دریافتی از HARFS',
        pick_season:'انتخاب فصل', pick_cup:'انتخاب دوره جام حذفی',
        ai_title:'دستیار هوشمند HARFS', ai_sub:'جدول · نتایج · تحلیل روندها', ai_ph:'پیام خود را بنویسید…',
        chat_title:'چت گروهی', chat_members:'۵ عضو', chat_ph:'پیام بنویس…',
        game_hub_title:'مجموعه بازی‌ها', game_offline_ready:'آماده آفلاین', game_online_only:'آنلاین',
        game_check_updates:'بررسی آپدیت', game_checking:'در حال بررسی آپدیت و بازی جدید…', game_checking_short:'بروزرسانی…',
        game_up_to_date:'تمام بازی‌ها بروز و آماده اجرای آفلاین هستند!',
        game_updated_toast:'آپدیت جدید بازی‌ها دریافت و برای حالت آفلاین ذخیره شد!',
        game_new_added_toast:'بازی جدید پیدا شد و برای حالت آفلاین ذخیره گردید!',
        game_offline_mode_badge:'حالت آفلاین', game_loading:'در حال بارگذاری بازی…',
        game_offline_first_time:'برای دانلود و اجرای آفلاین بازی‌ها، یک بار به اینترنت متصل شوید.',
        game_sync_err:'خطا در بررسی آپدیت بازی‌ها'
    },
    es: {
        nav_home:'Inicio', nav_season:'Temporada', nav_assistant:'Asistente', nav_music:'Música', nav_profile:'Perfil',
        subnav_league:'Liga', subnav_cup:'Copa',
        ov_podium_label:'Clasificación General y Trofeos',
        ov_mag_intro:'Edición de esta semana',
        tile_magazine:'Revista', tile_cards:'Cartas', tile_chat:'Chat', tile_moments:'Momentos', tile_game:'Juegos', tile_records:'Récords', tile_music:'Música',
        season_title:'Temporada', season_current:'Temporada Actual', season_alltime:'Histórico', schedule_title:'Calendario', match_history:'Historial de Partidos', mh_show:'Mostrar historial de partidos', mh_hide:'Ocultar historial de partidos', filter_all:'Todos',
        th_team:'Equipo', th_p:'PJ', th_w:'G', th_d:'E', th_l:'P', th_gf:'GF', th_ga:'GC', th_gd:'DG', th_pt:'PTS',
        moments_title:'Momentos Dorados',
        profile_title:'Perfil', account_sub:'Cuenta de Liga HARFS',
        sec_appearance:'Apariencia y Sonido', btn_appearance:'Apariencia', btn_assistant:'Asistente HARFS', btn_music_panel:'HARFS Music',
        sec_language:'Idioma', ap_lang_sub:'Toca para elegir el idioma de la app',
        sec_quick:'Acceso Rápido', q_emergency:'Emergencia', q_notif:'Alertas', q_devices:'Dispositivos', q_tools:'Herramientas',
        sec_account:'Cuenta', btn_logout:'Cerrar Sesión', btn_login:'Iniciar Sesión / Elegir Equipo',
        mp_nothing:'Nada reproduciéndose', mp_playlist:'Lista HARFS',
        ap_title:'Apariencia', ap_perf:'Rendimiento', ap_lite:'Ligero', ap_custom:'Personalizado',
        ap_glass:'Liquid Glass', ap_glass_sub:'Desenfoque esmerilado, bordes especulares y lente',
        ap_bg:'Efectos de Fondo', ap_bg_sub:'Orbes flotantes y brillo ambiental',
        ap_motion:'Movimiento', ap_motion_sub:'Transiciones suaves entre pantallas',
        ap_palette:'Tema', ap_features:'Funciones', ap_primary:'Primario', ap_accent:'Acento', ap_background:'Fondo',
        ap_app_font:'Fuente de la App', ap_mag_font:'Fuente de la Revista',
        fed_title:'Federación y Propietarios', fed_sub:'Las personas detrás de HARFS · toca una foto para ver',
        role_pres:'Presidente de la Federación', role_owner:'Propietario de Equipo', role_fan:'Aficionado',
        tp_trophies:'Vitrina de Trofeos', tp_games:'Partidos Destacados', tp_records:'Récords de la Liga',
        cards_title:'Cartas', cards_sub:'Arrastra una carta hacia el recuadro para usarla · toca para ampliar',
        pl_title:'Lista de Reproducción',
        te_title:'Editar Perfil', te_name:'Nombre', te_photos:'Fotos', te_reset:'Restablecer', te_save:'Guardar',
        sess_title:'Dispositivos y Sesiones', sess_sub:'Dónde has iniciado sesión',
        lite_title:'Emergencia y Offline', lite_sub:'Sigue trabajando sin conexión a internet',
        notif_title:'Notificaciones', notif_sub:'Elige qué notificaciones recibir de HARFS',
        pick_season:'Seleccionar Temporada', pick_cup:'Seleccionar Edición de Copa',
        ai_title:'Asistente HARFS', ai_sub:'Tabla · resultados · tendencias', ai_ph:'Escribe tu mensaje…',
        chat_title:'Chat Grupal', chat_members:'5 Miembros', chat_ph:'Escribe un mensaje…',
        game_hub_title:'Centro de Juegos', game_offline_ready:'Listo Offline', game_online_only:'En línea',
        game_check_updates:'Actualizar', game_checking:'Buscando actualizaciones y juegos nuevos…', game_checking_short:'Sincronizando…',
        game_up_to_date:'¡Todos los juegos están actualizados y listos sin conexión!',
        game_updated_toast:'¡Actualización de juego descargada para modo offline!',
        game_new_added_toast:'¡Nuevo juego añadido y guardado para jugar sin conexión!',
        game_offline_mode_badge:'Modo Offline', game_loading:'Cargando juego…',
        game_offline_first_time:'Conéctate a internet una vez para descargar los juegos.',
        game_sync_err:'No se pudieron buscar actualizaciones'
    }
};

// Dynamic phrase translation map for CUP, Schedule, Cards, Notifications, Devices, Emergency & Modals
const HARFS_DYNAMIC_PHRASES = {
    fa: [
        ['Federation President', 'رئیس فدراسیون'],
        ['Team Owner', 'مالک تیم'],
        ['Fan', 'هوادار'],
        ['Tap for Trophy Cabinet & Record', 'مشاهده ویترین افتخارات و رکوردها'],
        ['No matches yet', 'هنوز مسابقه‌ای ثبت نشده است'],
        ['No games played yet', 'هنوز مسابقه‌ای انجام نشده است'],
        ['Match history', 'تاریخچه بازی‌ها'],
        ['Decided', 'تعیین‌شده'],
        ['Upcoming', 'در پیش'],
        ['Waiting for the semifinals', 'در انتظار پایان نیمه‌نهایی'],
        ['To be decided', 'نامشخص'],
        ['Played', 'انجام‌شده'],
        ['To play', 'در انتظار بازی'],
        ['Third place', 'رده‌بندی (مقام سوم)'],
        ['Super Cup', 'سوپرجام'],
        ['No Super Cup recorded', 'سوپرجامی ثبت نشده است'],
        ['Not played', 'برگزار نشده'],
        ['To be played after the CUP final', 'پس از فینال جام حذفی برگزار می‌شود'],
        ['League champion vs CUP champion', 'قهرمان لیگ در برابر قهرمان جام حذفی'],
        ['Add game result', 'ثبت نتیجه بازی'],
        ['Add result', 'ثبت نتیجه'],
        ['Active ✓', 'فعال ✓'],
        ['Use in next game', 'استفاده در بازی بعد'],
        ['No cards in your hand right now.', 'در حال حاضر کارتی در دست شما نیست.'],
        ['Drag a card here to use it in your next game', 'کارت را اینجا بکشید تا در بازی بعدی استفاده شود'],
        ['Drag a card back here to keep it', 'برای نگه‌داشتن، کارت را به اینجا برگردانید'],
        ['Log in with your team to see your cards.', 'برای مشاهده کارت‌ها با حساب تیم خود وارد شوید.'],
        ['Verify & Repair', 'بررسی و تعمیر خودکار'],
        ['Danger zone', 'بخش حساس (خطر)'],
        ['Coming up', 'بازی‌های پیش رو'],
        ['No season is running.', 'فصلی در حال اجرا نیست.'],
        ['This device', 'همین دستگاه'],
        ['Notifications are ON', 'اعلان‌ها روشن هستند'],
        ['Notifications are OFF', 'اعلان‌ها خاموش هستند'],
        ['Notify me about', 'ارسال اعلان برای'],
        ['New magazine issue', 'شماره جدید مجله'],
        ['When a new HARFS Weekly Magazine is published', 'هنگام انتشار شماره جدید مجله هفتگی HARFS'],
        ['New Golden Moment', 'لحظه طلایی جدید'],
        ['When a new post is added to Moments', 'هنگام ثبت پست جدید در لحظات طلایی'],
        ['Matchweek reminder', 'یادآور بازی‌های هفته'],
        ['Every Thursday evening: this week’s games', 'پنجشنبه‌شب‌ها: یادآوری بازی‌های هفته جاری'],
        ['Magazine comments', 'نظرات مجله'],
        ['Every new comment under a magazine issue', 'هنگام ثبت نظر جدید زیر مجله'],
        ['Chat messages', 'پیام‌های چت'],
        ['Every new message in the HARFS group chat', 'هنگام ارسال پیام جدید در چت گروهی'],
        ['Unread message count', 'تعداد پیام‌های خوانده‌نشده'],
        ['In-app message banner', 'بنر پیام داخل برنامه'],
        ['Send a test notification', 'ارسال اعلان آزمایشی'],
        ['Sign out all other devices', 'خروج از تمام دستگاه‌های دیگر'],
        ['active now', 'هم‌اکنون فعال'],
        ['Emergency mode', 'حالت اضطراری'],
        ['Update local copy now', 'بروزرسانی نسخه محلی'],
        ['Share over Wi-Fi', 'اشتراک‌گذاری با Wi-Fi'],
        ['Sync to GitHub', 'همگام‌سازی با گیت‌هاب'],
        ['Make the lite app file', 'ساخت فایل نسخه سبک (Lite)'],
        ['Export edits file', 'خروجی گرفتن از تغییرات'],
        ['Import edits file', 'بارگذاری فایل تغییرات'],
        ['Stored files', 'فایل‌های ذخیره‌شده'],
        ['all synced', 'کاملاً همگام'],
        ['files copied', 'فایل کپی‌شده']
    ],
    es: [
        ['Federation President', 'Presidente de la Federación'],
        ['Team Owner', 'Propietario de Equipo'],
        ['Fan', 'Aficionado'],
        ['Tap for Trophy Cabinet & Record', 'Ver vitrina de trofeos y récords'],
        ['No matches yet', 'Aún no hay partidos'],
        ['No games played yet', 'Aún no se han jugado partidos'],
        ['Match history', 'Historial de partidos'],
        ['Decided', 'Decidido'],
        ['Upcoming', 'Próximo'],
        ['Waiting for the semifinals', 'Esperando las semifinales'],
        ['To be decided', 'Por definir'],
        ['Played', 'Jugado'],
        ['To play', 'Por jugar'],
        ['Third place', 'Tercer puesto'],
        ['Super Cup', 'Supercopa'],
        ['No Super Cup recorded', 'Sin Supercopa registrada'],
        ['Not played', 'No jugado'],
        ['To be played after the CUP final', 'Se juega tras la final de Copa'],
        ['League champion vs CUP champion', 'Campeón de Liga vs Campeón de Copa'],
        ['Add game result', 'Añadir resultado'],
        ['Add result', 'Añadir resultado'],
        ['Active ✓', 'Activa ✓'],
        ['Use in next game', 'Usar en el próximo partido'],
        ['No cards in your hand right now.', 'No tienes cartas en tu mano ahora mismo.'],
        ['Drag a card here to use it in your next game', 'Arrastra una carta aquí para usarla en tu próximo partido'],
        ['Drag a card back here to keep it', 'Arrastra una carta de vuelta aquí para guardarla'],
        ['Log in with your team to see your cards.', 'Inicia sesión con tu equipo para ver tus cartas.'],
        ['Verify & Repair', 'Verificar y Reparar'],
        ['Danger zone', 'Zona de peligro'],
        ['Coming up', 'Próximos partidos'],
        ['No season is running.', 'No hay temporada en curso.'],
        ['This device', 'Este dispositivo'],
        ['Notifications are ON', 'Notificaciones ACTIVADAS'],
        ['Notifications are OFF', 'Notificaciones DESACTIVADAS'],
        ['Notify me about', 'Notificarme sobre'],
        ['New magazine issue', 'Nueva edición de la revista'],
        ['New Golden Moment', 'Nuevo Momento Dorado'],
        ['Matchweek reminder', 'Recordatorio de jornada'],
        ['Magazine comments', 'Comentarios de la revista'],
        ['Chat messages', 'Mensajes del chat'],
        ['Unread message count', 'Contador de mensajes no leídos'],
        ['In-app message banner', 'Banner de mensajes en la app'],
        ['Send a test notification', 'Enviar notificación de prueba'],
        ['Sign out all other devices', 'Cerrar sesión en otros dispositivos'],
        ['active now', 'activo ahora'],
        ['Emergency mode', 'Modo de emergencia'],
        ['Update local copy now', 'Actualizar copia local'],
        ['Share over Wi-Fi', 'Compartir por Wi-Fi'],
        ['Sync to GitHub', 'Sincronizar con GitHub'],
        ['Make the lite app file', 'Crear archivo Lite'],
        ['Export edits file', 'Exportar cambios'],
        ['Import edits file', 'Importar cambios'],
        ['Stored files', 'Archivos guardados'],
        ['all synced', 'todo sincronizado'],
        ['files copied', 'archivos copiados']
    ]
};

function getAppLanguage(){
    const saved = localStorage.getItem(HARFS_LANG_KEY);
    return HARFS_I18N[saved] ? saved : 'en';
}
function harfsT(key){
    const lang = getAppLanguage();
    return (HARFS_I18N[lang] && HARFS_I18N[lang][key]) || HARFS_I18N.en[key] || key;
}
window.harfsT = harfsT;
window.getAppLanguage = getAppLanguage;

function toggleLanguageOptions(force){
    haptic([6]);
    const grid = document.getElementById('settings-lang-grid');
    const btn  = document.getElementById('appearance-lang-btn');
    const chev = document.getElementById('ap-lang-chevron');
    if(!grid || !btn) return;
    const willOpen = force !== undefined ? force : grid.hidden;
    btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    btn.classList.toggle('open', willOpen);
    if(chev){ chev.style.transition = 'transform .45s cubic-bezier(.22,1,.36,1)'; chev.style.transform = willOpen ? 'rotate(180deg)' : ''; }
    const motion = !document.body.classList.contains('perf-no-anim') && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) && grid.animate;
    grid.getAnimations && grid.getAnimations().forEach(a=>a.cancel());
    if(willOpen){
        renderLanguageGrid();
        grid.hidden = false;
        if(!motion) return;
        // the list unrolls from the button: height + fade, then the language cards pop in one after another
        const h = grid.scrollHeight;
        grid.style.overflow = 'hidden';
        const a = grid.animate([{ height:'0px', opacity:0, transform:'translateY(-10px)' },{ height:h+'px', opacity:1, transform:'none' }], { duration:460, easing:'cubic-bezier(.22,1,.36,1)' });
        a.onfinish = a.oncancel = ()=>{ grid.style.overflow = ''; };
        [...grid.children].forEach((c,i)=>c.animate([{ opacity:0, transform:'translateY(12px) scale(.95)' },{ opacity:1, transform:'none' }], { duration:420, delay:70+i*45, easing:'cubic-bezier(.22,1,.36,1)', fill:'backwards' }));
    } else {
        if(!motion){ grid.hidden = true; return; }
        const h = grid.offsetHeight;
        grid.style.overflow = 'hidden';
        const a = grid.animate([{ height:h+'px', opacity:1, transform:'none' },{ height:'0px', opacity:0, transform:'translateY(-8px)' }], { duration:320, easing:'cubic-bezier(.4,0,.2,1)' });
        a.onfinish = ()=>{ grid.hidden = true; grid.style.overflow = ''; };
        a.oncancel = ()=>{ grid.style.overflow = ''; };
    }
}

function renderLanguageGrid(){
    const grid = document.getElementById('settings-lang-grid');
    const cur  = document.getElementById('ap-lang-current');
    const active = getAppLanguage();
    const activeObj = HARFS_LANGS.find(l=>l.code===active) || HARFS_LANGS[1];
    if(cur){
        cur.innerHTML = `<span class="lang-cur-flag">${HARFS_FLAGS_SVG[activeObj.code]}</span><b>${activeObj.name}</b>`;
    }
    if(!grid) return;
    grid.innerHTML = HARFS_LANGS.map(l=>{
        const isOn = l.code === active;
        return `<button type="button" class="settings-lang-card ${isOn?'active':''}" role="radio" aria-checked="${isOn}" onclick="selectAppLanguage('${l.code}')">
            <span class="settings-lang-flag" title="${l.emoji}">${HARFS_FLAGS_SVG[l.code]}<b class="settings-lang-emoji">${l.emoji}</b></span>
            <span class="settings-lang-text">
                <b class="settings-lang-name">${l.name}</b>
                <small class="settings-lang-sub">${l.sub}</small>
            </span>
            <span class="settings-lang-check"><i class="fas fa-check"></i></span>
        </button>`;
    }).join('');
}

function selectAppLanguage(code){
    if(!HARFS_I18N[code]) return;
    haptic([8]);
    localStorage.setItem(HARFS_LANG_KEY, code);
    renderLanguageGrid();
    applyAppLanguage();
    toggleLanguageOptions(false);
    const chosen = HARFS_LANGS.find(l=>l.code===code);
    if(chosen && typeof showToast==='function'){
        showToast(`${chosen.emoji} ${chosen.name}`, 'info', 1600);
    }
}

let _langApplying = false;
function translateDynamicContainer(root, lang){
    if(!root || lang === 'en') return;
    const pairs = HARFS_DYNAMIC_PHRASES[lang];
    if(!pairs) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let node;
    while((node = walker.nextNode())){
        const raw = node.nodeValue;
        if(!raw || !raw.trim()) continue;
        let updated = raw;
        for(const [enStr, locStr] of pairs){
            if(updated.includes(enStr)) updated = updated.split(enStr).join(locStr);
        }
        if(lang === 'fa'){
            updated = updated
                .replace(/\bSemifinal (\d+)/g, 'نیمه‌نهایی $1')
                .replace(/\bFirst to (\d+)/g, 'اولین به $1 برد')
                .replace(/\bMatchweek (\d+)/g, 'هفته $1')
                .replace(/\bSeason (\d+)/g, 'فصل $1')
                .replace(/\bEdition #?(\d+)/g, 'دوره $1')
                .replace(/(\d+)\/(\d+) cards active for your next game/g, '$1 از $2 کارت برای بازی بعدی شما فعال است');
        } else if(lang === 'es'){
            updated = updated
                .replace(/\bFirst to (\d+)/g, 'Primero a $1')
                .replace(/\bMatchweek (\d+)/g, 'Jornada $1')
                .replace(/\bSeason (\d+)/g, 'Temporada $1')
                .replace(/\bEdition #?(\d+)/g, 'Edición $1')
                .replace(/(\d+)\/(\d+) cards active for your next game/g, '$1/$2 cartas activas para tu próximo partido');
        }
        if(updated !== raw) node.nodeValue = updated;
    }
}

function applyAppLanguage(){
    if(_langApplying) return;
    _langApplying = true;
    try{
        const lang = getAppLanguage();
        document.body.setAttribute('data-lang', lang);
        renderLanguageGrid();

        const setTxt = (sel, key)=>{
            const el = document.querySelector(sel);
            if(el) el.textContent = harfsT(key);
        };
        const setPh = (sel, key)=>{
            const el = document.querySelector(sel);
            if(el) el.setAttribute('placeholder', harfsT(key));
        };

        // 1. Bottom nav & Season subnav
        setTxt('#nav-main span', 'nav_home');
        setTxt('#nav-season span', 'nav_season');
        setTxt('#ov-season-label', 'nav_season');
        setTxt('#nav-admin-label', 'nav_music');
        setTxt('#ov-ai-tile-label', 'nav_assistant');
        setTxt('#nav-settings span', 'nav_profile');
        setTxt('#season-subnav [data-tab="league"] span', 'subnav_league');
        setTxt('#season-subnav [data-tab="cup"] span', 'subnav_cup');

        // 2. Home screen
        const ovLbl = document.querySelector('#main-league-screen .ov-label span');
        if(ovLbl) ovLbl.innerHTML = `<i class="fas fa-trophy"></i>${harfsT('ov_podium_label')}`;
        { const mt=document.getElementById('ov-mag-title'); if(!(mt && (mt.dataset.break==='1' || mt.dataset.issue==='1'))) setTxt('#ov-mag-title .ov-intro-txt', 'ov_mag_intro'); }   // "FIFADay Break" stays when there is no new issue this week
        setTxt('.ov-tile-mag span', 'tile_magazine');
        setTxt('.ov-tile-cards span', 'tile_cards');
        setTxt('.ov-tile-chat span', 'tile_chat');
        setTxt('.ov-tile-moments span', 'tile_moments');
        setTxt('.ov-tile-game span', 'tile_game');
        setTxt('.ov-tile-records span', 'tile_records');
        setTxt('.ov-tile-music span', 'tile_music');
        setTxt('#music-panel-toggle-lbl', 'btn_music_panel');
        if(typeof renderMusicPage==='function' && document.getElementById('music-screen')?.classList.contains('active')) renderMusicPage();
        if(typeof updateHomeMusicTile==='function') updateHomeMusicTile();

        // 3. Season & Standings Table & Match History
        const sTitle = document.getElementById('season-screen-title');
        if(sTitle && document.body.getAttribute('data-season-tab') !== 'cup'){
            sTitle.textContent = (typeof seasonViewTitle === 'function')
                ? seasonViewTitle(document.body.getAttribute('data-season-view') === 'schedule' ? 'schedule' : 'main')
                : harfsT('season_title');
        }
        const ths = document.querySelectorAll('#league-table-screen .season-table thead th');
        if(ths.length >= 11){
            ths[1].textContent = harfsT('th_team');
            ths[3].textContent = harfsT('th_p');
            ths[4].textContent = harfsT('th_w');
            ths[5].textContent = harfsT('th_d');
            ths[6].textContent = harfsT('th_l');
            ths[7].textContent = harfsT('th_gf');
            ths[8].textContent = harfsT('th_ga');
            ths[9].textContent = harfsT('th_gd');
            ths[10].textContent = harfsT('th_pt');
        }
        const pillLbl = document.getElementById('season-pill-label');
        if(pillLbl && window.seasonAllTime){
            pillLbl.textContent = harfsT('season_alltime');
        } else if(pillLbl && (typeof currentSeasonIdx === 'undefined' || currentSeasonIdx === 0)){
            pillLbl.textContent = (typeof seasonCurrentLabel==='function') ? seasonCurrentLabel() : harfsT('season_current');
        }
        const histTitle = document.getElementById('season-history-title');
        if(histTitle) histTitle.innerHTML = `<i class="fas fa-history"></i> ${harfsT('match_history')}`;
        const allChip = document.querySelector('#season-history-filter-bar .chip');
        if(allChip) allChip.textContent = harfsT('filter_all');
        setTxt('#weird-screen .league-header h2', 'moments_title');

        // 4. Profile / Settings screen
        setTxt('#settings-screen .settings-screen-header h2', 'profile_title');
        const sub = document.getElementById('settings-account-subtitle');
        if(sub && loggedInTeam && !SYMBOLIC_ROLES[loggedInTeam]) sub.textContent = harfsT('account_sub');

        const secLabels = document.querySelectorAll('#settings-screen > .w-full > .settings-section-label');
        if(secLabels[0]) secLabels[0].textContent = harfsT('sec_appearance');
        if(secLabels[1]) secLabels[1].textContent = harfsT('sec_quick');
        if(secLabels[2]) secLabels[2].textContent = harfsT('sec_account');

        setTxt('#settings-screen .settings-page-tile[onclick*="openAppearanceSheet"] span', 'btn_appearance');
        const aiTitle = document.getElementById('ap-ai-title');
        if(aiTitle) aiTitle.textContent = harfsT('btn_assistant');

        setTxt('#settings-lite-tile span', 'q_emergency');
        setTxt('#settings-notif-tile span', 'q_notif');
        setTxt('#settings-devices-tile span', 'q_devices');
        setTxt('#settings-tools-section span', 'q_tools');
        setTxt('#settings-logout-tile span', 'btn_logout');
        setTxt('#settings-signin-tile span', 'btn_login');

        // 5. Appearance Sheet (#appearance-sheet)
        setTxt('#appearance-sheet .team-picker-title', 'ap_title');
        setTxt('#ap-lbl-theme', 'ap_palette');
        setTxt('#ap-lbl-perf', 'ap_perf');
        setTxt('#ap-lbl-features', 'ap_features');
        setTxt('#ap-lbl-appfont', 'ap_app_font');
        setTxt('#ap-lbl-magfont', 'ap_mag_font');
        const liteBtn = document.querySelector('#perf-segmented [data-value="lite"]');
        if(liteBtn) liteBtn.innerHTML = `<i class="fas fa-leaf"></i> ${harfsT('ap_lite')}`;
        const custBtn = document.querySelector('#perf-segmented [data-value="custom"]');
        if(custBtn) custBtn.innerHTML = `<i class="fas fa-sliders"></i> ${harfsT('ap_custom')}`;
        const perfRows = document.querySelectorAll('#perf-group-toggles .perf-option-row');
        [['ap_glass','ap_glass_sub'],['ap_bg','ap_bg_sub'],['ap_motion','ap_motion_sub']].forEach(([t,sub],i) => {
            const r = perfRows[i]; if(!r) return;
            r.querySelector('.perf-option-title').textContent = harfsT(t);
            r.querySelector('.perf-option-sub').textContent = harfsT(sub);
        });
        setTxt('#ap-lang-title', 'sec_language');
        setTxt('#ap-lang-sub', 'ap_lang_sub');

        // 6. All Sheets & Modals (Records, Federation, Team Panel, Cards, Playlist, Edit Profile, Sessions, Lite, Notifications, Pickers, Chat, AI Assistant)
        setTxt('#people-sheet h4', 'fed_title');
        setTxt('#people-sheet .people-sub', 'fed_sub');
        const tpSecTitles = document.querySelectorAll('#team-panel-overlay .team-panel-section-title');
        if(tpSecTitles[0]) tpSecTitles[0].innerHTML = `<i class="fas fa-trophy"></i> ${harfsT('tp_trophies')}`;
        if(tpSecTitles[1]) tpSecTitles[1].innerHTML = `<i class="fas fa-futbol"></i> ${harfsT('tp_games')}`;
        if(tpSecTitles[2]){   // keep the pull-to-reveal ring that lives in this header: only the label is rewritten
            const lbl = tpSecTitles[2].querySelector('.pr-head-t');
            (lbl || tpSecTitles[2]).innerHTML = `<i class="fas fa-crown"></i> ${harfsT('tp_records')}`;
        }
        setTxt('#cards-title', 'cards_title');
        setTxt('#cards-subtitle', 'cards_sub');
        setTxt('#playlist-sheet h4', 'pl_title');
        setTxt('#team-edit-sheet h4', 'te_title');
        setTxt('#sessions-sheet h4', 'sess_title');
        const sessSub = document.querySelector('#sessions-sheet h4 + div');
        if(sessSub) sessSub.textContent = harfsT('sess_sub');
        setTxt('#lite-title', 'lite_title');
        setTxt('#lite-subtitle', 'lite_sub');
        setTxt('#notif-sheet h4', 'notif_title');
        const notifSub = document.querySelector('#notif-sheet h4 + div');
        if(notifSub) notifSub.textContent = harfsT('notif_sub');
        setTxt('#season-picker-sheet .team-picker-title', 'pick_season');
        setTxt('#mba-picker-sheet .team-picker-title', 'pick_cup');
        setTxt('#ai-chat-screen .season-title', 'ai_title');
        setTxt('#ai-chat-screen .season-date', 'ai_sub');
        setPh('#ai-chat-input', 'ai_ph');
        const chatTitle = document.querySelector('#chat-screen .ai-panel-title');
        if(chatTitle) chatTitle.innerHTML = `<i class="fas fa-comments"></i> ${harfsT('chat_title')}`;
        setPh('#chat-input', 'chat_ph');

        // Re-render Records if Records sheet or Team Panel is open (or pre-sync scope UI)
        if(typeof recordsSyncScopeUI === 'function') recordsSyncScopeUI();
        if(document.getElementById('records-sheet')?.classList.contains('open') && typeof recordsRender === 'function'){
            recordsRender();
        }
        if(document.getElementById('team-panel-overlay')?.classList.contains('open') && typeof teamPanelCurrent !== 'undefined' && teamPanelCurrent && typeof recordsTeamPanelHtml === 'function'){
            const recBox = document.getElementById('team-panel-records');
            if(recBox) recBox.innerHTML = recordsTeamPanelHtml(teamPanelCurrent);
            const gamesBox = document.getElementById('team-panel-games');
            if(gamesBox && typeof recordsTeamGamesHtml === 'function') gamesBox.innerHTML = recordsTeamGamesHtml(teamPanelCurrent);
        }

        // Translate dynamic containers (Federation, CUP, Schedule, Cards, Notifications, Sessions, Lite)
        ['people-list','mba-season-body','schedule-season-body','cards-body','notif-body','sessions-body','lite-body','podium-container','season-history-list'].forEach(id=>{
            const box = document.getElementById(id);
            if(box) translateDynamicContainer(box, lang);
        });

        if(typeof gameUpdateHudUI === 'function') gameUpdateHudUI();
        window.dispatchEvent(new Event('resize'));
    }finally{
        _langApplying = false;
    }
}

// Observe dynamic sheet/page renders so newly injected DOM nodes in any section get translated immediately
(function bindGlobalLangObserver(){
    const run = ()=>{
        const lang = getAppLanguage();
        if(lang === 'en' || _langApplying) return;
        ['people-list','mba-season-body','schedule-season-body','cards-body','notif-body','sessions-body','lite-body','podium-container','season-history-list'].forEach(id=>{
            const box = document.getElementById(id);
            if(box) translateDynamicContainer(box, lang);
        });
    };
    let tId = 0;
    const obs = new MutationObserver(()=>{
        if(_langApplying || getAppLanguage()==='en') return;
        clearTimeout(tId);
        tId = setTimeout(run, 40);
    });
    const start = ()=>{
        obs.observe(document.body, { childList:true, subtree:true });
        applyAppLanguage();
    };
    if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once:true });
    else start();
})();

// Light themes (Graphite, Frost, a pale custom colour …): the filled buttons need dark icons and text instead of white.
(function harfsOnPrimary(){
    const bright = hex => { const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim()); if(!m) return 0; const n = parseInt(m[1], 16); return .299*(n>>16) + .587*((n>>8)&255) + .114*(n&255); };
    const sync = () => { const cs = getComputedStyle(document.body); document.body.classList.toggle('light-primary', (bright(cs.getPropertyValue('--primary')) + bright(cs.getPropertyValue('--accent'))) / 2 > 165); };
    new MutationObserver(sync).observe(document.body, { attributes:true, attributeFilter:['data-palette','style'] });
    sync(); window.addEventListener('load', sync);
})();

// Previous theme: on Profile the update-check bubble slides out of the HARFS capsule and sits at its left.
(function harfsUpdFloat(){
    const init = () => {
        const b = document.getElementById('settings-update-btn'), scr = document.getElementById('settings-screen'), cap = document.getElementById('hero-logo-container');
        if(!b || !scr || !cap) return;
        const home = b.parentNode, after = b.nextSibling;
        let raf = 0;
        const place = () => {
            raf = 0;
            const old = !document.body.classList.contains('beta-nav');
            if(!old){
                if(b.parentNode !== home){ b.classList.remove('upd-float','show'); home.insertBefore(b, after); }
                return;
            }
            if(b.parentNode !== document.body){ b.classList.add('upd-float'); document.body.appendChild(b); void b.offsetWidth; }
            const on = scr.classList.contains('active') && !document.body.classList.contains('cards-open');
            if(on){
                const r = heroRect(cap), size = 36;
                b.style.setProperty('--ux', Math.max(8, r.left - size - 10) + 'px');
                b.style.setProperty('--uy', Math.max(6, r.top + (Math.min(r.height, 56) - size) / 2) + 'px');
                b.style.zIndex = getComputedStyle(cap).zIndex === 'auto' ? '60' : getComputedStyle(cap).zIndex;
            }
            b.classList.toggle('show', on);
        };
        const queue = () => { if(!raf) raf = requestAnimationFrame(place); };
        const mo = new MutationObserver(queue);
        mo.observe(scr, { attributes:true, attributeFilter:['class'] });
        mo.observe(document.body, { attributes:true, attributeFilter:['class'] });
        if(window.ResizeObserver) new ResizeObserver(queue).observe(cap);
        cap.addEventListener('transitionend', queue);
        window.addEventListener('resize', queue);
        queue();
    };
    if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

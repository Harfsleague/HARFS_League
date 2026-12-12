// ============================================================
// admin.js  —  ADMIN — dashboard entry point
// Loaded as a classic (non-module) script — shares the global scope
// with every other file below, in load order, exactly as this code
// used to run when it was one inline <script> block.
// ============================================================
// ============================================================
// Admin dashboard — no PIN anymore. Getting to this screen at all
// already required logging in as the Bayern team (see navigate()),
// so entering here goes straight to the dashboard.
// ============================================================
// ---- Admin menu: the dashboard is split into areas (tabs); only the chosen area is visible ----
// Sections carry data-cat="season|cards|music|moments|magazine|users" (index.html).
let adminCat = 'season';
function adminShowCat(cat){
    adminCat = cat;
    const dash = document.getElementById('admin-dashboard-section'); if(!dash) return;
    dash.querySelectorAll(':scope > [data-cat]').forEach(el=>el.classList.toggle('admin-cat-off', el.dataset.cat!==cat));
    dash.querySelectorAll('.admin-tab').forEach(b=>{ const on = b.dataset.tab===cat; b.classList.toggle('active', on); b.setAttribute('aria-selected', on?'true':'false'); });
    const act = dash.querySelector('.admin-tab.active'); if(act && act.scrollIntoView) act.scrollIntoView({ block:'nearest', inline:'center' });
    haptic([6]);
}
function showAdminDashboard(){
    // No GitHub token is needed on this device anymore: every save goes through the
    // Worker (login session) which holds the token and checks what this account may do.
    applyAdminScreenAccess();
    if(isFullAdmin()) adminShowCat(adminCat);
    if(!isFullAdmin()){
        // Account with granted tools (music and/or moments): load only what those need.
        if(canAddMoment()){ if(!weirdEventsLoaded) loadWeirdEventsFromGitHub(); weirdMedia=[]; renderWeirdPreview(); }
        if(canManageMusic()) loadMusicManagerList();
        return;
    }
    loadAdminPermsUi();
    if(typeof loadAdminSessionsUi==='function') loadAdminSessionsUi();
    // Edit Mode (isAdminUnlocked) is a separate on/off toggle in Profile →
    // Bayern Admin — visiting the dashboard itself doesn't turn it on.
    // keep leagueData in sync with GitHub before any admin edit/delete/verify happens.
    // Golden-Moment shard shas are loaded here too (once per session) — admin
    // can now enter the panel without ever visiting the Moments tab first,
    // so this can no longer be assumed to have happened already. Skipped on
    // repeat dashboard visits (e.g. right after a save) since we already
    // keep the shard shas in sync locally after every successful save.
    Promise.all([loadLeagueDataFromGitHub(),loadMatchHistoryFromGitHub(),weirdEventsLoaded?Promise.resolve():loadWeirdEventsFromGitHub()]).then(([,h])=>{renderAdminHistory(h);renderFlowViews();});
    // reset weird media upload
    weirdMedia=[];renderWeirdPreview();
    // Music library manager — always refetched on open so deletes/renames/
    // uploads made from another session or device are reflected immediately.
    loadMusicManagerList();
    renderFlowViews(); // Season Control card (schedule stage, results, CUP, Super Cup)
    if(typeof cardsAdminInit==='function') cardsAdminInit();   // Cards section (hands, deck, weekly deal)
    // Weekly Magazine — Friday-gated generate button + cover manager.
    // Reuses the same archive the magazine viewer itself uses, only
    // refetching if this is the first time it's needed this session.
    (magazineLoaded ? Promise.resolve() : loadMagazine()).then(renderMagazineAdminSection);
}

// Called when admin navigates away or finishes — restore nav
function exitAdmin(){
    navigate('settings');
}
function navigate(route){
    haptic([8]);
    if(typeof harfsChatGameOnRoute==='function') harfsChatGameOnRoute(route);   // chat polling / game iframe lifecycle (js/chat.js)

    // if leaving the league (season) screen, reset back to the current season
    const prevRoute = ROUTES[currentRouteIndex];
    if(prevRoute === 'league' && route !== 'league' && isViewingArchive){
        // Reset to current season silently before leaving
        currentSeasonIdx = 0;
        isViewingArchive = false;
        syncSeasonPill();
        const sel = document.getElementById('season-selector');
        if(sel) sel.value = 'current';
        if(typeof loadSelectedSeason==='function') loadSelectedSeason('current');
        updateCurrentDateTime();
    }

    // Season screen: always reopen on the main page (current season)
    if(prevRoute === 'league' && route !== 'league' && typeof seasonShowView === 'function') seasonShowView('main', { silent:true });

    // CUP edition picker is independent — reset it to "newest" when leaving Season
    if(prevRoute === 'league' && route !== 'league' && typeof resetMbaView === 'function') resetMbaView();

    // Lock the HARFS capsule while the admin panel is open, so a stray
    // hold can't pull the admin out of it mid-task.
    const capsuleEl=document.getElementById('hero-logo-container');
    if(capsuleEl){
        if(route==='admin'){ capsuleEl.classList.add('capsule-locked'); }
        else{ capsuleEl.classList.remove('capsule-locked'); }
    }

    // Disable every other nav item while the admin panel (PIN screen or
    // dashboard) is open — exiting is only possible via the explicit exit button.
    ['nav-main','nav-season','nav-admin','nav-settings'].forEach(id=>{
        const el=document.getElementById(id);
        if(!el)return;
        el.classList.toggle('nav-disabled', route==='admin');
    });

    currentRouteIndex=ROUTES.indexOf(route);
    const wasMag = document.body.classList.contains('mag-nav-away');
    document.body.classList.toggle('mag-nav-away', route==='magazine');
    if(route==='magazine' && !wasMag) window._magEnterAt = performance.now();
    if(typeof betaNavSync==='function') betaNavSync(route);   // Floating Header (beta): profile bubble + Season card
    if(typeof miniMusicRefresh === 'function') miniMusicRefresh();   // the top CD swaps places with the tiny CD in the Magazine bubble   // the bottom bar softly fades away inside the Magazine and comes back with the main page
    const navMap={
        'main-league':'nav-main','league':'nav-season','weird':'nav-main',
        'settings':'nav-settings','admin':'nav-settings',
        'magazine':'nav-main','ai-chat':'nav-main','chat':'nav-main','game':'nav-main','music':'nav-admin'
    };
    document.querySelectorAll('.nav-item').forEach(el=>el.classList.remove('active'));
    document.getElementById(navMap[route])?.classList.add('active');

    const idMap={
        'main-league':'main-league-screen','league':'league-table-screen',
        'weird':'weird-screen','admin':'admin-screen',
        'settings':'settings-screen','magazine':'magazine-screen',
        'ai-chat':'ai-chat-screen','chat':'chat-screen','game':'game-screen','music':'music-screen'
    };
    const targetId=idMap[route];
    document.querySelectorAll('.page-screen').forEach(s=>{
        if(s.id!==targetId){
            s.classList.remove('active');
            setTimeout(()=>{if(!s.classList.contains('active'))s.style.display='none';},370);
        }
    });
    const target=document.getElementById(targetId);
    if(target){target.style.display='flex';requestAnimationFrame(()=>requestAnimationFrame(()=>target.classList.add('active')));}

    if(route==='main-league'){
        if(Object.keys(mainLeagueData).length) renderMainLeagueTable();
        loadMainLeagueDataFromGitHub(renderMainLeagueTable).then(renderMainLeagueTable);
    }
    if(route==='league'){
        const renderLeagueNow = (d, h)=>{
            const sel=document.getElementById('season-selector');if(sel)sel.value='current';
            isViewingArchive=false;updateCurrentDateTime();renderLeagueTable(d);
            renderSeasonHistoryList(h);
        };
        if(Object.keys(leagueData).length) renderLeagueNow(leagueData, matchHistory);
        Promise.all([
            loadLeagueDataFromGitHub(d=>renderLeagueNow(d, matchHistory)),
            loadMatchHistoryFromGitHub(h=>renderLeagueNow(leagueData, h)),
        ]).then(([d,h])=>renderLeagueNow(d, h));
    }
    if(route==='league' && typeof loadMbaDataFromGitHub === 'function') loadMbaDataFromGitHub().then(()=>{ if(typeof loadFlowFromGitHub==='function') loadFlowFromGitHub(); });
    updateSeasonFabs(route);
    if(typeof seasonSyncSubnav==='function') seasonSyncSubnav(route);
    if(route==='weird'){loadWeirdEventsFromGitHub().then(renderWeirdEvents);loadMomentReactions();}
    if(route==='music' && typeof onMusicPageEntered==='function') onMusicPageEntered();
    if(route==='settings')renderSettingsScreen();
    if(route==='admin'){
        // There's no separate PIN gate anymore.
        // Bayern gets everything; any other account only gets in if the admin granted it
        // a tool (music / moments) — the screen then shows just those sections.
        if(!loggedInTeam || (loggedInTeam!=='Bayern' && !hasAnyTool())){ showToast('Admin panel is Bayern-only','error',2400); navigate('settings'); return; }
        showAdminDashboard();
        // schedule + CUP are re-read once when the panel is OPENED (not after every save, so a just-written file is never overwritten by a stale read)
        if(typeof loadMbaDataFromGitHub==='function') loadMbaDataFromGitHub().then(()=>{ if(typeof loadFlowFromGitHub==='function') loadFlowFromGitHub(); });
    }
}


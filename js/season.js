// ============================================================
// season.js  —  SEASON — table, match history, score controls, team picker, team profile modal, admin history, season pill nav, form dots, shared GitHub loaders
// Loaded as a classic (non-module) script — shares the global scope
// with every other file below, in load order, exactly as this code
// used to run when it was one inline <script> block.
// ============================================================
// ============================================================
// RENDER — SEASON TABLE  (uses <table> now — no grid bug)
// ============================================================
function renderLeagueTable(dataToRender, historyForForm, opts){
    // While the table is in "All Time" mode every refresh keeps showing the combined table (opts.force = the morph itself)
    if(!(opts && opts.force) && window.seasonAllTime){ dataToRender = seasonAllTimeData(); historyForForm = historyForForm || matchHistory; }
    const loadingEl=document.getElementById('loading-message');
    if(loadingEl)loadingEl.style.display='none';
    // last-5 form comes from the history of the season being shown (current by default, the archived one when browsing the archive)
    const formSource=historyForForm||matchHistory||[];
    const table=Object.values(dataToRender).sort((a,b)=>(b.Pts-a.Pts)||((b.GF-b.GA)-(a.GF-a.GA)));
    const tbody=document.getElementById('league-table-body');
    tbody.innerHTML=table.map((t,i)=>{
        const isFirst=i===0;
        const rowClass=i===0?'rank-1-row':(i===1?'rank-2-row':(i===2?'rank-3-row':'rank-4-row'));
        const gd=t.GF-t.GA;
        const gdStr=gd>0?`+${gd}`:String(gd);
        const gdClass=gd>0?'gd-pos':(gd<0?'gd-neg':'gd-zero');
        const delay=i*55;
        return`<tr class="${rowClass}" data-team="${escapeHtml(t.name)}" style="animation-delay:${delay}ms">
            <td class="td-rank"><span class="rk-pill rk-${i+1}">${i+1}</span></td>
            <td class="td-team">
                <div class="td-team-inner">
                    <img src="${teamLogoUrl(t.name)}" alt="" onerror="this.style.opacity='0.3'" onload="this.style.opacity='1'">
                    <span style="${isFirst?'color:#fef3c7;':''}">${teamShort(t.name)}</span>
                </div>
            </td>
            <td class="td-form">${formStripHtml(t.name,formSource)}</td>
            <td>${t.P}</td>
            <td class="td-w">${t.W}</td>
            <td>${t.D}</td>
            <td class="td-l">${t.L}</td>
            <td class="td-gf">${t.GF}</td>
            <td class="td-ga">${t.GA}</td>
            <td class="td-gd ${gdClass}">${gdStr}</td>
            <td class="td-pts"><span class="pts-pill">${t.Pts}</span></td>
        </tr>`;
    }).join('');
}

// Last 5 results of a team as tiny dots stacked vertically (newest on top).
// Sits between the team name and P in the league table. history is newest-first.
function formStripHtml(teamKey,history){
    const games=(history||[]).filter(m=>m.home===teamKey||m.away===teamKey).slice(0,5);
    if(!games.length)return'';
    return`<div class="form-strip">${games.map(m=>{
        const isHome=m.home===teamKey;
        const p=String(m.score).split('-');
        const myS=isHome?parseInt(p[0]):parseInt(p[1]);
        const opS=isHome?parseInt(p[1]):parseInt(p[0]);
        const res=myS>opS?'w':(myS<opS?'l':'d');
        return`<i class="fd fd-${res}" title="${res==='w'?'Win':(res==='l'?'Loss':'Draw')}"></i>`;
    }).join('')}</div>`;
}

// ============================================================
// RENDER — MATCH HISTORY  (Season → Results; the same minimal cards +
// team-filter chips work for both the live current-season feed and any
// archived season's history)
// ============================================================
function buildSeasonHistoryChips(){
    const bar=document.getElementById('season-history-filter-bar');
    if(!bar)return;
    bar.innerHTML=`<div class="chip active" onclick="filterSeasonHistory('all',this)">All</div>`;
    TEAM_NAMES.forEach(t=>{
        const c=document.createElement('div');
        c.className='chip';c.textContent=teamShort(t);
        c.onclick=function(){filterSeasonHistory(t,this);};bar.appendChild(c);
    });
}
function filterSeasonHistory(filter,chip){
    haptic([6]);currentFilter=filter;
    const prevHidden=window.HistoryFX?HistoryFX.historyFiltering():new Set();
    document.querySelectorAll('#season-history-filter-bar .chip').forEach(c=>c.classList.remove('active'));
    chip.classList.add('active');
    document.querySelectorAll('#season-history-list .match-card-mini').forEach(card=>{
        const show=filter==='all'||card.dataset.home===filter||card.dataset.away===filter;
        card.classList.toggle('hidden-by-filter',!show);
    });
    updateHistoryLayout(filter);
    updateHistoryDots(filter);
    // dynamic background: aurora + summary follow the selected team (js/match-history-fx.js)
    if(window.HistoryFX)HistoryFX.historyFiltered(prevHidden,filter);
}

// Puts the SELECTED team on the left of every match card (this format has no
// home/away concept, so when a team is filtered it should always lead) and
// flips the score to match — their score first. On "all" it falls back to
// the original stored home/away order.
function updateHistoryLayout(filter){
    document.querySelectorAll('#season-history-list .match-card-mini').forEach(card=>{
        const row=card.querySelector('.mcm-row');
        if(!row)return;
        const home=card.dataset.home,away=card.dataset.away;
        const hs=parseInt(card.dataset.hs),as=parseInt(card.dataset.as);
        let leftTeam=home,leftScore=hs,rightTeam=away,rightScore=as;
        if(filter!=='all'&&away===filter&&home!==filter){
            leftTeam=away;leftScore=as;rightTeam=home;rightScore=hs;
        }
        const lCls=leftScore>rightScore?'is-winner':(leftScore<rightScore?'is-loser':'');
        const rCls=rightScore>leftScore?'is-winner':(rightScore<leftScore?'is-loser':'');
        row.innerHTML=`
            <div class="mcm-team ${lCls}">
                <img src="${teamLogoUrl(leftTeam)}" alt="" onerror="this.style.opacity='0.3'" onload="this.style.opacity='1'">
                <span>${teamShort(leftTeam)}</span>
            </div>
            <div class="mcm-score"><b class="${leftScore>rightScore?'sc-w':''}">${leftScore}</b><i>:</i><b class="${rightScore>leftScore?'sc-w':''}">${rightScore}</b></div>
            <div class="mcm-team mcm-team-away ${rCls}">
                <span>${teamShort(rightTeam)}</span>
                <img src="${teamLogoUrl(rightTeam)}" alt="" onerror="this.style.opacity='0.3'" onload="this.style.opacity='1'">
            </div>`;
    });
}

// Colors each match card's dot based on the RESULT OF THE SELECTED TEAM
// (not home/away — this format has no home/away concept). Hidden entirely
// when no specific team is selected (filter === 'all').
function updateHistoryDots(filter){
    // No dots/stripes any more: with a team filter active, the whole match block
    // takes that team's result colour (data-res, styled in css/styles.css).
    document.querySelectorAll('#season-history-list .match-card-mini').forEach(card=>{
        if(filter==='all'){delete card.dataset.res;return;}
        const home=card.dataset.home,away=card.dataset.away;
        const hs=parseInt(card.dataset.hs),as=parseInt(card.dataset.as);
        let t,o;
        if(home===filter){t=hs;o=as;}
        else if(away===filter){t=as;o=hs;}
        else{delete card.dataset.res;return;}
        card.dataset.res=t>o?'win':(t<o?'loss':'draw');
    });
}

function renderSeasonHistoryList(history){
    history=history||[];
    // Same data as what is already drawn → keep the DOM (rebuilding it + HistoryFX re-sampling is what made page switches stutter)
    const sigList=document.getElementById('season-history-list');
    const sig=history.map(m=>`${m.timestamp}|${m.score}|${m.home}|${m.away}|${m.cards?JSON.stringify(m.cards):''}`).join(';')+'#'+TEAM_NAMES.map(t=>teamShort(t)).join(',');
    if(sigList && sigList.__sig===sig && sigList.children.length) return;
    if(sigList) sigList.__sig=sig;
    const loadingEl=document.getElementById('season-history-loading');
    if(loadingEl)loadingEl.style.display='none';
    buildSeasonHistoryChips();
    currentFilter='all';
    const list=document.getElementById('season-history-list');
    if(!list)return;
    if(!history.length){
        list.innerHTML='<div style="text-align:center;padding:26px 0;color:#374151;"><i class="fas fa-futbol" style="font-size:1.6rem;display:block;margin-bottom:6px;opacity:0.3;"></i><p style="font-size:0.8rem;">No matches yet</p></div>';
        return;
    }
    list.innerHTML=history.map((m,idx)=>{
        const dt=formatShamsiDateTime(m.timestamp);
        const parts=m.score.split('-');
        const hs=parseInt(parts[0]),as=parseInt(parts[1]);
        const hCls=hs>as?'is-winner':(hs<as?'is-loser':'');
        const aCls=as>hs?'is-winner':(as<hs?'is-loser':'');
        return`<div class="match-card-mini" data-home="${m.home}" data-away="${m.away}" data-hs="${hs}" data-as="${as}">
            <div class="mcm-date">${m.round?`<span class="mcm-mw">MW${m.round}</span>`:''}<span>${dt.date} · ${dt.time}</span></div>
            <div class="mcm-row">
                <div class="mcm-team ${hCls}">
                    <img src="${teamLogoUrl(m.home)}" alt="" onerror="this.style.opacity='0.3'" onload="this.style.opacity='1'">
                    <span>${teamShort(m.home)}</span>
                </div>
                <div class="mcm-score"><b class="${hs>as?'sc-w':''}">${hs}</b><i>:</i><b class="${as>hs?'sc-w':''}">${as}</b></div>
                <div class="mcm-team mcm-team-away ${aCls}">
                    <span>${teamShort(m.away)}</span>
                    <img src="${teamLogoUrl(m.away)}" alt="" onerror="this.style.opacity='0.3'" onload="this.style.opacity='1'">
                </div>
            </div>
            ${typeof cardsGameHtml==='function' ? cardsGameHtml(m.cards) : ''}
        </div>`;
    }).join('');
    // card pictures need the deck: load it once, then draw the list again
    if(history.some(m=>m && m.cards) && typeof cardsEnsureLoaded==='function') cardsEnsureLoaded(()=>renderSeasonHistoryList(history));
    if(window.HistoryFX)HistoryFX.historyRendered();
}

// ============================================================
// ADMIN HISTORY
// ============================================================
function renderAdminHistory(h){
    document.getElementById('admin-history-list').innerHTML=h.length
        ?h.map((m,i)=>`
            <div style="display:flex;justify-content:space-between;align-items:center;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.07);padding:10px 12px;border-radius:12px;gap:8px;">
                <span style="font-size:0.75rem;font-weight:700;color:#d1d5db;">${m.round?`<span style="font-size:0.6rem;color:#6b7280;margin-right:6px;">MW${m.round}</span>`:''}${teamShort(m.home)}
                    <span style="color:#fbbf24;margin:0 6px;padding:2px 6px;background:rgba(0,0,0,0.3);border-radius:6px;">${m.score}</span>
                ${teamShort(m.away)}</span>
                <div style="display:flex;gap:6px;flex-shrink:0;">
                    <button style="background:rgba(96,165,250,0.12);color:#93c5fd;border:none;padding:6px 10px;border-radius:8px;cursor:pointer;font-size:0.7rem;" onclick="editMatch(${i})">
                        <i class="fas fa-pen"></i>
                    </button>
                    <button style="background:rgba(239,68,68,0.12);color:#f87171;border:none;padding:6px 10px;border-radius:8px;cursor:pointer;font-size:0.7rem;" onclick="deleteMatch(${i})">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>`).join('')
        :'<div style="text-align:center;color:#374151;font-size:0.75rem;padding:16px 0;">No matches yet</div>';
}

// ============================================================
// SEASON PILL NAVIGATION
// ============================================================
let seasonOptions=[{value:'current',label:'Current Season'}]; // built from archive
let currentSeasonIdx=0; // index into seasonOptions

// the pill names the season being played ("Season 5") and shows a small live dot beside it
function seasonCurrentNo(){
    const f = (typeof flowCur==='function') ? flowCur() : null;
    if(f && f.seasonId) return f.seasonId;
    return (archivedSeasons||[]).reduce((m,s)=>Math.max(m, Number(s.seasonId)||0), 0) + 1;
}
function seasonCurrentLabel(){
    const l = (typeof getAppLanguage==='function') ? getAppLanguage() : 'en';
    return `${({ fa:'فصل', es:'Temporada' })[l] || 'Season'} ${seasonCurrentNo()}`;
}
function seasonPillLive(){
    const pill = document.getElementById('season-pill-display'), opt = seasonOptions[currentSeasonIdx];
    if(pill) pill.classList.toggle('is-live', !window.seasonAllTime && !!opt && opt.value==='current');
}
function seasonPillRefresh(){
    const lbl = document.getElementById('season-pill-label'), opt = seasonOptions[currentSeasonIdx];
    if(lbl && !seasonPillTyping && !window.seasonAllTime && opt && opt.value==='current') lbl.textContent = seasonCurrentLabel();
    seasonPillLive();
}
function syncSeasonPill(){
    const opt=seasonOptions[currentSeasonIdx];
    const lbl=document.getElementById('season-pill-label');
    if(lbl && !seasonPillTyping){
        if(window.seasonAllTime) lbl.textContent=seasonT('season_alltime','All Time');
        else if(opt && opt.value==='current') lbl.textContent=seasonCurrentLabel();
        else lbl.textContent=opt?opt.label:seasonCurrentLabel();
    }
    seasonPillLive();
    const prevBtn=document.getElementById('season-prev-btn');
    const nextBtn=document.getElementById('season-next-btn');
    if(prevBtn)prevBtn.style.opacity=currentSeasonIdx===0?'0.3':'1';
    if(nextBtn)nextBtn.style.opacity=currentSeasonIdx===seasonOptions.length-1?'0.3':'1';
}

function navigateSeason(dir){
    haptic([6]);
    const newIdx=currentSeasonIdx+dir;
    if(newIdx<0||newIdx>=seasonOptions.length)return;
    seasonLeaveAllTime();
    currentSeasonIdx=newIdx;
    syncSeasonPill();
    const opt=seasonOptions[currentSeasonIdx];
    // sync hidden select
    const sel=document.getElementById('season-selector');
    if(sel)sel.value=opt.value;
    loadSelectedSeason(opt.value);
}

function openSeasonPicker(){
    haptic([6]);
    if(seasonOptions.length<=1){showToast('No archived seasons yet','info');return;}
    // a small dropdown under the season tab (same family as the magazine issue list)
    harfsPickerPop(document.querySelector('#ssec-league-nav .season-nav-pill') || document.getElementById('season-pill-display'),
        seasonOptions.map((opt, idx) => ({ label: opt.label, onPick: () => selectSeasonFromPicker(idx) })), currentSeasonIdx, 'fa-calendar-alt');
}
function closeSeasonPicker(){
    const sh=document.getElementById('season-picker-sheet');
    if(sh)sh.classList.remove('open');
}

function selectSeasonFromPicker(idx){
    haptic([8]);
    seasonLeaveAllTime();
    currentSeasonIdx=idx;
    syncSeasonPill();
    const opt=seasonOptions[idx];
    const sel=document.getElementById('season-selector');
    if(sel)sel.value=opt.value;
    loadSelectedSeason(opt.value);
    closeSeasonPicker();
}

// ============================================================
// GITHUB LOADERS
// ============================================================
function renderArchiveDropdownOptions(){
    const sel=document.getElementById('season-selector');
    if(!sel) return;
    sel.innerHTML='<option value="current">Current Season</option>';
    // Build seasonOptions for pill nav (current first, then archived newest→oldest)
    seasonOptions=[{value:'current',label:seasonCurrentLabel()}];
    [...(archivedSeasons||[])].reverse().forEach(s=>{
        sel.innerHTML+=`<option value="${s.seasonId}">Season ${s.seasonId}</option>`;
        seasonOptions.push({value:String(s.seasonId),label:`Season ${s.seasonId}`});
    });
    currentSeasonIdx=0;
    syncSeasonPill();
}
async function loadArchiveDropdown(){
    const cached=await idbGet('archivedSeasons','v');
    if(cached){
        archivedSeasons=cached;
        renderArchiveDropdownOptions();
    }
    try{
        const j=await ghFetchJson(GITHUB_ARCHIVE_FILE,{maxAgeMs:60000});
        if(j.ok){
            archiveSha=j.sha;
            archivedSeasons=j.data;
            await idbSet('archivedSeasons','v',archivedSeasons);
            renderArchiveDropdownOptions();
        }
    }catch(e){console.log("No archives yet");}
}
function loadSelectedSeason(val){
    seasonLeaveAllTime();
    if(val==='current'){
        isViewingArchive=false;
        updateCurrentDateTime();
        renderLeagueTable(leagueData,matchHistory);
        renderSeasonHistoryList(matchHistory);
        if(typeof mbaFollowSeason==='function')mbaFollowSeason('current');
    } else {
        isViewingArchive=true;
        const s=archivedSeasons.find(s=>s.seasonId==val);
        if(s){
            const d=new Date(s.date);
            const fa=d.toLocaleDateString('fa-IR',{year:'numeric',month:'numeric',day:'numeric'});
            const parts=toEnglishDigits(fa).split('/');
            const el=document.getElementById('current-datetime');
            if(el)el.innerHTML=`<i class="far fa-calendar-check mr-1"></i>Ended: ${parts[2]} ${J_MONTHS_EN[parseInt(parts[1],10)-1]} ${parts[0]}`;
            const ld={};s.table.forEach(t=>ld[t.name]=t);
            renderLeagueTable(ld,s.history||[]);
            if(typeof mbaFollowSeason==='function')mbaFollowSeason(s);
            // Archived seasons get the exact same minimal, filterable
            // match-history list as the current season.
            renderSeasonHistoryList(s.history||[]);
            }
    }
}
// onCached (optional): called right after the locally cached copy has been merged in and BEFORE any network
// request — main.js uses it so the startup animation never has to wait for the network.
async function loadMainLeagueDataFromGitHub(onCached){
    if(!Object.keys(mainLeagueData).length)initializeMainLeagueData();
    const cached=repairMojibake(await idbGet('mainLeagueData','v'));
    if(cached) Object.keys(cached).forEach(k=>{if(mainLeagueData[k])mainLeagueData[k]={...mainLeagueData[k],...cached[k]};});
    if(cached && typeof onCached==='function'){ try{ syncTeamDisplayNames(); }catch(e){} try{ onCached(); }catch(e){} }
    if(!navigator.onLine){
        setSyncStatus('offline');
        PROFILE_TEAMS.forEach(ensureWalletFields);
        syncTeamDisplayNames(); // apply any cached custom team name/logo even offline
        return mainLeagueData;
    }
    setSyncStatus('syncing');
    try{
        const j=await ghFetchJson(GITHUB_MAIN_LEAGUE_FILE,{maxAgeMs:25000});
        if(j.ok){
            mainSha=j.sha;
            const c=repairMojibake(j.data);
            Object.keys(c).forEach(k=>{if(mainLeagueData[k])mainLeagueData[k]={...mainLeagueData[k],...c[k]};});
            await idbSet('mainLeagueData','v',c);
        }
        setSyncStatus('synced');
    }catch(e){ setSyncStatus(cached?'offline':'error'); }
    PROFILE_TEAMS.forEach(ensureWalletFields); // backfills the wallet shape for any team the file predates
    syncTeamDisplayNames(); // reflect any team's custom name/logo everywhere that reads TEAM_DISPLAY_NAMES/teamLogoUrl
    return mainLeagueData;
}



// ============================================================
// ALL-TIME TABLE — hold the "Season" header for 3 seconds: it glows while you hold, then the SAME table on the Season page turns into the
// all-time table: the numbers count up smoothly, the rows glide into their new ranks and the "Current Season" bubble erases itself and
// types "All Time". Hold again (or pick another season) to go back.
// ============================================================
function seasonAllTimeRows(){
    const stats = computeAllTimeStats(), pts = {};
    TEAM_NAMES.forEach(t=>pts[t]=0);
    (archivedSeasons||[]).forEach(se=>(se.table||[]).forEach(r=>{ if(r && r.name in pts) pts[r.name] += Number(r.Pts)||0; }));
    TEAM_NAMES.forEach(t=>{ const r = leagueData && leagueData[t]; if(r) pts[t] += Number(r.Pts)||0; });
    return TEAM_NAMES.map(t=>({ name:t, ...stats[t], Pts:pts[t] }))
        .sort((a,b)=>(b.Pts-a.Pts) || ((b.GF-b.GA)-(a.GF-a.GA)) || (b.GF-a.GF) || a.name.localeCompare(b.name));
}

function seasonT(key, fallback){ return (typeof window.harfsT==='function') ? window.harfsT(key) : fallback; }
window.seasonAllTime = false;
let seasonPillTyping = false, seasonMorphTok = 0, seasonTypeTimer = null;

// all-time rows as the {team: row} object renderLeagueTable() expects
function seasonAllTimeData(){
    const o = {}; seasonAllTimeRows().forEach(r=>{ o[r.name] = r; }); return o;
}
// the table of whichever season the pill points at (what we go back to)
function seasonSelectedData(){
    const opt = seasonOptions[currentSeasonIdx];
    if(opt && opt.value!=='current'){
        const s = (archivedSeasons||[]).find(x=>String(x.seasonId)===String(opt.value));
        if(s){ const d = {}; (s.table||[]).forEach(t=>{ d[t.name] = t; }); return { data:d, form:s.history||[] }; }
    }
    return { data:leagueData, form:matchHistory };
}
function seasonLeaveAllTime(){
    window.seasonAllTime = false; seasonMorphTok++;
    setTimeout(seasonPillLive, 0);
    clearInterval(seasonTypeTimer); seasonPillTyping = false;
    document.body.classList.remove('season-alltime');
}

// erase the old pill text letter by letter, then write the new one (smooth, ~1.2 s in total)
function seasonTypePill(text){
    const lbl = document.getElementById('season-pill-label'); if(!lbl) return;
    clearInterval(seasonTypeTimer);
    if(!seasonMotionOk()){ lbl.textContent = text; seasonPillTyping = false; return; }
    seasonPillTyping = true;
    let phase = 'erase', cur = lbl.textContent || '', k = cur.length;
    const t0 = performance.now(), eraseMs = 520, typeMs = 560;
    lbl.style.minWidth = lbl.offsetWidth + 'px';       // the pill does not jitter while the letters change
    seasonTypeTimer = setInterval(()=>{
        const el = performance.now() - t0;
        if(phase==='erase'){
            const left = Math.max(0, Math.round(cur.length * (1 - el/eraseMs)));
            lbl.textContent = cur.slice(0, left);
            if(left===0){ phase = 'type'; k = 0; seasonTypeT0 = performance.now(); }
        } else {
            const n = Math.min(text.length, Math.round(text.length * ((performance.now()-seasonTypeT0)/typeMs)));
            lbl.textContent = text.slice(0, n);
            if(n>=text.length){ clearInterval(seasonTypeTimer); seasonPillTyping = false; lbl.style.minWidth = ''; lbl.textContent = text; syncSeasonPill(); }
        }
    }, 30);
}
let seasonTypeT0 = 0;

// Turns the table that is on screen into `targetData`: rows glide to their new rank, every number counts from its old to its new value.
function seasonMorphTable(targetData, formSource){
    const tok = ++seasonMorphTok;
    const num = el=>{ const v = parseInt(String(el.textContent).replace('+','').replace('−','-'),10); return isNaN(v) ? 0 : v; };
    // the nine animated cells of a row: rank pill, P W D L GF GA GD, points pill
    const cellsOf = tr=>{ const c = tr.children; return [c[0].firstElementChild || c[0], c[3], c[4], c[5], c[6], c[7], c[8], c[9], c[10].firstElementChild || c[10]]; };
    const snap = {};
    document.querySelectorAll('#league-table-body tr[data-team]').forEach(tr=>{
        snap[tr.dataset.team] = { top:tr.getBoundingClientRect().top, vals:cellsOf(tr).map(num) };
    });
    renderLeagueTable(targetData, formSource, { force:true });
    const rows = [...document.querySelectorAll('#league-table-body tr[data-team]')];
    rows.forEach(tr=>{ tr.style.animation = 'none'; });         // no fade-in: the old rows turn into the new ones
    if(!seasonMotionOk()) return;
    const DUR = 1500, ease = t=> t<.5 ? 4*t*t*t : 1-Math.pow(-2*t+2,3)/2;
    const cells = rows.map(tr=>{
        const b = snap[tr.dataset.team], targets = cellsOf(tr);
        const end = targets.map(num);
        if(b){
            const dy = b.top - tr.getBoundingClientRect().top;
            if(dy && tr.animate) tr.animate([{ transform:`translateY(${dy}px)` },{ transform:'none' }], { duration:DUR, easing:'cubic-bezier(.22,1,.36,1)' });
        }
        return { targets, end, start: b ? b.vals : end.map(()=>0) };
    });
    const t0 = performance.now();
    const fmt = (i,v)=> i===7 ? (v>0 ? '+'+v : String(v)) : String(v);
    (function step(now){
        if(tok!==seasonMorphTok) return;
        const e = ease(Math.min(1,(now-t0)/DUR));
        cells.forEach(r=>r.targets.forEach((el,i)=>{ el.textContent = fmt(i, Math.round(r.start[i] + (r.end[i]-r.start[i])*e)); }));
        if(e<1) requestAnimationFrame(step);
    })(t0);
}

function seasonToggleAllTime(){
    if(typeof seasonView!=='undefined' && seasonView!=='main') return;
    if(typeof seasonTab!=='undefined' && seasonTab!=='league') return;
    haptic([14,40,14]);
    if(!window.seasonAllTime){
        window.seasonAllTime = true;
        seasonPillLive();
        document.body.classList.add('season-alltime');
        seasonMorphTable(seasonAllTimeData(), matchHistory);
        seasonTypePill(seasonT('season_alltime','All Time'));
    } else {
        const back = seasonSelectedData();
        seasonLeaveAllTime();
        seasonMorphTable(back.data, back.form);
        const opt = seasonOptions[currentSeasonIdx];
        seasonTypePill(opt && opt.value!=='current' ? opt.label : seasonCurrentLabel());
    }
}

(function seasonTitleHold(){
    const el = document.querySelector('#league-table-screen > .league-header'); if(!el) return;   // the whole "Season" header bubble
    const HOLD_MS = 1500;   // hold the Season header this long for All Time (the ring in css/effects.css runs the same 1.5 s)
    let timer = null, sx = 0, sy = 0;
    function cancel(){ clearTimeout(timer); timer = null; el.classList.remove('holding'); }
    el.addEventListener('pointerdown', e=>{
        if(e.target.closest && e.target.closest('button, select, a, .season-icon-btn')) return;   // the back / schedule buttons keep working normally
        if(e.pointerType==='mouse' && e.button!==0) return;
        cancel();
        sx = e.clientX; sy = e.clientY;
        el.classList.add('holding');
        timer = setTimeout(()=>{ timer = null; el.classList.remove('holding'); seasonToggleAllTime(); }, HOLD_MS);
    });
    el.addEventListener('pointermove', e=>{ if(timer && Math.hypot(e.clientX-sx, e.clientY-sy) > 14) cancel(); });
    ['pointerup','pointercancel','pointerleave'].forEach(ev=>el.addEventListener(ev, cancel));
    el.addEventListener('contextmenu', e=>e.preventDefault());
})();

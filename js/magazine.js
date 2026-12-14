// ============================================================
// magazine.js  —  Weekly HARFS Magazine viewer
// Reads weekly_magazine_archive.json (an array of every issue ever
// published, newest first — see scripts/generate-magazine.mjs and
// .github/workflows/weekly-magazine.yml) and renders one issue at a
// time, with next/previous navigation through the archive so past
// weeks are never lost. Admins (Bayern, Edit Mode on) can edit or
// delete the issue currently being viewed.
// ============================================================

const GITHUB_MAGAZINE_FILE = "weekly_magazine_archive.json";
// Same default cover the generator (scripts/generate-magazine.mjs) falls
// back to when the AI image call fails — kept here too as a client-side
// safety net, so an older issue that shipped with coverImage:null (or a
// cover file that 404s for any reason) still shows something instead of a
// blank hero.
const DEFAULT_MAGAZINE_COVER = "mag1.png";

let magazineArchive = [];
let magazineLoaded = false;
let magazineIssueIdx = 0; // index into magazineArchive; 0 = newest

function openMagazinePanel() {
    haptic([8]);
    navigate('magazine');
    if (!magazineLoaded) {
        loadMagazine();
    } else {
        // Re-render even on a repeat visit: Edit Mode (and the Bayern login
        // itself) can change while the magazine screen isn't the active one
        // (e.g. toggled from Settings), and the issue/nav markup was only
        // ever refreshed while this screen was already open — so reopening
        // it could still show stale edit/delete buttons (or miss showing
        // them) until the admin flipped Edit Mode a second time.
        renderCurrentIssue();
    }
}

async function loadMagazine() {
    const body = document.getElementById('magazine-body');
    const loading = document.getElementById('magazine-loading');
    const hadLoader = !!(loading && loading.style.display !== 'none');
    const cached = await idbGet('magazineArchive', 'v');
    if (cached && Array.isArray(cached) && cached.length && !magazineLoaded) {
        magazineArchive = cached;
        magazineLoaded = true;
        magazineIssueIdx = 0;
        renderCurrentIssue();
    } else {
        if (loading) loading.style.display = 'flex';
        if (body) body.innerHTML = '';
    }
    if (!navigator.onLine) {
        if (loading) loading.style.display = 'none';
        if (!magazineArchive.length) renderMagazineEmpty();
        return;
    }
    try {
        const res = await fetch(`${GITHUB_IMAGE_BASE_URL}${GITHUB_MAGAZINE_FILE}?cachebust=${Date.now()}`);
        if (!res.ok) throw new Error('not found');
        const data = await res.json();
        magazineArchive = Array.isArray(data) ? data : (data ? [data] : []); // tolerate an old single-issue file
        magazineArchive.sort((a, b) => (b.issueNumber || 0) - (a.issueNumber || 0));
        magazineLoaded = true;
        if (magazineIssueIdx >= magazineArchive.length) magazineIssueIdx = 0;
        idbSet('magazineArchive', 'v', magazineArchive);
        renderCurrentIssue();
    } catch (e) {
        if (!magazineArchive.length) {
            magazineArchive = [];
            renderMagazineEmpty();
        }
    } finally {
        magLoaderOut(loading, body, hadLoader);
    }
}
// The spinner above the cover used to vanish and the issue to pop into its place. Now the spinner shrinks and fades away while the cover
// and then each block of text glide in one after another, filling the space it leaves.
function magLoaderOut(loading, body, hadLoader) {
    if (!loading) return;
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
    const still = document.body.classList.contains('perf-no-anim');
    if (!hadLoader || reduce || still || !loading.animate || loading.style.display === 'none') { loading.style.display = 'none'; return; }
    const ease = 'cubic-bezier(.22,1,.36,1)';
    if (body) {
        [...body.children].slice(0, 9).forEach((el, i) => {
            el.animate(
                [{ opacity: 0, transform: i === 0 ? 'translateY(26px) scale(.97)' : 'translateY(22px)' }, { opacity: 1, transform: 'none' }],
                { duration: 800, delay: 120 + i * 90, easing: ease, fill: 'backwards' });
        });
    }
    const h = loading.offsetHeight;
    loading.style.overflow = 'hidden';
    const a = loading.animate(
        [{ opacity: 1, transform: 'scale(1)', height: h + 'px', paddingTop: '40px', paddingBottom: '40px' },
         { opacity: 0, transform: 'scale(.35)', height: '0px', paddingTop: '0px', paddingBottom: '0px' }],
        { duration: 520, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    const done = () => { loading.style.display = 'none'; loading.style.overflow = ''; a.cancel(); };
    a.onfinish = done; a.oncancel = () => { loading.style.overflow = ''; };
}

function renderMagazineEmpty() {
    const body = document.getElementById('magazine-body');
    if (!body) return;
    body.innerHTML = `
        <div class="magazine-empty">
            <i class="fas fa-newspaper"></i>
            <p>هنوز شمارهٔ این هفته آماده نشده.</p>
            <p class="magazine-empty-sub">مجله توسط ادمین، روزهای جمعه، از پنل ادمین منتشر می‌شود.</p>
        </div>`;
    renderMagazineIssueNav();
}

function jFormatDate(iso) {
    if (!iso) return '';
    try {
        return new Date(iso).toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
    } catch { return iso; }
}

function teamLabel(name) {
    return escapeHtml(TEAM_DISPLAY_NAMES[name] || name || '—');
}

// ---- archive navigation (older = higher index, newer = lower index) ----
function magazineGoNewer() {
    if (magazineIssueIdx <= 0) return;
    haptic([6]);
    magazineIssueIdx--;
    renderCurrentIssue('newer');
}
function magazineGoOlder() {
    if (magazineIssueIdx >= magazineArchive.length - 1) return;
    haptic([6]);
    magazineIssueIdx++;
    renderCurrentIssue('older');
}
function magazineJumpTo(idx) {
    haptic([6]);
    const dir = idx > magazineIssueIdx ? 'older' : idx < magazineIssueIdx ? 'newer' : null;
    magazineIssueIdx = idx;
    renderCurrentIssue(dir);
    closeMagazineIssuePicker();
}
function toggleMagazineIssuePicker() {
    const menu = document.getElementById('magazine-issue-picker');
    if (!menu) return;
    const opening = !menu.classList.contains('open');
    if (opening) {
        menu.innerHTML = magazineArchive.map((iss, idx) => `
            <div class="magazine-issue-picker-row${idx === magazineIssueIdx ? ' active' : ''}" onclick="magazineJumpTo(${idx})">
                <span>شمارهٔ ${iss.issueNumber ?? (magazineArchive.length - idx)}</span>
                <span class="magazine-issue-picker-date">${jFormatDate(iss.issueDate)}</span>
            </div>`).join('') || '<div class="magazine-issue-picker-row">آرشیوی وجود ندارد</div>';
    }
    menu.classList.toggle('open', opening);
}
function closeMagazineIssuePicker() {
    const menu = document.getElementById('magazine-issue-picker');
    if (menu) menu.classList.remove('open');
}

function renderMagazineIssueNav() {
    const nav = document.getElementById('magazine-issue-nav');
    if (!nav) return;
    if (!magazineArchive.length) { nav.innerHTML = ''; return; }
    const issue = magazineArchive[magazineIssueIdx];
    const atNewest = magazineIssueIdx <= 0;
    const atOldest = magazineIssueIdx >= magazineArchive.length - 1;
    const isAdmin = typeof isAdminUnlocked !== 'undefined' && isAdminUnlocked && loggedInTeam === 'Bayern';
    nav.innerHTML = `
        <div class="magazine-issue-picker-wrap">
            <button class="magazine-issue-pill" onclick="toggleMagazineIssuePicker()">
                <span class="mip-label">شمارهٔ </span><b class="mip-num">${issue.issueNumber ?? (magazineArchive.length - magazineIssueIdx)}</b> <i class="fas fa-caret-down"></i>
            </button>
            <div class="magazine-issue-picker" id="magazine-issue-picker"></div>
        </div>
        ${isAdmin ? `
        <button class="weird-admin-btn" onclick="editMagazineIssue(${magazineIssueIdx})"><i class="fas fa-pen"></i> ادیت</button>
        <button class="weird-admin-btn weird-admin-btn-danger" onclick="deleteMagazineIssue(${magazineIssueIdx})"><i class="fas fa-trash"></i> حذف</button>` : ''}
    `;
}

// dir = 'older' | 'newer' when the reader moved between issues: the page slides out to the side the arrow points to and the other
// issue slides in from the opposite side (the issue pill / arrows update in the middle of it).
function renderCurrentIssue(dir) {
    if (!magazineArchive.length) { renderMagazineEmpty(); return; }
    if (magazineIssueIdx < 0) magazineIssueIdx = 0;
    if (magazineIssueIdx >= magazineArchive.length) magazineIssueIdx = magazineArchive.length - 1;
    const draw = () => { renderMagazine(magazineArchive[magazineIssueIdx]); renderMagazineIssueNav(); };
    const body = document.getElementById('magazine-body');
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
    if (!dir || !body || !body.animate || reduce || !body.childElementCount) { draw(); return; }
    // simple: the page fades out, the other issue fades in
    body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'ease-out', fill: 'forwards' }).finished.then(() => {
        draw();
        const sc = document.getElementById('magazine-screen'); if (sc) sc.scrollTop = 0; const mi = sc && sc.querySelector('.magazine-inner'); if (mi) mi.scrollTop = 0;
        body.getAnimations().forEach(a => a.cancel());
        body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-in' });
    }).catch(draw);
}

// ---- CUP section (issue.cup comes from scripts/generate-magazine.mjs) ----
// CUP numbers are shown ONLY here — they are never merged into the league
// table, form guide or all-time league stats.
function cupScoreLine(teams, score) {
    if (!score || !teams || teams.length !== 2) return '';
    const [x, y] = String(score).split('-');
    return `${teamLabel(teams[0])} <b>${escapeHtml(x)}</b> - <b>${escapeHtml(y)}</b> ${teamLabel(teams[1])}`;
}

// The magazine is right-to-left: the FIRST team of a pair is drawn on the RIGHT. A number block that reads
// left-to-right must therefore list the second team's figure first, or every score looks swapped.
function cupLegOnScreen(score) {
    const p = String(score).split('-');
    return p.length === 2 ? `${p[1].trim()}-${p[0].trim()}` : String(score);
}

function renderCupSection(issue) {
    const cup = issue.cup;
    if (!cup || !cup.hasActivity) return '';
    const statusText = {
        finished: 'پایان‌یافته',
        in_progress: 'در جریان',
        all_games_played_awaiting_admin_finish: 'همهٔ بازی‌ها انجام شد'
    }[cup.status] || '';

    const semis = (cup.bracket?.semis || []).map(s => {
        const [a, b] = s.teams || [];
        const legs = (s.legs || []).map(l => `
            <span class="magazine-cup-leg ${l.playedThisWeek ? 'is-new' : ''}">${l.score ? escapeHtml(cupLegOnScreen(l.score)) : '—'}</span>`).join('');
        return `
        <div class="magazine-cup-card">
            <div class="magazine-cup-card-title">نیمه‌نهایی ${s.semi}</div>
            <div class="magazine-cup-series">
                <span class="${s.winner === a ? 'is-winner' : ''}">${teamLabel(a)}</span>
                <b dir="ltr">${s.wins?.[b] ?? 0} - ${s.wins?.[a] ?? 0}</b>
                <span class="${s.winner === b ? 'is-winner' : ''}">${teamLabel(b)}</span>
            </div>
            <div class="magazine-cup-legs" dir="ltr">${legs || '<span class="magazine-form-streak">—</span>'}</div>
        </div>`;
    }).join('');

    const stage = (title, st) => {
        if (!st || !st.played) {
            return `<div class="magazine-cup-card is-pending">
                <div class="magazine-cup-card-title">${title}</div>
                <div class="magazine-cup-pending">هنوز برگزار نشده</div>
            </div>`;
        }
        return `<div class="magazine-cup-card">
            <div class="magazine-cup-card-title">${title}</div>
            <div class="magazine-cup-series">${cupScoreLine(st.teams, st.score) || `${teamLabel(st.winner)} برنده شد`}</div>
            <div class="magazine-cup-winner">🏆 ${teamLabel(st.winner)}</div>
        </div>`;
    };

    const m = cup.medals || {};
    const medals = (m.gold || m.silver || m.bronze) ? `
        <div class="magazine-cup-medals">
            ${m.gold ? `<div>🥇 ${teamLabel(m.gold)}</div>` : ''}
            ${m.silver ? `<div>🥈 ${teamLabel(m.silver)}</div>` : ''}
            ${m.bronze ? `<div>🥉 ${teamLabel(m.bronze)}</div>` : ''}
        </div>` : '';

    const rec = cup.recordsThisWeek || cup.recordsWholeEdition;
    const recCards = rec ? `
        <div class="magazine-stat-grid">
            ${rec.highestScoring ? `<div class="magazine-stat-card">
                <div class="magazine-stat-card-label">پرگل‌ترین بازی CUP</div>
                <div class="magazine-stat-card-value">${escapeHtml(rec.highestScoring.score || '')}</div>
                <div class="magazine-stat-card-sub">${teamLabel(rec.highestScoring.teams?.[0])} - ${teamLabel(rec.highestScoring.teams?.[1])}</div>
            </div>` : ''}
            ${rec.biggestMargin ? `<div class="magazine-stat-card">
                <div class="magazine-stat-card-label">بزرگ‌ترین اختلاف CUP</div>
                <div class="magazine-stat-card-value">${escapeHtml(rec.biggestMargin.score || '')}</div>
                <div class="magazine-stat-card-sub">${teamLabel(rec.biggestMargin.teams?.[0])} - ${teamLabel(rec.biggestMargin.teams?.[1])}</div>
            </div>` : ''}
        </div>` : '';

    const stats = (cup.teamCupStats || []).slice().sort((a, b) => (b.W - a.W) || (b.GD - a.GD)).map(r => `
        <tr><td>${teamLabel(r.team)}</td><td>${r.played}</td><td>${r.W}</td><td>${r.L}</td><td>${r.GF}</td><td>${r.GA}</td></tr>`).join('');

    return `
        <div class="magazine-page magazine-cup">
            <h2 class="magazine-section-title"><i class="fas fa-trophy"></i> CUP — دورهٔ ${cup.edition ?? ''} <span class="magazine-cup-badge">${statusText}</span></h2>
            ${medals}
            <div class="magazine-cup-bracket">
                ${semis}
                ${stage('فینال', cup.bracket?.final)}
                ${stage('رده‌بندی (مقام سوم)', cup.bracket?.thirdPlace)}
            </div>
            ${issue.cupReport ? `<p class="magazine-text">${escapeHtml(issue.cupReport).replace(/\n/g, '<br>')}</p>` : ''}
            ${recCards}
            ${stats ? `
            <table class="magazine-table magazine-cup-table">
                <thead><tr><th>تیم</th><th>بازی</th><th>برد</th><th>باخت</th><th>گل‌زده</th><th>گل‌خورده</th></tr></thead>
                <tbody>${stats}</tbody>
            </table>
            <div class="magazine-cup-note">آمار CUP جدا از آمار لیگ است و در جدول رده‌بندی حساب نمی‌شود.</div>` : ''}
        </div>`;
}

// ---- Season schedule + Super Cup (issue.schedule / issue.superCup come from scripts/generate-magazine.mjs) ----
// The stage list is the same five-stage timetable the app runs (js/flow.js); the phase in
// the issue was derived from real data at generation time, so nothing here is guessed.
// ============================================================
// Rank over the season (arrows in the table + the rank-vs-week chart)
// Newer issues carry `rankHistory` / `rankChanges` (computed by scripts/generate-magazine.mjs). The newest issue of an older
// archive does not, so for that one we work it out from the live match list (same maths: points, then goal difference).
// ============================================================
const MAG_TEAM_COLORS = { Bayern:'#ef4444', HOSI:'#3b82f6', Yellow:'#facc15', Sezar:'#22c55e' };   // Azar red · Mess blue · Nifa yellow · FC Gilas green
const MAG_LINE_HALO = {};
function magFaNum(n) { return String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]); }
function magComputeRankHistory(matches) {
    const played = (matches || []).filter(m => Number.isFinite(+m.round) && +m.round > 0 && /^\d+-\d+$/.test(String(m.score || '')));
    if (!played.length) return null;
    const rounds = [...new Set(played.map(m => +m.round))].sort((a, b) => a - b);
    const tbl = {}, ranks = {};
    TEAM_NAMES.forEach(t => { tbl[t] = { Pts: 0, GF: 0, GA: 0 }; ranks[t] = []; });
    rounds.forEach(r => {
        played.filter(x => +x.round === r).forEach(m => {
            const [h, a] = String(m.score).split('-').map(Number);
            if (!tbl[m.home] || !tbl[m.away]) return;
            tbl[m.home].GF += h; tbl[m.home].GA += a; tbl[m.away].GF += a; tbl[m.away].GA += h;
            if (h > a) tbl[m.home].Pts += 3; else if (h < a) tbl[m.away].Pts += 3; else { tbl[m.home].Pts += 1; tbl[m.away].Pts += 1; }
        });
        [...TEAM_NAMES].sort((a, b) => tbl[b].Pts - tbl[a].Pts || (tbl[b].GF - tbl[b].GA) - (tbl[a].GF - tbl[a].GA) || tbl[b].GF - tbl[a].GF || TEAM_NAMES.indexOf(a) - TEAM_NAMES.indexOf(b))
            .forEach((t, i) => ranks[t].push(i + 1));
    });
    return { weeks: rounds, ranks };
}
// The newest issue of an older archive has no rank data of its own, so it is worked out from the live match list. That list can still be
// loading the first time the magazine opens — then the chart shows a short "preparing" box (never the old bars) and the page redraws
// itself the moment the matches are in.
let magMatchHistoryPending = false;
function magNeedsMatches(issue) {
    if (issue.rankHistory && issue.rankHistory.weeks && issue.rankHistory.weeks.length) return false;
    const endedFinal = issue.seasonContext && issue.seasonContext.tableRepresents === 'ended_season_final';
    return !endedFinal && magazineArchive[0] === issue && !(typeof matchHistory !== 'undefined' && matchHistory.length);
}
function magEnsureMatchHistory() {
    if (magMatchHistoryPending || typeof loadMatchHistoryFromGitHub !== 'function') return;
    magMatchHistoryPending = true;
    Promise.resolve().then(() => loadMatchHistoryFromGitHub()).catch(() => {}).then(() => {
        magMatchHistoryPending = false;
        const live = document.getElementById('magazine-screen')?.classList.contains('active');
        if (live && typeof matchHistory !== 'undefined' && matchHistory.length) renderCurrentIssue();
    });
}
function magRankHistory(issue) {
    if (issue.rankHistory && issue.rankHistory.weeks && issue.rankHistory.weeks.length) return issue.rankHistory;
    const endedFinal = issue.seasonContext && issue.seasonContext.tableRepresents === 'ended_season_final';
    if (!endedFinal && magazineArchive[0] === issue && typeof matchHistory !== 'undefined' && matchHistory.length) return magComputeRankHistory(matchHistory);
    return null;
}
// → { team: delta } (+ = moved up, − = dropped, 0 = same place) or null when there is no week-to-week data
function magRankDeltas(issue, hist) {
    if (Array.isArray(issue.rankChanges) && issue.rankChanges.length) {
        const o = {}; issue.rankChanges.forEach(r => { if (r.delta != null) o[r.team] = r.delta; });
        return Object.keys(o).length ? o : null;
    }
    if (!hist || hist.weeks.length < 2) return null;
    const last = hist.weeks.length - 1, o = {};
    TEAM_NAMES.forEach(t => { o[t] = hist.ranks[t][last - 1] - hist.ranks[t][last]; });
    return o;
}
function magRankArrow(delta) {
    if (delta == null) return '';
    if (delta > 0) return `<span class="mrk up" title="${magFaNum(delta)} پله صعود"><i></i><b>${magFaNum(delta)}</b></span>`;
    if (delta < 0) return `<span class="mrk down" title="${magFaNum(-delta)} پله سقوط"><i></i><b>${magFaNum(-delta)}</b></span>`;
    return `<span class="mrk same" title="بدون تغییر"><i></i></span>`;
}
function magRankChart(hist) {
    if (!hist || !hist.weeks.length) return '';
    const W = 340, H = 214, L = 30, R = 18, T = 18, B = 34;
    const n = hist.weeks.length;
    const x = i => L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1));
    const y = r => T + (r - 1) * (H - T - B) / 3;
    const grid = [1, 2, 3, 4].map(r => `<line class="mrc-grid" x1="${L}" x2="${W - R}" y1="${y(r)}" y2="${y(r)}"/><text class="mrc-ylab" x="${L - 10}" y="${y(r) + 4}">${r}</text>`).join('');
    const xlab = hist.weeks.map((w, i) => `<text class="mrc-xlab" x="${x(i)}" y="${H - 12}">${magFaNum(w)}</text>`).join('');
    const order = [...TEAM_NAMES].sort((a, b) => hist.ranks[b][n - 1] - hist.ranks[a][n - 1]);          // leader drawn last (on top)
    const lines = order.map((t, k) => {
        const col = MAG_TEAM_COLORS[t] || '#64748b', rs = hist.ranks[t];
        const pts = rs.map((r, i) => `${x(i).toFixed(1)},${y(r).toFixed(1)}`);
        const d = 'M' + pts.join(' L');
        const dots = rs.map((r, i) => `<circle class="mrc-dot" cx="${x(i).toFixed(1)}" cy="${y(r).toFixed(1)}" r="${i === n - 1 ? 5.5 : 4}" fill="${col}" style="animation-delay:${400 + k * 120 + i * 90}ms"/>`).join('');
        const halo = MAG_LINE_HALO[t];        // black / dark-green lines get a light outline so they read on the navy panel
        return `<g>${n > 1 ? `${halo ? `<path class="mrc-line mrc-halo" d="${d}" stroke="${halo}" pathLength="1" style="animation-delay:${k * 120}ms"/>` : ''}<path class="mrc-line" d="${d}" stroke="${col}" pathLength="1" style="animation-delay:${k * 120}ms"/>` : ''}${dots}</g>`;
    }).join('');
    const legend = [...TEAM_NAMES].sort((a, b) => hist.ranks[a][n - 1] - hist.ranks[b][n - 1]).map(t => `
        <span class="mrc-leg"><i style="background:${MAG_TEAM_COLORS[t] || '#64748b'}"></i>${teamLabel(t)} <b>${magFaNum(hist.ranks[t][n - 1])}</b></span>`).join('');
    return `
        <div class="mrc-card">
            <svg class="mrc-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="نمودار رتبهٔ تیم‌ها در طول فصل">${grid}${xlab}${lines}</svg>
            <div class="mrc-axis"><span>هفته</span><svg class="mrc-axis-arrow" viewBox="0 0 22 10" aria-hidden="true"><path d="M1 5h18M15.5 1.5L20 5l-4.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
            <div class="mrc-legend">${legend}</div>
        </div>`;
}

// ---- interview: no emoji in the text; the reporter has a fixed on-page profile ----
const MAG_REPORTER = { name: 'آرش بهرامی', role: 'خبرنگار ارشد HARFS' };
function magNoEmoji(t) { return String(t == null ? '' : t).replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, '').replace(/\s{2,}/g, ' ').trim(); }

// ---- lineup suggestion per team: the AI's own (issue.lineupSuggestions) when the issue has them, otherwise worked out from the table + form ----
function magLineupSuggestions(issue) {
    if (Array.isArray(issue.lineupSuggestions) && issue.lineupSuggestions.length) return issue.lineupSuggestions;
    const rows = (issue.standingsTable || []).map(t => {
        const p = Math.max(1, t.P || 0);
        const f = (issue.formGuide || []).find(x => x.team === t.name) || {};
        return { team: t.name, P: t.P || 0, GF: t.GF || 0, GA: t.GA || 0, gfp: (t.GF || 0) / p, gap: (t.GA || 0) / p, f };
    });
    const fa = magFaNum, avg = n => fa((Math.round(n * 10) / 10).toString().replace('.', '٫'));
    const left = new Set(rows.map(r => r.team)), out = {};
    const take = (r, formation, idea) => { out[r.team] = { team: r.team, formation, idea }; left.delete(r.team); };
    const pool = () => rows.filter(r => left.has(r.team));
    // 1) best attack keeps attacking, 2) leakiest defence gets a back five, 3) weakest attack gets a creator, 4) the rest stay balanced
    let r = pool().sort((a, b) => b.gfp - a.gfp)[0];
    if (r) take(r, '4-3-3', `بهترین خط حمله (${fa(r.GF)} گل در ${fa(r.P)} بازی)؛ همین فشار بالا و سه‌نفرهٔ جلو را ادامه بدهید.`);
    r = pool().sort((a, b) => b.gap - a.gap)[0];
    if (r) take(r, '5-3-2', `${fa(r.GA)} گل خورده در ${fa(r.P)} بازی (میانگین ${avg(r.gap)})؛ با دفاع پنج‌نفره اول فضاها را ببندید.`);
    r = pool().sort((a, b) => a.gfp - b.gfp)[0];
    if (r) take(r, '4-2-3-1', `فقط ${fa(r.GF)} گل زده‌اید؛ یک هافبک خلاق پشت مهاجم بگذارید تا موقعیت‌ها بیشتر شود.`);
    pool().forEach(x => take(x, '4-4-2', 'ترکیب متعادل: دو خط چهارنفره و دو مهاجم؛ منظم بمانید و از هر فرصت استفاده کنید.'));
    return rows.map(x => out[x.team]);
}

// ---- Next week (end of the magazine): the upcoming league games + a short preview of each ----
function renderNextWeekSection(issue, ranksNow) {
    const s = issue.schedule;
    const hasOutlook = !!(issue.scheduleOutlook && String(issue.scheduleOutlook).trim());
    if (!s || s.status !== 'active') return hasOutlook ? `<div class="magazine-page"><h2 class="magazine-section-title"><i class="fas fa-calendar-days"></i> پیش از سوت</h2><p class="magazine-text">${escapeHtml(issue.scheduleOutlook).replace(/\n/g, '<br>')}</p></div>` : '';
    const mw = s.leagueMatchweek || {};
    const fixtures = s.nextLeagueFixtures || [];
    const previews = issue.fixturePreviews || [];
    const formOf = t => ((issue.formGuide || []).find(f => f.team === t) || {}).form || [];
    const side = t => `
        <div class="mnw-side">
            <img src="${teamLogoUrl(t)}" alt="" draggable="false" onerror="this.style.visibility='hidden'">
            <b>${teamLabel(t)}</b>
            <span class="mnw-rank">${ranksNow[t] ? 'رتبهٔ ' + magFaNum(ranksNow[t]) : ''}</span>
            <span class="mnw-form">${formOf(t).slice(0, 5).reverse().map(r => `<i class="${r}"></i>`).join('')}</span>
        </div>`;
    const cards = fixtures.map((x, i) => {
        const pv = previews.find(p => p.home === x.home && p.away === x.away) || previews[i];
        return `
        <div class="mnw-card" style="--i:${i}">
            <div class="mnw-vs">${side(x.home)}<div class="mnw-vs-mid"><span>VS</span></div>${side(x.away)}</div>
            ${pv && pv.take ? `<p class="mnw-take">${escapeHtml(pv.take)}</p>` : ''}
        </div>`;
    }).join('');
    return `
        <div class="magazine-page magazine-nextweek">
            <h2 class="magazine-section-title"><i class="fas fa-calendar-days"></i> پیش از سوت <span class="magazine-cup-badge">${mw.current ? `هفتهٔ ${magFaNum(mw.current)} از ${magFaNum(mw.total)}` : escapeHtml(s.phaseLabelFa || '')}</span></h2>
            ${cards || `<div class="magazine-cup-note">${escapeHtml(s.nextStepFa || 'این هفته بازی لیگ در برنامه نیست.')}</div>`}
            ${hasOutlook ? `<p class="magazine-text">${escapeHtml(issue.scheduleOutlook).replace(/\n/g, '<br>')}</p>` : ''}
        </div>`;
}

function renderSuperCupSection(issue) {
    const sc = issue.superCup;
    if (!sc || !sc.hasActivity || !sc.result) return '';
    const [a, b] = sc.result.teams || [];
    const [x, y] = String(sc.result.score || '').split('-');
    return `
        <div class="magazine-page magazine-cup">
            <h2 class="magazine-section-title"><i class="fas fa-bolt"></i> سوپرکاپ <span class="magazine-cup-badge">پایان‌یافته</span></h2>
            <div class="magazine-cup-card">
                <div class="magazine-cup-card-title">قهرمان لیگ و قهرمان CUP</div>
                <div class="magazine-cup-series">${teamLabel(a)} <b>${escapeHtml(x)}</b> - <b>${escapeHtml(y)}</b> ${teamLabel(b)}</div>
                <div class="magazine-cup-winner">🏆 ${teamLabel(sc.result.winner)}</div>
            </div>
            ${issue.superCupReport ? `<p class="magazine-text">${escapeHtml(issue.superCupReport).replace(/\n/g, '<br>')}</p>` : ''}
            <div class="magazine-cup-note">سوپرکاپ در جدول لیگ و مدال‌های CUP حساب نمی‌شود.</div>
        </div>`;
}

// Standings table: team names as short as the table needs — Nifa Mahmouz (the "Yellow" team) is always NMIYA.
function magStandingsName(team){
    const label = String(TEAM_DISPLAY_NAMES[team] || team || '?');
    if(team === 'Yellow' || /nifa|mahmou[sz]|\u0646\u06cc\u0641\u0627|\u0645\u0627\u0647\u0645\u0648/i.test(label)) return 'NMIYA';
    return label;
}
// ---- "آموزشگاه تاکتیک": a football system explained on a green pitch schematic (issue.tactics comes from scripts/generate-magazine.mjs) ----
function magTacticsPitch(d, uid) {
    const G = { gk: '#facc15', d: '#38bdf8', m: '#f8fafc', a: '#fb923c' };
    const num = (n, x, y) => `<g><circle cx="${x}" cy="${y}" r="2.7" fill="#fbbf24" stroke="#1f2937" stroke-width=".5"/><text x="${x}" y="${y + 1.05}" text-anchor="middle" font-size="3.2" font-weight="900" fill="#111827">${n}</text></g>`;
    const lines = (d.steps || []).map(st => {
        if (st.kind === 'badge') return '';
        const from = st.from || st.at, to = st.to; if (!from || !to) return '';
        const pass = st.kind === 'pass';
        const mx = (from[0] + to[0]) / 2, my = (from[1] + to[1]) / 2;
        return `<line x1="${from[0]}" y1="${from[1]}" x2="${to[0]}" y2="${to[1]}" stroke="${pass ? '#fde047' : '#ffffff'}" stroke-width="${pass ? 1.1 : .9}" ${pass ? '' : 'stroke-dasharray="2.2 1.6"'} stroke-linecap="round" marker-end="url(#${uid}-ah${pass ? 'p' : 'r'})"/>${num(st.n, mx, my)}`;
    }).join('');
    const badges = (d.steps || []).filter(st => st.kind === 'badge').map(st => num(st.n, st.at[0] + 4.6, st.at[1] - 4.6)).join('');
    const opp = (d.opp || []).map(o => `<circle cx="${o.x}" cy="${o.y}" r="2.3" fill="#ef4444" stroke="#7f1d1d" stroke-width=".5"/><text x="${o.x}" y="${o.y + .95}" text-anchor="middle" font-size="2.6" font-weight="800" fill="#fff">×</text>`).join('');
    const me = (d.players || []).map(q => `<circle cx="${q.x}" cy="${q.y}" r="2.7" fill="${G[q.g] || '#fff'}" stroke="#0f172a" stroke-width=".5"/><text x="${q.x}" y="${q.y + .95}" text-anchor="middle" font-size="2.15" font-weight="900" fill="#0f172a">${escapeHtml(q.t || '')}</text>`).join('');
    const ball = d.ball ? `<circle cx="${d.ball.x}" cy="${d.ball.y}" r="1.35" fill="#fff" stroke="#111" stroke-width=".4"/>` : '';
    return `<svg class="mtac-pitch" viewBox="0 0 68 105" xmlns="http://www.w3.org/2000/svg" direction="ltr" role="img" aria-label="${escapeHtml(d.caption || '')}">
        <defs>
            <linearGradient id="${uid}-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a9d5d"/><stop offset="1" stop-color="#2a8049"/></linearGradient>
            <marker id="${uid}-ahp" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="3.4" markerHeight="3.4" orient="auto"><path d="M0 0L6 3L0 6z" fill="#fde047"/></marker>
            <marker id="${uid}-ahr" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="3.4" markerHeight="3.4" orient="auto"><path d="M0 0L6 3L0 6z" fill="#fff"/></marker>
        </defs>
        ${magPitchBg(uid)}
        ${opp}${lines}${me}${ball}${badges}
    </svg>`;
}

// ---- "آموزشگاه تاکتیک" (new format): ANIMATED schematic. Blue = our team, red = the opponent; players glide from phase to phase.
// Data (positions of all 22 players per phase, arrows, ball) comes from scripts/tactics-deep-block.mjs via issue.tactics.systems. ----
const MAG_TAC_REG = {};
// Issues already published carry the old positions: the schematic always takes the current, checked scenes from the episode file.
const MAG_TAC_FRESH = {};
try{ import('../scripts/tactics-deep-block.mjs?v=' + (typeof APP_VERSION !== 'undefined' ? APP_VERSION : '')).then(m => m.DEEP_BLOCK_EPISODE.systems.forEach(x => { MAG_TAC_FRESH[x.id] = x; MAG_TAC_FRESH[x.nameFa] = x; })).catch(()=>{}); }catch(_){ if(typeof harfsLogErr==='function') harfsLogErr('magazine', _); }
// one pitch for every board: stripes, boxes with their arcs, spots and corners
function magPitchBg(uid){
    return `<rect width="68" height="105" rx="3.5" fill="url(#${uid}-g)"/>
        ${[0,1,2,3,4].map(i => `<rect x="2.5" y="${2.5 + i * 20}" width="63" height="10" fill="#fff" opacity=".085"/>`).join('')}
        <g fill="none" stroke="#fff" stroke-opacity=".78" stroke-width=".48">
            <rect x="2.5" y="2.5" width="63" height="100"/><path d="M2.5 52.5H65.5"/><circle cx="34" cy="52.5" r="8.7"/>
            <path d="M15 2.5v15.7h38V2.5M25.5 2.5v5.3h17V2.5M15 102.5V86.8h38v15.7M25.5 102.5v-5.3h17v5.3"/>
            <path d="M27.1 18.2a8.7 8.7 0 0 0 13.8 0M27.1 86.8a8.7 8.7 0 0 1 13.8 0M4.5 2.5a2 2 0 0 1-2 2M63.5 2.5a2 2 0 0 0 2 2M2.5 100.5a2 2 0 0 1 2 2M65.5 100.5a2 2 0 0 0-2 2"/>
        </g>
        <g fill="#fff" fill-opacity=".85"><circle cx="34" cy="52.5" r=".65"/><circle cx="34" cy="13" r=".55"/><circle cx="34" cy="92" r=".55"/></g>`;
}
// line icons for the three lines (inline SVG: the trimmed icon font does not have them): shield, passing hub, target
function magRoleIcon(cls){
    const p = cls === 'mtac-d' ? '<path d="M12 3l7.5 2.8v5.6c0 4.6-3.1 8-7.5 9.6-4.4-1.6-7.5-5-7.5-9.6V5.8z"/><path d="M9 12l2.2 2.2L15.5 10"/>'
        : cls === 'mtac-m' ? '<circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="12" cy="20.5" r="2"/><path d="M6.6 7.3l3.1 2.8M17.4 7.3l-3.1 2.8M12 15v3.5"/>'
        : '<circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="3.6"/><path d="M11 13l9-9M16 3.5h4.5V8"/>';
    return `<span class="mtac-role-ic"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg></span>`;
}
function magTacSystemHtml(sys, uid) {
    const fresh = MAG_TAC_FRESH[sys.id] || MAG_TAC_FRESH[sys.nameFa];
    if (fresh) sys = { ...sys, me: fresh.me, links: fresh.links, scenes: fresh.scenes };
    MAG_TAC_REG[uid] = sys;
    const sc0 = sys.scenes[0];
    const kinds = {}; sys.scenes.forEach(sc => (sc.arrows || []).forEach(a => { kinds[a.k] = 1; }));
    const mk = (k, col) => `<marker id="${uid}-m-${k}" viewBox="0 0 6 6" refX="4.6" refY="3" markerWidth="3.2" markerHeight="3.2" orient="auto"><path d="M0 .4L6 3L0 5.6z" fill="${col}"/></marker>`;
    const me = (sc0.me || []).map((p, i) => `<g class="mtac-me" transform="translate(${p[0]} ${p[1]})"><circle class="mtac-ring" r="5"/><circle r="2.9" fill="#2563eb" stroke="#dbeafe" stroke-width=".6"/><text y=".95" text-anchor="middle" font-size="2.2" font-weight="900" fill="#fff">${escapeHtml((sys.me || [])[i] || '')}</text></g>`).join('');
    const op = (sc0.opp || []).map(p => `<g class="mtac-op" transform="translate(${p[0]} ${p[1]})"><circle r="2.7" fill="#ef4444" stroke="#fecaca" stroke-width=".55"/></g>`).join('');
    const links = (sys.links || []).map(() => '<polyline class="mtac-link"/>').join('');
    const chips = sys.scenes.map((sc, i) => `<button type="button" class="mtac-chip${i ? '' : ' on'}" data-i="${i}"><span>${magFaNum(i + 1)}</span>${escapeHtml(sc.title || '')}</button>`).join('');
    const role = (cls, title, txt) => txt ? `<div class="mtac-role ${cls}"><b>${magRoleIcon(cls)}${title}</b><p>${escapeHtml(txt)}</p></div>` : '';
    const lg = (cls, label) => `<span><i class="${cls}"></i>${label}</span>`;
    return `
        <div class="mtac-sys" data-tac="${uid}">
            <div class="mtac-sys-head"><b>${escapeHtml(sys.nameFa || '')}</b><span class="mtac-coach">${magClubify(escapeHtml(sys.coachFa || ''))}</span><bdi class="mtac-formation" dir="ltr">${escapeHtml(sys.formation || '')}</bdi></div>
            ${sys.summary ? `<p class="magazine-text">${escapeHtml(sys.summary)}</p>` : ''}
            <div class="mtac-stage">
                <svg class="mtac-pitch" viewBox="0 0 68 105" xmlns="http://www.w3.org/2000/svg" direction="ltr" role="img" aria-label="${escapeHtml(sys.nameFa || '')}">
                    <defs>
                        <linearGradient id="${uid}-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a9d5d"/><stop offset="1" stop-color="#2a8049"/></linearGradient>
                        ${mk('pass', '#fde047')}${mk('run', '#ffffff')}${mk('press', '#fb923c')}${mk('opass', '#fecaca')}
                    </defs>
                    ${magPitchBg(uid)}
                    <g class="mtac-links">${links}</g>
                    <g class="mtac-arrows"></g>
                    <g class="mtac-ops">${op}</g>
                    <g class="mtac-mes">${me}</g>
                    <g class="mtac-ball" transform="translate(${sc0.ball[0] + 3.2} ${sc0.ball[1] + 2.4})"><circle r="1.55" fill="#fff" stroke="#111" stroke-width=".45"/><circle r=".55" fill="#111"/></g>
                </svg>
                <div class="mtac-shape"><bdi dir="auto">${escapeHtml(sc0.shape || '')}</bdi></div>
                <button type="button" class="mtac-play" aria-label="pause / play"><i class="fas fa-pause"></i></button>
            </div>
            <div class="mtac-legend">${lg('mtac-lg-me', 'تیم ما')}${lg('mtac-lg-opp', 'حریف')}${lg('mtac-lg-ball', 'توپ')}${kinds.pass ? lg('mtac-lg-pass', 'پاس') : ''}${kinds.run ? lg('mtac-lg-run', 'حرکت بدون توپ') : ''}${kinds.press ? lg('mtac-lg-press', 'پرس') : ''}<span><b>↑</b> جهت حمله</span></div>
            <div class="mtac-phase"><b class="mtac-phase-title">${escapeHtml(sc0.title || '')}</b><p class="mtac-phase-text">${escapeHtml(sc0.text || '')}</p></div>
            <div class="mtac-chips">${chips}</div>
            <div class="mtac-roles">${role('mtac-d', 'مدافعان', sys.defense)}${role('mtac-m', 'هافبک‌ها', sys.midfield)}${role('mtac-a', 'خط حمله', sys.attack)}</div>
            ${sys.conclusion ? `<p class="magazine-commentary">${escapeHtml(sys.conclusion)}</p>` : ''}
        </div>`;
}

// Brings every animated schematic in `root` to life: auto-plays while visible, tap a phase to jump to it, button pauses/plays.
function magTacticsMount(root) {
    (root || document).querySelectorAll('.mtac-sys[data-tac]').forEach(el => { if (!el._tacOn) { el._tacOn = true; magTacCtl(el); } });
}
function magTacCtl(el) {
    const sys = MAG_TAC_REG[el.dataset.tac]; if (!sys || !sys.scenes || !sys.scenes.length) return;
    const sc = sys.scenes, N = sc.length;
    const meEls = [...el.querySelectorAll('.mtac-me')], opEls = [...el.querySelectorAll('.mtac-op')];
    const ballEl = el.querySelector('.mtac-ball'), arrowsG = el.querySelector('.mtac-arrows');
    const linkEls = [...el.querySelectorAll('.mtac-link')], chips = [...el.querySelectorAll('.mtac-chip')];
    const titleEl = el.querySelector('.mtac-phase-title'), textEl = el.querySelector('.mtac-phase-text'), shapeEl = el.querySelector('.mtac-shape bdi');
    const playBtn = el.querySelector('.mtac-play'), phaseBox = el.querySelector('.mtac-phase');
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cp = a => a.map(p => p.slice());
    let cur = { me: cp(sc[0].me), opp: cp(sc[0].opp), ball: sc[0].ball.slice() };
    let idx = 0, playing = !reduce, visible = false, busy = false, timer = 0, raf = 0;
    const ease = k => (k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
    const tr = p => `translate(${p[0].toFixed(2)} ${p[1].toFixed(2)})`;
    const trBall = p => `translate(${(p[0] + 3.2).toFixed(2)} ${(p[1] + 2.4).toFixed(2)})`;   // ball at the player's feet, never on top of the label

    function paint() {
        meEls.forEach((g, i) => g.setAttribute('transform', tr(cur.me[i])));
        opEls.forEach((g, i) => g.setAttribute('transform', tr(cur.opp[i])));
        ballEl.setAttribute('transform', trBall(cur.ball));
        (sys.links || []).forEach((grp, k) => { if (linkEls[k]) linkEls[k].setAttribute('points', grp.map(i => cur.me[i].join(',')).join(' ')); });
    }
    function drawArrows(n) {
        arrowsG.innerHTML = (sc[n].arrows || []).map(a => {
            const dx = a.to[0] - a.from[0], dy = a.to[1] - a.from[1], len = Math.hypot(dx, dy) || 1;
            const s = len > 9 ? 3 : 0, e = len > 9 ? 3.3 : 0.8;
            const x1 = a.from[0] + dx / len * s, y1 = a.from[1] + dy / len * s, x2 = a.to[0] - dx / len * e, y2 = a.to[1] - dy / len * e;
            return `<line class="mtac-ar mtac-ar-${a.k}" x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" marker-end="url(#${el.dataset.tac}-m-${a.k})"/>`;
        }).join('');
    }
    function showScene(n) {
        idx = n;
        chips.forEach((c, i) => c.classList.toggle('on', i === n));
        titleEl.textContent = sc[n].title || ''; textEl.innerHTML = escapeHtml(sc[n].text || ''); shapeEl.textContent = sc[n].shape || '';
        phaseBox.classList.remove('mtac-swap'); void phaseBox.offsetWidth; phaseBox.classList.add('mtac-swap');
        meEls.forEach((g, i) => g.classList.toggle('hl', (sc[n].hl || []).indexOf(i) >= 0));
    }
    function schedule() {
        clearTimeout(timer);
        if (!playing || !visible || busy) return;
        timer = setTimeout(() => { if (!el.isConnected) return; go((idx + 1) % N); }, idx === N - 1 ? 3800 : 3300);
    }
    function go(n) {
        clearTimeout(timer); cancelAnimationFrame(raf);
        showScene(n); arrowsG.innerHTML = '';
        const from = { me: cp(cur.me), opp: cp(cur.opp), ball: cur.ball.slice() }, to = sc[n];
        const dur = reduce ? 0 : (n === 0 ? 2100 : 1600), t0 = performance.now();
        busy = true;
        const done = () => { cur = { me: cp(to.me), opp: cp(to.opp), ball: to.ball.slice() }; paint(); drawArrows(n); busy = false; schedule(); };
        if (!dur) { done(); return; }
        const step = now => {
            if (!el.isConnected) { busy = false; return; }
            const k = Math.min(1, (now - t0) / dur), e = ease(k);
            const lerp = (a, b) => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
            cur = { me: from.me.map((p, i) => lerp(p, to.me[i])), opp: from.opp.map((p, i) => lerp(p, to.opp[i])), ball: lerp(from.ball, to.ball) };
            paint();
            if (k < 1) raf = requestAnimationFrame(step); else done();
        };
        raf = requestAnimationFrame(step);
    }
    chips.forEach((c, i) => c.addEventListener('click', () => go(i)));
    playBtn.addEventListener('click', () => {
        playing = !playing;
        playBtn.innerHTML = `<i class="fas fa-${playing ? 'pause' : 'play'}"></i>`;
        if (playing) schedule(); else clearTimeout(timer);
    });
    if (reduce) playBtn.innerHTML = '<i class="fas fa-play"></i>';
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else schedule(); });
    if ('IntersectionObserver' in window) {
        new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) schedule(); else clearTimeout(timer); }, { threshold: .4 }).observe(el.querySelector('.mtac-stage'));
    } else { visible = true; }
    paint(); drawArrows(0); showScene(0); schedule();
}

function renderTacticsSection(issue) {
    const t = issue && issue.tactics;
    if (t && t.article) {
        const paras = String(t.article).split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
        return `
        <div class="magazine-page magazine-tactics">
            <h2 class="magazine-section-title"><i class="fas fa-lightbulb"></i> تخته تاکتیک</h2>
            ${t.title ? `<div class="mtac-sub">${magClubify(escapeHtml(t.title))}</div>` : ''}
            ${t.intro ? `<p class="magazine-text">${escapeHtml(t.intro)}</p>` : ''}
            <div class="mtac-article">${paras.map(p => `<p class="magazine-text">${escapeHtml(p)}</p>`).join('')}</div>
            ${t.closing ? `<div class="mtac-note"><i class="fas fa-circle-info"></i><span>${escapeHtml(t.closing)}</span></div>` : ''}
            ${t.nextTeaser ? `<div class="mtac-next"><i class="fas fa-forward"></i><span>${escapeHtml(t.nextTeaser)}</span></div>` : ''}
        </div>`;
    }
    if (t && Array.isArray(t.systems) && t.systems.length) {
        const base = 'mtac' + (issue.issueNumber || 0);
        return `
        <div class="magazine-page magazine-tactics">
            <h2 class="magazine-section-title"><i class="fas fa-lightbulb"></i> تخته تاکتیک</h2>
            ${t.title ? `<div class="mtac-sub">${magClubify(escapeHtml(t.title))}</div>` : ''}
            ${t.intro ? `<p class="magazine-text">${escapeHtml(t.intro)}</p>` : ''}
            ${t.systems.map((sys, i) => magTacSystemHtml(sys, base + 's' + i)).join('')}
            ${t.nextTeaser ? `<div class="mtac-next"><i class="fas fa-forward"></i><span>${escapeHtml(t.nextTeaser)}</span></div>` : ''}
        </div>`;
    }
    if (!t || !t.diagram) return '';
    const uid = 'mtac' + (issue.issueNumber || 0);
    const stepDefs = (t.diagram.steps || []).filter(st => st.hintFa);
    const steps = stepDefs.map((st, i) => `<li><span class="mtac-n">${magFaNum(st.n)}</span><span>${escapeHtml((t.steps && t.steps[i]) || st.hintFa)}</span></li>`).join('');
    const role = (cls, title, txt) => txt ? `<div class="mtac-role ${cls}"><b>${title}</b><p>${escapeHtml(txt)}</p></div>` : '';
    return `
        <div class="magazine-page magazine-tactics">
            <h2 class="magazine-section-title"><i class="fas fa-lightbulb"></i> تخته تاکتیک</h2>
            ${t.title ? `<div class="mtac-sub">${magClubify(escapeHtml(t.title))}</div>` : ''}
            ${t.intro ? `<p class="magazine-text">${escapeHtml(t.intro)}</p>` : ''}
            <div class="mtac-roles">
                ${role('mtac-d', 'مدافعان', t.defense)}${role('mtac-m', 'هافبک‌ها', t.midfield)}${role('mtac-a', 'خط حمله', t.attack)}
            </div>
            <div class="mtac-board">
                ${magTacticsPitch(t.diagram, uid)}
                <div class="mtac-caption">${escapeHtml(t.diagram.caption || '')}</div>
                <div class="mtac-legend"><span><i style="background:#38bdf8"></i>دفاع</span><span><i style="background:#f8fafc"></i>میانه</span><span><i style="background:#fb923c"></i>حمله</span><span><i style="background:#ef4444"></i>حریف</span></div>
            </div>
            ${steps ? `<ol class="mtac-steps">${steps}</ol>` : ''}
            ${t.conclusion ? `<p class="magazine-commentary">${escapeHtml(t.conclusion)}</p>` : ''}
            ${t.nextTeaser ? `<div class="mtac-next"><i class="fas fa-forward"></i><span>${escapeHtml(t.nextTeaser)}</span></div>` : ''}
        </div>`;
}

function renderMagazine(issue) {
    const body = document.getElementById('magazine-body');
    if (!body) return;

    const coverFile = issue.coverImage || DEFAULT_MAGAZINE_COVER;
    const coverUrl = `${GITHUB_IMAGE_BASE_URL}${coverFile}?v=${issue.issueDate}`;
    const defaultCoverUrl = `${GITHUB_IMAGE_BASE_URL}${DEFAULT_MAGAZINE_COVER}?v=${issue.issueDate}`;

    // ---- rank over the season (arrows + chart) ----
    const hist = magRankHistory(issue);
    const deltas = magRankDeltas(issue, hist);
    const ranksNow = {};
    if (hist) TEAM_NAMES.forEach(t => { ranksNow[t] = hist.ranks[t][hist.weeks.length - 1]; });

    // ---- standings (same order as the app's league table: points, then goal difference) ----
    const sortedTable = (issue.standingsTable || []).slice().sort((a, b) => (b.Pts || 0) - (a.Pts || 0) || ((b.GF || 0) - (b.GA || 0)) - ((a.GF || 0) - (a.GA || 0)));
    sortedTable.forEach((t, i) => { if (!ranksNow[t.name]) ranksNow[t.name] = i + 1; });
    const standingsRows = sortedTable.map((t, i) => `
            <tr>
                <td class="mag-rank-cell"><span class="mag-rank-num">${i + 1}</span>${magRankArrow(deltas ? deltas[t.name] : null)}</td>
                <td class="mag-st-team"><span class="mag-st-cell"><span class="mag-st-name">${escapeHtml(magStandingsName(t.name))}</span><img src="${teamLogoUrl(t.name)}" alt="" draggable="false" onerror="this.style.visibility='hidden'"></span></td>
                <td>${t.P ?? '—'}</td>
                <td>${t.W ?? '—'}</td>
                <td>${t.D ?? '—'}</td>
                <td>${t.L ?? '—'}</td>
                <td>${t.Pts ?? '—'}</td>
            </tr>`).join('');

    // ---- title race: rank-vs-week chart (older issues without rank data keep the points bars) ----
    // ---- title race: the rank-vs-week chart ----
    const waitingForMatches = !hist && magNeedsMatches(issue);
    if (waitingForMatches) magEnsureMatchHistory();
    // only the new chart is ever shown; an issue with no rank data (old archive, no live matches) simply has no chart
    const raceVisual = hist ? magRankChart(hist) : (waitingForMatches ? '<div class="mrc-card mrc-wait"><span class="spinner" style="width:30px;height:30px;"></span></div>' : '');

    // ---- weekly records ----
    const wr = issue.weeklyRecords;
    const statCards = wr ? `
        <div class="magazine-stat-grid">
            ${wr.highestScoring ? `
            <div class="magazine-stat-card">
                <div class="magazine-stat-card-label">پرگل‌ترین بازی هفته</div>
                <div class="magazine-stat-card-value">${escapeHtml(wr.highestScoring.score)}</div>
                <div class="magazine-stat-card-sub">${teamLabel(wr.highestScoring.home)} - ${teamLabel(wr.highestScoring.away)}</div>
            </div>` : ''}
            ${wr.biggestMargin ? `
            <div class="magazine-stat-card">
                <div class="magazine-stat-card-label">بزرگ‌ترین اختلاف نتیجه</div>
                <div class="magazine-stat-card-value">${escapeHtml(wr.biggestMargin.score)}</div>
                <div class="magazine-stat-card-sub">${teamLabel(wr.biggestMargin.home)} - ${teamLabel(wr.biggestMargin.away)}</div>
            </div>` : ''}
        </div>` : '';

    const spotlights = (issue.playerSpotlights || []).map(s => `
        <div class="magazine-spotlight-card">
            <div class="magazine-spotlight-team">${teamLabel(s.team)}</div>
            <div class="magazine-spotlight-headline">${escapeHtml(s.headline)}</div>
            <div class="magazine-spotlight-note">${escapeHtml(s.note)}</div>
        </div>`).join('');

    const recommendations = (issue.recommendations || []).map(r => `<li>${escapeHtml(r)}</li>`).join('');
    const lineups = magLineupSuggestions(issue).map((l, i) => `
        <div class="mlu-card" style="--i:${i}">
            <div class="mlu-top"><img src="${teamLogoUrl(l.team)}" alt="" draggable="false" onerror="this.style.visibility='hidden'"><b>${teamLabel(l.team)}</b><span class="mlu-form">${escapeHtml(String(l.formation || ''))}</span></div>
            <p>${escapeHtml(l.idea || '')}</p>
        </div>`).join('');

    // ---- interview (fictional, one team per issue): a little scene with bubbles; after a bad week it ends in a walk-out ----
    const iv = issue.interview;
    const qa = (iv && iv.qAndA) || [];
    const ivReporter = iv && iv.v2 ? (iv.reporterName || 'پیتر پرکار') : MAG_REPORTER.name;
    const ivReporterRole = iv && iv.v2 ? 'خبرنگار روزنامهٔ دیلی HARFS' : MAG_REPORTER.role;
    const ivCoach = iv ? magNoEmoji(iv.intervieweeName || teamLabel(iv.team)) : '';
    // Printed press-conference transcript (not a chat): masthead, headline, byline, then question / answer paragraphs.
    const interviewSection = iv ? `
        <div class="magazine-page magazine-interview mpr">
            <h2 class="magazine-section-title"><i class="fas fa-microphone"></i> پشت میکروفون</h2>
            <article class="mpr-paper">
                <div class="mpr-mast"><span class="mpr-mast-name">DAILY HARFS</span><span class="mpr-mast-tag">گفتگوی ویژه پس از بازی</span></div>
                ${iv.headline ? `<h3 class="mpr-headline"><span class="mpr-quote">${escapeHtml(magNoEmoji(iv.headline))}</span>${iv.headlineBy ? `<small class="mpr-quote-by">— ${escapeHtml(magNoEmoji(iv.headlineBy))}</small>` : ''}</h3>` : ''}
                <div class="mpr-byline">
                    <img src="${teamLogoUrl(iv.team)}" alt="" draggable="false" onerror="this.style.visibility='hidden'">
                    <span><b>${escapeHtml(ivCoach)}</b> · ${escapeHtml(magNoEmoji(iv.intervieweeRole || 'سرمربی'))} ${teamLabel(iv.team)}</span>
                    <span class="mpr-byline-sep"></span>
                    <span>گفتگو: <b>${escapeHtml(ivReporter)}</b>، ${escapeHtml(ivReporterRole)}</span>
                </div>
                ${iv.scene ? `<p class="mpr-scene">${escapeHtml(magNoEmoji(iv.scene))}</p>` : ''}
                <div class="mpr-body">
                    ${qa.map((x, i) => `
                    <p class="mpr-q" style="--i:${i * 2}"><span class="mpr-who">${escapeHtml(ivReporter)}</span>${escapeHtml(magNoEmoji(x.question))}</p>
                    <p class="mpr-a" style="--i:${i * 2 + 1}"><span class="mpr-who mpr-who-coach">${escapeHtml(ivCoach)}</span>${escapeHtml(magNoEmoji(x.answer).replace(/^\s*[(（][^)）]*[)）]\s*/, ''))}</p>`).join('')}
                </div>
            </article>
        </div>` : '';

    // ---- week type: both | league_only | cup_only | quiet (older issues: undefined = league layout) ----
    const weekType = issue.weekType || 'league_only';
    const cupSection = renderCupSection(issue) + renderSuperCupSection(issue);
    const idleByDesign = !!issue.schedule?.leagueIdleByDesign;
    const leagueIdleNote = (weekType === 'cup_only' || weekType === 'quiet')
        ? (idleByDesign
            ? `<div class="magazine-cup-note">لیگ طبق برنامهٔ فصل (${escapeHtml(issue.schedule.phaseLabelFa || '')}) فعلاً متوقف است؛ جدول زیر وضعیت فعلی لیگ است.</div>`
            : '<div class="magazine-cup-note">این هفته بازی لیگ برگزار نشد؛ جدول زیر وضعیت فعلی لیگ است.</div>') : '';
    const hasCupLayout = !!issue.weekType;

    body.innerHTML = `
        <div class="magazine-hero">
            <img src="${coverUrl}" class="magazine-hero-img" alt="cover" onerror="if(this.src!=='${defaultCoverUrl}'){this.src='${defaultCoverUrl}';}else{this.style.display='none';}">
            <div class="magazine-hero-scrim"></div>
            <div class="magazine-hero-content">
                <h1 class="magazine-title">${escapeHtml(issue.issueTitle)}</h1>
            </div>
        </div>
        <div class="magazine-hero-meta">
            <div class="mhm-top">
                <div class="mhm-id">
                    <div class="magazine-masthead">HARFS WEEKLY</div>
                    <div class="magazine-issue-date">شمارهٔ ${issue.issueNumber ?? ''} · ${jFormatDate(issue.issueDate)}</div>
                </div>
            </div>
            <div class="magazine-subtitle">${escapeHtml(issue.coverSubtitle)}</div>
        </div>

        ${weekType === 'cup_only' ? cupSection : ''}

        <div class="magazine-page">
            <h2 class="magazine-section-title"><i class="fas fa-newspaper"></i> روی چمن</h2>
            <p class="magazine-text">${escapeHtml(issue.matchReport).replace(/\n/g, '<br>')}</p>
        </div>
        ${issue.coachStatement?.text ? `<div class="magazine-page">
            <h2 class="magazine-section-title"><i class="fas fa-quote-right"></i> حرف سرمربی</h2>
            <p class="magazine-text">«${escapeHtml(issue.coachStatement.text)}»</p>
            <p class="magazine-text" style="opacity:.7;font-weight:800">${escapeHtml(issue.coachStatement.name || '')}، سرمربی افسی گیلاس</p>
        </div>` : ''}

        <div class="magazine-page">
            <h2 class="magazine-section-title"><i class="fas fa-table"></i> ${issue.seasonContext?.tableRepresents === 'ended_season_final' && issue.seasonContext.endedSeasonId ? `جدول نهایی فصل ${issue.seasonContext.endedSeasonId}` : 'پله‌ها'}</h2>
            <table class="magazine-table">
                <thead><tr><th>#</th><th class="mag-st-team-h">تیم</th><th>P</th><th>W</th><th>D</th><th>L</th><th>Pt</th></tr></thead>
                <tbody>${standingsRows}</tbody>
            </table>
            ${leagueIdleNote}
            ${(issue.standingsCommentary || '').trim() ? `<p class="magazine-commentary">${escapeHtml(issue.standingsCommentary)}</p>` : ''}
        </div>

        ${(hist || waitingForMatches || (issue.titleRaceCommentary || '').trim()) ? `
        <div class="magazine-page">
            <h2 class="magazine-section-title"><i class="fas fa-crown"></i> تعقیب و گریز</h2>
            ${raceVisual}
            ${(issue.titleRaceCommentary || '').trim() ? `<p class="magazine-commentary">${escapeHtml(issue.titleRaceCommentary)}</p>` : ''}
        </div>` : ''}

        ${weekType === 'both' ? cupSection : ''}

        <div class="magazine-page">
            <h2 class="magazine-section-title"><i class="fas fa-fire"></i> عجیب ولی واقعی</h2>
            ${statCards}
            <p class="magazine-text">${escapeHtml(issue.recordsAndOddities).replace(/\n/g, '<br>')}</p>
        </div>

        ${spotlights ? `
        <div class="magazine-page">
            <h2 class="magazine-section-title"><i class="fas fa-star"></i> زیر ذره‌بین</h2>
            <div class="magazine-spotlight-grid">${spotlights}</div>
        </div>` : ''}

        ${interviewSection}

        ${renderTacticsSection(issue)}

        ${(lineups || recommendations) ? `
        <div class="magazine-page">
            <h2 class="magazine-section-title"><i class="fas fa-futbol"></i> ترکیب پیشنهادی</h2>
            ${lineups ? `<div class="mlu-grid">${lineups}</div>` : ''}
            ${recommendations ? `<ul class="magazine-recommendations mag-recs-mini">${recommendations}</ul>` : ''}
        </div>` : ''}

        ${renderNextWeekSection(issue, ranksNow)}

        <div class="magazine-page magazine-records-link-wrap">
            <button type="button" class="magazine-records-link" onclick="if(typeof openRecordsSheet==='function')openRecordsSheet('season')">
                <span class="mrl-ico"><i class="fas fa-medal"></i></span>
                <span class="mrl-txt"><b>رکوردهای لیگ</b></span>
            </button>
            <button type="button" class="magazine-records-link mrl-sched" onclick="navigate('league');seasonShowView('schedule');schedFromMagazine=true">
                <span class="mrl-ico"><i class="fas fa-calendar-days"></i></span>
                <span class="mrl-txt"><b>برنامهٔ بازی‌ها</b></span>
            </button>
        </div>

        <div class="magazine-page magazine-closing">
            <p>${escapeHtml(issue.funnyClosing)}</p>
        </div>
    `;
    magTacticsMount(body);                                                   // start the animated tactics schematics
    if (typeof magCommentsMount === 'function') magCommentsMount(issue);   // comments section at the very end (js/magazine-comments.js)
}

// ============================================================
// Admin — edit / delete the issue currently being viewed.
// Uses the same GitHub PAT + saveFile() pattern as every other admin
// write in the app (see js/memories.js).
// ============================================================
let magazineEditIdx = null;

// The regular `loadMagazine()` above reads via the fast raw.githubusercontent
// mirror (no sha in the response), so before the first admin write in a
// session we fetch the file's current sha via the GitHub Contents API —
// exactly like every other admin section in this app (see js/memories.js).
async function ensureMagazineArchiveSha() {
    if (magazineArchiveSha) return magazineArchiveSha;
    try {
        const res = await fetch(`${BASE_API}${GITHUB_MAGAZINE_ARCHIVE_FILE}?ref=${GITHUB_LEAGUE_BRANCH}`);
        if (res.ok) { const d = await res.json(); magazineArchiveSha = d.sha; }
    } catch(e){ if(typeof harfsLogErr==='function') harfsLogErr('magazine', e); }
    return magazineArchiveSha;
}

function editMagazineIssue(idx) {
    const issue = magazineArchive[idx];
    if (!issue) return;
    magazineEditIdx = idx;
    document.getElementById('magazine-edit-title').value = issue.issueTitle || '';
    document.getElementById('magazine-edit-subtitle').value = issue.coverSubtitle || '';
    document.getElementById('magazine-edit-standings').value = issue.standingsCommentary || '';
    document.getElementById('magazine-edit-titlerace').value = issue.titleRaceCommentary || '';
    document.getElementById('magazine-edit-report').value = issue.matchReport || '';
    document.getElementById('magazine-edit-records').value = issue.recordsAndOddities || '';
    document.getElementById('magazine-edit-closing').value = issue.funnyClosing || '';
    document.getElementById('magazine-edit-recs').value = (issue.recommendations || []).join('\n');
    document.getElementById('magazine-edit-modal').classList.add('open');
}
function closeMagazineEditModal() {
    document.getElementById('magazine-edit-modal').classList.remove('open');
    magazineEditIdx = null;
}
async function saveMagazineEdit() {
    if (magazineEditIdx === null) return;
    const issue = magazineArchive[magazineEditIdx];
    if (!issue) return;
    await ensureMagazineArchiveSha();
    issue.issueTitle = document.getElementById('magazine-edit-title').value.trim();
    issue.coverSubtitle = document.getElementById('magazine-edit-subtitle').value.trim();
    issue.standingsCommentary = document.getElementById('magazine-edit-standings').value.trim();
    issue.titleRaceCommentary = document.getElementById('magazine-edit-titlerace').value.trim();
    issue.matchReport = document.getElementById('magazine-edit-report').value.trim();
    issue.recordsAndOddities = document.getElementById('magazine-edit-records').value.trim();
    issue.funnyClosing = document.getElementById('magazine-edit-closing').value.trim();
    issue.recommendations = document.getElementById('magazine-edit-recs').value.split('\n').map(s => s.trim()).filter(Boolean);

    const saved = await saveFile(GITHUB_MAGAZINE_ARCHIVE_FILE, magazineArchive, `Edit magazine issue #${issue.issueNumber}`, magazineArchiveSha);
    if (saved) {
        idbSet('magazineArchive', 'v', magazineArchive);
        showToast('مجله ذخیره شد', 'success', 1800);
        closeMagazineEditModal();
        renderCurrentIssue();
    } else {
        showToast('خطا در ذخیره: ' + (lastSaveFileError || 'نامشخص'), 'error', 3000);
    }
}
async function deleteMagazineIssue(idx) {
    const issue = magazineArchive[idx];
    if (!issue) return;
    const ok = await showConfirm({ icon:'🗑️', title:`حذف شمارهٔ ${issue.issueNumber}؟`, message:'این شماره برای همیشه از آرشیو مجله حذف می‌شود و قابل بازگشت نیست.', okLabel:'حذف', okColor:'red' });
    if (!ok) return;
    await ensureMagazineArchiveSha();
    const prevArchive = magazineArchive.slice();
    const updated = magazineArchive.filter((_, i) => i !== idx);
    const saved = await saveFile(GITHUB_MAGAZINE_ARCHIVE_FILE, updated, `Delete magazine issue #${issue.issueNumber}`, magazineArchiveSha);
    if (saved) {
        magazineArchive = updated;
        idbSet('magazineArchive', 'v', magazineArchive);
        magazineIssueIdx = Math.min(idx, magazineArchive.length - 1);
        showToast('شماره حذف شد', 'success', 1800);
        renderCurrentIssue();
    } else {
        magazineArchive = prevArchive;
        showToast('خطا در حذف: ' + (lastSaveFileError || 'نامشخص'), 'error', 3000);
    }
}

// ============================================================
// ADMIN — on-demand generation (Admin Panel → Weekly Magazine)
// ------------------------------------------------------------
// Replaces the old cron-based auto-publish (see .github/workflows/
// weekly-magazine.yml, now workflow_dispatch-only): the admin taps a
// button here, this fires the workflow via GitHub's REST API, then
// polls the run so the admin can watch it build in real time.
//
// IMPORTANT — this needs more than the usual GitHub PAT scope. The
// same GitHub token used everywhere else in this app (the Worker's GITHUB_PAT secret;
// no browser holds a token anymore) only ever needs Contents: Read & write on
// Harfsleague/HARFS_Data. To dispatch and watch a workflow it must
// ALSO have Actions: Read & write (and Contents: Read) on
// Harfsleague/HARFS_League — the code repo the workflow file lives in.
// A fine-grained PAT can cover both repos at once; add HARFS_League to
// it (or make a new one) if the button reports a 403/404 below.
// ============================================================
const MAGAZINE_WORKFLOW_REPO = "Harfsleague/HARFS_League";
const MAGAZINE_WORKFLOW_FILE = "weekly-magazine.yml";
const MAGAZINE_WORKFLOW_BRANCH = "main";
const MAGAZINE_WORKFLOW_API = `https://api.github.com/repos/${MAGAZINE_WORKFLOW_REPO}/actions/workflows/${MAGAZINE_WORKFLOW_FILE}`;
const MAGAZINE_RUNS_API = `https://api.github.com/repos/${MAGAZINE_WORKFLOW_REPO}/actions/runs`;

let magazineGenPolling = false;
let magazineCoverEditIssueIdx = 0;

// Iran no longer observes DST (fixed UTC+3:30 year-round since 2022) — see
// the same note that used to live on the cron in weekly-magazine.yml.
// date.getTime() is already true UTC epoch ms regardless of the visitor's
// own timezone, so no local-offset correction is needed here.
function isFridayInTehran(date = new Date()) {
    const TEHRAN_OFFSET_MS = (3 * 60 + 30) * 60 * 1000;
    return new Date(date.getTime() + TEHRAN_OFFSET_MS).getUTCDay() === 5;
}

function ghHeaders(token) {
    return { Authorization: token, Accept: 'application/vnd.github+json' };
}

async function dispatchMagazineWorkflow(token) {
    const res = await fetch(ghProxyUrl(`${MAGAZINE_WORKFLOW_API}/dispatches`), {
        method: 'POST',
        headers: { ...ghHeaders(token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ ref: MAGAZINE_WORKFLOW_BRANCH }),
    });
    if (res.status === 204) return;
    let detail = '';
    try { const d = await res.json(); detail = d.message || ''; } catch(e){ if(typeof harfsLogErr==='function') harfsLogErr('magazine', e); }
    if (res.status === 404) throw new Error('404: workflow not found — the Worker GITHUB_PAT needs access to Harfsleague/HARFS_League');
    if (res.status === 403) throw new Error('403: the Worker GITHUB_PAT is missing Actions: Read & write on Harfsleague/HARFS_League');
    throw new Error(`${res.status}${detail ? ': ' + detail : ''}`);
}

// Finds the run our own dispatch just created (the dispatch call itself
// doesn't return a run id) by taking the newest workflow_dispatch run that
// showed up after we asked for one, with a little slack for clock skew.
async function findMagazineRun(token, sinceIso) {
    const res = await fetch(ghProxyUrl(`${MAGAZINE_WORKFLOW_API}/runs?event=workflow_dispatch&per_page=5`), { headers: ghHeaders(token) });
    if (!res.ok) return null;
    const d = await res.json();
    const cutoff = new Date(sinceIso).getTime() - 15000;
    const runs = (d.workflow_runs || []).filter(r => new Date(r.created_at).getTime() >= cutoff);
    return runs[0] || null;
}
async function fetchMagazineRun(token, runId) {
    const res = await fetch(ghProxyUrl(`${MAGAZINE_RUNS_API}/${runId}`), { headers: ghHeaders(token) });
    return res.ok ? res.json() : null;
}
async function fetchMagazineRunJobs(token, runId) {
    const res = await fetch(ghProxyUrl(`${MAGAZINE_RUNS_API}/${runId}/jobs`), { headers: ghHeaders(token) });
    if (!res.ok) return [];
    const d = await res.json();
    return d.jobs || [];
}

function renderMagazineGenProgress(run, jobs) {
    const box = document.getElementById('magazine-gen-status');
    if (!box) return;
    box.style.display = 'block';
    const statusLabel = { queued: 'در صف اجرا', in_progress: 'در حال اجرا', completed: 'تمام شد' }[run.status] || run.status;
    const steps = (jobs[0] && jobs[0].steps) || [];
    const stepsHtml = steps.map(step => {
        const icon = step.status === 'completed'
            ? (step.conclusion === 'success' ? '✅' : (step.conclusion === 'skipped' ? '⏭️' : '❌'))
            : (step.status === 'in_progress' ? '🔄' : '⏳');
        return `<div>${icon} ${escapeHtml(step.name)}</div>`;
    }).join('');
    box.innerHTML = `
        <div style="font-weight:800;margin-bottom:4px;">وضعیت: ${statusLabel}${run.status !== 'completed' ? ' <span class="spinner" style="width:11px;height:11px;display:inline-block;vertical-align:middle;"></span>' : ''}</div>
        ${stepsHtml || '<div style="font-size:0.66rem;color:#6b7280;">در انتظار شروع مراحل...</div>'}
        <a href="${run.html_url}" target="_blank" rel="noopener" style="font-size:0.62rem;color:#93c5fd;display:inline-block;margin-top:6px;">مشاهده لاگ کامل در GitHub ↗</a>
    `;
}

async function generateWeeklyMagazineNow() {
    if (magazineGenPolling) return;
    if (!isFridayInTehran()) { showToast('این گزینه فقط روزهای جمعه فعال است', 'error', 2600); return; }
    const token = ghAuthHeader();
    if (!token) { showToast('ابتدا وارد حساب خودت شو', 'error', 2800); return; }
    if (!confirm('ساخت شمارهٔ جدید مجله (با هوش‌مصنوعی) شروع شود؟ چند دقیقه طول می‌کشد.')) return;

    const btn = document.getElementById('magazine-generate-btn');
    const statusBox = document.getElementById('magazine-gen-status');
    if (btn) btn.disabled = true;
    if (statusBox) { statusBox.style.display = 'block'; statusBox.innerHTML = '<span class="spinner" style="width:11px;height:11px;display:inline-block;vertical-align:middle;"></span> در حال ارسال دستور به GitHub Actions...'; }

    const dispatchedAt = new Date().toISOString();
    try {
        await dispatchMagazineWorkflow(token);
    } catch (err) {
        if (statusBox) statusBox.innerHTML = `<span style="color:#f87171;">خطا در شروع: ${escapeHtml(err.message || 'نامشخص')}</span>`;
        if (btn) btn.disabled = !isFridayInTehran();
        return;
    }

    magazineGenPolling = true;
    let run = null;
    for (let i = 0; i < 12 && !run; i++) {
        await new Promise(r => setTimeout(r, 3000));
        run = await findMagazineRun(token, dispatchedAt);
    }
    if (!run) {
        if (statusBox) statusBox.innerHTML = `<span style="color:#fbbf24;">درخواست ارسال شد، اما پیدا کردن اجرای آن طول کشید. برای پیگیری به تب Actions مخزن HARFS_League سر بزن.</span>`;
        magazineGenPolling = false;
        if (btn) btn.disabled = !isFridayInTehran();
        return;
    }

    let finalRun = run;
    while (finalRun.status !== 'completed') {
        const jobs = await fetchMagazineRunJobs(token, run.id);
        renderMagazineGenProgress(finalRun, jobs);
        await new Promise(r => setTimeout(r, 4000));
        const updated = await fetchMagazineRun(token, run.id);
        if (updated) finalRun = updated;
    }
    renderMagazineGenProgress(finalRun, await fetchMagazineRunJobs(token, run.id));

    magazineGenPolling = false;
    if (btn) btn.disabled = !isFridayInTehran();

    if (finalRun.conclusion === 'success') {
        showToast('مجله جدید ساخته شد ✅', 'success', 2600);
        magazineLoaded = false; // force a fresh fetch next time the archive is read
        await loadMagazine();
        renderMagazineAdminSection();
        if (document.getElementById('magazine-screen')?.classList.contains('active')) renderCurrentIssue();
    } else {
        showToast('ساخت مجله با خطا مواجه شد — لاگ را ببین', 'error', 3200);
    }
}

// Populates the "Weekly Magazine" admin section: last-issue info, the
// Generate button's Friday-only enabled state, and the cover picker below.
function renderMagazineAdminSection() {
    const infoEl = document.getElementById('magazine-admin-info');
    const btn = document.getElementById('magazine-generate-btn');
    const hint = document.getElementById('magazine-generate-hint');
    const friday = isFridayInTehran();
    if (btn) btn.disabled = magazineGenPolling || !friday;
    if (hint) hint.style.display = friday ? 'none' : 'block';
    if (infoEl) {
        infoEl.textContent = magazineArchive.length
            ? `آخرین شماره: #${magazineArchive[0].issueNumber ?? '؟'} — ${jFormatDate(magazineArchive[0].issueDate)}`
            : 'هنوز شماره‌ای منتشر نشده.';
    }
    renderMagazineCoverPicker();
}

// ---- Cover image manager: pick any issue, preview its cover, upload a
// replacement (or a first cover for an issue that fell back to default). ----
function renderMagazineCoverPicker() {
    const sel = document.getElementById('magazine-cover-issue-select');
    if (!sel) return;
    if (!magazineArchive.length) {
        sel.innerHTML = '<option value="">— شماره‌ای وجود ندارد —</option>';
        const preview = document.getElementById('magazine-cover-preview');
        if (preview) preview.style.display = 'none';
        return;
    }
    if (magazineCoverEditIssueIdx >= magazineArchive.length) magazineCoverEditIssueIdx = 0;
    sel.innerHTML = magazineArchive.map((iss, idx) =>
        `<option value="${idx}">شمارهٔ ${iss.issueNumber ?? (magazineArchive.length - idx)} — ${jFormatDate(iss.issueDate)}</option>`
    ).join('');
    sel.value = String(magazineCoverEditIssueIdx);
    updateMagazineCoverPreview();
}
function onMagazineCoverIssueChange() {
    const sel = document.getElementById('magazine-cover-issue-select');
    magazineCoverEditIssueIdx = parseInt(sel && sel.value, 10) || 0;
    updateMagazineCoverPreview();
}
function updateMagazineCoverPreview() {
    const preview = document.getElementById('magazine-cover-preview');
    const issue = magazineArchive[magazineCoverEditIssueIdx];
    if (!preview || !issue) return;
    const coverFile = issue.coverImage || DEFAULT_MAGAZINE_COVER;
    preview.src = `${GITHUB_IMAGE_BASE_URL}${coverFile}?v=${Date.now()}`;
    preview.style.display = 'block';
}

// Commits a file's raw base64 content straight to HARFS_Data — same
// Contents API + PAT as saveFile() above, but for a real binary file
// (a magazine cover .png) instead of a JSON blob. Looks up the file's
// current sha first (in case it already exists, e.g. an AI-generated
// cover being replaced) so the PUT overwrites it instead of failing.
async function saveBinaryFile(path, base64Content, message) {
    const token = ghAuthHeader();
    if (!token) { lastSaveFileError = GH_LOGIN_MSG; return false; }
    let existingSha = null;
    try {
        const shaRes = await fetch(ghProxyUrl(`${BASE_API}${encodeURIComponent(path)}?ref=${GITHUB_LEAGUE_BRANCH}`), { headers: { Authorization: token } });
        if (shaRes.ok) { const d = await shaRes.json(); existingSha = d.sha; }
    } catch(e){ if(typeof harfsLogErr==='function') harfsLogErr('magazine', e); }
    try {
        const res = await fetch(ghProxyUrl(`${BASE_API}${encodeURIComponent(path)}`), {
            method: 'PUT',
            headers: { Authorization: token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
            body: JSON.stringify({ message, content: base64Content, branch: GITHUB_LEAGUE_BRANCH, ...(existingSha ? { sha: existingSha } : {}) }),
        });
        if (res.ok) return true;
        let msg = `GitHub error ${res.status}`;
        try { const d = await res.json(); if (d && d.message) msg = `${res.status}: ${d.message}`; } catch(e){ if(typeof harfsLogErr==='function') harfsLogErr('magazine', e); }
        lastSaveFileError = msg;
        return false;
    } catch (e) {
        lastSaveFileError = 'Network error — connection dropped mid-upload';
        return false;
    }
}

async function handleMagazineCoverSelect(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const issue = magazineArchive[magazineCoverEditIssueIdx];
    if (!issue) { showToast('ابتدا یک شماره انتخاب کن', 'error', 2200); return; }

    const statusEl = document.getElementById('magazine-cover-upload-status');
    if (statusEl) statusEl.textContent = 'در حال آپلود...';
    try {
        const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = ev => resolve(ev.target.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
        // Widescreen 16:9, the shape of the default cover.
        const compressed = await compressImage(dataUrl, 1280, 720, 0.85);
        const base64Only = compressed.split(',')[1];
        const coverFile = (issue.coverImage && issue.coverImage !== DEFAULT_MAGAZINE_COVER)
            ? issue.coverImage
            : `weekly_magazine_cover_${issue.issueNumber}.png`;

        const uploaded = await saveBinaryFile(coverFile, base64Only, `Admin cover update: issue #${issue.issueNumber}`);
        if (!uploaded) throw new Error(lastSaveFileError || 'خطای نامشخص');

        if (issue.coverImage !== coverFile) {
            issue.coverImage = coverFile;
            await ensureMagazineArchiveSha();
            const savedArchive = await saveFile(GITHUB_MAGAZINE_ARCHIVE_FILE, magazineArchive, `Set cover for issue #${issue.issueNumber}`, magazineArchiveSha);
            if (!savedArchive) throw new Error(lastSaveFileError || 'خطا در ذخیرهٔ آرشیو');
        }

        showToast('عکس مجله بروزرسانی شد ✅', 'success', 2200);
        updateMagazineCoverPreview();
        if (document.getElementById('magazine-screen')?.classList.contains('active')) renderCurrentIssue();
    } catch (err) {
        showToast('خطا در آپلود: ' + (err.message || 'نامشخص'), 'error', 3200);
    } finally {
        if (statusEl) statusEl.textContent = 'تغییر یا آپلود عکس جلد';
    }
}


// ---------------- Hall of Fame → Magazine shortcut: this week's poster + title ----------------
// Cheap peek at the newest issue (cached copy first, then the archive file once) — the full magazine still
// loads only when it is opened.
let magTileDone = false;
// The headline is typed out once the tile is really on screen (not behind the intro / login layers).
let magTypeTimer = 0;
function magTileType(el, text){
    if(el.dataset.typed === text) return;                      // cached copy and fresh copy are the same: type once
    el.dataset.typed = text; clearTimeout(magTypeTimer);
    if(document.body.classList.contains('perf-no-anim') || matchMedia('(prefers-reduced-motion: reduce)').matches){ el.textContent = text; return; }
    const chars = Array.from(text); let n = 0;
    el.textContent = ''; el.classList.remove('typing');
    const seen = ()=>{
        const r = el.parentElement.getBoundingClientRect(); if(!r.width) return false;
        const poster = el.closest('.ov-wide-mag'), top = document.elementFromPoint(r.left + r.width / 2, r.bottom - 8);
        return !!(poster && top && poster.contains(top));
    };
    const step = ()=>{
        el.textContent = chars.slice(0, ++n).join('');
        if(n < chars.length) magTypeTimer = setTimeout(step, 65);
        else magTypeTimer = setTimeout(()=>el.classList.remove('typing'), 900);
    };
    const wait = ()=>{
        if(!seen()){ magTypeTimer = setTimeout(wait, 300); return; }
        el.classList.add('typing'); magTypeTimer = setTimeout(step, 450);
    };
    wait();
}
function magTileShow(issue){
    const img = document.getElementById('ov-mag-img'), ttl = document.getElementById('ov-mag-title');
    if(!img || !ttl || !issue) return;
    const file = issue.coverImage || DEFAULT_MAGAZINE_COVER;
    const url = `${GITHUB_IMAGE_BASE_URL}${file}?v=${issue.issueDate}`;
    const fallback = `${GITHUB_IMAGE_BASE_URL}${DEFAULT_MAGAZINE_COVER}?v=${issue.issueDate}`;
    if(img.dataset.src !== url){
        img.dataset.src = url; img.classList.remove('loaded');
        img.onload = ()=>img.classList.add('loaded');
        img.onerror = ()=>{ if(img.src !== fallback){ img.src = fallback; } else { img.style.display = 'none'; } };
        img.src = url;
    }
    // No new issue for a whole week (newest one is more than 8 days old: weekly + a day of slack) → "FIFADay Break" instead of the intro line
    const lastT = Date.parse(issue.generatedAt || (issue.issueDate ? `${issue.issueDate}T23:59:59Z` : ''));
    const onBreak = !Number.isNaN(lastT) && (Date.now() - lastT) > 8 * 864e5;
    const issueName = issue.issueTitle || issue.coverSubtitle || '';
    ttl.dataset.break = onBreak ? '1' : '';   // appearance.js leaves the text alone while this is set
    ttl.dataset.issue = (!onBreak && issueName) ? '1' : '';   // …and while the magazine's own title is shown (it used to be overwritten by "This week's issue" on every language refresh)
    magTileType(ttl.querySelector('.ov-intro-txt') || ttl, onBreak ? 'FIFADay Break' : (issueName || 'This week’s issue'));
}
async function magTileInit(){
    if(magTileDone) return; magTileDone = true;
    try{
        const cached = await idbGet('magazineArchive','v');
        if(Array.isArray(cached) && cached.length) magTileShow([...cached].sort((a,b)=>(b.issueNumber||0)-(a.issueNumber||0))[0]);
    }catch(e){ if(typeof harfsLogErr==='function') harfsLogErr('magazine', e); }
    if(!navigator.onLine) return;
    try{
        const res = await fetch(`${GITHUB_IMAGE_BASE_URL}${GITHUB_MAGAZINE_FILE}?cachebust=${Date.now()}`);
        if(!res.ok) return;
        const data = await res.json();
        const arr = Array.isArray(data) ? data : (data ? [data] : []);
        if(!arr.length) return;
        arr.sort((a,b)=>(b.issueNumber||0)-(a.issueNumber||0));
        magTileShow(arr[0]);
    }catch(e){ if(typeof harfsLogErr==='function') harfsLogErr('magazine', e); }
}
setTimeout(magTileInit, 700);


// ---- Magazine scrolling: the text lives in .magazine-inner (it is the scroll container, not the screen).
//      • the top edge fades in gradually as you scroll (mask size grows with scrollTop — nothing is cut off at rest)
//      • an arrow-only "back to top" button appears after a little scrolling ----
(function magazineScrollFx(){
    const screen = document.getElementById('magazine-screen'); if(!screen) return;
    const inner = screen.querySelector('.magazine-inner'), fab = document.getElementById('mag-top-fab'), ifill = document.getElementById('isl-prog-fill');
    if(!inner) return;
    // Reading bar under the MAGAZINE bubble: 0 at the top of the issue, full once you reach the comments section (its heading is on screen).
    // Measured with bounding rects (same unit for scrolled distance and distance left) so it stays right when the Magazine font-size zoom is on.
    function readProgress(y){
        const cm = document.getElementById('mag-comments');
        const end = cm || inner.querySelector('.magazine-records-link-wrap');   // comments not mounted yet → the records card is the end
        if(!end || !inner.clientHeight) return 0;
        const ir = inner.getBoundingClientRect(), er = end.getBoundingClientRect();
        const k = ir.height / inner.clientHeight, sc = y * k;
        const remain = (cm ? er.top + 90 * k : er.bottom) - ir.bottom;   // px until the comments' heading (or the records card's bottom edge) reaches the bottom of the screen
        if(remain <= 0) return sc > 0 ? 1 : 0;
        return Math.min(1, Math.max(0, sc / (sc + remain)));
    }
    function update(){
        const y = inner.scrollTop;
        if(ifill) ifill.style.transform = 'scaleX(' + readProgress(y).toFixed(4) + ')';
        inner.style.setProperty('--magfade', Math.min(document.body.classList.contains('island') ? 64 : 46, y) + 'px');
        const isl=document.getElementById('mag-isl');
        if(isl) islFollow(isl, y);   // --p: 0 = bubbles in the row under HARFS, 1 = side bubbles beside HARFS (eased in time, see islFollow)
        if(fab) fab.classList.toggle('show', y > 220 && screen.classList.contains('active'));
    }
    inner.addEventListener('scroll', update, { passive:true });
    window.addEventListener('resize', update);
    new MutationObserver(()=>{ update(); magazineIslandSync(); }).observe(screen, { attributes:true, attributeFilter:['class'] });
    update();
})();
function magazineScrollTop(){
    haptic([6]);
    const inner = document.querySelector('#magazine-screen .magazine-inner');
    if(inner) inner.scrollTo({ top:0, behavior:'smooth' });
}


// ---- HARFS Island (BETA) in the Magazine ----
// On: the old header is hidden, "WEEKLY MAGAZINE", Back and the issue number become separate glass bubbles that pop out of the HARFS capsule.
// At the top they sit in a row under HARFS; while you scroll, Back and the number rise to either side of HARFS and the title docks right under it.
function magazineIslandSync(){
    const on = document.body.classList.contains('island');
    const layer = document.getElementById('mag-isl'), nav = document.getElementById('magazine-issue-nav'),
          slot = document.getElementById('isl-right'), bottom = document.querySelector('.mph-bottom'),
          screen = document.getElementById('magazine-screen');
    if(nav && slot && bottom){ const dest = on ? slot : bottom; if(nav.parentNode !== dest) dest.appendChild(nav); }   // the issue picker lives in the number bubble
    if(typeof closeMagazineIssuePicker==='function') closeMagazineIssuePicker();
    if(!layer) return;
    const show = on && !!screen && screen.classList.contains('active');
    if(show || !on) clearTimeout(layer._t);   // a repeat call during the return animation must not cancel its clean-up
    if(show){
        // how far the side bubbles have to travel to hide behind the middle of the HARFS capsule
        layer.style.setProperty('--isl-dx', Math.max(60, layer.clientWidth/2 - 34) + 'px');
        layer.classList.remove('leaving');
        layer.classList.add('show');
    } else if(on && layer.classList.contains('show') && !layer.classList.contains('leaving')){
        // Back was pressed: the bubbles slide back in under HARFS, then the layer goes away
        layer.classList.add('leaving');
        layer._t = setTimeout(()=>{ layer.classList.remove('show','leaving'); islSnap(layer); }, 950);
    } else if(!on){
        layer.classList.remove('show','leaving'); islSnap(layer);
    }
}
magazineIslandSync();

// ---- Island bubbles while scrolling: leaving the top of the page glides the three bubbles to their docked spots (and back when you return to the top)
//      with ONE soft, timed ease instead of following the scroll distance 1:1, so a flick or a stuttering scroll can't make them jitter. ----
function islSetP(layer, v){ layer._pv = v; layer.style.setProperty('--p', v.toFixed(4)); if(typeof miniMusicPlace === 'function' && document.body.classList.contains('hmini-on') && document.body.classList.contains('hmini-top')) miniMusicPlace(); }   // the open mini player stays under the bubble
function islSnap(layer){ if(layer._raf){ cancelAnimationFrame(layer._raf); layer._raf = 0; } layer._pt = 0; islSetP(layer, 0); }
function islFollow(layer, y){
    if(layer.classList.contains('leaving')) return;
    let tgt = layer._pt || 0;
    if(y > 28) tgt = 1; else if(y < 6) tgt = 0;   // scrollTop (px) that docks / undocks them; in between they keep their state
    // (no top-level const here: the scroll IIFE above runs update() before this part of the file is evaluated)
    const cur = layer._pv || 0;
    const still = document.body.classList.contains('perf-no-anim') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if(!layer.classList.contains('show') || still){   // opening the Magazine, or motion switched off: just set it
        if(layer._raf){ cancelAnimationFrame(layer._raf); layer._raf = 0; }
        layer._pt = tgt; islSetP(layer, tgt); return;
    }
    if(tgt === layer._pt && (layer._raf || cur === tgt)) return;   // already there, or already on its way
    layer._pt = tgt;
    if(layer._raf) cancelAnimationFrame(layer._raf);
    const from = cur, dur = Math.max(280, 760 * Math.abs(tgt - from)), t0 = performance.now();
    const ease = t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2;   // ease-in-out cubic: soft start, soft landing
    const step = now => {
        const t = Math.min(1, (now - t0) / dur);
        islSetP(layer, from + (tgt - from) * ease(t));
        layer._raf = t < 1 ? requestAnimationFrame(step) : 0;
    };
    layer._raf = requestAnimationFrame(step);
}


// ---- Reading progress: a blue bar in the header fills from the right as you scroll down the issue (no text, no number) ----
(function magazineReadingProgress(){
    const screen = document.getElementById('magazine-screen'), fill = document.getElementById('mag-progress-fill');
    if(!screen || !fill) return;
    function update(){
        const max = screen.scrollHeight - screen.clientHeight;
        const p = max > 8 ? Math.min(1, Math.max(0, screen.scrollTop / max)) : 0;
        fill.style.transform = `scaleX(${p})`;
        fill.parentNode.classList.toggle('on', p > 0.002);
    }
    screen.addEventListener('scroll', update, { passive:true });
    window.addEventListener('resize', update);
    const inner = screen.querySelector('.magazine-inner');
    if(window.ResizeObserver && inner) new ResizeObserver(update).observe(inner);   // issue loaded / switched → height changes
    new MutationObserver(update).observe(screen, { attributes:true, attributeFilter:['class'] });   // screen opened again
    update();
})();

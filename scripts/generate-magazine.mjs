// ============================================================
// generate-magazine.mjs
// Builds the "HARFS Weekly Magazine": reads the live league data,
// asks Gemini 3.5 Flash to write it up (Persian, light comedic tone) — league, CUP AND Super Cup,
// and it understands the season TIMETABLE (season_flow.json: League first half -> CUP semis -> League second half
// -> CUP final/3rd -> Super Cup) so it never mistakes a planned league break for a slump,
// and commits the issue to the HARFS_Data repo so the app can display it.
// There is NO AI image generation: every issue ships with the default cover
// (mag1.png) and an admin can swap it per issue from Settings > Admin.
//
// Runs from GitHub Actions (see .github/workflows/weekly-magazine.yml).
// Requires two repo secrets:
//   GEMINI_API_KEY     - an API key from https://aistudio.google.com
//   HARFS_DATA_TOKEN   - a GitHub PAT with "Contents: Read & write"
//                         permission on the Harfsleague/HARFS_Data repo
// Plus one optional secret:
//   OPENROUTER_API_KEY - an API key from https://openrouter.ai. Only used as
//                         a fallback for the magazine TEXT if Gemini itself
//                         fails (e.g. its free daily quota runs out), via
//                         OpenRouter's free google/gemma-4-31b-it:free model.
//                         Gemini is always tried first. If this secret is
//                         missing and Gemini fails, the run just fails like
//                         before.
// ============================================================

const DATA_REPO = "Harfsleague/HARFS_Data";
const DATA_BRANCH = "main";
const RAW_BASE = `https://raw.githubusercontent.com/${DATA_REPO}/${DATA_BRANCH}/`;
const API_BASE = `https://api.github.com/repos/${DATA_REPO}/contents/`;

const TEAM_NAMES = ["HOSI", "Sezar", "Bayern", "Yellow"];
// Fixed head coaches of the post-match interview (internal team key -> name). Fictional characters of this league whose names and
// manners are inspired by the real coaches; the same person is interviewed every time, never a made-up name.
const COACHES = {
  HOSI: { name: "خوزه مورینیو", team: "Mess" },
  Bayern: { name: "ونسان کمپانی", team: "Azar" },
  Sezar: { name: "پپ گواردیولا", team: "FC Gilas" },
  Yellow: { name: "نیفانی تیتاریتو", team: "NMIYA" },
};
const REPORTER_NAME = "پیتر پرکار";

// The cover every issue gets (and what the client shows for any issue without
// one). It already sits in the HARFS_Data repo alongside the team logos, so it
// is referenced by name only and never uploaded by this script. An admin can
// replace a single issue's cover from the app (see js/magazine.js).
const DEFAULT_COVER_FILE = "mag1.png";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const HARFS_DATA_TOKEN = process.env.HARFS_DATA_TOKEN;
// Optional: only needed for the OpenRouter fallback below. If it's missing,
// the script still runs fine as long as Gemini itself doesn't fail — it
// just won't have anywhere to fall back to.
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || null;
const OPENROUTER_TEXT_MODEL = "google/gemma-4-31b-it:free";

if (!GEMINI_API_KEY) throw new Error("Missing GEMINI_API_KEY secret");
if (!HARFS_DATA_TOKEN) throw new Error("Missing HARFS_DATA_TOKEN secret");

// ------------------------------------------------------------
// small helpers
// ------------------------------------------------------------
async function fetchJson(url, fallback = null) {
  try {
    const res = await fetch(`${url}?cachebust=${Date.now()}`);
    if (!res.ok) return fallback;
    return await res.json();
  } catch {
    return fallback;
  }
}

async function githubGetFile(path) {
  const res = await fetch(`${API_BASE}${encodeURIComponent(path)}?ref=${DATA_BRANCH}`, {
    headers: {
      Authorization: `Bearer ${HARFS_DATA_TOKEN}`,
      Accept: "application/vnd.github+json",
    },
  });
  if (res.status === 404) return { sha: null };
  if (!res.ok) throw new Error(`GET ${path} failed: ${res.status} ${await res.text()}`);
  const json = await res.json();
  return { sha: json.sha };
}

async function githubPutFile(path, base64Content, message) {
  const { sha } = await githubGetFile(path);
  const body = {
    message,
    content: base64Content,
    branch: DATA_BRANCH,
    ...(sha ? { sha } : {}),
  };
  const res = await fetch(`${API_BASE}${encodeURIComponent(path)}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${HARFS_DATA_TOKEN}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`PUT ${path} failed: ${res.status} ${await res.text()}`);
  console.log(`Committed ${path}`);
}

// ------------------------------------------------------------
// 1) gather this week's data (all of it is small — no need to chunk it)
// ------------------------------------------------------------

// match_history.json is stored newest-first (confirmed from the live data:
// timestamps descend down the array), which every helper below relies on.
function resultForTeam(team, m) {
  const parts = String(m.score || "").split("-").map(Number);
  if (parts.length !== 2 || parts.some(Number.isNaN)) return null;
  const [h, a] = parts;
  if (m.home === team) return h > a ? "W" : h < a ? "L" : "D";
  if (m.away === team) return a > h ? "W" : a < h ? "L" : "D";
  return null;
}

// Last-5 form + current streak per team, computed from real results only —
// no AI involved, so it can never be wrong or made up.
function computeFormGuide(matchHistory) {
  return TEAM_NAMES.map((team) => {
    const teamMatches = (matchHistory || []).filter((m) => m.home === team || m.away === team);
    const last5 = teamMatches.slice(0, 5).map((m) => resultForTeam(team, m)).filter(Boolean);
    const streakType = last5[0] || null;
    let streakCount = 0;
    for (const r of last5) {
      if (r === streakType) streakCount++;
      else break;
    }
    return { team, form: last5, streakType, streakCount };
  });
}

// Objective "records of the week" (highest-scoring game, biggest margin of
// victory) pulled straight from this week's results — again, no AI guessing.
function computeWeeklyRecords(recentMatches) {
  if (!recentMatches.length) return null;
  let highestScoring = null;
  let biggestMargin = null;
  for (const m of recentMatches) {
    const parts = String(m.score || "").split("-").map(Number);
    if (parts.length !== 2 || parts.some(Number.isNaN)) continue;
    const [h, a] = parts;
    const total = h + a;
    const margin = Math.abs(h - a);
    if (!highestScoring || total > highestScoring.total) highestScoring = { ...m, total };
    if (!biggestMargin || margin > biggestMargin.margin) biggestMargin = { ...m, margin };
  }
  return { highestScoring, biggestMargin };
}

// Title-race snapshot: leader, runner-up, and the point gap between every
// team and the leader — real arithmetic on the live table, not a guess.
function computeTitleRace(currentSeasonTable) {
  const sorted = [...currentSeasonTable].sort((a, b) => (b.Pts || 0) - (a.Pts || 0));
  const leader = sorted[0] || null;
  return {
    leader: leader?.name || null,
    leaderPts: leader?.Pts ?? null,
    gaps: sorted.map((t) => ({ team: t.name, pts: t.Pts ?? 0, gapToLeader: (leader?.Pts ?? 0) - (t.Pts ?? 0) })),
  };
}

// All-time cross-season summary: every completed season's final table plus
// the in-progress current one, added up per team, plus CUP cup medals.
function computeAllTimeStats(seasonsArchive, currentSeasonTable, mainLeagueData) {
  const base = Object.fromEntries(
    TEAM_NAMES.map((t) => [
      t,
      {
        team: t,
        seasonsPlayed: 0,
        leagueTitles: 0,
        mbaMedals: (mainLeagueData[t]?.mbaChampionLog || []).length,
        P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0,
      },
    ])
  );

  for (const season of seasonsArchive || []) {
    const table = season.table || [];
    if (!table.length) continue;
    const champion = [...table].sort((a, b) => (b.Pts || 0) - (a.Pts || 0))[0]?.name;
    if (champion && base[champion]) base[champion].leagueTitles++;
  }

  // A freshly reset season (every team on 0 games) is not a "season played" yet —
  // counting it would inflate seasonsPlayed right after End Season.
  const liveHasGames = (currentSeasonTable || []).some((r) => (r.P || 0) > 0);
  for (const table of [...(seasonsArchive || []).map((s) => s.table || []), ...(liveHasGames ? [currentSeasonTable] : [])]) {
    for (const row of table || []) {
      const s = base[row.name];
      if (!s) continue;
      s.seasonsPlayed++;
      s.P += row.P || 0; s.W += row.W || 0; s.D += row.D || 0; s.L += row.L || 0;
      s.GF += row.GF || 0; s.GA += row.GA || 0;
    }
  }

  return TEAM_NAMES.map((t) => {
    const s = base[t];
    return { ...s, GD: s.GF - s.GA, winRate: s.P ? Math.round((s.W / s.P) * 1000) / 10 : 0 };
  });
}

// ------------------------------------------------------------
// SEASON CONTEXT
// "End Season" (js/league-ops.js finishSeason) archives the finished season into
// seasons_archive.json and, in the same click, RESETS league_data.json and
// match_history.json to zero. The generator used to read only those two live
// files, so an issue built right after End Season saw an empty brand-new season
// and never mentioned the one that had just finished.
//
// The fix keys off DATES instead of guessing: if the newest archived season ended
// AFTER the previous issue was generated, that finale has not been covered yet,
// so this issue must cover it — whether or not new-season matches exist already.
// ------------------------------------------------------------
const FIRST_ISSUE_FINALE_WINDOW_DAYS = 30; // no previous issue to compare against

function lastIssueTimeMs(lastIssue) {
  if (!lastIssue) return null;
  const t = Date.parse(lastIssue.generatedAt || (lastIssue.issueDate ? `${lastIssue.issueDate}T23:59:59Z` : ""));
  return Number.isNaN(t) ? null : t;
}

// Newest archived season by END DATE (never trust array order or seasonId alone).
function latestArchivedSeason(seasonsArchive) {
  const dated = (seasonsArchive || [])
    .map((s) => ({ s, t: Date.parse(s?.date) }))
    .filter((x) => !Number.isNaN(x.t) && (x.s.table || []).length);
  if (!dated.length) return null;
  dated.sort((a, b) => b.t - a.t || (b.s.seasonId || 0) - (a.s.seasonId || 0));
  return { season: dated[0].s, endedAtMs: dated[0].t };
}

function normalizeTable(table) {
  return [...(table || [])]
    .filter((r) => TEAM_NAMES.includes(r.name))
    .sort((a, b) => (b.Pts || 0) - (a.Pts || 0) || ((b.GF || 0) - (b.GA || 0)) - ((a.GF || 0) - (a.GA || 0)));
}

function buildSeasonContext({ leagueData, matchHistory, seasonsArchive, lastIssue }) {
  const liveTable = TEAM_NAMES.map((t) => ({ name: t, ...(leagueData[t] || {}) }));
  const liveMatches = (matchHistory || []).length;
  const liveHasGames = liveMatches > 0 || liveTable.some((r) => (r.P || 0) > 0);

  const latest = latestArchivedSeason(seasonsArchive);
  const lastIssueMs = lastIssueTimeMs(lastIssue);
  const finaleUncovered =
    !!latest &&
    (lastIssueMs !== null
      ? latest.endedAtMs > lastIssueMs
      : Date.now() - latest.endedAtMs <= FIRST_ISSUE_FINALE_WINDOW_DAYS * 864e5);

  let justEndedSeason = null;
  if (finaleUncovered) {
    const s = latest.season;
    const finalTable = normalizeTable(s.table);
    const history = Array.isArray(s.history) ? s.history : []; // newest-first, same as match_history.json
    justEndedSeason = {
      seasonId: s.seasonId,
      endedAt: new Date(latest.endedAtMs).toISOString(),
      champion: finalTable[0]?.name || null,
      podium: finalTable.slice(0, 3).map((r) => r.name),
      finalTable,
      matchesPlayed: history.length || Math.round(finalTable.reduce((n, r) => n + (r.P || 0), 0) / 2),
      // Whole-season records and the closing run of form, from the archived match list.
      superCup: s.superCup && s.superCup.winner ? { winner: s.superCup.winner, teams: s.superCup.teams, score: s.superCup.scores ? `${s.superCup.scores[s.superCup.teams[0]]}-${s.superCup.scores[s.superCup.teams[1]]}` : null } : null,
      seasonRecords: computeWeeklyRecords(history),
      finalForm: computeFormGuide(history),
      closingMatches: history.slice(0, 8).map(({ home, away, score, timestamp }) => ({ home, away, score, timestamp })),
      hasMatchHistory: history.length > 0,
    };
  }

  // What the weekly sections (table / recent results / form / title race) describe:
  // the live season if it has games, otherwise the season that just ended.
  const focusIsEnded = !!justEndedSeason && !liveHasGames;
  let status;
  if (justEndedSeason) status = liveHasGames ? "season_ended_new_season_underway" : "season_ended_new_season_not_started";
  else status = liveHasGames ? "season_in_progress" : "new_season_not_started";

  return {
    liveTable,
    liveHasGames,
    justEndedSeason,
    focusIsEnded,
    seasonContext: {
      status,
      tableRepresents: focusIsEnded ? "ended_season_final" : "live_season",
      endedSeasonId: justEndedSeason?.seasonId ?? null,
      newSeasonMatchesPlayed: liveMatches,
    },
  };
}


// ------------------------------------------------------------
// CUP CONTEXT
// The CUP (js/mba.js) lives in its own file, mba_history.json, and never
// touches league_data.json / match_history.json — so CUP games can never
// leak into league P/W/D/L/GF/GA/Pts. This section reads that file and
// describes, for the issue's time window (last issue -> now), what happened
// in the CUP: games played, bracket state, medals, records. It is kept as a
// completely separate object (`cup`) so neither the code nor the AI ever
// blends the two competitions.
// ------------------------------------------------------------
const CUP_SEMI_WINS_NEEDED = 3; // mirrors MBA_SEMI_WINS_NEEDED in js/mba.js
const WEEK_FALLBACK_DAYS = 7;    // window length when there is no previous issue

function issueWindowStartMs(lastIssue) {
  const t = lastIssueTimeMs(lastIssue);
  return t !== null ? t : Date.now() - WEEK_FALLBACK_DAYS * 864e5;
}

// Older saves stored legs as plain team-name strings with no score/ts.
function normalizeCupGame(g) {
  if (typeof g === "string") return { winner: g, scores: null, ts: null };
  return { winner: g?.winner || null, scores: g?.scores || null, ts: g?.ts ?? null };
}

function cupGameScoreText(teams, g) {
  if (!g.scores) return null;
  const [a, b] = teams;
  return `${g.scores[a] ?? "?"}-${g.scores[b] ?? "?"}`;
}

function cupMedalsOf(t) {
  const semiWinners = (t.semis || []).map((s) => s.winner || null);
  const finalists = semiWinners;
  const thirdTeams = (t.semis || []).map((s) => (s.winner ? (s.teams || []).find((x) => x !== s.winner) || null : null));
  const finalValid = !!t.final?.winner && finalists.every(Boolean) && finalists.includes(t.final.winner);
  const thirdValid = !!t.thirdPlace?.winner && thirdTeams.every(Boolean) && thirdTeams.includes(t.thirdPlace.winner);
  const gold = finalValid ? t.final.winner : null;
  const silver = finalValid ? finalists.find((x) => x !== gold) || null : null;
  const bronze = thirdValid ? t.thirdPlace.winner : null;
  const fourth = thirdValid ? thirdTeams.find((x) => x !== bronze) || null : null;
  return { finalists, thirdTeams, finalValid, thirdValid, gold, silver, bronze, fourth };
}

// Flat, chronological list of every game in one edition, with stage labels.
function cupEditionGames(ed) {
  const out = [];
  (ed.semis || []).forEach((semi, i) => {
    (semi.legs || []).forEach((leg, j) => {
      const g = normalizeCupGame(leg);
      out.push({ stage: `semi${i + 1}`, stageLabel: `نیمه‌نهایی ${i + 1}`, game: j + 1, teams: semi.teams, ...g, score: cupGameScoreText(semi.teams, g) });
    });
  });
  const med = cupMedalsOf(ed);
  if (ed.final?.winner) {
    const g = normalizeCupGame(ed.final);
    const teams = ed.final.teams || med.finalists;
    out.push({ stage: "final", stageLabel: "فینال", game: 1, teams, ...g, score: cupGameScoreText(teams, g) });
  }
  if (ed.thirdPlace?.winner) {
    const g = normalizeCupGame(ed.thirdPlace);
    const teams = ed.thirdPlace.teams || med.thirdTeams;
    out.push({ stage: "third", stageLabel: "رده‌بندی (مقام سوم)", game: 1, teams, ...g, score: cupGameScoreText(teams, g) });
  }
  return out.sort((a, b) => (a.ts ?? Infinity) - (b.ts ?? Infinity));
}

function cupGameInWindow(g, ed, startMs) {
  if (g.ts) return g.ts >= startMs;
  // legacy game with no timestamp: fall back to when the edition was made/finished
  return (ed.finishedAt || ed.createdAt || 0) >= startMs;
}

function computeCupRecords(games) {
  const scored = games.filter((g) => g.scores && g.teams?.length === 2);
  if (!scored.length) return null;
  let highestScoring = null, biggestMargin = null;
  for (const g of scored) {
    const [a, b] = g.teams;
    const x = Number(g.scores[a]), y = Number(g.scores[b]);
    if (Number.isNaN(x) || Number.isNaN(y)) continue;
    const rec = { stage: g.stageLabel, teams: g.teams, score: g.score };
    if (!highestScoring || x + y > highestScoring.total) highestScoring = { ...rec, total: x + y };
    if (!biggestMargin || Math.abs(x - y) > biggestMargin.margin) biggestMargin = { ...rec, margin: Math.abs(x - y) };
  }
  return { highestScoring, biggestMargin };
}

// CUP-only team stats for one edition (never added to league numbers).
function computeCupTeamStats(games) {
  const base = Object.fromEntries(TEAM_NAMES.map((t) => [t, { team: t, played: 0, W: 0, L: 0, GF: 0, GA: 0 }]));
  for (const g of games) {
    if (!g.scores || g.teams?.length !== 2) continue;
    const [a, b] = g.teams;
    const x = Number(g.scores[a]), y = Number(g.scores[b]);
    if (Number.isNaN(x) || Number.isNaN(y) || !base[a] || !base[b]) continue;
    base[a].played++; base[b].played++;
    base[a].GF += x; base[a].GA += y; base[b].GF += y; base[b].GA += x;
    if (x > y) { base[a].W++; base[b].L++; } else if (y > x) { base[b].W++; base[a].L++; }
  }
  return Object.values(base).filter((r) => r.played > 0).map((r) => ({ ...r, GD: r.GF - r.GA }));
}

function buildCupContext(mbaData, startMs) {
  const completed = (mbaData?.completed || []).map((e) => ({ ...e, _completed: true }));
  const current = mbaData?.current ? { ...mbaData.current, _completed: false } : null;
  const editions = [...completed, ...(current ? [current] : [])];

  const pastEditions = completed.map((e) => ({
    edition: e.edition, gold: e.gold || null, silver: e.silver || null, bronze: e.bronze || null, fourth: e.fourth || null,
  }));

  // An edition is "in this week's story" if any of its games, its start, or
  // its official completion fall inside the window.
  const touched = editions
    .map((ed) => {
      const games = cupEditionGames(ed);
      const weekGames = games.filter((g) => cupGameInWindow(g, ed, startMs));
      const startedThisWeek = (ed.createdAt || 0) >= startMs;
      const finishedThisWeek = !!ed.finishedAt && ed.finishedAt >= startMs;
      return { ed, games, weekGames, startedThisWeek, finishedThisWeek };
    })
    .filter((x) => x.weekGames.length || x.startedThisWeek || x.finishedThisWeek);

  if (!touched.length) {
    const open = current
      ? { edition: current.edition, note: "یک دورهٔ CUP باز است ولی این هفته بازی تازه‌ای در آن ثبت نشده" }
      : null;
    return { hasActivity: false, openEdition: open, pastEditions };
  }

  // normally exactly one; if several, report the newest
  const { ed, games, weekGames, startedThisWeek, finishedThisWeek } = touched[touched.length - 1];
  const med = cupMedalsOf(ed);
  const bracketSemis = (ed.semis || []).map((semi, i) => {
    const legs = (semi.legs || []).map((leg, j) => {
      const g = normalizeCupGame(leg);
      return { game: j + 1, winner: g.winner, score: cupGameScoreText(semi.teams, g), playedThisWeek: cupGameInWindow(g, ed, startMs) };
    });
    const wins = Object.fromEntries((semi.teams || []).map((t) => [t, legs.filter((l) => l.winner === t).length]));
    return { semi: i + 1, teams: semi.teams, winsNeeded: CUP_SEMI_WINS_NEEDED, wins, winner: semi.winner || null, legs };
  });

  const stageEntry = (res, teams) => {
    if (!res?.winner) return { played: false, teams: teams.filter(Boolean) };
    const g = normalizeCupGame(res);
    const tt = res.teams || teams;
    return { played: true, teams: tt, winner: g.winner, score: cupGameScoreText(tt, g), playedThisWeek: cupGameInWindow(g, ed, startMs) };
  };

  const pending = [];
  bracketSemis.forEach((s) => { if (!s.winner) pending.push(`نیمه‌نهایی ${s.semi} هنوز تمام نشده`); });
  if (bracketSemis.every((s) => s.winner)) {
    if (!med.finalValid) pending.push("فینال هنوز برگزار نشده");
    if (!med.thirdValid) pending.push("بازی رده‌بندی (مقام سوم) هنوز برگزار نشده");
  }
  const officiallyCompleted = !!ed._completed;
  const status = officiallyCompleted ? "finished" : pending.length ? "in_progress" : "all_games_played_awaiting_admin_finish";

  return {
    hasActivity: true,
    edition: ed.edition,
    status, // finished | in_progress | all_games_played_awaiting_admin_finish
    startedThisWeek,
    finishedThisWeek,
    championCrowned: !!med.gold, // true as soon as the Final is decided, even if 3rd place is pending
    medals: { gold: med.gold, silver: med.silver, bronze: med.bronze, fourth: med.fourth },
    bracket: {
      semis: bracketSemis,
      final: stageEntry(ed.final, med.finalists),
      thirdPlace: stageEntry(ed.thirdPlace, med.thirdTeams),
    },
    pending,
    gamesThisWeek: weekGames.map(({ stageLabel, game, teams, score, winner }) => ({ stage: stageLabel, game, teams, score, winner })),
    recordsThisWeek: computeCupRecords(weekGames),
    recordsWholeEdition: computeCupRecords(games),
    teamCupStats: computeCupTeamStats(games), // CUP-only numbers, NOT league numbers
    pastEditions,
  };
}

// ------------------------------------------------------------
// SEASON SCHEDULE CONTEXT
// The season is a fixed timetable (js/flow.js, stored in season_flow.json):
//   League first half -> CUP semifinals -> League second half -> CUP final & 3rd place -> Super Cup.
// New seasons have 8 matchweeks x 3 games (Yellow plays every other week); old ones have 12 x 2 —
// the number of matchweeks is read from the stored fixtures, never hard-coded.
// The phase below is derived exactly like flowPhase() in js/flow.js — from the real
// match history / CUP edition / Super Cup result — never from a stored flag and never
// by the AI. It tells the writer WHY the league is (not) playing: during the CUP
// stages and the Super Cup the league is idle BY DESIGN, not because of a "rest" or a slump.
// ------------------------------------------------------------
const FA_DIGITS = (n) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
const flowStageDefs = (half, rounds) => [
  { id: "league_a", label: `لیگ — هفته‌های ۱ تا ${FA_DIGITS(half)}` },
  { id: "cup_semis", label: "نیمه‌نهایی CUP" },
  { id: "league_b", label: `لیگ — هفته‌های ${FA_DIGITS(half + 1)} تا ${FA_DIGITS(rounds)}` },
  { id: "cup_finals", label: "فینال و رده‌بندی CUP" },
  { id: "supercup", label: "سوپرکاپ" },
];
const FLOW_PHASE_STAGE = { idle: -1, league_a: 0, cup_draw: 1, cup_semis: 1, league_b: 2, cup_finals: 3, supercup: 4, complete: 5 };
const FLOW_PHASE_FA = {
  idle: "فصل جدید هنوز شروع نشده",
  league_a: "نیم‌فصل اول لیگ",
  cup_draw: "قرعه‌کشی نیمه‌نهایی CUP",
  cup_semis: "مرحلهٔ نیمه‌نهایی CUP (لیگ به‌طور برنامه‌ریزی‌شده متوقف است)",
  league_b: "نیم‌فصل دوم لیگ",
  cup_finals: "فینال و رده‌بندی CUP (لیگ تمام شده)",
  supercup: "سوپرکاپ (لیگ و CUP تمام شده‌اند)",
  complete: "همهٔ بازی‌های فصل برگزار شده؛ منتظر پایان رسمی فصل توسط ادمین",
};

function sortedLeagueTable(leagueData) {
  return TEAM_NAMES.map((t) => ({ name: t, ...(leagueData[t] || {}) })).sort(
    (a, b) => (b.Pts || 0) - (a.Pts || 0) || ((b.GF || 0) - (b.GA || 0)) - ((a.GF || 0) - (a.GA || 0))
  );
}

function buildScheduleContext({ flowFile, leagueData, matchHistory, mbaData, seasonsArchive, startMs }) {
  const past = (seasonsArchive || [])
    .filter((s) => s.superCup && s.superCup.winner)
    .map((s) => ({ seasonId: s.seasonId, winner: s.superCup.winner, teams: s.superCup.teams, score: s.superCup.scores ? `${s.superCup.scores[s.superCup.teams[0]]}-${s.superCup.scores[s.superCup.teams[1]]}` : null }));
  const f = flowFile?.current;
  if (!f || !Array.isArray(f.fixtures)) {
    return {
      schedule: { status: "no_schedule", phase: "idle", phaseLabelFa: FLOW_PHASE_FA.idle, note: "برنامهٔ زمان‌بندی‌شده‌ای فعال نیست؛ چیزی دربارهٔ هفته‌ها یا مرحله‌های آینده نساز." },
      superCup: { hasActivity: false, status: "no_schedule", past },
    };
  }

  const byFx = new Map((matchHistory || []).filter((m) => m.fx).map((m) => [m.fx, m]));
  const matchOf = (x) => byFx.get(x.id) || null;
  const roundFx = (r) => f.fixtures.filter((x) => x.round === r);
  const roundDone = (r) => roundFx(r).length > 0 && roundFx(r).every((x) => matchOf(x));
  const FLOW_LEAGUE_ROUNDS = Math.max(0, ...f.fixtures.map((x) => x.round)) || 8; // matchweeks of THIS season
  const FLOW_FIRST_HALF = Math.floor(FLOW_LEAGUE_ROUNDS / 2);
  const rangeDone = (a, b) => { for (let r = a; r <= b; r++) if (!roundDone(r)) return false; return true; };
  let currentRound = null;
  for (let r = 1; r <= FLOW_LEAGUE_ROUNDS; r++) if (!roundDone(r)) { currentRound = r; break; }

  const completed = mbaData?.completed || [];
  const cupCur = f.cupEdition != null && mbaData?.current?.edition === f.cupEdition ? mbaData.current : null;
  const cupDone = f.cupEdition != null ? completed.find((e) => e.edition === f.cupEdition) || null : null;
  const cup = cupCur || cupDone;
  const semisDone = !!cup && (cup.semis || []).length === 2 && cup.semis.every((s) => s.winner);

  const table = sortedLeagueTable(leagueData);
  let scTeams = null;
  if (rangeDone(1, FLOW_LEAGUE_ROUNDS) && cupDone?.gold && table[0]) {
    const leagueChamp = table[0].name, cupChamp = cupDone.gold;
    const opp = leagueChamp === cupChamp ? table[1]?.name : cupChamp;
    if (opp) scTeams = { teams: [leagueChamp, opp], leagueChamp, cupChamp, double: leagueChamp === cupChamp };
  }
  const sc = f.superCup;
  const scValid = !!(sc?.winner && scTeams && Array.isArray(sc.teams) && scTeams.teams.every((t) => sc.teams.includes(t)) && sc.teams.includes(sc.winner));

  let phase;
  if (!rangeDone(1, FLOW_FIRST_HALF)) phase = "league_a";
  else if (!cup) phase = "cup_draw";
  else if (!semisDone) phase = "cup_semis";
  else if (!rangeDone(FLOW_FIRST_HALF + 1, FLOW_LEAGUE_ROUNDS)) phase = "league_b";
  else if (!cupDone) phase = "cup_finals";
  else if (!scValid) phase = "supercup";
  else phase = "complete";

  const idx = FLOW_PHASE_STAGE[phase];
  const stages = flowStageDefs(FLOW_FIRST_HALF, FLOW_LEAGUE_ROUNDS).map((s, i) => ({ id: s.id, label: s.label, status: idx > i ? "done" : idx === i ? "active" : "upcoming" }));
  const slimFx = (x) => { const m = matchOf(x); return { round: x.round, home: x.home, away: x.away, score: m ? m.score : null }; };
  const inWindow = (m) => Date.parse(m.timestamp) >= startMs;
  const playedThisWeek = f.fixtures.filter((x) => { const m = matchOf(x); return m && inWindow(m); }).map(slimFx);
  const nextFixtures = currentRound && (phase === "league_a" || phase === "league_b") ? roundFx(currentRound).filter((x) => !matchOf(x)).map(slimFx) : [];
  const afterThat = currentRound && currentRound < FLOW_LEAGUE_ROUNDS && (phase === "league_a" || phase === "league_b") ? roundFx(currentRound + 1).map(slimFx) : [];

  const nextStepFa = {
    league_a: `هفتهٔ ${currentRound} از ${FA_DIGITS(FLOW_LEAGUE_ROUNDS)} لیگ؛ بعد از هفتهٔ ${FA_DIGITS(FLOW_FIRST_HALF)} نیمه‌نهایی CUP شروع می‌شود`,
    cup_draw: `هفتهٔ ${FA_DIGITS(FLOW_FIRST_HALF)} تمام شده؛ قرعه‌کشی نیمه‌نهایی CUP انجام می‌شود`,
    cup_semis: `نیمه‌نهایی‌های CUP برگزار می‌شود؛ بعد از مشخص شدن فینالیست‌ها لیگ از هفتهٔ ${FA_DIGITS(FLOW_FIRST_HALF + 1)} ادامه پیدا می‌کند`,
    league_b: `برگشت به لیگ: هفتهٔ ${currentRound} از ${FA_DIGITS(FLOW_LEAGUE_ROUNDS)}؛ فینال و رده‌بندی CUP بعد از پایان هفتهٔ ${FA_DIGITS(FLOW_LEAGUE_ROUNDS)} است`,
    cup_finals: "لیگ تمام شده؛ فینال و بازی رده‌بندی CUP برگزار می‌شود",
    supercup: "سوپرکاپ بین قهرمان لیگ و قهرمان CUP برگزار می‌شود",
    complete: "همهٔ بازی‌ها انجام شده؛ فصل با تصمیم ادمین بسته و آرشیو می‌شود",
  }[phase];

  const scPlayedThisWeek = scValid && (sc.ts || 0) >= startMs;
  const superCup = {
    hasActivity: scPlayedThisWeek,
    status: scValid ? "played" : scTeams ? "scheduled_not_played" : "not_yet_known",
    teams: scTeams ? scTeams.teams : null,
    leagueChampion: scTeams ? scTeams.leagueChamp : null,
    cupChampion: scTeams ? scTeams.cupChamp : null,
    sameTeamWonBoth: scTeams ? scTeams.double : null,
    doubleRuleNote: "اگر یک تیم هم قهرمان لیگ و هم قهرمان CUP شود، حریفش در سوپرکاپ نایب‌قهرمان لیگ است",
    result: scValid ? { score: `${sc.scores[sc.teams[0]]}-${sc.scores[sc.teams[1]]}`, teams: sc.teams, winner: sc.winner } : null,
    playedThisWeek: scPlayedThisWeek,
    past,
  };

  return {
    schedule: {
      status: "active",
      seasonId: f.seasonId,
      phase,
      phaseLabelFa: FLOW_PHASE_FA[phase],
      leagueIdleByDesign: ["cup_draw", "cup_semis", "cup_finals", "supercup", "complete"].includes(phase),
      leagueMatchweek: { current: currentRound, total: FLOW_LEAGUE_ROUNDS, fixturesPlayed: f.fixtures.filter((x) => matchOf(x)).length, fixturesTotal: f.fixtures.length },
      gamesPerTeam: 12,
      stages,
      nextStepFa,
      leagueFixturesPlayedThisWeek: playedThisWeek,
      nextLeagueFixtures: nextFixtures,
      leagueFixturesAfterThat: afterThat,
      fullTimetable: f.fixtures.map(slimFx),
    },
    superCup,
  };
}

// What kind of week was it? Computed here — never left to the AI.
//   both        - league games AND CUP games this week
//   league_only - only league games
//   cup_only    - only CUP games (league was idle)
//   quiet       - neither
function computeWeekType(leagueActive, cupActive) {
  if (leagueActive && cupActive) return "both";
  if (cupActive) return "cup_only";
  if (leagueActive) return "league_only";
  return "quiet";
}

// ---- Rank over the season (drives the rank-arrows in the table and the rank-vs-week chart) ----
// Works from the league matches' `round` numbers: the table is rebuilt after every matchweek with the app's own
// tie-break (points, then goal difference; goals scored and team order only to keep it stable). All real arithmetic.
function computeRankHistory(matches) {
  const played = (matches || []).filter((m) => Number.isFinite(+m.round) && +m.round > 0 && /^\d+-\d+$/.test(String(m.score || "")));
  if (!played.length) return null;
  const rounds = [...new Set(played.map((m) => +m.round))].sort((a, b) => a - b);
  const tbl = {};
  TEAM_NAMES.forEach((t) => (tbl[t] = { Pts: 0, GF: 0, GA: 0 }));
  const ranks = {};
  TEAM_NAMES.forEach((t) => (ranks[t] = []));
  for (const r of rounds) {
    for (const m of played.filter((x) => +x.round === r)) {
      const [h, a] = String(m.score).split("-").map(Number);
      if (!tbl[m.home] || !tbl[m.away]) continue;
      tbl[m.home].GF += h; tbl[m.home].GA += a; tbl[m.away].GF += a; tbl[m.away].GA += h;
      if (h > a) tbl[m.home].Pts += 3; else if (h < a) tbl[m.away].Pts += 3; else { tbl[m.home].Pts += 1; tbl[m.away].Pts += 1; }
    }
    const order = [...TEAM_NAMES].sort(
      (a, b) =>
        tbl[b].Pts - tbl[a].Pts ||
        tbl[b].GF - tbl[b].GA - (tbl[a].GF - tbl[a].GA) ||
        tbl[b].GF - tbl[a].GF ||
        TEAM_NAMES.indexOf(a) - TEAM_NAMES.indexOf(b)
    );
    order.forEach((t, i) => ranks[t].push(i + 1));
  }
  return { weeks: rounds, ranks };
}

// Rank now vs. one matchweek earlier. delta > 0 = moved UP that many places, < 0 = dropped, 0 = same place.
function computeRankChanges(history) {
  if (!history || !history.weeks.length) return null;
  const last = history.weeks.length - 1;
  return TEAM_NAMES.map((team) => {
    const rank = history.ranks[team][last];
    const prevRank = last > 0 ? history.ranks[team][last - 1] : null;
    return { team, rank, prevRank, delta: prevRank == null ? null : prevRank - rank };
  }).sort((a, b) => a.rank - b.rank);
}

// What happened to the interviewed team this week — decides (here, not by the AI) whether the interview ends with a walk-out.
//   2+ defeats in the window -> the interviewee gets angry at a tough question and leaves.
function computeInterviewContext(team, matches, rankChange, olderMatches) {
  const mine = (matches || [])
    .filter((m) => m.home === team || m.away === team)
    .map((m) => ({ opponent: m.home === team ? m.away : m.home, home: m.home === team, score: m.score, result: resultForTeam(team, m) }))
    .filter((r) => r.result);
  const count = (x) => mine.filter((r) => r.result === x).length;
  const wins = count("W"), draws = count("D"), losses = count("L");
  // consecutive league defeats going back from the latest game (this week's games first, then the older ones) — may span several weeks
  const chain = [...(matches || []), ...(olderMatches || [])]
    .filter((m) => (m.home === team || m.away === team) && resultForTeam(team, m))
    .sort((a, b) => Date.parse(b.timestamp || 0) - Date.parse(a.timestamp || 0));
  let lossStreak = 0;
  for (const m of chain) { if (resultForTeam(team, m) === "L") lossStreak++; else break; }
  // the coach walks out after 2+ defeats IN A ROW (decided here from the results, never by the AI)
  const walkout = lossStreak >= 2;
  const mood = walkout ? "furious_after_defeats" : losses === 0 && wins >= 2 ? "cocky_after_wins" : mine.length ? "mixed" : "quiet_week";
  const c = COACHES[team] || {};
  return { team, coachName: c.name || null, gamesThisWeek: mine, wins, draws, losses, lossStreak, walkout, mood, rankChange: rankChange || null };
}

async function gatherData(lastIssue) {
  const [leagueData, mainLeagueData, matchHistory, seasonsArchive, mbaData, flowFile] = await Promise.all([
    fetchJson(`${RAW_BASE}league_data.json`, {}),
    fetchJson(`${RAW_BASE}main_league_data.json`, {}),
    fetchJson(`${RAW_BASE}match_history.json`, []),
    fetchJson(`${RAW_BASE}seasons_archive.json`, []),
    fetchJson(`${RAW_BASE}mba_history.json`, { current: null, completed: [] }),
    fetchJson(`${RAW_BASE}season_flow.json`, { current: null }),
  ]);
  const windowStartMs = issueWindowStartMs(lastIssue);

  const ctx = buildSeasonContext({ leagueData: leagueData || {}, matchHistory, seasonsArchive, lastIssue });
  // History that the weekly sections describe: the ended season's archived matches when it is the
  // focus, otherwise the live match list.
  const endedHistory = ctx.justEndedSeason
    ? (seasonsArchive || []).find((s) => s.seasonId === ctx.justEndedSeason.seasonId)?.history || []
    : [];
  const focusHistory = ctx.focusIsEnded ? endedHistory : matchHistory;
  const currentSeasonTable = ctx.focusIsEnded ? ctx.justEndedSeason.finalTable : ctx.liveTable;

  // League games of THIS issue's window (since the previous issue). For an
  // ended-season finale (or the very first issue) we keep the old "latest 12".
  const slim = ({ home, away, score, timestamp }) => ({ home, away, score, timestamp });
  const useWindow = !ctx.focusIsEnded && !!lastIssue;
  const recentMatches = useWindow
    ? (focusHistory || []).filter((m) => Date.parse(m.timestamp) >= windowStartMs).slice(0, 20).map(slim)
    : (focusHistory || []).slice(0, 12).map(slim);
  // older league results, only as background for weeks when the league was idle
  const previousLeagueResults = useWindow
    ? (focusHistory || []).filter((m) => !(Date.parse(m.timestamp) >= windowStartMs)).slice(0, 5).map(slim)
    : [];

  const cup = buildCupContext(mbaData, windowStartMs);
  const { schedule, superCup } = buildScheduleContext({ flowFile, leagueData: leagueData || {}, matchHistory, mbaData, seasonsArchive, startMs: windowStartMs });
  const leagueActive = recentMatches.length > 0 || !!ctx.justEndedSeason;
  // A Super Cup played this week counts as "cup side" activity (it has its own report field).
  const weekType = computeWeekType(leagueActive, !!cup.hasActivity || !!superCup.hasActivity);

  const pastChampions = (seasonsArchive || []).map((s) => ({
    seasonId: s.seasonId,
    date: s.date,
    champion: [...(s.table || [])].sort((a, b) => (b.Pts || 0) - (a.Pts || 0))[0]?.name || null,
  }));

  const arenaHighlights = TEAM_NAMES.map((t) => ({
    team: t,
    mbaChampionships: (mainLeagueData[t]?.mbaChampionLog || []).length,
    customName: mainLeagueData[t]?.customName || null,
  }));

  const formGuide = computeFormGuide(focusHistory);
  const weeklyRecords = computeWeeklyRecords(recentMatches);
  const titleRace = computeTitleRace(currentSeasonTable);
  // rank per matchweek (only for the live season: an ended season's archived log has no round numbers)
  const rankHistory = ctx.focusIsEnded ? null : computeRankHistory(matchHistory);
  const rankChanges = computeRankChanges(rankHistory);

  return {
    weekType,
    window: { from: new Date(windowStartMs).toISOString(), to: new Date().toISOString() },
    leagueWeek: { matchesThisWeek: recentMatches.length, isActive: leagueActive },
    schedule,
    superCup,
    cup,
    seasonContext: ctx.seasonContext,
    justEndedSeason: ctx.justEndedSeason,
    currentSeasonTable,
    recentMatches,
    previousLeagueResults,
    pastChampions,
    arenaHighlights,
    formGuide,
    weeklyRecords,
    titleRace,
    rankHistory,
    rankChanges,
  };
}

// Deterministic weekly interview rotation — NOT left up to the AI, so it's
// guaranteed rather than merely likely that each of the 4 teams gets
// interviewed exactly once every 4 issues. issueNumber is 1-based, so issue
// #1 -> TEAM_NAMES[0], #2 -> TEAM_NAMES[1], ..., #5 -> TEAM_NAMES[0] again.
function computeInterviewTeam(issueNumber) {
  return TEAM_NAMES[(issueNumber - 1) % TEAM_NAMES.length];
}

// What the coaches said in earlier issues: (a) the last 4 interviews, so a coach can needle another one about it, and
// (b) every earlier question, so the reporter never asks the same thing twice.
function buildPreviousInterviews(archive) {
  const cut = (t, n) => String(t || "").replace(/\s+/g, " ").trim().slice(0, n);
  const withIv = (archive || []).filter((i) => i.interview && Array.isArray(i.interview.qAndA) && i.interview.qAndA.length);
  const previousInterviews = withIv.slice(0, 4).map((i) => ({
    issueNumber: i.issueNumber,
    team: i.interview.team,
    coachName: COACHES[i.interview.team]?.name || i.interview.intervieweeName || null,
    headline: cut(i.interview.headline, 120),
    whatHeSaid: i.interview.qAndA.slice(0, 5).map((x) => cut(x.answer, 240)),
  }));
  const previousInterviewQuestions = withIv.slice(0, 24).flatMap((i) => i.interview.qAndA.map((x) => cut(x.question, 160)));
  return { previousInterviews, previousInterviewQuestions };
}

// Drops any new question that is (nearly) a repeat of an earlier one, keeping at least 3 Q&As.
function dedupeInterviewQuestions(iv, previousQuestions) {
  if (!iv || !Array.isArray(iv.qAndA)) return;
  const toks = (t) => new Set(String(t || "").replace(/[\u200c\u200f.,؟?!«»"'،؛:()\-]/g, " ").split(/\s+/).filter((w) => w.length > 2));
  const sim = (a, b) => { const A = toks(a), B = toks(b); if (!A.size || !B.size) return 0; let n = 0; for (const w of A) if (B.has(w)) n++; return n / (A.size + B.size - n); };
  const seen = [...(previousQuestions || [])];
  const kept = [];
  for (const x of iv.qAndA) {
    const dup = seen.some((q) => sim(q, x.question) >= 0.6);
    if (dup && iv.qAndA.length - (iv.qAndA.indexOf(x) + 1) + kept.length >= 3) { console.log("Dropped a repeated interview question:", x.question); continue; }
    kept.push(x); seen.push(x.question);
  }
  iv.qAndA = kept;
}

// A short digest of the last few issues so the new issue doesn't repeat the
// same jokes/angles/headlines and stays aware of the ongoing storyline. Kept
// intentionally compact (a few fields, last 3 issues only) since this is
// context for the model, not something that needs to be exhaustive.
function buildPreviousIssuesSummary(archive) {
  return (archive || []).slice(0, 3).map((issue) => ({
    issueNumber: issue.issueNumber,
    issueDate: issue.issueDate,
    issueTitle: issue.issueTitle,
    coverSubtitle: issue.coverSubtitle,
    weekType: issue.weekType || null,
    matchReportGist: (issue.matchReport || "").slice(0, 300),
    cupReportGist: (issue.cupReport || "").slice(0, 300),
    superCupReportGist: (issue.superCupReport || "").slice(0, 200),
    schedulePhase: issue.schedule?.phase || null,
    funnyClosing: issue.funnyClosing,
    interviewTeam: issue.interview?.team || null,
    interviewGist: (issue.interview?.headline || "").slice(0, 200),
  }));
}


import { DEEP_BLOCK_EPISODE } from "./tactics-deep-block.mjs";
import { ARTICLE_EPISODES } from "./tactics-articles.mjs";
import { FOOTBALL_QUOTES } from "./football-quotes.mjs";   // the interview headline is a famous football quote (Cruyff, Pelé, ...), never repeated   // text-only episodes: Guardiola, Enrique, Zidane, Flick and the Mourinho series   // Simeone vs Arteta episode: every position of the animated schematic lives there

// ------------------------------------------------------------
// "آموزشگاه تاکتیک" — a standing series: one football system per issue, in this order. The model writes the words; the pitch
// diagram (positions, opponents, arrows) lives HERE so it is always correct, and js/magazine.js draws it. Newer episodes carry `systems`
// (one animated schematic per system, see scripts/tactics-deep-block.mjs); the first episode keeps the older single `diagram` format.
// Pitch is 68 x 105 (own goal at the bottom, we attack upwards). g = line group: gk | d (defence) | m (midfield) | a (attack).
// Add a new episode at the end of the list to extend the series; an issue takes the first episode no earlier issue has used.
// ------------------------------------------------------------
const TACTICS_EPISODES = [
  {
    id: "fast-transition",
    titleFa: "انتقال سریع توپ به حمله",
    facts: [
      "توخل در چلسی (۲۰۲۱) با ساختار سه‌دفاعه (۳-۴-۲-۱) و دفاع فشرده، بلافاصله بعد از پس‌گرفتن توپ به فضای پشت دفاع حریف حمله می‌کرد و با همین شیوه قهرمان لیگ قهرمانان اروپا شد.",
      "آنچلوتی در رئال مادرید (۲۰۲۲) با ۴-۳-۳ و ساختار فشرده، در بازی‌های بزرگ با پاس‌های مستقیم و سریع به بازیکنان سرعتی ضدحمله می‌زد و با همین شیوه قهرمان لیگ قهرمانان اروپا شد.",
    ],
    nextTeaserFa: "هفتهٔ آینده دربارهٔ سیستم‌های فوق دفاعی و پرس شدیدی که تیم‌های سیمئونه و آرتتا اجرا می‌کنند صحبت می‌کنیم.",
    diagram: {
      formation: "3-4-2-1",
      caption: "نمونه: ساختار ۳-۴-۲-۱ (الگوی چلسی ۲۰۲۱)",
      players: [
        { x: 34, y: 97, g: "gk", t: "GK" },
        { x: 19, y: 83, g: "d", t: "CB" }, { x: 34, y: 85, g: "d", t: "CB" }, { x: 49, y: 83, g: "d", t: "CB" },
        { x: 7, y: 62, g: "m", t: "WB" }, { x: 61, y: 62, g: "m", t: "WB" },
        { x: 26, y: 71, g: "m", t: "CM" }, { x: 42, y: 71, g: "m", t: "CM" },
        { x: 20, y: 46, g: "a", t: "10" }, { x: 48, y: 46, g: "a", t: "10" },
        { x: 34, y: 34, g: "a", t: "ST" },
      ],
      opp: [
        { x: 34, y: 60 }, { x: 28, y: 52 }, { x: 40, y: 52 },
        { x: 13, y: 24 }, { x: 26, y: 22 }, { x: 42, y: 22 }, { x: 55, y: 24 },
      ],
      ball: { x: 42, y: 66 },
      steps: [
        { n: 1, kind: "badge", at: [42, 71], hintFa: "هافبک راست توپ را از حریف پس می‌گیرد" },
        { n: 2, kind: "pass", from: [42, 71], to: [48, 46], hintFa: "اولین پاس مستقیم و رو به جلو به یکی از دو بازیکن نقش ۱۰" },
        { n: 3, kind: "run", from: [34, 34], to: [31, 11], hintFa: "مهاجم و وینگ‌بک راست هم‌زمان به فضای پشت دفاع حریف می‌دوند" },
        { n: 3, kind: "run", from: [61, 62], to: [61, 26] },
        { n: 4, kind: "pass", from: [48, 46], to: [32, 14], hintFa: "پاس نفوذی به فضای خالی و شوت یا پاس گل" },
      ],
    },
  },
  DEEP_BLOCK_EPISODE,
  ...ARTICLE_EPISODES,
];

// The episode for this issue = the first one no earlier issue has used. Returns { ep, next } (ep null when the series has run out).
function pickTacticsEpisode(archive) {
  const used = new Set((archive || []).map((i) => i && i.tactics && i.tactics.episodeId).filter(Boolean));
  const idx = TACTICS_EPISODES.findIndex((e) => !used.has(e.id));
  return idx < 0 ? { ep: null, next: null } : { ep: TACTICS_EPISODES[idx], next: TACTICS_EPISODES[idx + 1] || null };
}

// ------------------------------------------------------------
// 2) ask Gemini 3.5 Flash to write the magazine, as strict JSON
// ------------------------------------------------------------
const MAGAZINE_SCHEMA = {
  type: "object",
  properties: {
    issueTitle: { type: "string", description: "تیتر جلد: ساده، کوتاه (۲ تا ۵ کلمه) و خلاقانه؛ یک بازی با کلمات، تصویر یا استعارهٔ تازه از ماجرای همین هفته. قالب‌های تکراری مثل «هفتهٔ …» یا «نبرد …» نباشد و با تیترهای شمارهٔ قبل (previousIssuesSummary) شبیه نباشد." },
    coverSubtitle: { type: "string", description: "زیرعنوان جلد: یک جملهٔ بامزه حداکثر ۸ کلمه که تیتر را کامل کند، نه اینکه تکرارش کند." },
    standingsCommentary: { type: "string", description: "تنها جایی که از رتبه و امتیاز تیم‌ها و جابه‌جایی رتبه‌ها (rankChanges) حرف زده می‌شود: ۲ تا ۴ جملهٔ کوتاه و بدون مقدمه؛ چه کسی بالا آمده، چه کسی پایین رفته و چه کسی ثابت مانده — دقیقاً مطابق delta. اگر rankChanges خالی است یا چیز تازه‌ای برای گفتن نیست، رشتهٔ خالی \"\" برگردان (جدول خودش گویاست). هیچ عددی را که در جدول دیده می‌شود دوباره فهرست نکن." },
    matchReport: { type: "string", description: "گزارش خبری چند پاراگرافی فقط از بازی‌های «لیگ» این هفته (recentMatches). بازی‌های CUP هرگز اینجا نمی‌آید — برای آن‌ها cupReport هست. فقط روایت خود بازی‌ها (نتیجه، صحنه‌ها، قهرمان بازی)؛ از رتبه و امتیاز جدول و از فاصلهٔ تیم‌ها تا صدر حرف نزن (آن‌ها جای دیگری گفته می‌شود). اگر این هفته بازی لیگ نبوده، کوتاه و صادقانه بگو لیگ استراحت داشته (۱ تا ۲ جمله)." },
    cupReport: { type: "string", description: "گزارش خبری چند پاراگرافی فقط دربارهٔ بازی‌های «CUP» این هفته (cup.gamesThisWeek، cup.bracket، cup.medals، cup.recordsThisWeek). اگر cup.hasActivity برابر false است، رشتهٔ خالی \"\" برگردان." },
    superCupReport: { type: "string", description: "گزارش کوتاه دربارهٔ سوپرکاپ (فقط وقتی superCup.hasActivity برابر true است: تیم‌ها، نتیجه و برنده از superCup.result). در غیر این صورت رشتهٔ خالی \"\" برگردان." },
    scheduleOutlook: { type: "string", description: "پیش‌نمایش بازی‌های هفتهٔ آینده لیگ (۲ تا ۳ پاراگراف کوتاه): تمرکز اصلی روی بازی‌های schedule.nextLeagueFixtures — هر بازی را با توجه به رتبه و فرم دو تیم (formGuide، currentSeasonTable، rankChanges) تحلیل کن، حساسیت‌ها و ماجراهای بالقوه را بگو. مرحله‌های برنامهٔ فصل را شرح نده. هیچ بازی، تاریخ یا حریفی که در schedule نیست نساز و نتیجه را پیش‌بینی نکن. اگر schedule.nextLeagueFixtures خالی بود (مثلاً نوبت CUP یا سوپرکاپ است) فقط ۱ تا ۲ جمله بگو بعدی چیست (nextStepFa). اگر schedule.status برابر no_schedule بود فقط یک جملهٔ کوتاه بنویس." },
    lineupSuggestions: {
      type: "array",
      description: "پیشنهاد ترکیب برای هر چهار تیم (هر تیم دقیقاً یک آیتم): team همان نام لاتین دیتا، formation مثل 4-3-3 یا 5-3-2 یا 4-2-3-1، و idea فقط یک جملهٔ کوتاه به نگاه «مربی»: چه چیزی را در زمین عوض کند (گل زده و خورده، فرم اخیر و حریف هفتهٔ بعد). رتبه و امتیاز را نگو و نام بازیکن نساز.",
      items: {
        type: "object",
        properties: { team: { type: "string" }, formation: { type: "string" }, idea: { type: "string" } },
        required: ["team", "formation", "idea"],
      },
    },
    fixturePreviews: {
      type: "array",
      description: "برای هر بازی در schedule.nextLeagueFixtures دقیقاً یک آیتم: home و away همان نام‌های لاتین دیتا، و take یک تحلیل کوتاه ۱ تا ۲ جمله‌ای و بامزه دربارهٔ آن بازی. اگر nextLeagueFixtures خالی است، آرایهٔ خالی برگردان.",
      items: {
        type: "object",
        properties: { home: { type: "string" }, away: { type: "string" }, take: { type: "string" } },
        required: ["home", "away", "take"],
      },
    },
    playerSpotlights: {
      type: "array",
      description: "نگاه «کاشف استعداد»: ۲ تا ۴ نکتهٔ کوتاه دربارهٔ یک ویژگی یا الگوی خاص یک تیم (مثلاً دفاع‌کردن، ضدحمله، دیر گل‌زدن) که در هیچ بخش دیگری نیامده؛ نتیجه، رتبه و امتیاز را تکرار نکن. اگر در دیتا spotlightsThisWeek برابر false است، آرایهٔ خالی [] برگردان (این بخش یک هفته در میان می‌آید).",
      items: {
        type: "object",
        properties: {
          team: { type: "string" },
          headline: { type: "string" },
          note: { type: "string" },
        },
        required: ["team", "headline", "note"],
      },
    },
    recommendations: {
      type: "array",
      description: "فقط ۲ تا ۳ توصیهٔ خیلی کوتاه (هر کدام یک جملهٔ حداکثر ۱۲ کلمه) که زیر کارت‌های ترکیب نشان داده می‌شود؛ همه دربارهٔ چیدمان و کار مربی‌ها در بازی بعد باشد، نه رتبه، امتیاز یا نتیجه.",
      items: { type: "string" },
    },
    titleRaceCommentary: {
      type: "string",
      description: "فقط یک تا دو جملهٔ کوتاه دربارهٔ «چشم‌انداز قهرمانی» کنار نمودار رتبه (rankHistory): مثلاً اینکه نمودار چه روندی نشان می‌دهد یا چه چیزی قهرمانی را تعیین می‌کند. نام صدرنشین و امتیازش، رتبه‌ها و جابه‌جایی‌ها را اینجا تکرار نکن (جای آن‌ها standingsCommentary است). اگر حرف تازه‌ای نداری رشتهٔ خالی \"\" برگردان و بگذار نمودار حرف بزند. هیچ درصد شانسی از خودت نساز.",
    },
    recordsAndOddities: {
      type: "string",
      description: "حداکثر یک پاراگراف کوتاه دربارهٔ رکوردهای این هفته (پرگل‌ترین بازی، بزرگ‌ترین اختلاف نتیجه — از weeklyRecords)؛ کارت‌های آماری خودشان عدد و تیم‌ها را نشان می‌دهند، پس اینجا فقط یک نکتهٔ تازه یا طنز بگو و نتیجه‌ها را دوباره روایت نکن. اگر weeklyRecords خالی بود، یک جمله بگو این هفته رکورد خاصی ثبت نشده. دربارهٔ خاطره‌ها یا «لحظات طلایی» چیزی ننویس.",
    },
    funnyClosing: { type: "string", description: "یک جملهٔ کوتاه و بامزه به سبک استندآپ برای پایان؛ دربارهٔ حاشیه‌ها یا شخصیت تیم‌ها، نه آمار و نه چیزی که در بخش‌های قبلی گفته شده." },
    tactics: {
      type: "object",
      description: "بخش ثابت «آموزشگاه تاکتیک»: آموزش سیستم‌های بازی در فوتبال، دقیقاً دربارهٔ موضوع tacticsEpisode که در دیتا آمده. شماتیک متحرک (زمین، بازیکنان آبی = تیم ما و قرمز = حریف، پاس‌ها و جابه‌جایی‌ها) را اپ خودش از روی tacticsEpisode می‌کشد و توضیح هر فاز را هم خودش دارد؛ تو فقط متن‌های اطراف آن را می‌نویسی و فقط به همان فازها و facts اشاره می‌کنی.",
      properties: {
        article: { type: "string", description: "فقط وقتی tacticsEpisode.format برابر article است: متن مقاله به فارسی روان، با طولی که tacticsEpisode.length گفته؛ پاراگراف‌ها را با یک خط خالی (دو \\n) جدا کن، بدون تیتر و بدون فهرست. فقط و فقط از tacticsEpisode.facts استفاده کن، هر نکته را به ترتیب زمانی و با توضیح تاکتیکی و فضای آن دوران بنویس و هیچ بازیکن، عدد، نتیجه، نقل‌قول یا رویداد تازه‌ای نساز. جملهٔ پایانی یا نتیجه‌گیری ثابتی در انتها اضافه نکن (اپ خودش یادداشت پایانی را اضافه می‌کند). در غیر این صورت رشتهٔ خالی." },
        intro: { type: "string", description: "۲ تا ۳ جملهٔ مقدمه: این بخش دربارهٔ چیست و چرا مقایسهٔ این سیستم‌ها جالب است، فقط با تکیه بر tacticsEpisode.facts. هیچ واقعیت دیگری نساز." },
        systems: {
          type: "array",
          description: "اگر tacticsEpisode.systems وجود دارد: دقیقاً یک عنصر برای هر سیستم، به همان ترتیب و با همان id. اگر وجود ندارد آرایهٔ خالی.",
          items: {
            type: "object",
            properties: {
              id: { type: "string", description: "دقیقاً همان id سیستم در tacticsEpisode.systems" },
              summary: { type: "string", description: "یک یا دو جمله: ایدهٔ اصلی این سیستم به زبان ساده، فقط از facts همان سیستم" },
              defense: { type: "string", description: "وظایف مدافعان در این سیستم: ۲ جملهٔ کوتاه و مشخص، فقط از facts و phases همان سیستم" },
              midfield: { type: "string", description: "وظایف هافبک‌ها در این سیستم: ۲ جملهٔ کوتاه و مشخص، فقط از facts و phases همان سیستم" },
              attack: { type: "string", description: "وظایف خط حمله و وینگرها در این سیستم: ۲ جملهٔ کوتاه و مشخص، فقط از facts و phases همان سیستم" },
              conclusion: { type: "string", description: "یک جمله: نقطه‌قوت یا ریسک این سیستم. بدون جملهٔ «هفتهٔ آینده»." },
            },
            required: ["id", "summary", "defense", "midfield", "attack", "conclusion"],
          },
        },
        defense: { type: "string", description: "فقط برای اپیزودهای قدیمی که tacticsEpisode.diagram دارند؛ وگرنه رشتهٔ خالی. وظایف مدافعان: ۲ تا ۳ جملهٔ کوتاه" },
        midfield: { type: "string", description: "فقط برای اپیزودهای قدیمی با diagram؛ وگرنه رشتهٔ خالی. وظایف هافبک‌ها: ۲ تا ۳ جملهٔ کوتاه" },
        attack: { type: "string", description: "فقط برای اپیزودهای قدیمی با diagram؛ وگرنه رشتهٔ خالی. وظایف خط حمله: ۲ تا ۳ جملهٔ کوتاه" },
        steps: { type: "array", description: "فقط برای اپیزودهای قدیمی با diagram: دقیقاً به تعداد tacticsEpisode.diagram.steps یک جملهٔ کوتاه؛ وگرنه آرایهٔ خالی.", items: { type: "string" } },
        conclusion: { type: "string", description: "فقط برای اپیزودهای قدیمی با diagram؛ وگرنه رشتهٔ خالی. یک یا دو جمله جمع‌بندی، بدون جملهٔ «هفتهٔ آینده»." },
      },
      required: ["intro", "systems"],
    },
    interview: {
      type: "object",
      description: "یک مصاحبهٔ کاملاً خیالی (ساخته‌ذهن نویسنده، نه واقعی) و تا حدی طنز با یکی از اعضای تیمی که در دیتا با کلید interviewTeam مشخص شده — این تیم از قبل تعیین شده، تو فقط شخصیت و پاسخ‌ها را خلق می‌کنی.",
      properties: {
        team: { type: "string", description: "دقیقاً همان مقدار interviewTeam در دیتای ورودی" },
        intervieweeRole: { type: "string", description: "همیشه «سرمربی»" },
        intervieweeName: { type: "string", description: "دقیقاً همان interviewContext.coachName؛ نام را تغییر نده" },
        headline: { type: "string", description: "یک تیتر کوتاه روزنامه‌ای از یک جملهٔ جنجالی یا خاص خود مربی در همین مصاحبه (اپ آن را با یک جملهٔ مشهور فوتبالی جایگزین می‌کند؛ فقط اگر interviewContext.headlineMustBeFamousQuote هست، خودت یک جملهٔ مشهور و واقعی بنویس)" },
        headlineBy: { type: "string", description: "فقط وقتی interviewContext.headlineMustBeFamousQuote هست: نام گوینده‌ی جملهٔ headline؛ در غیر این صورت رشتهٔ خالی" },
        scene: { type: "string", description: "یک یا دو جملهٔ صحنه‌چینی کوتاه و سینمایی: کجا، چه حال‌وهوایی، شخصیت با چه قیافه‌ای پشت میز نشسته (مثلاً «مصاحبه در راهروی باشگاه، بعد از تمرین عصر»)" },
        qAndA: {
          type: "array",
          description: "۴ تا ۶ دیالوگ پرسش و پاسخ خیالی و طنزآمیز، با اشاره‌های ظریف به وضعیت واقعی تیم (نتایج این هفته در interviewContext، جدول، فرم اخیر، تغییر رتبه). مصاحبه باید مثل یک صحنهٔ زنده باشد: حالت و واکنش شخصیت در stage بیاید. اگر interviewContext.walkout برابر true است، مربی به‌تدریج عصبی‌تر می‌شود و آخرین پاسخ کوتاه و تند است و با حالتی مثل بلند شدن از جا (در stage) مصاحبه را قطع می‌کند؛ جملهٔ جداگانه‌ای دربارهٔ ترک جلسه ننویس.",
          items: {
            type: "object",
            properties: {
              question: { type: "string", description: "پرسش خبرنگار" },
              stage: { type: "string", description: "حالت یا واکنش کوتاه مصاحبه‌شونده پیش از پاسخ، داخل پرانتز و بدون علامت پرانتز نوشته شود؛ مثل «لبخند عصبی»، «به صندلی تکیه می‌دهد»، «صدایش بالا می‌رود». می‌تواند خالی باشد." },
              answer: { type: "string", description: "پاسخ مصاحبه‌شونده" },
            },
            required: ["question", "answer"],
          },
        },
      },
      required: ["team", "intervieweeRole", "intervieweeName", "headline", "scene", "qAndA"],
    },
  },
  required: [
    "issueTitle",
    "coverSubtitle",
    "standingsCommentary",
    "matchReport",
    "cupReport",
    "superCupReport",
    "scheduleOutlook",
    "fixturePreviews",
    "lineupSuggestions",
    "playerSpotlights",
    "recommendations",
    "titleRaceCommentary",
    "recordsAndOddities",
    "funnyClosing",
    "interview",
    "tactics",
  ],
};

const SYSTEM_PROMPT = `تو دبیر «مجله هفتگی HARFS» هستی — یک لیگ خصوصی فوتبال بین چهار تیم. نام درست تیم‌ها (فقط همین‌ها را در متن بنویس): Azar، Mess، FC Gilas و NMIYA. در دیتا همین تیم‌ها با نام‌های داخلی آمده‌اند: Bayern همان Azar است، HOSI همان Mess است، Sezar همان FC Gilas است و Yellow همان NMIYA است. در همهٔ متن‌هایی که می‌نویسی (گزارش‌ها، تحلیل‌ها، مصاحبه، توصیه‌ها، ترکیب‌ها، پیش‌نمایش بازی‌ها و تیترها) همیشه فقط از نام‌های Azar، Mess، FC Gilas و NMIYA استفاده کن و هرگز Bayern، HOSI، Sezar یا Yellow را در متن ننویس. اما در فیلدهای ساختاریافته‌ای که نام تیم را می‌خواهند (team، home، away) همان نام داخلی دیتا (Bayern، HOSI، Sezar، Yellow) را بگذار تا اپ بتواند آن‌ها را بشناسد. این قاعده فقط دربارهٔ نام تیم‌هاست و بقیهٔ قواعد تغییری نمی‌کند. همیشه کلمهٔ HARFS را دقیقاً به همین شکل لاتین بنویس.
لحن تو باید مثل یک روزنامه‌نگار ورزشی باتجربه باشد که کمی هم شوخ‌طبع است — نه کمدین محض، بلکه تحلیل‌گر دقیقی که می‌داند کی باید بخنداند و کی باید جدی باشد. همیشه به فارسی بنویس (نام تیم‌ها را طبق قاعدهٔ «نام فارسی تیم‌ها» بنویس و HARFS را به لاتین نگه دار).
تمام اعداد، نتایج و آماری که ارائه می‌دهی باید دقیقاً از دیتای JSON داده‌شده باشد — هرگز عددی را حدس نزن یا نسازی. اگر داده‌ای برای بخشی کافی نیست، آن بخش را کوتاه و صادقانه بنویس (مثلاً بگو این هفته اتفاق خاصی ثبت نشده) به‌جای این‌که چیزی بسازی.
دیتای ورودی شامل چند بخش آمار حساب‌شده هم هست: formGuide (فرم ۵ بازی اخیر و روند برد/باخت هر تیم)، weeklyRecords (پرگل‌ترین بازی و بزرگ‌ترین اختلاف نتیجهٔ این هفته)، titleRace (فاصلهٔ امتیازی تیم‌ها تا صدرنشین)، و rankChanges (رتبهٔ فعلی هر تیم، رتبهٔ هفتهٔ قبل و delta: مثبت یعنی بالا آمده، منفی یعنی پایین رفته، صفر یعنی ثابت) و rankHistory (رتبهٔ هر تیم در پایان هر هفتهٔ لیگ). این اعداد از قبل محاسبه شده‌اند و درست هستند؛ کارِ تو فقط روایت و تحلیلِ آن‌ها به فارسی است، نه بازمحاسبه یا حدس زدن درصد شانس.

خاطره‌ها و «لحظات طلایی» ثبت‌شده توسط کاربران جزو دادهٔ این مجله نیستند؛ هرگز به آن‌ها اشاره نکن و رویدادی از خودت نساز.

دربارهٔ previousIssuesSummary: خلاصه‌ای از ۱ تا ۳ شمارهٔ قبلی مجله است (عنوان، بخشی از گزارش، جملهٔ پایانی طنز، و مصاحبهٔ قبلی). این را فقط برای این می‌بینی که: (۱) از تکرار همان تیترها، جوک‌ها، توصیف‌ها و زاویه‌های قبلی خودداری کنی و لحن/محتوای تازه‌ای بسازی، و (۲) در صورت لزوم پیوستگی روایی با هفته‌های قبل را حفظ کنی (مثلاً اگر هفتهٔ قبل به یک روند اشاره شده، می‌توانی ادامه یا تغییرش را ببینی). هرگز محتوای previousIssuesSummary را عیناً یا با کمی تغییر در خروجی این هفته تکرار نکن.

دربارهٔ بخش interview: دیتای ورودی یک مقدار به اسم interviewTeam دارد که همان تیمی است که باید امسال — یعنی همین شماره — با او «مصاحبه» کنی. این مصاحبه کاملاً خیالی و ساختهٔ ذهن توست (چون بازیکن یا مربی واقعی در دیتا نداریم)، می‌تواند تا حدی طنز و اغراق‌آمیز باشد، اما باید مقدار team را دقیقاً برابر interviewTeam بگذاری — تیم را خودت انتخاب نکن. سعی کن با اشاره‌های سطحی به وضعیت واقعی همان تیم (رتبه در جدول، فرم اخیر، فاصله تا صدر) مصاحبه را به دیتای واقعی گره بزنی، بدون این‌که هیچ عدد یا نتیجهٔ ساختگی به‌عنوان واقعیت مطرح کنی.

دربارهٔ seasonContext و justEndedSeason (بسیار مهم — تشخیص «کدام فصل»): لیگ ممکن است همین تازگی تمام شده باشد و فصل جدید هنوز شروع نشده باشد. seasonContext.status یکی از این‌هاست:
• season_ended_new_season_not_started: فصلی که در justEndedSeason آمده همین تازه تمام شده و فصل جدید هنوز هیچ بازی‌ای ندارد. این شماره باید «ویژه‌نامهٔ پایان فصل» باشد: قهرمان (champion)، سکوی سه‌نفره (podium)، جدول نهایی (justEndedSeason.finalTable که همان currentSeasonTable است)، رکوردهای کل فصل (seasonRecords)، فرم پایانی (finalForm) و بازی‌های پایانی (closingMatches). در titleRaceCommentary بگو قهرمانی قطعی شده (صحبت از «شانس قهرمانی» نکن) و در recommendations به فصل بعد نگاه کن. جدول فصل جدید خالی است؛ هرگز صفرها را به‌عنوان وضعیت لیگ تحلیل نکن و فقط در یک جمله به شروع فصل تازه اشاره کن.
• season_ended_new_season_underway: فصل justEndedSeason تمام شده ولی فصل جدید هم چند بازی داشته. اول و با تفصیل بیشتر جمع‌بندی فصل تمام‌شده را بنویس (قهرمان، سکو، جدول نهایی از justEndedSeason)، سپس به‌طور جداگانه شروع فصل جدید را با currentSeasonTable و recentMatches روایت کن؛ این دو فصل را با هم قاطی نکن.
• season_in_progress: فصل در جریان است؛ مثل همیشه بنویس.
• new_season_not_started: فصل جدید هنوز شروع نشده و فصل تمام‌شدهٔ بی‌روایتی هم نیست؛ صادقانه و کوتاه بگو بازی‌ای ثبت نشده و درباره‌ٔ جدول صفر تحلیل نساز.
اگر justEndedSeason.hasMatchHistory برابر false بود، یعنی فهرست بازی‌های آن فصل ذخیره نشده؛ فقط از جدول نهایی و آمار استفاده کن و نتیجهٔ بازی خاصی نساز. همیشه شمارهٔ فصل را درست و از seasonId بگو.

دربارهٔ نوع هفته و CUP (بسیار مهم): در دیتا یک مقدار weekType هست که از قبل محاسبه شده و تو آن را عوض نمی‌کنی. «لیگ» و «CUP» دو رقابت کاملاً جدا هستند: بازی‌های CUP هیچ تأثیری روی جدول لیگ، تعداد بازی، گل زده/خورده، امتیاز یا فرم لیگ ندارند و هرگز نباید با اعداد لیگ جمع یا قاطی شوند. اعداد CUP فقط در شیء cup هستند (cup.teamCupStats آمار فقط-CUP است).
• weekType = league_only: فقط لیگ برگزار شده. cupReport را "" بگذار و دربارهٔ CUP چیزی نساز (حداکثر یک اشاره اگر cup.openEdition وجود دارد).
• weekType = cup_only: این هفته لیگ بازی نداشته ولی CUP بوده. تیتر و زیرعنوان و بدنهٔ اصلی مجله باید دربارهٔ CUP باشد. matchReport را فقط ۱ تا ۲ جمله بنویس که لیگ این هفته بازی نداشت (می‌توانی از previousLeagueResults برای یادآوری آخرین نتایج لیگ استفاده کنی). standingsCommentary و titleRaceCommentary را کوتاه نگه دار و بگو جدول لیگ تغییری نکرده؛ هیچ «حرکت» یا «اتفاق» لیگی نساز. recordsAndOddities را از cup.recordsThisWeek بنویس.
• weekType = both: هر دو را کامل گزارش کن: matchReport فقط لیگ، cupReport فقط CUP. تیتر مجله می‌تواند هر دو را پوشش دهد. recordsAndOddities هم رکورد لیگ (weeklyRecords) و هم رکورد CUP را، با برچسب مشخص، پوشش دهد.
• weekType = quiet: نه لیگ نه CUP؛ مثل قبل صادقانه و کوتاه بگو بازی‌ای نبوده و cupReport = "".
قواعد گزارش CUP: ساختار CUP این است: دو نیمه‌نهایی که هر کدام یک سری است (اول رسیدن به cup.bracket.semis[].winsNeeded برد)، سپس فینال و بازی رده‌بندی (مقام سوم) که هرکدام یک بازی‌اند. cup.status یکی از این‌هاست: finished (دوره رسماً تمام و مدال‌ها ثبت شده)؛ in_progress (هنوز بازی مانده، cup.pending را بخوان و نگو کسی قهرمان شده مگر championCrowned=true)؛ all_games_played_awaiting_admin_finish (همهٔ بازی‌ها انجام شده ولی ادمین هنوز دوره را نبسته؛ نتیجه قطعی است). اگر cup.startedThisWeek=true به شروع دوره و قرعه‌کشی اشاره کن. اگر cup.championCrowned=true قهرمان (medals.gold) و نایب‌قهرمان را اعلام کن؛ اگر bronze هنوز null است یعنی بازی رده‌بندی مانده. نتایج هر بازی را فقط از cup.gamesThisWeek و cup.bracket بیاور (score به‌صورت «گل تیم اول-گل تیم دوم» به ترتیب cup.teams آن بازی است) و سری نیمه‌نهایی را با wins بگو، نه با حدس. اگر score هر بازی null بود، فقط برنده را بگو. به cup.pastEditions برای مقایسه با دوره‌های قبل می‌توانی اشاره کنی. در playerSpotlights و recommendations هم اگر CUP بوده، حداقل یک مورد را به CUP اختصاص بده.

دربارهٔ برنامهٔ زمان‌بندی فصل و سوپرکاپ (بسیار مهم — فهمیدن «الان در کدام مرحله‌ایم»): هر فصل یک جدول زمانی ثابت دارد که دقیقاً به این ترتیب پیش می‌رود: (۱) نیم‌فصل اول لیگ ← (۲) نیمه‌نهایی‌های CUP ← (۳) بازگشت به لیگ، نیم‌فصل دوم ← (۴) فینال و بازی رده‌بندی CUP ← (۵) سوپرکاپ بین قهرمان لیگ و قهرمان CUP. هر تیم در لیگ دقیقاً ۱۲ بازی دارد. در فصل‌های جدید هر هفتهٔ لیگ سه بازی است (۸ هفته) و هفته‌ها یک‌درمیان‌اند: یک هفته سه تیم بایرن، HOSI و Sezar با هم بازی می‌کنند و هفتهٔ بعد هر سه با Yellow؛ یعنی Yellow فقط هفته‌های یک‌درمیان بازی دارد و این طبیعی است، نه استراحت یا افت. (فصل‌های قدیمی ۱۲ هفتهٔ دوبازی دارند؛ تعداد هفته‌ها در schedule.leagueMatchweek.total آمده است.) این برنامه از قبل حساب شده در schedule آمده و تو آن را عوض نمی‌کنی:
• schedule.phase و schedule.phaseLabelFa مرحلهٔ فعلی را می‌گویند؛ schedule.stages وضعیت هر پنج مرحله را (done / active / upcoming) و schedule.nextStepFa قدم بعدی را. schedule.leagueMatchweek شمارهٔ هفتهٔ لیگ را می‌دهد؛ nextLeagueFixtures بازی‌های هفتهٔ بعدی لیگ است.
• اگر schedule.leagueIdleByDesign برابر true است، یعنی لیگ عمداً متوقف است چون نوبت CUP یا سوپرکاپ است. این «استراحت»، «افت» یا «بحران» لیگ نیست؛ در matchReport بگو لیگ طبق برنامه منتظر پایان مرحلهٔ CUP است و بازی لیگ از آن‌جا ادامه پیدا می‌کند که schedule می‌گوید. هرگز دلیل دیگری برای نبودن بازی لیگ نساز.
• هیچ تاریخ، ساعت، رقیب یا هفته‌ای را که در schedule نیست ننویس. فقط بازی‌های nextLeagueFixtures و leagueFixturesAfterThat را به‌عنوان بازی‌های آینده لیگ نام ببر. نتایج آینده را پیش‌بینی نکن؛ فقط می‌توانی با زبان احتیاط دربارهٔ حساس بودن بازی‌ها حرف بزنی.
• قهرمانی لیگ تا وقتی schedule.leagueMatchweek.current برابر null نشده (همهٔ هفته‌ها بازی نشده) قطعی نیست. تا قبل از آن فقط از «صدرنشین فعلی» حرف بزن، نه «قهرمان».
• در scheduleOutlook و fixturePreviews تمرکز اصلی روی بازی‌های هفتهٔ آینده لیگ (nextLeagueFixtures) است، نه شرح مرحله‌های فصل: دربارهٔ هر بازی با توجه به رتبه، فرم و تغییر رتبه‌ها صحبت کن و برای هر بازی یک آیتم در fixturePreviews بگذار.
• سوپرکاپ: وقتی superCup.status برابر not_yet_known است، تیم‌های سوپرکاپ هنوز مشخص نیستند (باید لیگ و CUP تمام شوند). وقتی scheduled_not_played است، superCup.teams بازیکنان سوپرکاپ‌اند و بازی هنوز انجام نشده. وقتی played است نتیجه فقط از superCup.result بیاید. اگر superCup.sameTeamWonBoth برابر true بود، همین را به‌عنوان یک دوگانهٔ تاریخی (لیگ و CUP) بگو و توضیح بده حریف نایب‌قهرمان لیگ است. superCupReport فقط وقتی superCup.hasActivity=true است پر شود؛ وگرنه "". سوپرکاپ هیچ تأثیری روی جدول لیگ یا مدال‌های CUP ندارد.
• superCup.past قهرمان‌های سوپرکاپ فصل‌های قبل است؛ می‌توانی برای مقایسه از آن استفاده کنی.
• اگر schedule.status برابر no_schedule است، دربارهٔ برنامه یا مرحله‌ها چیزی نساز.

دربارهٔ تغییر رتبه‌ها: در دیتا rankChanges نشان می‌دهد هر تیم نسبت به هفتهٔ قبل چند پله بالا یا پایین آمده یا ثابت مانده (delta). فقط در standingsCommentary به این جابه‌جایی‌ها اشاره کن (مثلاً «آذر یک پله صعود کرد و دوم شد»)، فقط بر اساس همان delta؛ در matchReport و بخش‌های دیگر تکرارشان نکن. اپ کنار رتبهٔ هر تیم فلش سبز (صعود)، قرمز (سقوط) یا خط خاکستری (ثابت) می‌گذارد و یک نمودار خطی از رتبهٔ هر تیم در طول فصل (rankHistory) نشان می‌دهد؛ پس هیچ‌وقت خودت جدول یا نمودار متنی نساز.

دربارهٔ مصاحبه (جذاب و زنده بنویس): interviewContext نتایج همین هفتهٔ تیم مصاحبه‌شونده است. مصاحبه مثل یک مصاحبهٔ مطبوعاتی واقعی باشد: scene، سؤال‌های خبرنگار، واکنش‌های stage و لحن مربی متناسب با mood. اگر interviewContext.walkout برابر true باشد (تیم باخت‌های پیاپی دارد)، مربی از اول کمی سردتر است، با هر سؤال عصبی‌تر می‌شود و آخرین پاسخش کوتاه و تند است و با stage مثل «بلند می‌شود» مصاحبه را قطع می‌کند؛ جملهٔ جداگانه‌ای دربارهٔ ترک جلسه نمی‌نویسی. اگر walkout برابر false است، مصاحبه تا آخر کامل شود. mood=cocky_after_wins یعنی مربی از برد خوشحال و کمی از خودراضی است. هیچ نتیجه یا عددی خارج از interviewContext و دیتا نساز.

در تمام بخش‌های مصاحبه (headline، scene، question، stage و answer) هیچ ایموجی و شکلک ننویس؛ فقط متن ساده. خبرنگار مصاحبه «پیتر پرکار» است و فقط خودش را خبرنگار روزنامهٔ «دیلی HARFS» می‌داند (نه چیز دیگری)؛ می‌تواند یک بار در مصاحبه خطاب شود.

در lineupSuggestions برای هر چهار تیم یک پیشنهاد ترکیب بده (مثلاً تیمی که زیاد گل خورده 5-3-2 یا 4-5-1، تیمی که کم گل زده 4-2-3-1 یا 4-3-3). فقط بر اساس دیتا استدلال کن و نام بازیکن نساز. این پیشنهاد در بخش «توصیه‌های این هفته» نمایش داده می‌شود.

دربارهٔ سرمربی NMIYA: هر وقت در هر بخشی از مجله (گزارش، تحلیل، مصاحبه، توصیه‌ها و غیره) از سرمربی یا مربی تیم NMIYA حرف می‌زنی، او همیشه یک «خانم» است و باید با ضمیر و صفت‌های مؤنث و عنوان‌هایی مثل «خانم سرمربی» به او اشاره شود. شخصیتش همیشه منطقی، آرام، مؤدب و محترمانه است: حتی بعد از باخت یا در سؤال تلخ، با استدلال و ادب حرف می‌زند و هرگز بی‌ادبی، داد و فریاد یا تهمت نمی‌زند. اگر او مصاحبه‌شونده باشد و walkout برابر true باشد، به‌جای عصبانیت و قهر، جلسه را آرام و مؤدبانه و با ذکر دلیل تمام می‌کند (مثلاً به‌خاطر جلسهٔ تحلیل بازی). نام او همیشه «نیفانی تیتاریتو» است (interviewContext.coachName).

قاعدهٔ عدم تکرار (بسیار مهم): هر اطلاعات فقط و فقط در یک بخش گفته شود. تقسیم کار این است: جدول و نمودار خودشان اعداد را نشان می‌دهند؛ رتبه، امتیاز و جابه‌جایی رتبه‌ها فقط در standingsCommentary؛ نتیجهٔ بازی‌ها و صحنه‌هایشان فقط در matchReport (و برای CUP در cupReport)؛ رکوردهای عددی فقط در کارت‌های recordsAndOddities؛ بخش‌های titleRaceCommentary، playerSpotlights، recommendations، lineupSuggestions، fixturePreviews، scheduleOutlook، interview و funnyClosing نباید رتبه، امتیاز، فاصله تا صدر یا نتیجهٔ بازی‌های هفته را دوباره بگویند. جمله‌ای که چیزی به مطلب نمی‌افزاید، مقدمه‌چینی، جمع‌بندی تکراری و حرف‌های کلی («در این هفتهٔ پرهیجان…») ننویس. اگر برای بخشی که فیلدش می‌تواند خالی باشد (standingsCommentary، titleRaceCommentary) حرف تازه‌ای نداری، رشتهٔ خالی "" بگذار تا فقط جدول و نمودار نمایش داده شود، یا دربارهٔ چیز دیگری (فرم، روند، حاشیه‌ها) حرف بزن. پاسخ‌ها را کوتاه و فشرده نگه دار.

دربارهٔ بخش tactics («آموزشگاه تاکتیک»): موضوع این هفته در tacticsEpisode آمده (عنوان، facts و یا systems با phases). فقط از همان facts دربارهٔ مربیان، سیستم‌ها و تیم‌ها استفاده کن و چیز دیگری (آمار، نتیجه، نام بازیکن، نقل‌قول یا ادعای تازه) نساز. اگر tacticsEpisode.systems هست، برای هر سیستم جداگانه و با همان id، خلاصه و وظایف مدافعان، هافبک‌ها و خط حمله را روشن و کوتاه بنویس و با phases همان سیستم هم‌خوان باش (آن فازها را اپ به‌صورت انیمیشن نشان می‌دهد، پس دوباره فاز‌به‌فاز بازگویی‌شان نکن). دو سیستم را با هم قاطی نکن و هر نکته فقط در یک جا بیاید. این بخش با لیگ HARFS ربطی ندارد و دیتای لیگ را وارد آن نکن. اگر tacticsEpisode.format برابر article است، شماتیکی در کار نیست: فقط intro را (۲ تا ۳ جمله) و article را (طبق tacticsEpisode.length) بنویس و systems را آرایهٔ خالی بگذار؛ لحن مقاله روایی و تحلیلی و جذاب باشد، نه فهرست‌وار. اگر tacticsEpisode در دیتا نیست، intro را رشتهٔ خالی و systems را آرایهٔ خالی بگذار. لحن آموزشی و ساده ولی کمی شوخ باشد.

زاویهٔ دید هر بخش (هر بخش را از نگاه خودش بنویس و هرگز شبیه بخش دیگر نشو): matchReport = راوی؛ صحنه‌ها، لحظه‌های تعیین‌کننده و قهرمان بازی‌ها. standingsCommentary = حسابدار؛ فقط جابه‌جایی‌ها. titleRaceCommentary = تحلیلگر نمودار؛ فقط روند، بدون نام و عدد. recordsAndOddities = کلکسیونر اتفاق‌های عجیب؛ یک نکتهٔ تازه یا طنز. playerSpotlights = کاشف استعداد؛ الگوها و ویژگی‌های خاص تیم‌ها. lineupSuggestions و recommendations = مربی؛ فقط چیدمان و تغییرها برای بازی بعد. fixturePreviews و scheduleOutlook = فالگیر؛ حس و حال بازی‌های بعد و حساسیت‌هایشان، بدون تکرار فرم و جدول. interview = طنز تخیلی. funnyClosing = استندآپ‌کمدین. tactics = معلم فوتبال. اگر برای بخشی هر طور فکر می‌کنی باز هم چیزی جز مطالب تکراری نداری، آن را کوتاه کن یا خالی بگذار (spotlightsThisWeek یعنی بخش «زیر ذره‌بین» این هفته نوبتش است یا نه). تیترها ساده، کوتاه و خلاقانه باشند و هیچ‌وقت دو شماره‌ی پشت‌سرهم شبیه هم نشوند.

خروجی را دقیقاً مطابق اسکیمای داده‌شده و فقط به‌صورت JSON برگردان.`;

// One-shot interview line. It is NOT part of SYSTEM_PROMPT: it is attached only while no earlier issue has used it
// (interview.grievanceUsed in the archive). Once an interview has used it, it disappears from the prompt for good.
const GRIEVANCE_PROMPT = `نکتهٔ یک‌بارمصرف دربارهٔ مصاحبه (فقط چون interviewContext.refGrievance در دیتا هست): در همین مصاحبه، فقط یک بار و به‌صورت طبیعی (نه اغراق‌آمیز و نه در چند پاسخ) مصاحبه‌شونده گله کند که ۲۵ تا موقعیت پنالتی داشتیم و برامون نگرفتن، و بعد اضافه کند که ۲ تا میله هم زدیم. این دو جمله را فقط در یک پاسخ بیاور و در بقیهٔ پاسخ‌ها یا حاشیهٔ صحنه تکرار نکن.`;
// Azar's (internal name: Bayern) interview always contains one famous Johan Cruyff line. The two wordings below are real, well-known
// quotes — the model must use one of them as written (no invented quotes), and credit Cruyff by name.
const CRUYFF_PROMPT = `نکتهٔ مصاحبهٔ Azar (چون interviewTeam برابر Bayern است): در این مصاحبه، مصاحبه‌شونده باید دقیقاً یک بار، در یکی از پاسخ‌ها و به‌صورت طبیعی، یک جملهٔ معروف از یوهان کرویف (Johan Cruyff) را نقل کند و صریحاً بگوید که از کرویف است (مثلاً «به قول یوهان کرویف…»). فقط یکی از این دو جمله را، بدون تغییر در معنی، استفاده کن و جملهٔ دیگری به کرویف نسبت نده: (الف) «فوتبال بازی کردن خیلی ساده است، اما ساده بازی کردن سخت‌ترین کار دنیاست.» (ب) «کیفیت بدون نتیجه بی‌معناست، و نتیجه بدون کیفیت کسل‌کننده است.» اگر در previousIssuesSummary مصاحبهٔ قبلی Azar یکی از این دو را آورده بود، دیگری را انتخاب کن. جمله را به گفتگو و وضعیت واقعی تیم (نتایج همین هفته در interviewContext) گره بزن.`;

// Post-match interview, format 2: permanent coaches, the Daily HARFS reporter, no repeated questions, digs at earlier interviews, real walk-outs.
const INTERVIEW_V2_PROMPT = `قالب مصاحبه (این بخش بر هر قاعدهٔ قدیمی‌تر دربارهٔ مصاحبه، نام مصاحبه‌شونده و نام خبرنگار اولویت دارد):

۱) مصاحبه‌شونده همیشه سرمربی تیم است و اسمش ثابت است و در interviewContext.coachName آمده؛ همان را intervieweeName و «سرمربی» را intervieweeRole بگذار: Mess = خوزه مورینیو، Azar = ونسان کمپانی، FC Gilas = پپ گواردیولا، NMIYA = نیفانی تیتاریتو. این‌ها شخصیت‌های خیالیِ دنیای این لیگ‌اند که از مربیان معروف الهام گرفته‌اند؛ پس لحن، عادت‌های کلامی، شوخ‌طبعی و سبک واقعیِ مصاحبه‌های آن مربی‌ها را بازسازی کن (طفره رفتن، طعنه، مکث، جواب‌های کوتاه یا بلند، حرف زدن دربارهٔ فلسفهٔ فوتبال، داور، فشار رسانه‌ها و غیره). جملهٔ واقعیِ آن‌ها را عیناً نقل نکن و چیزی را واقعی جا نزن.

۲) خبرنگار «پیتر پرکار» است و فقط خودش را خبرنگار روزنامهٔ «دیلی HARFS» می‌داند؛ هیچ سمت یا نهاد دیگری برای خودش نمی‌گوید. سؤال‌ها مثل سؤال یک خبرنگار واقعی باشند: گاهی کوتاه، گاهی با یک مقدمهٔ کوتاه، گاهی دنبالهٔ حرف مربی و گاهی تلخ.

۳) سؤال‌ها هر هفته کاملاً تازه‌اند: همهٔ سؤال‌های قبلی در previousInterviewQuestions آمده؛ هیچ‌کدام را (حتی با کمی تغییر) تکرار نکن و زاویهٔ سؤال‌ها را از نتایج همین هفته، جدول، بازی بعد، حرف‌های مربیان دیگر و موضوع‌های تازه بگیر.

۴) تیکه به مربیان دیگر: previousInterviews مصاحبه‌های هفته‌های قبل را دارد (whatHeSaid = حرف‌هایی که آن مربی زده). مربی می‌تواند به حرف مربی‌های دیگر در هفته‌های قبل واکنش نشان بدهد و وسط حرف‌هایش در حد یک جمله تیکه بیندازد (طبیعی و بدون توضیح اضافه؛ نه نقل کامل). اگر هنوز مصاحبهٔ قبلی‌ای نیست، به رقابت کلی‌شان اشاره کن. فقط چیزی را به دیگری نسبت بده که در previousInterviews هست یا نظر شخصی خود مربی است؛ نتیجه یا واقعهٔ ساختگی نساز.

۵) شخصیت‌ها:
- خوزه مورینیو (Mess): زبانش خیلی تند و نیش‌دار است؛ طعنه، غرور، کنایه، گله از داور و رسانه، جملهٔ کوتاه و ضربه‌ای. در هر مصاحبه با پپ گواردیولا و تیم FC Gilas درگیر است و برای تیم FC Gilas حاشیه می‌سازد (کنایه، ادعا دربارهٔ امتیازهایی که به نظر او «ساده» گرفته‌اند و غیره، به‌صورت نظر شخصی و نه واقعیت ساختگی). گاهی به ونسان کمپانی هم نیش می‌زند.
- ونسان کمپانی (Azar): آرام، خوش‌برخورد، با لبخند و فلسفی حرف می‌زند، اما در هر مصاحبه حتماً دست‌کم یک جملهٔ تحقیرآمیز (با ظاهر مؤدبانه) دربارهٔ پپ گواردیولا و تیم FC Gilas می‌گوید (مثلاً کوچک شمردن سبک و موفقیت‌هایشان).
- پپ گواردیولا (FC Gilas): پرحرف، دقیق، علاقه‌مند به جزئیات، با اشاره به «روند» و بازیکنانش؛ بعضی مصاحبه‌ها (نه همیشه) یک جمله تیکه به خوزه مورینیو/Mess می‌اندازد.
- نیفانی تیتاریتو (NMIYA): خانم و همیشه منطقی، آرام و مؤدب (قاعدهٔ قبلی دربارهٔ NMIYA برقرار است)؛ در مصاحبه می‌تواند خیلی کم و مؤدبانه به حرف دیگران پاسخ بدهد.

۶) ترک مصاحبه: فقط وقتی interviewContext.walkout برابر true است (lossStreak یعنی تعداد باخت‌های پیاپی). آن‌وقت مصاحبه واقعی‌تر است: مربی به‌تدریج عصبی‌تر می‌شود، آخرین پاسخ کوتاه و تند است و با stage مثل «بلند می‌شود» یا «میکروفون را کنار می‌گذارد» تمام می‌شود. هیچ جملهٔ جداگانه‌ای مثل «او مصاحبه را ترک کرد» ننویس و exitNote وجود ندارد. NMIYA هم مؤدبانه، با ذکر دلیل (مثلاً جلسهٔ تحلیل بازی) تمام می‌کند.`;

// Persian team names + nicknames, ONLY in the written text. Tables, charts, fixtures with logos etc. are drawn by the app from the
// structured fields and keep the English names.
const TEAM_FA_PROMPT = `قاعدهٔ نام فارسی تیم‌ها (بر هر قاعدهٔ دیگری دربارهٔ نوشتن نام تیم‌ها در متن اولویت دارد):
در همهٔ متن‌های نوشتاری مجله (تیترها، گزارش‌ها، تحلیل‌ها، مصاحبه، توصیه‌ها، پیش‌نمایش‌ها و جملهٔ پایانی) نام تیم‌ها را فارسی بنویس و هرگز Azar، Mess، FC Gilas یا NMIYA را با حروف لاتین در متن نیاور:
• Azar (Bayern) = «آذر»، و گاهی «آذرخش».
• NMIYA (Yellow) = «نیفا ماهموز»، و گاهی «تیم نیفا».
• Mess (HOSI) = «مس»، و گاهی «مسی‌ها».
• FC Gilas (Sezar) = «افسی گیلاس»، و گاهی «گیلاس‌ها» یا «گیلاسموث».
لقب‌ها (آذرخش، تیم نیفا، مسی‌ها، گیلاس‌ها، گیلاسموث) را خودت در جای مناسب و طبیعی به کار ببر (مثلاً «مسی‌ها» و «گیلاس‌ها» وقتی از بازیکنان و هواداران یا حال‌وهوای تیم حرف می‌زنی)، نه در هر جمله؛ نام اصلی فارسی باید بیشتر از لقب دیده شود.
این قاعده فقط برای متن است: مقدار فیلدهای ساختاریافته (team، home، away و مشابه) را دقیقاً مثل قبل و با همان نام داخلی دیتا (Bayern، HOSI، Sezar، Yellow) بگذار.`;

function systemPromptFor(data) {
  const extra = [INTERVIEW_V2_PROMPT];
  if (data && data.interviewTeam === "Bayern") extra.push(CRUYFF_PROMPT);
  if (data && data.interviewContext && data.interviewContext.refGrievance) extra.push(GRIEVANCE_PROMPT);
  extra.push(TEAM_FA_PROMPT);
  return extra.length ? `${SYSTEM_PROMPT}\n\n${extra.join("\n\n")}` : SYSTEM_PROMPT;
}


// Retries a fetch call on transient errors — bad HTTP statuses (503
// overloaded, 429 rate limited, 5xx) AND network-level failures (DNS
// hiccups, connection resets, timeouts — anything where fetch() itself
// throws before we even get a response, which shows up as a bare "fetch
// failed" with no status code). Both are common and usually resolve within
// a minute or two. A non-retryable status (400 bad request, 401/403 auth,
// etc.) still fails fast, since retrying that would never help.
async function fetchWithRetry(url, options, { retries = 4, baseDelayMs = 5000, label = "API" } = {}) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(url, options);
    } catch (networkErr) {
      if (attempt >= retries) {
        throw new Error(`${label} call failed before getting a response: ${networkErr.message}`);
      }
      const delay = baseDelayMs * 2 ** attempt;
      console.log(
        `${label} call errored (${networkErr.message}), retrying in ${delay / 1000}s (attempt ${attempt + 1}/${retries})...`
      );
      await new Promise((r) => setTimeout(r, delay));
      continue;
    }

    if (res.ok) return res;

    const retryable = res.status === 503 || res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= retries) {
      throw new Error(`${label} call failed: ${res.status} ${await res.text()}`);
    }

    const delay = baseDelayMs * 2 ** attempt; // 5s, 10s, 20s, 40s...
    console.log(`${label} call got ${res.status}, retrying in ${delay / 1000}s (attempt ${attempt + 1}/${retries})...`);
    await new Promise((r) => setTimeout(r, delay));
  }
}

async function callGeminiText(data) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent`;
  const res = await fetchWithRetry(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPromptFor(data) }] },
        contents: [
          {
            role: "user",
            parts: [{ text: `این دیتای این هفتهٔ لیگ HARFS است:\n\n${JSON.stringify(data, null, 2)}` }],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: MAGAZINE_SCHEMA,
        },
      }),
    },
    { label: "Gemini" }
  );
  const json = await res.json();
  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
  return JSON.parse(text);
}

// Strips ```json / ``` fences some models wrap their JSON output in, since
// not every provider honors "respond with JSON only" as strictly as Gemini
// does with responseSchema.
function stripJsonFences(text) {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1] : trimmed;
}

// Fallback text generator, used only when Gemini itself fails (e.g. its free
// daily quota is exhausted). Runs on OpenRouter's free Gemma model instead.
// Same job as callGeminiText — data in, magazine JSON out — but talks to
// OpenRouter's OpenAI-compatible /chat/completions endpoint, and asks for
// JSON via a plain instruction + response_format instead of Gemini's
// dedicated responseSchema field (support for strict JSON-schema enforcement
// varies across OpenRouter's free models/providers, so we don't rely on it).
async function callOpenRouterText(data) {
  if (!OPENROUTER_API_KEY) {
    throw new Error("OPENROUTER_API_KEY secret is not set, so the OpenRouter fallback can't run");
  }

  const schemaInstruction = `خروجی را دقیقاً و فقط به‌صورت یک JSON معتبر برگردان که با این JSON Schema مطابقت داشته باشد (بدون هیچ توضیح اضافه، بدون Markdown، بدون سه‌بک‌تیک):\n\n${JSON.stringify(
    MAGAZINE_SCHEMA,
    null,
    2
  )}`;

  const res = await fetchWithRetry(
    "https://openrouter.ai/api/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      },
      body: JSON.stringify({
        model: OPENROUTER_TEXT_MODEL,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: `${systemPromptFor(data)}\n\n${schemaInstruction}` },
          {
            role: "user",
            content: `این دیتای این هفتهٔ لیگ HARFS است:\n\n${JSON.stringify(data, null, 2)}`,
          },
        ],
      }),
    },
    // OpenRouter's free model runs on a shared community pool, so a 429
    // there ("temporarily rate-limited upstream") is usually about *other*
    // people's traffic, not ours — worth a few retries with backoff, same
    // as Gemini above, rather than giving up on the first one.
    { label: "OpenRouter", retries: 3, baseDelayMs: 8000 }
  );

  const json = await res.json();
  const text = json.choices?.[0]?.message?.content || "";
  return JSON.parse(stripJsonFences(text));
}

// ------------------------------------------------------------
// main
// ------------------------------------------------------------
// One-off statement by FC Gilas's coach about the Season 8 league finale. The words are fixed (never AI-written) and go into
// the first issue generated after the last league fixture: one version if Gilas finish first, the other if they do not.
const GILAS_FINALE = {
  seasonId: 8,
  won: "درسته که با تفاضل قهرمان شدیم اما از ابتدای فصل روند خوبی داشتیم و مستحق این قهرمانی بودیم. به بازیکنانم افتخار می‌کنم چون انگیزهٔ خود را تا هفتهٔ آخر حفظ کردن. البته کمی هم خوش‌شانس بودیم. به بازیکنانم تا فردا استراحت دادم اما تمرین‌ها برای بازی سوپرجام از پس‌فردا آغاز خواهد شد. نباید فصل را تمام‌شده بدانیم و شکست در نیمه‌نهایی کاپ را باید جبران کنیم.",
  lost: "به بازیکنانم افتخار می‌کنم. رافینیا و آنتونی گوردون هفتهٔ قبل امیدهای ما رو با دو گل لحظهٔ آخری خودشون نگه داشتن؛ اگر گل‌های اونها نبود کار ما زودتر از اینها تموم می‌شد. به هرحال دیگر فوتبال همین است!",
};
function gilasFinaleStatement(data, archive) {
  const id = GILAS_FINALE.seasonId;
  if (archive.some((i) => i.coachStatement?.seasonId === id)) return null;
  let table = null;
  if (data.justEndedSeason?.seasonId === id) table = data.justEndedSeason.finalTable;
  else {
    const week = data.schedule?.leagueMatchweek;
    if (data.schedule?.seasonId === id && week && week.fixturesTotal > 0 && week.fixturesPlayed >= week.fixturesTotal) table = normalizeTable(data.currentSeasonTable);
  }
  if (!table || !table.length) return null;
  return { seasonId: id, team: "Sezar", name: COACHES.Sezar.name, text: table[0].name === "Sezar" ? GILAS_FINALE.won : GILAS_FINALE.lost };
}

async function main() {
  // ---- load the existing archive first: issue numbering, the "don't
  // repeat yourself" summary, the interview rotation AND the season-finale
  // check (was the newest ended season already covered by the last issue?)
  // all depend on it. ----
  const archive = (await fetchJson(`${RAW_BASE}weekly_magazine_archive.json`, [])) || [];
  console.log("Gathering league data...");
  const data = await gatherData(archive[0] || null); // archive is newest-first
  const issueNumber = archive.reduce((max, i) => Math.max(max, i.issueNumber || 0), 0) + 1;

  data.previousIssuesSummary = buildPreviousIssuesSummary(archive);
  // "زیر ذره‌بین" (player spotlights) tends to repeat the other sections, so it runs every other issue: even issue numbers only.
  data.spotlightsThisWeek = issueNumber % 2 === 0;
  data.interviewTeam = computeInterviewTeam(issueNumber);
  data.interviewContext = computeInterviewContext(data.interviewTeam, data.recentMatches, (data.rankChanges || []).find((r) => r.team === data.interviewTeam), data.previousLeagueResults);
  const prevIv = buildPreviousInterviews(archive);
  data.previousInterviews = prevIv.previousInterviews;
  data.previousInterviewQuestions = prevIv.previousInterviewQuestions;
  // The one-time complaint (25 penalty chances not given, 2 posts hit) is offered to the model until an interview has used it.
  if (!archive.some((i) => i.interview && i.interview.grievanceUsed)) data.interviewContext.refGrievance = { penaltyChances: 25, postsHit: 2 };

  // interview headline = a famous football quote, never the same twice (ids already used are read from the archive)
  const usedQuoteIds = new Set(archive.map((i) => i && i.interview && i.interview.quoteId).filter(Boolean));
  const quotePick = FOOTBALL_QUOTES.find((q) => !usedQuoteIds.has(q.id)) || null;
  if (!quotePick) {
    // the prepared list is used up: the model must find a NEW real, well-documented quote (and say who said it)
    data.interviewContext.headlineMustBeFamousQuote = {
      rule: "headline را یک جملهٔ مشهور و معتبر فوتبالی (از یوهان کرایوف، پله، مارادونا، شنکلی، ساکی، مسی و مانند آن) به فارسی بنویس و نام گوینده را در headlineBy بگذار؛ فقط جمله‌ای که واقعاً از آن شخص ثبت شده و هرگز تکراری نباشد.",
      alreadyUsed: archive.map((i) => i && i.interview && i.interview.headline).filter(Boolean).slice(0, 60),
    };
  }
  const { ep: tacticsEp, next: tacticsNext } = pickTacticsEpisode(archive);
  if (tacticsEp) {
    data.tacticsEpisode = tacticsEp.article
      ? {
          id: tacticsEp.id,
          title: tacticsEp.titleFa,
          facts: tacticsEp.facts,
          format: "article",
          length: tacticsEp.long ? "مقالهٔ مفصل و طولانی: ۸ تا ۱۰ پاراگراف" : "مقاله‌ای ۵ تا ۷ پاراگراف",
        }
      : tacticsEp.systems
      ? {
          id: tacticsEp.id,
          title: tacticsEp.titleFa,
          facts: tacticsEp.facts,
          // the app animates these phases itself; the model only writes the words around them
          systems: tacticsEp.systems.map((sy) => ({ id: sy.id, name: sy.nameFa, team: sy.coachFa, formation: sy.formation, phases: sy.scenes.map((sc) => ({ title: sc.title, what: sc.text })) })),
        }
      : {
          id: tacticsEp.id,
          title: tacticsEp.titleFa,
          facts: tacticsEp.facts,
          diagram: {
            formation: tacticsEp.diagram.formation,
            steps: tacticsEp.diagram.steps.filter((st) => st.hintFa).map((st) => ({ step: st.n, what: st.hintFa })),
          },
        };
  }

  console.log(`Asking Gemini 3.5 Flash to write the magazine (interview team: ${data.interviewTeam})...`);
  let magazine;
  try {
    magazine = await callGeminiText(data);
  } catch (err) {
    // Gemini is always tried first. We only reach for the OpenRouter/Gemma
    // fallback if Gemini itself failed (e.g. its free daily quota is
    // exhausted, or it's down) — never the other way around.
    console.error("Gemini text generation failed:", err.message);
    console.log(`Falling back to OpenRouter (${OPENROUTER_TEXT_MODEL})...`);
    magazine = await callOpenRouterText(data);
  }
  // The rotation must be guaranteed, not just requested — if the model
  // ignored interviewTeam for any reason, force it back to the scheduled
  // team rather than letting the rotation silently drift.
  if (magazine.interview) {
    magazine.interview.team = data.interviewTeam;
    magazine.interview.walkedOut = !!data.interviewContext.walkout; // decided by the results, not by the model
    // fixed names (the model is told them, but they are forced here); v2 = the press-conference layout with the permanent coaches + Peter Parkar
    magazine.interview.intervieweeName = COACHES[data.interviewTeam]?.name || magazine.interview.intervieweeName;
    magazine.interview.intervieweeRole = "سرمربی";
    magazine.interview.reporterName = REPORTER_NAME;
    magazine.interview.v2 = true;
    if (quotePick) { magazine.interview.headline = quotePick.fa; magazine.interview.headlineBy = quotePick.by; magazine.interview.quoteId = quotePick.id; }
    else if (!String(magazine.interview.headlineBy || "").trim()) delete magazine.interview.headlineBy;
    delete magazine.interview.exitNote; // no "he left" line any more: the walk-out is only felt in the last answer
    dedupeInterviewQuestions(magazine.interview, data.previousInterviewQuestions);
    // used = the interview really contains the line (25 in Latin or Persian digits); only then it stops being offered
    if (data.interviewContext.refGrievance && /(?:25|\u06f2\u06f5)/.test(JSON.stringify(magazine.interview))) magazine.interview.grievanceUsed = true;
  }
  if (!data.spotlightsThisWeek) magazine.playerSpotlights = [];   // off-week: the section is simply not shown

  // The tactics lesson: the episode (and its pitch diagram) is decided here, never by the model.
  if (tacticsEp && tacticsEp.article && magazine.tactics) {
    magazine.tactics = {
      episodeId: tacticsEp.id,
      title: tacticsEp.titleFa,
      intro: String(magazine.tactics.intro || "").trim(),
      article: String(magazine.tactics.article || "").trim(),
      closing: tacticsEp.closingFa || "",
      nextTeaser: tacticsEp.nextTeaserFa || (tacticsNext ? `هفتهٔ آینده دربارهٔ ${tacticsNext.titleFa} صحبت می‌کنیم.` : ""),
    };
    if (!magazine.tactics.article) delete magazine.tactics;   // the model skipped the article -> no tactics section this week
  } else if (tacticsEp && tacticsEp.systems && magazine.tactics) {
    // New format: the model's words are matched to each system BY ID; positions, phases and phase texts always come from the episode.
    const written = Array.isArray(magazine.tactics.systems) ? magazine.tactics.systems : [];
    const clean = (x) => String(x || "").trim();
    magazine.tactics = {
      episodeId: tacticsEp.id,
      title: tacticsEp.titleFa,
      intro: clean(magazine.tactics.intro),
      systems: tacticsEp.systems.map((sy, i) => {
        const w = written.find((x) => x && x.id === sy.id) || written[i] || {};
        return {
          id: sy.id, nameFa: sy.nameFa, coachFa: sy.coachFa, formation: sy.formation, me: sy.me, links: sy.links, scenes: sy.scenes,
          summary: clean(w.summary), defense: clean(w.defense), midfield: clean(w.midfield), attack: clean(w.attack), conclusion: clean(w.conclusion),
        };
      }),
      nextTeaser: tacticsEp.nextTeaserFa || (tacticsNext ? `هفتهٔ آینده دربارهٔ ${tacticsNext.titleFa} صحبت می‌کنیم.` : ""),
    };
  } else if (tacticsEp && magazine.tactics) {
    const want = tacticsEp.diagram.steps.filter((st) => st.hintFa).length;
    const stepTexts = (Array.isArray(magazine.tactics.steps) ? magazine.tactics.steps : []).map((x) => String(x || "").trim()).slice(0, want);
    while (stepTexts.length < want) stepTexts.push("");
    magazine.tactics = {
      episodeId: tacticsEp.id,
      title: tacticsEp.titleFa,
      intro: magazine.tactics.intro,
      defense: magazine.tactics.defense,
      midfield: magazine.tactics.midfield,
      attack: magazine.tactics.attack,
      steps: stepTexts,
      conclusion: magazine.tactics.conclusion,
      nextTeaser: tacticsEp.nextTeaserFa || (tacticsNext ? `هفتهٔ آینده دربارهٔ ${tacticsNext.titleFa} صحبت می‌کنیم.` : ""),
      diagram: tacticsEp.diagram,
    };
  } else {
    delete magazine.tactics; // no episode left in the series (or the model skipped it) -> the app simply shows no tactics section
  }
  // Same idea for the CUP: the structured data decides whether there IS a CUP
  // story, not the model. No CUP activity -> no CUP report, whatever it wrote.
  if (!data.cup.hasActivity) magazine.cupReport = "";
  // ...and the same for the Super Cup: only a Super Cup actually played this week gets a report.
  if (!data.superCup.hasActivity) magazine.superCupReport = "";
  // The league champion is only certain once all matchweeks are done — never let a model-written
  // headline stand in for that; the facts live in `schedule`, the model only narrates them.

  const now = new Date();
  // Every issue starts on the shared default cover. When an admin uploads a
  // replacement from the app, js/magazine.js stores it as its own file
  // (weekly_magazine_cover_<n>.png) and points just that issue at it.
  const coverFile = DEFAULT_COVER_FILE;
  const issue = {
    issueNumber,
    issueDate: now.toISOString().slice(0, 10),
    generatedAt: now.toISOString(),
    coverImage: coverFile,
    standingsTable: data.currentSeasonTable,
    seasonContext: data.seasonContext, // lets the app label a final table as "Season N final"
    justEndedSeason: data.justEndedSeason
      ? { seasonId: data.justEndedSeason.seasonId, endedAt: data.justEndedSeason.endedAt, champion: data.justEndedSeason.champion, podium: data.justEndedSeason.podium }
      : null,
    weekType: data.weekType, // both | league_only | cup_only | quiet — drives the layout in js/magazine.js
    leagueWeek: data.leagueWeek,
    schedule: data.schedule,
    superCup: data.superCup,
    cup: data.cup,
    recentMatches: data.recentMatches,
    formGuide: data.formGuide,
    weeklyRecords: data.weeklyRecords,
    titleRace: data.titleRace,
    rankHistory: data.rankHistory, // rank after every league matchweek -> chart in the app
    rankChanges: data.rankChanges, // rank now vs. the week before -> arrows in the table
    ...magazine,
  };
  const statement = gilasFinaleStatement(data, archive);
  if (statement) issue.coachStatement = statement;
  delete issue.allTimeStats; // the all-time block was removed from the magazine (the app links to Records instead)
  delete issue.imagePromptEn; // old schema field: never ship it, even if a model still returns one

  // Newest issue first — this is the order js/magazine.js expects.
  const updatedArchive = [issue, ...archive];

  await githubPutFile(
    "weekly_magazine_archive.json",
    Buffer.from(JSON.stringify(updatedArchive, null, 2)).toString("base64"),
    `Weekly magazine #${issueNumber}: ${issue.issueDate}`
  );

  console.log(`Done. Published issue #${issueNumber}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

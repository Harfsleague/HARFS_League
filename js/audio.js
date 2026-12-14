// ============================================================
// audio.js  —  AUDIO — playlist system
// Loaded as a classic (non-module) script — shares the global scope
// with every other file below, in load order, exactly as this code
// used to run when it was one inline <script> block.
// ============================================================
// ============================================================
// AUDIO — PLAYLIST SYSTEM (auto-loaded from GitHub music folder)
// ============================================================

// Just drop mp3/m4a/wav files into this repository folder,
//    the app auto-reads the list and plays them — no need to type file names.
const MUSIC_FOLDER = "music"; // path of the music folder inside the repository
const MUSIC_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/contents/${MUSIC_FOLDER}?ref=${GITHUB_LEAGUE_BRANCH}`;
const MUSIC_RAW_BASE = `https://raw.githubusercontent.com/${GITHUB_REPO}/${GITHUB_LEAGUE_BRANCH}/${MUSIC_FOLDER}/`;
const AUDIO_EXTENSIONS = ['.mp3', '.m4a', '.wav', '.ogg', '.aac'];

// Fallback track used only if the music folder can't be reached (e.g. empty/offline)
const FALLBACK_TRACK = { title: "HARFS Theme", src: "https://raw.githubusercontent.com/Harfsleague/HARFS_Data/main/HARFS_background.mp3" };

let PLAYLIST = [];
let playlistLoadPromise = null;

// Turns a filename like "01 - Night Drive (Remix).mp3" into a clean display title
function filenameToTitle(filename) {
    let name = filename.replace(/\.[^/.]+$/, '');      // strip extension
    name = name.replace(/^\d+[\s._\-]*/, '');           // strip leading track numbers like "01 - "
    name = name.replace(/[_]+/g, ' ');                  // underscores → spaces
    name = name.replace(/\s+/g, ' ').trim();             // collapse spaces
    return name || filename;
}

// Offline-first: shows the last-known playlist immediately from
// IndexedDB, tries to refresh it from GitHub, and — once online — makes
// sure exactly one track (the current first track) is fully cached as a
// Blob so at least something can play with zero connection. Only one
// track is ever kept cached at a time, by design (see ensureOfflineTrackCached).
async function loadPlaylistFromGitHub() {
    if (playlistLoadPromise) return playlistLoadPromise;
    playlistLoadPromise = (async () => {
        const cachedList = await idbGet('playlist','v');
        if (cachedList && cachedList.length) PLAYLIST = cachedList;
        if (!navigator.onLine) {
            setSyncStatus('offline');
            if (!PLAYLIST.length) PLAYLIST = [FALLBACK_TRACK];
            return PLAYLIST;
        }
        try {
            const res = await fetch(MUSIC_API_URL);
            if (!res.ok) throw new Error('music folder not found');
            const items = await res.json();
            const tracks = (Array.isArray(items) ? items : [])
                .filter(it => it.type === 'file' && AUDIO_EXTENSIONS.some(ext => it.name.toLowerCase().endsWith(ext)))
                .map(it => ({ title: filenameToTitle(it.name), src: MUSIC_RAW_BASE + encodeURIComponent(it.name) }));
            PLAYLIST = tracks.length ? tracks : [FALLBACK_TRACK];
            await idbSet('playlist','v', PLAYLIST);
        } catch (e) {
            PLAYLIST = (cachedList && cachedList.length) ? cachedList : [FALLBACK_TRACK];
        }
        try{ await loadMusicMetaFromGitHub(); }catch(e){}   // needed to know which songs are Benyamin's (kept out of the profile playlist)
        if (PLAYLIST.length) ensureOfflineTrackCached();
        return PLAYLIST;
    })();
    return playlistLoadPromise;
}

// Finds the most RECENTLY UPLOADED track in the music folder (not just
// whatever GitHub's directory listing happens to return first — that
// listing is alphabetical, not chronological, so PLAYLIST[0] was often an
// old track rather than the newest one). Uses the repo's commit history for
// the music folder: the latest commit that touched it, and whichever audio
// file that commit actually added. Falls back to null on any failure so the
// caller can fall back to a reasonable default instead.
async function getLastUploadedTrack(){
    try{
        const commitsRes = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/commits?path=${MUSIC_FOLDER}&per_page=1&sha=${GITHUB_LEAGUE_BRANCH}`);
        if(!commitsRes.ok) return null;
        const commits = await commitsRes.json();
        if(!Array.isArray(commits) || !commits.length || !commits[0].url) return null;
        const commitRes = await fetch(commits[0].url);
        if(!commitRes.ok) return null;
        const commitData = await commitRes.json();
        const addedFile = (commitData.files||[]).find(f=>
            f.filename.startsWith(MUSIC_FOLDER+'/') &&
            (f.status==='added'||f.status==='modified') &&
            AUDIO_EXTENSIONS.some(ext=>f.filename.toLowerCase().endsWith(ext))
        );
        if(!addedFile) return null;
        const name = addedFile.filename.slice(MUSIC_FOLDER.length+1);
        const src = MUSIC_RAW_BASE + encodeURIComponent(name);
        return PLAYLIST.find(t=>t.src===src) || { title: filenameToTitle(name), src };
    }catch(e){ return null; }
}

// Keeps exactly ONE track fully downloaded (as a Blob in IndexedDB) for
// offline playback — the most recently uploaded track, so the offline
// fallback stays current as new songs are added. If that lookup fails for
// any reason, falls back to the last item in the playlist rather than the
// first, since folder listings are alphabetical and track files are
// typically numbered, so the last one is usually the newest addition.
// The offline song is "EURO 2008" whenever it is in the playlist (matched by title or file name); only if it is missing does the old rule
// (newest upload) apply.
const OFFLINE_DEFAULT_RE = /euro[\s._-]*2008/i;
function findOfflineDefaultTrack(){
    return PLAYLIST.find(t => OFFLINE_DEFAULT_RE.test(t.title || '') || OFFLINE_DEFAULT_RE.test(decodeURIComponent(String(t.src || '').split('/').pop()))) || null;
}
async function ensureOfflineTrackCached(){
    if (!PLAYLIST.length || !navigator.onLine) return;
    try{
        const existing = await idbGet('offlineTrack','v');
        const pref = findOfflineDefaultTrack();
        // Fast path: EURO 2008 is already the cached one; or (no EURO 2008 in the playlist) the cached track is still in the playlist and we already checked commits this session, so skip the 2 unauthenticated GitHub /commits API calls.
        if (existing && existing.blob && existing.blob.size > 0 && PLAYLIST.some(t => t.src === existing.src)) {
            if (pref) { if (existing.src === pref.src) return; }
            else if (sessionStorage.getItem('harfs_offline_track_checked') === '1') return;
        }
        const target = pref || (await getLastUploadedTrack()) || PLAYLIST[PLAYLIST.length-1] || PLAYLIST[0];
        sessionStorage.setItem('harfs_offline_track_checked', '1');
        if (!target) return;
        if (existing && existing.src === target.src && existing.blob && existing.blob.size > 0) return; // already cached
        const res = await fetch(target.src);
        if (!res.ok) return;
        const blob = await res.blob();
        if (!blob || !blob.size) return; // guard against caching an empty/broken response as if it were valid
        await idbSet('offlineTrack','v', { title: target.title, src: target.src, blob });
    }catch(e){ /* best-effort — a failed cache attempt just means no offline track this session */ }
}

let currentTrackIndex = 0;
let backgroundMusicStarted = false;

const bgMusic = document.getElementById('background-music');

function showSongNotification(title) {
    showToast(title, 'music', 3000);
}

// ---- music memory --------------------------------------------------------
// The last track that started playing is remembered on this device (by its URL, so
// adding/removing songs never points at the wrong one). Combined with the saved
// playback mode ('playbackMode' in appearance.js):
//   shuffle    → every visit starts on a random track
//   single     → (Repeat One) the same song as last time keeps playing
//   sequential → continues with the song you left on
const LAST_TRACK_KEY = 'lastTrackSrc';
function saveLastTrack(track){
    try{ if(track && track.src) localStorage.setItem(LAST_TRACK_KEY, track.src); }catch(e){}
}
// ---- Profile playlist = every song EXCEPT Benyamin's (those live only in HARFS Music on the Home page) ----
function isBenyaminTrack(t){
    if(!t || !t.src) return false;
    const file = (typeof mpExtractFilename === 'function') ? mpExtractFilename(t.src) : String(t.src).split('/').pop();
    const m = (typeof musicMeta !== 'undefined' && musicMeta && musicMeta.tracks && musicMeta.tracks[file]) || {};
    if(m.section) return m.section === 'benyamin';
    return !!(typeof mpGuessBenyaminInfo === 'function' && mpGuessBenyaminInfo(file, m.title || t.title));
}
function profileIdxList(){ const r = []; PLAYLIST.forEach((t,i) => { if(t && !isBenyaminTrack(t)) r.push(i); }); return r; }
function profileNeighbor(dir){
    const l = profileIdxList(); if(!l.length) return null;
    const pos = l.indexOf(currentTrackIndex);
    if(pos < 0) return dir > 0 ? l[0] : l[l.length-1];
    return l[(pos + dir + l.length) % l.length];
}
function profileRandom(exclude){
    const l = profileIdxList(); if(!l.length) return null;
    const c = l.filter(i => i !== exclude), a = c.length ? c : l;
    return a[Math.floor(Math.random() * a.length)];
}
function pickStartTrackIndex(){
    const list = profileIdxList();
    if(!list.length) return null;
    const random = () => list[Math.floor(Math.random() * list.length)];
    let mode = 'shuffle';
    try{ mode = localStorage.getItem('playbackMode') || ((typeof playbackMode!=='undefined') ? playbackMode : 'shuffle'); }catch(e){}
    if (mode === 'shuffle') return random();
    let saved = null;
    try{ saved = localStorage.getItem(LAST_TRACK_KEY); }catch(e){}
    const idx = saved ? PLAYLIST.findIndex(t => t.src === saved) : -1;
    return (idx >= 0 && list.includes(idx)) ? idx : random();
}

function playTrack(index) {
    if (!bgMusic || PLAYLIST.length === 0 || index == null || !isFinite(index)) return;
    currentTrackIndex = ((index % PLAYLIST.length) + PLAYLIST.length) % PLAYLIST.length;
    const track = PLAYLIST[currentTrackIndex];
    saveLastTrack(track);
    playTrackWithFallback(track.src, track.title);
}
// Plays the requested track's normal (raw GitHub) URL when online; when
// offline — or if that fetch fails mid-way — falls back to whatever
// single track is cached as a Blob in IndexedDB (see
// ensureOfflineTrackCached), so music never just goes silent offline.
async function playTrackWithFallback(src, title){
    if (!bgMusic) return;
    bgMusic.volume = (typeof getMusicVolume === 'function') ? getMusicVolume() : 0.15;
    window.nowPlayingTitle = title; // read by the Settings music player
    document.dispatchEvent(new Event('harfs-track'));
    const playOffline = async () => {
        const offline = await idbGet('offlineTrack','v');
        if (offline && offline.blob) {
            bgMusic.src = URL.createObjectURL(offline.blob);
            window.nowPlayingTitle = offline.title + ' (offline)';
            document.dispatchEvent(new Event('harfs-track'));
            bgMusic.play().then(() => showSongNotification(offline.title + ' (offline)')).catch(() => {});
            return true;
        }
        return false;
    };
    if (!navigator.onLine) { await playOffline(); return; }
    bgMusic.src = src;
    bgMusic.play()
        .then(() => {
            showSongNotification(title);
            if(document.getElementById('playlist-sheet')?.classList.contains('open'))renderPlaylistSheet();
        })
        .catch(async () => { await playOffline(); });
}

function playNextTrack() {
    const n = profileNeighbor(1); if(n != null) playTrack(n);
}

function playPrevTrack() {
    const n = profileNeighbor(-1); if(n != null) playTrack(n);
}

// When a song ends, decide what plays next based on the chosen playback mode.
// A Benyamin song started from HARFS Music continues inside that page's own list; everything else stays in the profile playlist.
if (bgMusic) {
    bgMusic.addEventListener('ended', () => {
        const cur = PLAYLIST[currentTrackIndex];
        if (cur && isBenyaminTrack(cur) && mpQueue.length > 1 && playbackMode !== 'single') {
            if (playbackMode === 'sequential') { mpNext(); return; }
            const at = mpFindCurrentInQueue(); let r;
            do { r = Math.floor(Math.random() * mpQueue.length); } while (r === at);
            mpPlayFromQueue(r);
            return;
        }
        if (cur && isBenyaminTrack(cur)) { playTrack(currentTrackIndex); return; }   // repeat-one / a one-song list
        const list = profileIdxList();
        if (!list.length) return;
        if (list.length <= 1 || playbackMode === 'single') { playTrack(list.length <= 1 ? list[0] : currentTrackIndex); return; }
        playTrack(playbackMode === 'sequential' ? profileNeighbor(1) : profileRandom(currentTrackIndex));
    });
}

async function initAudio() {
    if (!backgroundMusicStarted && bgMusic) {
        backgroundMusicStarted = true;
        removeAudioListeners();
        // Load (and cache an offline track from) the playlist on first
        // interaction regardless of mute state — previously this only ran
        // when unmuted, so anyone who had music muted never got an offline
        // track cached at all, and offline playback had nothing to fall
        // back to later even after unmuting.
        await loadPlaylistFromGitHub();
        if (!musicMuted) {
            // Starting track follows the saved playback mode (random for Shuffle, the remembered song otherwise)
            playTrack(pickStartTrackIndex());
        }
    }
}
function removeAudioListeners() {
    document.removeEventListener('click', initAudio);
    document.removeEventListener('touchstart', initAudio);
}
document.addEventListener('click', initAudio);
document.addEventListener('touchstart', initAudio, {passive: true});

// (swipe handling is merged into setupLogoInteractions above)


// ============================================================
// HARFS MUSIC PLAYER — Benyamin Bahadori & Community Library
// ============================================================
const MUSIC_META_FILE = 'music_meta.json';
const MUSIC_META_LS_KEY = 'harfs_music_meta_v1';

const BENYAMIN_ALBUMS = [
    { id:'benyamin-85',      year:'1385 · 2006', fa:'بنیامین ۸۵',     en:'Benyamin 85',      es:'Benyamin 85',     subFa:'خاطره‌ها، عشق احساسه، آدم آهنی',  subEn:'Khatereha, Eshgh Ehsaseh',     grad:'linear-gradient(135deg,#f59e0b,#b45309)' },
    { id:'benyamin-88',      year:'1388 · 2009', fa:'آلبوم ۸۸',       en:'Album 88',         es:'Álbum 88',       subFa:'کجای دنیایی، شناسنامه، لیلی در پاییز', subEn:'Kojaye Donyayi, Shenasnameh', grad:'linear-gradient(135deg,#ef4444,#991b1b)' },
    { id:'benyamin-93',      year:'1392 · 2014', fa:'آلبوم ۹۳',       en:'Album 93',         es:'Álbum 93',       subFa:'قهوه، هفته عشق، مدار',            subEn:'Ghahveh, Hafteye Eshgh',       grad:'linear-gradient(135deg,#3b82f6,#1d4ed8)' },
    { id:'benyamin-94',      year:'1394 · 2015', fa:'آلبوم ۹۴',       en:'Album 94',         es:'Álbum 94',       subFa:'عشق داغ من، تظاهر، حوای من',      subEn:'Eshghe Daghe Man, Tazahor',    grad:'linear-gradient(135deg,#10b981,#047857)' },
    { id:'benyamin-tl',      year:'1398 · 2019', fa:'آلبوم تی‌ال',     en:'Album TL',         es:'Álbum TL',       subFa:'تنظیم‌های مدرن و قطعات ویژه',     subEn:'TL Studio Collection',         grad:'linear-gradient(135deg,#8b5cf6,#5b21b6)' },
    { id:'benyamin-mah',     year:'ویژه محرم',    fa:'ماه مهربون',     en:'Mahe Mehraboon',   es:'Mahe Mehraboon', subFa:'آلبوم عاشورایی و ماندگار',         subEn:'Special Spiritual Album',      grad:'linear-gradient(135deg,#64748b,#1e293b)' },
    { id:'benyamin-singles', year:'2006 – 2025', fa:'تک‌آهنگ‌ها',      en:'Singles',          es:'Sencillos',      subFa:'جهنم، پیرهن، رفیق، لالایی‌هامون', subEn:'Jahannam, Pirhan, Rafigh',     grad:'linear-gradient(135deg,#ec4899,#9d174d)' },
    { id:'rayman-legends',  year:'Ubisoft · 2013', fa:'Rayman Legends', en:'Rayman Legends',   es:'Rayman Legends', subFa:'موسیقی بازی',                    subEn:'Game soundtrack',              grad:'linear-gradient(135deg,#fb923c,#7c3aed)' },
];

// the album cards that always show (even while empty); every other album only shows once it has songs
const MP_ALBUMS_ALWAYS = ['benyamin-85', 'rayman-legends'];

const MP_STRINGS = {
    en: {
        title:'MUSIC', upload:'Upload', selectSong:'Select a song to play', homeSub:'Benyamin Bahadori & Community',
        tabBenyamin:'Benyamin Bahadori', tabCommunity:'Community', tabAll:'All',
        bgGlow:'Background glow', back:'Back', personalize:'Personalize', library:'Albums & Search', search:'Search song or artist...', siteDefault:'Main Theme', plDefault:'Main Theme', plBtn:'Music list', plAlbums:'Others', benyaminHeroTitle:'Benyamin Bahadori', benyaminHeroSub:'Mr. Love · Official Albums & Singles',
        tapAlbum:'Tap an album to see its songs', coverAdd:'Change cover', coverDone:'Album cover saved', coverFail:'Could not save the cover', playAll:'Play All', addBenyamin:'Add Track', addToAlbum:'Add song to this album', tracks:'tracks', track:'track',
        allAlbums:'All Albums', emptyAlbum:'No songs uploaded in this album yet. Be the first to add one!',
        emptyCommunity:'No community songs yet. Upload your favorite track!', emptySearch:'No matching songs found.',
        allUsers:'All Users', uploadedBy:'Uploaded by', upHeading:'Upload Song', upFile:'Tap to choose an audio file (MP3, M4A, WAV, OGG)',
        upTitle:'Song Title', upSection:'Section', upAlbum:'Album', upArtist:'Artist', upSubmit:'Upload to Music Library',
        secBenyamin:'Albums', secCommunity:'Community', uploading:'Uploading...',
        upCoverLbl:'Song cover', upUseAlbum:'Use the album cover for this song?', upYes:'Yes', upNo:'No', upPickCover:'Upload song cover', upCoverPicked:'Cover selected — tap to change',
        cvHead:'Change covers', cvAlbum:'Album cover', cvSong:'Song cover', cvChange:'Change', cvNoSongs:'No songs yet', coverSongDone:'Song cover saved',
        delConfirm:'Delete this song from the music library?'
    },
    fa: {
        title:'حرفس میوزیک', upload:'آپلود', selectSong:'یک آهنگ برای پخش انتخاب کن', homeSub:'بنیامین بهادری و انتخاب کاربران',
        tabBenyamin:'بنیامین بهادری', tabCommunity:'کاربران', tabAll:'همه',
        bgGlow:'افکت پس‌زمینه', back:'بازگشت', personalize:'شخصی‌سازی', library:'آلبوم‌ها و جستجو', search:'جستجوی آهنگ یا خواننده...', siteDefault:'تم اصلی', plDefault:'تم اصلی', plBtn:'پلی‌لیست', plAlbums:'سایر', benyaminHeroTitle:'بنیامین بهادری', benyaminHeroSub:'آقای عشق · آلبوم‌ها و تک‌آهنگ‌های رسمی',
        tapAlbum:'روی یک آلبوم بزن تا آهنگ‌هایش را ببینی', coverAdd:'تغییر کاور', coverDone:'کاور آلبوم ذخیره شد', coverFail:'ذخیره‌ی کاور ناموفق بود', playAll:'پخش همه', addBenyamin:'افزودن آهنگ', addToAlbum:'افزودن آهنگ به این آلبوم', tracks:'آهنگ', track:'آهنگ',
        allAlbums:'همه آلبوم‌ها', emptyAlbum:'هنوز آهنگی در این آلبوم آپلود نشده؛ اولین نفر باش!',
        emptyCommunity:'هنوز آهنگی توسط کاربران آپلود نشده. آهنگ مورد علاقه‌ات را آپلود کن!', emptySearch:'آهنگی با این نام پیدا نشد.',
        allUsers:'همه کاربران', uploadedBy:'آپلود توسط', upHeading:'آپلود آهنگ جدید', upFile:'برای انتخاب فایل صوتی لمس کن (MP3, M4A, WAV, OGG)',
        upTitle:'نام آهنگ', upSection:'بخش', upAlbum:'آلبوم', upArtist:'خواننده', upSubmit:'آپلود در کتابخانه موزیک',
        secBenyamin:'آلبوم‌ها', secCommunity:'کاربران', uploading:'در حال آپلود...',
        upCoverLbl:'کاور آهنگ', upUseAlbum:'از کاور آلبوم برای این آهنگ استفاده شود؟', upYes:'بله', upNo:'نه', upPickCover:'آپلود کاور آهنگ', upCoverPicked:'کاور انتخاب شد — برای تغییر لمس کن',
        cvHead:'تغییر کاورها', cvAlbum:'کاور آلبوم', cvSong:'کاور آهنگ', cvChange:'تغییر', cvNoSongs:'هنوز آهنگی نیست', coverSongDone:'کاور آهنگ ذخیره شد',
        delConfirm:'این آهنگ از کتابخانه موزیک حذف شود؟'
    },
    es: {
        title:'MUSIC', upload:'Subir', selectSong:'Elige una canción', homeSub:'Benyamin Bahadori y Comunidad',
        tabBenyamin:'Benyamin Bahadori', tabCommunity:'Comunidad', tabAll:'Todas',
        bgGlow:'Brillo de fondo', back:'Atrás', personalize:'Personalizar', library:'Álbumes y búsqueda', search:'Buscar canción o artista...', siteDefault:'Tema principal', plDefault:'Tema principal', plBtn:'Lista de música', plAlbums:'Otros', benyaminHeroTitle:'Benyamin Bahadori', benyaminHeroSub:'Álbumes oficiales y sencillos',
        tapAlbum:'Toca un álbum para ver sus canciones', coverAdd:'Cambiar portada', coverDone:'Portada guardada', coverFail:'No se pudo guardar la portada', playAll:'Reproducir todo', addBenyamin:'Añadir canción', addToAlbum:'Añadir canción a este álbum', tracks:'canciones', track:'canción',
        allAlbums:'Todos los álbumes', emptyAlbum:'Aún no hay canciones en este álbum. ¡Sé el primero en subir una!',
        emptyCommunity:'Aún no hay canciones de la comunidad. ¡Sube tu favorita!', emptySearch:'No se encontraron canciones.',
        allUsers:'Todos', uploadedBy:'Subido por', upHeading:'Subir canción', upFile:'Toca para elegir un archivo de audio (MP3, M4A, WAV, OGG)',
        upTitle:'Título', upSection:'Sección', upAlbum:'Álbum', upArtist:'Artista', upSubmit:'Subir a la biblioteca',
        secBenyamin:'Álbumes', secCommunity:'Comunidad', uploading:'Subiendo...',
        upCoverLbl:'Portada de la canción', upUseAlbum:'¿Usar la portada del álbum para esta canción?', upYes:'Sí', upNo:'No', upPickCover:'Subir portada de la canción', upCoverPicked:'Portada elegida — toca para cambiar',
        cvHead:'Cambiar portadas', cvAlbum:'Portada del álbum', cvSong:'Portada de la canción', cvChange:'Cambiar', cvNoSongs:'Aún no hay canciones', coverSongDone:'Portada de la canción guardada',
        delConfirm:'¿Eliminar esta canción de la biblioteca?'
    }
};

function mpLang(){
    const l = (typeof getAppLanguage === 'function') ? getAppLanguage() : 'en';
    return MP_STRINGS[l] ? l : 'en';
}
function mpT(k){ return (MP_STRINGS[mpLang()] || MP_STRINGS.en)[k] || MP_STRINGS.en[k] || k; }

let musicMeta = { v:1, tracks:{} }; // tracks[filename] = { title, artist, section:'benyamin'|'community', albumId, uploader, ts }
let musicMetaSha = null;
let mpTab = 'benyamin';
let mpSelectedAlbum = 'all';
let mpSelectedUploader = 'all';
let mpSearchQuery = '';
let mpUploadPickedFiles = [];
let mpQueue = [];

function mpTrackReactId(filename){
    // Deterministic safe string key compatible with reactions.js & Worker /reactions
    let h = 5381;
    const s = String(filename || '');
    for(let i=0;i<s.length;i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return 'mus_' + h.toString(36);
}

function mpGuessBenyaminInfo(filename, title){
    const raw = (String(filename||'') + ' ' + String(title||'')).toLowerCase();
    if(/rayman|hades[\s'’._-]*s?[\s'’._-]*hand/.test(raw)) return 'rayman-legends';
    const isBen = /benyamin|بنیامین|بنيامين/.test(raw);
    if(!isBen) return null;
    if(/(^|[^0-9])85([^0-9]|$)|۸۵/.test(raw)) return 'benyamin-85';
    if(/(^|[^0-9])88([^0-9]|$)|۸۸/.test(raw)) return 'benyamin-88';
    if(/(^|[^0-9])93([^0-9]|$)|۹۳/.test(raw)) return 'benyamin-93';
    if(/(^|[^0-9])94([^0-9]|$)|۹۴/.test(raw)) return 'benyamin-94';
    if(/(^|[^a-z])tl([^a-z]|$)|تی‌ال|تی ال/.test(raw)) return 'benyamin-tl';
    if(/mah|mehrab|ماه\s*مهرب|محرم/.test(raw)) return 'benyamin-mah';
    return 'benyamin-singles';
}

function mpExtractFilename(src){
    try{ return decodeURIComponent(String(src || '').split('/').pop().split('?')[0]); }
    catch(e){ return String(src || '').split('/').pop(); }
}

// ---- Volume: a speaker button opens the same little pop-up slider as in Profile ----
function mpRenderVolBadge(v){
    v = Number(v) || 0;
    const ic = document.getElementById('hmp-vol-icon'), pct = document.getElementById('hmp-vol-pct');
    if(ic) ic.className = 'fas ' + (v === 0 ? 'fa-volume-xmark' : v < 50 ? 'fa-volume-low' : 'fa-volume-high');
    if(pct) pct.textContent = v;
}
function mpToggleVolPop(e){
    if(e) e.stopPropagation();
    if(typeof closeMusicPlaylistPop === 'function') closeMusicPlaylistPop();
    const pop = document.getElementById('hmp-vol-pop'), btn = document.getElementById('hmp-vol-btn'); if(!pop) return;
    const open = !pop.classList.contains('open');
    pop.classList.toggle('open', open);
    if(btn){ btn.setAttribute('aria-expanded', open ? 'true' : 'false'); btn.classList.toggle('on', open); }
}
function mpCloseVolPop(){
    const pop = document.getElementById('hmp-vol-pop'), btn = document.getElementById('hmp-vol-btn');
    if(pop) pop.classList.remove('open');
    if(btn){ btn.setAttribute('aria-expanded', 'false'); btn.classList.remove('on'); }
}
// ---- Top-right menu of the Music page: a button that opens a small pop-up with Upload + the background-glow switch ----
function mpToggleMenu(e, base){
    if(e) e.stopPropagation();
    base = base || 'mp-menu';
    const pop = document.getElementById(base + '-pop'), btn = document.getElementById(base + '-btn'); if(!pop) return;
    const open = !pop.classList.contains('open');
    pop.classList.toggle('open', open);
    if(btn){ btn.setAttribute('aria-expanded', open ? 'true' : 'false'); btn.classList.toggle('on', open); }
}
function mpCloseMenu(){
    ['mp-menu', 'mp-lib-menu'].forEach(base => {
        const pop = document.getElementById(base + '-pop'), btn = document.getElementById(base + '-btn');
        if(pop) pop.classList.remove('open');
        if(btn){ btn.setAttribute('aria-expanded', 'false'); btn.classList.remove('on'); }
    });
}
function mpMenuUpload(){ mpCloseMenu(); openMusicUploadModal(); }
document.addEventListener('click', mpCloseMenu);
document.addEventListener('keydown', e => { if(e.key === 'Escape') mpCloseMenu(); });

document.addEventListener('click', mpCloseVolPop);
document.addEventListener('keydown', e => { if(e.key === 'Escape') mpCloseVolPop(); });

// ---- Ambient glow: slow moving blurred colour blobs behind the Music page while a song plays.
// The colours are picked from the album cover (three vivid, different hues); songs without a cover use the person's theme colours.
const mpPaletteCache = {};
function mpCoverPalette(url){
    return new Promise(resolve => {
        if(!url) return resolve(null);
        if(mpPaletteCache[url]) return resolve(mpPaletteCache[url]);
        const img = new Image(); img.crossOrigin = 'anonymous';
        img.onload = () => {
            try{
                const S = 36, cv = document.createElement('canvas'); cv.width = cv.height = S;
                const cx = cv.getContext('2d', { willReadFrequently:true }); cx.drawImage(img, 0, 0, S, S);
                const d = cx.getImageData(0, 0, S, S).data;
                const bins = Array.from({ length:12 }, () => ({ w:0, r:0, g:0, b:0 })); let tr = 0, tg = 0, tb = 0, n = 0;
                for(let i = 0; i < d.length; i += 4){
                    const r = d[i], g = d[i+1], b = d[i+2], mx = Math.max(r,g,b), mn = Math.min(r,g,b), v = mx / 255, s = mx ? (mx - mn) / mx : 0;
                    tr += r; tg += g; tb += b; n++;
                    if(v < .22 || s < .22) continue;
                    let hh = 0; const dl = mx - mn;
                    if(mx === r) hh = ((g - b) / dl) % 6; else if(mx === g) hh = (b - r) / dl + 2; else hh = (r - g) / dl + 4;
                    const bi = Math.floor(((hh * 60 + 360) % 360) / 30), w = s * v * (.5 + v), bn = bins[bi];
                    bn.w += w; bn.r += r * w; bn.g += g * w; bn.b += b * w;
                }
                const toHsl = (r,g,b) => { r/=255; g/=255; b/=255; const mx=Math.max(r,g,b), mn=Math.min(r,g,b), l=(mx+mn)/2, dd=mx-mn; let h=0, s=0;
                    if(dd){ s = l > .5 ? dd/(2-mx-mn) : dd/(mx+mn); h = mx===r ? ((g-b)/dd)%6 : mx===g ? (b-r)/dd+2 : (r-g)/dd+4; h = (h*60+360)%360; } return [h,s,l]; };
                const fmt = ([h,s,l]) => `hsl(${Math.round(h)} ${Math.round(Math.min(.9,Math.max(.45,s))*100)}% ${Math.round(Math.min(.58,Math.max(.4,l))*100)}%)`;
                const ranked = bins.map((bn,i) => ({ i, ...bn })).filter(bn => bn.w > 0).sort((p,q) => q.w - p.w);
                const picked = [];
                for(const bn of ranked){
                    if(picked.every(p => { const dh = Math.abs(p.i - bn.i); return Math.min(dh, 12 - dh) >= 2; })) picked.push(bn);
                    if(picked.length === 3) break;
                }
                const base = picked.length ? picked.map(p => toHsl(p.r / p.w, p.g / p.w, p.b / p.w)) : [toHsl(tr / n, tg / n, tb / n)];
                while(base.length < 3){ const b0 = base[0]; base.push([(b0[0] + (base.length === 1 ? 28 : -28) + 360) % 360, b0[1], base.length === 1 ? Math.min(.55, b0[2] + .06) : Math.max(.36, b0[2] - .08)]); }
                const pal = base.slice(0, 3).map(fmt);
                mpPaletteCache[url] = pal; resolve(pal);
            }catch(e){ resolve(null); }
        };
        img.onerror = () => resolve(null);
        img.src = url;
    });
}
function mpUpdateAmbient(coverUrl, playing){
    const amb = document.getElementById('mp-ambient'); if(!amb) return;
    amb.classList.toggle('on', !!playing && (typeof musicAmbientEnabled === 'undefined' || musicAmbientEnabled));
    if(amb.dataset.url === (coverUrl || '')) return;
    amb.dataset.url = coverUrl || '';
    const scr = document.getElementById('music-screen') || amb;      // the colours live on the page so the player frame can use them too
    const reset = () => ['--amb1','--amb2','--amb3'].forEach(k => scr.style.removeProperty(k));   // theme colours
    if(!coverUrl || musicColorMode === 'team'){ reset(); return; }
    mpCoverPalette(coverUrl).then(pal => {
        if(amb.dataset.url !== coverUrl) return;   // the song changed meanwhile
        if(!pal){ reset(); return; }
        pal.forEach((c, i) => scr.style.setProperty('--amb' + (i + 1), c));
    });
}

// ---- Album covers: one square picture per Benyamin album, kept in music/ and listed in music_meta.json → albums ----
function mpCanEditCovers(){ return !!loggedInTeam && (harfsIsAdmin || loggedInTeam === 'Bayern'); }
function mpAlbumCoverUrl(albumId){
    const c = musicMeta && musicMeta.albums && musicMeta.albums[albumId];
    if(c && c.cover) return `${MUSIC_RAW_BASE}${encodeURIComponent(c.cover)}?v=${c.ts || 0}`;
    const seed = window.MP_SEED_COVERS && window.MP_SEED_COVERS.albums && window.MP_SEED_COVERS.albums[albumId];   // built-in default (js/music-covers.js)
    return seed || '';
}
// A song's own cover: 1) one picked for that song  2) the built-in one for a known song (Hades Hand)  3) its album's cover (unless "No" was chosen when it was uploaded)
function mpResolveCover(file, title, albumId){
    const m = (musicMeta && musicMeta.tracks && musicMeta.tracks[file]) || {};
    if(m.cover) return `${MUSIC_RAW_BASE}${encodeURIComponent(m.cover)}?v=${m.coverTs || 0}`;
    const seeds = (window.MP_SEED_COVERS && window.MP_SEED_COVERS.tracks) || [];
    const hay = String(file || '') + ' ' + String(title || '');
    for(const sd of seeds){ if(sd && sd.re && sd.re.test(hay)) return sd.url; }
    if(m.noAlbumCover) return '';
    return albumId ? mpAlbumCoverUrl(albumId) : '';
}
function mpCoverOf(t){
    if(!t) return '';
    if(typeof t.cover === 'string') return t.cover;
    return mpResolveCover(t.file || (t.src ? mpExtractFilename(t.src) : ''), t.title, t.albumId);
}
function mpSquareJpegB64(file, size){
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file), img = new Image();
        img.onload = () => {
            const s = Math.min(img.width, img.height), sx = (img.width - s) / 2, sy = (img.height - s) / 2;
            const cv = document.createElement('canvas'); cv.width = cv.height = size;
            cv.getContext('2d').drawImage(img, sx, sy, s, s, 0, 0, size, size);
            URL.revokeObjectURL(url);
            resolve(cv.toDataURL('image/jpeg', 0.86).split(',')[1]);
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read the image')); };
        img.src = url;
    });
}
function mpPickAlbumCover(albumId){
    if(!mpCanEditCovers()){ showToast(GH_LOGIN_MSG, 'info', 2200); return; }
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = async () => {
        const f = inp.files && inp.files[0]; if(!f) return;
        try{
            const b64 = await mpSquareJpegB64(f, 640);
            const name = `cover_${albumId}_${Date.now()}.jpg`;
            const r = await ghPutContent(`${MUSIC_FOLDER}/${encodeURIComponent(name)}`, b64, 'Album cover: ' + albumId);
            if(!r.ok) throw new Error(lastSaveFileError || 'upload failed');
            if(!musicMeta || typeof musicMeta !== 'object') musicMeta = { v:1, tracks:{} };
            if(!musicMeta.albums) musicMeta.albums = {};
            musicMeta.albums[albumId] = Object.assign({}, musicMeta.albums[albumId] || {}, { cover: name, ts: Date.now() });
            await saveMusicMetaToGitHub('Album cover: ' + albumId);
            showToast(mpT('coverDone'), 'success', 2000);
            renderMusicPage(); mpSyncPlayerUI(); if(typeof mpCvRefresh === 'function') mpCvRefresh(); if(typeof mpUpRefreshCoverUI === 'function') mpUpRefreshCoverUI();
        }catch(e){ showToast(mpT('coverFail') + (e && e.message ? ' — ' + e.message : ''), 'error', 3200); }
    };
    inp.click();
}
// one square cover picture -> the music folder; returns the file name
async function mpUploadCoverFile(file, tag){
    const b64 = await mpSquareJpegB64(file, 640);
    const name = `cover_${tag}_${Date.now()}.jpg`;
    const r = await ghPutContent(`${MUSIC_FOLDER}/${encodeURIComponent(name)}`, b64, 'Cover: ' + tag);
    if(!r.ok) throw new Error(lastSaveFileError || 'upload failed');
    return name;
}
// change the cover of one song (from the Upload panel's "Change covers" block)
function mpPickTrackCover(file, done){
    if(!mpCanEditCovers()){ showToast(GH_LOGIN_MSG, 'info', 2200); return; }
    if(!file) return;
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = async () => {
        const f = inp.files && inp.files[0]; if(!f) return;
        try{
            const name = await mpUploadCoverFile(f, 'song');
            if(!musicMeta || typeof musicMeta !== 'object') musicMeta = { v:1, tracks:{} };
            if(!musicMeta.tracks) musicMeta.tracks = {};
            const m = musicMeta.tracks[file] || (musicMeta.tracks[file] = {});
            m.cover = name; m.coverTs = Date.now(); delete m.noAlbumCover;
            await saveMusicMetaToGitHub('Song cover: ' + file);
            showToast(mpT('coverSongDone'), 'success', 2000);
            renderMusicPage(); mpSyncPlayerUI(); if(typeof done === 'function') done();
        }catch(e){ showToast(mpT('coverFail') + (e && e.message ? ' — ' + e.message : ''), 'error', 3200); }
    };
    inp.click();
}
// The song that is playing right now (from the playlist + metadata), or null
function mpCurrentTrackInfo(){
    if(!bgMusic || !bgMusic.src) return null;
    const file = mpExtractFilename(bgMusic.src);
    return mpGetEnrichedTracks().find(t => t.file === file) || window.mpActiveTrack || null;
}

function mpGetEnrichedTracks(){
    const metaMap = (musicMeta && musicMeta.tracks) || {};
    const list = (PLAYLIST || []).filter(t => t && t.src && t.src !== FALLBACK_TRACK.src).map(t => {
        const file = mpExtractFilename(t.src);
        const m = metaMap[file] || {};
        const guessedAlbum = !m.section ? mpGuessBenyaminInfo(file, m.title || t.title) : null;
        const section = m.section || (guessedAlbum ? 'benyamin' : 'community');
        const albumId = section === 'benyamin' ? (m.albumId || guessedAlbum || 'benyamin-singles') : null;
        return {
            file,
            src: t.src,
            title: (m.title && m.title.trim()) || t.title || filenameToTitle(file),
            artist: (m.artist && m.artist.trim()) || ((section === 'benyamin' && /^benyamin/.test(albumId || '')) ? (mpLang()==='fa' ? 'بنیامین بهادری' : 'Benyamin Bahadori') : '') || mpUnknownLabel(),
            artistSet: !!((m.artist && m.artist.trim()) || (section === 'benyamin' && /^benyamin/.test(albumId || ''))),
            section,
            albumId,
            uploader: m.uploader || null,
            ts: m.ts || 0,
            reactId: mpTrackReactId(file),
            cover: mpResolveCover(file, (m.title && m.title.trim()) || t.title || filenameToTitle(file), albumId)
        };
    });
    // Sort newest uploads first, keeping alphabetical tie-break
    return list.sort((a,b) => (b.ts - a.ts) || a.title.localeCompare(b.title));
}

function mpLoadMetaCache(){
    try{
        const raw = localStorage.getItem(MUSIC_META_LS_KEY);
        if(raw){
            const parsed = JSON.parse(raw);
            if(parsed && typeof parsed === 'object' && parsed.tracks) musicMeta = parsed;
        }
    }catch(e){}
}
mpLoadMetaCache();

async function loadMusicMetaFromGitHub(){
    mpLoadMetaCache();
    if(!navigator.onLine) return musicMeta;
    try{
        const j = await ghFetchJson(MUSIC_META_FILE, { maxAgeMs: 25000 });
        if(j.ok && j.data && typeof j.data === 'object'){
            musicMetaSha = j.sha;
            musicMeta = j.data.tracks ? j.data : { v:1, tracks:{} };
            try{ localStorage.setItem(MUSIC_META_LS_KEY, JSON.stringify(musicMeta)); }catch(e){}
        }
    }catch(e){}
    return musicMeta;
}

async function saveMusicMetaToGitHub(msg){
    try{ localStorage.setItem(MUSIC_META_LS_KEY, JSON.stringify(musicMeta)); }catch(e){}
    if(typeof saveFile === 'function'){
        const ok = await saveFile(MUSIC_META_FILE, musicMeta, msg || 'Update music metadata', musicMetaSha);
        if(ok){
            const fresh = await ghFetchJson(MUSIC_META_FILE, { bust:true }).catch(()=>null);
            if(fresh && fresh.ok) musicMetaSha = fresh.sha;
        }
        return ok;
    }
    return false;
}

function openMusicPage(){
    if(typeof isMusicAdmin === 'function' && !isMusicAdmin()) return;
    if(typeof musicPanelEnabled !== 'undefined' && !musicPanelEnabled) return;
    mpSheetOpen();
}

async function onMusicPageEntered(fromSheet){
    if(typeof musicPanelEnabled !== 'undefined' && !musicPanelEnabled){ navigate('main-league'); return; }   // HARFS Music is a beta switch (Appearance → Beta)
    mpApplyStaticLabels();
    closeMusicPlaylistPop();                               // the playlist bubble starts closed
    if(typeof miniMusicRefresh === 'function') miniMusicRefresh();   // the mini player steps aside while the full page is open
    const scr = document.getElementById('music-screen');   // replay the entrance of every part
    if(scr && !fromSheet){ scr.classList.remove('mp-enter'); void scr.offsetWidth; scr.classList.add('mp-enter'); }   // (the sheet already rises as a whole)
    const tabsEl = document.getElementById('mp-tabs'); if(tabsEl) tabsEl.style.setProperty('--ti', ['benyamin','community','all'].indexOf(mpTab));
    mpAnimNext = true;
    renderMusicPage();
    mpSyncPlayerUI();
    if(typeof loadMomentReactions === 'function') loadMomentReactions().then(()=>{ if(document.getElementById('music-screen')?.classList.contains('active')) renderMusicPage(); });
    await Promise.all([
        loadPlaylistFromGitHub(),
        loadMusicMetaFromGitHub(),
    ]);
    renderMusicPage();
    mpSyncPlayerUI();
}

function mpApplyStaticLabels(){
    const set = (id, k)=>{ const el=document.getElementById(id); if(el) el.textContent = mpT(k); };
    set('mp-header-title','title');
    set('mp-upload-btn-lbl','upload');
    set('mp-lib-lbl','library');
    set('mp-menu-glow-lbl','bgGlow');
    set('mp-back-lbl','back');
    set('mp-menu-pers-lbl','personalize');
    { const sl = (id, k) => { const e = document.getElementById(id); if(e) e.textContent = mpLibT(k); };
      sl('mp-ed-song-lbl','editSong'); sl('mp-ed-title-lbl','editName'); sl('mp-ed-artist-lbl','editArtist'); sl('mp-ed-save-lbl','editSave'); sl('mp-ed-del-lbl','delSong'); sl('mp-ed-cover-lbl','editCover');
    }
    set('mp-tab-benyamin','tabBenyamin');
    set('hmp-pl-lbl','plBtn');
    set('mp-tab-community','tabCommunity');
    set('mp-tab-all','tabAll');
    const srch = document.getElementById('mp-search'); if(srch) srch.placeholder = mpT('search');
    set('mp-up-title-lbl','upTitle');
    set('mp-up-section-lbl','upSection');
    set('mp-up-album-lbl','upAlbum');
    set('mp-up-artist-lbl','upArtist');
    set('mp-up-cover-lbl','upCoverLbl'); set('mp-up-usealbum-q','upUseAlbum'); set('mp-up-yes','upYes'); set('mp-up-no','upNo');
    set('mp-cv-head-lbl','cvHead'); set('mp-cv-album-lbl','cvAlbum'); set('mp-cv-song-lbl','cvSong');
    document.querySelectorAll('#music-upload-modal .mp-cv-btn-t').forEach(e => e.textContent = mpT('cvChange'));
    mpUpRefreshCoverUI();
    set('mp-up-submit-lbl','upSubmit');
    const secSel = document.getElementById('mp-up-section');
    if(secSel && secSel.options.length >= 2){
        secSel.options[0].textContent = mpT('secBenyamin');
        secSel.options[1].textContent = mpT('secCommunity');
    }
    const h = document.getElementById('mp-up-heading');
    if(h) h.innerHTML = `<i class="fas fa-cloud-arrow-up"></i> ${escapeHtml(mpT('upHeading'))}`;
}

let mpAnimNext = true;   // the next render of the list plays its staggered entrance (page opened / tab changed); play-pause re-renders stay still
function mpSetTab(tab){
    mpTab = tab;
    document.querySelectorAll('#mp-tabs .mp-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    const tabs = document.getElementById('mp-tabs');
    if(tabs) tabs.style.setProperty('--ti', ['benyamin','community','all'].indexOf(tab));   // slides the highlight under the tab
    mpAnimNext = true;
    renderMusicPage();
}

let mpRevealList = false;

// =====================================================================================================
// MUSIC LIST page (v158) — replaces the old playlist bubble.  One level, no Default / Others split:
//   home   : Playlists (Most played · Favorites · Last played · Newly added) · Albums · All songs (every row has its cover)
//   album  : cover on top, name, "N songs · M min", Shuffle, then its songs
//   list   : a playlist, same look as an album but without a cover and without the total time
// =====================================================================================================
const MPLIB_T = {
    en:{ title:'Music list', delSong:'Delete song', unknown:'Unknown', edit:'Edit', editAlbum:'Edit album', editCover:'Cover', editCoverBtn:'Change cover', editCoverPicked:'New cover selected', playlists:'Playlists', albums:'Albums', all:'All songs', most:'Most played', fav:'Favorites', last:'Last played', fresh:'Newly added',
         songs:'songs', song:'song', min:'min', shuffle:'Shuffle', emptyList:'No songs here yet.', emptyFav:'Tap the heart on a song and it shows up here.', emptyStat:'Play some songs and they show up here.',
         editMenu:'Edit songs', editHead:'Edit songs', editSong:'Song', editName:'Display name', editArtist:'Artist', editSave:'Save', editSaved:'Song updated', editFail:'Could not save', editNone:'There are no songs you can edit.' },
    fa:{ title:'لیست موزیک', delSong:'حذف آهنگ', unknown:'نامشخص', edit:'ویرایش', editAlbum:'ویرایش آلبوم', editCover:'کاور', editCoverBtn:'تغییر کاور', editCoverPicked:'کاور جدید انتخاب شد', playlists:'پلی‌لیست‌ها', albums:'آلبوم‌ها', all:'همه آهنگ‌ها', most:'بیشترین پخش‌شده', fav:'موردعلاقه‌ها', last:'آخرین پخش‌شده', fresh:'جدیدترین‌ها',
         songs:'آهنگ', song:'آهنگ', min:'دقیقه', shuffle:'شافل', emptyList:'هنوز آهنگی اینجا نیست.', emptyFav:'روی قلب یک آهنگ بزن تا اینجا بیاید.', emptyStat:'چند آهنگ پخش کن تا اینجا بیاید.',
         editMenu:'ویرایش آهنگ‌ها', editHead:'ویرایش آهنگ‌ها', editSong:'آهنگ', editName:'نام نمایشی', editArtist:'خواننده', editSave:'ذخیره', editSaved:'آهنگ ویرایش شد', editFail:'ذخیره نشد', editNone:'آهنگی برای ویرایش نداری.' },
    es:{ title:'Lista de música', delSong:'Eliminar canción', unknown:'Desconocido', edit:'Editar', editAlbum:'Editar álbum', editCover:'Portada', editCoverBtn:'Cambiar portada', editCoverPicked:'Nueva portada elegida', playlists:'Listas', albums:'Álbumes', all:'Todas las canciones', most:'Más escuchadas', fav:'Favoritas', last:'Última escuchada', fresh:'Recién añadidas',
         songs:'canciones', song:'canción', min:'min', shuffle:'Aleatorio', emptyList:'Aún no hay canciones.', emptyFav:'Toca el corazón de una canción y aparecerá aquí.', emptyStat:'Reproduce canciones y aparecerán aquí.',
         editMenu:'Editar canciones', editHead:'Editar canciones', editSong:'Canción', editName:'Nombre mostrado', editArtist:'Artista', editSave:'Guardar', editSaved:'Canción actualizada', editFail:'No se pudo guardar', editNone:'No hay canciones que puedas editar.' }
};
function mpUnknownLabel(){ try{ return mpLibT('unknown'); }catch(e){ return 'Unknown'; } }
function mpLibT(k){ const l = mpLang(); return (MPLIB_T[l] && MPLIB_T[l][k]) || MPLIB_T.en[k] || k; }
function mpLibCount(n){ return n + ' ' + (n === 1 ? mpLibT('song') : mpLibT('songs')); }

// ---- listening stats (this device): which songs were played, how often and when ----
const MP_STATS_KEY = 'harfsMpStats', MP_DUR_KEY = 'harfsMpDur';
function mpLsGet(k){ try{ return JSON.parse(localStorage.getItem(k) || '{}') || {}; }catch(e){ return {}; } }
let mpLastCounted = '';
function mpStatsCount(){
    if(!bgMusic || !bgMusic.src) return;
    const f = mpExtractFilename(bgMusic.src); if(!f || f === mpLastCounted) return;
    mpLastCounted = f;
    const st = mpLsGet(MP_STATS_KEY); const e = st[f] || (st[f] = { n:0, last:0 });
    e.n++; e.last = Date.now();
    try{ localStorage.setItem(MP_STATS_KEY, JSON.stringify(st)); }catch(_){}
}
if(bgMusic){ bgMusic.addEventListener('playing', mpStatsCount); bgMusic.addEventListener('ended', () => { mpLastCounted = ''; }); }

const MP_HEART_SVG = '<svg viewBox="0 0 24 24" width="34" height="34" fill="currentColor" aria-hidden="true"><path d="M12 21.2s-8.3-5-10.2-10.3C.5 7.200 2.600 3.800 6.200 3.800c2 0 3.700 1 4.700 2.700l1.100 1.700 1.100-1.700c1-1.700 2.700-2.700 4.700-2.700 3.600 0 5.700 3.400 4.400 7.100-1.900 5.300-10.200 10.300-10.200 10.300z"/></svg>';
function mpLibIc(ls){ return ls.id === 'fav' ? MP_HEART_SVG : `<i class="fas ${ls.icon}"></i>`; }
// "Menu songs": the songs the site itself plays (Champions League …) that are not in any album
const MP_MENU_ALBUM = { id:'menu-songs', en:'Menu songs', fa:'آهنگ‌های منو', es:'Canciones del menú', grad:'linear-gradient(135deg,#0ea5e9,#6366f1)', icon:'fa-list-ul' };
// an album's shown name: the one typed in Edit album, else its built-in one
// a pair of music notes (own drawing: the font has only one single-note icon, which "All songs" already uses)
const MP_NOTES_SVG = '<svg class="mp-menu-ic" viewBox="0 0 48 48" width="34" height="34" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 29v-5a17 17 0 0 1 34 0v5"/><rect x="5" y="27" width="9" height="14" rx="4.5" fill="currentColor"/><rect x="34" y="27" width="9" height="14" rx="4.5" fill="currentColor"/></svg>';
function mpAlbumIc(al){ return (al && al.id === 'menu-songs') ? MP_NOTES_SVG : `<i class="fas ${(al && al.icon) || 'fa-music'}"></i>`; }
function mpAlbumName(al){ const m = musicMeta && musicMeta.albums && musicMeta.albums[al.id]; if(m && m.name) return m.name; const l = mpLang(); return l === 'fa' ? al.fa : (l === 'es' ? al.es : al.en); }
function mpMenuSongs(all){
    let site = new Set();
    try{ if(PLAYLIST.length && typeof profileIdxList === 'function') profileIdxList().forEach(i => { if(PLAYLIST[i]) site.add(mpExtractFilename(PLAYLIST[i].src)); }); }catch(e){}
    return all.filter(t => !t.albumId && (site.size ? site.has(t.file) : !t.uploader));
}
function mpLibLists(all){
    const st = mpLsGet(MP_STATS_KEY), byFile = new Map(all.map(t => [t.file, t]));
    const played = Object.entries(st).map(([f, e]) => ({ t: byFile.get(f), e })).filter(x => x.t);
    const loved = t => { const r = (typeof momentReactions !== 'undefined' && momentReactions && momentReactions[t.reactId]) || {}; return !!loggedInTeam && String(r[loggedInTeam] || '').replace(/\uFE0F/g, '') === '❤'; };
    return [
        { id:'most',  icon:'fa-fire',               grad:'linear-gradient(135deg,#f97316,#dc2626)', empty:'emptyStat', tracks: played.filter(x => x.e.n > 0).sort((a,b) => b.e.n - a.e.n || b.e.last - a.e.last).slice(0, 25).map(x => x.t) },
        { id:'fav',   icon:'fa-heart',              grad:'linear-gradient(135deg,#ec4899,#be123c)', empty:'emptyFav',  tracks: all.filter(loved) },
        { id:'last',  icon:'fa-clock-rotate-left',  grad:'linear-gradient(135deg,#38bdf8,#6366f1)', empty:'emptyStat', tracks: played.filter(x => x.e.last).sort((a,b) => b.e.last - a.e.last).slice(0, 25).map(x => x.t) },
        { id:'fresh', icon:'fa-wand-magic-sparkles',grad:'linear-gradient(135deg,#34d399,#0ea5e9)', empty:'emptyList', tracks: all.filter(t => t.ts > 0).sort((a,b) => b.ts - a.ts).slice(0, 25) }
    ];
}

// ---- album length (read once from the audio files, remembered on this device) ----
let mpLibDurToken = 0;
function mpLibMetaText(tracks){
    const d = mpLsGet(MP_DUR_KEY); let sum = 0, known = 0;
    tracks.forEach(t => { if(d[t.file] > 0){ sum += d[t.file]; known++; } });
    const base = mpLibCount(tracks.length);
    return (known === tracks.length && tracks.length) ? base + ' · ' + Math.max(1, Math.round(sum / 60)) + ' ' + mpLibT('min') : base;
}
function mpLibLoadDurations(tracks, token){
    const upd = () => { if(token !== mpLibDurToken) return; const el = document.getElementById('mp-lib-meta'); if(el) el.textContent = mpLibMetaText(tracks);
        const dd = mpLsGet(MP_DUR_KEY); document.querySelectorAll('#mp-lib-body .mp-lib-dur').forEach(s => { const n = dd[s.dataset.f]; if(n > 0) s.textContent = mpFmtTime(n); }); };
    const d = mpLsGet(MP_DUR_KEY); const todo = tracks.filter(t => !(d[t.file] > 0));
    if(!todo.length) return;
    let i = 0;
    const next = () => {
        if(token !== mpLibDurToken || i >= todo.length) return;
        const t = todo[i++], a = new Audio(); let done = false;
        const fin = () => { if(done) return; done = true; a.onloadedmetadata = a.onerror = null; try{ a.removeAttribute('src'); a.load(); }catch(_){} upd(); next(); };
        a.preload = 'metadata';
        a.onloadedmetadata = () => { if(isFinite(a.duration) && a.duration > 0){ const dd = mpLsGet(MP_DUR_KEY); dd[t.file] = Math.round(a.duration); try{ localStorage.setItem(MP_DUR_KEY, JSON.stringify(dd)); }catch(_){} } fin(); };
        a.onerror = fin; setTimeout(fin, 7000);
        a.src = t.src;
    };
    next();
}

// ---- open / close / navigate ----
let mpStageAnim = false;       // the next render plays the soft switch-in animation
let mpLibDir = 'up';           // which way the next view slides in: up (opening) · fwd (into an album / list) · back
let mpLibView = { type:'home', id:'' };
let mpLibWatch = 0;
function mpLibOpen(){
    const ov = document.getElementById('mp-lib'); if(!ov) return;
    mpLibView = { type:'home', id:'' }; mpStageAnim = true; mpLibDir = 'up';
    clearTimeout(ov._t); const fr = document.getElementById('mp-player-frame'); if(fr) fr.classList.add('lib-on');
    const msc = document.getElementById('music-screen'); if(msc) msc.classList.add('mp-lib-on');      // the page's own Back / ⋯ buttons melt away while the list is open
    ov.hidden = false; ov.setAttribute('aria-hidden', 'false');
    renderMusicPage();
    requestAnimationFrame(() => ov.classList.add('open'));
    const btn = document.getElementById('hmp-pl-btn'); if(btn){ btn.classList.add('on'); btn.setAttribute('aria-expanded', 'true'); }
    if(typeof loadMomentReactions === 'function'){ try{ const p = loadMomentReactions(); if(p && p.then) p.then(() => renderMusicPage()).catch(() => {}); }catch(_){} }
    if(!PLAYLIST.length && typeof loadPlaylistFromGitHub === 'function') loadPlaylistFromGitHub().then(() => renderMusicPage());
    clearInterval(mpLibWatch);                                   // leaving the Music page closes the list too
    mpLibWatch = setInterval(() => { const ms = document.getElementById('music-screen'); if(!ms || ms.getClientRects().length === 0) mpLibClose(true); }, 500);
}
// tap on the little player at the bottom: it rises and melts into the main player
function mpLibMiniExpand(){
    const mini = document.getElementById('mp-lib-mini');
    const still = document.body.classList.contains('perf-no-anim') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if(!mini || still){ mpLibClose(); return; }
    if(typeof haptic === 'function') haptic([8]);
    mini.classList.add('expanding');
    const ov = document.getElementById('mp-lib'); if(ov) ov.classList.add('rising');
    setTimeout(() => mpLibClose(false, true), 60);
    setTimeout(() => { mini.classList.remove('expanding'); if(ov) ov.classList.remove('rising'); }, 900);
}
function mpLibClose(instant, rise){
    mpLibPopClose(); mpCloseMenu();
    const ov = document.getElementById('mp-lib'); clearInterval(mpLibWatch); mpLibDurToken++;
    const btn = document.getElementById('hmp-pl-btn'); if(btn){ btn.classList.remove('on'); btn.setAttribute('aria-expanded', 'false'); }
    const msc = document.getElementById('music-screen'); if(msc) msc.classList.remove('mp-lib-on');
    if(!ov || ov.hidden) return;
    ov.classList.remove('open'); ov.setAttribute('aria-hidden', 'true');
    const fr = document.getElementById('mp-player-frame');
    if(fr){ fr.classList.remove('lib-on'); if(rise){ fr.classList.remove('lib-return'); void fr.offsetWidth; fr.classList.add('lib-return'); clearTimeout(fr._rt); fr._rt = setTimeout(() => fr.classList.remove('lib-return'), 900); } }
    clearTimeout(ov._t); ov._t = setTimeout(() => { if(!ov.classList.contains('open')) ov.hidden = true; }, instant ? 0 : 320);
}
function toggleMusicPlaylistPop(e){
    if(e) e.stopPropagation();
    if(typeof haptic === 'function') haptic([6]);
    const ov = document.getElementById('mp-lib');
    if(ov && ov.classList.contains('open')) mpLibClose(); else mpLibOpen();
}
function closeMusicPlaylistPop(){ const ov = document.getElementById('mp-lib'); if(ov && ov.classList.contains('open')) mpLibClose(); }
function mpLibGo(type, id){ mpLibPopClose(); if(typeof haptic === 'function') haptic([5]); mpLibDir = type === 'home' ? 'back' : 'fwd'; mpLibView = { type, id: id || '' }; mpStageAnim = true; renderMusicPage(); }
function mpLibBack(){ if(mpLibView.type === 'home'){ mpLibClose(); return; } mpLibGo('home'); }
function mpSelectAlbum(id){ mpLibGo('album', id); }
function mpBackToAlbums(){ mpLibGo('home'); }
// the little player at the bottom of the Music list: what plays now, previous / play-pause / next, a thin progress line
function mpLibMiniSync(){
    const box = document.getElementById('mp-lib-mini'); if(!box) return;
    const t = (typeof mpCurrentTrackInfo === 'function') ? mpCurrentTrackInfo() : null;
    const set = (id, v) => { const e = document.getElementById(id); if(e && e.textContent !== v) e.textContent = v; };
    box.classList.toggle('has', !!(t && bgMusic && bgMusic.src));      // nothing chosen yet → no mini player
    const key = t ? (t.file || t.title) : ''; if(box._k !== key){ if(box._k !== undefined){ box.classList.remove('swap'); void box.offsetWidth; box.classList.add('swap'); } box._k = key; }
    set('mp-lib-mini-t', t ? t.title : '—'); set('mp-lib-mini-a', t ? (t.artist || mpLibT('unknown')) : '');
    const cv = document.getElementById('mp-lib-mini-cv'), url = t ? mpCoverOf(t) : '';
    if(cv){ cv.classList.toggle('no', !url); cv.style.backgroundImage = url ? `url('${String(url).replace(/'/g, '%27')}')` : ''; cv.firstElementChild && (cv.firstElementChild.style.display = url ? 'none' : ''); }
    const ic = document.getElementById('mp-lib-mini-ic'); if(ic) ic.className = 'fas ' + ((bgMusic && !bgMusic.paused && bgMusic.src) ? 'fa-pause' : 'fa-play');
    const f = document.getElementById('mp-lib-mini-fill');
    if(f && bgMusic){ const k = (isFinite(bgMusic.duration) && bgMusic.duration > 0) ? Math.min(1, bgMusic.currentTime / bgMusic.duration) : 0; f.style.transform = `scaleX(${k})`; }
}
function mpLibShuffle(){
    if(typeof haptic === 'function') haptic([8]);
    if(!mpQueue.length) return;
    const activeSrc = bgMusic && bgMusic.src ? decodeURIComponent(bgMusic.src) : '';
    const others = mpQueue.map((t, i) => i).filter(i => mpQueue.length < 2 || !(activeSrc && activeSrc.endsWith('/' + mpQueue[i].file)));
    mpPlayFromQueue(others[Math.floor(Math.random() * others.length)]);
}

function mpSelectUploader(team){
    mpSelectedUploader = team;
    renderMusicPage();
}

function mpAlbumLabel(albumId){
    const a = BENYAMIN_ALBUMS.find(x => x.id === albumId);
    if(!a) return '';
    const l = mpLang();
    return l === 'fa' ? a.fa : (l === 'es' ? a.es : a.en);
}

function mpRenderTrackCard(t, idxInQueue){
    const activeSrc = bgMusic && bgMusic.src ? decodeURIComponent(bgMusic.src) : '';
    const isCurrent = activeSrc && (activeSrc === decodeURIComponent(t.src) || activeSrc.endsWith('/' + t.file));
    const isPlaying = isCurrent && bgMusic && !bgMusic.paused;
    const uploaderName = t.uploader ? (TEAM_DISPLAY_NAMES[t.uploader] || t.uploader) : '';
    const uploaderHtml = t.uploader
        ? `<span class="mp-uploader-chip"><img src="${teamLogoUrl(t.uploader)}" alt="" onerror="this.style.opacity='0.3'"><span>${escapeHtml(uploaderName)}</span></span>`
        : '';
    const albumChip = t.albumId ? `<span class="mp-album-tag">${escapeHtml(mpAlbumLabel(t.albumId))}</span>` : '';
    const canDel = !t.noDel && loggedInTeam && (harfsIsAdmin || loggedInTeam === 'Bayern' || (t.uploader && t.uploader === loggedInTeam));
    const delBtn = canDel ? `<button type="button" class="mp-track-del" onclick="event.stopPropagation();mpDeleteTrack(${JSON.stringify(t.file).replace(/"/g,'&quot;')})" title="Delete"><i class="fas fa-trash"></i></button>` : '';
    const reactHtml = (typeof reactionRowHtml === 'function')
        ? `<div class="react-row mp-react-row" id="react-row-${escapeHtml(t.reactId)}">${reactionRowHtml(t.reactId)}</div>`
        : '';

    return `
        <div class="mp-track-card${isCurrent?' is-current':''}${isPlaying?' is-playing':''}">
            <div class="mp-track-main" onclick="mpPlayFromQueue(${idxInQueue})">
                <div class="mp-track-play-ic">
                    ${isPlaying
                        ? '<div class="mp-eq-mini"><i></i><i></i><i></i></div>'
                        : `<i class="fas fa-${isCurrent?'pause':'play'}"></i>`}
                </div>
                <div class="mp-track-info">
                    <div class="mp-track-title" dir="auto">${escapeHtml(t.title)}</div>
                    <div class="mp-track-meta">
                        ${t.artist ? `<span class="mp-track-artist" dir="auto">${escapeHtml(t.artist)}</span>` : ''}
                        ${albumChip}
                        ${uploaderHtml}
                    </div>
                </div>
                ${delBtn}
            </div>
            ${reactHtml}
        </div>`;
}


function renderMusicPage(){
    mpApplyStaticLabels();
    const all = mpGetEnrichedTracks(), l = mpLang();
    const lists = mpLibLists(all), v = mpLibView;
    const canCover = mpCanEditCovers();
    const isCur = t => { const src = bgMusic && bgMusic.src ? decodeURIComponent(bgMusic.src) : ''; return !!src && (src === decodeURIComponent(t.src) || src.endsWith('/' + t.file)); };
    const q = u => String(u).replace(/'/g, '%27');
    const rows = (tracks, emptyMsg) => !tracks.length ? `<div class="mp-bub-empty" dir="auto">${escapeHtml(emptyMsg)}</div>` : `<div class="mp-lib-list">${tracks.map((t, i) => {
        const cur = isCur(t), playing = cur && bgMusic && !bgMusic.paused;
        const sub = t.artist || mpLibT('unknown');
        const dots = `<button type="button" class="mp-lib-dots${mpEdCan(t) ? '' : ' ph'}" onclick="event.stopPropagation();mpLibRowMenu(${i},this)" aria-label="Song options"><i class="fas fa-ellipsis"></i></button>`;
        return `<div class="mp-lib-row${cur ? ' cur' : ''}${playing ? ' playing' : ''}" style="--i:${Math.min(i, 10)}" onclick="mpPlayFromQueue(${i})">
            <span class="mp-lib-thumb${t.cover ? '' : ' no'}"${t.cover ? ` style="background-image:url('${q(t.cover)}')"` : ''}>${t.cover ? '' : '<i class="fas fa-music"></i>'}${playing ? '<span class="mp-lib-px pl-px"></span>' : ''}</span>
            <span class="mp-lib-rt"><span class="mp-lib-rn" dir="auto">${escapeHtml(t.title)}</span>${sub ? `<span class="mp-lib-ra" dir="auto">${escapeHtml(sub)}</span>` : ''}</span><span class="mp-lib-dur" data-f="${escapeHtml(t.file)}">${mpLsGet(MP_DUR_KEY)[t.file] > 0 ? mpFmtTime(mpLsGet(MP_DUR_KEY)[t.file]) : ''}</span>${dots}
        </div>`; }).join('')}</div>`;
    const shuffleBtn = n => n ? `<button type="button" class="mp-lib-shuffle" onclick="mpLibShuffle()"><i class="fas fa-shuffle"></i><span>${escapeHtml(mpLibT('shuffle'))}</span></button>` : '';
    let tracks = all, html = '', title = mpLibT('title');
    if(v.type === 'album'){
        const al = v.id === MP_MENU_ALBUM.id ? MP_MENU_ALBUM : BENYAMIN_ALBUMS.find(x => x.id === v.id);
        tracks = v.id === MP_MENU_ALBUM.id ? mpMenuSongs(all) : all.filter(t => t.albumId === v.id);
        title = al ? mpAlbumName(al) : '';
        const cover = mpAlbumCoverUrl(v.id);
        const art = cover ? `style="background-image:url('${q(cover)}')"` : `style="background:${al ? al.grad : ''}"`;
        const edit = canCover ? `<span class="mp-lib-camera" role="button" tabindex="0" onclick="event.stopPropagation();mpPickAlbumCover('${v.id}')"><i class="fas fa-camera"></i></span>` : '';
        html = `<div class="mp-lib-hero"><div class="mp-lib-cover" ${art}>${cover ? '' : mpAlbumIc(al)}${edit}</div>
            <div class="mp-lib-hname" dir="auto">${escapeHtml(title)}</div><div class="mp-lib-hmeta" id="mp-lib-meta">${escapeHtml(mpLibMetaText(tracks))}</div>${shuffleBtn(tracks.length)}</div>` + rows(tracks, mpT('emptyAlbum'));
    } else if(v.type === 'all'){
        tracks = all; title = mpLibT('all');
        html = `<div class="mp-lib-hero"><div class="mp-lib-cover mp-lib-cover-ic" style="background:linear-gradient(135deg,#a78bfa,#6366f1)"><i class="fas fa-music"></i></div>
            <div class="mp-lib-hname" dir="auto">${escapeHtml(title)}</div><div class="mp-lib-hmeta">${escapeHtml(mpLibCount(tracks.length))}</div>${shuffleBtn(tracks.length)}</div>` + rows(tracks, mpT('emptyAlbum'));
    } else if(v.type === 'list'){
        const ls = lists.find(x => x.id === v.id) || lists[0];
        tracks = ls.tracks; title = mpLibT(ls.id);
        html = `<div class="mp-lib-hero"><div class="mp-lib-cover mp-lib-cover-ic" style="background:${ls.grad}">${mpLibIc(ls)}</div>
            <div class="mp-lib-hname" dir="auto">${escapeHtml(title)}</div><div class="mp-lib-hmeta">${escapeHtml(mpLibCount(tracks.length))}</div>${shuffleBtn(tracks.length)}</div>` + rows(tracks, mpLibT(ls.empty));
    } else {
        const benAll = all.filter(t => t.section === 'benyamin');
        const shown = BENYAMIN_ALBUMS.filter(al => MP_ALBUMS_ALWAYS.includes(al.id) || benAll.some(t => t.albumId === al.id));
        const allCard = { id:'all', icon:'fa-music', grad:'linear-gradient(135deg,#a78bfa,#6366f1)', tracks: all };
        const plCards = lists.concat([allCard]).map((ls, i) => `<button type="button" class="mp-al-card" style="--i:${i}" onclick="${ls.id === 'all' ? "mpLibGo('all')" : `mpLibGo('list','${ls.id}')`}"><span class="mp-al-art" style="background:${ls.grad}">${mpLibIc(ls)}<span class="mp-al-cnt">${ls.tracks.length}</span></span><span class="mp-al-name" dir="auto">${escapeHtml(mpLibT(ls.id))}</span></button>`).join('');
        const menuN = mpMenuSongs(all).length;
        shown.sort((x, y) => (y.id === 'rayman-legends') - (x.id === 'rayman-legends'));
        const alCards = [MP_MENU_ALBUM].concat(shown).map((al, i) => {
            const name = mpAlbumName(al), n = al.id === MP_MENU_ALBUM.id ? menuN : benAll.filter(t => t.albumId === al.id).length, cover = mpAlbumCoverUrl(al.id);
            const artStyle = cover ? `background:url('${q(cover)}') center/cover no-repeat;` : `background:${al.grad};`;
            return `<button type="button" class="mp-al-card" style="--i:${i + 4}" onclick="mpLibGo('album','${al.id}')"><span class="mp-al-art" style="${artStyle}">${cover ? '' : mpAlbumIc(al)}<span class="mp-al-cnt">${n}</span></span><span class="mp-al-name" dir="auto">${escapeHtml(name)}</span></button>`;
        }).join('');
        html = `<div class="mp-lib-sec"><span>${escapeHtml(mpLibT('playlists'))}</span></div><div class="mp-al-grid mp-lib-pl">${plCards}</div>
            <div class="mp-lib-sec"><span>${escapeHtml(mpLibT('albums'))}</span></div><div class="mp-al-grid mp-lib-al">${alCards}</div>`;
    }
    mpQueue = tracks;
    const body = document.getElementById('mp-lib-body'); if(!body) return;
    const dotsBtn = document.getElementById('mp-lib-dots'); if(dotsBtn) dotsBtn.hidden = !(v.type === 'album' && canCover);
    const keep = mpStageAnim ? 0 : body.scrollTop;
    body.innerHTML = html;
    if(mpStageAnim){ mpStageAnim = false; body.dataset.dir = mpLibDir; body.classList.remove('mp-stage-in'); void body.offsetWidth; body.classList.add('mp-stage-in'); clearTimeout(body._t); body._t = setTimeout(() => body.classList.remove('mp-stage-in'), 1400); body.scrollTop = 0; }
    else if(keep) body.scrollTop = keep;
    if(body.querySelector('.mp-lib-row')){ mpLibDurToken++; mpLibLoadDurations(tracks, mpLibDurToken); }
    npxMountIn(body);
    mpLibMiniSync();
}

// ---- Edit: a song's name / artist / cover, or an album's name / cover (opened from the ⋯ buttons in the Music list) ----
function mpEdCan(t){ return !!loggedInTeam && (harfsIsAdmin || loggedInTeam === 'Bayern' || (t.uploader && t.uploader === loggedInTeam)); }
let mpEdMode = { kind:'song', id:'' }, mpEdCoverFile = null, mpEdCoverUrl = '';
function mpEdOpen(kind, id){
    if(!loggedInTeam || !harfsSessionToken){ showToast(GH_LOGIN_MSG, 'info', 2400); return; }
    mpApplyStaticLabels();
    mpEdMode = { kind, id }; mpEdCoverFile = null; if(mpEdCoverUrl){ try{ URL.revokeObjectURL(mpEdCoverUrl); }catch(e){} mpEdCoverUrl = ''; }
    const ov = document.getElementById('music-edit-modal'); if(!ov) return;
    const h = document.getElementById('mp-ed-heading'); if(h) h.innerHTML = '<i class="fas fa-pen"></i> ' + escapeHtml(mpLibT(kind === 'album' ? 'editAlbum' : 'editHead').replace(/songs$/i, 'song'));
    document.getElementById('mp-ed-song-field').hidden = true;
    document.getElementById('mp-ed-artist-field').hidden = kind === 'album';
    { const tr = kind === 'song' ? mpGetEnrichedTracks().find(x => x.file === id) : null; const dl = document.getElementById('mp-ed-del'); if(dl){ dl.hidden = !(tr && !tr.noDel && (harfsIsAdmin || loggedInTeam === 'Bayern' || (tr.uploader && tr.uploader === loggedInTeam))); } }
    const sel = document.getElementById('mp-ed-song');
    if(kind === 'song'){ sel.innerHTML = `<option value="${escapeHtml(id)}"></option>`; sel.value = id; }
    mpEdFill();
    clearTimeout(ov._ct); ov.classList.remove('closing'); ov.hidden = false; void ov.offsetWidth; ov.classList.add('open');
}
function closeMusicEditModal(){
    const ov = document.getElementById('music-edit-modal'); if(!ov || ov.hidden) return;
    ov.classList.add('closing'); clearTimeout(ov._ct);
    ov._ct = setTimeout(() => { ov.classList.remove('open', 'closing'); ov.hidden = true; }, 260);
}
function mpEdDelete(){
    if(mpEdMode.kind !== 'song') return;
    const f = mpEdMode.id; closeMusicEditModal();
    setTimeout(() => mpDeleteTrack(f), 280);
}
function mpEdThumb(url){
    const th = document.getElementById('mp-ed-cover-thumb'); if(!th) return;
    th.style.backgroundImage = url ? `url('${String(url).replace(/'/g, '%27')}')` : ''; th.classList.toggle('has', !!url);
    const b = document.getElementById('mp-ed-cover-btn'); if(b) b.textContent = mpEdCoverFile ? mpLibT('editCoverPicked') : mpLibT('editCoverBtn');
}
function mpEdFill(){
    const ti = document.getElementById('mp-ed-title'), ar = document.getElementById('mp-ed-artist');
    if(mpEdMode.kind === 'album'){
        const al = mpEdMode.id === MP_MENU_ALBUM.id ? MP_MENU_ALBUM : BENYAMIN_ALBUMS.find(x => x.id === mpEdMode.id);
        if(ti) ti.value = al ? mpAlbumName(al) : ''; mpEdThumb(mpAlbumCoverUrl(mpEdMode.id));
    } else {
        const t = mpGetEnrichedTracks().find(x => x.file === mpEdMode.id);
        if(ti) ti.value = t ? t.title : ''; if(ar) ar.value = t && t.artistSet ? t.artist : ''; mpEdThumb(t ? t.cover : '');
    }
}
function mpEdPickCover(){
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = () => { const f = inp.files && inp.files[0]; if(!f) return; if(mpEdCoverUrl){ try{ URL.revokeObjectURL(mpEdCoverUrl); }catch(e){} } mpEdCoverFile = f; mpEdCoverUrl = URL.createObjectURL(f); mpEdThumb(mpEdCoverUrl); };
    inp.click();
}
async function mpEdSave(){
    const { kind, id } = mpEdMode; if(!id) return;
    const title = (document.getElementById('mp-ed-title')?.value || '').trim(), artist = (document.getElementById('mp-ed-artist')?.value || '').trim();
    if(!title){ document.getElementById('mp-ed-title')?.focus(); return; }
    const btn = document.getElementById('mp-ed-save'); if(btn) btn.disabled = true;
    try{
        if(!musicMeta || typeof musicMeta !== 'object') musicMeta = { v:1, tracks:{} };
        if(!musicMeta.tracks) musicMeta.tracks = {}; if(!musicMeta.albums) musicMeta.albums = {};
        const cover = mpEdCoverFile ? await mpUploadCoverFile(mpEdCoverFile, kind === 'album' ? id : 'song') : '';
        if(kind === 'album'){
            const m = musicMeta.albums[id] || (musicMeta.albums[id] = {}); m.name = title;
            if(cover){ m.cover = cover; m.ts = Date.now(); }
        } else {
            const m = musicMeta.tracks[id] || (musicMeta.tracks[id] = {}); m.title = title; m.artist = artist;
            if(cover){ m.cover = cover; m.coverTs = Date.now(); delete m.noAlbumCover; }
        }
        const ok = await saveMusicMetaToGitHub((kind === 'album' ? 'Edit album: ' : 'Edit song: ') + id);
        if(ok === false) throw new Error('save');
        showToast(mpLibT('editSaved'), 'success', 2000);
        renderMusicPage(); mpSyncPlayerUI(); if(typeof miniMusicSync === 'function') miniMusicSync();
        closeMusicEditModal();
    }catch(e){ showToast(mpLibT('editFail') + (e && e.message ? ' — ' + e.message : ''), 'error', 3000); }
    if(btn) btn.disabled = false;
}

// ---- the little bubble that opens from a ⋯ button ----
function mpLibPopClose(){ const p = document.getElementById('mp-lib-pop'); if(!p) return; p.classList.remove('show'); p.removeAttribute('id'); document.querySelectorAll('.pop-anchor').forEach(b => b.classList.remove('pop-anchor')); setTimeout(() => p.remove(), 220); document.removeEventListener('pointerdown', mpLibPopOutside, true); }
function mpLibPopOutside(e){ const p = document.getElementById('mp-lib-pop'); if(p && !p.contains(e.target) && !e.target.closest('.pop-anchor')) mpLibPopClose(); }
function mpLibPopOpen(btn, label, fn){
    const again = btn && btn.classList.contains('pop-anchor');   // second tap on the same dots = close
    mpLibPopClose();
    if(again) return;
    const lib = document.getElementById('mp-lib'); if(!lib || !btn) return;
    const pop = document.createElement('div'); pop.id = 'mp-lib-pop'; pop.className = 'mp-lib-pop';
    pop.innerHTML = `<button type="button"><i class="fas fa-pen"></i><span>${escapeHtml(label)}</span></button>`;
    pop.firstChild.onclick = e => { e.stopPropagation(); mpLibPopClose(); fn(); };
    lib.appendChild(pop);
    btn.classList.add('pop-anchor');
    const r = btn.getBoundingClientRect(), lr = lib.getBoundingClientRect(), pw = pop.offsetWidth || 130;
    const left = Math.max(8, Math.min(lr.width - pw - 8, r.left - lr.left));
    pop.style.left = left + 'px'; pop.style.top = Math.min(lr.height - 60, r.bottom - lr.top + 6) + 'px';
    pop.style.transformOrigin = `${Math.max(12, r.left - lr.left - left + r.width / 2)}px 0`;
    requestAnimationFrame(() => pop.classList.add('show'));
    setTimeout(() => document.addEventListener('pointerdown', mpLibPopOutside, true), 0);
    if(typeof haptic === 'function') haptic([5]);
}
function mpLibRowMenu(i, btn){ const t = mpQueue[i]; if(!t || !mpEdCan(t)) return; mpLibPopOpen(btn, mpLibT('edit'), () => mpEdOpen('song', t.file)); }
function mpLibAlbumMenu(btn){ if(mpLibView.type !== 'album' || !mpCanEditCovers()) return; mpLibPopOpen(btn, mpLibT('edit'), () => mpEdOpen('album', mpLibView.id)); }


function mpPlayFromQueue(idx){
    const t = mpQueue[idx];
    if(!t) return;
    // Toggle pause if tapping the currently playing track
    const activeSrc = bgMusic && bgMusic.src ? decodeURIComponent(bgMusic.src) : '';
    if(activeSrc && (activeSrc === decodeURIComponent(t.src) || activeSrc.endsWith('/' + t.file))){
        mpTogglePlay();
        return;
    }
    const pIdx = PLAYLIST.findIndex(x => x.src === t.src);
    if(pIdx >= 0) currentTrackIndex = pIdx;
    backgroundMusicStarted = true;
    musicMuted = false;
    saveLastTrack(t);
    window.mpActiveTrack = t;
    playTrackWithFallback(t.src, t.title);
    mpSyncPlayerUI();
    renderMusicPage();
}

function mpPlayBenyaminAll(){
    const benAll = mpGetEnrichedTracks().filter(t => t.section === 'benyamin');
    if(!benAll.length){ openMusicUploadModal('benyamin', 'benyamin-85'); return; }
    mpQueue = benAll;
    mpPlayFromQueue(0);
}

function mpTogglePlay(){
    if(!bgMusic) return;
    if(!bgMusic.src || bgMusic.src === location.href){
        if(mpQueue.length) { mpPlayFromQueue(0); return; }
        if(PLAYLIST.length) { playTrack(currentTrackIndex || 0); return; }
        return;
    }
    if(bgMusic.paused){
        musicMuted = false;
        bgMusic.play().catch(()=>{});
    } else {
        bgMusic.pause();
    }
    mpSyncPlayerUI();
}

function mpNext(){
    if(mpQueue.length){
        const cur = mpFindCurrentInQueue();
        mpPlayFromQueue((cur + 1) % mpQueue.length);
    } else {
        playNextTrack();
    }
}

function mpPrev(){
    if(mpQueue.length){
        const cur = mpFindCurrentInQueue();
        mpPlayFromQueue((cur - 1 + mpQueue.length) % mpQueue.length);
    } else {
        playPrevTrack();
    }
}

function mpFindCurrentInQueue(){
    if(!bgMusic || !bgMusic.src) return -1;
    const cur = decodeURIComponent(bgMusic.src);
    return mpQueue.findIndex(t => cur === decodeURIComponent(t.src) || cur.endsWith('/' + t.file));
}

function mpCycleMode(){
    const order = ['shuffle','sequential','single'];
    const cur = (typeof playbackMode !== 'undefined' && playbackMode) ? playbackMode : 'shuffle';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    if(typeof playbackMode !== 'undefined') playbackMode = next;
    try{ localStorage.setItem('playbackMode', next); }catch(e){}
    mpSyncPlayerUI();
    showToast(next === 'shuffle' ? 'Shuffle' : next === 'single' ? 'Repeat One' : 'Sequential', 'info', 1400);
}

function mpToggleMute(){
    if(!bgMusic) return;
    bgMusic.muted = !bgMusic.muted;
    mpSyncPlayerUI();
}

function mpFmtTime(sec){
    if(!isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
}

function mpSyncPlayerUI(){
    const playing = !!(bgMusic && bgMusic.src && !bgMusic.paused);
    const activeFile = bgMusic && bgMusic.src ? mpExtractFilename(bgMusic.src) : '';
    const enriched = mpGetEnrichedTracks().find(t => t.file === activeFile) || window.mpActiveTrack || null;
    const title = (enriched && enriched.title) || window.nowPlayingTitle || mpT('selectSong');
    const artist = (enriched && enriched.artist) || '\u00A0';           // never empty (shows Unknown for a song), so the card keeps its height
    const badge = enriched
        ? (enriched.section === 'benyamin' ? (mpAlbumLabel(enriched.albumId) || mpT('tabBenyamin')) : (enriched.uploader ? `${mpT('uploadedBy')} ${TEAM_DISPLAY_NAMES[enriched.uploader]||enriched.uploader}` : mpT('tabCommunity')))
        : 'HARFS MUSIC';

    const tEl = document.getElementById('mp-now-title');
    if(tEl && tEl.textContent !== title){                      // a new song: the title swaps in with a small slide
        tEl.textContent = title;
        tEl.classList.remove('swap'); void tEl.offsetWidth; tEl.classList.add('swap');
    }
    const aEl = document.getElementById('mp-now-artist'); if(aEl) aEl.textContent = artist;
    
    const stage = document.getElementById('hmp-stage'); if(stage) stage.classList.toggle('playing', playing);   // drives the LED equaliser
    // a song with a cover shows its picture (whole, rounded) and the pixel effect is switched off
    const coverUrl = mpCoverOf(enriched);
    const sc = document.getElementById('mp-stage-cover');
    if(sc){
        if((sc.dataset.cu || '') !== coverUrl){                // another picture (or none): the new one pops in softly
            const had = !!sc.dataset.cu; sc.dataset.cu = coverUrl;
            if(coverUrl){ sc.style.setProperty('--cv', `url('${coverUrl}')`); if(had){ sc.classList.remove('swap'); void sc.offsetWidth; sc.classList.add('swap'); } }
            else { clearTimeout(sc._t); sc._t = setTimeout(() => { if(!sc.dataset.cu) sc.style.setProperty('--cv', 'none'); }, 700); }   // keep the old picture while it fades out
        }
    }
    if(stage){ stage.classList.toggle('has-cover', !!coverUrl); stage.classList.toggle('playing', playing && !coverUrl); }
    mpUpdateAmbient(coverUrl, playing);
    const rr = document.getElementById('mp-now-react');
    if(rr){
        const rid = (enriched && enriched.reactId && typeof reactionRowHtml === 'function') ? enriched.reactId : '';
        if(rr.dataset.rid !== rid){ rr.dataset.rid = rid; rr.innerHTML = rid ? `<div class="react-row mp-react-row mp-heart-only" id="react-row-${escapeHtml(rid)}">${reactionRowHtml(rid, true)}</div>` : ''; }
    }
    const card = document.getElementById('mp-player-card'); if(card) card.classList.toggle('is-playing', playing);
    const playBtn = document.getElementById('mp-play-btn');
    if(playBtn) playBtn.innerHTML = `<i class="fas fa-${playing?'pause':'play'}"></i>`;
    const modeBtn = document.getElementById('mp-mode-btn');
    if(modeBtn){
        const m = (typeof playbackMode !== 'undefined' && playbackMode) ? playbackMode : 'shuffle';
        modeBtn.innerHTML = m === 'single' ? '<i class="fas fa-repeat"></i><b class="mp-mode-1">1</b>' : (m === 'sequential' ? '<i class="fas fa-repeat"></i>' : '<i class="fas fa-shuffle"></i>');
    }
    const vol = document.getElementById('hmp-vol');
    if(vol && bgMusic && document.activeElement !== vol){ vol.value = Math.round((bgMusic.volume || 0) * 100); if(typeof setRangeFill === 'function') setRangeFill(vol, vol.value); mpRenderVolBadge(vol.value); }
    updateHomeMusicTile();
    if(typeof miniMusicSync === 'function') miniMusicSync();
}

function updateHomeMusicTile(){
    const playing = !!(bgMusic && bgMusic.src && !bgMusic.paused);
    const eq = document.getElementById('ov-music-eq');
    if(eq) eq.classList.toggle('playing', playing);
    const cur = bgMusic && bgMusic.src ? mpCurrentTrackInfo() : null;
    const songTitle = (cur && cur.title) || ((window.nowPlayingTitle && bgMusic && bgMusic.src) ? window.nowPlayingTitle : '');
    const titleEl = document.getElementById('ov-music-title');
    const subEl = document.getElementById('ov-music-sub');
    if(titleEl) titleEl.textContent = songTitle || mpT('title');
    if(subEl) subEl.textContent = '';   // no "Benyamin Bahadori & Community" line any more
    // while a song plays: pixel equaliser over the whole tile, the song name in a small bubble, and the album cover (if the album has one) behind it
    const ext = document.getElementById('ov-music-ext');
    const stage = document.getElementById('ov-music-stage');
    const coverUrl = mpCoverOf(cur);
    const cv = document.getElementById('ov-music-cover');
    if(cv) cv.style.setProperty('--cv', coverUrl ? `url('${coverUrl}')` : 'none');
    if(stage) stage.classList.toggle('playing', playing && !coverUrl);   // a song with a cover: the picture replaces the pixel effect
    if(ext){ ext.classList.toggle('is-playing', playing); ext.classList.toggle('has-cover', !!coverUrl); }
    const bt = document.getElementById('ov-music-bubble-t'); if(bt) bt.textContent = songTitle;
}

// ---- smooth progress: the bars follow the clock on every frame while a song plays (timeupdate only fires a few times a second) ----
let mpSeekDrag = false;       // a finger is on the Music page's seek bar
let miniSeekDrag = false;     // a finger is on the mini player's bar
let mpProgRaf = 0;
function mpProgTick(){
    mpProgRaf = 0;
    if(!bgMusic) return;
    const d = bgMusic.duration, ok = isFinite(d) && d > 0;
    if(!mpSeekDrag){
        const seek = document.getElementById('hmp-seek');
        if(seek && ok){
            const v = Math.min(100, (bgMusic.currentTime / d) * 100);
            if(Math.abs(Number(seek.value) - v) > 0.004){ seek.value = v; if(typeof setRangeFill === 'function') setRangeFill(seek, v); }
            const cur = document.getElementById('mp-time-cur'); const t = mpFmtTime(bgMusic.currentTime);
            if(cur && cur.textContent !== t) cur.textContent = t;
        }
    }
    if(typeof miniMusicProgress === 'function') miniMusicProgress();
    mpLibMiniSync();
    if(!bgMusic.paused && !document.hidden) mpProgRaf = requestAnimationFrame(mpProgTick);
}
function mpProgStart(){ if(!mpProgRaf) mpProgRaf = requestAnimationFrame(mpProgTick); }

// Wire audio progress, seek bar, volume slider & track events
if(bgMusic){
    bgMusic.addEventListener('timeupdate', ()=>{
        const seek = document.getElementById('hmp-seek');
        const cur = document.getElementById('mp-time-cur');
        const dur = document.getElementById('mp-time-dur');
        if(cur) cur.textContent = mpFmtTime(bgMusic.currentTime);
        if(dur) dur.textContent = mpFmtTime(bgMusic.duration);
        if(seek && !mpSeekDrag && isFinite(bgMusic.duration) && bgMusic.duration > 0){
            seek.value = (bgMusic.currentTime / bgMusic.duration) * 100;
            if(typeof setRangeFill === 'function') setRangeFill(seek, seek.value);
        }
    });
    ['play','playing','seeked','loadedmetadata'].forEach(ev => bgMusic.addEventListener(ev, mpProgStart));
    ['play','pause','loadstart','ended'].forEach(ev => bgMusic.addEventListener(ev, () => { mpLibMiniSync(); const ov = document.getElementById('mp-lib'); if(ov && ov.classList.contains('open') && ev !== 'loadstart') renderMusicPage(); }));
    document.addEventListener('visibilitychange', () => { if(!document.hidden) mpProgStart(); });
    ['play','pause','ended','loadedmetadata'].forEach(ev => bgMusic.addEventListener(ev, ()=>{
        mpSyncPlayerUI();
        if(document.getElementById('music-screen')?.classList.contains('active')) renderMusicPage();
    }));
}
document.addEventListener('harfs-track', mpSyncPlayerUI);
document.addEventListener('DOMContentLoaded', ()=>{
    const seek = document.getElementById('hmp-seek');
    if(seek){
        ['pointerdown','touchstart','mousedown'].forEach(ev => seek.addEventListener(ev, () => { mpSeekDrag = true; }, { passive:true }));
        ['pointerup','pointercancel','touchend','touchcancel','mouseup','change','blur'].forEach(ev => seek.addEventListener(ev, () => { mpSeekDrag = false; mpProgStart(); }));
    }
    if(seek) seek.addEventListener('input', ()=>{
        if(typeof setRangeFill === 'function') setRangeFill(seek, seek.value);
        if(bgMusic && isFinite(bgMusic.duration) && bgMusic.duration > 0){
            bgMusic.currentTime = (Number(seek.value) / 100) * bgMusic.duration;
        }
    });
    const vol = document.getElementById('hmp-vol');
    if(vol) vol.addEventListener('input', ()=>{
        const v = Math.max(0, Math.min(1, Number(vol.value) / 100));
        if(bgMusic){ bgMusic.volume = v; bgMusic.muted = false; }
        try{ localStorage.setItem('musicVolume', String(v)); }catch(e){}
        if(typeof setRangeFill === 'function') setRangeFill(vol, vol.value);
        mpRenderVolBadge(vol.value);
    });
    // the app's page-swipe listens higher up — keep slider drags from changing pages
    const pc = document.getElementById('mp-player-card');
    if(pc) ['touchstart','touchend'].forEach(ev => pc.addEventListener(ev, e => e.stopPropagation(), { passive:true }));
    updateHomeMusicTile();
});

// ---- Upload Modal (single OR multi-file batch album upload for any logged-in user) ----
function openMusicUploadModal(defaultSection, defaultAlbum){
    if(!loggedInTeam || !harfsSessionToken){
        showToast(GH_LOGIN_MSG, 'info', 2400);
        return;
    }
    mpApplyStaticLabels();
    mpUploadPickedFiles = [];
    const fIn = document.getElementById('mp-up-file'); if(fIn) fIn.value = '';
    const fLbl = document.getElementById('mp-up-file-label'); if(fLbl) fLbl.textContent = mpT('upFile');
    const qEl = document.getElementById('mp-up-queue'); if(qEl){ qEl.style.display = 'none'; qEl.innerHTML = ''; }
    const tWrap = document.getElementById('mp-up-title-wrap'); if(tWrap) tWrap.style.display = '';
    const tIn = document.getElementById('mp-up-title'); if(tIn) tIn.value = '';
    const sec = document.getElementById('mp-up-section');
    if(sec) sec.value = defaultSection || (mpSelectedAlbum === 'community' ? 'community' : 'benyamin');
    const alb = document.getElementById('mp-up-album');
    if(alb && defaultAlbum) alb.value = defaultAlbum;
    const aIn = document.getElementById('mp-up-artist');
    if(aIn) aIn.value = mpUpDefaultArtist();
    const prog = document.getElementById('mp-up-prog'); if(prog) prog.style.display = 'none';
    mpUpResetCover();
    mpOnUploadSectionChange();
    mpCvFill();
    const drop = document.querySelector('#music-upload-modal .mp-file-drop'); if(drop) drop.classList.remove('has-file');
    const ov = document.getElementById('music-upload-modal');
    if(ov){ clearTimeout(ov._ct); ov.classList.remove('closing'); ov.hidden = false; ov.classList.add('open'); }
}
function closeMusicUploadModal(){
    const ov = document.getElementById('music-upload-modal');
    if(!ov || ov.hidden) return;
    ov.classList.add('closing');                                    // plays the closing animation, then hides
    clearTimeout(ov._ct);
    ov._ct = setTimeout(() => { ov.classList.remove('open', 'closing'); ov.hidden = true; }, 260);
}
// the artist that goes with the chosen album: Benyamin's albums -> Benyamin, every other album (Rayman Legends…) -> empty
function mpUpDefaultArtist(){
    const sec = document.getElementById('mp-up-section')?.value || 'benyamin';
    const alb = document.getElementById('mp-up-album')?.value || '';
    return (sec === 'benyamin' && /^benyamin/.test(alb)) ? (mpLang()==='fa' ? 'بنیامین بهادری' : 'Benyamin Bahadori') : '';
}
let mpUpArtistAuto = '';   // the artist the form filled in by itself (so a changed album can replace it, but never a typed name)
function mpUpAutoArtist(){
    const aIn = document.getElementById('mp-up-artist'); if(!aIn) return;
    const cur = aIn.value.trim();
    if(!cur || cur === mpUpArtistAuto){ aIn.value = mpUpDefaultArtist(); }
    mpUpArtistAuto = aIn.value.trim();
}
function mpOnUploadSectionChange(){
    const sec = document.getElementById('mp-up-section')?.value || 'benyamin';
    const wrap = document.getElementById('mp-up-album-wrap');
    if(wrap) wrap.style.display = sec === 'benyamin' ? '' : 'none';
    mpUpAutoArtist();
    mpUpRefreshCoverUI();
}
function mpOnUploadAlbumChange(){ mpUpAutoArtist(); mpUpRefreshCoverUI(); }

// ---- cover of the new song(s) ----
let mpUpUseAlbum = true;        // "use the album cover for this song?"
let mpUpCoverFile = null;       // a picture picked for the new song(s)
let mpUpCoverUrl = '';
function mpUpAlbumHasCover(){
    const sec = document.getElementById('mp-up-section')?.value || 'benyamin';
    const alb = document.getElementById('mp-up-album')?.value || '';
    return sec === 'benyamin' && !!alb && !!mpAlbumCoverUrl(alb);
}
function mpUpResetCover(){
    mpUpUseAlbum = true; mpUpCoverFile = null;
    if(mpUpCoverUrl){ try{ URL.revokeObjectURL(mpUpCoverUrl); }catch(e){} mpUpCoverUrl = ''; }
    mpUpRefreshCoverUI();
}
function mpUpRefreshCoverUI(){
    const yn = document.getElementById('mp-up-yn'), pick = document.getElementById('mp-up-cover-pick'); if(!yn || !pick) return;
    const hasAlbum = mpUpAlbumHasCover();
    yn.hidden = !hasAlbum;
    const showPick = !hasAlbum || !mpUpUseAlbum;                 // an album without a cover, or "No": the cover button is there
    pick.hidden = !showPick;
    const seg = document.getElementById('mp-up-yn-seg');
    if(seg){ seg.style.setProperty('--si', mpUpUseAlbum ? 0 : 1); seg.querySelectorAll('button').forEach(b => b.classList.toggle('active', (b.dataset.v === 'yes') === mpUpUseAlbum)); }
    const th = document.getElementById('mp-up-cover-thumb');
    if(th){ th.style.backgroundImage = mpUpCoverUrl ? `url('${mpUpCoverUrl}')` : ''; th.classList.toggle('has', !!mpUpCoverUrl); }
    const lb = document.getElementById('mp-up-cover-btn-lbl'); if(lb) lb.textContent = mpUpCoverUrl ? mpT('upCoverPicked') : mpT('upPickCover');
}
function mpUpSetUseAlbum(v){
    mpUpUseAlbum = !!v;
    if(typeof haptic === 'function') haptic([6]);
    mpUpRefreshCoverUI();
}
function mpUpPickCover(){
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = () => {
        const f = inp.files && inp.files[0]; if(!f) return;
        if(mpUpCoverUrl){ try{ URL.revokeObjectURL(mpUpCoverUrl); }catch(e){} }
        mpUpCoverFile = f; mpUpCoverUrl = URL.createObjectURL(f);
        mpUpRefreshCoverUI();
    };
    inp.click();
}

// ---- "Change covers": the cover of an existing album / song ----
function mpCvFill(){
    const box = document.getElementById('mp-cv-manage'); if(!box) return;
    const ok = mpCanEditCovers();
    box.hidden = !ok; if(!ok) return;
    const l = mpLang();
    const aSel = document.getElementById('mp-cv-album'), sSel = document.getElementById('mp-cv-song');
    if(aSel){ const keep = aSel.value; aSel.innerHTML = BENYAMIN_ALBUMS.map(al => `<option value="${al.id}">${escapeHtml(l === 'fa' ? al.fa : (l === 'es' ? al.es : al.en))}</option>`).join(''); if(keep) aSel.value = keep; }
    if(sSel){
        const keep = sSel.value, list = mpGetEnrichedTracks();
        sSel.innerHTML = list.length ? list.map(t => `<option value="${escapeHtml(t.file)}">${escapeHtml(t.title)}</option>`).join('') : `<option value="">${escapeHtml(mpT('cvNoSongs'))}</option>`;
        if(keep && list.some(t => t.file === keep)) sSel.value = keep;
    }
    mpCvRefresh();
}
function mpCvRefresh(){
    const aSel = document.getElementById('mp-cv-album'), sSel = document.getElementById('mp-cv-song');
    const at = document.getElementById('mp-cv-album-thumb'), st = document.getElementById('mp-cv-song-thumb');
    const au = aSel && aSel.value ? mpAlbumCoverUrl(aSel.value) : '';
    if(at){ at.style.backgroundImage = au ? `url('${au}')` : ''; at.classList.toggle('has', !!au); }
    let su = '';
    if(sSel && sSel.value){ const t = mpGetEnrichedTracks().find(x => x.file === sSel.value); su = t ? t.cover : ''; }
    if(st){ st.style.backgroundImage = su ? `url('${su}')` : ''; st.classList.toggle('has', !!su); }
}
function mpCvChangeAlbum(){ const v = document.getElementById('mp-cv-album')?.value; if(v) mpPickAlbumCover(v); }
function mpCvChangeSong(){ const v = document.getElementById('mp-cv-song')?.value; if(v) mpPickTrackCover(v, mpCvRefresh); }
function mpRenderUploadQueue(statuses){
    const qEl = document.getElementById('mp-up-queue');
    if(!qEl) return;
    if(mpUploadPickedFiles.length <= 1){ qEl.style.display = 'none'; qEl.innerHTML = ''; return; }
    qEl.style.display = 'flex';
    qEl.innerHTML = mpUploadPickedFiles.map((f, i)=>{
        const st = (statuses && statuses[i]) || '⏳';
        const sz = typeof formatBytes==='function' ? formatBytes(f.size) : Math.round(f.size/1024)+' KB';
        return `<div class="mp-uq-row"><span class="mp-uq-st" id="mp-uq-st-${i}">${st}</span><span class="mp-uq-name" dir="auto">${escapeHtml(filenameToTitle(f.name))}</span><span class="mp-uq-sz">${sz}</span></div>`;
    }).join('');
}
function mpOnUploadFilePicked(input){
    const picked = Array.from(input.files || []);
    if(!picked.length) return;
    const valid = picked.filter(f => AUDIO_EXTENSIONS.some(ext => f.name.toLowerCase().endsWith(ext)));
    const skipped = picked.length - valid.length;
    if(!valid.length){
        showToast('No supported audio files selected', 'error', 2600);
        input.value = '';
        return;
    }
    if(skipped > 0) showToast(`${skipped} unsupported file(s) skipped`, 'info', 2200);
    mpUploadPickedFiles = valid;
    const drop = document.querySelector('#music-upload-modal .mp-file-drop');
    if(drop){ drop.classList.remove('has-file'); void drop.offsetWidth; drop.classList.add('has-file'); }
    const fLbl = document.getElementById('mp-up-file-label');
    const tWrap = document.getElementById('mp-up-title-wrap');
    const tIn = document.getElementById('mp-up-title');
    if(valid.length === 1){
        const f = valid[0];
        if(fLbl) fLbl.textContent = `${f.name} (${typeof formatBytes==='function' ? formatBytes(f.size) : Math.round(f.size/1024)+' KB'})`;
        if(tWrap) tWrap.style.display = '';
        if(tIn) tIn.value = filenameToTitle(f.name);
    } else {
        const totalBytes = valid.reduce((a, f) => a + (f.size || 0), 0);
        const totalStr = typeof formatBytes==='function' ? formatBytes(totalBytes) : Math.round(totalBytes/1024)+' KB';
        if(fLbl) fLbl.textContent = mpLang()==='fa'
            ? `${valid.length} آهنگ انتخاب شد (${totalStr})`
            : `${valid.length} songs selected (${totalStr})`;
        if(tWrap) tWrap.style.display = 'none';
        if(tIn) tIn.value = '';
    }
    mpRenderUploadQueue();
}
async function mpSubmitUpload(){
    if(!mpUploadPickedFiles.length){ showToast('Choose at least one audio file first', 'info', 2200); return; }
    const token = ghAuthHeader();
    if(!token){ showToast(GH_LOGIN_MSG, 'error', 2400); return; }
    const section = document.getElementById('mp-up-section')?.value || 'community';
    const albumId = section === 'benyamin' ? (document.getElementById('mp-up-album')?.value || 'benyamin-singles') : null;
    const isBenAlbum = section === 'benyamin' && /^benyamin/.test(albumId || '');
    const artist = (document.getElementById('mp-up-artist')?.value || '').trim() || (isBenAlbum ? 'بنیامین بهادری' : '');
    const albumHadCover = mpUpAlbumHasCover();
    const customSingleTitle = (document.getElementById('mp-up-title')?.value || '').trim();
    const existingNames = new Set((PLAYLIST || []).map(t => mpExtractFilename(t.src)));

    const btn = document.getElementById('mp-up-submit');
    const prog = document.getElementById('mp-up-prog');
    const fill = document.getElementById('mp-up-prog-fill');
    const pctEl = document.getElementById('mp-up-prog-pct');
    const txtEl = document.getElementById('mp-up-prog-txt');
    if(btn){ btn.disabled = true; btn.classList.add('busy'); }
    if(prog) prog.style.display = 'block';
    if(fill) fill.style.width = '0%';
    if(pctEl) pctEl.textContent = '0%';

    const total = mpUploadPickedFiles.length;
    let uploadedCount = 0, failedCount = 0, lastErr = '';
    if(!musicMeta || !musicMeta.tracks) musicMeta = { v:1, tracks:{} };

    // a picture picked for the new song(s) goes up once, before the songs
    let coverName = '';
    if(mpUpCoverFile && (!albumHadCover || !mpUpUseAlbum)){
        try{ if(txtEl) txtEl.textContent = mpLang()==='fa' ? 'در حال آپلود کاور...' : 'Uploading cover...'; coverName = await mpUploadCoverFile(mpUpCoverFile, 'song'); }
        catch(err){ showToast(mpT('coverFail') + (err && err.message ? ' — ' + err.message : ''), 'error', 3000); }
    }
    const noAlbumCover = albumHadCover && !mpUpUseAlbum;     // "No" was chosen: this song does not borrow the album's picture

    try{
        for(let i = 0; i < total; i++){
            const file = mpUploadPickedFiles[i];
            const title = (total === 1 && customSingleTitle) ? customSingleTitle : filenameToTitle(file.name);
            const extMatch = file.name.match(/\.[^/.]+$/);
            const ext = extMatch ? extMatch[0].toLowerCase() : '.mp3';
            const safeBase = title.replace(/[\\/:*?"<>|#%]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70) || ('track_' + Date.now());
            const prefix = isBenAlbum ? 'Benyamin - ' : '';
            let finalName = (prefix && !/^benyamin|بنیامین/i.test(safeBase) ? prefix : '') + safeBase + ext;
            if(existingNames.has(finalName)) finalName = finalName.replace(ext, ` (${Date.now().toString().slice(-4)}_${i+1})${ext}`);
            existingNames.add(finalName);

            const stEl = document.getElementById(`mp-uq-st-${i}`);
            if(stEl) stEl.textContent = '⬆️';
            if(txtEl) txtEl.textContent = total > 1 ? `${mpT('uploading')} (${i+1}/${total})` : mpT('uploading');

            try{
                const base64 = await fileToBase64(file);
                const ok = await uploadMusicFile(finalName, base64, frac => {
                    const overall = Math.round(((i + frac) / total) * 100);
                    if(fill) fill.style.width = overall + '%';
                    if(pctEl) pctEl.textContent = overall + '%';
                });
                if(ok){
                    uploadedCount++;
                    if(stEl) stEl.textContent = '✅';
                    musicMeta.tracks[finalName] = { title, artist, section, albumId, uploader: loggedInTeam, ts: Date.now() + i };
                    if(coverName){ musicMeta.tracks[finalName].cover = coverName; musicMeta.tracks[finalName].coverTs = Date.now(); }
                    else if(noAlbumCover){ musicMeta.tracks[finalName].noAlbumCover = true; }
                    const newSrc = MUSIC_RAW_BASE + encodeURIComponent(finalName);
                    if(!PLAYLIST.some(x => x.src === newSrc)) PLAYLIST.push({ title, src: newSrc });
                } else {
                    failedCount++;
                    lastErr = lastSaveFileError || 'Upload failed';
                    if(stEl) stEl.textContent = '❌';
                    if(/403|forbidden|permission/i.test(lastErr)) break;
                }
            }catch(err){
                failedCount++;
                lastErr = err.message || 'error';
                if(stEl) stEl.textContent = '❌';
            }
        }

        if(uploadedCount > 0){
            if(txtEl) txtEl.textContent = mpLang()==='fa' ? 'در حال ثبت لیست آلبوم...' : 'Saving album metadata...';
            await saveMusicMetaToGitHub(total > 1 ? `Batch upload ${uploadedCount} tracks` : 'Add music metadata');
            await idbSet('playlist', 'v', PLAYLIST);
            const okMsg = mpLang()==='fa'
                ? (failedCount ? `${uploadedCount} آهنگ آپلود شد (${failedCount} ناموفق)` : `${uploadedCount} آهنگ با موفقیت آپلود شد!`)
                : (failedCount ? `${uploadedCount} uploaded (${failedCount} failed)` : `${uploadedCount} song(s) uploaded!`);
            showToast(okMsg, failedCount ? 'info' : 'success', 2800);
            closeMusicUploadModal();
            mpStageAnim = true;
            mpSelectedAlbum = albumId || 'community';
            mpLibView = isBenAlbum || section === 'benyamin' ? { type:'album', id: albumId } : { type:'home', id:'' };   // the Music list (if open) shows where the new songs went
            mpRevealList = true; mpAnimNext = true;
            renderMusicPage();
        } else {
            if(/403|forbidden|permission/i.test(lastErr)){
                showToast('Upload blocked by Worker permissions — allow music/ writes for signed-in users', 'error', 4200);
            } else {
                showToast('Upload failed: ' + (lastErr || 'unknown error'), 'error', 3400);
            }
        }
    }finally{
        if(btn){ btn.disabled = false; btn.classList.remove('busy'); }
    }
}

async function mpDeleteTrack(filename){
    const okConfirm = await showConfirm({
        icon:'🗑️', title: filenameToTitle(filename),
        message: mpT('delConfirm'), okLabel:'Delete', okColor:'red'
    });
    if(!okConfirm) return;
    try{
        const token = ghAuthHeader();
        const res = await fetch(ghProxyUrl(MUSIC_API_URL + '&_t=' + Date.now()), token ? { headers:{ Authorization: token } } : {});
        const items = res.ok ? await res.json() : [];
        const match = (Array.isArray(items) ? items : []).find(it => it.name === filename);
        if(!match || !match.sha){ showToast('Track file not found on GitHub', 'error', 2400); return; }
        const ok = await deleteMusicFile(filename, match.sha);
        if(!ok){ showToast('Delete failed: ' + (lastSaveFileError || 'error'), 'error', 3000); return; }
        if(musicMeta && musicMeta.tracks && musicMeta.tracks[filename]){
            delete musicMeta.tracks[filename];
            await saveMusicMetaToGitHub('Remove music metadata: ' + filename);
        }
        PLAYLIST = PLAYLIST.filter(t => mpExtractFilename(t.src) !== filename);
        await idbSet('playlist', 'v', PLAYLIST);
        showToast('Song deleted', 'success', 2000);
        renderMusicPage();
    }catch(e){
        showToast('Delete failed', 'error', 2400);
    }
}


// ============================================================
// Mini music player dock (HARFS Music beta).
// It lives at the bottom, just above the Home / Season / Profile bar, and is there by default while HARFS Music is on.
//   * pull it UP  -> it grows to the whole screen and opens the Music page (tapping the cover square does the same)
//   * tiny button at its top-right -> it tucks away under the bar
//   * tiny button at the bar's top-right -> it comes back
// ============================================================
// Where the mini player lives: 'bottom' = a tab growing out of the bottom bar, 'top' = a CD beside the HARFS bubble. Saved on this device.
let miniPos = 'top';   // default: the CD beside the HARFS bubble
try{ miniPos = localStorage.getItem('miniPos') === 'bottom' ? 'bottom' : 'top'; }catch(e){}
document.body.classList.toggle('hmini-top', miniPos === 'top');
// Player colours: 'cover' = the glow / frame follow the album cover, 'team' = always the team colour.
let musicColorMode = 'team';   // default: the glow follows the theme colour ('cover' = follows the album cover)
try{ musicColorMode = localStorage.getItem('musicColors') === 'cover' ? 'cover' : 'team'; }catch(e){}
const MPS_TXT = {
    en:{ title:'Personalize', direct:'Direct to music section', directHint:'Tap the CD to open the music player right away — no mini player', pos:'Mini player', bottom:'Bottom bar', top:'Top (CD)', hint:'A tab on the bottom bar, or a CD beside the HARFS bubble at the top', hintTop:'The mini player is a CD beside the HARFS bubble at the top', col:'Player colours', cover:'Album cover', team:'Theme colour' },
    fa:{ title:'شخصی‌سازی', direct:'مستقیم به بخش موزیک', directHint:'با زدن روی سی‌دی مستقیم وارد پلیر موزیک می‌شوی — مینی پلیر نمی‌آید', pos:'مینی پلیر', bottom:'نوار پایین', top:'بالا (سی‌دی)', hint:'یک زائده روی نوار پایین، یا یک سی‌دی کنار حباب حرفس در بالا', hintTop:'مینی پلیر یک سی‌دی کنار حباب حرفس در بالاست', col:'رنگ پلیر', cover:'کاور آلبوم', team:'تم کالر' },
    es:{ title:'Personalizar', direct:'Directo a la sección de música', directHint:'Toca el CD para abrir el reproductor al instante — sin mini reproductor', pos:'Mini reproductor', bottom:'Barra inferior', top:'Arriba (CD)', hint:'Una pestaña en la barra inferior, o un CD junto a la burbuja HARFS arriba', hintTop:'El mini reproductor es un CD junto a la burbuja HARFS arriba', col:'Colores del reproductor', cover:'Portada', team:'Color del tema' }
};
function syncMusicPersonalizeUI(){
    const L = MPS_TXT[(typeof mpLang === 'function' ? mpLang() : 'en')] || MPS_TXT.en;
    const set = (id, k) => { const el = document.getElementById(id); if(el) el.textContent = L[k]; };
    set('mp-pers-title','title'); set('mps-pos-lbl','pos'); set('mps-pos-bottom','bottom'); set('mps-pos-top','top');
    const floating = document.body.classList.contains('beta-nav');      // floating header: no bottom bar, so only the CD is offered
    const hintEl = document.getElementById('mps-pos-hint'); if(hintEl) hintEl.textContent = floating ? L.hintTop : L.hint;
    set('mps-direct-lbl','direct'); set('mps-direct-hint','directHint');
    { const sw = document.getElementById('mps-direct-sw'); if(sw){ sw.classList.toggle('on', miniDirect); sw.setAttribute('aria-checked', miniDirect ? 'true' : 'false'); } }
    set('mps-col-lbl','col'); set('mps-col-cover','cover'); set('mps-col-team','team');
    const seg = (id, val, order) => {
        const el = document.getElementById(id); if(!el) return;
        el.style.setProperty('--si', String(order.indexOf(val)));
        el.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.v === val));
    };
    seg('mps-pos-seg', floating ? 'top' : miniPos, floating ? ['top'] : ['bottom','top']);
    seg('mps-col-seg', musicColorMode, ['cover','team']);
    const g = document.getElementById('mp-pers-title'); if(g) g.textContent = L.title;
}
function mpSetMiniPos(v){
    v = v === 'top' ? 'top' : 'bottom'; if(v === miniPos) return;
    if(v === 'bottom' && document.body.classList.contains('beta-nav')) return;   // floating header: there is no bottom bar
    if(typeof haptic === 'function') haptic([8]);
    miniPos = v; try{ localStorage.setItem('miniPos', v); }catch(e){}
    document.body.classList.toggle('hmini-top', v === 'top');
    syncMusicPersonalizeUI(); miniMusicRefresh();
    const pill = document.getElementById('ap-music-current'); if(pill) pill.textContent = v === 'top' ? 'CD' : '';
}
function mpSetColorMode(v){
    v = v === 'team' ? 'team' : 'cover'; if(v === musicColorMode) return;
    if(typeof haptic === 'function') haptic([8]);
    musicColorMode = v; try{ localStorage.setItem('musicColors', v); }catch(e){}
    syncMusicPersonalizeUI();
    const amb = document.getElementById('mp-ambient'); if(amb) amb.dataset.url = '\u0000';   // force the colours to be worked out again
    mpSyncPlayerUI();
}
function mpMenuPersonalize(){ mpCloseMenu(); if(typeof openMusicSheet === 'function') openMusicSheet(); }
let miniHidden = true;   // closed by default at every launch: only its little tab shows (opening it is remembered for this session only)
try{ miniHidden = sessionStorage.getItem('miniOpenS') !== '1'; localStorage.removeItem('miniOpen'); }catch(e){}
// Chat has its own full-height layout: the dock never opens there (it would squeeze the chat and leave an empty gap), the tab is shown instead
function miniMusicInChat(){ return ['chat-screen','ai-chat-screen'].some(id => document.getElementById(id)?.classList.contains('active')); }
// The next song: the record speeds up for a few turns and the old cover melts into the new one (both sides of the CD).
let cdSong = null;
function cdTrackChange(title, url, hasSong){
    const changed = hasSong && cdSong !== null && title !== cdSong;
    if(hasSong) cdSong = title;
    const calm = document.body.classList.contains('perf-no-anim') || document.body.classList.contains('lite-mode')
        || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    ['hmini-cd-disc','isl-cd-disc'].forEach(id => {
        const d = document.getElementById(id); if(!d) return;
        const cv = url ? `url('${url}')` : 'none', old = d._cv;
        const spin = changed && !calm && !!d.animate;
        // the old face stays on top for a moment and fades away while the record is at full speed
        if(!calm && d.animate && old !== undefined && old !== cv){
            d.parentNode.querySelectorAll('.cd-ghost').forEach(g => g.remove());
            const g = d.cloneNode(false); g.removeAttribute('id'); g.classList.add('cd-ghost');
            g.style.setProperty('--cv', old); g.style.transform = getComputedStyle(d).transform;
            d.after(g);
            g.animate([{ opacity:1, rotate:'0deg' }, { opacity:1, rotate:'300deg', offset:.3 }, { opacity:0, rotate:'900deg' }],
                      { duration:1500, easing:'cubic-bezier(.45,0,.25,1)', fill:'forwards' }).onfinish = () => g.remove();
        }
        d._cv = cv; d.style.setProperty('--cv', cv);
        if(spin) d.animate([{ rotate:'0deg' }, { rotate:'1440deg' }], { duration:2200, easing:'cubic-bezier(.45,0,.2,1)' });
    });
}
function miniMusicEl(){ return document.getElementById('hmini'); }
// A record that keeps turning smoothly: one endless animation that is never restarted; starting / stopping just eases its speed up / down (no jump, no glitch).
function miniSpin(el, on){
    if(!el || !el.animate) return;
    if(document.body.classList.contains('perf-no-anim') || document.body.classList.contains('lite-mode')){ if(el._spin) el._spin.pause(); return; }
    if(!el._spin){ el._spin = el.animate([{ transform:'rotate(0deg)' }, { transform:'rotate(360deg)' }], { duration: +(el.dataset.dur || 4200), iterations: Infinity, easing:'linear' }); el._spin.pause(); el._rate = 0; }
    el._target = on ? 1 : 0;
    if(el._ramp || el._rate === el._target) return;
    const step = () => {
        const a = el._spin; el._rate += (el._target - el._rate) * 0.07;
        if(Math.abs(el._target - el._rate) < 0.01) el._rate = el._target;
        if(el._rate > 0){ if(a.playState !== 'running') a.play(); a.playbackRate = el._rate; } else a.pause();
        if(el._rate === el._target){ el._ramp = 0; return; }
        el._ramp = requestAnimationFrame(step);
    };
    el._ramp = requestAnimationFrame(step);
}
function miniMusicWanted(){
    if(typeof musicPanelEnabled === 'undefined' || !musicPanelEnabled) return false;
    if(typeof loggedInTeam === 'undefined' || !loggedInTeam) return false;
    const nav = document.getElementById('bottom-navigation');
    if(!nav || !nav.classList.contains('active')) return false;                      // screens without the bar (chat, game, login...) have no dock either
    if(document.getElementById('music-screen')?.classList.contains('active')) return false;   // the full player is already on screen
    return true;
}
// The header bubble settles after start-up (size / position animate), so the CD is placed again whenever it moves, and for the first seconds on a timer.
(function watchHeaderForCd(){
    let raf = 0; const again = () => { if(raf) return; raf = requestAnimationFrame(() => { raf = 0; if(miniPos === 'top') miniMusicPlace(); if(typeof betaNavPlace === 'function') betaNavPlace(); }); };
    const start = () => {
        const hd = document.getElementById('hero-logo-container'); if(!hd) return;
        try{ new ResizeObserver(again).observe(hd); }catch(e){}
        try{ new MutationObserver(again).observe(hd, { attributes:true, attributeFilter:['class','style'] }); }catch(e){}
        hd.addEventListener('transitionend', again); hd.addEventListener('animationend', again);
        window.addEventListener('resize', again);
        let n = 0; const t = setInterval(() => { again(); if(++n > 70) clearInterval(t); }, 120);   // ~8 s
    };
    if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
function miniMusicPlace(){
    const m = miniMusicEl(), nav = document.getElementById('bottom-navigation'); if(!m || !nav) return;
    const host = m.parentElement || document.body, hr = host.getBoundingClientRect(), nr = nav.getBoundingClientRect();
    if(miniPos === 'top'){
        // the dock hangs below the HARFS bubble; the CD sits to its right
        const hd = document.getElementById('hero-logo-container'), hb = hd ? heroRect(hd) : null;
        const hv = (hb && hb.height) ? hb : { left: hr.left + hr.width / 2 - 100, right: hr.left + hr.width / 2 + 100, top: hr.top + 12, bottom: hr.top + 56, height: 44 };
        let dockTop = hv.bottom - hr.top + 10;
        // inside the Magazine the WEEKLY MAGAZINE bubble hangs right under HARFS: the dock goes under that bubble (it follows the bubble while it shrinks on scroll)
        if(document.body.classList.contains('mag-nav-away')){
            const tt = document.querySelector('#mag-isl .isl-title'), tr = tt ? tt.getBoundingClientRect() : null;
            if(tr && tr.height) dockTop = Math.max(dockTop, tr.bottom - hr.top + 8);
            // the bubble is still gliding out in the first moments: go straight to where it will rest instead of hopping over it
            if(window._magEnterAt && performance.now() - window._magEnterAt < 900){
                dockTop = Math.max(dockTop, hv.bottom - hr.top + 72);
                m.style.transition = 'none'; clearTimeout(m._snapT); m._snapT = setTimeout(() => { m.style.transition = ''; }, 140);
            }
        }
        m.style.setProperty('--hm-top', Math.round(dockTop) + 'px');
        const cd = document.getElementById('hmini-cd');
        if(cd){
            // while the CD is tucked away its place is set instantly (no sliding across the screen); it only glides once it is out
            if(!document.body.classList.contains('hmini-cd-on')){ cd.classList.add('cd-snap'); clearTimeout(cd._snapT); cd._snapT = setTimeout(() => cd.classList.remove('cd-snap'), 1200); }
            cd.style.setProperty('--hm-cd-left', Math.round(Math.min(hv.right - hr.left + 10, hr.width - 52)) + 'px');
            cd.style.setProperty('--hm-cd-top', Math.round(hv.top - hr.top + (hv.height - 42) / 2) + 'px');
        }
        return;
    }
    // in Season the little Season / CUP bar sits above the bottom bar: the dock glides up to sit above that one
    let bottom = hr.bottom - nr.top + 10;
    const sub = document.getElementById('season-subnav');
    if(sub && document.body.classList.contains('season-subnav-on')){
        // layout position (offsetTop), not the on-screen rect: the little bar is still sliding in when this runs
        const subTopInHost = (sub.offsetParent === host) ? sub.offsetTop : (sub.getBoundingClientRect().top - hr.top);
        bottom = Math.max(bottom, host.clientHeight - subTopInHost + 10);
    }
    m.style.setProperty('--hm-bottom', Math.max(60, Math.round(bottom)) + 'px');
    m.style.setProperty('--hm-tuck', Math.round(hr.bottom - nr.top + 24) + 'px');
    // the tab grows out from UNDER the bar's top edge: centred, and in Season it steps aside to the Profile end
    const rb = document.getElementById('hmini-restore'), wrap = document.getElementById('hmini-tabwrap');
    if(rb && wrap){
        const tight = document.body.classList.contains('season-subnav-on');
        rb.classList.toggle('compact', tight);
        const w = tight ? 82 : 134;
        const right = tight ? (hr.right - nr.right + 30) : (hr.right - (nr.left + nr.width / 2) - w / 2);
        wrap.style.setProperty('--hm-rest-right', Math.round(right) + 'px');
        wrap.style.setProperty('--hm-rest-top', Math.round(nr.top - hr.top - 34) + 'px');      // 37px tall: 34px above the bar, 3px tucked into it
    }
}
// The bar's top edge is cut away under the tab (CSS mask hole) so the tab and the bar are one piece of glass. The hole follows the tab while it slides (Season <-> elsewhere).
let _hmHoleRaf = 0, _hmHoleUntil = 0;
function miniMusicHole(){
    const nav = document.getElementById('bottom-navigation'), rb = document.getElementById('hmini-restore'); if(!nav || !rb) return;
    if(!document.body.classList.contains('hmini-hidden')){ nav.style.removeProperty('--hm-hole-h'); return; }
    const nr = nav.getBoundingClientRect(), r = rb.getBoundingClientRect();
    nav.style.setProperty('--hm-hole-x', Math.round(r.left - nr.left - 13) + 'px');
    nav.style.setProperty('--hm-hole-w', Math.round(r.width + 26) + 'px');
}
function miniMusicHoleBurst(ms){
    _hmHoleUntil = Math.max(_hmHoleUntil, performance.now() + (ms || 900));
    if(_hmHoleRaf) return;
    const tick = () => { miniMusicHole(); if(performance.now() < _hmHoleUntil) _hmHoleRaf = requestAnimationFrame(tick); else _hmHoleRaf = 0; };
    _hmHoleRaf = requestAnimationFrame(tick);
}
// Floating Header (beta): there is no bottom bar, so the mini player always lives at the top (the saved choice comes back when the beta is switched off)
function miniPosSync(){
    let want = 'top';
    if(!document.body.classList.contains('beta-nav')){ try{ want = localStorage.getItem('miniPos') === 'bottom' ? 'bottom' : 'top'; }catch(e){} }
    if(want !== miniPos){ miniPos = want; document.body.classList.toggle('hmini-top', miniPos === 'top'); }
}
// "Direct to music section" (Music settings): the CD / tab opens the Music page right away and the mini player never shows
let miniDirect = false; try{ miniDirect = localStorage.getItem('harfsMusicDirect') === '1'; }catch(e){}
function mpSetDirect(v){
    miniDirect = !!v; try{ localStorage.setItem('harfsMusicDirect', miniDirect ? '1' : '0'); }catch(e){}
    if(typeof haptic === 'function') haptic([8]);
    syncMusicPersonalizeUI(); miniMusicRefresh();
}
function mpToggleDirect(){ mpSetDirect(!miniDirect); }
function miniMusicRefresh(){
    const m = miniMusicEl(); if(!m) return;
    miniPosSync();
    const nav = document.getElementById('bottom-navigation');
    if(nav && m.parentElement !== nav.parentElement){ nav.parentElement.appendChild(m); ['hmini-tabwrap','hmini-cd'].forEach(id => { const e0 = document.getElementById(id); if(e0) nav.parentElement.appendChild(e0); }); }   // same stacking layer as the bar, so it can slide *under* it
    const want = miniMusicWanted(), show = want && !miniHidden && !miniDirect;
    if(want) miniMusicPlace();
    document.body.classList.toggle('hmini-top', miniPos === 'top');
    const tabOut = want && !show && miniPos === 'bottom';
    document.body.classList.toggle('hmini-hidden', tabOut);                       // -> the little tab that grows out of the bar
    const inMag = document.body.classList.contains('mag-nav-away');
    // the WEEKLY MAGAZINE bubble is still gliding out while the Magazine opens: keep placing the dock under it until it has settled
    clearInterval(window._hmMagT);
    if(inMag && want && miniPos === 'top'){ let n = 0; window._hmMagT = setInterval(() => { miniMusicPlace(); if(++n > 14) clearInterval(window._hmMagT); }, 90); }
    document.body.classList.toggle('hmini-cd-on', want && !show && miniPos === 'top' && !inMag);    // -> the CD beside the HARFS bubble (it tucks under the bubble inside the Magazine)
    document.body.classList.toggle('hmini-icd-on', want && !show && miniPos === 'top' && inMag);   // -> the tiny CD inside the WEEKLY MAGAZINE bubble
    if(nav){
        clearTimeout(window._hmHoleT);
        if(tabOut){ miniMusicHoleBurst(900); if(nav.style.getPropertyValue('--hm-hole-h') !== '3px') window._hmHoleT = setTimeout(() => nav.style.setProperty('--hm-hole-h','3px'), 280); }
        else nav.style.setProperty('--hm-hole-h','0px');
    }
    document.body.classList.toggle('hmini-on', show);
    document.documentElement.classList.toggle('hm-dock-b', show && miniPos === 'bottom');   // room under the page for the dock (grows smoothly)
    document.documentElement.classList.toggle('hm-dock-t', show && miniPos === 'top');      // top mode: room above the chat
    if(show){
        miniMusicPlace();
        if(!m.classList.contains('show')){ m.style.removeProperty('--hm-dy'); m.classList.add('show'); }
        m.setAttribute('aria-hidden','false');
        miniMusicSync();
    } else {
        m.classList.remove('show'); m.setAttribute('aria-hidden','true');
        miniMusicSync();
    }
}
function miniMusicHide(){ miniHidden = true; try{ sessionStorage.setItem('miniOpenS','0'); }catch(e){} if(typeof haptic === 'function') haptic([6]); miniMusicRefresh(); }
function miniMusicRestore(){ if(miniDirect){ if(typeof haptic === 'function') haptic([8]); mpSheetOpen(); return; } miniHidden = false; try{ sessionStorage.setItem('miniOpenS','1'); }catch(e){} if(typeof haptic === 'function') haptic([8]); miniMusicRefresh(); }
function miniMusicCoverUrl(){
    const cur = (bgMusic && bgMusic.src && typeof mpCurrentTrackInfo === 'function') ? mpCurrentTrackInfo() : null;
    return mpCoverOf(cur);
}
function miniMusicSync(){
    const m = miniMusicEl(); if(!m) return;
    const playing = !!(bgMusic && bgMusic.src && !bgMusic.paused);
    const cur = (bgMusic && bgMusic.src && typeof mpCurrentTrackInfo === 'function') ? mpCurrentTrackInfo() : null;
    const title = (cur && cur.title) || ((window.nowPlayingTitle && bgMusic && bgMusic.src) ? window.nowPlayingTitle : '') || mpT('selectSong');
    const t = document.getElementById('hmini-title'); if(t && t.textContent !== title) t.textContent = title;
    miniMusicOrbTitle(title);
    m.classList.toggle('playing', playing);
    const pb = document.getElementById('hmini-play'); if(pb) pb.innerHTML = `<i class="fas fa-${playing ? 'pause' : 'play'}"></i>`;
    const cv = document.getElementById('hmini-cover'), url = miniMusicCoverUrl();
    if(cv){ cv.style.setProperty('--cv', url ? `url('${url}')` : 'none'); cv.classList.toggle('has-cover', !!url); }
    // the same little pixel equaliser as everywhere else: moves while a song plays (on the dock, or on its little button while the dock is closed)
    const miniPx = (id, on) => {
        const px = document.getElementById(id); if(!px || typeof npxAttach !== 'function') return;
        if(on){ if(!px._on){ px._on = true; npxAttach(px); } }
        else { if(px._on){ px._on = false; npxDetach(px); } if(!px.firstChild){ npxAttach(px); npxDetach(px); } }
    };
    miniPx('hmini-px', playing && m.classList.contains('show'));
    const rb = document.getElementById('hmini-restore');
    if(rb){
        rb.classList.toggle('playing', playing);
        const dc = document.getElementById('hmini-rdisc'); if(dc){ dc.style.setProperty('--cv', url ? `url('${url}')` : 'none'); dc.classList.toggle('has-cover', !!url); }
        if(rb._song !== undefined && rb._song !== title){ rb.classList.remove('bump'); void rb.offsetWidth; rb.classList.add('bump'); setTimeout(() => rb.classList.remove('bump'), 520); }
        rb._song = title;
    }
    miniSpin(document.querySelector('#hmini-restore .hr-spin'), playing);
    const icd = document.getElementById('isl-cd');
    if(icd){
        icd.classList.toggle('playing', playing);
        const idd = document.getElementById('isl-cd-disc'); if(idd) miniSpin(idd, playing);
    }
    cdTrackChange(title, url, !!(bgMusic && bgMusic.src));
    const cdb = document.getElementById('hmini-cd');
    if(cdb){
        miniSpin(document.getElementById('hmini-cd-disc'), playing);
        cdb.classList.toggle('playing', playing);
        if(cdb._song !== undefined && cdb._song !== title){ cdb.classList.remove('bump'); void cdb.offsetWidth; cdb.classList.add('bump'); setTimeout(() => cdb.classList.remove('bump'), 520); }
        cdb._song = title;
    }
    miniPx('hmini-rpx', playing && document.body.classList.contains('hmini-hidden'));
    miniMusicProgress();
}
// the song name inside the round player: centred when it fits, otherwise it slides back and forth so the whole name can be read
function miniMusicOrbTitle(title){
    const el = document.getElementById('hmini-rtitle'); if(el && el.textContent !== title) el.textContent = title;
}
function miniMusicOrbTap(){
    const rb = document.getElementById('hmini-restore');
    if(rb && rb._drag && Date.now() - rb._drag < 450) return;        // that was the end of a pull-up, not a tap
    miniMusicRestore();
}
function miniMusicPaint(k){
    const f = document.getElementById('hmini-fill'); if(!f) return;
    f.style.transform = `scaleX(${k})`;
    if(f.parentElement) f.parentElement.style.setProperty('--k', k.toFixed(4));      // the little dot rides on the end of the bar
    const rf = document.getElementById('hmini-rfill'); if(rf) rf.style.transform = `scaleX(${k})`;
}
function miniMusicProgress(){
    if(!bgMusic || miniSeekDrag) return;
    const k = (isFinite(bgMusic.duration) && bgMusic.duration > 0) ? Math.min(1, bgMusic.currentTime / bgMusic.duration) : 0;
    miniMusicPaint(k);
}
// drag or tap the mini player's bar to jump to that time (the song moves when the finger lifts; the bar follows the finger meanwhile)
(function wireMiniSeek(){
    const bar = document.querySelector('#hmini .hmini-prog'); if(!bar) return;
    let id = null, rect = null, k = 0;
    const kOf = e => Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    bar.addEventListener('pointerdown', e => {
        if(!bgMusic || !isFinite(bgMusic.duration) || bgMusic.duration <= 0) return;
        e.stopPropagation();                                           // not the pill's pull-up
        id = e.pointerId; rect = bar.getBoundingClientRect(); miniSeekDrag = true; bar.classList.add('seeking');
        try{ bar.setPointerCapture(id); }catch(_){}
        k = kOf(e); miniMusicPaint(k);
        if(typeof haptic === 'function') haptic([5]);
    });
    bar.addEventListener('pointermove', e => { if(e.pointerId !== id) return; e.stopPropagation(); k = kOf(e); miniMusicPaint(k); });
    const end = (e, cancel) => {
        if(e.pointerId !== id) return; e.stopPropagation(); id = null;
        try{ bar.releasePointerCapture(e.pointerId); }catch(_){}
        if(!cancel && bgMusic && isFinite(bgMusic.duration) && bgMusic.duration > 0){ bgMusic.currentTime = k * bgMusic.duration; }
        bar._seek = Date.now();
        miniSeekDrag = false; bar.classList.remove('seeking'); mpProgStart();
    };
    bar.addEventListener('pointerup', e => end(e, false));
    bar.addEventListener('pointercancel', e => end(e, true));
    bar.addEventListener('click', e => e.stopPropagation());           // never counts as a tap on the pill (which opens the Music page)
})();
function miniMusicPlay(){ mpTogglePlay(); miniMusicSync(); }
function miniMusicNext(){ if(!mpQueue.length) renderMusicPage(); mpNext(); }
function miniMusicPrev(){ if(!mpQueue.length) renderMusicPage(); mpPrev(); }

// ------------------------------------------------------------
// The Music page is a sheet that rises from the bottom (no coloured cover first): the page you were on stays underneath, and
// closing it (arrow-down button) slides it back down from the top edge to reveal that page again.
// ------------------------------------------------------------
function mpScr(){ return document.getElementById('music-screen'); }
function mpSheetPrepare(){
    const s = mpScr(); if(!s) return false;
    if(typeof musicPanelEnabled !== 'undefined' && !musicPanelEnabled) return false;
    clearTimeout(s._ct); s._prep = true;                 // being pulled up / about to open: the tidy-up observer must leave it alone
    s.classList.remove('active','mp-closing');
    s.classList.add('mp-sheet');
    s.style.display = 'flex';
    s.style.transition = 'none';
    s.style.transform = 'translateY(100%)';
    void s.offsetWidth;
    onMusicPageEntered(true);                       // fill it in before it shows
    return true;
}
function mpSheetCommit(){
    const s = mpScr(); if(!s) return;
    s._prep = false;
    s.style.transition = ''; s.style.transform = '';
    s.classList.add('active');
    const m = miniMusicEl(); if(m){ m.style.opacity = ''; m.style.removeProperty('--hm-dy'); m.classList.remove('dragging'); }
    miniMusicRefresh();
}
function mpSheetCancel(){
    const s = mpScr(); if(!s) return;
    s._prep = false;
    s.style.transition = ''; s.style.transform = '';
    s.classList.add('mp-closing');
    clearTimeout(s._ct); s._ct = setTimeout(() => mpSheetCleanup(), 520);
    const m = miniMusicEl(); if(m){ m.style.opacity = ''; m.style.removeProperty('--hm-dy'); m.classList.remove('dragging'); }
}
function mpSheetCleanup(){
    const s = mpScr(); if(!s || s.classList.contains('active')) return;
    s.classList.remove('mp-sheet','mp-closing'); s.style.display = 'none'; s.style.transform = ''; s.style.transition = '';
}
function mpSheetOpen(){
    const s = mpScr(); if(!s || s.classList.contains('active')) return;
    if(typeof haptic === 'function') haptic([8]);
    if(!mpSheetPrepare()) return;
    requestAnimationFrame(() => requestAnimationFrame(mpSheetCommit));
}
function mpSheetClose(){
    const s = mpScr(); if(!s) return;
    if(typeof haptic === 'function') haptic([6]);
    closeMusicPlaylistPop();
    s.classList.remove('active'); s.classList.add('mp-closing');
    clearTimeout(s._ct); s._ct = setTimeout(() => { mpSheetCleanup(); miniMusicRefresh(); }, 520);
    miniMusicRefresh();                              // the dock rises again as the sheet goes down
}
function miniMusicExpand(){ mpSheetOpen(); }

// pull-up gesture on the dock AND on the round player: the Music page itself follows your finger up
(function wireMiniDrag(){
    const m = miniMusicEl(); if(!m) return;
    function wire(el, melt){
        if(!el) return;
        let y0 = 0, dy = 0, id = null, t0 = 0, prepared = false, top0 = 0;
        el.addEventListener('pointerdown', e => {
            if(document.body.classList.contains('hmini-top') && el === document.getElementById('hmini-pill')) return;
            if(e.target.closest && e.target.closest('button') && e.target.closest('button') !== el) return;     // the dock's own buttons keep their taps
            if(e.target.closest && e.target.closest('.hmini-prog')) return;                                       // the progress bar is for seeking
            id = e.pointerId; y0 = e.clientY; dy = 0; t0 = Date.now(); prepared = false;
            const host = m.parentElement || document.body;
            top0 = el.getBoundingClientRect().top - host.getBoundingClientRect().top;       // where the sheet's top edge starts: the player's top
            try{ el.setPointerCapture(id); }catch(_){}
        });
        el.addEventListener('pointermove', e => {
            if(e.pointerId !== id) return;
            dy = Math.max(0, y0 - e.clientY);                                                // pulling up = positive
            if(!prepared && dy > 6){ prepared = mpSheetPrepare(); if(!prepared){ id = null; return; } melt.classList.add('dragging'); }
            if(!prepared) return;
            const s = mpScr();
            s.style.transform = `translateY(${Math.max(0, Math.round(top0 - dy))}px)`;
            melt.style.opacity = String(Math.max(0, 1 - dy / 60));                           // the player melts away as the page rises
        });
        const finish = (e, cancelled) => {
            if(e.pointerId !== id) return; id = null;
            try{ el.releasePointerCapture(e.pointerId); }catch(_){}
            if(!prepared) return;
            prepared = false; el._drag = Date.now();
            const fast = dy > 22 && (Date.now() - t0) < 280;
            if(!cancelled && (dy > 70 || fast)){ if(typeof haptic === 'function') haptic([8]); mpSheetCommit(); }
            else mpSheetCancel();
            melt.style.opacity = ''; melt.classList.remove('dragging');
        };
        el.addEventListener('pointerup', e => finish(e, false));
        el.addEventListener('pointercancel', e => finish(e, true));
    }
    const pill = document.getElementById('hmini-pill');
    wire(pill, m);
    if(pill) pill.addEventListener('click', e => {
        const path = e.composedPath ? e.composedPath() : [e.target];
        if(path.some(n => n && n.classList && (n.classList.contains('hmini-btn') || n.classList.contains('hmini-cover')))) return;   // prev / play / next keep their own jobs (their icons are re-drawn on tap, so look at the path, not the target)
        if(pill._drag && Date.now() - pill._drag < 450) return;             // the end of a pull-up, not a tap
        if(typeof haptic === 'function') haptic([8]);
        mpSheetOpen();
    });
    const rb = document.getElementById('hmini-restore'); wire(rb, rb);
})();

(function wireMiniMusic(){
    if(bgMusic){
        bgMusic.addEventListener('timeupdate', miniMusicProgress);
        ['play','pause','ended','loadedmetadata','emptied'].forEach(ev => bgMusic.addEventListener(ev, miniMusicSync));
    }
    // the dock follows the screens: it appears when the bottom bar does and steps aside on the Music page
    const watch = () => miniMusicRefresh();
    const obs = new MutationObserver(watch);
    ['bottom-navigation','music-screen','login-screen','chat-screen','ai-chat-screen'].forEach(id => { const el = document.getElementById(id); if(el) obs.observe(el, { attributes:true, attributeFilter:['class'] }); });
    // Season's own little bar appearing / leaving moves the dock up / down
    let lastSub = document.body.classList.contains('season-subnav-on');
    new MutationObserver(() => { const v = document.body.classList.contains('season-subnav-on'); if(v !== lastSub){ lastSub = v; miniMusicRefresh(); } }).observe(document.body, { attributes:true, attributeFilter:['class'] });
    // the bottom bar's own navigation hides the Music sheet (it is a normal page-screen): tidy up after it
    const ms = document.getElementById('music-screen');
    if(ms) new MutationObserver(() => { if(!ms._prep && !ms.classList.contains('active') && ms.classList.contains('mp-sheet') && !ms.classList.contains('mp-closing')){ clearTimeout(ms._ct); ms._ct = setTimeout(() => { mpSheetCleanup(); miniMusicRefresh(); }, 480); } }).observe(ms, { attributes:true, attributeFilter:['class'] });
    window.addEventListener('resize', () => { if(miniMusicEl()?.classList.contains('show')) miniMusicPlace(); });
    document.addEventListener('DOMContentLoaded', () => setTimeout(miniMusicRefresh, 400));
    setTimeout(miniMusicRefresh, 900);
})();

// ---- Long-press a CD: turn it over (cover side <-> mirror side) ----
(function(){
    let timer = 0, x = 0, y = 0, held = false;
    // the side the CD was left on survives closing the app
    const restore = () => { try{ document.body.classList.toggle('cd-flipped', localStorage.getItem('harfs_cd_flipped') === '1'); }catch(_){} };
    if(document.body) restore(); else document.addEventListener('DOMContentLoaded', restore);
    const cancel = () => { clearTimeout(timer); timer = 0; };
    document.addEventListener('pointerdown', e => {
        cancel(); held = false;
        const cd = e.target.closest && e.target.closest('.hmini-cd, .isl-cd'); if(!cd) return;
        x = e.clientX; y = e.clientY;
        timer = setTimeout(() => {
            held = true;
            if(cd.animate) cd.animate([{ scale:'1 1' }, { scale:'0 1' }, { scale:'1 1' }], { duration:600, easing:'ease-in-out' });
            setTimeout(() => { const on = document.body.classList.toggle('cd-flipped'); try{ localStorage.setItem('harfs_cd_flipped', on ? '1' : '0'); }catch(_){} }, 300);
            if(typeof haptic === 'function') haptic([12]);
        }, 600);
    }, true);
    document.addEventListener('pointermove', e => { if(timer && Math.hypot(e.clientX - x, e.clientY - y) > 12) cancel(); }, true);
    ['pointerup','pointercancel'].forEach(n => document.addEventListener(n, cancel, true));
    // the release after a hold must not also count as a tap
    window.addEventListener('click', e => { if(held && e.target.closest('.hmini-cd, .isl-cd')){ held = false; e.stopPropagation(); e.preventDefault(); } }, true);
    document.addEventListener('contextmenu', e => { if(e.target.closest('.hmini-cd, .isl-cd')) e.preventDefault(); });
})();

// ---- Long song names: a slow, endless ticker (moves right, comes back in from the left) ----
(function(){
    const watch = (id, useParent) => {
        const el = document.getElementById(id); if(!el) return;
        const box = useParent ? el.parentElement : el;
        let last = '';
        const opts = { childList:true, characterData:true, subtree:true };
        const fit = () => {
            const text = el.textContent, w = box.clientWidth, key = text + '|' + w;
            if(!w || (key === last && (el.querySelector('.mq-t') || !box.classList.contains('mq-box')))) return;
            last = key; mo.disconnect();
            box.classList.remove('mq-box'); el.textContent = text;
            if(el.scrollWidth > w + 2){
                const s = document.createElement('span'); s.className = 'mq-t'; s.dataset.mq = text; s.textContent = text;
                el.textContent = ''; el.appendChild(s); box.classList.add('mq-box');
                const dur = (s.scrollWidth / 2) / 26;                       // about 26px per second
                s.style.animationDuration = dur + 's';
                s.style.animationDelay = -((performance.now() / 1000) % dur) + 's';   // a redraw does not restart the loop
            }
            mo.observe(el, opts);
        };
        const mo = new MutationObserver(fit);
        mo.observe(el, opts);
        if(window.ResizeObserver) new ResizeObserver(fit).observe(box);
        fit();
    };
    const start = () => { watch('mp-now-title'); watch('hmini-title'); watch('hmini-rtitle', true); };
    if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

// ============================================================
// Soft motion on the player buttons (home mini player, Music page, Music list mini player)
//   • play ⇄ pause: the old symbol shrinks and turns away while the new one turns in
//   • next / previous: the symbol slides off in its direction and slides back in from the other side
// ============================================================
(function playerButtonFx(){
    function kindOf(b){ const i = b.querySelector('i:not(.pi-ghost)'); return i && i.classList.contains('fa-pause') ? 'pause' : 'play'; }
    function arm(b){
        if(b._pfx) return; const st = b._pfx = { k:kindOf(b) };
        if(getComputedStyle(b).position === 'static') b.style.position = 'relative';
        const mo = new MutationObserver(() => {
            const k = kindOf(b); if(k === st.k) return;
            const old = st.k; st.k = k;
            const ni = b.querySelector('i:not(.pi-ghost)'); if(!ni) return;
            const g = document.createElement('i'); g.className = 'fas fa-' + old + ' pi-ghost';
            b.appendChild(g); ni.classList.add('pi-in'); mo.takeRecords();
            setTimeout(() => { g.remove(); ni.classList.remove('pi-in'); mo.takeRecords(); }, 420);
        });
        mo.observe(b, { childList:true, subtree:true, attributes:true, attributeFilter:['class'] });
    }
    function start(){ document.querySelectorAll('.hmini-play, .mpx-play').forEach(arm); }
    if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    document.addEventListener('click', e => {
        const b = e.target.closest && e.target.closest('button'); if(!b) return;
        const ic = b.querySelector('.fa-forward-step, .fa-backward-step');
        if(!ic && !b.classList.contains('mpx-skip')) return;
        const dir = ic ? (ic.classList.contains('fa-forward-step') ? 1 : -1) : (/next/i.test(b.getAttribute('aria-label') || '') ? 1 : -1);
        const t = ic || b.querySelector('svg'); if(!t) return;
        t.style.setProperty('--sk', dir); t.classList.remove('sk-go'); void t.getBoundingClientRect(); t.classList.add('sk-go');
        clearTimeout(t._skT); t._skT = setTimeout(() => t.classList.remove('sk-go'), 560);
    }, true);
})();

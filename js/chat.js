// ============================================================
// chat.js  —  OVERALL → CHAT (group chat for every account) + OVERALL → GAME (Tetris)
// ------------------------------------------------------------
// CHAT
//   • One shared room for all accounts: text, replies, photos, videos, voice messages and any other file.
//   • Everything is ENCRYPTED AT REST on the Worker (AES-GCM, like the Moments): messages, names, senders and files. Pictures,
//     videos, voice messages and files are not public URLs — they are fetched with the login token and shown from a local blob.
//   • Backed by the Worker (KV) — GET /chat/poll · GET /chat/messages · POST /chat/send · POST /chat/upload
//     · GET /chat/media/<id> · POST /chat/delete · POST /chat/read · GET /chat/unread   (see worker.js → CHAT).
//   • Push notifications: topic "chat" (Settings → Notifications). The unread-message count on the Chat tile
//     (and on the app icon, where the browser supports it) can be switched off in the same sheet.
//   • Updates arrive by light polling: one tiny request every 3 s while the chat is open, every 25 s otherwise
//     (a full message list is only downloaded when something actually changed).
// GAME
//   • Loads the Game repository of the Harfsleague account (harfsleague.github.io/Game/) in a full-page frame (created when the page is
//     opened, removed when you leave it — so nothing is downloaded at startup and the game stops in the background).
// Loaded as a classic (non-module) script — shares the global scope.
// ============================================================
const CHAT_MAX_TEXT   = 250;     // the Worker stores each message encrypted inside a 1 KB KV record
const CHAT_MAX_FILE   = 20 * 1024 * 1024;          // must match CHAT_MAX_BYTES in the Worker
const CHAT_MAX_ATTACH = 5;
const CHAT_MAX_REC_S  = 300;
const CHAT_BADGE_KEY  = 'harfs_chat_badge';        // '0' = hide the unread count
const CHAT_TOAST_KEY  = 'harfs_chat_toast';        // '0' = no in-app banner for new messages

let chatMsgs = [];                // oldest → newest
let chatOpen = false;
let chatLoaded = false;
let chatPollTimer = null;
let chatSeenVersion = '';         // last head-version we fully synced
let chatReply = null;             // message being replied to
let chatPending = [];             // attachments waiting to be sent [{blob,name,mime,kind,url}]
let chatSending = false;
let chatUnread = 0;
let chatReadTs = 0;               // newest ts we told the server we have read
let chatNodes = new Map();        // id -> DOM node
let chatEditing = null;           // own message being edited (the composer is in "edit" mode)
let chatDraftHold = '';           // what was typed before the edit started — put back afterwards
const chatMentionSeen = new Set();// messages that already raised a "mentioned you" banner
let chatRec = null;               // { rec, stream, chunks, t0, timer, cancelled }
let chatQuoteDraft = null;        // {k:'m'|'c', a, b} — a Moment / a magazine comment the next message answers (see chatNorm)
let chatRenderedOnce = false;     // false until the first full render → later (new) bubbles spring in, the first screenful fades up

function chatEl(id){ return document.getElementById(id); }
const chatApi = workerApi;
function chatBadgeEnabled(){ try{ return localStorage.getItem(CHAT_BADGE_KEY) !== '0'; }catch(e){ return true; } }
function chatToastEnabled(){ try{ return localStorage.getItem(CHAT_TOAST_KEY) !== '0'; }catch(e){ return true; } }

// ---- encrypted media: fetched with the login token (never a public URL), decrypted by the Worker, kept as a local blob ----
const chatBlobCache = new Map();                 // media id -> Promise<blob: URL>
function chatSafeType(m){ const t = String(m.mm||''); return /^(image|video|audio)\//.test(t) ? t : 'application/octet-stream'; }
function chatBlob(m){
    if(!chatBlobCache.has(m.mi)){
        const p = (async()=>{
            const res = await fetch(`${HARFS_AUTH_API}/chat/media/${m.mi}`, { headers:{ Authorization: ghAuthHeader() } });
            if(!res.ok) throw new Error('HTTP '+res.status);
            return URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: chatSafeType(m) }));
        })();
        p.catch(()=>chatBlobCache.delete(m.mi));
        chatBlobCache.set(m.mi, p);
    }
    return chatBlobCache.get(m.mi);
}
function chatBlobsForget(){ chatBlobCache.forEach(p=>p.then(u=>URL.revokeObjectURL(u)).catch(()=>{})); chatBlobCache.clear(); }
function chatDownloadUrl(url, name){ const a = document.createElement('a'); a.href = url; a.download = name || 'file'; document.body.appendChild(a); a.click(); a.remove(); }
// tap on a picture / video / voice message / file
async function chatMediaTap(id){
    const m = chatMsgs.find(x=>x.id===id), node = chatNodes.get(id); if(!m || !node || !m.mi) return;
    const slot = node.querySelector('.chat-media'); if(!slot || slot.dataset.state === 'loading') return;
    if(slot.dataset.state === 'ready'){ if(m.k === 'image') chatOpenViewer(id); return; }
    slot.dataset.state = 'loading'; slot.classList.add('loading');
    try{
        const url = await chatBlob(m);
        const safeUrl = escapeHtml(url);
        if(m.k === 'image'){ slot.innerHTML = `<img class="chat-img" alt="" src="${safeUrl}">`; slot.dataset.state = 'ready'; }
        else if(m.k === 'video'){ slot.innerHTML = `<video class="chat-vid" controls playsinline preload="metadata" src="${safeUrl}"></video>`; slot.dataset.state = 'ready'; }
        else if(m.k === 'audio'){ slot.innerHTML = `<audio class="chat-aud" controls src="${safeUrl}"></audio>`; slot.dataset.state = 'ready'; }
        else { chatDownloadUrl(url, m.mn); slot.dataset.state = ''; }
    }catch(e){ slot.dataset.state = ''; showToast('Could not load the file','error',2400); }
    slot.classList.remove('loading');
}

// ---------------- page open / close ----------------
function openChatPage(){
    if(!loggedInTeam || !harfsSessionToken){ showToast('Log in to use the chat','error',2400); return; }
    haptic([8]);
    navigate('chat');
    chatToggleMic();
    chatDraftRestore();
    chatFirstLoad();
}
async function chatFirstLoad(){
    const box = chatEl('chat-messages');
    if(!chatLoaded && box && !box.children.length) box.innerHTML = '<div class="chat-empty"><span class="spinner"></span></div>';
    try{ const u = await chatApi('/chat/unread'); chatReadAtOpen = (u.count > 0 && u.readTs) ? u.readTs : null; }catch(e){ chatReadAtOpen = null; }
    await chatLoad();
    chatScrollToNewOrBottom();
}
// called by navigate() (js/admin.js) on every route change
function harfsChatGameOnRoute(route){
    const was = chatOpen;
    chatOpen = (route === 'chat');
    if(was && !chatOpen){ chatRecCancel(); chatClosePop(); chatReadAtOpen = null; chatToggleEmoji(false); if(chatSearch){ chatSearch = ''; const s = chatEl('chat-search'); if(s) s.value = ''; const bar = chatEl('chat-searchbar'); if(bar) bar.hidden = true; } }
    if(route !== 'game') gameStop();
    gameSetPlaying(false);                                                   // the Games page keeps the header; only a running game is full screen
    if(route !== 'game') gameLeaveFullscreen();
    chatSchedule(true);
}

// ---------------- polling ----------------
function chatSchedule(soon){
    clearTimeout(chatPollTimer);
    let ms;
    if(!loggedInTeam || !harfsSessionToken) ms = 8000;
    else if(document.hidden) ms = 60000;
    else ms = chatOpen ? 3000 : 25000;
    if(soon) ms = Math.min(ms, 600);
    chatPollTimer = setTimeout(chatPoll, ms);
}
async function chatPoll(){
    if(!loggedInTeam || !harfsSessionToken){ chatReset(); chatSchedule(); return; }
    if(!navigator.onLine){ chatSchedule(); return; }
    try{
        const d = await chatApi('/chat/poll');
        if(d.reads){ chatReads = d.reads; if(chatOpen) chatTicksSync(); }
        if(d.v !== chatSeenVersion){
            if(chatOpen) await chatLoad();                       // chatLoad() records the version it synced
            else { await chatRefreshUnread(!!chatSeenVersion); chatSeenVersion = d.v; }
        }
    }catch(e){ /* try again next tick */ }
    chatSchedule();
}
// logged out (or switched account): forget everything about the previous account
function chatReset(){
    if(!chatLoaded && !chatUnread && !chatSeenVersion) return;
    chatMsgs = []; chatLoaded = false; chatSeenVersion = ''; chatReadTs = 0; chatReply = null; chatQuoteDraft = null; chatQuoteBarClear(); chatEditing = null; chatMentionSeen.clear();
    chatClosePop(); chatNodes.clear(); chatRenderedOnce = false; const box = chatEl('chat-messages'); if(box) box.innerHTML = '';
    chatBlobsForget(); chatReacts = {}; chatReads = {}; chatReadAtOpen = null;
    chatSetUnread(0);
}
document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) chatSchedule(true); });
window.addEventListener('online', ()=>chatSchedule(true));
window.addEventListener('load', ()=>setTimeout(()=>chatSchedule(true), 3500));   // after the startup animation

// ---------------- loading + merging messages ----------------
let chatReacts = {};              // messageId -> { Team: emoji }   (one reaction per account per message)
let chatReadAtOpen = null;        // the server's "read up to" time when the page was opened → the "new messages" divider
let chatPopFor = null;            // message whose reaction / action panel is open
let chatSearch = '';
let chatSwipeAt = 0;              // time of the last swipe (the click that ends it must not open the panel)

async function chatLoad(){
    const d = await chatApi('/chat/messages?limit=150');
    chatSeenVersion = d.v;
    const nearBottom = chatIsNearBottom();
    const before = chatMsgs.length ? chatMsgs[chatMsgs.length-1].ts : 0;
    chatMsgs = (d.messages || []).map(chatNorm);
    chatReacts = d.reactions || {};
    chatReads = d.reads || {};
    chatLoaded = true;
    chatRender();
    if(before) chatAnnounceMentions(chatMsgs.filter(m=>m.ts > before));
    const fresh = chatMsgs.filter(m=>m.ts > before && m.t !== loggedInTeam).length;
    if(nearBottom || !before) chatScrollBottom(false);
    else if(fresh) chatShowJump(fresh);
    chatMarkReadSoon();
}
function chatMerge(list){
    const byId = new Map(chatMsgs.map(m=>[m.id,m]));
    list.forEach(m=>byId.set(m.id, chatNorm(m)));
    chatMsgs = [...byId.values()].sort((a,b)=> a.id < b.id ? -1 : 1);
}

// ---------------- small helpers ----------------
function chatColor(team){
    const pal = ['#60a5fa','#34d399','#fbbf24','#f472b6','#a78bfa','#fb923c','#2dd4bf','#f87171'];
    let h = 0; for(const c of String(team)) h = (h*31 + c.charCodeAt(0)) >>> 0;
    return pal[h % pal.length];
}
function chatTime(ts){ return new Date(ts).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}); }
function chatDayKey(ts){ const d = new Date(ts); return d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate(); }
function chatDayLabel(ts){
    const k = chatDayKey(ts), now = Date.now();
    if(k === chatDayKey(now)) return 'امروز';
    if(k === chatDayKey(now-86400000)) return 'دیروز';
    return new Date(ts).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
}
function chatSize(n){ return n >= 1048576 ? (n/1048576).toFixed(1)+' MB' : Math.max(1,Math.round(n/1024))+' KB'; }
function chatFileIcon(name, mime){
    const e = (String(name).split('.').pop()||'').toLowerCase();
    if(e==='pdf') return 'fa-file-pdf';
    if(['doc','docx','rtf','txt'].includes(e)) return 'fa-file-word';
    if(['xls','xlsx','csv'].includes(e)) return 'fa-file-excel';
    if(['ppt','pptx'].includes(e)) return 'fa-file-powerpoint';
    if(['zip','rar','7z','gz','tar'].includes(e)) return 'fa-file-zipper';
    return 'fa-file';
}
// ---------------- @mentions ----------------
// A mention is written into the text as @DisplayName (max 250 chars, no extra server field needed) and drawn as a chip.
function chatMentionNames(){ return [...new Set(Object.values(TEAM_DISPLAY_NAMES).map(String))].filter(Boolean).sort((a,b)=>b.length-a.length); }
function chatMentionRe(){
    const alt = chatMentionNames().map(n=>escapeHtml(n).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
    return alt ? new RegExp('(^|[\\s(\\[{«"\'.,:;!?،؛])@(' + alt + ')(?![\\p{L}\\p{N}_])', 'giu') : null;
}
function chatTeamOfName(name){ const k = Object.keys(TEAM_DISPLAY_NAMES).find(t=>String(TEAM_DISPLAY_NAMES[t]).toLowerCase() === String(name).toLowerCase()); return k || ''; }
function chatMentionize(escaped){
    const re = chatMentionRe(); if(!re) return escaped;
    return escaped.replace(re, (all, pre, name)=>{
        const team = chatTeamOfName(name.replace(/&amp;/g,'&'));
        return `${pre}<span class="chat-mention${team && team===loggedInTeam ? ' me' : ''}" data-team="${escapeHtml(team)}">@${name}</span>`;
    });
}
function chatMentionsMe(m){
    if(!m || !m.x || !loggedInTeam) return false;
    const re = chatMentionRe(); if(!re) return false;
    const s = escapeHtml(m.x); let x;
    while((x = re.exec(s))){ if(chatTeamOfName(x[2].replace(/&amp;/g,'&')) === loggedInTeam) return true; }
    return false;
}
// a message made only of emoji: no bubble, big emoji (1 = biggest, getting smaller up to 5, from 5 on the size stays)
const CHAT_EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]|[\u{1F3FB}-\u{1F3FF}]|[\u{E0020}-\u{E007F}]|\u200d|\ufe0f|\u20e3|\s)+$/u;
function chatEmojiCount(m){
    const t = (m && m.x) || '';
    if(!t || m.mi || !CHAT_EMOJI_ONLY.test(t) || !/\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]/u.test(t)) return 0;
    let n = 0;
    if(typeof Intl !== 'undefined' && Intl.Segmenter){ for(const s of new Intl.Segmenter(undefined, { granularity:'grapheme' }).segment(t)) if(s.segment.trim()) n++; }
    else n = (t.match(/\p{Extended_Pictographic}(?:\ufe0f|[\u{1F3FB}-\u{1F3FF}])?(?:\u200d\p{Extended_Pictographic}\ufe0f?)*|[\u{1F1E6}-\u{1F1FF}]{2}/gu) || []).length;
    return Math.max(1, n);
}
function chatEmojiMark(bubble, m){
    const n = chatEmojiCount(m);
    if(!bubble) return;
    bubble.classList.toggle('chat-emoji-only', n > 0);
    if(n > 0) bubble.dataset.ec = String(Math.min(5, n)); else delete bubble.dataset.ec;
}
function chatTextHtml(m){ return m.x ? chatLinkify(chatMentionize(escapeHtml(m.x))) : ''; }
function chatMetaHtml(m){ return (m.ed ? '<span class="chat-edited">edited</span>' : '') + chatTime(m.ts); }
function chatLinkify(escaped){ return escaped.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'); }

// ---------------- quotes of a Moment / a magazine comment ----------------
// The Worker only knows "reply to a chat message", so what a message answers (a Moment, or the magazine / a comment of it) rides at the very
// END of the text as a tiny token — "[[q:m:<momentId>]]" or "[[q:c:<issueKey>:<parentCommentId>]]". chatNorm() cuts it off again
// (m.xq keeps it), the bubble shows a quote card (picture + text) built from the live data, and edits put it back.
const CHAT_QRE = /\s*\[\[q:(m|c):([^\]:\s]{1,60})(?::([^\]:\s]{0,60}))?\]\]\s*$/;
function chatQuoteToken(q){ return `[[q:${q.k}:${q.a}${q.k === 'c' ? ':' + (q.b || '') : ''}]]`; }
function chatNorm(m){
    if(m && typeof m.x === 'string'){
        const r = CHAT_QRE.exec(m.x);
        if(r){ m.xq = { k:r[1], a:r[2], b:r[3] || '' }; m.x = m.x.slice(0, r.index); }
    }
    if(m && m.xq === undefined) m.xq = null;
    return m;
}
function chatWithQuote(text, q){ q = q === undefined ? chatQuoteDraft : q; return q ? (text ? text + '\n' : '') + chatQuoteToken(q) : text; }
function chatMaxText(){
    const q = chatEditing ? chatEditing.xq : chatQuoteDraft;
    return CHAT_MAX_TEXT - (q ? chatQuoteToken(q).length + 1 : 0);
}
function chatApplyMax(){ const i = chatEl('chat-input'); if(i) i.maxLength = chatMaxText(); }
const chatPlain = html => { try{ return (new DOMParser().parseFromString(String(html || ''), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim(); }catch(e){ return ''; } };

const chatInfoMemo = new Map();                   // key -> { t, p } so a screenful of quotes asks the data once
function chatMemo(key, ms, make){
    const hit = chatInfoMemo.get(key);
    if(hit && Date.now() - hit.t < ms) return hit.p;
    const p = Promise.resolve().then(make); p.catch(() => chatInfoMemo.delete(key));
    chatInfoMemo.set(key, { t:Date.now(), p });
    return p;
}
async function chatMomentInfo(id){
    return chatMemo('m:' + id, 60000, async () => {
        const label = '⭐ لحظهٔ طلایی';
        let evs = (typeof weirdEvents !== 'undefined' && weirdEvents) || [];
        if(!evs.length && typeof loadWeirdEventsFromGitHub === 'function'){ try{ evs = await loadWeirdEventsFromGitHub() || []; }catch(e){} }
        const ev = evs.find(e => String(e.id) === String(id));
        if(!ev) return { label, text:'این لحظه دیگر در دسترس نیست' };
        const media = getMomentMedia(ev), vis = media.find(x => x.type !== 'audio');
        let img = '';
        if(vis){
            const v = vis.thumb || (vis.type === 'image' ? vis.src : null);
            try{ img = (typeof v === 'string' && v.startsWith('HENC1:')) ? await momentResolveOne(v) : (v || ''); }catch(e){}
        }
        return { label, text: chatPlain(ev.text).slice(0, 140) || (vis ? '📷' : ''), img };
    });
}
async function chatMagazineIssue(key){
    let arr = (typeof magazineArchive !== 'undefined' && magazineArchive.length) ? magazineArchive : null;
    const find = a => (a || []).find(i => magIssueKey(i) === key);
    if(find(arr)) return find(arr);
    try{ const c = await idbGet('magazineArchive', 'v'); if(find(c)) return find(c); }catch(e){}
    try{
        const r = await fetch(`${GITHUB_IMAGE_BASE_URL}${GITHUB_MAGAZINE_FILE}?cachebust=${Date.now()}`);
        if(r.ok){ const d = await r.json(); return find(Array.isArray(d) ? d : [d]); }
    }catch(e){}
    return null;
}
async function chatMagazineInfo(key){
    return chatMemo('g:' + key, 300000, async () => {
        const issue = await chatMagazineIssue(key);
        if(!issue) return { label:'📰 HARFS WEEKLY', text:'این شماره در دسترس نیست' };
        const cover = `${GITHUB_IMAGE_BASE_URL}${issue.coverImage || DEFAULT_MAGAZINE_COVER}?v=${issue.issueDate}`;
        return { label:`📰 HARFS WEEKLY · شمارهٔ ${issue.issueNumber ?? ''}`, text: issue.issueTitle || issue.coverSubtitle || '', img: cover };
    });
}
async function chatCommentInfo(key, id){
    const list = await chatMemo('cl:' + key, 45000, async () => (await chatApi('/comments?issue=' + encodeURIComponent(key))).comments || []);
    const c = list.find(x => x.id === id);
    if(!c || c.deleted) return { label:'📰 نظر مجله', text:'این نظر حذف شد' };
    return { label:'📰 ' + (TEAM_DISPLAY_NAMES[c.team] || c.team), text: String(c.text || '').slice(0, 140) || (c.gif ? 'GIF' : ''), imgAuth: c.gif ? c.gif.url : '' };
}
async function chatQuoteInfo(q){
    try{
        if(q.k === 'm') return await chatMomentInfo(q.a);
        return q.b ? await chatCommentInfo(q.a, q.b) : await chatMagazineInfo(q.a);
    }catch(e){ return { label: q.k === 'm' ? '⭐ لحظهٔ طلایی' : '📰 HARFS WEEKLY', text:'' }; }
}
function chatXQuoteHtml(q){
    return `<div class="chat-quote chat-xquote" data-xq="${escapeHtml(chatQuoteToken(q))}" onclick="event.stopPropagation();chatXQuoteOpen('${q.k}','${escapeHtml(q.a)}')"><div class="cq-thumb" hidden><img alt=""></div><div class="cq-body"><b></b><span dir="auto"></span></div></div>`;
}
function chatPaintInfo(box, info){
    if(!box) return;
    const b = box.querySelector('b'), sp = box.querySelector('span'), th = box.querySelector('.cq-thumb'), im = th && th.querySelector('img');
    if(b) b.textContent = info.label || ''; if(sp) sp.textContent = info.text || '';
    if(th && im){
        if(info.img){ im.src = info.img; th.hidden = false; }
        else if(info.imgAuth){ harfsAuthImg(im, info.imgAuth); th.hidden = false; }
        else th.hidden = true;
    }
}
function chatXQuoteFill(node, q){
    const box = node.querySelector('.chat-xquote'); if(!box) return;
    box.querySelector('b').textContent = q.k === 'm' ? '⭐ لحظهٔ طلایی' : '📰 HARFS WEEKLY';
    chatQuoteInfo(q).then(info => chatPaintInfo(box, info));
}
function chatXQuoteOpen(k, a){
    if(k === 'm'){ navigate('weird'); return; }
    chatMagazineIssue(a).then(issue => {
        if(typeof magazineArchive !== 'undefined' && issue){ const i = magazineArchive.findIndex(x => magIssueKey(x) === a); if(i >= 0) magazineIssueIdx = i; }
        if(typeof openMagazinePanel === 'function') openMagazinePanel();
    });
}
// the reply bar above the composer, for a quote
function chatQuoteBar(){
    const b = chatEl('chat-replybar'), q = chatQuoteDraft; if(!b || !q) return;
    b.classList.remove('editing'); const c = document.querySelector('.chat-compose'); if(c) c.classList.remove('editing');
    const ic = b.querySelector('span > i'); if(ic) ic.className = 'fas fa-reply';
    chatEl('chat-reply-name').textContent = q.k === 'm' ? '⭐ لحظهٔ طلایی' : '📰 HARFS WEEKLY';
    chatEl('chat-reply-text').textContent = '…';
    const th = chatEl('chat-reply-thumb'); if(th){ th.hidden = true; th.removeAttribute('src'); }
    b.hidden = false;
    chatQuoteInfo(q).then(info => {
        if(chatQuoteDraft !== q) return;
        chatEl('chat-reply-name').textContent = info.label || '';
        chatEl('chat-reply-text').textContent = info.text || '';
        if(th){ if(info.img){ th.src = info.img; th.hidden = false; } else if(info.imgAuth){ harfsAuthImg(th, info.imgAuth); th.hidden = false; } }
    });
}
function chatQuoteBarClear(){ const th = chatEl('chat-reply-thumb'); if(th){ th.hidden = true; th.removeAttribute('src'); } }
// entry points: the reply button on a Moment / the chat button on a magazine comment
function chatQuoteStart(q){
    if(!loggedInTeam || !harfsSessionToken){ showToast('Log in to use the chat','error',2400); return; }
    openChatPage();
    if(chatEditing) chatCancelEdit();
    chatReply = null; chatQuoteDraft = q; chatQuoteBar(); chatApplyMax();
    setTimeout(() => { const i = chatEl('chat-input'); if(i && chatQuoteDraft === q) i.focus({ preventScroll:true }); }, 450);
}
function chatReplyToMoment(id){ haptic([8]); chatQuoteStart({ k:'m', a:String(id), b:'' }); }
// a top-level comment answers the magazine (title + cover); a comment that answers another comment shows that comment
function chatReplyToComment(issueKey, parentId){ haptic([8]); chatQuoteStart({ k:'c', a:String(issueKey), b:String(parentId || '') }); }
function chatPreviewText(m){
    if(m.x) return m.x.slice(0,60);
    if(m.xq) return m.xq.k === 'm' ? '⭐ Moment' : '📰 Magazine';
    return m.k==='image' ? '📷 Photo' : m.k==='video' ? '🎬 Video' : m.k==='audio' ? '🎤 Voice message' : (m.mn ? '📎 '+m.mn : '📎 File');
}
const CHAT_QUICK = ['👍','❤️','🔥','😂','😮','🙏'];            // used only if the shared reaction list is not loaded
const chatReactList = ()=>(typeof reactionAllowed !== 'undefined' && reactionAllowed.length) ? reactionAllowed : ['👍','👎','❤️','🔥','🥰','👏','😁','🤔','🤯','😱','😢','🎉','🤩','🙏','👌','💯','🤣','⚡','🏆','😍','😎','🤝','💔','😡','🤮','🥳','🫡','🍾'];
// the who-reacted card of js/reactions.js asks us for the names behind a chip
function chatReactMap(id){ return chatReacts[id] || {}; }

// ---------------- rendering (incremental, so a playing video / voice message is never reset) ----------------
function chatBuildNode(m){
    const mine = m.t === loggedInTeam;
    const name = escapeHtml(TEAM_DISPLAY_NAMES[m.t] || m.t);
    const safeMsgId = escapeHtml(String(m.id || '').replace(/[^a-zA-Z0-9_-]/g, ''));
    const safeReplyId = escapeHtml(String(m.r || '').replace(/[^a-zA-Z0-9_-]/g, ''));
    const parent = m.r ? chatMsgs.find(x=>x.id===m.r) : null;
    let media = '';
    if(m.mi){
        const ico = m.k==='image' ? 'fa-image' : m.k==='video' ? 'fa-circle-play' : m.k==='audio' ? 'fa-microphone' : chatFileIcon(m.mn,m.mm);
        const inner = m.k==='file'
            ? `<div class="chat-file"><i class="fas ${ico}"></i><span><b dir="auto">${escapeHtml(m.mn||'file')}</b><em>${chatSize(m.ms||0)}</em></span><i class="fas fa-download chat-file-dl"></i></div>`
            : `<div class="chat-ph chat-ph-${m.k}"><i class="fas ${ico}"></i><span>${m.k==='audio' ? 'Voice message' : ''} ${chatSize(m.ms||0)}</span></div>`;
        media = `<div class="chat-media" onclick="event.stopPropagation();chatMediaTap('${safeMsgId}')">${inner}</div>`;
    }
    const quote = m.r ? `<div class="chat-quote" onclick="event.stopPropagation();chatJumpTo('${safeReplyId}')"><b style="color:${parent?chatColor(parent.t):'inherit'}">${parent ? escapeHtml(TEAM_DISPLAY_NAMES[parent.t]||parent.t) : ''}</b><span dir="auto">${parent ? escapeHtml(chatPreviewText(parent)) : 'پیام حذف شده'}</span></div>` : '';
    const xquote = m.xq ? chatXQuoteHtml(m.xq) : '';
    const el = document.createElement('div');
    el.className = 'chat-item'; el.dataset.id = m.id; el.dataset.ts = m.ts;
    el.innerHTML = `<div class="chat-day" hidden></div><div class="chat-new" hidden><span>پیام‌های جدید</span></div>
        <div class="chat-msg ${mine?'mine':'theirs'}">
            <span class="chat-swipe-ic"><i class="fas fa-reply"></i></span>
            ${mine ? '' : `<img class="chat-avatar" src="${teamLogoUrl(m.t)}" alt="" onerror="this.style.opacity='.3'">`}
            <div class="chat-col">
                <div class="chat-bubble" onclick="chatBubbleTap(event,'${safeMsgId}')">
                    ${mine ? '' : `<div class="chat-name" style="color:${chatColor(m.t)}">${name}</div>`}
                    ${quote}${xquote}${media}
                    <div class="chat-text" dir="auto"${m.x ? '' : ' hidden'}>${chatTextHtml(m)}</div>
                    <div class="chat-meta">${chatMetaHtml(m)}</div>
                </div>
                <div class="chat-reacts react-chips"></div>
            </div>
        </div>`;
    el.dataset.tsig = (m.x||'') + '|' + (m.ed||0);
    chatEmojiMark(el.querySelector('.chat-bubble'), m);
    el.classList.toggle('has-mention', !mine && chatMentionsMe(m));
    if(m.xq) chatXQuoteFill(el, m.xq);
    return el;
}
// a cached bubble whose text changed (edited here or on another device): repaint only the text + the time line
function chatPaintText(node, m){
    const t = node.querySelector('.chat-text'), meta = node.querySelector('.chat-meta');
    if(t){ t.hidden = !m.x; t.innerHTML = chatTextHtml(m); }
    chatEmojiMark(node.querySelector('.chat-bubble'), m);
    if(meta){ meta.innerHTML = chatMetaHtml(m); queueMicrotask(chatTicksSync); }
    node.classList.toggle('has-mention', m.t !== loggedInTeam && chatMentionsMe(m));
}
// reaction chips under a bubble — the same look as the Moments (emoji + the faces of who reacted)
function chatReactsHtml(id){
    const map = chatReacts[id] || {};
    const counts = {}, who = {};
    for(const [team, e] of Object.entries(map)){ counts[e] = (counts[e]||0) + 1; (who[e] = who[e] || []).push(team); }
    const mine = loggedInTeam ? map[loggedInTeam] : null;
    return Object.keys(counts).sort((a,b)=>counts[b]-counts[a]).map(e=>{
        const teams = who[e];
        const count = teams.length>1 ? `<span class="react-more">${teams.length}</span>` : '';
        return `<button type="button" class="react-chip${mine===e?' mine':''}" data-react-id="c:${id}" data-react-emoji="${e}" onclick="chatReactChip('${id}','${e}')"><span class="react-emoji">${e}</span>${count}</button>`;
    }).join('');
}
function chatRender(){
    const box = chatEl('chat-messages'); if(!box) return;
    if(!chatMsgs.length){
        chatNodes.clear();
        box.innerHTML = '<div class="chat-empty"><i class="fas fa-comments"></i><span>هنوز پیامی نیست — اولین نفر باش 👋</span></div>';
        chatUpdateSub(); return;
    }
    const empty = box.querySelector('.chat-empty'); if(empty) empty.remove();
    const ids = new Set(chatMsgs.map(m=>m.id));
    for(const [id,node] of chatNodes){ if(!ids.has(id)){ node.remove(); chatNodes.delete(id); if(chatPopFor === id) chatClosePop(); } }
    const q = chatSearch.trim().toLowerCase(); const found = []; let divider = false;
    let prev = null;
    chatMsgs.forEach((m,i)=>{
        let node = chatNodes.get(m.id);
        if(!node){
            node = chatBuildNode(m); chatNodes.set(m.id,node);
            if(chatRenderedOnce){ node.classList.add('chat-fresh'); setTimeout(()=>node.classList.remove('chat-fresh'), 900); }
            else if(i >= chatMsgs.length - 12){ node.style.setProperty('--d', ((i - (chatMsgs.length - 12)) * 28) + 'ms'); node.classList.add('chat-intro'); setTimeout(()=>node.classList.remove('chat-intro'), 900); }
            if(m.k==='image' && m.mi && (m.ms||0) <= 6*1048576) setTimeout(()=>chatMediaTap(m.id),0); }
        if(node.parentNode !== box || node.previousElementSibling !== prev) box.insertBefore(node, prev ? prev.nextSibling : box.firstChild);
        const p = chatMsgs[i-1], n = chatMsgs[i+1];
        const newDay = i === 0 || chatDayKey(m.ts) !== chatDayKey(p.ts);
        // "new messages" divider: before the first message from others that arrived after I last read
        const isFirstNew = !divider && chatReadAtOpen !== null && m.ts > chatReadAtOpen && m.t !== loggedInTeam;
        if(isFirstNew) divider = true;
        const dayEl = node.querySelector('.chat-day'); dayEl.hidden = !newDay; if(newDay) dayEl.textContent = chatDayLabel(m.ts);
        node.querySelector('.chat-new').hidden = !isFirstNew;
        // bubbles of one sender within 3 minutes form a group: name on top, face at the bottom, joined corners
        const joinPrev = !newDay && !isFirstNew && p && p.t === m.t && m.ts - p.ts < 180000;
        const nNew = n && chatReadAtOpen !== null && n.ts > chatReadAtOpen && m.ts <= chatReadAtOpen && n.t !== loggedInTeam;
        const joinNext = n && n.t === m.t && n.ts - m.ts < 180000 && chatDayKey(n.ts) === chatDayKey(m.ts) && !nNew;
        node.classList.toggle('g-top', !joinPrev); node.classList.toggle('g-bot', !joinNext);
        node.classList.toggle('g-join-prev', !!joinPrev); node.classList.toggle('g-join-next', !!joinNext);
        // edited text
        const tsig = (m.x||'') + '|' + (m.ed||0);
        if(node.dataset.tsig !== tsig){ node.dataset.tsig = tsig; chatPaintText(node, m); node.classList.add('flash'); setTimeout(()=>node.classList.remove('flash'), 1200); }
        // reactions
        const sig = JSON.stringify(chatReacts[m.id] || {}), rx = node.querySelector('.chat-reacts');
        if(node.dataset.rx !== sig){ node.dataset.rx = sig; rx.innerHTML = chatReactsHtml(m.id); }
        rx.hidden = !rx.innerHTML;
        // search
        const hit = !!q && ((m.x || '').toLowerCase().includes(q) || (TEAM_DISPLAY_NAMES[m.t] || m.t).toLowerCase().includes(q) || (m.mn || '').toLowerCase().includes(q));
        node.hidden = false; node.classList.toggle('is-hit', hit); if(hit) found.push(m.id);
        prev = node;
    });
    chatSearchSync(q, found);
    chatRenderedOnce = true;
    chatTicksSync();
    chatUpdateSub();
}
function chatUpdateSub(){
    const t = chatEl('chat-sub-txt'), d = chatEl('chat-sub'); if(!t || !d) return;
    const local = typeof liteIsEmergency === 'function' && liteIsEmergency();
    d.classList.toggle('local', !!local);
    t.textContent = '5 Members';   // the dot turns orange when the chat runs over the local (offline) network
}

// ---------------- scrolling ----------------
function chatIsNearBottom(){ const s = chatEl('chat-scroll'); return !s || (s.scrollHeight - s.scrollTop - s.clientHeight < 120); }
function chatScrollBottom(smooth){
    const s = chatEl('chat-scroll'); if(!s) return;
    requestAnimationFrame(()=>{ s.scrollTo({ top:s.scrollHeight, behavior: smooth?'smooth':'auto' }); });
    chatShowJump(0);
}
function chatShowJump(n){
    const b = chatEl('chat-jump'); if(!b) return;
    if(n > 0){ chatEl('chat-jump-n').textContent = n; b.hidden = false; }
    else if(chatIsNearBottom()) { b.hidden = true; chatEl('chat-jump-n').textContent = ''; }
}
function chatOnScroll(){
    const open = chatPopFor && document.querySelector('.chat-wall .chat-pop:not(.closing)');
    if(open && Math.abs(chatEl('chat-scroll').scrollTop - open._top) > 24) chatClosePop();      // scrolling away closes the floating menu
    const b = chatEl('chat-jump'); if(!b) return;
    if(chatIsNearBottom()){ b.hidden = true; chatEl('chat-jump-n').textContent = ''; chatMarkReadSoon(); }
    else b.hidden = false;
}
function chatScrollTo(el, center){
    const s = chatEl('chat-scroll'); if(!s) return;
    const r = el.getBoundingClientRect(), sr = s.getBoundingClientRect();
    const top = s.scrollTop + (r.top - sr.top) - (center ? (s.clientHeight - r.height) / 2 : 0);
    s.scrollTo({ top:Math.max(0, top), behavior: center ? 'smooth' : 'auto' });
}
// whatever the keyboard may have nudged around the chat goes back to its place
function chatSettlePage(){
    for(let p = chatEl('chat-scroll')?.parentElement; p; p = p.parentElement) if(p.scrollTop) p.scrollTop = 0;
}
function chatJumpTo(id){
    const n = chatNodes.get(id); if(!n) return;
    n.hidden = false; chatScrollTo(n, true);
    n.classList.add('flash'); setTimeout(()=>n.classList.remove('flash'), 1200);
}
// the first time the page opens: land on the first unread message (like Telegram), otherwise on the newest
function chatScrollToNewOrBottom(){
    const div = Array.from(document.querySelectorAll('#chat-messages .chat-new')).find(x=>!x.hidden);
    if(div){ requestAnimationFrame(()=>chatScrollTo(div, false)); chatShowJump(0); const b = chatEl('chat-jump'); if(b) b.hidden = false; }
    else chatScrollBottom(false);
}

// ---------------- tap a message → reactions + actions ----------------
function chatBubbleTap(ev, id){
    if(Date.now() - chatSwipeAt < 350) return;                                   // that was the end of a swipe
    if(ev.target.closest('a, video, audio, button, .chat-media, .chat-quote, .react-chip')) return;
    const sel = window.getSelection && window.getSelection(); if(sel && String(sel).length) return;   // the person is selecting text
    chatTogglePop(id);                                                             // one tap opens the reactions + options, a second tap closes them
    if(chatPopFor) haptic([8]);
}
function chatClosePop(){
    document.querySelectorAll('.chat-wall .chat-pop:not(.closing)').forEach(p=>{ p.classList.add('closing'); setTimeout(()=>p.remove(), 180); });
    chatNodes.forEach(n=>n.classList.remove('pop-open'));
    chatPopFor = null;
}
function chatTogglePop(id){
    const was = chatPopFor; chatClosePop();
    if(was === id) return;
    const node = chatNodes.get(id), m = chatMsgs.find(x=>x.id===id); if(!node || !m) return;
    const mine = m.t === loggedInTeam, mineReact = (chatReacts[id] || {})[loggedInTeam] || null;
    const canDel = mine || loggedInTeam === 'Bayern';
    const pop = document.createElement('div'); pop.className = 'chat-pop' + (mine ? ' mine' : '');
    const rx = chatReactList();
    const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;   // these two icons are not in the trimmed icon font
    const icAt = svg('<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>'), icBin = svg('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5"/>');
    const icReact = svg('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1 1.4 2.2 2 3.5 2s2.5-.6 3.5-2M9 9.5h.01M15 9.5h.01"/>');
    const icSeen = svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>');
    const item = (cls, ic, label, js) => `<button type="button" class="${cls}" onclick="event.stopPropagation();${js}">${ic[0]==='<' ? ic : `<i class="${ic}"></i>`}<span>${label}</span></button>`;
    pop.innerHTML = `<div class="react-picker chat-picker">${rx.map((e,i)=>`<button type="button" class="${mineReact===e?'mine':''}${i>=6?' xtra':''}" onclick="event.stopPropagation();chatReact('${id}','${e}')">${e}</button>`).join('')}${rx.length > 6 ? `<button type="button" class="more" aria-label="More" onclick="event.stopPropagation();this.closest('.chat-picker').classList.toggle('open')"><i class="fas fa-chevron-down"></i></button>` : ''}</div>
        <div class="chat-acts">
            ${item('', 'fas fa-reply', 'Reply', `chatStartReply('${id}')`)}
            ${mine ? item('', 'fas fa-pen', 'Edit', `chatStartEdit('${id}')`) : item('', icAt, 'Mention', `chatClosePop();chatMentionUser('${m.t}')`)}
            ${m.k === 'image' && m.mi ? item('', 'fas fa-film', 'Save GIF', `chatSaveGifFrom('${id}')`) : ''}
            ${m.x ? item('', 'far fa-copy', 'Copy', `chatCopy('${id}')`) : ''}
            ${mine ? item('', icSeen, 'Seen', `chatShowInfo('${id}')`) : item('', icReact, 'Reactions', `chatShowInfo('${id}','reactions')`)}
            ${canDel ? item('danger', icBin, 'Delete', `chatDelete('${id}')`) : ''}
        </div>`;
    const wall = document.querySelector('.chat-wall'); wall.appendChild(pop);
    node.classList.add('pop-open'); chatPopFor = id;
    chatPlacePop(pop, node);
    pop._top = chatEl('chat-scroll').scrollTop;
    if(window.ResizeObserver) new ResizeObserver(()=>{ if(!pop.classList.contains('closing')) chatPlacePop(pop, node); }).observe(pop);   // more emojis / Seen list
}
document.addEventListener('click', e=>{ if(chatPopFor && !e.target.closest('.chat-pop, .chat-bubble, #chat-messages .chat-item')) chatClosePop(); });
// tapping the empty space beside a message opens the same reactions + options as tapping the bubble
document.addEventListener('click', e=>{
    const row = e.target.closest && e.target.closest('#chat-messages .chat-item'); if(!row || !row.dataset.id) return;
    if(e.target.closest('.chat-bubble, .chat-pop, a, button, video, audio, input, textarea, .react-chip, [onclick]')) return;
    if(Date.now() - chatSwipeAt < 350) return;
    chatTogglePop(row.dataset.id);
    if(chatPopFor) haptic([8]);
});

// under the bubble if it fits, otherwise above it; never past the message box or the edges
function chatPlacePop(pop, node){
    const wall = pop.parentElement, bubble = node.querySelector('.chat-bubble'); if(!wall || !bubble) return;
    const w = wall.getBoundingClientRect(), b = bubble.getBoundingClientRect(), box = wall.querySelector('.chat-compose');
    const limit = (box ? box.getBoundingClientRect().top - w.top : w.height) - 8;
    pop.style.maxHeight = Math.max(120, limit - 8) + 'px';
    const h = pop.offsetHeight, wd = pop.offsetWidth;
    let top = b.bottom - w.top + 8;
    if(top + h > limit) top = b.top - w.top - h - 8;
    if(top < 8 || top + h > limit) top = Math.max(8, limit - h);
    const left = pop.classList.contains('mine') ? b.right - w.left - wd : b.left - w.left;
    pop.style.top = top + 'px';
    pop.style.left = Math.max(6, Math.min(left, w.width - wd - 6)) + 'px';
}

// ---------------- ticks (✓ sent · ✓✓ seen) and "who saw it / who reacted" ----------------
let chatReads = {};               // Team -> "read up to" time, from the Worker (docs/WORKER_CHAT_READS.md)
function chatSeenBy(m){
    const out = new Set();
    for(const [t, ts] of Object.entries(chatReads)) if(+ts >= m.ts) out.add(t);
    Object.keys(chatReacts[m.id] || {}).forEach(t=>out.add(t));           // a reaction means it was seen…
    chatMsgs.forEach(x=>{ if(x.ts > m.ts) out.add(x.t); });                // …and so does writing after it
    out.delete(m.t);
    return [...out];
}
function chatTicksSync(){
    for(const [id, node] of chatNodes){
        const m = chatMsgs.find(x=>x.id===id), meta = node.querySelector('.chat-meta');
        if(!m || !meta || m.t !== loggedInTeam) continue;
        let tick = meta.querySelector('.chat-tick');
        const two = chatSeenBy(m).length > 0;
        if(tick && tick.dataset.two === String(two)) continue;
        if(!tick){ tick = document.createElement('span'); tick.className = 'chat-tick'; meta.appendChild(tick); }
        tick.dataset.two = String(two); tick.title = two ? 'Seen' : 'Sent';
        tick.innerHTML = `<svg viewBox="0 0 20 12" aria-label="${two ? 'Seen' : 'Sent'}"><path d="${two ? 'M1 6.5l3.5 3.5L12 2M8.5 9.5l.5.5L18 2' : 'M5 6.5L8.5 10 16 2'}"/></svg>`;
    }
}
function chatShowInfo(id, only){
    const m = chatMsgs.find(x=>x.id===id), pop = chatPopFor === id ? document.querySelector('.chat-wall .chat-pop:not(.closing)') : null; if(!m || !pop) return;
    const rx = chatReacts[id] || {}, seen = chatSeenBy(m);
    const row = (t, extra) => `<div class="chat-info-row"><img src="${teamLogoUrl(t)}" alt="" onerror="this.style.opacity='.3'"><span>${escapeHtml(TEAM_DISPLAY_NAMES[t]||t)}</span><b>${extra||''}</b></div>`;
    pop.innerHTML = `<div class="chat-info">${only === 'reactions' ? '' : `<div class="chat-info-h">Seen by</div>${seen.length ? seen.map(t=>row(t)).join('') : '<div class="chat-info-none">No one yet</div>'}`}
        <div class="chat-info-h">Reactions</div>${Object.keys(rx).length ? Object.entries(rx).map(([t,e])=>row(t, escapeHtml(e))).join('') : '<div class="chat-info-none">No reactions</div>'}</div>`;
    chatPlacePop(pop, chatNodes.get(id));
}

// reactions
function chatReactChip(id, emoji){
    if(typeof reactHeld !== 'undefined' && (reactHeld || Date.now() - reactReleasedAt < 400)) return;      // the click that ends a "who reacted" hold
    chatReact(id, emoji);
}
async function chatReact(id, emoji){
    if(!loggedInTeam || !harfsSessionToken){ showToast('Log in to react','info',2000); return; }
    const before = { ...(chatReacts[id] || {}) };
    const next = before[loggedInTeam] === emoji ? null : emoji;                  // the same emoji again takes it back
    const opt = { ...before }; if(next === null) delete opt[loggedInTeam]; else opt[loggedInTeam] = next;
    if(Object.keys(opt).length) chatReacts[id] = opt; else delete chatReacts[id];
    if(next !== null && typeof reactPopMark === 'function') reactPopMark('c:' + id, next);
    haptic([8]); chatClosePop(); chatRender();
    try{
        const d = await chatApi('/chat/react','POST',{ id, emoji:next });
        if(d.reactions && Object.keys(d.reactions).length) chatReacts[id] = d.reactions; else delete chatReacts[id];
        chatRender();
    }catch(e){
        if(Object.keys(before).length) chatReacts[id] = before; else delete chatReacts[id];
        chatRender(); showToast(`Could not react: ${e.message||'error'}`,'error',2400);
    }
}

// ---------------- swipe a message → reply (others: either way, own: left) ----------------
let chatSw = null;
(function chatSwipeInit(){
    const SHOW = 12, HIT = 58, MAX = 84;
    document.addEventListener('pointerdown', e=>{
        const b = e.target.closest && e.target.closest('#chat-messages .chat-bubble'); if(!b) return;
        if(e.target.closest('video, audio, input, textarea')) return;
        if(e.pointerType === 'mouse' && e.button !== 0) return;
        const item = b.closest('.chat-item');
        chatSw = { b, row:b.closest('.chat-msg'), id:item.dataset.id, x:e.clientX, y:e.clientY, active:false, hit:false, pid:e.pointerId };
    }, true);
    document.addEventListener('pointermove', e=>{
        if(!chatSw || e.pointerId !== chatSw.pid) return;
        const dx = e.clientX - chatSw.x, dy = e.clientY - chatSw.y;
        if(!chatSw.active){
            if(Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)){ chatSw = null; return; }          // a scroll, not a swipe
            const both = chatSw.row.classList.contains('theirs');
            if((dx < -SHOW || (both && dx > SHOW)) && Math.abs(dx) > Math.abs(dy) * 1.3){ chatSw.dir = dx < 0 ? -1 : 1; chatSw.active = true; chatSw.b.style.transition = 'none'; chatClosePop(); }
            else return;
        }
        const t = chatSw.dir * Math.max(0, Math.min(MAX, dx * chatSw.dir));
        chatSw.b.style.transform = `translateX(${t}px)`;
        chatSw.row.style.setProperty('--sw', String(Math.min(1, Math.abs(t) / HIT)));
        const hit = Math.abs(t) >= HIT;
        if(hit !== chatSw.hit){ chatSw.hit = hit; chatSw.row.classList.toggle('sw-hit', hit); if(hit) haptic([10]); }
        if(e.cancelable) e.preventDefault();
    }, { capture:true, passive:false });
    const end = ()=>{
        if(!chatSw) return;
        const s = chatSw; chatSw = null;
        if(!s.active) return;
        chatSwipeAt = Date.now();
        s.b.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1)'; s.b.style.transform = '';
        s.row.style.setProperty('--sw', '0'); s.row.classList.remove('sw-hit');
        setTimeout(()=>{ s.b.style.transition = ''; }, 260);
        if(s.hit) chatStartReply(s.id);
    };
    document.addEventListener('pointerup', end, true);
    document.addEventListener('pointercancel', end, true);
})();

// ---------------- reply / copy / delete ----------------
function chatStartReply(id){
    const m = chatMsgs.find(x=>x.id===id); if(!m) return;
    chatReply = m; chatQuoteDraft = null; chatQuoteBarClear(); chatApplyMax();
    chatEl('chat-reply-name').textContent = TEAM_DISPLAY_NAMES[m.t] || m.t;
    chatEl('chat-reply-text').textContent = chatPreviewText(m);
    chatEl('chat-replybar').hidden = false;
    chatClosePop();
    const i = chatEl('chat-input'); if(i) i.focus();
}
function chatCancelReply(){
    if(chatEditing){ chatCancelEdit(); return; }
    chatReply = null; chatQuoteDraft = null; chatQuoteBarClear(); chatApplyMax();
    const b = chatEl('chat-replybar'); if(b) b.hidden = true;
}
// ---- edit one of my own messages ----
function chatEditBar(on, m){
    const b = chatEl('chat-replybar'), send = chatEl('chat-send'), comp = document.querySelector('.chat-compose'); if(!b) return;
    const ic = b.querySelector('span > i');
    b.classList.toggle('editing', on); if(comp) comp.classList.toggle('editing', on);
    if(ic) ic.className = on ? 'fas fa-pen' : 'fas fa-reply';
    chatEl('chat-reply-name').textContent = on ? 'Edit message' : '';
    chatEl('chat-reply-text').textContent = on && m ? chatPreviewText(m) : '';
    b.hidden = !on;
    if(send) send.innerHTML = on ? '<i class="fas fa-check"></i>' : '<i class="fas fa-paper-plane"></i>';
}
function chatStartEdit(id){
    const m = chatMsgs.find(x=>x.id===id); if(!m || m.t !== loggedInTeam) return;
    if(chatPending.length){ showToast('Remove the attachments first','info',2000); return; }
    chatClosePop(); chatToggleEmoji(false);
    const i = chatEl('chat-input');
    if(!chatEditing) chatDraftHold = i.value;
    chatReply = null; chatQuoteDraft = null; chatQuoteBarClear(); chatEditing = m; chatApplyMax();
    chatEditBar(true, m);
    i.value = m.x || ''; chatAutoGrow(i); i.focus();
    try{ i.setSelectionRange(i.value.length, i.value.length); }catch(e){}
    const node = chatNodes.get(id); if(node) node.classList.add('is-editing');
}
function chatCancelEdit(){
    const m = chatEditing; if(!m) return;
    chatEditing = null;
    const node = chatNodes.get(m.id); if(node) node.classList.remove('is-editing');
    chatEditBar(false); chatApplyMax();
    const i = chatEl('chat-input'); i.value = chatDraftHold || ''; chatDraftHold = ''; chatAutoGrow(i);
}
async function chatSubmitEdit(){
    const m = chatEditing; if(!m || chatSending) return;
    const input = chatEl('chat-input'), text = input.value.trim();
    if(text === (m.x || '')){ chatCancelEdit(); return; }
    if(!text && !m.mi && !m.xq){ showToast('A message can’t be empty — delete it instead','info',2400); return; }
    chatSending = true; chatEl('chat-send').disabled = true;
    try{
        const d = await chatApi('/chat/edit','POST',{ id:m.id, text: chatWithQuote(text, m.xq) });
        m.x = text; m.ed = (d && d.ed) || Date.now();
        if(d && d.v) chatSeenVersion = d.v;
        chatCancelEdit(); chatRender();
    }catch(e){
        showToast(/not found|404|unknown|unsupported/i.test(String(e && e.message)) ? 'Editing needs the updated Worker (see docs/WORKER_CHAT_EDIT.md)' : (e.message || 'Could not edit'), 'error', 3600);
    }
    chatSending = false; chatEl('chat-send').disabled = false;
}

// ---- @mention picker (typing "@" in the composer) + inserting one ----
function chatMentionCandidates(q){
    q = String(q||'').toLowerCase();
    return Object.keys(TEAM_DISPLAY_NAMES).filter(t=>t !== loggedInTeam).map(t=>({ team:t, name:String(TEAM_DISPLAY_NAMES[t]) }))
        .filter(c=>!q || c.name.toLowerCase().includes(q))
        .sort((a,b)=>{ const sa = a.name.toLowerCase().startsWith(q) ? 0 : 1, sb = b.name.toLowerCase().startsWith(q) ? 0 : 1; return sa - sb; }).slice(0,5);
}
function chatMentionClose(){ const p = chatEl('chat-mention-pop'); if(p){ p.hidden = true; p.innerHTML = ''; } }
function chatMentionCheck(el){
    const p = chatEl('chat-mention-pop'); if(!p) return;
    const before = el.value.slice(0, el.selectionStart || 0);
    const hit = /(^|\s)@([^\s@]{0,20})$/.exec(before);
    if(!hit){ chatMentionClose(); return; }
    const list = chatMentionCandidates(hit[2]);
    if(!list.length){ chatMentionClose(); return; }
    p.innerHTML = list.map(c=>`<button type="button" onpointerdown="event.preventDefault();chatMentionPick('${c.team}')"><img src="${teamLogoUrl(c.team)}" alt="" onerror="this.style.opacity='.3'"><b style="color:${chatColor(c.team)}">${escapeHtml(c.name)}</b></button>`).join('');
    p.hidden = false;
}
function chatMentionPick(team){
    const el = chatEl('chat-input'), name = String(TEAM_DISPLAY_NAMES[team] || team);
    const pos = el.selectionStart || el.value.length, before = el.value.slice(0, pos), after = el.value.slice(pos);
    const cut = before.replace(/@[^\s@]{0,20}$/, '');
    el.value = (cut + '@' + name + ' ' + after).slice(0, chatMaxText());
    const at = Math.min(el.value.length, (cut + '@' + name + ' ').length);
    el.focus(); try{ el.setSelectionRange(at, at); }catch(e){}
    chatMentionClose(); chatAutoGrow(el);
}
// tap a name / "Mention" in the action panel
function chatMentionUser(team){
    const el = chatEl('chat-input'); if(!el || team === loggedInTeam) return;
    haptic([6]);
    const name = String(TEAM_DISPLAY_NAMES[team] || team), tag = '@' + name + ' ';
    if(el.value.toLowerCase().includes(tag.toLowerCase())){ el.focus(); return; }
    const sep = el.value && !/\s$/.test(el.value) ? ' ' : '';
    el.value = (el.value + sep + tag).slice(0, chatMaxText());
    el.focus(); try{ el.setSelectionRange(el.value.length, el.value.length); }catch(e){}
    chatAutoGrow(el);
}
// "@X mentioned you" banner for a message that just arrived while the chat is open
function chatAnnounceMentions(list){
    list.forEach(m=>{
        if(m.t === loggedInTeam || chatMentionSeen.has(m.id) || !chatMentionsMe(m)) return;
        chatMentionSeen.add(m.id);
        if(chatToastEnabled()) showToast(`🔔 ${TEAM_DISPLAY_NAMES[m.t]||m.t} mentioned you`, 'info', 2800);
        haptic([10,40,10]);
    });
}
// the unsent text is kept per account, so leaving the page / closing the app does not lose it
const chatDraftKey = ()=> 'harfs_chat_draft_' + (loggedInTeam || '');
let chatDraftTimer = null;
function chatDraftSave(v){
    clearTimeout(chatDraftTimer);
    chatDraftTimer = setTimeout(()=>{ try{ if(v) localStorage.setItem(chatDraftKey(), v); else localStorage.removeItem(chatDraftKey()); }catch(e){} }, 400);
}
function chatDraftRestore(){
    const i = chatEl('chat-input'); if(!i || i.value || chatEditing) return;
    try{ const d = localStorage.getItem(chatDraftKey()); if(d){ i.value = d; chatAutoGrow(i); } }catch(e){}
}
async function chatCopy(id){
    chatClosePop();
    const m = chatMsgs.find(x=>x.id===id); if(!m || !m.x) return;
    try{ await navigator.clipboard.writeText(m.x); showToast('Copied','success',1400); }catch(e){ showToast('Could not copy','error',1800); }
}
async function chatDelete(id){
    chatClosePop();
    if(!confirm('Delete this message for everyone?')) return;
    try{
        await chatApi('/chat/delete','POST',{ id });
        chatMsgs = chatMsgs.filter(m=>m.id!==id); delete chatReacts[id];
        chatRender();
    }catch(e){ showToast(e.message||'Could not delete','error',2600); }
}

// ---------------- search ----------------
function chatToggleSearch(){
    const bar = chatEl('chat-searchbar'); if(!bar) return;
    clearTimeout(bar._t);
    if(bar.hidden || bar.classList.contains('leaving')){ bar.classList.remove('leaving'); bar.hidden = false; chatEl('chat-search').focus({ preventScroll:true }); requestAnimationFrame(chatSettlePage); return; }
    bar.classList.add('leaving');
    chatEl('chat-search').blur(); setTimeout(chatSettlePage, 300);
    bar._t = setTimeout(()=>{ bar.hidden = true; bar.classList.remove('leaving'); }, 220);
    chatEl('chat-search').value = ''; chatSearch = ''; chatRender();
}
function chatSearchInput(v){ chatSearch = v || ''; chatRender(); }
// matches: "3 / 12" with arrows. Up = older, down = newer; it starts on the newest one.
let chatHits = [], chatHitId = null, chatHitQ = '', chatHitTimer = 0;
function chatSearchSync(q, found){
    const fresh = q !== chatHitQ;
    chatHitQ = q; chatHits = found;
    if(fresh || !found.includes(chatHitId)) chatHitId = found.length ? found[found.length - 1] : null;
    chatSearchPaint();
    if(fresh){ clearTimeout(chatHitTimer); if(chatHitId) chatHitTimer = setTimeout(()=>chatJumpTo(chatHitId), 260); }
}
function chatSearchPaint(){
    const i = chatHits.indexOf(chatHitId), n = chatEl('chat-search-n');
    if(n) n.textContent = chatHitQ ? (chatHits.length ? `${i + 1} / ${chatHits.length}` : '0') : '';
    document.querySelectorAll('#chat-messages .chat-item.is-cur').forEach(el=>el.classList.remove('is-cur'));
    const cur = chatHitId && chatNodes.get(chatHitId); if(cur) cur.classList.add('is-cur');
    document.querySelectorAll('#chat-searchbar .cs-nav').forEach(b=>{ b.disabled = chatHits.length < 2; });
}
function chatSearchStep(dir){
    if(!chatHits.length) return;
    haptic([6]);
    const i = chatHits.indexOf(chatHitId);
    chatHitId = chatHits[(i + dir + chatHits.length) % chatHits.length];
    chatSearchPaint(); chatJumpTo(chatHitId);
}

// ---------------- emoji panel (composer) ----------------
// every emoji (Unicode list), one string per category
const CHAT_EMOJI = [
 "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 🫠 😉 😊 😇 🥰 😍 🤩 😘 😗 ☺️ 😚 😙 🥲 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🫢 🫣 🤫 🤔 🫡 🤐 🤨 😐 😑 😶 🫥 😶‍🌫️ 😏 😒 🙄 😬 😮‍💨 🤥 🫨 🙂‍↔️ 🙂‍↕️ 😌 😔 😪 🤤 😴 🫩 😷 🤒 🤕 🤢 🤮 🤧 🥵 🥶 🥴 😵 😵‍💫 🤯 🤠 🥳 🥸 😎 🤓 🧐 😕 🫤 😟 🙁 ☹️ 😮 😯 😲 😳 🥺 🥹 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 ☠️ 💩 🤡 👹 👺 👻 👽 👾 🤖 😺 😸 😹 😻 😼 😽 🙀 😿 😾 🙈 🙉 🙊 💌 💘 💝 💖 💗 💓 💞 💕 💟 ❣️ 💔 ❤️‍🔥 ❤️‍🩹 ❤️ 🩷 🧡 💛 💚 💙 🩵 💜 🤎 🖤 🩶 🤍 💋 💯 💢 💥 💫 💦 💨 🕳️ 💬 👁️‍🗨️ 🗨️ 🗯️ 💭 💤",
 "👋 🤚 🖐️ ✋ 🖖 🫱 🫲 🫳 🫴 🫷 🫸 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 🖕 👇 ☝️ 🫵 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 🫶 👐 🤲 🤝 🙏 ✍️ 💅 🤳 💪 🦾 🦿 🦵 🦶 👂 🦻 👃 🧠 🫀 🫁 🦷 🦴 👀 👁️ 👅 👄 🫦 👶 🧒 👦 👧 🧑 👱 👨 🧔 🧔‍♂️ 🧔‍♀️ 👨‍🦰 👨‍🦱 👨‍🦳 👨‍🦲 👩 👩‍🦰 🧑‍🦰 👩‍🦱 🧑‍🦱 👩‍🦳 🧑‍🦳 👩‍🦲 🧑‍🦲 👱‍♀️ 👱‍♂️ 🧓 👴 👵 🙍 🙍‍♂️ 🙍‍♀️ 🙎 🙎‍♂️ 🙎‍♀️ 🙅 🙅‍♂️ 🙅‍♀️ 🙆 🙆‍♂️ 🙆‍♀️ 💁 💁‍♂️ 💁‍♀️ 🙋 🙋‍♂️ 🙋‍♀️ 🧏 🧏‍♂️ 🧏‍♀️ 🙇 🙇‍♂️ 🙇‍♀️ 🤦 🤦‍♂️ 🤦‍♀️ 🤷 🤷‍♂️ 🤷‍♀️ 🧑‍⚕️ 👨‍⚕️ 👩‍⚕️ 🧑‍🎓 👨‍🎓 👩‍🎓 🧑‍🏫 👨‍🏫 👩‍🏫 🧑‍⚖️ 👨‍⚖️ 👩‍⚖️ 🧑‍🌾 👨‍🌾 👩‍🌾 🧑‍🍳 👨‍🍳 👩‍🍳 🧑‍🔧 👨‍🔧 👩‍🔧 🧑‍🏭 👨‍🏭 👩‍🏭 🧑‍💼 👨‍💼 👩‍💼 🧑‍🔬 👨‍🔬 👩‍🔬 🧑‍💻 👨‍💻 👩‍💻 🧑‍🎤 👨‍🎤 👩‍🎤 🧑‍🎨 👨‍🎨 👩‍🎨 🧑‍✈️ 👨‍✈️ 👩‍✈️ 🧑‍🚀 👨‍🚀 👩‍🚀 🧑‍🚒 👨‍🚒 👩‍🚒 👮 👮‍♂️ 👮‍♀️ 🕵️ 🕵️‍♂️ 🕵️‍♀️ 💂 💂‍♂️ 💂‍♀️ 🥷 👷 👷‍♂️ 👷‍♀️ 🫅 🤴 👸 👳 👳‍♂️ 👳‍♀️ 👲 🧕 🤵 🤵‍♂️ 🤵‍♀️ 👰 👰‍♂️ 👰‍♀️ 🤰 🫃 🫄 🤱 👩‍🍼 👨‍🍼 🧑‍🍼 👼 🎅 🤶 🧑‍🎄 🦸 🦸‍♂️ 🦸‍♀️ 🦹 🦹‍♂️ 🦹‍♀️ 🧙 🧙‍♂️ 🧙‍♀️ 🧚 🧚‍♂️ 🧚‍♀️ 🧛 🧛‍♂️ 🧛‍♀️ 🧜 🧜‍♂️ 🧜‍♀️ 🧝 🧝‍♂️ 🧝‍♀️ 🧞 🧞‍♂️ 🧞‍♀️ 🧟 🧟‍♂️ 🧟‍♀️ 🧌 💆 💆‍♂️ 💆‍♀️ 💇 💇‍♂️ 💇‍♀️ 🚶 🚶‍♂️ 🚶‍♀️ 🚶‍➡️ 🚶‍♀️‍➡️ 🚶‍♂️‍➡️ 🧍 🧍‍♂️ 🧍‍♀️ 🧎 🧎‍♂️ 🧎‍♀️ 🧎‍➡️ 🧎‍♀️‍➡️ 🧎‍♂️‍➡️ 🧑‍🦯 🧑‍🦯‍➡️ 👨‍🦯 👨‍🦯‍➡️ 👩‍🦯 👩‍🦯‍➡️ 🧑‍🦼 🧑‍🦼‍➡️ 👨‍🦼 👨‍🦼‍➡️ 👩‍🦼 👩‍🦼‍➡️ 🧑‍🦽 🧑‍🦽‍➡️ 👨‍🦽 👨‍🦽‍➡️ 👩‍🦽 👩‍🦽‍➡️ 🏃 🏃‍♂️ 🏃‍♀️ 🏃‍➡️ 🏃‍♀️‍➡️ 🏃‍♂️‍➡️ 💃 🕺 🕴️ 👯 👯‍♂️ 👯‍♀️ 🧖 🧖‍♂️ 🧖‍♀️ 🧗 🧗‍♂️ 🧗‍♀️ 🤺 🏇 ⛷️ 🏂 🏌️ 🏌️‍♂️ 🏌️‍♀️ 🏄 🏄‍♂️ 🏄‍♀️ 🚣 🚣‍♂️ 🚣‍♀️ 🏊 🏊‍♂️ 🏊‍♀️ ⛹️ ⛹️‍♂️ ⛹️‍♀️ 🏋️ 🏋️‍♂️ 🏋️‍♀️ 🚴 🚴‍♂️ 🚴‍♀️ 🚵 🚵‍♂️ 🚵‍♀️ 🤸 🤸‍♂️ 🤸‍♀️ 🤼 🤼‍♂️ 🤼‍♀️ 🤽 🤽‍♂️ 🤽‍♀️ 🤾 🤾‍♂️ 🤾‍♀️ 🤹 🤹‍♂️ 🤹‍♀️ 🧘 🧘‍♂️ 🧘‍♀️ 🛀 🛌 🧑‍🤝‍🧑 👭 👫 👬 💏 👩‍❤️‍💋‍👨 👨‍❤️‍💋‍👨 👩‍❤️‍💋‍👩 💑 👩‍❤️‍👨 👨‍❤️‍👨 👩‍❤️‍👩 👨‍👩‍👦 👨‍👩‍👧 👨‍👩‍👧‍👦 👨‍👩‍👦‍👦 👨‍👩‍👧‍👧 👨‍👨‍👦 👨‍👨‍👧 👨‍👨‍👧‍👦 👨‍👨‍👦‍👦 👨‍👨‍👧‍👧 👩‍👩‍👦 👩‍👩‍👧 👩‍👩‍👧‍👦 👩‍👩‍👦‍👦 👩‍👩‍👧‍👧 👨‍👦 👨‍👦‍👦 👨‍👧 👨‍👧‍👦 👨‍👧‍👧 👩‍👦 👩‍👦‍👦 👩‍👧 👩‍👧‍👦 👩‍👧‍👧 🗣️ 👤 👥 🫂 👪 🧑‍🧑‍🧒 🧑‍🧑‍🧒‍🧒 🧑‍🧒 🧑‍🧒‍🧒 👣 🫆",
 "🐵 🐒 🦍 🦧 🐶 🐕 🦮 🐕‍🦺 🐩 🐺 🦊 🦝 🐱 🐈 🐈‍⬛ 🦁 🐯 🐅 🐆 🐴 🫎 🫏 🐎 🦄 🦓 🦌 🦬 🐮 🐂 🐃 🐄 🐷 🐖 🐗 🐽 🐏 🐑 🐐 🐪 🐫 🦙 🦒 🐘 🦣 🦏 🦛 🐭 🐁 🐀 🐹 🐰 🐇 🐿️ 🦫 🦔 🦇 🐻 🐻‍❄️ 🐨 🐼 🦥 🦦 🦨 🦘 🦡 🐾 🦃 🐔 🐓 🐣 🐤 🐥 🐦 🐧 🕊️ 🦅 🦆 🦢 🦉 🦤 🪶 🦩 🦚 🦜 🪽 🐦‍⬛ 🪿 🐦‍🔥 🐸 🐊 🐢 🦎 🐍 🐲 🐉 🦕 🦖 🐳 🐋 🐬 🦭 🐟 🐠 🐡 🦈 🐙 🐚 🪸 🪼 🦀 🦞 🦐 🦑 🦪 🐌 🦋 🐛 🐜 🐝 🪲 🐞 🦗 🪳 🕷️ 🕸️ 🦂 🦟 🪰 🪱 🦠 💐 🌸 💮 🪷 🏵️ 🌹 🥀 🌺 🌻 🌼 🌷 🪻 🌱 🪴 🌲 🌳 🌴 🌵 🌾 🌿 ☘️ 🍀 🍁 🍂 🍃 🪹 🪺 🍄 🪾",
 "🍇 🍈 🍉 🍊 🍋 🍋‍🟩 🍌 🍍 🥭 🍎 🍏 🍐 🍑 🍒 🍓 🫐 🥝 🍅 🫒 🥥 🥑 🍆 🥔 🥕 🌽 🌶️ 🫑 🥒 🥬 🥦 🧄 🧅 🥜 🫘 🌰 🫚 🫛 🍄‍🟫 🫜 🍞 🥐 🥖 🫓 🥨 🥯 🥞 🧇 🧀 🍖 🍗 🥩 🥓 🍔 🍟 🍕 🌭 🥪 🌮 🌯 🫔 🥙 🧆 🥚 🍳 🥘 🍲 🫕 🥣 🥗 🍿 🧈 🧂 🥫 🍱 🍘 🍙 🍚 🍛 🍜 🍝 🍠 🍢 🍣 🍤 🍥 🥮 🍡 🥟 🥠 🥡 🍦 🍧 🍨 🍩 🍪 🎂 🍰 🧁 🥧 🍫 🍬 🍭 🍮 🍯 🍼 🥛 ☕ 🫖 🍵 🍶 🍾 🍷 🍸 🍹 🍺 🍻 🥂 🥃 🫗 🥤 🧋 🧃 🧉 🧊 🥢 🍽️ 🍴 🥄 🔪 🫙 🏺",
 "🌍 🌎 🌏 🌐 🗺️ 🗾 🧭 🏔️ ⛰️ 🌋 🗻 🏕️ 🏖️ 🏜️ 🏝️ 🏞️ 🏟️ 🏛️ 🏗️ 🧱 🪨 🪵 🛖 🏘️ 🏚️ 🏠 🏡 🏢 🏣 🏤 🏥 🏦 🏨 🏩 🏪 🏫 🏬 🏭 🏯 🏰 💒 🗼 🗽 ⛪ 🕌 🛕 🕍 ⛩️ 🕋 ⛲ ⛺ 🌁 🌃 🏙️ 🌄 🌅 🌆 🌇 🌉 ♨️ 🎠 🛝 🎡 🎢 💈 🎪 🚂 🚃 🚄 🚅 🚆 🚇 🚈 🚉 🚊 🚝 🚞 🚋 🚌 🚍 🚎 🚐 🚑 🚒 🚓 🚔 🚕 🚖 🚗 🚘 🚙 🛻 🚚 🚛 🚜 🏎️ 🏍️ 🛵 🦽 🦼 🛺 🚲 🛴 🛹 🛼 🚏 🛣️ 🛤️ 🛢️ ⛽ 🛞 🚨 🚥 🚦 🛑 🚧 ⚓ 🛟 ⛵ 🛶 🚤 🛳️ ⛴️ 🛥️ 🚢 ✈️ 🛩️ 🛫 🛬 🪂 💺 🚁 🚟 🚠 🚡 🛰️ 🚀 🛸 🛎️ 🧳 ⌛ ⏳ ⌚ ⏰ ⏱️ ⏲️ 🕰️ 🕛 🕧 🕐 🕜 🕑 🕝 🕒 🕞 🕓 🕟 🕔 🕠 🕕 🕡 🕖 🕢 🕗 🕣 🕘 🕤 🕙 🕥 🕚 🕦 🌑 🌒 🌓 🌔 🌕 🌖 🌗 🌘 🌙 🌚 🌛 🌜 🌡️ ☀️ 🌝 🌞 🪐 ⭐ 🌟 🌠 🌌 ☁️ ⛅ ⛈️ 🌤️ 🌥️ 🌦️ 🌧️ 🌨️ 🌩️ 🌪️ 🌫️ 🌬️ 🌀 🌈 🌂 ☂️ ☔ ⛱️ ⚡ ❄️ ☃️ ⛄ ☄️ 🔥 💧 🌊",
 "🎃 🎄 🎆 🎇 🧨 ✨ 🎈 🎉 🎊 🎋 🎍 🎎 🎏 🎐 🎑 🧧 🎀 🎁 🎗️ 🎟️ 🎫 🎖️ 🏆 🏅 🥇 🥈 🥉 ⚽ ⚾ 🥎 🏀 🏐 🏈 🏉 🎾 🥏 🎳 🏏 🏑 🏒 🥍 🏓 🏸 🥊 🥋 🥅 ⛳ ⛸️ 🎣 🤿 🎽 🎿 🛷 🥌 🎯 🪀 🪁 🔫 🎱 🔮 🪄 🎮 🕹️ 🎰 🎲 🧩 🧸 🪅 🪩 🪆 ♠️ ♥️ ♦️ ♣️ ♟️ 🃏 🀄 🎴 🎭 🖼️ 🎨 🧵 🪡 🧶 🪢",
 "👓 🕶️ 🥽 🥼 🦺 👔 👕 👖 🧣 🧤 🧥 🧦 👗 👘 🥻 🩱 🩲 🩳 👙 👚 🪭 👛 👜 👝 🛍️ 🎒 🩴 👞 👟 🥾 🥿 👠 👡 🩰 👢 🪮 👑 👒 🎩 🎓 🧢 🪖 ⛑️ 📿 💄 💍 💎 🔇 🔈 🔉 🔊 📢 📣 📯 🔔 🔕 🎼 🎵 🎶 🎙️ 🎚️ 🎛️ 🎤 🎧 📻 🎷 🪗 🎸 🎹 🎺 🎻 🪕 🥁 🪘 🪇 🪈 🪉 📱 📲 ☎️ 📞 📟 📠 🔋 🪫 🔌 💻 🖥️ 🖨️ ⌨️ 🖱️ 🖲️ 💽 💾 💿 📀 🧮 🎥 🎞️ 📽️ 🎬 📺 📷 📸 📹 📼 🔍 🔎 🕯️ 💡 🔦 🏮 🪔 📔 📕 📖 📗 📘 📙 📚 📓 📒 📃 📜 📄 📰 🗞️ 📑 🔖 🏷️ 💰 🪙 💴 💵 💶 💷 💸 💳 🧾 💹 ✉️ 📧 📨 📩 📤 📥 📦 📫 📪 📬 📭 📮 🗳️ ✏️ ✒️ 🖋️ 🖊️ 🖌️ 🖍️ 📝 💼 📁 📂 🗂️ 📅 📆 🗒️ 🗓️ 📇 📈 📉 📊 📋 📌 📍 📎 🖇️ 📏 📐 ✂️ 🗃️ 🗄️ 🗑️ 🔒 🔓 🔏 🔐 🔑 🗝️ 🔨 🪓 ⛏️ ⚒️ 🛠️ 🗡️ ⚔️ 💣 🪃 🏹 🛡️ 🪚 🔧 🪛 🔩 ⚙️ 🗜️ ⚖️ 🦯 🔗 ⛓️‍💥 ⛓️ 🪝 🧰 🧲 🪜 🪏 ⚗️ 🧪 🧫 🧬 🔬 🔭 📡 💉 🩸 💊 🩹 🩼 🩺 🩻 🚪 🛗 🪞 🪟 🛏️ 🛋️ 🪑 🚽 🪠 🚿 🛁 🪤 🪒 🧴 🧷 🧹 🧺 🧻 🪣 🧼 🫧 🪥 🧽 🧯 🛒 🚬 ⚰️ 🪦 ⚱️ 🧿 🪬 🗿 🪧 🪪",
 "🏧 🚮 🚰 ♿ 🚹 🚺 🚻 🚼 🚾 🛂 🛃 🛄 🛅 ⚠️ 🚸 ⛔ 🚫 🚳 🚭 🚯 🚱 🚷 📵 🔞 ☢️ ☣️ ⬆️ ↗️ ➡️ ↘️ ⬇️ ↙️ ⬅️ ↖️ ↕️ ↔️ ↩️ ↪️ ⤴️ ⤵️ 🔃 🔄 🔙 🔚 🔛 🔜 🔝 🛐 ⚛️ 🕉️ ✡️ ☸️ ☯️ ✝️ ☦️ ☪️ ☮️ 🕎 🔯 🪯 ♈ ♉ ♊ ♋ ♌ ♍ ♎ ♏ ♐ ♑ ♒ ♓ ⛎ 🔀 🔁 🔂 ▶️ ⏩ ⏭️ ⏯️ ◀️ ⏪ ⏮️ 🔼 ⏫ 🔽 ⏬ ⏸️ ⏹️ ⏺️ ⏏️ 🎦 🔅 🔆 📶 🛜 📳 📴 ♀️ ♂️ ⚧️ ✖️ ➕ ➖ ➗ 🟰 ♾️ ‼️ ⁉️ ❓ ❔ ❕ ❗ 〰️ 💱 💲 ⚕️ ♻️ ⚜️ 🔱 📛 🔰 ⭕ ✅ ☑️ ✔️ ❌ ❎ ➰ ➿ 〽️ ✳️ ✴️ ❇️ ©️ ®️ ™️ 🫟 #️⃣ *️⃣ 0️⃣ 1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣ 6️⃣ 7️⃣ 8️⃣ 9️⃣ 🔟 🔠 🔡 🔢 🔣 🔤 🅰️ 🆎 🅱️ 🆑 🆒 🆓 ℹ️ 🆔 Ⓜ️ 🆕 🆖 🅾️ 🆗 🅿️ 🆘 🆙 🆚 🈁 🈂️ 🈷️ 🈶 🈯 🉐 🈹 🈚 🈲 🉑 🈸 🈴 🈳 ㊗️ ㊙️ 🈺 🈵 🔴 🟠 🟡 🟢 🔵 🟣 🟤 ⚫ ⚪ 🟥 🟧 🟨 🟩 🟦 🟪 🟫 ⬛ ⬜ ◼️ ◻️ ◾ ◽ ▪️ ▫️ 🔶 🔷 🔸 🔹 🔺 🔻 💠 🔘 🔳 🔲",
 "🏁 🚩 🎌 🏴 🏳️ 🏳️‍🌈 🏳️‍⚧️ 🏴‍☠️ 🇦🇨 🇦🇩 🇦🇪 🇦🇫 🇦🇬 🇦🇮 🇦🇱 🇦🇲 🇦🇴 🇦🇶 🇦🇷 🇦🇸 🇦🇹 🇦🇺 🇦🇼 🇦🇽 🇦🇿 🇧🇦 🇧🇧 🇧🇩 🇧🇪 🇧🇫 🇧🇬 🇧🇭 🇧🇮 🇧🇯 🇧🇱 🇧🇲 🇧🇳 🇧🇴 🇧🇶 🇧🇷 🇧🇸 🇧🇹 🇧🇻 🇧🇼 🇧🇾 🇧🇿 🇨🇦 🇨🇨 🇨🇩 🇨🇫 🇨🇬 🇨🇭 🇨🇮 🇨🇰 🇨🇱 🇨🇲 🇨🇳 🇨🇴 🇨🇵 🇨🇶 🇨🇷 🇨🇺 🇨🇻 🇨🇼 🇨🇽 🇨🇾 🇨🇿 🇩🇪 🇩🇬 🇩🇯 🇩🇰 🇩🇲 🇩🇴 🇩🇿 🇪🇦 🇪🇨 🇪🇪 🇪🇬 🇪🇭 🇪🇷 🇪🇸 🇪🇹 🇪🇺 🇫🇮 🇫🇯 🇫🇰 🇫🇲 🇫🇴 🇫🇷 🇬🇦 🇬🇧 🇬🇩 🇬🇪 🇬🇫 🇬🇬 🇬🇭 🇬🇮 🇬🇱 🇬🇲 🇬🇳 🇬🇵 🇬🇶 🇬🇷 🇬🇸 🇬🇹 🇬🇺 🇬🇼 🇬🇾 🇭🇰 🇭🇲 🇭🇳 🇭🇷 🇭🇹 🇭🇺 🇮🇨 🇮🇩 🇮🇪 🇮🇱 🇮🇲 🇮🇳 🇮🇴 🇮🇶 🇮🇷 🇮🇸 🇮🇹 🇯🇪 🇯🇲 🇯🇴 🇯🇵 🇰🇪 🇰🇬 🇰🇭 🇰🇮 🇰🇲 🇰🇳 🇰🇵 🇰🇷 🇰🇼 🇰🇾 🇰🇿 🇱🇦 🇱🇧 🇱🇨 🇱🇮 🇱🇰 🇱🇷 🇱🇸 🇱🇹 🇱🇺 🇱🇻 🇱🇾 🇲🇦 🇲🇨 🇲🇩 🇲🇪 🇲🇫 🇲🇬 🇲🇭 🇲🇰 🇲🇱 🇲🇲 🇲🇳 🇲🇴 🇲🇵 🇲🇶 🇲🇷 🇲🇸 🇲🇹 🇲🇺 🇲🇻 🇲🇼 🇲🇽 🇲🇾 🇲🇿 🇳🇦 🇳🇨 🇳🇪 🇳🇫 🇳🇬 🇳🇮 🇳🇱 🇳🇴 🇳🇵 🇳🇷 🇳🇺 🇳🇿 🇴🇲 🇵🇦 🇵🇪 🇵🇫 🇵🇬 🇵🇭 🇵🇰 🇵🇱 🇵🇲 🇵🇳 🇵🇷 🇵🇸 🇵🇹 🇵🇼 🇵🇾 🇶🇦 🇷🇪 🇷🇴 🇷🇸 🇷🇺 🇷🇼 🇸🇦 🇸🇧 🇸🇨 🇸🇩 🇸🇪 🇸🇬 🇸🇭 🇸🇮 🇸🇯 🇸🇰 🇸🇱 🇸🇲 🇸🇳 🇸🇴 🇸🇷 🇸🇸 🇸🇹 🇸🇻 🇸🇽 🇸🇾 🇸🇿 🇹🇦 🇹🇨 🇹🇩 🇹🇫 🇹🇬 🇹🇭 🇹🇯 🇹🇰 🇹🇱 🇹🇲 🇹🇳 🇹🇴 🇹🇷 🇹🇹 🇹🇻 🇹🇼 🇹🇿 🇺🇦 🇺🇬 🇺🇲 🇺🇳 🇺🇸 🇺🇾 🇺🇿 🇻🇦 🇻🇨 🇻🇪 🇻🇬 🇻🇮 🇻🇳 🇻🇺 🇼🇫 🇼🇸 🇽🇰 🇾🇪 🇾🇹 🇿🇦 🇿🇲 🇿🇼 🏴󠁧󠁢󠁥󠁮󠁧󠁿 🏴󠁧󠁢󠁳󠁣󠁴󠁿 🏴󠁧󠁢󠁷󠁬󠁳󠁿"
].map(s => s.split(' '));
const CHAT_EMOJI_TABS = ["😀", "👋", "🐵", "🍇", "🌍", "🎃", "👓", "🏧", "🏁"];
// ---------------- emoji | GIF panel (one build, used by the Chat and by the magazine comments) ----------------
// ctx 'chat' | 'mag' → EP[ctx] says which input it types into and what tapping a saved GIF does.
const EP = {
    chat:{ id:'chat-emoji', btn:'chat-emoji-btn', mode:'emoji', tab:0,
           input:() => chatEl('chat-input'), changed:el => chatAutoGrow(el), max:() => chatMaxText(), pick:id => chatGifSend(id), prog:f => chatSetProgress(f) },
    mag: { id:'mag-emoji', btn:'mag-emoji-btn', mode:'emoji', tab:0,
           input:() => document.getElementById('mag-c-input'), changed:() => magComposerChanged(), max:() => MAG_COMMENT_MAX, pick:id => magGifPick(id), prog:f => { if(f === 0.02) showToast('در حال ساخت GIF…','info',2000); } }
};
const epEl = c => document.getElementById(EP[c].id);
function chatToggleEmoji(force){ epToggle('chat', force); }
function epToggle(c, force){
    const x = EP[c], p = epEl(c); if(!p) return;
    const shown = !p.hidden && !p.classList.contains('closing');
    const open = force === undefined ? !shown : !!force;
    const b = document.getElementById(x.btn); if(b) b.classList.toggle('on', open);
    if(!open && !shown) return;
    clearTimeout(p._t); p.classList.toggle('closing', !open);
    if(open){ p.hidden = false; epRender(c); }
    else p._t = setTimeout(() => { p.hidden = true; p.classList.remove('closing'); chatGifRelease(); }, 220);
}
function epRender(c){
    const x = EP[c], p = epEl(c);
    p.innerHTML = `<div class="chat-emoji-pages" data-mode="${x.mode}">
        <div class="chat-emoji-page">
            <div class="chat-emoji-tabs">${CHAT_EMOJI_TABS.map((t,i)=>`<button type="button" onclick="epGo('${c}',${i})">${t}</button>`).join('')}</div>
            <div class="chat-emoji-view"></div>
        </div>
        <div class="chat-emoji-page chat-gif-page">
            <div class="chat-gif-head"><b>My GIFs</b><label class="chat-gif-add" aria-label="Add a GIF"><i class="fas fa-plus"></i><input type="file" accept="image/gif,image/webp,image/png,image/jpeg,video/*" onchange="epGifPick('${c}',event)" hidden></label></div>
            <div class="chat-gif-grid" data-ep="${c}"></div>
        </div>
    </div>
    <div class="chat-emoji-sw" data-mode="${x.mode}"><span class="chat-sw-hl"></span>
        <button type="button" data-m="emoji" onclick="epMode('${c}','emoji')"><i class="far fa-face-smile"></i><span>Emoji</span></button>
        <button type="button" data-m="gif" onclick="epMode('${c}','gif')"><i class="fas fa-film"></i><span>GIF</span></button>
    </div>`;
    epPaint(c);
    if(x.mode === 'gif') epGifRender(c);
}
function chatEmojiGo(i){ epGo('chat', i); }
// the categories are one connected list: scrolling past the end of one carries straight on into the next; the tabs follow, and a tab jumps there
function epGo(c, i){
    const x = EP[c], p = epEl(c); if(!p || i < 0 || i >= CHAT_EMOJI.length) return;
    const g = p.querySelector('.chat-emoji-grid'), first = g && g.querySelector(`[data-cat="${i}"]`); if(!first) return;
    x.tab = i; epTabs(c);
    const top = Math.max(0, first.offsetTop - 4); if(g.scrollTo) g.scrollTo({ top, behavior:'smooth' }); else g.scrollTop = top;
}
function epTabs(c){
    const x = EP[c], p = epEl(c); if(!p) return;
    const tabs = p.querySelectorAll('.chat-emoji-tabs button');
    tabs.forEach((b,i) => b.classList.toggle('on', i === x.tab));
    const tr = p.querySelector('.chat-emoji-tabs'), on = tabs[x.tab];      // (scrollIntoView would also slide the clipped panel sideways onto the GIF page)
    if(tr && on){ const left = on.offsetLeft - (tr.clientWidth - on.offsetWidth) / 2; if(tr.scrollTo) tr.scrollTo({ left, behavior:'smooth' }); else tr.scrollLeft = left; }
    p.scrollLeft = 0;
}
function epPaint(c){
    const x = EP[c], p = epEl(c);
    const g = document.createElement('div'); g.className = 'chat-emoji-grid';
    g.innerHTML = CHAT_EMOJI.map((cat, ci) => cat.map((e, k) => `<button type="button"${k === 0 ? ` data-cat="${ci}"` : ''} onclick="epInsert('${c}','${e}')">${e}</button>`).join('')).join('<i class="chat-emoji-gap" aria-hidden="true"></i>');
    p.querySelector('.chat-emoji-view').replaceChildren(g);
    let tick = 0;
    g.addEventListener('scroll', () => {
        if(tick) return;
        tick = requestAnimationFrame(() => {
            tick = 0; let cur = 0; p.scrollLeft = 0;
            g.querySelectorAll('[data-cat]').forEach(b => { if(b.offsetTop <= g.scrollTop + 28) cur = +b.dataset.cat; });
            if(cur !== x.tab){ x.tab = cur; epTabs(c); }
        });
    }, { passive:true });
    x.tab = 0; epTabs(c);
}
function epInsert(c, e){
    const x = EP[c], i = x.input(); if(!i) return;
    const a = i.selectionStart == null ? i.value.length : i.selectionStart, b = i.selectionEnd == null ? a : i.selectionEnd;
    if(i.value.length - (b-a) + e.length > x.max()) return;
    i.value = i.value.slice(0,a) + e + i.value.slice(b); i.selectionStart = i.selectionEnd = a + e.length;
    x.changed(i);
}
// the two bubbles inside the panel: Emoji | GIF — the pages slide, the highlight glides
function chatEmojiSetMode(m){ return epMode('chat', m); }
async function epMode(c, mode){
    const x = EP[c]; if(mode === x.mode) return;
    haptic([6]);
    if(mode === 'gif') await epGifRender(c);                  // the page is filled before it slides in
    x.mode = mode;
    const p = epEl(c); if(!p) return;
    const pg = p.querySelector('.chat-emoji-pages'), sw = p.querySelector('.chat-emoji-sw');
    if(pg) pg.dataset.mode = mode;
    if(sw) sw.dataset.mode = mode;
}

// ---------------- my GIFs (saved on this device, per account) ----------------
// A GIF / picture / short video (turned into a GIF, like in the magazine comments) is added once and stays in the list; hold a picture in the
// chat and "Save GIF" puts it here too. Tap a GIF to use it, hold it to take it out of the list.
const CHAT_GIF_DB = 'harfs_chat_gifs';
let chatGifUrls = [];
const chatGifMap = new Map();
function chatGifDb(){
    if(!chatGifDb.p) chatGifDb.p = new Promise((res, rej) => {
        if(!window.indexedDB){ rej(new Error('no indexedDB')); return; }
        const r = indexedDB.open(CHAT_GIF_DB, 1);
        r.onupgradeneeded = () => { const st = r.result.createObjectStore('g', { keyPath:'id' }); st.createIndex('team', 'team'); };
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return chatGifDb.p;
}
async function chatGifAll(){
    const db = await chatGifDb();
    return new Promise((res, rej) => { const q = db.transaction('g').objectStore('g').index('team').getAll(loggedInTeam || ''); q.onsuccess = () => res((q.result || []).sort((a,b) => b.ts - a.ts)); q.onerror = () => rej(q.error); });
}
async function chatGifGet(id){ const db = await chatGifDb(); return new Promise((res, rej) => { const q = db.transaction('g').objectStore('g').get(id); q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error); }); }
async function chatGifPut(rec){ const db = await chatGifDb(); return new Promise((res, rej) => { const t = db.transaction('g', 'readwrite'); t.objectStore('g').put(rec); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }
async function chatGifDel(id){ const db = await chatGifDb(); return new Promise((res, rej) => { const t = db.transaction('g', 'readwrite'); t.objectStore('g').delete(id); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }
async function chatGifId(blob){
    let h;
    try{ const d = await crypto.subtle.digest('SHA-1', await blob.arrayBuffer()); h = [...new Uint8Array(d)].slice(0, 10).map(b => b.toString(16).padStart(2, '0')).join(''); }
    catch(e){ h = blob.size + '-' + Date.now().toString(36); }
    return (loggedInTeam || '') + ':' + h;
}
function chatGifRelease(){ chatGifUrls.forEach(u => URL.revokeObjectURL(u)); chatGifUrls = []; }
async function epGifRender(c){
    const p = epEl(c), g = p && p.querySelector('.chat-gif-grid'); if(!g) return;
    let list = [];
    try{ list = await chatGifAll(); }
    catch(e){ g.innerHTML = '<div class="chat-gif-empty"><i class="fas fa-triangle-exclamation"></i><span>This browser can’t keep GIFs</span></div>'; return; }
    chatGifRelease(); chatGifMap.clear();
    if(!list.length){ g.innerHTML = '<div class="chat-gif-empty"><i class="fas fa-film"></i><span>No GIFs yet — tap + to add one, or hold a picture in the chat and choose Save GIF</span></div>'; return; }
    g.innerHTML = list.map(r => {
        const u = URL.createObjectURL(r.blob); chatGifUrls.push(u); chatGifMap.set(r.id, r);
        return `<button type="button" class="chat-gif-tile" data-id="${escapeHtml(r.id)}"><img src="${u}" alt="" draggable="false"></button>`;
    }).join('');
}
function epGifRefresh(){ Object.keys(EP).forEach(c => { const p = epEl(c); if(p && !p.hidden && EP[c].mode === 'gif') epGifRender(c); }); }
async function chatGifSave(blob, name, mime){
    if(!loggedInTeam){ showToast('Log in first','error',2000); return false; }
    const id = await chatGifId(blob);
    if(await chatGifGet(id)){ showToast('Already in your GIFs','info',1800); return false; }
    await chatGifPut({ id, team:loggedInTeam, blob, name: name || 'gif', mime: mime || blob.type || 'image/gif', ts:Date.now() });
    showToast('Saved to your GIFs','success',1600);
    epGifRefresh();
    return true;
}
async function epGifPick(c, ev){
    const file = ev.target.files && ev.target.files[0]; ev.target.value = ''; if(!file) return;
    const x = EP[c];
    try{
        let blob = file, name = file.name || 'gif';
        if(file.type.startsWith('video/')){
            if(typeof HarfsGif === 'undefined') throw new Error('Video to GIF is not ready yet');
            if(file.size > 150 * 1048576) throw new Error('This video is too big');
            x.prog(0.02);
            blob = await HarfsGif.fromVideo(file, { maxSeconds:10, maxBytes:3600000, onProgress:f => x.prog(f * 0.95) });
            name = name.replace(/\.\w+$/, '') + '.gif';
        } else if(!/^image\//.test(file.type)) throw new Error('Pick a GIF, a picture or a short video');
        else if(file.size > 8 * 1048576) throw new Error('A GIF can be 8 MB at most');
        await chatGifSave(blob, name, blob.type);
        epMode(c, 'gif');
    }catch(e){ showToast(e.message || 'Could not add the GIF','error',3200); }
    if(c === 'chat') chatSetProgress(null);
}
// hold a picture / GIF someone sent → it joins my list
async function chatSaveGifFrom(id){
    chatClosePop();
    const m = chatMsgs.find(x => x.id === id); if(!m || m.k !== 'image' || !m.mi) return;
    try{ const url = await chatBlob(m); const blob = await (await fetch(url)).blob(); await chatGifSave(blob, m.mn || 'gif', chatSafeType(m)); }
    catch(e){ showToast('Could not save it','error',2400); }
}
async function chatGifSend(id){
    if(chatSending) return;
    if(chatEditing){ showToast('Finish editing first','info',1800); return; }
    if(!loggedInTeam || !harfsSessionToken){ showToast('Log in to use the chat','error',2400); return; }
    const rec = chatGifMap.get(id); if(!rec) return;
    chatSending = true; chatEl('chat-send').disabled = true;
    try{
        const media = await chatUpload({ blob:rec.blob, name: rec.name || 'gif.gif', mime: rec.mime || 'image/gif' });
        await chatPost({ text: chatWithQuote(''), media, replyTo: chatReply ? chatReply.id : null });
        chatCancelReply(); chatToggleEmoji(false); chatSentFx();
    }catch(e){ showToast(e.message || 'Could not send the GIF','error',3200); }
    chatSetProgress(null);
    chatSending = false; chatEl('chat-send').disabled = false;
}
async function chatGifRemove(id){
    const ok = await showConfirm({ icon:'🗑️', title:'Remove this GIF?', message:'It only leaves your own list.', okLabel:'Remove', okColor:'red' });
    if(!ok) return;
    try{ await chatGifDel(id); epGifRefresh(); }catch(e){ showToast('Could not remove it','error',2200); }
}
(function chatGifTiles(){
    let timer = 0, held = false, x = 0, y = 0;
    const tile = e => e.target.closest && e.target.closest('.chat-gif-grid .chat-gif-tile');
    const cancel = () => { clearTimeout(timer); timer = 0; };
    document.addEventListener('pointerdown', e => {
        cancel(); held = false; const t = tile(e); if(!t) return;
        x = e.clientX; y = e.clientY;
        timer = setTimeout(() => { timer = 0; held = true; haptic([12]); chatGifRemove(t.dataset.id); }, 600);
    }, true);
    document.addEventListener('pointermove', e => { if(timer && Math.hypot(e.clientX - x, e.clientY - y) > 10) cancel(); }, true);
    ['pointerup','pointercancel'].forEach(n => document.addEventListener(n, cancel, true));
    document.addEventListener('click', e => {
        const t = tile(e); if(!t) return;
        if(held){ held = false; e.preventDefault(); return; }
        const c = t.closest('.chat-gif-grid').dataset.ep || 'chat';
        EP[c].pick(t.dataset.id);
    });
    document.addEventListener('contextmenu', e => { if(tile(e)) e.preventDefault(); });
})();

// ---------------- composing ----------------
function chatAutoGrow(el){
    el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 110) + 'px'; chatToggleMic();
    const left = chatMaxText() - el.value.length, c = chatEl('chat-count');
    if(c){ c.hidden = left > 50; c.textContent = left; c.classList.toggle('low', left <= 15); }
    if(!chatEditing) chatDraftSave(el.value);
    chatMentionCheck(el);
}
function chatKey(e){ if(e.key==='Escape'){ if(!chatEl('chat-mention-pop').hidden){ chatMentionClose(); return; } if(chatEditing){ chatCancelEdit(); return; } } if(e.key==='Enter' && !e.shiftKey && !e.isComposing && window.matchMedia('(hover:hover)').matches){ e.preventDefault(); chatSend(); } }
function chatToggleMic(){
    const has = !!(chatEl('chat-input').value.trim() || chatPending.length);
    chatEl('chat-mic').style.display = has ? 'none' : '';
    chatEl('chat-send').style.display = has ? '' : 'none';
}
function chatKindOf(mime){ mime = String(mime||''); return mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : 'file'; }

// photos are shrunk in the browser (max 1600 px, JPEG) so they send fast; GIFs / PNGs with transparency stay as they are
async function chatPrepareImage(file){
    if(!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 250*1024) return file;
    try{
        const bmp = await createImageBitmap(file, { imageOrientation:'from-image' });
        const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas'); c.width = Math.round(bmp.width*k); c.height = Math.round(bmp.height*k);
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        const blob = await new Promise(r=>c.toBlob(r,'image/jpeg',0.82));
        if(blob && blob.size < file.size){
            return new File([blob], file.name.replace(/\.\w+$/,'')+'.jpg', { type:'image/jpeg' });
        }
    }catch(e){}
    return file;
}
async function chatPickFiles(ev){
    const files = [...(ev.target.files||[])]; ev.target.value = '';
    for(let f of files){
        if(chatPending.length >= CHAT_MAX_ATTACH){ showToast(`At most ${CHAT_MAX_ATTACH} files at once`,'info',2200); break; }
        f = await chatPrepareImage(f);
        if(f.size > CHAT_MAX_FILE){ showToast(`"${f.name}" is bigger than ${chatSize(CHAT_MAX_FILE)}`,'error',3200); continue; }
        const mime = f.type || 'application/octet-stream';
        chatPending.push({ blob:f, name:f.name || 'file', mime, kind:chatKindOf(mime), url: /^(image|video)\//.test(mime) ? URL.createObjectURL(f) : '' });
    }
    chatRenderAttach();
}
function chatRenderAttach(){
    const bar = chatEl('chat-attachbar');
    if(!chatPending.length){ bar.hidden = true; bar.innerHTML = ''; chatToggleMic(); return; }
    bar.hidden = false;
    bar.innerHTML = chatPending.map((a,i)=>`<div class="chat-att">
        ${a.kind==='image' ? `<img src="${a.url}" alt="">` : a.kind==='video' ? `<video src="${a.url}" muted></video>` : `<i class="fas ${a.kind==='audio'?'fa-music':chatFileIcon(a.name)}"></i>`}
        <span dir="auto">${escapeHtml(a.name)}</span>
        <button type="button" onclick="chatRemoveAttach(${i})" aria-label="Remove"><i class="fas fa-xmark"></i></button></div>`).join('');
    chatToggleMic();
}
function chatRemoveAttach(i){ const a = chatPending[i]; if(a && a.url) URL.revokeObjectURL(a.url); chatPending.splice(i,1); chatRenderAttach(); }

function chatSetProgress(f){
    const p = chatEl('chat-progress'); if(!p) return;
    if(f == null){ p.hidden = true; return; }
    p.hidden = false; chatEl('chat-progress-bar').style.width = Math.round(f*100) + '%';
}
function chatUpload(a){
    return new Promise((resolve,reject)=>{
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${HARFS_AUTH_API}/chat/upload?n=${encodeURIComponent(a.name).slice(0,180)}`);
        xhr.setRequestHeader('Authorization', ghAuthHeader());
        xhr.setRequestHeader('Content-Type', a.mime || 'application/octet-stream');
        xhr.upload.onprogress = e=>{ if(e.lengthComputable) chatSetProgress(e.loaded/e.total); };
        xhr.onload = ()=>{
            let d = {}; try{ d = JSON.parse(xhr.responseText); }catch(e){}
            if(xhr.status >= 200 && xhr.status < 300 && d.ok) resolve({ id:d.id, kind:d.kind, name:a.name, size:a.blob.size, mime:a.mime });
            else reject(new Error(d.error || ('Upload failed ('+xhr.status+')')));
        };
        xhr.onerror = ()=>reject(new Error('Network error while uploading'));
        xhr.send(a.blob);
    });
}
async function chatPost(payload){
    const d = await chatApi('/chat/send','POST',payload);
    chatMerge([d.message]);
    if(d.v) chatSeenVersion = d.v;
    chatRender();
    chatScrollBottom(true);
    chatMarkReadSoon();
}
async function chatSend(){
    if(chatSending) return;
    if(chatEditing) return chatSubmitEdit();
    const input = chatEl('chat-input');
    const text = input.value.trim();
    if(!text && !chatPending.length) return;
    chatSending = true; chatEl('chat-send').disabled = true;
    try{
        const replyTo = chatReply ? chatReply.id : null;
        if(!chatPending.length){
            await chatPost({ text: chatWithQuote(text), replyTo });
        } else {
            let first = true;
            while(chatPending.length){
                const a = chatPending[0];
                const media = await chatUpload(a);
                await chatPost({ text: first ? chatWithQuote(text) : '', media, replyTo: first?replyTo:null });
                if(a.url) URL.revokeObjectURL(a.url);
                chatPending.shift(); first = false; chatRenderAttach();
            }
        }
        input.value = ''; chatAutoGrow(input); chatCancelReply(); chatToggleEmoji(false);
        chatSentFx();
    }catch(e){
        showToast(e.message || 'Could not send','error',3200);
    }
    chatSetProgress(null);
    chatSending = false; chatEl('chat-send').disabled = false;
}

// little "sent" animation on the composer (CSS: .chat-row.sent)
function chatSentFx(){
    const row = chatEl('chat-row'); if(!row) return;
    row.classList.remove('sent'); void row.offsetWidth; row.classList.add('sent');
    setTimeout(()=>row.classList.remove('sent'), 600);
}

// ---------------- voice messages ----------------
function chatFmtSec(s){ return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); }
async function chatRecStart(){
    if(chatRec) return;
    if(!navigator.mediaDevices || !window.MediaRecorder){ showToast('Voice messages are not supported in this browser','error',3000); return; }
    let stream;
    try{ stream = await navigator.mediaDevices.getUserMedia({ audio:true }); }
    catch(e){ showToast('Microphone permission is needed','error',3000); return; }
    const types = ['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg;codecs=opus'];
    const mt = types.find(t=>MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
    const rec = mt ? new MediaRecorder(stream, { mimeType:mt }) : new MediaRecorder(stream);
    chatRec = { rec, stream, chunks:[], t0:Date.now(), cancelled:false, send:false, timer:null };
    rec.ondataavailable = e=>{ if(e.data && e.data.size) chatRec && chatRec.chunks.push(e.data); };
    rec.onstop = chatRecFinished;
    rec.start(250);
    chatEl('chat-row').hidden = true; chatEl('chat-rec').hidden = false;
    chatRec.timer = setInterval(()=>{
        const s = Math.round((Date.now()-chatRec.t0)/1000);
        chatEl('chat-rec-time').textContent = chatFmtSec(s);
        if(s >= CHAT_MAX_REC_S) chatRecSend();
    }, 250);
}
function chatRecTeardown(){
    if(!chatRec) return;
    clearInterval(chatRec.timer);
    try{ chatRec.stream.getTracks().forEach(t=>t.stop()); }catch(e){}
    chatEl('chat-rec').hidden = true; chatEl('chat-row').hidden = false; chatEl('chat-rec-time').textContent = '0:00';
}
function chatRecCancel(){
    if(!chatRec) return;
    chatRec.cancelled = true;
    try{ if(chatRec.rec.state !== 'inactive') chatRec.rec.stop(); }catch(e){}
    chatRecTeardown(); chatRec = null;
}
function chatRecSend(){
    if(!chatRec || chatRec.send) return;
    chatRec.send = true;
    try{ chatRec.rec.stop(); }catch(e){ chatRecCancel(); }
}
async function chatRecFinished(){
    const r = chatRec; if(!r) return;
    const mime = (r.rec.mimeType || 'audio/webm').split(';')[0];
    const blob = new Blob(r.chunks, { type:mime });
    const secs = (Date.now()-r.t0)/1000;
    chatRecTeardown(); chatRec = null;
    if(r.cancelled || !r.send) return;
    if(secs < 0.6 || blob.size < 500){ showToast('Hold on a little longer to record','info',1800); return; }
    const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
    chatSending = true; chatEl('chat-send').disabled = true;
    try{
        const media = await chatUpload({ blob, name:`voice-${Date.now()}.${ext}`, mime });
        await chatPost({ text: chatWithQuote(''), media, replyTo: chatReply ? chatReply.id : null });
        chatCancelReply();
    }catch(e){ showToast(e.message || 'Could not send the voice message','error',3200); }
    chatSetProgress(null);
    chatSending = false; chatEl('chat-send').disabled = false;
}

// ---------------- full-screen picture viewer ----------------
async function chatOpenViewer(id){
    const m = chatMsgs.find(x=>x.id===id); if(!m) return;
    try{
        const url = await chatBlob(m);
        chatEl('chat-viewer-body').innerHTML = `<img src="${url}" alt=""><a class="chat-viewer-dl" href="${url}" download="${escapeHtml(m.mn||'image')}" onclick="event.stopPropagation()"><i class="fas fa-download"></i></a>`;
        chatEl('chat-viewer').classList.add('open');
    }catch(e){ showToast('Could not open the picture','error',2400); }
}
function chatCloseViewer(){ chatEl('chat-viewer').classList.remove('open'); chatEl('chat-viewer-body').innerHTML = ''; }

// ---------------- read marker + unread badge ----------------
let chatReadTimer = null;
function chatMarkReadSoon(){
    if(!chatOpen || document.hidden || !chatLoaded) return;
    clearTimeout(chatReadTimer);
    chatReadTimer = setTimeout(async()=>{
        if(!chatOpen || !chatIsNearBottom()) return;
        const newest = chatMsgs.length ? chatMsgs[chatMsgs.length-1].ts : 0;
        if(newest <= chatReadTs) return;
        chatReadTs = newest;
        chatSetUnread(0);
        try{ await chatApi('/chat/read','POST',{ ts:newest }); }catch(e){ chatReadTs = 0; }
    }, 400);
}
async function chatRefreshUnread(announce){
    const d = await chatApi('/chat/unread');
    const prev = chatUnread;
    chatSetUnread(d.count || 0);
    if(announce && !chatOpen && d.count > prev && d.last && chatToastEnabled()){
        const asked = chatMentionsMe({ x:String(d.last.p||''), t:d.last.t });
        showToast(`${asked ? '🔔' : '💬'} ${TEAM_DISPLAY_NAMES[d.last.t]||d.last.t}${asked ? ' mentioned you' : ''}: ${d.last.p}`, 'info', 3200);
    }
}
function chatSetUnread(n){
    chatUnread = n;
    const show = n > 0 && chatBadgeEnabled();
    const b = chatEl('chat-tile-badge');
    if(b){ b.hidden = !show; b.textContent = n > 99 ? '99+' : n; }
    try{
        if(show && 'setAppBadge' in navigator) navigator.setAppBadge(n).catch(()=>{});
        else if('clearAppBadge' in navigator) navigator.clearAppBadge().catch(()=>{});
    }catch(e){}
}
// used by Settings → Notifications
function chatSetBadgeEnabled(on){ try{ localStorage.setItem(CHAT_BADGE_KEY, on?'1':'0'); }catch(e){} chatSetUnread(chatUnread); }
function chatSetToastEnabled(on){ try{ localStorage.setItem(CHAT_TOAST_KEY, on?'1':'0'); }catch(e){} }

// ============================================================
// GAME — Full Offline Multi-Game Engine + Auto-Update & New-Game Sync
// ============================================================
// The games now live INSIDE this repository (folder below, next to index.html) instead of the separate "Game" repo.
// If you rename the folder (e.g. to 'games'), change GAME_DIR here AND GAME_DIR in sw.js — nothing else.
const GAME_DIR = 'Game-main/';
const GAME_URL = new URL(GAME_DIR, document.baseURI).href;   // same-origin → works on GitHub Pages sub-paths, custom domains and localhost
const GAME_IDB_NAME = 'harfs_offline_games_v1';
const GAME_CACHE_BUCKET = 'harfs-games-v1';
let gameFrame = null;
let gameSlowTimer = null;
let gameActiveUrl = (()=>{ const u = localStorage.getItem('harfs_active_game_url'); return (u && u.startsWith(GAME_URL)) ? u : GAME_URL; })();   // an old saved link to another site is ignored
let gameCatalog = []; // [{ id, title, url, hash, updatedAt, ready }]
let gameSyncInFlight = false;

function openGameIdb(){
    return new Promise(resolve=>{
        if(!('indexedDB' in window)) return resolve(null);
        try{
            const req = indexedDB.open(GAME_IDB_NAME, 1);
            req.onupgradeneeded = e=>{
                const db = e.target.result;
                if(!db.objectStoreNames.contains('pages')) db.createObjectStore('pages');
                if(!db.objectStoreNames.contains('meta'))  db.createObjectStore('meta');
            };
            req.onsuccess = ()=>resolve(req.result);
            req.onerror   = ()=>resolve(null);
        }catch(e){ resolve(null); }
    });
}
async function gameIdbGet(store, key){
    const db = await openGameIdb(); if(!db) return null;
    return new Promise(resolve=>{
        try{
            const tx = db.transaction(store, 'readonly');
            const r = tx.objectStore(store).get(key);
            r.onsuccess = ()=>resolve(r.result ?? null);
            r.onerror   = ()=>resolve(null);
        }catch(e){ resolve(null); }
    });
}
async function gameIdbSet(store, key, val){
    const db = await openGameIdb(); if(!db) return false;
    return new Promise(resolve=>{
        try{
            const tx = db.transaction(store, 'readwrite');
            tx.objectStore(store).put(val, key);
            tx.oncomplete = ()=>resolve(true);
            tx.onerror    = ()=>resolve(false);
        }catch(e){ resolve(false); }
    });
}

function gameFastHash(str){
    let h1 = 0xdeadbeef ^ str.length, h2 = 0x41c6ce57 ^ str.length;
    for(let i = 0, ch; i < str.length; i++){
        ch = str.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

function normalizeGameUrl(u, base){
    try{
        const parsed = new URL(u, base || GAME_URL);
        parsed.hash = '';
        return parsed.href;
    }catch(e){ return u; }
}

// Fetches a single HTML game page, inlines its external CSS & JS and caches
// images/audio so the resulting HTML runs 100% offline via iframe.srcdoc!
// Also returns any sub-game links discovered inside the HTML/JS.
async function gameBundlePage(pageUrl, isRootHub = false){
    const normUrl = normalizeGameUrl(pageUrl);
    const res = await fetch(normUrl, { cache: 'no-cache', mode: 'cors' });
    if(!res.ok) throw new Error('HTTP ' + res.status);
    const rawHtml = await res.text();

    if('caches' in window){
        try{
            const c = await caches.open(GAME_CACHE_BUCKET);
            await c.put(normUrl, new Response(rawHtml, { headers:{ 'Content-Type':'text/html; charset=utf-8' } }));
        }catch(e){}
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(rawHtml, 'text/html');
    const pageTitle = (doc.querySelector('title') && doc.querySelector('title').textContent.trim()) || (isRootHub ? 'HARFS Game Center' : normUrl.split('/').filter(Boolean).pop());

    // Discover sub-games linked from the hub (<a href>, <iframe src>, data-url, data-game, or inline JS paths)
    const discoveredUrls = new Set();
    const rootOrigin = new URL(GAME_URL).origin;
    const addCandidate = (rawHref, labelHint)=>{
        if(!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:') || rawHref.startsWith('mailto:') || rawHref.startsWith('data:')) return;
        try{
            const full = new URL(rawHref, normUrl);
            if(full.origin !== rootOrigin || !full.href.startsWith(GAME_URL)) return;   // only pages inside the games folder
            const p = full.pathname.toLowerCase();
            if(p.endsWith('.css') || p.endsWith('.js') || p.endsWith('.png') || p.endsWith('.jpg') || p.endsWith('.jpeg') || p.endsWith('.webp') || p.endsWith('.svg') || p.endsWith('.gif') || p.endsWith('.mp3') || p.endsWith('.wav') || p.endsWith('.ogg') || p.endsWith('.woff') || p.endsWith('.woff2') || p.endsWith('.ttf') || p.endsWith('.ico') || p.endsWith('.json')) return;
            full.hash = '';
            if(full.href !== normUrl) discoveredUrls.add(JSON.stringify({ url: full.href, title: labelHint || '' }));
        }catch(e){}
    };

    if(isRootHub){
        doc.querySelectorAll('a[href], [data-game-url], [data-href], [data-url], iframe[src]').forEach(el=>{
            const u = el.getAttribute('href') || el.getAttribute('data-game-url') || el.getAttribute('data-href') || el.getAttribute('data-url') || el.getAttribute('src');
            const txt = (el.textContent || el.getAttribute('title') || el.getAttribute('aria-label') || '').trim().slice(0, 40);
            addCandidate(u, txt);
        });
        // Also scan inline scripts for relative .html or game folder paths
        const htmlAndJs = rawHtml;
        const relHtmlRe = new RegExp("[\x27\x22]([a-zA-Z0-9_.-]+\.html)[\x27\x22]", "g");
        let m;
        while((m = relHtmlRe.exec(htmlAndJs)) !== null){
            addCandidate(m[1], '');
        }
        // Check if an optional games.json or games-manifest.json exists alongside GAME_URL
        for(const mf of ['games.json', 'games-manifest.json']){
            try{
                const mfUrl = new URL(mf, normUrl).href;
                const mfRes = await fetch(mfUrl, { cache:'no-cache' }).catch(()=>null);
                if(mfRes && mfRes.ok){
                    const mfData = await mfRes.json().catch(()=>null);
                    const arr = Array.isArray(mfData) ? mfData : (mfData && Array.isArray(mfData.games) ? mfData.games : []);
                    arr.forEach(item=>{
                        if(typeof item === 'string') addCandidate(item, '');
                        else if(item && item.url) addCandidate(item.url, item.title || item.name || '');
                    });
                }
            }catch(e){}
        }
    }

    // Ensure <base href> is present so any relative assets resolve properly
    let baseEl = doc.querySelector('base');
    if(!baseEl){
        baseEl = doc.createElement('base');
        doc.head.insertBefore(baseEl, doc.head.firstChild);
    }
    baseEl.setAttribute('href', normUrl);

    // Inline external stylesheets
    const links = Array.from(doc.querySelectorAll('link[rel="stylesheet"][href]'));
    let combinedAssetsHashInput = rawHtml;
    for(const link of links){
        try{
            const cssUrl = new URL(link.getAttribute('href'), normUrl).href;
            const cssRes = await fetch(cssUrl, { cache:'no-cache' });
            if(cssRes.ok){
                const cssTxt = await cssRes.text();
                combinedAssetsHashInput += cssTxt;
                if('caches' in window){
                    const c = await caches.open(GAME_CACHE_BUCKET);
                    await c.put(cssUrl, new Response(cssTxt, { headers:{ 'Content-Type':'text/css' } }));
                }
                const st = doc.createElement('style');
                st.textContent = cssTxt;
                link.replaceWith(st);
            }
        }catch(e){}
    }

    // Inline external scripts
    const scripts = Array.from(doc.querySelectorAll('script[src]'));
    for(const scr of scripts){
        try{
            const jsUrl = new URL(scr.getAttribute('src'), normUrl).href;
            const jsRes = await fetch(jsUrl, { cache:'no-cache' });
            if(jsRes.ok){
                const jsTxt = await jsRes.text();
                combinedAssetsHashInput += jsTxt;
                if('caches' in window){
                    const c = await caches.open(GAME_CACHE_BUCKET);
                    await c.put(jsUrl, new Response(jsTxt, { headers:{ 'Content-Type':'application/javascript' } }));
                }
                const inl = doc.createElement('script');
                Array.from(scr.attributes).forEach(attr=>{
                    if(attr.name !== 'src') inl.setAttribute(attr.name, attr.value);
                });
                inl.textContent = jsTxt;
                scr.replaceWith(inl);
            }
        }catch(e){}
    }

    // Cache images & audio in Service Worker Cache (and inline small same-origin images as data URLs if possible)
    if('caches' in window){
        try{
            const c = await caches.open(GAME_CACHE_BUCKET);
            const mediaEls = Array.from(doc.querySelectorAll('img[src], audio[src], source[src]'));
            await Promise.all(mediaEls.map(async el=>{
                const rawSrc = el.getAttribute('src');
                if(!rawSrc || rawSrc.startsWith('data:') || rawSrc.startsWith('blob:')) return;
                try{
                    const mUrl = new URL(rawSrc, normUrl).href;
                    const mRes = await fetch(mUrl, { cache:'no-cache' });
                    if(mRes && mRes.ok){
                        await c.put(mUrl, mRes.clone());
                        const blob = await mRes.blob();
                        if(blob.size > 0 && blob.size < 350000){
                            const dataUrl = await new Promise(r=>{
                                const fr = new FileReader();
                                fr.onload = ()=>r(fr.result);
                                fr.onerror = ()=>r(null);
                                fr.readAsDataURL(blob);
                            });
                            if(dataUrl) el.setAttribute('src', dataUrl);
                        }
                    }
                }catch(e){}
            }));
        }catch(e){}
    }

    // Inject offline navigation bridge so links between games inside the iframe work 100% offline
    const bridgeScript = doc.createElement('script');
    bridgeScript.textContent = `
(function(){
  document.addEventListener('click', function(e){
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if(!a) return;
    var href = a.getAttribute('href');
    if(!href || href.startsWith('#') || href.startsWith('javascript:')) return;
    try{
      var full = new URL(href, document.baseURI).href;
      if(window.parent && window.parent !== window){
        e.preventDefault(); e.stopPropagation();
        window.parent.postMessage({ type:'harfs-game-navigate', url:full }, '*');
      }
    }catch(err){}
  }, true);
})();`;
    doc.body.appendChild(bridgeScript);

    const bundledHtml = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
    const contentHash = gameFastHash(combinedAssetsHashInput);

    const pageRecord = {
        url: normUrl,
        title: pageTitle,
        hash: contentHash,
        updatedAt: Date.now(),
        html: bundledHtml
    };
    await gameIdbSet('pages', normUrl, pageRecord);

    return {
        record: pageRecord,
        subGames: Array.from(discoveredUrls).map(s=>JSON.parse(s))
    };
}

// Listen for in-iframe navigation between cached games
window.addEventListener('message', e=>{
    if(e && e.data && e.data.type === 'harfs-game-navigate' && e.data.url){
        gameSelectUrl(e.data.url);
    }
});

function gameT(key, fallback){
    return (typeof window.harfsT === 'function') ? window.harfsT(key) : fallback;
}

function gameUpdateHudUI(){
    const pill = chatEl('game-status-pill');
    const ic   = chatEl('game-status-icon');
    const dot  = chatEl('game-status-dot');
    const list = chatEl('game-hub-list');
    const titleEl = chatEl('game-hub-title');
    const syncLbl = chatEl('game-hub-sync-label');

    if(titleEl) titleEl.textContent = '🎮 ' + gameT('game_hub_title', 'Games Library');
    if(syncLbl) syncLbl.textContent = gameSyncInFlight ? gameT('game_checking_short', 'Syncing…') : gameT('game_check_updates', 'Check Updates');

    const readyCount = gameCatalog.filter(g=>g.ready).length;
    const online = navigator.onLine;
    if(pill){
        pill.classList.toggle('is-offline', !online);
        pill.classList.toggle('is-syncing', gameSyncInFlight);
        pill.classList.toggle('is-ready', readyCount > 0);
        const statusTitle = gameSyncInFlight
            ? gameT('game_checking_short', 'Syncing…')
            : (!online && readyCount > 0)
                ? gameT('game_offline_mode_badge', 'Offline Mode')
                : (readyCount > 0 ? gameT('game_offline_ready', 'Offline Ready') : gameT('game_online_only', 'Online'));
        pill.title = statusTitle;
        pill.setAttribute('aria-label', statusTitle);
    }
    if(ic){
        if(gameSyncInFlight) ic.className = 'fas fa-rotate fa-spin';
        else if(!online) ic.className = 'fas fa-bolt';
        else if(readyCount > 0) ic.className = 'fas fa-cloud-arrow-down';
        else ic.className = 'fas fa-wifi';
    }
    if(dot){
        dot.style.background = gameSyncInFlight ? '#38bdf8' : (readyCount > 0 ? '#22c55e' : (online ? '#fbbf24' : '#ef4444'));
    }

    if(list){
        if(!gameCatalog.length){
            list.innerHTML = `<div class="game-hub-empty">${gameT('game_checking', 'Caching games for offline play…')}</div>`;
        } else {
            list.innerHTML = gameCatalog.map(g=>{
                const isAct = normalizeGameUrl(g.url) === normalizeGameUrl(gameActiveUrl);
                return `<div class="game-hub-item ${isAct?'active':''}" onclick="gameSelectUrl('${escapeHtml(g.url)}')">
                    <div class="game-hub-ic"><i class="fas ${g.isRoot ? 'fa-gamepad' : 'fa-bolt'}"></i></div>
                    <div class="game-hub-info">
                        <div class="game-hub-name">${escapeHtml(g.title || 'Game')}</div>
                        <div class="game-hub-meta ${g.ready?'ready':''}">
                            <i class="fas ${g.ready?'fa-circle-check':'fa-cloud'}"></i>
                            <span>${g.ready ? gameT('game_offline_ready','Offline Ready') : gameT('game_online_only','Caching…')}</span>
                        </div>
                    </div>
                </div>`;
            }).join('');
        }
    }
}

function gameToggleHubDrawer(force){
    const d = chatEl('game-hub-drawer');
    if(!d) return;
    const show = force !== undefined ? force : d.hidden;
    d.hidden = !show;
    if(show) gameUpdateHudUI();
}

async function gameLoadCatalogFromIdb(){
    const saved = await gameIdbGet('meta', 'catalog');
    const own = Array.isArray(saved) ? saved.filter(g => g && typeof g.url === 'string' && g.url.startsWith(GAME_URL)) : [];
    if(own.length){
        gameCatalog = own;
    } else {
        gameCatalog = [{ id: GAME_URL, title: 'HARFS Game Center', url: GAME_URL, hash: '', ready: false, isRoot: true }];
    }
    for(const item of gameCatalog){
        const p = await gameIdbGet('pages', normalizeGameUrl(item.url));
        item.ready = !!(p && p.html);
        if(p && p.title && (!item.title || item.title === 'Game')) item.title = p.title;
    }
    gameUpdateHudUI();
}

// Syncs the main Game Hub and all discovered sub-games when online;
// detects if any game was updated or if a new game was added!
async function gameSyncOffline({ manual = false, silent = false } = {}){
    await gameLoadCatalogFromIdb();
    if(!navigator.onLine){
        if(manual) showToast('⚡ ' + gameT('game_offline_mode_badge', 'Offline mode active — playing from cache'), 'info', 2400);
        return;
    }
    if(gameSyncInFlight) return;
    gameSyncInFlight = true;
    gameUpdateHudUI();
    if(manual) showToast('🔄 ' + gameT('game_checking', 'Checking for game updates…'), 'info', 1800);

    try{
        const prevByUrl = new Map(gameCatalog.map(g=>[normalizeGameUrl(g.url), g]));
        let newGamesCount = 0;
        let updatedGamesCount = 0;

        // 1. Bundle root Game Hub
        const rootRes = await gameBundlePage(GAME_URL, true);
        const rootNorm = normalizeGameUrl(GAME_URL);
        const prevRoot = prevByUrl.get(rootNorm);
        if(prevRoot && prevRoot.hash && prevRoot.hash !== rootRes.record.hash){
            updatedGamesCount++;
        }

        const nextCatalog = [{
            id: rootNorm,
            title: rootRes.record.title || 'HARFS Game Center',
            url: rootNorm,
            hash: rootRes.record.hash,
            updatedAt: rootRes.record.updatedAt,
            ready: true,
            isRoot: true
        }];

        // 2. Bundle every discovered sub-game so ALL games work offline
        for(const sub of rootRes.subGames){
            const subNorm = normalizeGameUrl(sub.url);
            if(nextCatalog.some(x=>x.url === subNorm)) continue;
            const prevSub = prevByUrl.get(subNorm);
            try{
                const subRes = await gameBundlePage(subNorm, false);
                if(!prevSub) newGamesCount++;
                else if(prevSub.hash && prevSub.hash !== subRes.record.hash) updatedGamesCount++;
                nextCatalog.push({
                    id: subNorm,
                    title: sub.title || subRes.record.title || 'Game',
                    url: subNorm,
                    hash: subRes.record.hash,
                    updatedAt: subRes.record.updatedAt,
                    ready: true,
                    isRoot: false
                });
            }catch(e){
                if(prevSub) nextCatalog.push(prevSub);
            }
        }

        gameCatalog = nextCatalog;
        await gameIdbSet('meta', 'catalog', gameCatalog);

        if(newGamesCount > 0 && !silent){
            showToast('🎮 ' + gameT('game_new_added_toast', 'New game found & saved for offline play!'), 'success', 3200);
        } else if(updatedGamesCount > 0 && !silent){
            showToast('🎮 ' + gameT('game_updated_toast', 'Games updated to the latest version!'), 'success', 3200);
            // If currently viewing the updated game, refresh smoothly
            if(document.getElementById('game-screen')?.classList.contains('active') && manual){
                gameReload();
            }
        } else if(manual){
            showToast('✅ ' + gameT('game_up_to_date', 'All games are up to date & ready offline!'), 'success', 2400);
        }
    }catch(e){
        if(manual) showToast(gameT('game_sync_err', 'Could not check updates right now'), 'error', 2400);
    }finally{
        gameSyncInFlight = false;
        gameUpdateHudUI();
    }
}

function openGamePage(){
    navigate('game');
    gamePreviewsInit();
    const v = chatEl('game-hub-view');
    if(v){ v.classList.remove('in'); void v.offsetWidth; v.classList.add('in'); }
    // keep the offline copies of the games fresh in the background
    gameLoadCatalogFromIdb().then(()=>{ if(navigator.onLine) gameSyncOffline({ manual:false, silent:true }); });
}
// the animated previews and the drifting background of the Games page (same ones the old game hub had)
let gamePreviewsOn = false;
function gamePreviewsInit(){
    const n = (v) => v.toLocaleString('fa-IR'), put = (id, t) => { const el = chatEl('gh-' + id); if(el) el.textContent = t; };
    if(gamePreviewsOn) return;
    gamePreviewsOn = true;
    const sc = document.createElement('script'); sc.src = GAME_DIR + 'previews.js'; sc.onerror = () => { gamePreviewsOn = false; sc.remove(); };
    document.body.appendChild(sc);
    const bg = document.createElement('div'); bg.id = 'gh-bg'; bg.setAttribute('aria-hidden', 'true');
    const sym = [['#3ddc97','<path d="M12 3.5 21 19.5H3z"/>'], ['#ff4d5e','<circle cx="12" cy="12" r="8.5"/>'], ['#4aa3ff','<path d="M5 5l14 14M19 5L5 19"/>'], ['#ff6ec7','<rect x="4" y="4" width="16" height="16" rx="1.2"/>']];
    for(let i = 0; i < 9; i++){
        const [col, path] = sym[i % 4], s = 24 + Math.random() * 30;
        bg.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 24 24" style="left:${Math.random() * 92}%;width:${s}px;height:${s}px;color:${col};--dx:${(Math.random() - .5) * 90}px;animation-duration:${13 + Math.random() * 15}s;animation-delay:${-Math.random() * 24}s">${path}</svg>`);
    }
    document.body.appendChild(bg);
    const screen = chatEl('game-screen');
    const sync = () => { const on = screen.classList.contains('active') && !screen.classList.contains('playing'); bg.classList.toggle('show', on); gameOrbs(on); };
    new MutationObserver(sync).observe(screen, { attributes:true, attributeFilter:['class'] });
    sync();
}
function gameSetPlaying(on){
    document.body.classList.toggle('game-fs', on);       // header capsule folds away, CD and Profile bubbles hide
    chatEl('game-screen')?.classList.toggle('playing', on);
    if(typeof betaNavSync === 'function') betaNavSync();
}
function gamePlay(path){
    haptic([8]);
    gameStop();
    chatEl('game-fab')?.classList.remove('gone');
    gameSetPlaying(true);
    gameStart(new URL(path, GAME_URL).href);
    gameEnterFullscreen();
}
// the games run inside this page: they ask for the league's team list (names + logos) through this
window.harfsLeagueInfo = () => ({ names: TEAM_NAMES.slice(), disp: Object.assign({}, TEAM_DISPLAY_NAMES) });
// the games' own "back" link returns to the Games page (not the old hub inside the frame)
function gameHookBack(f){
    let ok = false;
    try{
        f.contentDocument.addEventListener('click', e => {
            if(e.target.closest?.('a[href="../"]')){ e.preventDefault(); gameExit(); }
        }, true);
        ok = !!f.contentDocument.body;
    }catch(e){}
    chatEl('game-fab')?.classList.toggle('gone', ok);   // the floating button stays only if the game can't be reached
}
function gameExit(){
    haptic([6]);
    gameMenu(false); gameStop(); gameLeaveFullscreen(); gameSetPlaying(false);
}
// ---------- Records bubble: the best result of every game, across all teams ----------
// The shared table lives on the Worker (docs/WORKER_GAME_RECORDS.md). Until it is added, this phone's records are shown.
const GAME_RECS = [
    { id:'tetris',  name:'تتریس', icon:'🧱' },
    { id:'g2048',   name:'2048', icon:'🔢' },
    { id:'mines',   name:'مین‌روب', icon:'💣', time:true },
    { id:'sudoku',  name:'سودوکو', icon:'✏️', time:true }
];
function gameMyRecords(){
    const num = k => { try{ return +localStorage.getItem(k) || 0; }catch(e){ return 0; } };
    const time = k => { try{ const a = JSON.parse(localStorage.getItem(k) || '[]').filter(r => r.d === 0).map(r => r.t); return a.length ? Math.min(...a) : 0; }catch(e){ return 0; } };
    return { tetris:num('tetris-best-v2'), g2048:num('g2048-best'), mines:time('ms-records'), sudoku:time('sd-records') };
}
async function gameSharedRecords(mine){
    const url = `${HARFS_AUTH_API}/game-records`;
    if(typeof loggedInTeam !== 'undefined' && loggedInTeam){
        const scores = Object.fromEntries(Object.entries(mine).filter(([, v]) => v > 0));
        if(Object.keys(scores).length) await fetch(url, { method:'POST', headers:{ 'Content-Type':'application/json', Authorization:ghAuthHeader() }, body:JSON.stringify({ scores }) }).catch(()=>{});
    }
    const res = await fetch(url, { cache:'no-store' });
    const d = await res.json();
    if(!res.ok || !d.ok || !d.records) throw new Error('no records');
    return d.records;
}
function gameRecordsPaint(recs, shared){
    const fa = v => v.toLocaleString('fa-IR', { useGrouping:false });
    const show = (g, v) => { if(!g.time) return fa(v); const s = Math.floor(v / 1000); return fa(Math.floor(s / 60)) + ':' + (s % 60 < 10 ? fa(0) : '') + fa(s % 60); };
    chatEl('gh-rec-list').innerHTML = GAME_RECS.map((g, i) => {
        const r = recs[g.id] || {};
        const who = r.v && r.team ? `<img src="${escapeHtml(teamLogoUrl(r.team))}" alt="" onerror="this.remove()"><span>${escapeHtml(String(r.team))}</span>` : '';
        return `<div class="gh-rec-row" style="--i:${i}"><i>${g.icon}</i><b>${g.name}</b><em class="gh-rec-who">${who}</em><strong>${r.v ? show(g, r.v) : '—'}</strong></div>`;
    }).join('');
    chatEl('gh-rec-note').textContent = shared ? 'بهترین رکورد بین همهٔ تیم‌ها' : 'فعلاً فقط رکوردهای همین گوشی';
}
function gameRecords(open = true){
    const box = chatEl('gh-rec'); if(!box) return;
    haptic([6]);
    box.classList.toggle('show', open);
    if(!open) return;
    const mine = gameMyRecords();
    gameRecordsPaint(Object.fromEntries(Object.entries(mine).map(([k, v]) => [k, { v }])), false);
    gameSharedRecords(mine).then(r => gameRecordsPaint(r, true)).catch(()=>{});
}
// Games page: Profile and the CD glide away, Back-home (right) and Records (left) take their places
let gameTitleRect = null, gameScrollHooked = false;
// Games page: scrolling down tucks the GAMES bubble back under the HARFS capsule, scrolling to the top brings it back
function gameScrollHook(){
    if(gameScrollHooked) return; const sc = chatEl('game-screen'); if(!sc) return; gameScrollHooked = true;
    const tuck = on => {
        const hub = chatEl('game-hub-view'), title = hub?.querySelector('.gh-title'), cap = chatEl('hero-logo-container');
        if(!title || !cap || hub.classList.contains('gh-tucked') === on) return;
        if(on){ const a = title.getBoundingClientRect(), c = cap.getBoundingClientRect(); hub.style.setProperty('--gh-up', (c.top + c.height / 2 - a.top - a.height / 2) + 'px'); }
        hub.classList.toggle('gh-tucked', on);
    };
    sc.addEventListener('scroll', () => tuck(sc.scrollTop > 24), { passive:true });
}
function gameOrbs(on){
    if(on){ gameScrollHook(); chatEl('game-hub-view')?.classList.remove('gh-tucked'); }
    const title = document.querySelector('#game-screen .gh-title');
    const glass = chatEl('hero-logo-container');
    if(on && title && glass){   // GAMES wears the same glass as the HARFS capsule, whatever the theme
        const c = getComputedStyle(glass);
        title.style.background = c.background;
        title.style.boxShadow = c.boxShadow + ', inset 0 1px 1px rgba(255,255,255,.3), inset 0 -8px 14px rgba(0,0,0,.28)';
    }
    if(on && title) setTimeout(() => { const r = title.getBoundingClientRect(); if(r.width) gameTitleRect = r; }, 1600);
    // leaving the Games page: the GAMES bubble slides back up into the HARFS capsule
    const gone = !on && document.body.classList.contains('gh-on') && !chatEl('game-screen')?.classList.contains('playing');
    const into = chatEl('hero-logo-container')?.getBoundingClientRect();
    if(gone && title && gameTitleRect && into?.height && !chatEl('game-hub-view')?.classList.contains('gh-tucked')){
        const g = document.createElement('div'); g.className = 'gh gh-ghost'; g.appendChild(title.cloneNode(true));
        g.style.top = gameTitleRect.top + 'px';
        document.body.appendChild(g);
        g.animate([{ transform:'none', opacity:1 }, { transform:`translateY(${into.top + into.height / 2 - gameTitleRect.top - gameTitleRect.height / 2}px) scale(.35)`, opacity:0 }],
            { duration:650, easing:'cubic-bezier(.45,0,.2,1)', fill:'forwards' }).onfinish = () => g.remove();
    }
    const cap = chatEl('hero-logo-container');
    if(on && cap){
        const r = cap.getBoundingClientRect(), st = document.body.style;
        st.setProperty('--gh-cap', cap.offsetWidth + 'px');
        st.setProperty('--gh-orb-top', Math.round(r.top + (r.height - 44) / 2) + 'px');
    }else chatEl('gh-rec')?.classList.remove('show');
    document.body.classList.toggle('gh-on', on);
}
function gameEnterFullscreen(){
    const el = chatEl('game-screen'); if(!el) return;
    try{ const f = el.requestFullscreen || el.webkitRequestFullscreen; if(f){ const r = f.call(el); if(r && r.catch) r.catch(()=>{}); } }catch(e){}
}
function gameLeaveFullscreen(){
    try{ if(document.fullscreenElement || document.webkitFullscreenElement){ const r = (document.exitFullscreen || document.webkitExitFullscreen).call(document); if(r && r.catch) r.catch(()=>{}); } }catch(e){}
}
function gameToggleFullscreen(){ if(document.fullscreenElement || document.webkitFullscreenElement) gameLeaveFullscreen(); else gameEnterFullscreen(); }
function gameMenu(force){ const f = chatEl('game-fab'); if(f) f.classList.toggle('open', force === undefined ? !f.classList.contains('open') : force); }

async function gameStart(targetUrl){
    const stage = chatEl('game-stage'), loading = chatEl('game-loading'), msg = chatEl('game-loading-msg');
    if(!stage) return;
    if(targetUrl){
        gameActiveUrl = normalizeGameUrl(targetUrl);
        try{ localStorage.setItem('harfs_active_game_url', gameActiveUrl); }catch(e){}
    }
    const extLink = chatEl('game-ext');
    if(extLink) extLink.href = gameActiveUrl || GAME_URL;

    await gameLoadCatalogFromIdb();
    if(gameFrame && !targetUrl) return;
    if(gameFrame){ gameFrame.remove(); gameFrame = null; }

    const normTarget = normalizeGameUrl(gameActiveUrl || GAME_URL);
    const cachedPage = await gameIdbGet('pages', normTarget) || (navigator.onLine ? null : await gameIdbGet('pages', normalizeGameUrl(GAME_URL)));

    // If we have a cached offline bundle, we can boot IMMEDIATELY (both offline and online!)
    if(cachedPage && cachedPage.html){
        loading.style.display = 'flex';
        msg.textContent = gameT('game_loading', 'Loading game…');
        const f = document.createElement('iframe');
        f.id = 'game-frame';
        f.title = cachedPage.title || 'HARFS Game';
        f.setAttribute('allow','fullscreen; autoplay; gamepad');
        f.setAttribute('sandbox','allow-scripts allow-same-origin allow-pointer-lock allow-popups allow-forms allow-modals');
        f.onload = ()=>{ loading.style.display = 'none'; clearTimeout(gameSlowTimer); gameHookBack(f); };
        f.srcdoc = cachedPage.html;
        stage.appendChild(f);
        gameFrame = f;
        // When online, silently check in background if the game was updated or new games were added
        if(navigator.onLine) gameSyncOffline({ manual: false, silent: false });
        return;
    }

    // First-time ever and offline (no cache yet)
    if(!navigator.onLine){
        loading.style.display = 'flex';
        msg.textContent = gameT('game_offline_first_time', 'Connect to the internet once to download all games for offline play.');
        return;
    }

    // Online first-time load: load live URL immediately AND cache bundle in background
    loading.style.display = 'flex';
    msg.textContent = gameT('game_loading', 'Loading game…');
    const f = document.createElement('iframe');
    f.id = 'game-frame';
    f.title = 'HARFS Game';
    f.src = normTarget;
    f.setAttribute('allow','fullscreen; autoplay; gamepad');
    f.setAttribute('referrerpolicy','no-referrer');
    f.setAttribute('sandbox','allow-scripts allow-same-origin allow-pointer-lock allow-popups allow-forms allow-modals');
    f.onload = ()=>{ loading.style.display = 'none'; clearTimeout(gameSlowTimer); gameHookBack(f); };
    stage.appendChild(f);
    gameFrame = f;
    clearTimeout(gameSlowTimer);
    gameSlowTimer = setTimeout(()=>{
        if(gameFrame === f && loading.style.display !== 'none'){
            msg.textContent = 'Taking a while… you can also open it in the browser (↗ top right)';
        }
    }, 15000);

    // Bundle in background for offline use
    gameSyncOffline({ manual: false, silent: true });
}

function gameSelectUrl(url){
    haptic([6]);
    gameToggleHubDrawer(false);
    gameStop();
    gameStart(url);
}

function gameStop(){
    clearTimeout(gameSlowTimer);
    gameToggleHubDrawer(false);
    if(gameFrame){ gameFrame.remove(); gameFrame = null; }
}
function gameReload(){ gameStop(); gameStart(gameActiveUrl); gameMenu(false); }

// Background pre-sync + online/offline listeners so games are cached and checked automatically
window.addEventListener('online', ()=>{
    gameUpdateHudUI();
    gameSyncOffline({ manual: false, silent: false });
});
window.addEventListener('offline', ()=>{
    gameUpdateHudUI();
});
const _scheduleGameSync = ()=>{
    const run = ()=>gameSyncOffline({ manual:false, silent:true });
    setTimeout(()=>{
        if(typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout:5000 });
        else run();
    }, 10000);
};
if(document.readyState === 'complete') _scheduleGameSync();
else window.addEventListener('load', _scheduleGameSync, { once:true });

// ---------------- hold a message → reactions + options ----------------
(function chatHoldInit(){
    let timer = 0, x = 0, y = 0, held = false;
    const cancel = () => { clearTimeout(timer); timer = 0; document.querySelectorAll('.chat-bubble.holding').forEach(b => b.classList.remove('holding')); };
    document.addEventListener('pointerdown', e => {
        cancel(); held = false;
        const b = e.target.closest && e.target.closest('#chat-messages .chat-bubble');
        if(!b || e.target.closest('video, audio, input, textarea') || (e.pointerType === 'mouse' && e.button !== 0)) return;
        x = e.clientX; y = e.clientY; b.classList.add('holding');
        timer = setTimeout(() => {
            const id = b.closest('.chat-item').dataset.id;
            cancel(); held = true; chatSw = null;
            if(chatPopFor !== id){ chatTogglePop(id); haptic([12]); }
        }, 450);
    }, true);
    document.addEventListener('pointermove', e => { if(timer && Math.hypot(e.clientX - x, e.clientY - y) > 10) cancel(); }, true);
    ['pointerup','pointercancel'].forEach(n => document.addEventListener(n, cancel, true));
    window.addEventListener('click', e => { if(held && e.target.closest('#chat-messages .chat-bubble')){ held = false; e.stopPropagation(); e.preventDefault(); } }, true);
    document.addEventListener('contextmenu', e => { if(e.target.closest('#chat-messages .chat-bubble')) e.preventDefault(); });
})();

// ---------------- messages scroll behind the composer: keep the list's bottom room equal to its height ----------------
(function chatComposeRoom(){
    const start = () => {
        const wall = document.querySelector('.chat-wall'), box = wall && wall.querySelector('.chat-compose'), sc = document.getElementById('chat-scroll');
        if(!box || !sc || !window.ResizeObserver) return;
        let last = 0;
        new ResizeObserver(() => {
            const h = box.offsetHeight; if(!h || h === last) return;
            const atEnd = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 40;
            last = h; wall.style.setProperty('--compose-h', h + 'px'); wall.classList.add('under');
            if(atEnd) sc.scrollTop = sc.scrollHeight;
        }).observe(box);
    };
    if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

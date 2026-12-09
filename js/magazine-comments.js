// ============================================================
// magazine-comments.js  —  COMMENTS at the end of every magazine issue
// ------------------------------------------------------------
// Any signed-in account can write a comment (text and/or a GIF) and reply to other comments.
// Stored by the Worker (KV), ENCRYPTED AT REST — GET|POST /comments, POST /comments/delete, POST /comments/gif.
// Comment GIFs are not public any more: GET /comments/gif/<id> needs the login token, so they are fetched with it (harfsAuthImg).
// GIFs: upload a GIF / picture, or a video — its first 10 seconds are converted to a GIF in the browser (js/gif-encoder.js).
// Loaded as a classic (non-module) script — shares the global scope.
// ============================================================
let magCIssue = null;            // issue key of the comments currently shown
let magCList = [];
let magCReplyTo = null;          // comment id we are replying to
let magCGif = null;              // { url } attached to the comment being written
let magCSending = false;
let magSeen = new Set(), magSeenReady = false;     // comments already drawn → only a NEW one eases in
let magGifTimer = null;
const MAG_COMMENT_MAX = 600;

function magIssueKey(issue){
    return 'n' + String(issue && (issue.issueNumber ?? issue.issueDate) || 'x').replace(/[^A-Za-z0-9_-]/g,'').slice(0,30);
}
const magAgo = ts => timeAgo(ts, { fa:true });
function magCanDelete(c){ return loggedInTeam && (c.team===loggedInTeam || loggedInTeam==='Bayern'); }
const magApi = workerApi;

// ---------------- mount (called at the end of renderMagazine) ----------------
function magCommentsMount(issue){
    const body = document.getElementById('magazine-body'); if(!body) return;
    const old = document.getElementById('mag-comments'); if(old) old.remove();
    magCIssue = magIssueKey(issue); magCList = []; magCReplyTo = null; magCGif = null; magSeen = new Set(); magSeenReady = false;
    body.insertAdjacentHTML('beforeend', `
    <section class="magazine-page mag-comments" id="mag-comments">
        <h2 class="magazine-section-title"><i class="fas fa-comments"></i> نظرات <span class="mag-c-count" id="mag-c-count"></span></h2>
        <div id="mag-c-list" class="mag-c-list"><div class="mag-c-empty"><span class="spinner"></span></div></div>
        <div class="mgc" id="mgc">
            <div class="mgc-chip" id="mag-c-replybar"><span>پاسخ به <b id="mag-c-replyname"></b></span><button type="button" onclick="magCancelReply()" aria-label="لغو"><i class="fas fa-xmark"></i></button></div>
            <div class="mgc-chip mgc-gifchip" id="mag-c-gifprev"><img alt="GIF"><button type="button" onclick="magClearGif()" aria-label="حذف GIF"><i class="fas fa-xmark"></i></button></div>
            <div class="chat-emoji" id="mag-emoji" hidden></div>
            <div class="mgc-bar">
                <button type="button" class="mgc-btn mgc-emojibtn" id="mag-emoji-btn" onclick="epToggle('mag')" aria-label="Emoji"><i class="far fa-face-smile"></i></button>
                <textarea id="mag-c-input" class="mgc-input" rows="1" maxlength="${MAG_COMMENT_MAX}" dir="auto" enterkeyhint="send" autocomplete="off" aria-label="نظر" placeholder="نظرت رو بنویس…"></textarea>
                <button type="button" class="mgc-btn mgc-send" id="mag-c-send" onclick="magSendComment()" aria-label="ارسال" disabled><i class="fas fa-paper-plane"></i></button>
            </div>
            <div class="mgc-foot"><span id="mgc-count"></span></div>
        </div>
    </section>`);
    magComposerBind();
    magCommentsLoad();
}
// ---- composer (rebuilt): 16px field (no zoom-on-focus on phones), grows with the text, Send is only enabled when there is something to send ----
function magAutoGrow(el){ el.style.height='auto'; el.style.height=Math.min(el.scrollHeight,132)+'px'; }
function magComposerChanged(){
    const inp = document.getElementById('mag-c-input'); if(!inp) return;
    magAutoGrow(inp);
    const n = inp.value.length;
    const cnt = document.getElementById('mgc-count');
    if(cnt){ cnt.textContent = n ? `${n.toLocaleString('fa-IR')} / ${MAG_COMMENT_MAX.toLocaleString('fa-IR')}` : ''; cnt.classList.toggle('near', n > MAG_COMMENT_MAX - 60); }
    const btn = document.getElementById('mag-c-send');
    if(btn) btn.disabled = magCSending || !(inp.value.trim() || magCGif);
}
function magComposerBind(){
    const inp = document.getElementById('mag-c-input'); if(!inp) return;
    inp.addEventListener('input', magComposerChanged);
    inp.addEventListener('focus', ()=>epToggle('mag', false));
    inp.addEventListener('keydown', e=>{ if(e.key==='Enter' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); magSendComment(); } });
    magComposerChanged();
}
function magShow(id, on){ const el = document.getElementById(id); if(el) el.classList.toggle('show', !!on); }

// ---------------- load + render ----------------
async function magCommentsLoad(){
    const key = magCIssue;
    try{
        const d = await magApi('/comments?issue='+encodeURIComponent(key));
        if(key!==magCIssue) return;
        magCList = d.comments || [];
        magCommentsRender();
    }catch(e){
        const box = document.getElementById('mag-c-list');
        if(box) box.innerHTML = `<div class="mag-c-empty">نظرات بارگذاری نشد (${escapeHtml(e.message||'خطا')})</div>`;
    }
}
function magCommentHtml(c, isReply){
    const name = TEAM_DISPLAY_NAMES[c.team] || c.team;
    if(c.deleted) return `<div class="mag-c${isReply?' reply':''} deleted" id="mc-${c.id}"><div class="mag-c-body"><i>این نظر حذف شد</i></div></div>`;
    return `<div class="mag-c${isReply?' reply':''}${c.team===loggedInTeam?' mine':''}" id="mc-${c.id}">
        <img class="mag-c-av" src="${teamLogoUrl(c.team)}" alt="" onerror="this.style.opacity='0.3'">
        <div class="mag-c-main">
            <div class="mag-c-head"><b dir="auto">${escapeHtml(name)}</b><span>${magAgo(c.ts)}</span></div>
            ${c.text?`<div class="mag-c-text" dir="auto">${escapeHtml(c.text).replace(/\n/g,'<br>')}</div>`:''}
            ${c.gif?`<img class="mag-c-gif" data-authsrc="${escapeHtml(c.gif.url)}" alt="GIF" referrerpolicy="no-referrer">`:''}
            <div class="mag-c-acts"><button type="button" onclick="magReplyTo('${c.id}')"><i class="fas fa-reply"></i> پاسخ</button><button type="button" class="mag-c-chat" onclick="magReplyInChat('${c.id}')"><i class="fas fa-comment-dots"></i> در چت</button>${magCanDelete(c)?`<button type="button" class="del" onclick="magDeleteComment('${c.id}')"><i class="fas fa-trash"></i> حذف</button>`:''}</div>
        </div>
    </div>`;
}
function magCommentsRender(){
    const box = document.getElementById('mag-c-list'); if(!box) return;
    const visible = magCList.filter(c=>!c.deleted).length;
    const cnt = document.getElementById('mag-c-count'); if(cnt) cnt.textContent = visible ? `(${visible.toLocaleString('fa-IR')})` : '';
    const top = magCList.filter(c=>!c.replyTo);
    if(!top.length){ box.innerHTML = '<div class="mag-c-empty">هنوز نظری نیست — اولین نفر باش 👇</div>'; return; }
    box.innerHTML = top.map(c=>{
        const replies = magCList.filter(r=>r.replyTo===c.id);
        return `<div class="mag-thread">${magCommentHtml(c,false)}${replies.length?`<div class="mag-replies">${replies.map(r=>magCommentHtml(r,true)).join('')}</div>`:''}</div>`;
    }).join('');
    box.querySelectorAll('img[data-authsrc]').forEach(img=>harfsAuthImg(img, img.dataset.authsrc));
    box.querySelectorAll('.mag-c').forEach(el=>{ if(!magSeen.has(el.id)){ magSeen.add(el.id); if(magSeenReady) el.classList.add('fresh'); } });
    magSeenReady = true;
}

// Loads a picture that needs the login token (our own encrypted /comments/gif/<id>) into an <img>; any other URL is used as is.
const harfsImgCache = new Map();
function harfsAuthImg(img, url){
    if(!img || !url) return;
    if(!/\/comments\/gif\//.test(url)){ img.referrerPolicy='no-referrer'; img.src = url; return; }
    let p = harfsImgCache.get(url);
    if(!p){
        p = fetch(url,{ headers:{ Authorization: ghAuthHeader() } }).then(r=>{ if(!r.ok) throw new Error('HTTP '+r.status); return r.blob(); }).then(b=>URL.createObjectURL(b));
        p.catch(()=>harfsImgCache.delete(url));
        harfsImgCache.set(url,p);
    }
    p.then(u=>{ img.src = u; }).catch(()=>{ img.style.opacity = '.3'; });
}

// ---------------- write / reply / delete ----------------
function magReplyTo(id){
    const c = magCList.find(x=>x.id===id); if(!c) return;
    magCReplyTo = c.replyTo || c.id;           // threads are one level deep
    const nm = document.getElementById('mag-c-replyname');
    if(nm) nm.textContent = TEAM_DISPLAY_NAMES[c.team] || c.team;
    magShow('mag-c-replybar', true);
    const inp = document.getElementById('mag-c-input'); if(inp){ inp.scrollIntoView({block:'center',behavior:'smooth'}); setTimeout(()=>inp.focus({preventScroll:true}),250); }
}
// "در چت": opens the Chat with a message ready to write that answers this comment's place in the thread —
// a top-level comment answers the magazine (cover + title), a comment that answers another comment shows that comment
function magReplyInChat(id){
    const c = magCList.find(x=>x.id===id); if(!c) return;
    if(typeof chatReplyToComment === 'function') chatReplyToComment(magCIssue, c.replyTo || '');
}
function magCancelReply(){ magCReplyTo = null; magShow('mag-c-replybar', false); }
async function magSendComment(){
    if(magCSending) return;
    if(!loggedInTeam){ showToast('اول وارد شو','error',2200); return; }
    const inp = document.getElementById('mag-c-input');
    const text = inp.value.trim();
    if(!text && !magCGif){ showToast('یه متن بنویس یا GIF اضافه کن','error',2000); return; }
    magCSending = true;
    const btn = document.getElementById('mag-c-send'); if(btn){ btn.disabled = true; btn.classList.add('busy'); }
    try{
        await magApi('/comments','POST',{ issue:magCIssue, text, gif:magCGif||undefined, replyTo:magCReplyTo||undefined });
        inp.value=''; magCancelReply(); magClearGif(); epToggle('mag', false);
        await magCommentsLoad();
        haptic([8]);
        if(btn){ btn.classList.remove('sent'); void btn.offsetWidth; btn.classList.add('sent'); setTimeout(()=>btn.classList.remove('sent'), 700); }
        const mine = document.querySelectorAll('#mag-c-list .mag-c.mine.fresh'); const last = mine[mine.length-1];
        if(last) last.scrollIntoView({ block:'center', behavior:'smooth' });
    }catch(e){ showToast(e.message||'ارسال نشد','error',3200); }
    magCSending = false; if(btn) btn.classList.remove('busy');
    magComposerChanged();
}
async function magDeleteComment(id){
    const ok = await showConfirm({icon:'🗑️',title:'این نظر حذف شود؟',message:'قابل بازگشت نیست.',okLabel:'حذف',okColor:'red'});
    if(!ok) return;
    try{ await magApi('/comments/delete','POST',{ issue:magCIssue, id }); await magCommentsLoad(); }
    catch(e){ showToast(e.message||'حذف نشد','error',3000); }
}

// ---------------- GIFs ----------------
function magSetGif(url){
    magCGif = { url };
    const box = document.getElementById('mag-c-gifprev'); if(!box) return;
    harfsAuthImg(box.querySelector('img'), url); magShow('mag-c-gifprev', true);
    magCloseGifPicker(); magComposerChanged();
}
function magClearGif(){ magCGif = null; const box=document.getElementById('mag-c-gifprev'); if(box){ magShow('mag-c-gifprev', false); box.querySelector('img').removeAttribute('src'); } magComposerChanged(); }
function magCloseGifPicker(){ epToggle('mag', false); }
function magBlobToDataUrl(blob){
    return new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=()=>rej(new Error('read failed')); r.readAsDataURL(blob); });
}
const MAG_GIF_MAX = 3900000;      // bytes the Worker accepts for a comment GIF (4 MB)
// a GIF from "My GIFs" (shared with the Chat) becomes this comment's GIF
async function magGifPick(id){
    const rec = chatGifMap.get(id); if(!rec) return;
    if(rec.blob.size > MAG_GIF_MAX){ showToast('این GIF بزرگ‌تر از ۴ مگابایت است','error',3200); return; }
    try{
        showToast('در حال آپلود…','info',1500);
        const d = await magApi('/comments/gif','POST',{ data: await magBlobToDataUrl(rec.blob) });
        magSetGif(d.url);
    }catch(e){ showToast(e.message || 'آپلود نشد','error',3200); }
}

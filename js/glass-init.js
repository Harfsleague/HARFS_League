/* Real "Liquid Glass" (refraction + lit rim) on the app's floating chrome, powered by a vanilla build of
   Glisse (js/vendor/harfs-glass.js, see docs/GLASS.md).
   - Only runs while Liquid Glass is ON in Settings (not Lite mode, not perf-no-blur).
   - The bundle is fetched lazily, so Lite / blur-off users never download it.
   - body.hg-on tells the CSS (css/effects.css, section "HG") that the old gradient look is replaced.
   - Only persistent, floating surfaces get glass. Scrolling cards stay flat on purpose (fps). */
(function(){
    'use strict';
    // Liquid Glass is intentionally scoped strictly to the 4 main floating capsules
    // (no nested glass on inner sliding pills, FABs, bubbles, or popups) to keep GPU
    // fill-rate low and scrolling smooth on mid-range mobile devices.
    var TARGETS = [
        { sel:'#hero-logo-container', when:function(el){ return el.classList.contains('box-forming') || el.classList.contains('in-header'); } },
        { sel:'#bottom-navigation' },
        { sel:'#season-subnav' },
        { sel:'#hmini-restore' }
    ];
    var state = 'idle';            // idle | loading | ready | failed
    var attached = new Set();
    var timer = 0;

    function wanted(){
        var c = document.body.classList;
        return !c.contains('lite-mode') && !c.contains('perf-no-blur');
    }
    function load(){
        if(state !== 'idle') return;
        state = 'loading';
        var s = document.createElement('script');
        s.src = 'js/vendor/harfs-glass.js?v=' + (typeof APP_VERSION !== 'undefined' ? APP_VERSION : '');
        s.onload = function(){ state = window.HarfsGlass ? 'ready' : 'failed'; sync(); };
        s.onerror = function(){ state = 'failed'; };
        document.head.appendChild(s);
    }
    function drop(el){
        attached.delete(el);
        if(!window.HarfsGlass) return;
        window.HarfsGlass.detach(el);
        el.removeAttribute('data-theme');
    }
    function sync(){
        timer = 0;
        var on = wanted();
        if(on && state === 'idle'){ load(); return; }
        var active = on && state === 'ready';
        document.body.classList.toggle('hg-on', active);
        if(state !== 'ready') return;
        // let go of what left the page, or of everything when Liquid Glass was switched off
        attached.forEach(function(el){ if(!active || !el.isConnected) drop(el); });
        if(!active) return;
        TARGETS.forEach(function(t){
            var list = document.querySelectorAll(t.sel);
            for(var i = 0; i < list.length; i++){
                var el = list[i], want = !t.when || t.when(el), has = attached.has(el);
                if(want && !has){
                    attached.add(el);
                    el.setAttribute('data-theme','dark');
                    window.HarfsGlass.attach(el, { variant:t.variant, tint:t.tint });
                } else if(!want && has) drop(el);
            }
        });
    }
    function queue(delay){
        if(timer) return;
        timer = delay ? setTimeout(sync, delay) : requestAnimationFrame(sync);
    }

    function start(){
        // settings toggles (body classes) and the hero capsule's own states: react next frame
        new MutationObserver(function(){ queue(0); }).observe(document.body, { attributes:true, attributeFilter:['class'] });
        var hero = document.getElementById('hero-logo-container');
        if(hero) new MutationObserver(function(){ queue(0); }).observe(hero, { attributes:true, attributeFilter:['class'] });
        // chrome that the app builds later (island bubbles, chat bar, floating buttons, drop-downs)
        new MutationObserver(function(){ queue(150); }).observe(document.body, { childList:true, subtree:true });
        sync();
    }
    if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

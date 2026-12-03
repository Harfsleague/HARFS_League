/* Real "Liquid Glass" (refraction + lit rim) on the app's capsules, powered by a vanilla build of
   Glisse (js/vendor/harfs-glass.js, see docs/GLASS.md).
   - Only runs while Liquid Glass is ON in Settings (not Lite mode, not perf-no-blur).
   - The bundle is fetched lazily, so Lite / blur-off users never download it.
   - body.hg-on tells the CSS (css/effects.css, section "HG") that the old gradient look is replaced. */
(function(){
    'use strict';
    var TARGETS = [
        { id:'hero-logo-container', when:function(el){ return el.classList.contains('box-forming') || el.classList.contains('in-header'); } },
        { id:'bottom-navigation' },
        { id:'season-subnav' },
        { id:'hmini-restore' }
    ];
    var state = 'idle';            // idle | loading | ready | failed
    var raf = 0;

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
    function sync(){
        raf = 0;
        var on = wanted();
        if(on && state === 'idle'){ load(); return; }
        var active = on && state === 'ready';
        document.body.classList.toggle('hg-on', active);
        if(state !== 'ready') return;
        TARGETS.forEach(function(t){
            var el = document.getElementById(t.id);
            if(!el) return;
            var want = active && (!t.when || t.when(el));
            var has = el.classList.contains('hg-glass');
            if(want && !has){ el.setAttribute('data-theme','dark'); window.HarfsGlass.attach(el); }
            else if(!want && has){ window.HarfsGlass.detach(el); el.removeAttribute('data-theme'); }
        });
    }
    function queue(){ if(!raf) raf = requestAnimationFrame(sync); }

    function start(){
        new MutationObserver(queue).observe(document.body, { attributes:true, attributeFilter:['class'] });
        var hero = document.getElementById('hero-logo-container');
        if(hero) new MutationObserver(queue).observe(hero, { attributes:true, attributeFilter:['class'] });
        sync();
    }
    if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

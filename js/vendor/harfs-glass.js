/*! HARFS glass - vanilla (React-free) build of Glisse 1.0.2 (https://github.com/0kzh/glisse); css classes and vars renamed lg-* -> hg-*.
MIT License

Copyright (c) 2026 Kelvin Zhang

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
"use strict";(()=>{var Ft=`:where(:root, [data-theme="light"]) {
  --hg-foreground: rgb(0 0 0 / 0.88);
  --hg-muted: rgb(60 60 67 / 0.6);
  --hg-glass: rgb(255 255 255 / 0.6);
  --hg-sidebar-glass: rgb(227 226 225 / 0.6);
  --hg-glass-active: rgb(236 236 240 / 0.85);
  --hg-glass-clear: rgb(255 255 255 / 0.14);
  --hg-glass-clear-active: rgb(255 255 255 / 0.28);
  --hg-edge: rgb(0 0 0 / 0.08);
  --hg-drop: rgb(0 0 0 / 0.06);
  --hg-selection: rgb(0 0 0 / 0.1);
  --hg-tab-selection: var(--hg-selection);
  --hg-tab-well: transparent;
  --hg-tab-vivid: #000 8%;
  --hg-lens: rgb(0 0 0 / 0.03);
  --hg-lens-drop: rgb(0 0 0 / 0.11);
  --hg-segment-track: rgb(118 118 128 / 0.12);
  --hg-segment-thumb: rgb(255 255 255);
  --hg-segment-label: rgb(0 0 0);
  --hg-segment-lens: rgb(0 0 0 / 0.03);
  --hg-surface: rgb(250 250 252 / 0.86);
  --hg-surface-edge: rgb(0 0 0 / 0.08);
  --hg-shadow: rgb(25 25 35 / 0.12);
  --hg-highlight: rgb(60 60 67 / 0.09);
  --hg-hover: rgb(0 0 0 / 0.05);
  --hg-separator: rgb(60 60 67 / 0.15);
  --hg-destructive: #ff383c;
  --hg-track: rgb(59 59 66 / 0.3);
  --hg-rail: rgb(0 0 0 / 0.1);
  --hg-within: rgb(0 0 0 / 0.06);
  --hg-within-active: rgb(0 0 0 / 0.11);
  --hg-dialog-action: rgb(0 0 0 / 0.1);
  --hg-dialog-action-active: rgb(0 0 0 / 0.17);
  --hg-on: #34c759;
  --hg-fill: #0088ff;
  --hg-ring: rgb(0 0 0 / 0.4);
  --hg-lens-shine: -1.5;
  --hg-rim-shine: 0.3;
  --hg-ease: cubic-bezier(0.25, 0.1, 0.25, 1);
}

/* A field is macOS's glass, fitted to it over 32 colours: its own tint,
   saturation and gain, a rim lit along its top and bottom, a faint hairline
   outside it and a faint shade under its top lip. Its
   placeholder and icon take their colour from the glass, as macOS's do:
   darker than it by half in light, lighter by half in dark. On drawn glass
   they're mixed into it; on glass that frosts the page they're laid over it. */
:where(:root, [data-theme="light"]) {
  --hg-field-glass: rgb(252 252 252 / 0.5);
  --hg-field-glass-active: rgb(236 236 240 / 0.8);
  --hg-field-saturate: 1.95;
  --hg-field-gain: 1;
  --hg-field-shine: 0.5;
  --hg-field-outline: rgb(0 0 0 / 0.06);
  --hg-field-shade: rgb(0 0 0 / 0.07);
  --hg-field-inner: rgb(0 0 0 / 0.018);
  --hg-placeholder: rgb(0 0 0 / 0.5);
  --hg-input-clear: rgb(0 0 0 / 0.5);
  --hg-vibrant: rgb(128 128 128);
  --hg-vibrant-blend: difference;
  --hg-vibrant-icon: 0.75;
}

@supports (mix-blend-mode: plus-darker) {
  :where(:root, [data-theme="light"]) {
    --hg-vibrant-blend: plus-darker;
  }
}

:where([data-theme="dark"]) {
  --hg-foreground: rgb(255 255 255);
  --hg-field-glass: rgb(110 110 110 / 0.35);
  --hg-field-glass-active: rgb(150 150 150 / 0.4);
  --hg-field-saturate: 1.7;
  --hg-field-gain: 1.1;
  --hg-field-shine: 0.27;
  --hg-field-outline: rgb(0 0 0 / 0.2);
  --hg-field-shade: rgb(0 0 0 / 0.2);
  --hg-field-inner: transparent;
  --hg-placeholder: rgb(255 255 255 / 0.66);
  --hg-input-clear: rgb(255 255 255 / 0.55);
  --hg-vibrant: rgb(124 124 124);
  --hg-vibrant-blend: plus-lighter;
  --hg-vibrant-icon: 0.65;
  --hg-muted: rgb(235 235 245 / 0.6);
  --hg-glass: rgb(40 40 40 / 0.62);
  --hg-sidebar-glass: rgb(19 19 19 / 0.62);
  --hg-glass-active: rgb(70 70 70 / 0.62);
  --hg-glass-clear: rgb(255 255 255 / 0.12);
  --hg-glass-clear-active: rgb(255 255 255 / 0.24);
  --hg-edge: rgb(255 255 255 / 0.08);
  --hg-drop: transparent;
  --hg-selection: rgb(255 255 255 / 0.145);
  --hg-tab-selection: transparent;
  --hg-tab-well: rgb(0 0 0 / 0.25);
  --hg-tab-vivid: #fff 18%;
  --hg-lens: rgb(255 255 255 / 0.055);
  --hg-lens-drop: transparent;
  --hg-segment-track: transparent;
  --hg-segment-thumb: rgb(235 235 245 / 0.3);
  --hg-segment-label: rgb(255 255 255);
  --hg-segment-lens: transparent;
  --hg-surface: rgb(28 28 31 / 0.86);
  --hg-surface-edge: rgb(255 255 255 / 0.13);
  --hg-shadow: rgb(0 0 0 / 0.38);
  --hg-highlight: rgb(235 235 245 / 0.13);
  --hg-hover: rgb(255 255 255 / 0.1);
  --hg-separator: rgb(235 235 245 / 0.16);
  --hg-destructive: #ff4245;
  --hg-track: rgb(235 235 245 / 0.3);
  --hg-rail: rgb(255 255 255 / 0.1);
  --hg-within: rgb(255 255 255 / 0.09);
  --hg-within-active: rgb(255 255 255 / 0.17);
  --hg-dialog-action: rgb(255 255 255 / 0.15);
  --hg-dialog-action-active: rgb(255 255 255 / 0.24);
  --hg-on: #30d158;
  --hg-fill: #0091ff;
  --hg-ring: rgb(255 255 255 / 0.5);
  --hg-lens-shine: 1;
  --hg-rim-shine: 0.13;
}

@media (prefers-color-scheme: dark) {
  :where(:root:not([data-theme="light"])) {
    --hg-foreground: rgb(255 255 255);
    --hg-field-glass: rgb(110 110 110 / 0.35);
    --hg-field-glass-active: rgb(150 150 150 / 0.4);
    --hg-field-saturate: 1.7;
    --hg-field-gain: 1.1;
    --hg-field-shine: 0.27;
    --hg-field-outline: rgb(0 0 0 / 0.2);
    --hg-field-shade: rgb(0 0 0 / 0.2);
    --hg-field-inner: transparent;
    --hg-placeholder: rgb(255 255 255 / 0.66);
    --hg-input-clear: rgb(255 255 255 / 0.55);
    --hg-vibrant: rgb(124 124 124);
    --hg-vibrant-blend: plus-lighter;
    --hg-vibrant-icon: 0.65;
    --hg-muted: rgb(235 235 245 / 0.6);
    --hg-glass: rgb(40 40 40 / 0.62);
    --hg-sidebar-glass: rgb(19 19 19 / 0.62);
    --hg-glass-active: rgb(70 70 70 / 0.62);
    --hg-glass-clear: rgb(255 255 255 / 0.12);
    --hg-glass-clear-active: rgb(255 255 255 / 0.24);
    --hg-edge: rgb(255 255 255 / 0.08);
    --hg-drop: transparent;
    --hg-selection: rgb(255 255 255 / 0.145);
    --hg-tab-selection: transparent;
    --hg-tab-well: rgb(0 0 0 / 0.25);
    --hg-tab-vivid: #fff 18%;
    --hg-lens: rgb(255 255 255 / 0.055);
    --hg-lens-drop: transparent;
    --hg-segment-track: transparent;
    --hg-segment-thumb: rgb(235 235 245 / 0.3);
    --hg-segment-label: rgb(255 255 255);
    --hg-segment-lens: transparent;
    --hg-surface: rgb(28 28 31 / 0.86);
    --hg-surface-edge: rgb(255 255 255 / 0.13);
    --hg-shadow: rgb(0 0 0 / 0.38);
    --hg-highlight: rgb(235 235 245 / 0.13);
    --hg-hover: rgb(255 255 255 / 0.1);
    --hg-separator: rgb(235 235 245 / 0.16);
    --hg-destructive: #ff4245;
    --hg-track: rgb(235 235 245 / 0.3);
    --hg-rail: rgb(255 255 255 / 0.1);
    --hg-within: rgb(255 255 255 / 0.09);
    --hg-within-active: rgb(255 255 255 / 0.17);
    --hg-dialog-action: rgb(255 255 255 / 0.15);
    --hg-dialog-action-active: rgb(255 255 255 / 0.24);
    --hg-on: #30d158;
    --hg-fill: #0091ff;
    --hg-ring: rgb(255 255 255 / 0.5);
  --hg-lens-shine: 1;
    --hg-rim-shine: 0.13;
  }
}

/* Corners */

/* Corners are round unless --hg-corner-shape says otherwise: squircle, or
   whatever else CSS's corner-shape takes. That property isn't handed down as
   a custom one is, so everything of this library's takes its shape from the
   one that is, and a control's parts are shaped as it is. The glass's rim,
   its light and its bend follow whatever shape that comes to (see lens.ts).
   Chrome and Edge shape corners from 139, and Safari from 27.3; elsewhere
   they stay round. The selector weighs nothing, so a corner-shape set on any
   one thing wins. */
:where([class^="hg-"], [class*=" hg-"], .hg-input-trailing kbd, .hg-radio input, .hg-stepper button, .hg-select select, .hg-spinner > span),
:where([class^="hg-"], [class*=" hg-"])::before,
:where([class^="hg-"], [class*=" hg-"])::after {
  corner-shape: var(--hg-corner-shape, round);
}

/* Glass */

.hg-glass {
  background-color: var(--hg-glass);
  background-image: var(--hg-rim, none);
  background-size: 100% 100%;
  --hg-finish: brightness(var(--hg-gain, 1)) saturate(var(--hg-saturate, 1.5));
  -webkit-backdrop-filter: blur(var(--hg-blur, 3px)) var(--hg-filter, var(--hg-finish));
  backdrop-filter: blur(var(--hg-blur, 3px)) var(--hg-filter, var(--hg-finish));
  box-shadow:
    inset 0 0 0 0.5px var(--hg-edge),
    0 1px 3px var(--hg-drop);
}

/* Glass that paints its rim (see refraction.ts) draws its edge line there,
   under the light, which an inset shadow would cover. */
.hg-glass[data-rim] {
  box-shadow: 0 1px 3px var(--hg-drop);
}

/* Glass that draws its own bent rim (see drawn.ts) keeps the drawing under
   everything else it holds, and its lit rim over the drawing. */
.hg-glass[data-drawn] {
  isolation: isolate;
}

/* Glass that draws its whole face has nothing left to frost or tint. */
.hg-glass[data-drawn="whole"] {
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

.hg-drawn {
  position: absolute;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  border-radius: inherit;
  pointer-events: none;
}

.hg-drawn > canvas {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

.hg-drawn::after {
  content: "";
  position: absolute;
  inset: 0;
  background: var(--hg-rim, none) 0 0 / 100% 100%;
}

/* Apple's two glasses, as SwiftUI names them. Regular frosts what's behind
   it, so anything reads on it; clear lets it through, bent at the rim but
   hardly softened or tinted. */
.hg-glass[data-variant="regular"] {
  --hg-blur: 16px;
}

.hg-glass[data-variant="clear"] {
  --hg-blur: 0.5px;
  background-color: var(--hg-glass-clear);
}

/* Tinted, the glass takes the colour and still shows what's behind it. */
/* As SwiftUI's tinted glass: nearly the colour itself on regular glass, and
   a little more of what's behind it on clear. */
.hg-glass[data-tint] {
  background-color: color-mix(in srgb, var(--hg-tint) 86%, transparent);
}

.hg-glass[data-tint][data-variant="clear"] {
  background-color: color-mix(in srgb, var(--hg-tint) 70%, transparent);
}

/* Interactive glass answers a press as a control's does: lit under the
   pointer, and (see usePress) grown and pulled after a drag. */
.hg-glass[data-interactive] {
  cursor: default;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  -webkit-touch-callout: none;
  user-select: none;
  -webkit-user-select: none;
  transition: background-color 200ms ease;
}

.hg-glass[data-interactive][data-pressed]:not([data-tint]) {
  background-color: var(--hg-glass-active);
  transition-duration: 0s;
}

.hg-glass[data-interactive][data-pressed][data-variant="clear"]:not([data-tint]) {
  background-color: var(--hg-glass-clear-active);
}


/* Where the system is asked for less transparency, glass is a solid surface:
   its own tint, laid over the page's canvas colour, with nothing behind
   showing through, bent or frosted. Asked for more contrast, it's the same:
   a Mac turns the one on with the other, and not every browser hears of the first. */
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  .hg-glass {
    background-color: Canvas;
    background-image: linear-gradient(var(--hg-glass), var(--hg-glass));
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }

  .hg-drawn {
    display: none;
  }
}

/* And for more contrast it has an edge that tells it from what it lies on. */
@media (prefers-contrast: more) {
  .hg-glass {
    outline: 1px solid color-mix(in srgb, currentColor 55%, transparent);
    outline-offset: -1px;
  }
}

`;var It="glisse-styles";function Ht(e){if(typeof document>"u"||document.getElementById(It))return;let t=document.createElement("style");t.id=It,t.textContent=e,document.head.prepend(t)}var On="http://www.w3.org/2000/svg",Te;function C(e,t){let n=document.createElementNS(On,e);for(let[r,i]of Object.entries(t))n.setAttribute(r,String(i));return n}function Se(){if(Te?.isConnected)return Te;let e=C("svg",{width:0,height:0,"aria-hidden":"true"});return e.style.cssText="position:absolute;pointer-events:none",Te=C("defs",{}),e.append(Te),document.body.append(e),Te}var Nn={angle:45,glow:.4,spread:.5,glowPower:1.5,edge:.5,edgeWidth:2,edgePower:1.5},Gn={angle:30,glow:.4,spread:.5,glowPower:2,edge:.5,edgeWidth:1.5,edgePower:1},Y=(e,t,n)=>Math.min(n,Math.max(t,e)),Wn=e=>Math.tanh(1.7724538509*e);function Un(e,t,n,r,i){let o=Math.max(e,t),a=e/o,l=t/o,s=o*(a**r+l**r)**(1/r),c=a**(r-1),g=l**(r-1),u=Math.hypot(c,g),f=u/(s/o)**(r-1),d=n-s,h=d>0?f+(1-f)*d/n:f;i.distance=-Math.min(n,d/h),i.x=c/u,i.y=g/u}function Le(e,t,n,r,i,o,a){let l=Math.abs(e)-n+i,s=Math.abs(t)-r+i;if(l>0&&s>0)if(o===2||i<=0){let c=Math.hypot(l,s);a.distance=c-i,a.x=l/c,a.y=s/c}else Un(l,s,i,o,a);else l>s?(a.distance=l-i,a.x=1,a.y=0):(a.distance=s-i,a.x=0,a.y=1)}var kt={distance:0,x:0,y:0};function nt(e,t,n,r,i,o=2){if(o!==2)return Le(e,t,n,r,i,o,kt),kt.distance;let a=Math.abs(e)-n+i,l=Math.abs(t)-r+i;return Math.hypot(Math.max(a,0),Math.max(l,0))+Math.min(Math.max(a,l),0)-i}function Wt({width:e,height:t,radius:n,exponent:r=2}){let i="";return[[e-n,n,1,-1],[e-n,t-n,1,1],[n,t-n,-1,1],[n,n,-1,-1]].forEach(([a,l,s,c],g)=>{for(let u=0;u<=32;u++){let f=(g%2?u:32-u)/32*(Math.PI/2),[d,h]=[Math.cos(f)**(2/r),Math.sin(f)**(2/r)];i+=`${i?"L":"M"}${(a+s*n*d).toFixed(2)} ${(l+c*n*h).toFixed(2)}`}}),`${i}Z`}function _t(e,t){let n=(t*t+e*e)/(2*e),r=0;for(let o=0;o<=200;o++){let a=o/200*t,l=a/Math.sqrt(n*n-a*a);r+=o===0||o===200?l/2:l}let i=r/200;return{radius:n,scale:i>0?.5/i:1}}var Ot=(e,{radius:t,scale:n})=>{let r=Math.min(e,.999*t);return r/Math.sqrt(t*t-r*r)*n},_e=(()=>{let e=new Float32Array(256),t=0;for(let n=0;n<e.length;n++){let r=Math.max(.004,n/(e.length-1)),i=(1-(1-r)**4)**.25,o=Math.atan((1-r)**3/i**3),a=Math.asin(Math.sin(o)/1.5);e[n]=Math.tan(o-a)*(.6+i),t=Math.max(t,e[n])}return e.map(n=>n/t)})();function Bn(e){let t=Y(e,0,1)*(_e.length-1),n=Math.floor(t),r=_e[n];return r+(_e[Math.min(n+1,_e.length-1)]-r)*(t-n)}function Re({width:e,height:t},n){let r=n.depth*(n.relative?Math.min(e,t):1);return n.maxDepth===void 0?r:Math.min(r,n.maxDepth)}function Ut(e,t){let n=e.width/2,r=e.height/2,i=Y(e.radius,0,Math.min(n,r)),o=e.exponent??2,a=Re(e,t);if(t.bezel){let y=Y(Math.max(i,a),0,Math.min(n,r));return(T,E,M)=>{if(M.edge=nt(T,E,n,r,i,o),M.x=M.y=M.amount=0,M.edge>=0||a<=0||-M.edge>=a)return;let v=Math.abs(T)-n+y,b=Math.abs(E)-r+y;if(v>0&&b>0){let w=Math.max(v,b),S=o===2?v:(v/w)**(o-1),P=o===2?b:(b/w)**(o-1),A=Math.hypot(S,P);M.x=Math.sign(T)*S/A,M.y=Math.sign(E)*P/A}else v>b?M.x=Math.sign(T):M.y=Math.sign(E);M.amount=Bn(-M.edge/a)}}let l=t.dome*(t.relative?Math.min(e.width,e.height):1),{splay:s}=t,c=Math.max(0,n-a),g=Math.max(0,r-a),u=Y(i,0,Math.min(c,g)),f=a>0?1/(a*Math.SQRT2):1e6,d=Math.max(.01,Math.min(l,Math.min(n,r)-1)),h=l>0?_t(d,n):null,m=l>0?_t(d,r):null,p=.5*Math.min(n,r);return(y,T,E)=>{if(E.edge=nt(y,T,n,r,i,o),E.x=E.y=E.amount=0,E.edge>=0)return;let M=Math.abs(y),v=Math.abs(T),b=h?Math.sign(y)*Ot(M,h):Y(y/n,-1,1),w=m?Math.sign(T)*Ot(v,m):Y(T/r,-1,1);if(s<1&&p>0){let S=Math.max(0,1-(r-v)/p)*(1-s),P=Math.max(0,1-(n-M)/p)*(1-s);if(S>.001||P>.001){let A=Math.hypot(b,w);b*=1-S,w*=1-P;let L=Math.hypot(b,w);L>.001&&(b*=A/L,w*=A/L)}}E.x=b,E.y=w,E.amount=.5*(1+Wn(nt(y,T,c,g,u,o)*f))}}var Bt=({edge:e,amount:t})=>Math.min(1,t*20,-e);function zn(e,t,n,r){let{width:i,height:o}=e,a=i/2,l=o/2,s=Math.max(1,Math.round(i*r)),c=Math.max(1,Math.round(o*r)),g=new Uint8ClampedArray(s*c*4),u=new Uint8ClampedArray(s*c*4),f=new Uint8ClampedArray(s*c*4),d=new Uint8ClampedArray(s*c*4),h=(v,b,w,S=255)=>{v[b]=v[b+1]=v[b+2]=w,v[b+3]=S},m=Ut(e,t),p={edge:0,x:0,y:0,amount:0},y=Math.cos(n.angle*Math.PI/180),T=Math.sin(n.angle*Math.PI/180),E=(1-n.spread)*Math.SQRT2,M=n.spread*Math.SQRT2;for(let v=0;v<c;v++)for(let b=0;b<s;b++){let w=(v*s+b)*4,S=(b+.5)/s*i-a,P=(v+.5)/c*o-l;m(S,P,p);let{edge:A,amount:L}=p,F=Math.round(255*Y(-A,0,1));if(A>=0){h(d,w,0,F),h(g,w,128),h(u,w,128),h(f,w,128,0);continue}h(d,w,Math.round(255*L),F),h(g,w,Math.round((.5-.5*p.x*L)*255)),h(u,w,Math.round((.5-.5*p.y*L)*255));let N=Math.abs(Y(S/a,-1,1)*y+Y(P/l,-1,1)*T),B=M>.001?n.glow*Y((N-E)/M,0,1)**n.glowPower*L:0,G=n.edge*Math.max(0,1+A/n.edgeWidth)*N**n.edgePower,_=Math.min(1,B+G);h(f,w,Math.round(127*_+128),Math.round(255*Bt(p)))}return{columns:s,rows:c,across:g,down:u,light:f,shape:d}}function zt(e,t,n){let{width:r,height:i}=e,o=Math.max(1,Math.round(r*n)),a=Math.max(1,Math.round(i*n)),l=new Float32Array(o*a*4),s=Ut(e,t),c={edge:0,x:0,y:0,amount:0};for(let g=0;g<a;g++)for(let u=0;u<o;u++){if(s((u+.5)/o*r-r/2,(g+.5)/a*i-i/2,c),c.edge>=0)continue;let f=(g*o+u)*4;l[f]=c.x*c.amount,l[f+1]=c.y*c.amount,l[f+2]=Math.max(0,Bt(c)),l[f+3]=Y(-c.edge,0,1)}return{columns:o,rows:a,data:l}}var Nt=new Map;function Vn(e,t){let n=Nt.get(e);if(n)return n;let r=t(),i=document.createElement("canvas");i.width=r.columns,i.height=r.rows;let o=i.getContext("2d",{willReadFrequently:!0});if(!o)return null;let a=o.createImageData(r.columns,r.rows),l=c=>(a.data.set(c),o.putImageData(a,0,0),i.toDataURL()),s={across:l(r.across),down:l(r.down),light:l(r.light),shape:l(r.shape)};return Nt.set(e,s),s}var at=()=>/AppleWebKit\//.test(navigator.userAgent)&&!/Chrom(?:e|ium)\//.test(navigator.userAgent),Oe=["1 0 0 0 0  0 0 0 0 0  0 0 0 0 0","0 0 0 0 0  0 1 0 0 0  0 0 0 0 0","0 0 0 0 0  0 0 0 0 0  0 0 1 0 0"],me=(e,t,n)=>C("feColorMatrix",{in:e,type:"matrix",values:t,result:n}),Ne=(e,t,n,r,i)=>C("feComposite",{in:e,in2:t,operator:"arithmetic",k2:n,k3:r,result:i});function Xn(e){return[...Oe.map((t,n)=>me(`ray-${e}-${n}`,`${t}  0 0 0 0.3333 0`,`light-${e}-${n}`)),Ne(`light-${e}-0`,`light-${e}-1`,1,1,`light-${e}-01`),Ne(`light-${e}-01`,`light-${e}-2`,1,1,`spread-${e}`),me(`spread-${e}`,"3 0 0 0 0  0 3 0 0 0  0 0 3 0 0  0 0 0 1 0",`bent-${e}`)]}function qn(e,t){let n=t==="light"?1:0,r=[],i=l=>[0,1,2].map(s=>s===l?`${[0,1,2].map(c=>c===l?n?-1:1:0).join(" ")} 0 ${n}`:"0 0 0 0 0").join("  ")+"  0 0 0 1 0";Oe.forEach((l,s)=>{let c=`ray-${e}-${s}`;r.push(me(c,"0 0 0 1 0  0 0 0 1 0  0 0 0 1 0  0 0 0 0 1",`cover-${e}-${s}`),me(c,"0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0",`covers-${e}-${s}`),me(c,i(s),`inks-${e}-${s}`))}),r.push(C("feBlend",{in:`cover-${e}-0`,in2:`cover-${e}-1`,mode:"lighten",result:`most-${e}-01`}),C("feBlend",{in:`most-${e}-01`,in2:`cover-${e}-2`,mode:"lighten",result:`most-${e}`}),me(`most-${e}`,`0 0 0 0 ${n}  0 0 0 0 ${n}  0 0 0 0 ${n}  1 0 0 0 0`,`inked-${e}`));let o=`inked-${e}`;Oe.forEach((l,s)=>{let[c,g]=n?[`covers-${e}-${s}`,`inks-${e}-${s}`]:[`inks-${e}-${s}`,`covers-${e}-${s}`];r.push(Ne(o,c,s===0?.5:1,.5,`inked-${e}-${s}a`),Ne(`inked-${e}-${s}a`,g,1,-.5,`inked-${e}-${s}b`)),o=`inked-${e}-${s}b`});let a=C("feComponentTransfer",{in:o,result:`bent-${e}`});return a.append(C("feFuncA",{type:"linear",slope:2,intercept:0})),r.push(a),r}function Vt(e,t,n){let r=t?"objectBoundingBox":"userSpaceOnUse",i=C("filter",{filterUnits:r,primitiveUnits:r,"color-interpolation-filters":"sRGB"});if(t)for(let[l,s]of Object.entries({x:0,y:0,width:1,height:1}))i.setAttribute(l,String(s));let o=e.length===1,a=e.map(({maps:l,shine:s,blur:c,ink:g},u)=>{let f=M=>o?M:`${M}-${u}`,d=(M,v)=>C("feImage",{href:M,preserveAspectRatio:"none",result:v}),h=[d(l.across,`across-${u}`),d(l.down,`down-${u}`),d(l.light,f("raw")),C("feFlood",{"flood-color":"rgb(128, 128, 128)",result:`neutral-${u}`})];n&&h.push(d(l.shape,f("shape"))),i.append(...h);for(let M of["across","down"]){let v=C("feComponentTransfer",{in:`${M}-grey-${u}`,result:`${M}-pull-${u}`});v.append(C("feFuncA",{type:"linear",slope:0,intercept:.5})),i.append(C("feComposite",{in:`${M}-${u}`,in2:`neutral-${u}`,operator:"over",result:`${M}-grey-${u}`}),v)}let m=Oe.map((M,v)=>{let b=C("feDisplacementMap",{in:"SourceGraphic",in2:`across-pull-${u}`,xChannelSelector:"R",yChannelSelector:"A",result:`across-${u}-${v}`}),w=C("feDisplacementMap",{in:`across-${u}-${v}`,in2:`down-pull-${u}`,xChannelSelector:"A",yChannelSelector:"R",result:`ray-${u}-${v}`});return h.push(b),i.append(b,w),[b,w]});i.append(...g?qn(u,g):Xn(u));let p;if(c){p=C("feGaussianBlur",{in:`bent-${u}`,result:`soft-${u}`});let M=d(l.shape,`weight-${u}`);h.push(M),i.append(M,C("feColorMatrix",{in:`weight-${u}`,type:"matrix",values:"0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0",result:`bends-${u}`}),p,C("feComposite",{in:`soft-${u}`,in2:`bends-${u}`,operator:"in",result:`soft-in-${u}`}),C("feComposite",{in:`bent-${u}`,in2:`bends-${u}`,operator:"out",result:`sharp-${u}`}),C("feComposite",{in:`soft-in-${u}`,in2:`sharp-${u}`,operator:"arithmetic",k2:1,k3:1,result:`softened-${u}`}))}let y=c?`softened-${u}`:`bent-${u}`,T=y,E;if(s>0){let M=`0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 1 0 ${-.5019607843137255}`,v=C("feComposite",{in:`glint-${u}`,in2:y,operator:"arithmetic",k2:s,k3:1,result:`lit-${u}`});i.append(C("feColorMatrix",{in:f("raw"),type:"matrix",values:M,result:`glint-${u}`}),v),E=b=>v.setAttribute("k2",String(s*b)),T=`lit-${u}`}else if(s<0){let M=b=>{let w=`0 0 ${b} 0 ${1-128*b/255}`;return`${w}  ${w}  ${w}  0 0 0 0 1`},v=C("feColorMatrix",{in:f("raw"),type:"matrix",values:M(s),result:`shade-${u}`});i.append(v,C("feComposite",{in:`shade-${u}`,in2:y,operator:"arithmetic",k1:1,result:`lit-${u}`})),E=b=>v.setAttribute("values",M(s*b)),T=`lit-${u}`}return i.append(C("feComposite",{in:T,in2:f("raw"),operator:"in",result:f("inside")})),{boxed:h,rays:m,soften:p,light:E}});if(!o)for(let l of["raw","inside",...n?["shape"]:[]]){let s=C("feMerge",{result:l});e.forEach((c,g)=>s.append(C("feMergeNode",{in:`${l}-${g}`}))),i.append(s)}return i.append(C("feComposite",{in:"SourceGraphic",in2:"raw",operator:"out",result:"outside"}),C("feComposite",{in:"inside",in2:"outside",operator:"arithmetic",k2:1,k3:1,result:"seen"})),n&&i.append(C("feComposite",{in:"seen",in2:"shape",operator:"in"})),{filter:i,parts:a}}function Xt(e,t,n,r,i){if(!i)for(let[o,a]of Object.entries({x:0,y:0,width:n,height:r}))e.filter.setAttribute(o,String(a));t.forEach((o,a)=>{let l=e.parts[a],s=[1+.2*o.dispersion,1+.1*o.dispersion,1];l.rays.forEach(([u,f],d)=>{u.setAttribute("scale",String((i?o.reach/n:o.reach)*s[d])),f.setAttribute("scale",String((i?o.reach/r:o.reach)*s[d]))});let c=Math.max(o.blur,.01);l.soften?.setAttribute("stdDeviation",i?`${c/n} ${c/r}`:String(c)),l.light?.(o.light??1);let g=i?{x:o.x/n,y:o.y/r,width:o.width/n,height:o.height/r}:{x:o.x,y:o.y,width:o.width,height:o.height};for(let u of l.boxed)for(let[f,d]of Object.entries(g))u.setAttribute(f,String(d))})}var jn=new Map([["round",1],["squircle",2],["square",1/0],["bevel",0],["scoop",-1],["notch",-1/0]]);function Kn(e){let t=e.getPropertyValue("corner-top-left-shape").trim(),n=jn.get(t);if(n!==void 0)return n;let r=/^superellipse\(\s*(.+?)\s*\)$/.exec(t)?.[1];if(!r)return 1;if(r.endsWith("infinity"))return r.startsWith("-")?-1/0:1/0;let i=parseFloat(r);return Number.isFinite(i)?i:1}var Yn=10;function te(e,t=getComputedStyle(e)){let n=e.offsetWidth,r=e.offsetHeight;if(!n||!r)return null;let i=t.borderTopLeftRadius,o=Kn(t),a=o>=Yn?0:Math.min(n/2,r/2,i.endsWith("%")?Math.min(n,r)*parseFloat(i)/100:parseFloat(i)||0);return o>1&&a>0?{width:n,height:r,radius:a,exponent:2**o}:{width:n,height:r,radius:a}}var Ge="data-glisse-refraction",Q=e=>e.closest(`[${Ge}]`)?.getAttribute(Ge)==="off";function $e(e,t,n){let r=parseFloat(e.getPropertyValue("--hg-lens-shine"))||0,i=n.strengthProperty?parseFloat(e.getPropertyValue(n.strengthProperty)):NaN,o=r>0?n.darkStrength??n.strength:n.strength,a=Number.isFinite(i)?i:o,l=n.dispersionProperty?parseFloat(e.getPropertyValue(n.dispersionProperty)):NaN,s=Number.isFinite(l)?Math.max(0,l):n.dispersion;return{reach:a*(n.bezel?Re(t,n):Math.min(t.width,t.height)),dispersion:s,page:r}}function qt(e,t,n=e){let r=getComputedStyle(e),i=n===e?te(e,r):te(n);if(!i)return null;let{width:o,height:a,radius:l}=i,{reach:s,dispersion:c,page:g}=$e(r,i,t),u=!Q(e),f=u?s:0,d=t.paintsLight?0:t.shine===void 0?g:Math.sign(g)*t.shine,h=Math.min(devicePixelRatio||1,2),m=g<0&&!t.paintsLight?Gn:Nn,p=t.edgeWidth===void 0?m:{...m,edgeWidth:t.edgeWidth},y=[o,a,l,i.exponent??2,h,JSON.stringify(p),JSON.stringify(t)].join("|"),T=Vn(y,()=>zn(i,t,p,h)),E=u?t.blur??0:0,M=t.ink?g<0?"light":"dark":void 0;return T?{maps:T,key:`${y}|${d}|${M}`,shine:d,ink:M,blur:E,reach:f,dispersion:c,width:o,height:a}:null}var rt=new Map,Qn=0;function it(e){let{content:t}=e,n=t.getBoundingClientRect(),r=t.offsetWidth??(t.clientWidth||n.width),i=t.offsetHeight??(t.clientHeight||n.height),o=[];if(r&&i){let u=n.width/r||1;for(let f of e.members){let d=f.glass.getBoundingClientRect();if(!f.fit||!d.width||!d.height)continue;let h=d.width/u,m=d.height/u,p=f.fit.reach*(Math.min(h,m)/Math.min(f.fit.width,f.fit.height))*f.amount,{dispersion:y}=f.fit,T=f.fit.blur*f.amount,E=f.options.lightLifts?f.amount:1;f.placed={x:(d.left-n.left)/u,y:(d.top-n.top)/u,width:h,height:m,reach:p,dispersion:y,blur:T,light:E},o.push(f)}}if(!o.length){e.placed="",t.style.removeProperty("filter"),e.standIn&&t.style.removeProperty("visibility"),e.standIn=!1;return}let a=at(),l=o.some(u=>u.replaces);e.standIn=l;let s=o.map(u=>u.fit.key).join(`
`)+(l?`
stand-in`:"");(s!==e.built||!e.graph)&&(e.graph?.filter.remove(),e.graph=Vt(o.map(u=>u.fit),a,l),Se().append(e.graph.filter),e.built=s,e.placed="");let c=o.map(u=>u.placed),g=[r,i,...c.flatMap(({x:u,y:f,width:d,height:h,reach:m,dispersion:p,blur:y,light:T=1})=>[u,f,d,h,m,p,y,T])].map(u=>u.toFixed(2)).join(" ");if(g!==e.placed){e.placed=g,Xt(e.graph,c,r,i,a),e.graph.filter.id=`${e.name}-${++e.version}`,t.style.filter=`url("#${e.graph.filter.id}")`;for(let u of o){if(!u.replaces)continue;t.style.visibility="visible";let{x:f,y:d,width:h,height:m}=u.placed,p=u.replaces.getBoundingClientRect(),y=n.width/r||1;pe(u.replaces,{image:`url("${u.fit.maps.shape}"), linear-gradient(#000, #000)`,position:`${f+(n.left-p.left)/y}px ${d+(n.top-p.top)/y}px, 0 0`,size:`${h}px ${m}px, 100% 100%`})}}}function Ae(e){if("requestIdleCallback"in window){let n=requestIdleCallback(e,{timeout:500});return()=>cancelIdleCallback(n)}let t=setTimeout(e,50);return()=>clearTimeout(t)}var Gt=["image","position","size","repeat","composite"];function pe(e,t){for(let r of Gt)e.style.removeProperty(`-webkit-mask-${r}`),e.style.removeProperty(`mask-${r}`);if(!t)return;let n={...t,repeat:"no-repeat",composite:"exclude"};for(let r of Gt)e.style.setProperty(`-webkit-mask-${r}`,r==="composite"?"xor":n[r]),e.style.setProperty(`mask-${r}`,n[r])}function jt(e,t,n,r){let i=rt.get(t);i||(i={content:t,lenses:0,members:[],name:`glisse-lens-${Qn++}`,standIn:!1,built:"",placed:"",version:0},rt.set(t,i));let o=i;o.lenses++;let a={glass:e,options:n,replaces:r,amount:1},l=!1,s=()=>{a.fit=qt(e,n)??void 0},c={setActive(g){g!==l&&(l=g,l?(o.members.push(a),s()):(o.members.splice(o.members.indexOf(a),1),r&&pe(r)),it(o))},update(g){g!==void 0&&(a.amount=Y(g,0,1)),l&&it(o)},refit(){l&&(s(),it(o))},destroy(){c.setActive(!1),!(--o.lenses>0)&&(o.graph?.filter.remove(),rt.delete(t))}};return c}var ot=new Map;function Kt(e,t,n=e){let r=qt(e,t,n);if(!r)return;let{maps:i,key:o,shine:a,reach:l,dispersion:s,width:c,height:g}=r,u=`${o}|${l}|${s}`,f=ot.get(u);if(!f){let d=Vt([{maps:i,shine:a}],!1,!1);Xt(d,[{x:0,y:0,width:c,height:g,reach:l,dispersion:s,blur:0}],c,g,!1),f=`glisse-backdrop-${ot.size}`,d.filter.id=f,Se().append(d.filter),ot.set(u,f)}e.style.setProperty("--hg-filter",`url("#${f}") var(--hg-finish, saturate(1.5))`)}var Zn=/^(IMG|VIDEO|CANVAS)$/,Jn=`#version 300 es
out vec2 st;
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  st = vec2(corner.x + 1.0, 1.0 - corner.y) * 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`,er=`#version 300 es
precision highp float;
uniform sampler2D under;
uniform vec2 size;
uniform float radius;
uniform float curve;
uniform float turn;
uniform float depth;
uniform float bend;
uniform float split;
uniform float zoom;
uniform float soft;
uniform float finest;
uniform vec2 origin;
uniform vec2 span;
uniform float saturation;
uniform float gain;
uniform vec3 light;
uniform vec4 tint;
uniform float backed;
uniform int count;
uniform vec4 boxes[4];
uniform float rounds[4];
uniform float curves[4];
uniform vec4 paints[4];
in vec2 st;
out vec4 colour;

// A coarse level read once shows its texels as blocks. Nine readings a texel
// apart, weighted as a Gaussian, one level finer, are as soft and smooth.
vec3 media(vec2 point, float level) {
  vec2 uv = (origin + point) / span;
  if (level < 0.5) return textureLod(under, uv, level).rgb;
  float finer = max(level - 1.0, 0.0);
  vec2 step_ = exp2(finer) / vec2(textureSize(under, 0));
  vec3 sum = textureLod(under, uv, finer).rgb * 4.0;
  sum += (textureLod(under, uv + vec2(step_.x, 0.0), finer).rgb + textureLod(under, uv - vec2(step_.x, 0.0), finer).rgb +
          textureLod(under, uv + vec2(0.0, step_.y), finer).rgb + textureLod(under, uv - vec2(0.0, step_.y), finer).rgb) * 2.0;
  sum += textureLod(under, uv + step_, finer).rgb + textureLod(under, uv - step_, finer).rgb +
         textureLod(under, uv + vec2(step_.x, -step_.y), finer).rgb + textureLod(under, uv + vec2(-step_.x, step_.y), finer).rgb;
  return sum / 16.0;
}

// The way a corner's curve faces where it passes through a point, the curve
// being x^e + y^e = 1: e is 2 for a circle's and more for a squarer one, as
// CSS's corner-shape has it (see lens.ts). The larger of the two is brought
// to 1 first, as a high power of a small number is nothing at all.
vec2 facing(vec2 at, float e) {
  return normalize(pow(at / max(at.x, at.y), vec2(e - 1.0)));
}

// The point of that curve in line with a point, from the corner's centre.
vec2 onto(vec2 at, float e) {
  float most = max(at.x, at.y);
  return at / (most * pow(pow(at.x / most, e) + pow(at.y / most, e), 1.0 / e));
}

// How far outside a rounded box's edge a point is, given how far past the
// centre of its nearest corner it is, the corner being r across. In a corner
// squarer than a circle's there's no formula for it: from the point of the
// curve it's in line with, it's a few steps along the curve to the nearest.
float outside(vec2 corner, float r, float e) {
  if (e == 2.0 || r <= 0.0 || corner.x <= 0.0 || corner.y <= 0.0)
    return length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - r;
  vec2 at = corner / r;
  vec2 near = onto(at, e);
  for (int i = 0; i < 6; i++) {
    vec2 along = facing(near, e).yx * vec2(-1.0, 1.0);
    near = onto(max(near + along * dot(at - near, along), 1e-6), e);
  }
  return sign(dot(at - near, facing(near, e))) * distance(at, near) * r;
}

// What's under the glass at a point: the media, if there is any, then each
// layer over it, a rounded box of one colour, softened as far as the frost.
vec4 seen(vec2 point, float level) {
  vec4 shown = backed > 0.5 ? vec4(media(point, level), 1.0) : vec4(0.0);
  float feather = max(1.0, exp2(soft) * 0.5);
  for (int i = 0; i < 4; i++) {
    if (i >= count) break;
    float away = outside(abs(point - boxes[i].xy) - boxes[i].zw + rounds[i], rounds[i], curves[i]);
    float cover = clamp(0.5 - away / feather, 0.0, 1.0) * paints[i].a;
    shown = shown * (1.0 - cover) + vec4(paints[i].rgb * cover, cover);
  }
  return shown;
}

void main() {
  vec2 point = st * size;
  vec2 from = point - size * 0.5;
  float edge = outside(abs(from) - size * 0.5 + radius, radius, curve);

  // The way in from the rim, turned smoothly round each corner.
  vec2 round = abs(from) - size * 0.5 + turn;
  vec2 out_ = round.x > 0.0 && round.y > 0.0
    ? sign(from) * (curve == 2.0 ? normalize(round) : facing(round, curve))
    : round.x > round.y ? vec2(sign(from.x), 0.0) : vec2(0.0, sign(from.y));

  float x = clamp(-edge / max(depth, 0.001), 0.0, 1.0);
  float pull = bend * (1.0 - sqrt((2.0 - x) * x));
  vec2 base = size * 0.5 + from / zoom - out_ * pull;
  vec2 spread = out_ * pull * split;
  // What's bent is also squeezed, so it's read a little softer.
  float level = max(0.0, finest + soft);

  vec4 shown;
  if (dot(spread, spread) < 0.04) {
    shown = seen(base, level);
  } else {
    // Read as softly as the readings are apart, so the colours run into each other and don't band.
    float wide = max(level, finest + log2(max(length(spread) / 3.0, 1.0)));
    vec4 a = seen(base + spread, wide);
    vec4 b = seen(base + spread * 0.6667, wide);
    vec4 c = seen(base + spread * 0.3333, wide);
    vec4 d = seen(base, wide);
    vec4 e = seen(base - spread * 0.3333, wide);
    vec4 f = seen(base - spread * 0.6667, wide);
    vec4 g = seen(base - spread, wide);
    shown = vec4(
      (a.r + b.r * 0.6667 + c.r * 0.3333) * 0.5,
      (b.g * 0.3333 + c.g * 0.6667 + d.g + e.g * 0.6667 + f.g * 0.3333) / 3.0,
      (e.b * 0.3333 + f.b * 0.6667 + g.b) * 0.5,
      (a.a + b.a + c.a + d.a + e.a + f.a + g.a) / 7.0
    );
  }

  // Colours are held times their alpha.
  shown.rgb = min(shown.rgb * gain, shown.a);
  float grey = dot(shown.rgb, vec3(0.2126, 0.7152, 0.0722));
  shown.rgb = clamp(mix(vec3(grey), shown.rgb, saturation), 0.0, shown.a);
  shown = shown * (1.0 - tint.a) + vec4(tint.rgb * tint.a, tint.a);

  // The rim catches the light as the system's key and fill highlights do: a
  // fine line along the edge and a soft glow inside it, brightest where they
  // face the light from the upper left and, less, its echo from the lower right.
  if (light.y > 0.0) {
    float line = clamp(1.0 + edge / light.x, 0.0, 1.0);
    float glow = clamp(1.0 + edge / light.z, 0.0, 1.0);
    float key = clamp(dot(out_, vec2(-0.7071, -0.7071)), 0.0, 1.0);
    float fill = clamp(dot(out_, vec2(0.7071, 0.7071)), 0.0, 1.0);
    float lit = light.y * (0.3 + 0.7 * max(key, 0.6 * fill)) * max(line * line, 0.45 * glow * glow);
    shown = shown * (1.0 - lit) + vec4(lit);
  }
  colour = shown * clamp(0.5 - edge, 0.0, 1.0);
}`,tr=["size","radius","curve","turn","depth","bend","split","zoom","soft","finest","origin","span","saturation","gain","light","tint","backed","count","boxes","rounds","curves","paints"],ie,st=0,Yt=0;function ue(){if(ie!==void 0)return ie;if(ie=null,typeof document>"u")return null;try{ie=nr()}catch{}return ie}function nr(){let e=document.createElement("canvas"),t=e.getContext?.("webgl2",{antialias:!1,depth:!1,stencil:!1,premultipliedAlpha:!0}),n=document.createElement("canvas").getContext?.("2d",{willReadFrequently:!0});if(!t||!n)return null;let r=t.createProgram();for(let[a,l]of[[t.VERTEX_SHADER,Jn],[t.FRAGMENT_SHADER,er]]){let s=t.createShader(a);t.shaderSource(s,l),t.compileShader(s),t.attachShader(r,s)}if(t.linkProgram(r),!t.getProgramParameter(r,t.LINK_STATUS))return null;t.useProgram(r),t.uniform1i(t.getUniformLocation(r,"under"),0),t.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),t.enable(t.SCISSOR_TEST),e.addEventListener("webglcontextlost",()=>{document.visibilityState!=="hidden"&&(st=performance.now()-Yt>1e4?1:st+1),ie=st>3?null:void 0;for(let a of Ce.values())a.texture=null},{once:!0}),Yt=performance.now();let i=t.createTexture();t.bindTexture(t.TEXTURE_2D,i),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,1,1,0,t.RGBA,t.UNSIGNED_BYTE,new Uint8Array(4)),t.viewport(0,0,1,1),t.scissor(0,0,1,1),t.drawArrays(t.TRIANGLES,0,3),n.drawImage(e,0,0),t.deleteTexture(i);let o=Object.fromEntries(tr.map(a=>[a,t.getUniformLocation(r,a)]));return{canvas:e,gl:t,at:o,largest:Math.min(Number(t.getParameter(t.MAX_TEXTURE_SIZE))||4096,8192),pen:n}}var rr=3e4,Ce=new Map;function nn(e){let[t,n]=e instanceof HTMLImageElement?[e.naturalWidth,e.naturalHeight]:e instanceof HTMLVideoElement?[e.videoWidth,e.videoHeight]:[e.width,e.height];return!t||!n||e instanceof HTMLImageElement&&!e.complete||e instanceof HTMLVideoElement&&e.readyState<2?null:[t,n]}var ir=({media:e,shot:t},n)=>e instanceof HTMLImageElement?or(e):e instanceof HTMLVideoElement?t??e.currentTime:n,Qt=new WeakMap;function or(e){let t=e.currentSrc||e.src;if(typeof e.decode!="function")return t;let n=Qt.get(e);if(n?.of!==t){let r={of:t,done:!1};Qt.set(e,n=r);let i=()=>{r.done=!0};e.decode().then(i,i)}return n.done?t:`${t} `}function ar(e){let t=e.media;if(t instanceof HTMLCanvasElement)return;let n=()=>{if(!e.barred)return;e.barred=!1;let o=[...e.again];e.again.clear();for(let a of o)a()},r=t instanceof HTMLVideoElement?"loadeddata":"load";if(t.addEventListener(r,n),e.unwatch=()=>t.removeEventListener(r,n),!(t instanceof HTMLVideoElement)||!t.requestVideoFrameCallback)return;e.shot=0;let i=()=>{e.held&&(e.shot++,t.requestVideoFrameCallback(i))};t.requestVideoFrameCallback(i)}function Zt(e,t,n){if(t.barred)return!1;if(t.frame===n)return!!t.texture;t.frame=n;let{media:r}=t;if(!r.isConnected)return!!t.texture;r instanceof HTMLCanvasElement&&(ct=!0);let i=nn(r);if(!i)return!!t.texture;let o=ir(t,n);if(t.texture&&o===t.shows)return!0;let{gl:a}=e;t.texture?a.bindTexture(a.TEXTURE_2D,t.texture):(t.texture=a.createTexture(),a.bindTexture(a.TEXTURE_2D,t.texture),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_MIN_FILTER,a.LINEAR_MIPMAP_LINEAR),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_MAG_FILTER,a.LINEAR),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_WRAP_S,a.CLAMP_TO_EDGE),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_WRAP_T,a.CLAMP_TO_EDGE));try{let l=Math.min(1,e.largest/i[0],e.largest/i[1]);if(l<1){let s=e.pen.canvas;s.width=Math.floor(i[0]*l),s.height=Math.floor(i[1]*l),e.pen.drawImage(r,0,0,s.width,s.height),a.texImage2D(a.TEXTURE_2D,0,a.RGBA,a.RGBA,a.UNSIGNED_BYTE,s),[t.width,t.height]=[s.width,s.height]}else a.texImage2D(a.TEXTURE_2D,0,a.RGBA,a.RGBA,a.UNSIGNED_BYTE,r),[t.width,t.height]=i}catch{t.barred=!0,a.deleteTexture(t.texture),t.texture=null;for(let l of t.lenses)l.bar();return!1}return a.generateMipmap(a.TEXTURE_2D),t.shows=o,t.version++,!0}function Jt(e,t){let[,n,r]=new RegExp(`${t}\\(\\s*([\\d.]+)(%?)\\s*\\)`).exec(e)??[];return n?parseFloat(n)/(r?100:1):1}function ut(e){let t=e.getPropertyValue("--hg-filter");if(t.trim())return{gain:Jt(t,"brightness"),saturation:Jt(t,"saturate")};let n=parseFloat(e.getPropertyValue("--hg-gain")),r=parseFloat(e.getPropertyValue("--hg-saturate"));return{gain:Number.isFinite(n)?n:1,saturation:Number.isFinite(r)?r:1.5}}function sr(e,t,n){let r=e.getBoundingClientRect(),i=n.objectFit;if(i==="fill"||!i)return r;let o=r.width/t[0],a=r.height/t[1],l=i==="cover"?Math.max(o,a):i==="contain"?Math.min(o,a):1;if(i==="none"||i==="scale-down"){let d=e.offsetWidth?r.width/e.offsetWidth:1;l=i==="none"?d:Math.min(d,o,a)}let s=t[0]*l,c=t[1]*l,[g="50%",u="50%"]=n.objectPosition.split(" "),f=(d,h,m)=>d.endsWith("%")?h*parseFloat(d)/100:(parseFloat(d)||0)*m;return new DOMRect(r.x+f(g,r.width-s,e.offsetWidth?r.width/e.offsetWidth:1),r.y+f(u,r.height-c,e.offsetHeight?r.height/e.offsetHeight:1),s,c)}var oe=new Set,de=0,Be=0,ct=!1,en=-1,We;function lr(){We||(We=new MessageChannel,We.port1.onmessage=()=>{de===en&&(de=oe.size?requestAnimationFrame(dt):0)}),de=en,We.port2.postMessage(0)}function dt(){Be++,ct=!1;let e=ue();if(e)for(let t of oe)t.draw(e,Be);else{for(let t of[...oe])t.bar(!0);oe.clear()}oe.size?ct&&typeof MessageChannel<"u"?lr():de=requestAnimationFrame(dt):de=0}var Ue=new Map,lt;function tn(e){let t=Ue.get(e);if(t)return t;if(lt===void 0){let l=document.createElement("canvas");l.width=l.height=1,lt=l.getContext("2d",{willReadFrequently:!0})}let n=lt;if(!n)return[0,0,0,0];n.clearRect(0,0,1,1),n.fillStyle="#0000",n.fillStyle=e,n.fillRect(0,0,1,1);let[r=0,i=0,o=0,a=0]=n.getImageData(0,0,1,1).data;return t=[r/255,i/255,o/255,a/255],Ue.size>64&&Ue.clear(),Ue.set(e,t),t}var rn=e=>Zn.test(e.tagName)&&!!ue();function cr(e,t,n){let r=parseFloat(e.getPropertyValue("--hg-glass-depth"));return Number.isFinite(r)?Math.max(0,Math.min(1,r))*Math.min(t.width,t.height)/2:Re(t,n)}var ur=e=>`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${e.width} ${e.height}' preserveAspectRatio='none'>${e.exponent?`<path d='${Wt(e)}'/>`:`<rect width='${e.width}' height='${e.height}' rx='${e.radius}'/>`}</svg>`)}")`;function on(e,t,n,r={}){let{layers:i,replaces:o,tune:a,instead:l}=r,s=null,c=document.createElement("i");c.className="hg-drawn",c.setAttribute("aria-hidden","true");let g=document.createElement("canvas"),u=g.getContext("2d");c.append(g);let f=t?Ce.get(t):void 0;t&&!f&&(f={media:t,texture:null,width:0,height:0,shows:void 0,frame:-1,version:0,barred:!1,lenses:new Set,held:0,again:new Set},Ce.set(t,f)),f&&!f.held++&&(clearTimeout(f.spare),f.unwatch?.(),ar(f));let d=f??null,h=Ae(()=>{if(M||matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more)").matches)return;let I=ue();I&&d&&!d.texture&&t instanceof HTMLImageElement&&Zt(I,d,Be)}),m=new Float32Array(16),p=new Float32Array(4),y=new Float32Array(4),T=new Float32Array(16),E=!1,M=!1,v=null,b=0,w=0,S=0,P=0,A=1.5,L=1,F=1,N="",B="",G="",_="",k=null,z=null,x=()=>{if(k=getComputedStyle(e),z=t?getComputedStyle(t):null,v=te(e,k),!v)return;if(a){b=a.depth*Math.min(v.width,v.height)/2;let V=!Q(e);w=V?a.bend*b:0,{dispersion:S,blur:P}=a,A=a.saturate??1.5,L=1,F=V?a.zoom??1:1}else{b=cr(k,v,n);let V=$e(k,v,n);w=V.reach/Math.max(Re(v,n),.001)*b*.5,S=V.dispersion;let $=parseFloat(k.getPropertyValue("--hg-blur"));P=Number.isFinite($)?$:3,{gain:L,saturation:A}=ut(k);let D=parseFloat(k.getPropertyValue("--hg-glass-zoom"));F=Number.isFinite(D)?Math.max(.25,Math.min(8,D)):1}G=o?ur(v):"";let I=[v.width,v.height,v.radius,v.exponent??2,b,w,S,P,A,L,F].join("|");I!==B&&(B=I,N="",_="")},ge=I=>{I?c.parentNode!==e&&e.prepend(c):(c.remove(),e.removeAttribute("data-drawn"))},se=()=>{M||!s||(s.setActive(!1),s.destroy(),s=null,E&&(E=!1,le.setActive(!0)))},J={bar(I){i&&!I||(ge(!1),o&&pe(o),_="",d?.lenses.delete(J),oe.delete(J),!(s||!l)&&(s=l(),I||d?.again.add(se),E&&s.setActive(!0)))},draw(I,V){if(!u||!v||!k||(e.offsetWidth!==v.width||e.offsetHeight!==v.height)&&(x(),!v))return;let $=e.getBoundingClientRect();if(!$.width||!$.height||$.bottom<0||$.right<0||$.top>innerHeight||$.left>innerWidth||c.checkVisibility?.()===!1)return;let D=Math.min(devicePixelRatio||1,2),U=$,q=d&&!(d.barred&&i)?d:null;if(q&&t&&z){if(!Zt(I,q,V))return;let j=nn(t);if(!j||(U=sr(t,j,z),!U.width||!U.height))return}if(c.parentNode!==e&&ge(!0),o&&!q){let j=o.getBoundingClientRect(),K=o.offsetWidth?j.width/o.offsetWidth:1,ce=`${(($.x-j.x)/K).toFixed(2)}px ${(($.y-j.y)/K).toFixed(2)}px, 0 0`,Ee=`${($.width/K).toFixed(2)}px ${($.height/K).toFixed(2)}px, 100% 100%`;ce+Ee!==_&&(_=ce+Ee,pe(o,{image:`${G}, linear-gradient(#000, #000)`,position:ce,size:Ee}))}let W=0;for(let j of i?.()??[]){if(W===4)break;let K=j.getBoundingClientRect();if(!K.width||!K.height)continue;let ce=getComputedStyle(j),[Ee,Fn,In,Hn]=tn(ce.backgroundColor),Dt=Hn*(parseFloat(ce.opacity)||0);if(Dt<=0)continue;let kn=j.offsetWidth?K.width/j.offsetWidth:1;m.set([(K.x+K.width/2-$.x)*D,(K.y+K.height/2-$.y)*D,K.width/2*D,K.height/2*D],W*4);let Pt=te(j,ce);p[W]=(Pt?.radius??0)*kn*D,y[W]=Pt?.exponent??2,T.set([Ee,Fn,In,Dt],W*4),W++}let he=k.backgroundColor,ne=[($.x-U.x).toFixed(2),($.y-U.y).toFixed(2),$.width.toFixed(2),$.height.toFixed(2),U.width.toFixed(2),U.height.toFixed(2),D,b,w,S,P,he,q?.version,W,W?m.subarray(0,W*4).join()+p.subarray(0,W).join()+y.subarray(0,W).join()+T.subarray(0,W*4).join():""].join("|");if(ne===N)return;N=ne;let X=Math.round($.width*D),O=Math.round($.height*D),{gl:R,at:H}=I,Ct=j=>Math.ceil(j*1.25/64)*64;I.canvas.width<X&&(I.canvas.width=Ct(X)),I.canvas.height<O&&(I.canvas.height=Ct(O));let Me=Math.min($.width,$.height)/Math.min(v.width,v.height)*D,Dn=Math.min(Math.max(v.radius,b),Math.min(v.width,v.height)/2);R.viewport(0,0,X,O),R.scissor(0,0,X,O),R.clearColor(0,0,0,0),R.clear(R.COLOR_BUFFER_BIT),R.activeTexture(R.TEXTURE0),R.bindTexture(R.TEXTURE_2D,q?.texture??null),R.uniform1f(H.backed,q?1:0),R.uniform1i(H.count,W),W&&(R.uniform4fv(H.boxes,m),R.uniform1fv(H.rounds,p),R.uniform1fv(H.curves,y),R.uniform4fv(H.paints,T)),R.uniform2f(H.size,X,O),R.uniform1f(H.radius,v.radius*Me),R.uniform1f(H.curve,v.exponent??2),R.uniform1f(H.turn,Dn*Me),R.uniform1f(H.depth,b*Me),R.uniform1f(H.bend,w*Me),R.uniform1f(H.split,.2*S),R.uniform1f(H.zoom,F),R.uniform2f(H.origin,($.x-U.x)*D,($.y-U.y)*D),R.uniform2f(H.span,U.width*D,U.height*D);let Pn=d?Math.max(d.width/(U.width*D),d.height/(U.height*D)):1;R.uniform1f(H.finest,Math.log2(Math.max(Pn,.001))),R.uniform1f(H.soft,Math.log2(Math.max(1,2.5*P*Me))),R.uniform1f(H.saturation,A),R.uniform1f(H.gain,L),R.uniform3f(H.light,1.5*D,a?.rim??0,Math.max(1.5*D,.07*Math.min(X,O))),R.uniform4f(H.tint,...tn(he)),R.drawArrays(R.TRIANGLES,0,3),g.width!==X||g.height!==O?(g.width=X,g.height=O):u.clearRect(0,0,X,O),u.drawImage(I.canvas,0,I.canvas.height-O,X,O,0,0,X,O),e.hasAttribute("data-drawn")||e.setAttribute("data-drawn","whole")}},le={setActive(I){if(I!==E){if(E=I,l&&!s&&(i?!ue():d?.barred)&&(s=l(),ue()&&d?.again.add(se)),s)return s.setActive(I);if(E){if(d?.barred&&!i||!ue())return;x(),ge(!0),d?.lenses.add(J),oe.add(J),J.draw(ue(),Be),de||(de=requestAnimationFrame(dt))}else ge(!1),o&&pe(o),_="",d?.lenses.delete(J),oe.delete(J)}},update(I){s?.update(I)},refit(){s?s.refit():E&&x()},destroy(){M||(M=!0,h(),le.setActive(!1),s?.destroy(),d?.again.delete(se),!(!d||!t||--d.held>0)&&(d.spare=setTimeout(()=>{d.held||(d.unwatch?.(),d.texture&&ie&&ie.gl.deleteTexture(d.texture),d.texture=null,Ce.get(t)===d&&Ce.delete(t))},rr)))}};return le}var pt=()=>at()&&!!cn(),dr=(e,t,n)=>Math.min(n,Math.max(t,e)),fr=`#version 300 es
out vec2 uv;
out vec2 st;
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  uv = vec2(corner.x + 1.0, 1.0 - corner.y) * 0.5;
  st = (corner + 1.0) * 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`,gr=`#version 300 es
precision highp float;
uniform sampler2D under;
uniform sampler2D field;
uniform vec2 size;
uniform vec2 window;
uniform vec2 origin;
uniform float scale;
uniform float reach;
uniform float split;
in vec2 st;
out vec4 colour;

vec4 at(vec2 point) {
  vec2 from = (origin + point * scale) / window;
  if (any(lessThan(from, vec2(0.0))) || any(greaterThan(from, vec2(1.0)))) return vec4(0.0);
  return texture(under, from);
}

void main() {
  vec2 point = st * size;
  vec2 pull = texture(field, st).rg * reach;
  vec4 red = at(point - pull * (1.0 + 0.2 * split));
  vec4 green = at(point - pull * (1.0 + 0.1 * split));
  vec4 blue = at(point - pull);
  colour = vec4(red.r, green.g, blue.b, (red.a + green.a + blue.a) / 3.0);
}`,hr=`#version 300 es
precision highp float;
uniform sampler2D under;
uniform vec2 stride;
in vec2 st;
out vec4 colour;
void main() {
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -8; i <= 8; i++) {
    float x = float(i) * 0.375;
    float weight = exp(-0.5 * x * x);
    sum += texture(under, st + stride * x) * weight;
    total += weight;
  }
  colour = sum / total;
}`,mr=`#version 300 es
precision highp float;
uniform sampler2D under;
uniform sampler2D field;
uniform float saturation;
uniform float gain;
uniform vec4 tint;
in vec2 uv;
out vec4 colour;
void main() {
  vec4 lens = texture(field, uv);
  vec4 seen = texture(under, uv);
  seen.rgb = min(seen.rgb * gain, seen.a);
  float grey = dot(seen.rgb, vec3(0.2126, 0.7152, 0.0722));
  seen.rgb = clamp(mix(vec3(grey), seen.rgb, saturation), 0.0, seen.a);
  seen.rgb = seen.rgb * (1.0 - tint.a) + tint.rgb * tint.a * seen.a;
  colour = seen * min(lens.b, lens.a);
}`,ae;function cn(){if(ae!==void 0)return ae;if(ae=null,typeof document>"u")return null;try{ae=pr()}catch{}return ae}function pr(){let e=document.createElement("canvas"),t=document.createElement("canvas"),n=e.getContext?.("webgl2",{antialias:!1,depth:!1,stencil:!1}),r=t.getContext?.("2d");if(!n||!r)return null;let i=(u,...f)=>{let d=n.createProgram();for(let[h,m]of[[n.VERTEX_SHADER,fr],[n.FRAGMENT_SHADER,u]]){let p=n.createShader(h);n.shaderSource(p,m),n.compileShader(p),n.attachShader(d,p)}return n.linkProgram(d),n.getProgramParameter(d,n.LINK_STATUS)?(n.useProgram(d),n.uniform1i(n.getUniformLocation(d,"under"),0),n.uniform1i(n.getUniformLocation(d,"field"),1),{program:d,at:Object.fromEntries(f.map(h=>[h,n.getUniformLocation(d,h)]))}):null},o=i(gr,"size","window","origin","scale","reach","split"),a=i(hr,"stride"),l=i(mr,"saturation","gain","tint");if(!o||!a||!l)return null;n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),n.enable(n.SCISSOR_TEST);let s=be(n),c=n.createFramebuffer();e.addEventListener("webglcontextlost",()=>{ae=void 0});let g=Number(n.getParameter(n.MAX_TEXTURE_SIZE))||4096;return{canvas:e,gl:n,bend:o,soften:a,finish:l,under:s,largest:g,drawn:new Map,frame:c,paper:t,pen:r}}function be(e){let t=e.createTexture();return e.bindTexture(e.TEXTURE_2D,t),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),t}var an=(e,t)=>e?.endsWith("%")?parseFloat(e)/100:e==="left"||e==="top"?0:e==="right"||e==="bottom"?1:t;function ft(e,t,n){e.beginPath(),n>0&&e.roundRect?e.roundRect(t.x,t.y,t.width,t.height,Math.min(n,t.width/2,t.height/2)):e.rect(t.x,t.y,t.width,t.height)}function ze(e,t,n,r,i,o,a,l){if(!n||!r||!i.width||!i.height)return;let s=i.width,c=i.height,g=Math.max(i.width/n,i.height/r),u=Math.min(i.width/n,i.height/r),f=o==="cover"?g:o==="contain"?u:o==="scale-down"?Math.min(1,u):o==="none"?1:0;f&&(s=n*f,c=r*f);let[d,h]=a.split(" ");e.save(),ft(e,i,l),e.clip(),e.drawImage(t,i.x+(i.width-s)*an(d,.5),i.y+(i.height-c)*an(h,.5),s,c),e.restore()}function un(e){let t=[],n=0,r=0;for(let i=0;i<e.length;i++)e[i]==="("?n++:e[i]===")"?n--:e[i]===","&&!n&&(t.push(e.slice(r,i).trim()),r=i+1);return t.push(e.slice(r).trim()),t}var br={top:0,right:90,bottom:180,left:270};function vr(e,t,n){let r=/^linear-gradient\((.*)\)$/s.exec(t)?.[1];if(!r)return null;let i=un(r),o=180,a=i[0];if(/^-?[\d.]+deg$/.test(a))o=parseFloat(a),i.shift();else if(a.startsWith("to ")){let[m,p]=a.slice(3).split(" ");if(p===void 0)o=br[m]??180;else{let y=m==="left"||p==="left"?-1:1,T=m==="top"||p==="top"?1:-1;o=Math.atan2(y*n.height,T*n.width)*180/Math.PI}i.shift()}let l=o*Math.PI/180,s=Math.sin(l),c=-Math.cos(l),g=(Math.abs(n.width*s)+Math.abs(n.height*c))/2,u=n.x+n.width/2,f=n.y+n.height/2,d=e.createLinearGradient(u-s*g,f-c*g,u+s*g,f+c*g),h=i.map(m=>{let p=/^(.*?)\s+(-?[\d.]+)(%|px)$/.exec(m);return p?{colour:p[1],at:p[3]==="%"?parseFloat(p[2])/100:parseFloat(p[2])/(2*g)}:{colour:m,at:NaN}});if(h.length<2)return null;Number.isNaN(h[0].at)&&(h[0].at=0),Number.isNaN(h.at(-1).at)&&(h.at(-1).at=1);for(let m=1;m<h.length;m++){if(!Number.isNaN(h[m].at))continue;let p=m;for(;Number.isNaN(h[p].at);)p++;for(let y=m;y<p;y++)h[y].at=h[m-1].at+(h[p].at-h[m-1].at)*(y-m+1)/(p-m+1)}try{let m=0;for(let p of h)d.addColorStop(m=dr(Math.max(p.at,m),0,1),p.colour)}catch{return null}return d}var sn=new Map;function ln(e,t){let n=sn.get(e);return n||(n=new Image,n.crossOrigin="anonymous",n.src=e,sn.set(e,n)),n.complete||n.addEventListener("load",t,{once:!0}),n}var wr=["fill","stroke","stroke-width","stroke-linecap","stroke-linejoin","stroke-dasharray","opacity","fill-opacity","stroke-opacity"];function xr(e,t){let n=e.cloneNode(!0),r=[e,...e.querySelectorAll("*")],i=[n,...n.querySelectorAll("*")];r.forEach((a,l)=>{let s=a===e?t:getComputedStyle(a);for(let c of wr)i[l].style.setProperty(c,s.getPropertyValue(c))});let o=e.getBoundingClientRect();n.setAttribute("xmlns","http://www.w3.org/2000/svg"),n.setAttribute("width",String(o.width||1)),n.setAttribute("height",String(o.height||1));for(let a of["width","height","transform","translate","rotate","scale"])n.style.removeProperty(a);return n.style.color=t.color,`data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(n))}`}var dn=e=>e==="transparent"||/,\s*0\)$|\/\s*0\)$/.test(e);function yr(e,t,n,r,i){let o=parseFloat(t.borderTopLeftRadius)||0,a=t.backgroundColor,l=un(t.backgroundImage).at(-1),s=/^url\(["']?(.*?)["']?\)$/.exec(l)?.[1],c=s?ln(s,r):null,g=!dn(a);if(g||l!=="none"){let d=t.backgroundSize.split(",").at(-1).trim(),h=t.backgroundPosition.split(",").at(-1).trim();i.push({element:e,alpha:n,media:c??void 0,paint(m,p){if(g&&(m.fillStyle=a,ft(m,p,o),m.fill()),c){if(!this.barred&&c.complete&&c.naturalWidth){let T=d==="cover"||d==="contain"?d:d==="auto"?"none":"fill";ze(m,c,c.naturalWidth,c.naturalHeight,p,T,h,o)}return}let y=vr(m,l,p);y&&(m.fillStyle=y,ft(m,p,o),m.fill())}})}let u=t.objectFit,f=t.objectPosition;if(e instanceof HTMLImageElement)e.complete||e.addEventListener("load",r,{once:!0}),i.push({element:e,alpha:n,media:e,paint(d,h){!this.barred&&e.complete&&e.naturalWidth&&ze(d,e,e.naturalWidth,e.naturalHeight,h,u,f,o)}});else if(e instanceof HTMLVideoElement)i.push({element:e,alpha:n,media:e,live:()=>`${e.currentTime}|${e.readyState}`,paint(d,h){!this.barred&&e.readyState>=2&&ze(d,e,e.videoWidth,e.videoHeight,h,u,f,o)}});else if(e instanceof SVGSVGElement){let d=ln(xr(e,t),r);i.push({element:e,alpha:n,paint(h,m){d.complete&&d.naturalWidth&&h.drawImage(d,m.x,m.y,m.width,m.height)}})}else if(e instanceof HTMLCanvasElement){let d=0;i.push({element:e,alpha:n,media:e,live:()=>d++,paint(h,m){!this.barred&&e.width&&e.height&&ze(h,e,e.width,e.height,m,"fill",f,o)}})}}function Mr(e,t,n,r){let i=[],o=document.createRange(),a=n.measureText("x"),l=a.fontBoundingBoxAscent??a.actualBoundingBoxAscent,s=a.fontBoundingBoxDescent??a.actualBoundingBoxDescent,c=t.textTransform==="uppercase",g=t.textTransform==="lowercase",u=null,f=0,d=0,h=0;for(let m of e.data){o.setStart(e,h),o.setEnd(e,h+=m.length);let p=o.getClientRects()[0];if(!p||!p.width||!m.trim()){u=null;continue}if(u&&(Math.abs(p.top-d)>p.height/2||p.left<f-1)&&(u=null),!u){let y=p.top+(p.height-l-s)/2+l;i.push(u={text:"",x:p.left-r.left,y:y-r.top}),d=p.top}u.text+=c?m.toUpperCase():g?m.toLowerCase():m,f=p.right}return i}function Er(e,t,n,r,i,o){if(!e.data.trim())return;let a=t.getBoundingClientRect(),l=t instanceof HTMLElement&&t.offsetHeight?a.height/t.offsetHeight:1,s=`${n.fontStyle} ${n.fontWeight} ${parseFloat(n.fontSize)*l}px ${n.fontFamily}`,c=n.letterSpacing==="normal"?"0px":`${parseFloat(n.letterSpacing)*l}px`,g=n.webkitTextFillColor||n.color;i.font=s;let u=Mr(e,n,i,a);!u.length||dn(g)||o.push({element:t,alpha:r,paint(f,d){f.font=s,f.fillStyle=g,f.textBaseline="alphabetic","letterSpacing"in f&&(f.letterSpacing=c);for(let h of u)f.fillText(h.text,d.x+h.x,d.y+h.y);"letterSpacing"in f&&(f.letterSpacing="0px")}})}var gt=new Map;function Tr(e){let t=gt.get(e);if(t)return t;let n={source:e,lenses:new Set,pieces:[],stale:!0,version:0,measured:-1,from:new DOMRect,boxes:[],key:"",whole:null,stop(){}},r=()=>{n.stale=!0},i=new MutationObserver(s=>{s.some(c=>!(c.target instanceof Element)||!c.target.closest(".hg-drawn"))&&r()});i.observe(e,{subtree:!0,childList:!0,characterData:!0,attributes:!0});let o=new ResizeObserver(r);o.observe(e),window.addEventListener("resize",r),e.addEventListener("load",r,!0),document.fonts?.addEventListener?.("loadingdone",r);let a=new MutationObserver(r);a.observe(document.documentElement,{attributes:!0});let l=matchMedia("(prefers-color-scheme: dark)");return l.addEventListener?.("change",r),n.stop=()=>{a.disconnect(),l.removeEventListener?.("change",r),i.disconnect(),o.disconnect(),window.removeEventListener("resize",r),e.removeEventListener("load",r,!0),document.fonts?.removeEventListener?.("loadingdone",r);let{whole:s}=n;s&&s.of===ae&&s.of.gl.deleteTexture(s.texture),n.whole=null},gt.set(e,n),n}function Sr(e,t){e.stale=!1,e.version++;let n=e.pieces=[],r=()=>{e.version++},i=(o,a)=>{let l=getComputedStyle(o);if(l.display==="none"||o.classList.contains("hg-drawn")||(a*=parseFloat(l.opacity)||0,a<=0))return;let s=l.visibility!=="hidden";if(s&&yr(o,l,a,r,n),!(o instanceof SVGSVGElement))for(let c of o.childNodes)c instanceof Element?i(c,a):s&&c instanceof Text&&Er(c,o,l,a,t,n)};i(e.source,1)}function Lr(e,t,n){if(e.measured===t)return;e.measured=t,e.stale&&Sr(e,n);let r=e.from=e.source.getBoundingClientRect(),i=`${e.version}`;e.boxes=e.pieces.map(o=>{let a=o.element.getBoundingClientRect();return i+=`|${(a.x-r.x).toFixed(2)},${(a.y-r.y).toFixed(2)},${a.width.toFixed(2)},${a.height.toFixed(2)}`,o.live&&(i+=`,${o.live()}`),a}),e.key=i}function Rr(e){let t=document.createElement("canvas");t.width=t.height=1;let n=t.getContext("2d");try{return n.drawImage(e,0,0,1,1),n.getImageData(0,0,1,1),!0}catch{return!1}}function fn(e,t,n,r,i,o,a,l,s){let{gl:c,pen:g,paper:u}=e,f=t.from;(u.width!==a||u.height!==l)&&(u.width=a,u.height=l);let d=()=>{g.setTransform(1,0,0,1,0,0),g.clearRect(0,0,a,l),g.setTransform(o,0,0,o,-r*o,-i*o),g.save(),g.beginPath(),g.rect(f.x,f.y,f.width,f.height),g.clip(),t.pieces.forEach((m,p)=>{let y=t.boxes[p];s&&(y.right<s.left||y.left>s.right||y.bottom<s.top||y.top>s.bottom)||(g.globalAlpha=m.alpha,m.paint(g,y))}),g.restore()},h=()=>{c.activeTexture(c.TEXTURE0),c.bindTexture(c.TEXTURE_2D,n),c.texImage2D(c.TEXTURE_2D,0,c.RGBA,c.RGBA,c.UNSIGNED_BYTE,u)};d();try{return h(),!0}catch{for(let m of t.pieces)m.media&&!m.barred&&(m.barred=!Rr(m.media));u.width=a,d();try{return h(),!0}catch{return!1}}}var $r=1<<23;function Ar(e,t,n){let{width:r,height:i}=t.from;if(!r||!i||t.pieces.some(s=>s.live))return null;let o=Math.min(n,e.largest/Math.max(r,i),Math.sqrt($r/(r*i)));if(o<Math.min(n,2))return null;let a=`${t.key}|${o}`,l=t.whole;return l?.of===e&&l.key===a?l:(l?.of!==e&&(l=t.whole={texture:be(e.gl),of:e,key:"",density:0,across:0,down:0}),l.key="",l.density=o,l.across=Math.ceil(r*o),l.down=Math.ceil(i*o),fn(e,t,l.texture,t.from.x,t.from.y,o,l.across,l.down,null)?(e.paper.width=e.paper.height=0,l.key=a,l):null)}var Xe=new Set,ht=0,mt=0;function gn(){mt++;for(let e of Xe)e.draw(mt);ht=Xe.size?requestAnimationFrame(gn):0}var Ve=new Map;function Cr(e,t){e.fillStyle="#0000",e.fillStyle=t;let n=String(e.fillStyle);if(n.startsWith("#")){let[l,s,c]=[1,3,5].map(g=>parseInt(n.slice(g,g+2),16)/255);return[l,s,c,1]}let[r=0,i=0,o=0,a=1]=(n.match(/[\d.]+/g)??[]).map(Number);return[r/255,i/255,o/255,a]}function hn(e,t,n){let r=Tr(t),i=document.createElement("i");i.className="hg-drawn",i.setAttribute("aria-hidden","true");let o=document.createElement("canvas"),a=o.getContext("2d");i.append(o);let l=!1,s=null,c=0,g=0,u=0,f="",d=null,h=null,m="",p="",y=()=>{let v=getComputedStyle(e);if(s=te(e,v),!s)return;({reach:c,dispersion:g}=$e(v,s,n));let b=parseFloat(v.getPropertyValue("--hg-blur"));u=Number.isFinite(b)?b:3;let w=Math.min(devicePixelRatio||1,2),S=[s.width,s.height,s.radius,s.exponent??2,w,JSON.stringify(n)].join("|");S!==f&&(d=null),f=S;let P=[S,c,g,u].join("|");P!==p&&(p=P,m="")},T=v=>{if(d&&h===v)return d;let b=Ve.get(f);if(!b){Ve.size>32&&Ve.clear();let S=Math.min(devicePixelRatio||1,2);Ve.set(f,b=zt(s,n,S))}let{gl:w}=v;return w.activeTexture(w.TEXTURE1),d=be(w),h=v,w.texImage2D(w.TEXTURE_2D,0,w.RGBA16F,b.columns,b.rows,0,w.RGBA,w.FLOAT,b.data),d},E={draw(v){let b=cn();if(!b||!a||!s)return;i.parentNode!==e&&e.prepend(i);let w=e.getBoundingClientRect();if(!w.width||!w.height||w.bottom<0||w.right<0||w.top>innerHeight||w.left>innerWidth)return;Lr(r,v,b.pen);let S=Math.min(devicePixelRatio||1,3),P=Math.min(w.width,w.height)/Math.min(s.width,s.height),A=c*P/2,L=u*P,F=Math.ceil(A*(1+.2*g))+1,N=getComputedStyle(e),B=N.backgroundColor,{gain:G,saturation:_}=ut(N),k=r.from,z=[(w.x-k.x).toFixed(2),(w.y-k.y).toFixed(2),w.width.toFixed(2),w.height.toFixed(2),S,A,g,L,B,G,_,f,r.key].join("|");if(z===m)return;m=z;let{gl:x,pen:ge}=b,se,J,le,I=1,V=Ar(b,r,S);if(V)se=V.texture,J=[V.across,V.down],le=[(w.x-k.x)*V.density,(w.y-k.y)*V.density],I=V.density/S;else{let O=Math.ceil((w.width+2*F)*S),R=Math.ceil((w.height+2*F)*S),H=new DOMRect(w.x-F,w.y-F,w.width+2*F,w.height+2*F);if(!fn(b,r,b.under,H.x,H.y,S,O,R,H))return;se=b.under,J=[O,R],le=[F*S,F*S]}let $=Math.round(w.width*S),D=Math.round(w.height*S);(b.canvas.width<$||b.canvas.height<D)&&(b.canvas.width=Math.max(b.canvas.width,$),b.canvas.height=Math.max(b.canvas.height,D));let U=`${$}|${D}`,q=b.drawn.get(U);if(!q){if(b.drawn.size>=16){for(let O of b.drawn.values())for(let R of O)x.deleteTexture(R);b.drawn.clear()}q=[be(x),be(x),be(x)];for(let O of q)x.bindTexture(x.TEXTURE_2D,O),x.texImage2D(x.TEXTURE_2D,0,x.RGBA,$,D,0,x.RGBA,x.UNSIGNED_BYTE,null);b.drawn.set(U,q)}x.activeTexture(x.TEXTURE1),x.bindTexture(x.TEXTURE_2D,T(b)),x.activeTexture(x.TEXTURE0),x.viewport(0,0,$,D),x.scissor(0,0,$,D),x.bindFramebuffer(x.FRAMEBUFFER,b.frame);let W=se,he=(O,R)=>(x.useProgram(O.program),x.framebufferTexture2D(x.FRAMEBUFFER,x.COLOR_ATTACHMENT0,x.TEXTURE_2D,R,0),x.bindTexture(x.TEXTURE_2D,W),W=R,O.at),ne=he(b.bend,q[0]);x.uniform2f(ne.size,$,D),x.uniform2f(ne.window,...J),x.uniform2f(ne.origin,...le),x.uniform1f(ne.scale,I),x.uniform1f(ne.reach,A*S),x.uniform1f(ne.split,g),x.drawArrays(x.TRIANGLES,0,3);let X=L*S;X>=.2&&(x.uniform2f(he(b.soften,q[1]).stride,X/$,0),x.drawArrays(x.TRIANGLES,0,3),x.uniform2f(he(b.soften,q[2]).stride,0,X/D),x.drawArrays(x.TRIANGLES,0,3)),x.bindFramebuffer(x.FRAMEBUFFER,null),x.clearColor(0,0,0,0),x.clear(x.COLOR_BUFFER_BIT),x.useProgram(b.finish.program),x.bindTexture(x.TEXTURE_2D,W),x.uniform1f(b.finish.at.saturation,_),x.uniform1f(b.finish.at.gain,G),x.uniform4f(b.finish.at.tint,...Cr(ge,B)),x.drawArrays(x.TRIANGLES,0,3),o.width!==$||o.height!==D?(o.width=$,o.height=D):a.clearRect(0,0,$,D),a.drawImage(b.canvas,0,b.canvas.height-D,$,D,0,0,$,D)}},M={setActive(v){v!==l&&(l=v,l?(y(),e.prepend(i),e.setAttribute("data-drawn",""),r.lenses.add(E),Xe.add(E),E.draw(mt),ht||(ht=requestAnimationFrame(gn))):(i.remove(),e.removeAttribute("data-drawn"),r.lenses.delete(E),Xe.delete(E)))},update(){},refit(){l&&y()},destroy(){M.setActive(!1),d&&h&&h===ae&&h.gl.deleteTexture(d),d=null,!r.lenses.size&&(r.stop(),gt.delete(t))}};return M}var Ye={strength:2,strengthProperty:"--hg-glass-bend",dispersion:.6,dispersionProperty:"--hg-glass-dispersion",depth:.3,maxDepth:36,dome:0,splay:1,relative:!0,bezel:!0,paintsLight:!0},ee=(e,t,n)=>Math.min(n,Math.max(t,e)),Qe=1.22,Dr=.5;function Pr({width:e,height:t,radius:n,exponent:r=2},i,o,a=[0,0,0,0]){let l=Math.max(1,Math.round(e*o)),s=Math.max(1,Math.round(t*o)),c=new Uint8ClampedArray(l*s*4),g=e/2,u=t/2,f=ee(n,0,Math.min(g,u)),d=.5/o,h={distance:0,x:0,y:0},m=2*Qe+2/o;for(let p=0;p<s;p++){let y=(p+.5)/s*t-u,T=u-Math.abs(y),E=T>m?g-Math.max(m,T<f?f:0):0,M=E>0?Math.ceil((g-E)/e*l):l,v=l-M;for(let b=0;b<l;b++){b===M&&v>M&&(b=v);let w=(b+.5)/l*e-g;Le(w,y,g,u,f,r,h);let S=-h.distance;if(S<-d||S>2*Qe)continue;let P=Math.sign(w)*h.x,A=Math.sign(y)*h.y,L=Math.abs(P+A),F=Math.max(0,S)/(Qe*Math.sqrt(Math.max(1,L))),N=ee((S+d)*o,0,1),B=ee((Math.min(Dr,S+d)-Math.max(0,S-d))*o,0,1),G=F<1?i*Math.min(1,L)**1.5*(1-F**1.5)*N:0,_=a[3]*B*(1-G),k=G+_;if(k<=0)continue;let z=(p*l+b)*4;for(let x=0;x<3;x++)c[z+x]=Math.round((255*G+a[x]*_)/k);c[z+3]=Math.round(255*k)}}return{columns:l,rows:s,data:c}}function Fr(e,t){e.fillStyle="#0000",e.fillStyle=t;let n=String(e.fillStyle);if(n.startsWith("#")){let[l,s,c]=[1,3,5].map(g=>parseInt(n.slice(g,g+2),16));return[l,s,c,1]}let[r=0,i=0,o=0,a=1]=(n.match(/[\d.]+/g)??[]).map(Number);return[r,i,o,a]}var Ir=.31,Hr=2.1,Ze=7;function kr({width:e,height:t,radius:n,exponent:r=2},i,o){let a=Math.max(1,Math.round(e*o)),l=Math.max(1,Math.round(t*o)),s=new Uint8ClampedArray(a*l*4),c=e/2,g=t/2,u=ee(n,0,Math.min(c,g)),f=.5/o,d={distance:0,x:0,y:0},h=Ze+2/o;for(let m=0;m<l;m++){let p=(m+.5)/l*t-g;if(!(g-Math.abs(p)>h))for(let y=0;y<a;y++){let T=(y+.5)/a*e-c;Le(T,p,c,g,u,r,d);let E=-d.distance;if(E<-f||E>Ze)continue;let M=d.y;if(M<=0)continue;let v=Math.max(0,E),b=v/Qe,w=b<1?1-b**1.5:0,S=Ir*Math.exp(-v/Hr)*(1-v/Ze),P=i*M**3*Math.max(w,S)*ee((E+f)*o,0,1);if(P<=0)continue;let A=(m*a+y)*4;s[A]=s[A+1]=s[A+2]=255,s[A+3]=Math.round(255*P)}}return{columns:a,rows:l,data:s}}var mn=new Map,qe;function yt(e,t,n,r){let i=[e.width,e.height,e.radius,e.exponent??2,t,n??"along",r].join("|"),o=mn.get(i);if(!o){let{columns:a,rows:l,data:s}=n?Pr(e,t,r,n):kr(e,t,r),c=document.createElement("canvas");c.width=a,c.height=l;let g=c.getContext("2d",{willReadFrequently:!0});if(!g)return;let u=g.createImageData(a,l);u.data.set(s),g.putImageData(u,0,0),o=c.toDataURL(),mn.set(i,o)}return o}var _r=3,bt=2;function Or(e,t,n,r){let i=ee(e.radius,0,Math.min(e.width,e.height)/2),a=2*(i+(n?_r:Ze))+bt,l=e.width>a,s=e.height>a;if(!l&&!s)return yt(e,t,n,r);let c={...e,width:l?Math.ceil(a):e.width,height:s?Math.ceil(a):e.height,radius:i},g=yt(c,t,n,r);if(!g)return;let u=(d,h,m)=>{let p=m?(h-bt)/2:d/2,y=[[0,p,0,p],[d-p,p,h-p,p]];return m&&y.push([p,d-2*p,p,bt]),y},f="";for(let[d,h,m,p]of u(e.width,c.width,l))for(let[y,T,E,M]of u(e.height,c.height,s))f+=`<svg x='${d}' y='${y}' width='${h}' height='${T}' viewBox='${m} ${E} ${p} ${M}' preserveAspectRatio='none'><use href='#tile'/></svg>`;return"data:image/svg+xml,"+encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${e.width}' height='${e.height}'><defs><image id='tile' width='${c.width}' height='${c.height}' preserveAspectRatio='none' href='${g}'/></defs>${f}</svg>`)}var ve=new Map,Je=new WeakMap,Nr=96;function Gr(e,t){let n=()=>{Je.get(e)===t&&(Je.delete(e),e.hasAttribute("data-rim")&&e.style.setProperty("--hg-rim",`url("${t}")`))};if(Je.set(e,t),e.style.getPropertyValue("--hg-rim")===`url("${t}")`)return n();let r=ve.get(t);if(ve.delete(t),ve.set(t,r??(r=Object.assign(new Image,{src:t}))),ve.size>Nr&&ve.delete(ve.keys().next().value),r.complete)return n();(r.decode?.()??Promise.reject()).then(n,n)}function re(e,t=!1,n=!1){let r=getComputedStyle(e),i=te(e,r);if(qe??(qe=document.createElement("canvas").getContext("2d")),!i||!qe)return;let o=parseFloat(r.getPropertyValue("--hg-rim-shine")),a=Number.isFinite(o)?ee(o,0,1):.13,l=r.getPropertyValue("--hg-rim-lit").trim()==="along"?null:Fr(qe,r.getPropertyValue("--hg-edge").trim()||"transparent"),s=Math.min(devicePixelRatio||1,3),c=(t?Or:yt)(i,a,l,s);if(c){if(n&&e.hasAttribute("data-rim")&&!Ie())return Gr(e,c);Je.delete(e),e.style.setProperty("--hg-rim",`url("${c}")`),e.setAttribute("data-rim","")}}function Mn(e){e.hasAttribute("data-rim")||re(e)}var Wr=/color$|^fill$|^stroke$|shadow$/,Ur='[class^="hg-"], [class*=" hg-"]';function Br(){for(let e of document.getAnimations?.()??[]){let t=e.transitionProperty;if(!t||!Wr.test(t))continue;e.effect?.target?.closest(Ur)&&e.finish()}}var je=new Set,Ke;function zr(e){if(je.add(e),!Ke){let t=()=>{Br(),je.forEach(i=>i())},n=new MutationObserver(t);n.observe(document.documentElement,{attributes:!0,attributeFilter:["data-theme"],subtree:!0});let r=matchMedia("(prefers-color-scheme: dark)");r.addEventListener?.("change",t),Ke=()=>{n.disconnect(),r.removeEventListener?.("change",t)}}return()=>{je.delete(e),!je.size&&(Ke?.(),Ke=void 0)}}var Vr=100,Xr=1e3,En=120,pn=-1/0,vt=0,qr=e=>!!e.closest("dialog, [popover], .hg-menu-card, .hg-combobox-card");function jr(e){let t=e.getBoundingClientRect();return!(!t.width||!t.height||t.bottom<=0||t.right<=0||t.top>=innerHeight||t.left>=innerWidth)}function Rt(e,t,n,r,i,o=!1,a=!1){let l,s=!1,c=!1,g=()=>{s=!0,t()},u=d=>{let h=setTimeout(()=>{l=Ae(d)},En);l=()=>clearTimeout(h)},f=new ResizeObserver(()=>{if(r?.(),!s&&c&&!o)return;if(l?.(),s&&i)return i(),u(t);let d=performance.now();d-pn>Xr&&(pn=d,vt=0);let h=!s&&qr(e);if(!s&&(a||!h&&vt<Vr)&&jr(e)){l=void 0,s=!0,t(),vt+=performance.now()-d;return}if(!s&&o&&(c||h))return u(g);c=!0,l=Ae(g)});return f.observe(e),{refit:()=>{s&&t()},stop:()=>{l?.(),f.disconnect();for(let d of n)e.style.removeProperty(d)}}}var bn={refit(){},stop(){}},Ie=()=>/Chrom(?:e|ium)\//.test(navigator.userAgent),ye="data-glisse-backdrop",tt=null;function Mt(e,t){let n=[],r=0,i=0;for(let o=0;o<=e.length;o++){let a=e[o]??"";if(a==="(")r++;else if(a===")")r--;else{if(o<e.length&&(r||!t.test(a)))continue;o>i&&n.push(e.slice(i,o)),i=o+1}}return n}function Z(e="",t){let n=Mt(e,/\s/);if(n.length>1){let l=0,s=1;for(let c of n)c==="+"||c==="-"?s=c==="-"?-1:1:l+=s*Z(c,t);return l}let[,r,i]=/^(calc|min|max|clamp|)\((.*)\)$/.exec(e)??[];if(i===void 0){let[,l,s]=/^(-?[\d.]+(?:e[+-]?\d+)?)(px|%)$/.exec(e)??[];return s?+l*(s==="%"?t/100:1):NaN}if(!r||r==="calc")return Z(i,t);let[o=NaN,...a]=Mt(i,/,/).map(l=>Z(l.trim(),t));return r==="clamp"?Math.max(o,Math.min(a[0]??NaN,a[1]??NaN)):Math[r](o,...a)}var De=e=>Mt(e,/[\s,]/);function Kr(e,t,n){let[,r,i=""]=/^(inset|circle|ellipse|polygon)\((.*)\)/.exec(e)??[],o=[];if(r==="inset"){let[a="0px",l=a,s=a,c=l]=De(i.split(/\s+round\s/)[0]);o=[Z(a,n),Z(l,t),Z(s,n),Z(c,t)]}else if(r==="polygon"){let a=De(i.replace(/^(?:nonzero|evenodd),/,"")),l=a.filter((c,g)=>g%2===0).map(c=>Z(c,t)),s=a.filter((c,g)=>g%2).map(c=>Z(c,n));o=[Math.min(...s),t-Math.max(...l),n-Math.max(...s),Math.min(...l)]}else if(r){let[a="",l="50% 50%"]=i.split(/\s*\bat\s+/),[s=NaN,c=NaN]=De(l).map((f,d)=>Z(f,d?n:t)),[g=NaN,u=g]=r==="circle"?[Z(De(a)[0],Math.hypot(t,n)/Math.SQRT2)]:De(a).map((f,d)=>Z(f,d?n:t));o=[c-u,t-s-g,n-c-u,s-g]}return[0,1,2,3].map(a=>Math.max(0,o[a])||0)}function Yr(e){let[t,n,r,i]=[1,0,0,1];for(;e;e=e.parentElement){let{transform:o="",rotate:a="",scale:l=""}=getComputedStyle(e),s=o.slice(o.indexOf("(")+1).split(",").map(parseFloat),[c=1,g=0,u=0,f=1]=o.startsWith("matrix3d")?[s[0],s[1],s[4],s[5]]:o.startsWith("matrix")?s:[],[d=1,h=d]=l.split(" ").map(parseFloat).filter(isFinite);[c,g,u,f]=[c*d,g*h,u*d,f*h];let[,m,p]=/^(?:z |0 0 1 )?(-?[\d.]+(?:e[+-]?\d+)?)(deg|grad|rad|turn)$/.exec(a)??[];if(!p&&/\d*[1-9]/.test(a))return!1;let y=+(m??0)*Math.PI/{deg:180,grad:200,rad:Math.PI,turn:.5}[p??"deg"],[T,E]=[Math.cos(y),Math.sin(y)];[c,g,u,f]=[T*c-E*g,E*c+T*g,T*u-E*f,E*u+T*f],[t,n,r,i]=[c*t+u*n,g*t+f*n,c*r+u*i,g*r+f*i]}return t>Math.abs(n)&&i>Math.abs(r)}var Qr=/^(img|video|canvas|svg)$/i;function Tn(e){let t=tt?.get(e);if(t)return t;let{left:n,top:r,right:i,bottom:o}=e.getBoundingClientRect();for(let l=e;l&&l!==document.documentElement;l=l.parentElement){let s=getComputedStyle(l),c=s.clipPath&&s.clipPath!=="none"?s.clipPath:"",g=l===e?"":`${s.overflow} ${s.overflowX} ${s.overflowY} ${s.contain} ${s.contentVisibility}`,u=s.contentVisibility==="hidden"&&(l!==e||Qr.test(l.tagName));if(!c&&!u&&!/hidden|clip|auto|scroll|paint|strict|content/.test(g))continue;u&&(i=n);let f=l.getBoundingClientRect(),d=l.offsetWidth||f.width,h=l.offsetHeight||f.height,m=Kr(c,d,h);m.some(Boolean)&&!Yr(l)&&(m=[0,0,0,0]);let[p,y,T,E]=m.map((M,v)=>M*((v%2?f.width/d:f.height/h)||1));n=Math.max(n,f.left+E),r=Math.max(r,f.top+p),i=Math.min(i,f.right-y),o=Math.min(o,f.bottom-T)}let a=new DOMRect(n,r,Math.max(0,i-n),Math.max(0,o-r));return tt?.set(e,a),a}function Et(e,t){let n=Tn(t);return n.left<e.right&&n.right>e.left&&n.top<e.bottom&&n.bottom>e.top&&n.left<=e.left+1&&n.right>=e.right-1&&n.top<=e.top+1&&n.bottom>=e.bottom-1}var Sn=e=>{let t=e.parentElement;return t?.hasAttribute("data-hg-extent")?t:null};function Tt(e,t=e.getBoundingClientRect()){let n=Sn(e);if(!n)return t;let r=n.getBoundingClientRect(),i=Math.min(t.left,r.left),o=Math.min(t.top,r.top);return new DOMRect(i,o,Math.max(t.right,r.right)-i,Math.max(t.bottom,r.bottom)-o)}function Zr(e){let t=Tt(e),n=r=>!r.contains(e)&&!e.contains(r)&&!(r instanceof SVGElement&&r.ownerSVGElement)&&Et(t,r);for(let r=e.parentElement;r&&r!==document.documentElement;r=r.parentElement){let i=[...r.querySelectorAll(`[${ye}]`)].find(n);if(i)return i}return null}var He=new Set,we=0;function Ln(){tt=new Map;for(let e of[...He])e();tt=null,cancelAnimationFrame(we),we=He.size?requestAnimationFrame(Ln):0}function Jr(e){return He.add(e),we||(we=requestAnimationFrame(Ln)),()=>{He.delete(e),!He.size&&(cancelAnimationFrame(we),we=0)}}var et=new Set,Pe,ke,fe=new Map,Fe=0,wt,vn=e=>[...e].some(t=>t instanceof Element&&(t.hasAttribute(ye)||!!t.querySelector(`[${ye}]`))),Rn=e=>{if(e.offsetWidth!==void 0)return`${e.offsetWidth} ${e.offsetHeight}`;let{width:t,height:n}=e.getBoundingClientRect();return`${t} ${n}`},wn=()=>{for(let e of[...et])e()};function xn(){for(let e of[...fe.keys()])e.isConnected&&e.hasAttribute(ye)||(ke.unobserve(e),fe.delete(e));for(let e of document.querySelectorAll(`[${ye}]`))fe.has(e)||e instanceof SVGElement&&e.ownerSVGElement||(fe.set(e,Rn(e)),ke.observe(e))}function $n(e){return Pe||(Pe=new MutationObserver(t=>{Fe||!t.some(n=>n.type==="attributes"||vn(n.addedNodes)||vn(n.removedNodes))||(Fe=requestAnimationFrame(()=>{Fe=0,xn(),wn()}))}),Pe.observe(document.documentElement,{childList:!0,subtree:!0,attributes:!0,attributeFilter:[ye,Ge]}),ke=new ResizeObserver(()=>{let t=!1;for(let[n,r]of fe){let i=Rn(n);i!==r&&(fe.set(n,i),t=!0)}t&&(clearTimeout(wt),wt=setTimeout(wn,En))}),xn()),et.add(e),()=>{et.delete(e),!et.size&&(Pe?.disconnect(),Pe=void 0,ke?.disconnect(),ke=void 0,fe.clear(),cancelAnimationFrame(Fe),clearTimeout(wt),Fe=0)}}var xe=new Map,St=0;function An(){for(let e of xe.values())e.values().next().value?.update();St=xe.size?requestAnimationFrame(An):0}function ei(e,t){let n=rn(t),r=n||pt(),i=()=>{let c=jt(e,t,Ye),g=xe.get(t);return g||xe.set(t,g=new Set),g.add(c),St||(St=requestAnimationFrame(An)),{setActive:c.setActive,update:c.update,refit:c.refit,destroy(){let u=xe.get(t);u?.delete(c),u&&!u.size&&xe.delete(t),c.destroy()}}},o=()=>pt()?hn(e,t,Ye):i(),a=n?on(e,t,Ye,{instead:o}):o(),l=!1;n&&e.offsetWidth&&(l=!0,a.setActive(!0));let s=Rt(e,()=>{if(re(e),l)return a.refit();l=!0,a.setActive(!0)},["--hg-rim"],()=>Mn(e),()=>re(e,!0));return{refit:s.refit,stop:()=>{s.stop(),a.destroy()}}}var ti=8e4;function ni(e){for(let t=e.parentElement;t;t=t.parentElement){if(t.classList.contains("hg-glass"))return t;if(t.hasAttribute("popover")||t.matches("dialog, .hg-menu-card, .hg-combobox-card, .hg-context-menu-card"))return null}return null}function Cn(e,t=!1,n=!0){let r={current:null},i=[];t?Lt(e,n&&Ie()):(e.toggleAttribute("data-within",!!ni(e)),re(e));let o=(()=>{if(t){let L=ri(e,n);return r.current=()=>Lt(e,n&&Ie()),()=>{r.current=null,L()}}let a=0,l=0,s=Sn(e)??e,c=L=>L?ei(e,L):Rt(e,()=>{re(e),n&&!Q(e)&&Ie()&&s.offsetWidth*s.offsetHeight<=ti?(Kt(e,Ye,s),a=s.offsetWidth,l=s.offsetHeight):(e.style.removeProperty("--hg-filter"),a=l=0)},["--hg-filter","--hg-rim"],()=>Mn(e),()=>{re(e,!0),a&&(e.offsetWidth>a+1||e.offsetHeight>l+1)&&(e.style.removeProperty("--hg-filter"),a=l=0)},!0,s!==e),g=()=>n&&!Q(e)&&!e.hasAttribute("data-within")&&!e.closest("dialog[data-over]")?Zr(e):null,u=null,f=null,d=bn,h=!1,m,p=[],y=()=>{let L=u??f,F=Tt(e),N=Tn(L),B=[F.x,F.y,F.width,F.height,N.x,N.y,N.width,N.height];if(!B.every((G,_)=>G===p[_])){if(p=B,!u&&!L.getClientRects().length)return f=null,void T(null);Et(F,L)!==!!u&&E()}},T=L=>{u&&w.unobserve(u),f=L?null:u??f,(!f?.isConnected||Q(e))&&(f=null),u=L,u&&w.observe(u),p=[],u??f?m??(m=Jr(y)):m=void m?.()},E=()=>{let L=g();if(L===u&&!h)return void(f&&!f.isConnected&&T(u));h=!1,d.stop(),T(L),d=c(L),re(e)},M=e.getBoundingClientRect(),v=!1,b=0,w=new ResizeObserver(()=>{let L=e.getBoundingClientRect(),F=!v&&!u&&(L.left!==M.left||L.top!==M.top||L.width!==M.width||L.height!==M.height);F&&(v=!0),u&&!Et(Tt(e,L),u)&&(d.stop(),d=bn,T(null),h=!0,re(e)),(F||h)&&(cancelAnimationFrame(b),b=requestAnimationFrame(E))});T(g()),d=c(u),r.current=()=>d.refit(),w.observe(e);let S=zr(()=>re(e,!1,!0)),P=Q(e),A=$n(()=>{E(),P!==Q(e)&&(P=!P,d.refit())});return()=>{r.current=null,w.disconnect(),cancelAnimationFrame(b),S(),A(),m?.(),d.stop(),e.removeAttribute("data-rim")}})();return()=>o?.()}var yn=["--hg-filter","--hg-rim","--hg-rim-bright"];function ri(e,t){let n=t?yn:yn.filter(l=>l!=="--hg-filter"),r=()=>Lt(e,t&&Ie()),i=Rt(e,r,n,()=>e.style.getPropertyValue("--hg-rim")||r());if(!t)return i.stop;let o=Q(e),a=$n(()=>{o!==Q(e)&&(o=!o,i.refit())});return()=>{a(),i.stop()}}var xt=new Map;function ii(e,t){let n=new Float32Array(128),r=0;for(let i=0;i<n.length;i++){let o=Math.max(.001,i/(n.length-1)),a=(1-(1-o)**4)**.25,l=Math.atan((1-o)**3/a**3),s=Math.asin(Math.sin(l)/1.5);n[i]=Math.tan(l-s)*(t+a*e),r=Math.max(r,n[i])}return{samples:n,maximum:r}}function oi({width:e,height:t,radius:n,exponent:r=2}){let i=Math.min(devicePixelRatio||1,2),o=ee(Math.min(e,t)*.12,4,10),a=ee(Math.min(e,t)*.2,8,24),{samples:l,maximum:s}=ii(o,a),c=document.createElement("canvas");c.width=Math.ceil(e*i),c.height=Math.ceil(t*i);let g=c.getContext("2d",{willReadFrequently:!0}),u=g.createImageData(c.width,c.height),f=g.createImageData(c.width,c.height),d=g.createImageData(c.width,c.height),h={distance:0,x:0,y:0};for(let T=0;T<c.height;T++)for(let E=0;E<c.width;E++){let M=(E+.5)*e/c.width-e/2,v=(T+.5)*t/c.height-t/2;Le(M,v,e/2,t/2,n,r,h);let b=-h.distance,w=h.x*Math.sign(M),S=h.y*Math.sign(v),P=0;if(b>=0&&b<o){let G=b/o*(l.length-1),_=Math.floor(G),k=l[_],z=l[Math.min(_+1,l.length-1)];P=k+(z-k)*(G-_)}let A=(T*c.width+E)*4;u.data[A]=Math.round(127.5+w*P/s*127.5),u.data[A+1]=Math.round(127.5+S*P/s*127.5),u.data[A+2]=128,u.data[A+3]=255;let L=-(w+S)*Math.SQRT1_2,F=Math.max(L,0)**3,N=Math.max(-L,0)**3;f.data[A]=f.data[A+1]=f.data[A+2]=255;let B=0;if(b>=0){let G=[.18,.42,.66].map(x=>Math.exp(-(((b-x)/.22)**2))),_=Math.max(...G);B=_*(.06+.8*F+.35*N)*.85;for(let x=0;x<3;x++)f.data[A+x]=Math.round(255*(.65+.35*(_?G[x]/_:0)));let k=[.4,.5,.6].map(x=>Math.exp(-(((b-x)/.4)**2))),z=Math.max(...k);for(let x=0;x<3;x++)d.data[A+x]=Math.round(255*(.85+.15*(z?k[x]/z:0)));d.data[A+3]=Math.round(ee(z*(.55+.3*F+.15*N),0,1)*255)}f.data[A+3]=Math.round(ee(B,0,1)*255)}g.putImageData(u,0,0);let m=c.toDataURL();g.putImageData(f,0,0);let p=c.toDataURL();g.putImageData(d,0,0);let y=c.toDataURL();return{displacement:m,highlight:p,brightHighlight:y,scale:s*2}}function ai(e){let{width:t,height:n}=e,r=[t,n,e.radius,e.exponent??2].join("-"),i=xt.get(r);if(i)return i;let{displacement:o,highlight:a,brightHighlight:l,scale:s}=oi(e),c=`glisse-selection-${xt.size}`,g={x:0,y:0,width:t,height:n},u=C("filter",{id:c,...g,filterUnits:"userSpaceOnUse",primitiveUnits:"userSpaceOnUse","color-interpolation-filters":"sRGB"});u.append(C("feImage",{href:o,...g,preserveAspectRatio:"none",result:"field"}));let f=[["r",1.035,"1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0"],["g",1,"0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0"],["b",.965,"0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0"]];for(let[h,m,p]of f)u.append(C("feDisplacementMap",{in:"SourceGraphic",in2:"field",scale:s*m,xChannelSelector:"R",yChannelSelector:"G",result:`${h}-ray`}),C("feColorMatrix",{in:`${h}-ray`,type:"matrix",values:p,result:h}));u.append(C("feComposite",{in:"r",in2:"g",operator:"arithmetic",k2:1,k3:1,result:"rg"}),C("feComposite",{in:"rg",in2:"b",operator:"arithmetic",k2:1,k3:1})),Se().append(u);let d={filter:`url("#${c}")`,rim:`url("${a}")`,brightRim:`url("${l}")`};return xt.set(r,d),d}function Lt(e,t){let n=te(e);if(!n)return;let{filter:r,rim:i,brightRim:o}=ai(n);t&&Q(e)?e.style.removeProperty("--hg-filter"):t&&e.style.setProperty("--hg-filter",r),e.style.setProperty("--hg-rim",i),e.style.setProperty("--hg-rim-bright",o)}Ht(Ft);var $t=new WeakMap;function si(e,t={}){At(e),e.classList.add("hg-glass"),getComputedStyle(e).position==="static"&&(e.style.position="relative"),t.variant&&e.setAttribute("data-variant",t.variant),t.tint&&(e.setAttribute("data-tint",""),e.style.setProperty("--hg-tint",t.tint));let n=Cn(e,!1,t.bendsBackdrop!==!1);return $t.set(e,n),()=>At(e)}function At(e){let t=$t.get(e);if(t){$t.delete(e),t(),e.classList.remove("hg-glass");for(let n of["data-variant","data-tint","data-rim","data-within"])e.removeAttribute(n);e.style.removeProperty("--hg-filter"),e.style.removeProperty("--hg-rim")}}globalThis.HarfsGlass={attach:si,detach:At,version:"glisse-1.0.2"};})();

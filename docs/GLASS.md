# Liquid Glass (v151+)

Liquid Glass is intentionally scoped strictly to the four main floating capsules (HARFS top capsule, bottom nav, season sub-nav, and music mini-bar). Inner sliding pills (`#nav-pill`, `#subnav-pill`), FABs, magazine bubbles, and popups use lightweight CSS gradients without nested `backdrop-filter` passes to keep GPU usage low. Frost + light bending at the rim (Chromium) + a lit rim, drawn by a **vanilla build of
[Glisse](https://github.com/0kzh/glisse) 1.0.2** (MIT, React removed, classes/vars renamed `lg-*` -> `hg-*`).

| File | Role |
|---|---|
| `js/vendor/harfs-glass.js` | The glass engine (~80 KB, ~29 KB gzip). Exposes `HarfsGlass.attach(el)` / `.detach(el)`. Contains the Glisse MIT notice. |
| `js/glass-init.js` | Loads the engine lazily and attaches it to the capsules. |
| `css/effects.css` (section "HG", end of file) | Lets Glisse own background, backdrop-filter and rim while `body.hg-on`. |

Behaviour
- Runs only while **Liquid Glass is ON** in Settings (no `lite-mode`, no `perf-no-blur`). Otherwise the old gradient look is used and the engine is never downloaded.
- `body.hg-on` is the switch the CSS uses; the older gradient rules are gated with `:not(.hg-on)`.
- Chrome / Edge / Android: light really bends at the rim. Safari / Firefox: frost + lit rim, no bend (a Glisse limitation).
- Honors `prefers-reduced-transparency` / `prefers-contrast` (solid surface).

Adding another glass surface: add `{ sel:'#my-element' }` to `TARGETS` in `js/glass-init.js` and The element needs a `border-radius` (the glass takes its shape from it).

Scrolling cards, sheets and modals stay flat on purpose (the app targets a locked frame rate there).

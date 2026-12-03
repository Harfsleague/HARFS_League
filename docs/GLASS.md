# Liquid Glass (v151+)

The four glass capsules (top HARFS capsule, bottom nav, season sub-nav, music mini-bar) use real
Liquid Glass: frost + light bending at the rim (Chromium) + a lit rim, drawn by a **vanilla build of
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

Adding another glass surface: add `{ id:'my-element' }` to `TARGETS` in `js/glass-init.js` and add its selector to the two lists in the "HG" CSS block. The element needs a `border-radius` (the glass takes its shape from it).

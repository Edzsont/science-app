# Math & Physics Interactive Lab (`math-physics-lab`)

An interactive, zero-build-step vanilla HTML, CSS, and JavaScript web application for exploring 15 mathematical topics & coordinate geometry explorers and 2 animated physics simulations on a HiDPI 2D HTML5 Canvas, with live KaTeX formula rendering and a Math.js scientific calculator.

## Features

- **3-Column Workspace**: Collapsible topic navigation sidebar, interactive HiDPI 2D Canvas stage with `5%–5000%` zoom, auto-framed `1:1` coordinate grids across both math explorers and physics simulations, RMB desktop panning, laptop touchpad two-finger panning & pinch-to-zoom, touchscreen two-finger panning & pinch-to-zoom, unified on-canvas graph transformation gizmos (drag anchor, horizontal/vertical shift arrows, bidirectional stretch arrows, and slope/launch/vector rotation handles) with an on-canvas Show/Hide toggle, hover curve coordinate probes with LMB click-and-drag snapping, 2D closest-point steep-curve dragging, direct geometric handle manipulation, and inline editable `(x; y)` point pills, plus an inspector panel with generic formula, multi-tab parameters, plot colors, and live calculated properties.
- **17 Interactive Topics Organized by Mathematics & Physics**:
  - **Mathematics — Functions**: Linear (`f(x) = mx + b`), Quadratic (vertex form), Square Root (with `±a`/`±x` switches), n-th Polynomial, Reciprocal (`1/x`), Exponential, and Logarithmic.
  - **Mathematics — Coordinate Geometry**: Equation of the Line (`y = mx + b`, sharing the interactive Linear explorer with Coordinate Geometry framing), Circle (draggable center `C(h; k)`, radius grip `r`, perimeter point `P(x; y)`), and 2D Vectors (draggable tip `(vₓ; vᵧ)`, coupled magnitude `|v|` and angle `α`, orthogonal legs).
  - **Mathematics — Trigonometry**: Sine, Cosine, Tangent, Arcsine, Arccosine, Arctangent (all with `A`, `ω | f` angular/ordinary frequency toggle, lowercase phase `φ`, and vertical shift `c`).
  - **Physics**: Projectile Motion in Gravity (`x₀`, `y₀ ≥ 0`, `v₀`, `α`, `g`) and Charged Particle in Electric & Magnetic Fields (`x₀`, `y₀`, `q`, `B_z`, `E_y`, `v_x`), both with `1:1` coordinate axes, true velocity-proportional motion, key graph markers, live moving `(x; y)` badges, and `0.5×`–`2×` + custom playback speeds.
- **Multi-Tab Function Comparison**: Plot multiple functions simultaneously (`+` tab button) with independent parameters, colors, draggable curve points, and clickable canvas formula badges.
- **Internationalization (`i18n.js`)**: Instant topbar language switching (`English`, `Magyar`) with zero page reload and zero loss of current parameters, open tabs, edited points, simulation progress, zoom/pan state, or plot colors.
- **Light & Dark Themes**: Accessible topbar segmented toggle synced before first paint.
- **Decimal Input Flexibility**: Sliders pair with text fields supporting both `.` and `,` decimal separators as well as Math.js expressions.

## Project Structure

```text
.
├── index.html                   # 3-column layout, KaTeX/Math.js CDNs, i18n + topic script loading
├── style.css                    # Light/dark CSS variables, topbar, sidebar, canvas overlays, inspector
├── app.js                       # Thin orchestrator: topic switching, on-demand render scheduler, zoom/pan, tabs
├── core/
│   ├── lab-utils.js             # Shared formatting (formatLabNum/formatLabFixed), KaTeX caching, theme colors
│   ├── canvas-engine.js         # Bounded grid rendering, asymptotes, curve point badges, adaptive wave sampling
│   ├── gizmo-engine.js          # Unified on-canvas transformation gizmos (anchor, H/V shift, stretch, rotate)
│   ├── point-editor.js          # Inline (x; y) coordinate editor with safe-coordinate and auto-centering guards
│   └── calc-drawer.js           # Collapsible Math.js scientific calculator drawer & clickable history
├── i18n.js                      # Localization engine (LabI18n, t(key, vars), DOM binding, browser detection)
├── locales/
│   ├── en.js                    # English dictionary (default fallback)
│   └── hu.js                    # Hungarian dictionary
├── topics/
│   ├── math-functions-linear.js
│   ├── math-functions-quadratic.js
│   ├── math-functions-sqrt.js
│   ├── math-functions-polynomial.js
│   ├── math-functions-reciprocal.js
│   ├── math-functions-exponential.js
│   ├── math-functions-logarithmic.js
│   ├── math-geometry-circle.js
│   ├── math-geometry-vector.js
│   ├── math-trig-helpers.js     # Shared trigonometric/wave controls & frequency/phase helpers
│   ├── math-trig-unit-circle.js
│   ├── math-trig-sin.js
│   ├── math-trig-cos.js
│   ├── math-trig-tan.js
│   ├── math-trig-arcsin.js
│   ├── math-trig-arccos.js
│   ├── math-trig-arctan.js
│   ├── physics-projectile.js
│   └── physics-lorentz.js
├── archive/                     # Reserved for outdated local files moved rather than deleted
├── server.js                    # Minimal Express static server on port 3000
└── package.json                 # Express dependency & Node syntax lint/start scripts
```

## Requirements & Running Locally

- **Node.js** (only needed for the lightweight static `server.js` Express server; the frontend itself uses zero bundlers or build steps).
- External runtime libraries loaded via CDN in `index.html`:
  - KaTeX `0.16.11` (math typography)
  - Math.js `13.0.3` (calculator & coordinate/parameter expression parsing)

Run locally:

```bash
npm install
npm start
```

Then open `http://localhost:3000`.

## Internationalization (`i18n`) & `localStorage` Persistence

### How Localization Works

- `i18n.js` exposes `window.LabI18n` and `window.t(key, vars)`:
  - Resolves dotted dictionary keys (e.g. `t("math.vertex", { vx: "1.00", vy: "2.00" })`) with `{placeholder}` interpolation.
  - Falls back automatically to `"en"` if any key is missing in the active locale, and to the key string if undefined everywhere.
  - Detects the browser's preferred language (`navigator.languages` / `navigator.language`) on first visit when no saved preference exists, supporting base codes like `hu-HU` -> `hu`.
  - Updates `document.documentElement.lang`, `document.title`, and elements marked with `data-i18n`, `data-i18n-html`, `data-i18n-placeholder`, `data-i18n-title`, and `data-i18n-aria`.
- `app.js` binds `#langSelect` in the topbar so changing language re-renders static UI, sidebar categories/titles, active topic badge/description, parameter labels, tab tags, live details, and canvas overlays immediately without resetting active parameters or simulation state.

### Adding Another Language

1. Copy `locales/en.js` to `locales/<code>.js` (for example `locales/de.js`).
2. Call `window.LabI18n.registerLocale("de", { meta: { code: "de", name: "German", nativeName: "Deutsch" }, ... })` with translated strings while preserving `{placeholder}` tokens and mathematical symbols (`x`, `y`, `A`, `ω`, `f`, `φ`, `v₀`, `α`, `B`, `E`, `Δ`).
3. Include `<script src="locales/de.js"></script>` in `index.html` right after `locales/hu.js`. The topbar dropdown populates automatically from registered locales.

### `localStorage` Keys

| Key | Purpose |
| --- | --- |
| `mathPhysicsLab.lang` | Persists the user's selected language code (e.g. `"en"`, `"hu"`). |
| `mathPhysicsLab.theme` | Persists `"dark"` or `"light"` theme preference. |
| `mathPhysicsLab.activeTopicId` | Restores the last selected topic across reloads (alongside URL `#hash`). |
| `mathPhysicsLab.sidebarGroups` | Persists expanded/collapsed state of sidebar family submenus keyed by stable `categoryKey`. |
| `mathPhysicsLab.plotColor.<topicId>` | Saves the custom/preset curve color per topic. |
| `mathPhysicsLab.showGizmo` | Persists `"true"` or `"false"` visibility preference for on-canvas transformation gizmos. |

## History

- **Initial Interactive Lab (`02af5c4`)**: Launched the 3-column workspace, HiDPI Canvas engine, KaTeX formula display, Math.js scientific calculator, and initial Math/Physics topics (`quadratic-explorer`, `sqrt-explorer`, `projectile-motion`, `lorentz-force`).
- **Light/Dark Theme (`e7bbf62`)**: Added topbar theme switcher and CSS theme variables synced to canvas grid/axis colors.
- **Multi-Tab Graphing & Zoom/Pan (`6697b92`, `759907f`)**: Added simultaneous multi-tab curve plotting, clickable canvas formula badges, zoom/pan controls, and inspector layout refinements.
- **Draggable Points & Inline Coordinate Editor (`b5a990d`, `51fd793`, `83d4913`, `743eeef`, `13ac9ed`)**: Added curve-colored draggable points with `(x; y)` labels, inline coordinate editing with offscreen-only auto-centering, vertex-form quadratic parameter-delta tracking, and Parameters `Reset` button.
- **15-Topic Expansion & Unified Trig Controls (`6292f3a`)**: Added 11 new math explorers (Linear, n-th Polynomial, Reciprocal, Exponential, Logarithmic, Sine, Cosine, Tangent, Arcsine, Arccosine, Arctangent), collapsible sidebar family submenus, shared asymptote rendering, `A` amplitude/scale, lowercase phase `φ`, and `ω | f` frequency switching.
- **Multi-Language Support (`i18n`) (`349b832`)**: Extracted all UI, topic, parameter, live mathematical/physical, and canvas overlay strings into `i18n.js` + `locales/en.js` & `locales/hu.js` with a compact topbar language selector and `mathPhysicsLab.lang` persistence.
- **Core Modularization, Rendering & Math Audit**: Split `app.js` into modular `core/` engines (`lab-utils.js`, `canvas-engine.js`, `point-editor.js`, `calc-drawer.js`); switched static graphs and paused simulations to on-demand dirty-flag rendering (`requestRender`) with KaTeX formula caching, `ResizeObserver` sizing, and `Escape` shortcuts; fixed paused Lorentz Force spawn centering, `-0.00` formatting, extreme-coordinate grid loop safety, high-frequency wave aliasing, and `arcsin`/`arccos` endpoint smoothness.
- **RMB/Two-Finger Panning, Extended Zoom & Simulation Trajectory Preview**: Switched desktop coordinate panning to RMB and touch panning to two-finger movement (keeping LMB exclusively for point dragging/editing); expanded zoom limits to `5%–5000%`; separated committed vs. live preview parameters on animated simulations to draw a persistent dashed current trajectory plus a lighter preview dashed path while dragging sliders and restart motion cleanly upon slider release.
- **Hover Curve Probe, Click-to-Snap & 2D Curve Projection**: Added an active-curve hover probe dot with `(x; y)` readout and LMB/tap click-to-snap that immediately engages dragging while held, plus 2D Euclidean closest-point curve projection (`projectDragToCurve`) so dragging test points stays smooth and proportional along steep curves and vertical domain edges.
- **Physics Coordinate Systems, Key Markers, Initial Position & Playback Speed**: Upgraded Projectile Motion and Lorentz Force to auto-framed `1:1` meter coordinate grids with full zoom/pan, `x₀`/`y₀` initial position sliders (defaulting to `(0; 0)`, with `y₀ ≥ 0` enforced in mechanics), true speed-proportional simulation ticks with `0.5×`/`0.75×`/`1×`/`1.5×`/`2×` presets and custom speed multiplier input, landmark graph markers (start, `H_max`, range, cyclotron center/`r_c`, and max displacement), and a live `(x; y)` coordinate badge following the moving object.
- **Transport Icons, Collision-Free Labels, Multi-Row Formulas & Timing Stability**: Replaced simulation controls with Play/Pause/Stop SVG icon buttons, added per-frame bounding-box collision avoidance across canvas labels and non-overlapping top HUD flex layout, rendered multi-equation formulas onto separate non-wrapping rows, cached Lorentz Force trajectory horizons, and decoupled KaTeX DOM updates from the 60fps simulation loop.
- **Multi-Tab Projectile Launches, Trajectory Scrubbing & Position Editing**: Enabled multi-tab launch comparison in Projectile Motion with synchronized takeoff/looping once all projectiles land, active-tab-only markers and coordinate pills, stopped/paused 2D trajectory scrubbing by dragging the projectile or arc, and inline `(x; y)` coordinate editing solved along the active trajectory (nearest time branch for `y`), plus Spacebar play/pause toggling.
- **Coordinate Geometry Circles & 2D Vectors**: Added `circle-explorer.js` and `vector-explorer.js` with multi-tab comparison, direct canvas handle dragging (circle center, radius grip, perimeter point, and vector tip), coupled Cartesian/polar vector controls, and inline editable `(x; y)` pills.
- **Mathematics & Physics Taxonomy Reorganization**: Grouped navigation into collapsible **Mathematics** (expanded by default with **Functions**, **Coordinate Geometry**, and **Trigonometry**) and **Physics** (collapsed by default) subject drawers, supporting shared overlapping entries such as *Linear Function* (`f(x) = mx + b`) and *Equation of the Line* (`y = mx + b`).
- **Unified On-Canvas Transformation Gizmos**: Added `core/gizmo-engine.js` and an on-canvas Show/Hide Gizmos toggle (`mathPhysicsLab.showGizmo`) across all 17 Math and Physics topics, providing anchor dragging, horizontal/vertical shift arrows, bidirectional stretch arrows (`↕` / `↔` / ray-aligned), and rotation arc handles on Linear/Line Equation, Projectile Motion, and 2D Vectors.
# Compatibility

## Supported baseline

- DeepSeek Harness from `0.0.1-rc.5` (first `shell.overlay` gallery host)
  onward, with no upper bound. Later 0.1.x / 0.2.x / 1.x installs are
  allowed; later UI drift is fixed when it shows up. Tested pin is
  `0.2.2-rc.5` (`latest` at the time of writing); it passed an L3 install and
  the Playwright smoke, and every 0.2.2 rc plus `0.2.3-alpha.1/2` passes the
  L2 probe with 7/7 CSS adapters and no warnings (the L1/L2 matrix still
  starts at `0.1.0-rc.6`). The newest preview, `0.2.3-alpha.3`, was probed
  against the 0.7.4 bundle: L2 reports 7/7 CSS adapters with no missing
  stable/best-effort needles, and an L3 install + Playwright smoke passes
  4/4 on Node 24.22.3. DSH 0.2.2 requires Node.js >= 24.9 and its
  `dsh plugin` forwards to pnpm, so the L3 harness provisions both. The
  `0.2.3-alpha` line raises the Node floor to `^24.22.3` and changes the
  client bundle layout (styles now mount through the module loader and
  packages carry `meta().stylesheets`); the skin still passes its smoke
  there — it keeps injecting its own scoped stylesheet — but that channel is
  not the pin. `0.0.1-rc.1` / `0.0.1-rc.2` still load as tokens +
  settings but are outside the install range.
- The npm `peerDependencies` string is a `||` chain of prerelease branches
  (one `major.minor.patch` tuple each). A single `>=0.0.1-rc.5` does **not**
  match `0.1.0-rc.6` or `0.1.1-rc.2` — node-semver only admits a prerelease
  when some comparator shares that exact tuple and itself carries a
  prerelease tag. Do not “simplify” the peer range back to a lone `>=`.
- Node.js 20+ to build/check this plugin; DSH 0.2.2+ itself needs Node.js >= 24.9 at runtime
- Modern Chromium, Firefox, or WebKit with CSS custom properties
- `shell.overlay` (ui-layout) for the gallery chrome; without it the plugin
  degrades to tokens + scoped CSS + the General settings row

## Without `shell.overlay`

The gallery shell (`ChromeOverlay`) never mounts. Missing:

- Top nav (Front Page, New Session, Popular, Workspaces, Favorites, Settings)
- Front Page session table / thumbnail grid, category chips, favorites
- Skin search composer (Search / Clear / Model / Access / …)
- Overlay Settings pane (the native **Settings → General** row still works)

Still present: charcoal `--dsw-*` tokens, scoped bubble/row decorations, the
General master switch, and reversible uninstall. Native sidebar and composer
stay visible; layout-hiding CSS only applies when `.dsh-ex-chrome` is in the
document.

## Stable and best-effort layers

- **Stable:** `dsh.bundle`, `dsh.client`, `ctx.theme.register`, `ctx.theme.setTheme`,
  `theme/change`, `settings.general.item`, and the documented `--dsw-*` tokens.
- **Best effort:** `ctx.locale.register` / `bind` / `locale/change` for settings
  copy (`zh` / `en`). Without the locale service, settings fall back to the
  browser language. `shell.overlay` chrome; hashed CSS-module suffix selectors such as
  `[class$="_bubble"]`, `[class*="_sessionRow"]`, `:has()` title-bar rules;
  native-control adapters (send / attach / settings / new session) that match
  by accessible name or `_primary` / `textarea` / `input[type=file]`;
  `useSessions` / `ctx.sessions` / `ctx.workspaces` / `ctx.connection` when those faces
  exist. DSH 0.2.x moved Settings into the account menu, so **Open Host
  Settings** opens that menu and picks the entry (the menu is portalled outside
  `#root`). A DSH UI refactor can reduce decorative and adapter fidelity, but the
  native token palette and settings switch continue to work.

## Responsive and accessibility behavior

- At widths up to 800 px, the base font size is relaxed and the Action column
  hides.
- `prefers-reduced-motion: reduce` disables decorative transitions and
  animations.
- `forced-colors: active` removes cosmetic box-shadows and restores
  system-colored borders.
- Overlay controls are labeled (`aria-label` / `aria-pressed` / `aria-current`
  / `aria-selected`). The native send path remains the conversation control
  path.
- The skin makes no runtime image or network request. Nav chevrons are CSS
  triangles, not the reference site's `mr.gif`.

## DSH Desktop title bar

Two shell generations exist, and both are recognized.

DSH Desktop **0.2.x** (current) no longer portals a `.dshNativeFrame`.
Windows marks the root with `data-windows-titlebar` and publishes the caption
height as the inline `--dsh-windows-titlebar-height` (40px in the Electron
shell); the caption itself is `.frame::before`, painted above the page
content. macOS is `hiddenInset`: there is no caption band, and the
`html[data-platform="darwin"] [data-window-drag]` rows (sidebar top strip,
conversation header, …) are the drag surface.

The older compatibility / extended shell (36px `.dshNativeFrame` drag frame,
advanced 32/20px caption rows) is still supported through the previous
selectors.

Gallery chrome stays in `shell.overlay` (no `document.body` portal) as
`position: fixed` with `top: var(--ex-desktop-inset)`:

- **Windows:** the inset is the published caption height. Body `padding-top`
  stays `0` (padding there moved the caption down while the native window
  controls stayed at the window top — the "squeezed title bar"), and the 32px
  nav band is reserved inside `_centerCol` / `_detailsCol` / `_sidebarCol`
  instead (the sidebar strip keeps its collapse toggle clickable).
- **macOS:** inset `0`. The skin's top nav bar is the visible title bar, so it
  is itself a drag surface (`-webkit-app-region: drag` on
  `html[data-platform="darwin"] .dsh-ex-nb`); its buttons and links opt out
  through the `.dsh-ex-chrome` no-drag rule. The nav strip never declares a
  blanket `no-drag`: that used to subtract the first 28px of every drag row
  beneath it, leaving only a few draggable pixels.
- Legacy advanced mode still paints `.dsh-ex-desktop-drag` in its caption
  band; `dsh web` never sets `data-dsh-exhentai-window`, so that strip is
  `display: none`.

Overlay pages (Front Page, Settings, …) hide both the official
`[class*="_sidebarCol"]` and Desktop's `dshDesktopSidebar*` / `SidebarSurface`
column (the leftover rail on extended). The native sidebar only shows on the
session surface when the Chat/Trajectory option is on. That overlay-page hide
is the same in `dsh web`; session-with-sidebar and all other browser layout
rules are unchanged.

The overlay uses `pointer-events: none !important` and must **not** set
`-webkit-app-region` on `.dsh-ex-chrome`. A live install shows
`html[data-dsh-exhentai-desktop="inset-v5"]`.

## Recovery

Use **Settings → General → ExHentai dark gallery skin / ExHentai 深色画廊皮肤 → System appearance / 系统外观**. If the settings
UI cannot be opened, removing the plugin and restarting DSH removes every
effect:

```sh
dsh plugin --profile web remove ds-hentai
dsh web
```

The table below is the last complete `npm run test:compat:all` scan and is
regenerated by that command. `npm run test:compat` additionally probes the
explicit hosts listed in `test/compat/catalog.json` (the 0.2.2 rcs plus
`0.2.3-alpha.3`); the pin/`latest` probe reports 7/7 CSS adapters with no
warnings, and the L3 install + Playwright smoke runs against the pin above.

<!-- compat-matrix:start -->

## Published DSH matrix

Scanned `@deepseek-ai/dsh` on 2026-11-23T12:07:16.883Z (plugin `0.7.3`).
L2 packs the matching `@deepseek-ai/dsh-client-*` packages for each CLI version.
L1 runs the plugin against the capability face inferred from that L2 result (same fixtures as `npm run test:l1`).
Regenerate with `npm run test:compat:all`.

| DSH | Support | L1 face | L1 | L2 stable | Overlay | Locale | CSS adapters |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `0.0.1-rc.1` | tokens + settings | no-overlay | pass | pass | no | yes | 7/7 |
| `0.0.1-rc.2` | tokens + settings | no-overlay | pass | pass | no | yes | 7/7 |
| `0.0.1-rc.5` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.0-rc.2` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.0-rc.3` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.0-rc.6` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.0-rc.7` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.0-rc.8` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.1-rc.1` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.1-rc.2` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.2-alpha.2` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.2-alpha.3` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.2-alpha.4` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.2-alpha.5` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.2-rc.1` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.3-alpha.2` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.5-alpha.1` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.5-alpha.2` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.5-rc.1` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.5-rc.2` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.5-rc.3` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.6-alpha.1` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.6-alpha.2` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.7-alpha.1` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.7-alpha.2` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.7-rc.1` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.1.7-rc.2` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.0-rc.1` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.0-rc.2` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.1-alpha.1` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.1-alpha.2` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.1-alpha.3` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.1-alpha.4` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.1-alpha.5` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.1-rc.1` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.1-rc.2` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.1-rc.3` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.1-rc.4` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.1-rc.5` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.2-alpha.2` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.2-alpha.3` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.2-rc.1` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.2-rc.2` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.2-rc.3` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.2-rc.4` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.2-rc.5` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.3-alpha.1` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.3-alpha.2` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |

- **gallery** — stable APIs + `shell.overlay`; gallery chrome is expected.
- **tokens + settings** — stable APIs present, no `shell.overlay`; plugin must keep the palette and General switch.
- **unsupported** — a stable probe (`theme/change`, `setTheme`, `settings.general.item`) missed.
- **no matching client packages** — this CLI version has no publish of the web client packages at the same version.

<!-- compat-matrix:end -->
## Automated tests

The executable catalog is `test/compat/catalog.json`. Stable probes fail CI;
best-effort probes warn (or assert a clean degrade) and do not block a PR.

| Layer | Command | What it covers |
| ----- | ------- | -------------- |
| L1 | `npm test` (includes `npm run test:l1`) | jsdom + mock Cordis faces: `full-rc6`, `no-overlay`, `no-locale`, `no-sessions`. Theme register, General row, overlay try/catch, markers, dispose. |
| L2 | `npm run test:compat` | Resolve pin/`latest` from `@deepseek-ai/dsh`, then `npm pack` matching `@deepseek-ai/dsh-client-*` packages. Stable strings must remain; CSS-module suffixes (`_sessionRow`, `_bubble`, …) and `shell.overlay` warn if missing. Offline local runs skip instead of failing; CI does not. |
| L1+L2 matrix | `npm run test:compat:all` | Every published `@deepseek-ai/dsh` version. Writes the matrix in this file; it never touches `package.json` (the field `dshCompatibility` was removed in `0.7.0`). |
| L3 | `npm run test:e2e` | Temporary `DSH_HOME`, `npx @deepseek-ai/dsh@<ver> plugin --profile web add ./ds-hentai-*.tgz`, `dsh web --no-open --host 127.0.0.1`, Playwright smoke. `dsh plugin` is a pnpm forwarder, so the script bootstraps a Corepack pnpm shim when PATH has none (the nightly job installs pnpm explicitly); the pin `0.2.2-rc.5` needs Node >= 24.9. Dismisses the 0.2.x preview / onboarding dialogs, then checks chrome, Front Page, that clicking a gallery row opens its conversation (two blank sessions are seeded through the host RPC), and that **Open Host Settings** reaches the native General row. Nightly / `workflow_dispatch` in `.github/workflows/compat-e2e.yml`. |

L3 binds only to loopback and deletes the temporary home unless `DSH_E2E_KEEP_HOME=1`. It does not need a live LLM. Point at an already running GUI with `--url http://127.0.0.1:3080`.

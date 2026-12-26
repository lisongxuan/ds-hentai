# Compatibility

## Validation status and history

Validation history is recorded per release and preserved across updates.
Historical release `0.7.5` was verified through DSH `0.3.0-rc.3`; its scan
(L2/L3) and the published matrix below are kept unchanged.

The `0.8.0` tree (release date 2026-12-19) passed release validation ahead of
publication:

- full `npm test` passed, including **49/49 L1**;
- L2: **0 failures**; DSH `0.3.0-rc.4` and `latest` both report **7/7 CSS
  adapters**, while older `0.1.x` hosts emit **six best-effort warnings**
  (not failures) for the newer composer data hooks and `openSession`;
- L3: an isolated Chromium run against DSH `0.3.0-rc.4` passed **14/14** with
  **no real model requests**;
- a packed-tarball re-check in a temporary copy reproduced the build/check,
  L1 (49/49), and L2 (0 failures, same six old-`0.1.x` warnings) results; its
  `lib` / `src` / `demo` hashes matched the validated tree, so the L3 result
  applies to it.

At release time, `0.3.0-rc.4` was the configured L3 target in
`scripts/e2e-dsh.mjs` and the nightly / dispatch workflow
(`.github/workflows/compat-e2e.yml`), and was a listed L2/L3 host in
`test/compat/catalog.json`; the catalog then recorded
`verifiedThrough: "0.3.0-rc.4"`. The published matrix below is the preserved
`0.7.5` scan and is not rewritten by this validation; it will gain newer rows
when `npm run test:compat:all` is run again.

### Post-release compatibility check (2026-12-26, `0.8.0` tree, no version bump)

The evaluation in
[docs/COMPATIBILITY-2026-12-26.md](COMPATIBILITY-2026-12-26.md) checked the
two DSH versions published after `0.3.0-rc.4`: `0.3.0-rc.5` and
`0.4.0-alpha.1`.

- **L2:** **0 failures** and **7/7 CSS adapters** for both hosts, with no
  missing stable or best-effort needles.
- **L1:** the 49 existing jsdom/mock-Cordis tests passed in one shared run;
  both hosts infer the `full-rc6` face from L2 and are covered by that shared
  run (not separate per-host runs). One declaration test was added with the
  fix below, so current L1 is **50/50**.
- **L3:** an isolated Chromium smoke against the local `ds-hentai@0.8.0`
  tarball passed **14/14** for `0.3.0-rc.5` and for `0.4.0-alpha.1` on Node
  24.22.3, in temporary `DSH_HOME` profiles with no real model requests.
- **Declaration fix:** `@deepseek-ai/cordis` peer range is now
  `^4.0.1 || >=4.2.0-alpha.0 <5.0.0 || >=4.2.2-alpha.0 <4.2.3`. The explicit
  `4.2.2-alpha.*` tuple is required because DSH `0.4.0-alpha.1` depends on
  Cordis `~4.2.2-alpha.3` (`4.2.2-alpha.3` / `4.2.2-alpha.4`) and node-semver
  only admits a prerelease when a comparator carries a prerelease on the same
  tuple. Verified with npm's bundled semver 7.8.5: both `4.2.2-alpha.3` and
  `4.2.2-alpha.4` now satisfy the range (the old range rejected them),
  `4.2.1` (used by `0.3.0-rc.5`) still satisfies, and `4.2.3-alpha.*` / 5.x
  are not admitted. The root `package-lock.json` declaration matches
  `package.json`; the `@deepseek-ai/dsh-client-*` ranges are unchanged.
- **Catalog and defaults:** `0.3.0-rc.5` and `0.4.0-alpha.1` are listed L2/L3
  `full-rc6` hosts in `test/compat/catalog.json`, which now records
  `verifiedThrough: "0.3.0-rc.5"`. The local `npm run test:e2e` default and
  the scheduled workflow pin are `0.3.0-rc.5`; `0.4.0-alpha.1` remains an
  explicit target (`--version 0.4.0-alpha.1`, or `workflow_dispatch`).

**Limits of this check:** L1 is still one shared mock suite rather than a
per-host run; L2 remains a static string probe of published client packages,
not runtime semantics; L3 is the existing 14-scenario Chromium smoke against
a local tarball in `dsh web`, not the published npm package, Desktop
title-bar behavior, or real model/network flows. The pnpm peer warnings seen
during the evaluation are host-provided-peer warnings that are not
version-specific. No full `npm run test:compat:all` re-scan was run, so the
published matrix below remains the preserved `0.7.5` scan and does not gain
rows for `0.3.0-rc.4`, `0.3.0-rc.5`, or `0.4.0-alpha.1`.

## Supported baseline

- **Verified history (release `0.7.5`):** DeepSeek Harness from `0.0.1-rc.5` (first `shell.overlay` gallery host)
  onward, with no upper bound. Later 0.1.x / 0.2.x / 0.3.x / 1.x installs are
  allowed; later UI drift is fixed when it shows up. The historical tested pin was
  `0.2.2-rc.5`; it passed an L3 install and the Playwright smoke, and every
  0.2.2 rc plus `0.2.3-alpha.1/2` passes the
  L2 probe with 7/7 CSS adapters and no warnings (the L1/L2 matrix still
  starts at `0.1.0-rc.6`). The newest release, `0.3.0-rc.3` (`latest` at the
  time of the 0.7.5 scan), was probed against the 0.7.5 bundle: L2 reports 7/7 CSS
  adapters with no missing stable/best-effort needles (`0.3.0-rc.2` probes
  the same), and an L3 install + Playwright smoke passes 6/6 on Node 24.22.3.
  The `0.2.3-alpha.3` preview was probed against the 0.7.4 bundle with the
  same 7/7 L2 and a 4/4 L3 smoke. DSH 0.2.2 requires Node.js >= 24.9 and its
  `dsh plugin` forwards to pnpm, so the L3 harness provisions both. The
  `0.2.3-alpha` / `0.3.0` lines raise the Node floor to `^24.22.3` (0.3.0
  also accepts `>=26.13.1`) and the `0.2.3-alpha` line changes the client
  bundle layout (styles now mount through the module loader and packages
  carry `meta().stylesheets`); the skin still passes its smoke there — it
  keeps injecting its own scoped stylesheet — but that channel is not the
  pin. `0.0.1-rc.1` / `0.0.1-rc.2` still load as tokens + settings but are
  outside the install range.
- **Release `0.8.0` (2026-12-19, validated ahead of publication):** full
  `npm test` passed with 49/49 L1; L2 reported 0 failures (`0.3.0-rc.4` and
  `latest` both 7/7 CSS adapters; older `0.1.x` hosts emit six best-effort
  warnings); isolated Chromium L3 on DSH `0.3.0-rc.4` passed 14/14 with no
  real model requests; and a packed-tarball re-check in a temporary copy
  reproduced the build/check, L1, and L2 results with matching
  `lib`/`src`/`demo` hashes. The local `npm run test:e2e` default and
  scheduled workflow target are `0.3.0-rc.4` (the job runs on Node 24.22.3).
  The dictionary/locale, native-composer, gallery, and navigation statements
  below describe this validated contract.
- **Post-release check (2026-12-26, `0.8.0` tree, no version bump):** DSH
  `0.3.0-rc.5` and `0.4.0-alpha.1` pass L2 (0 failures, 7/7 CSS adapters) and
  isolated Chromium L3 (14/14 each) on Node 24.22.3. The shared L1 suite
  passed 49/49 before the declaration test was added (50/50 current); both new
  hosts infer `full-rc6` and are listed L2/L3 hosts in
  `test/compat/catalog.json`. `verifiedThrough` and the default
  e2e/workflow pin are `0.3.0-rc.5`; `0.4.0-alpha.1` stays an explicit test
  target. The Cordis peer range explicitly covers `4.2.2-alpha.*` for the
  0.4.0 line. See
  [docs/COMPATIBILITY-2026-12-26.md](COMPATIBILITY-2026-12-26.md).
- The npm `peerDependencies` string is a `||` chain of prerelease branches
  (one `major.minor.patch` tuple each). A single `>=0.0.1-rc.5` does **not**
  match `0.1.0-rc.6` or `0.1.1-rc.2` — node-semver only admits a prerelease
  when some comparator shares that exact tuple and itself carries a
  prerelease tag. Do not “simplify” the peer range back to a lone `>=`. For
  Cordis the range is
  `^4.0.1 || >=4.2.0-alpha.0 <5.0.0 || >=4.2.2-alpha.0 <4.2.3`: the explicit
  `4.2.2-alpha.*` tuple is what admits the Cordis used by DSH
  `0.4.0-alpha.1`, and it does not widen admission to `4.2.3-alpha.*` or 5.x.
- Node.js 20+ to build/check this plugin; DSH 0.2.2+ itself needs Node.js >= 24.9 at runtime (the `0.2.3+` / `0.3.0` lines need `^24.22.3 || >=26.13.1`)
- Modern Chromium, Firefox, or WebKit with CSS custom properties
- `shell.overlay` (ui-layout) for the gallery chrome; without it the plugin
  degrades to tokens + scoped CSS + the General settings row

## Without `shell.overlay`

The gallery shell (`ChromeOverlay`) never mounts. Missing:

- Top nav (Front Page, New Session, Popular, Workspaces, Favorites, Settings)
- Front Page session table / thumbnail grid, category chips, Workspaces gallery filter, favorites, pagination, and return-to-current-session control
- Overlay Settings pane (the native **Settings → General** row still works)

Still present: charcoal `--dsw-*` tokens, scoped conversation/sidebar
decorations, the native-composer skin (when the host exposes the composer data
hooks), the General master switch, and reversible uninstall. The native
composer is never hidden or replaced, with or without `shell.overlay`;
layout-hiding CSS only applies when `.dsh-ex-chrome` is in the document. The
legacy `ds-hentai:composer` preference has no effect on any host.

## Stable and best-effort layers

- **Stable:** `dsh.bundle`, `dsh.client`, `ctx.theme.register`, `ctx.theme.setTheme`,
  `ctx.theme.getTheme`, `theme/change`, `settings.general.item`, and the
  documented `--dsw-*` tokens. The skin no longer overrides
  `--dsw-font-family`: root and main content inherit the host font, while the
  gallery chrome and right sidebar keep their local ExHentai stack. It keeps
  semantic error/success/warn tokens alongside the 0.3
  sidebar/card/menu/preview tokens.
- **Best effort:** `ctx.locale.register` / `bind` / `locale/change` for settings
  copy (`zh` / `en`). Without the locale service, settings fall back to the
  browser language. `shell.overlay` chrome; hashed CSS-module suffix selectors
  such as `[class$="_bubble"]`, `[class*="_sessionRow"]`, `[class*="_sidebarCol"]`,
  `:has()` title-bar rules. Native composer styling depends on the host composer
  data hooks (`[data-composer-seat]`, `[data-composer-card]`,
  `[data-composer-input]`, `[data-composer-dock]`); on a host without those
  hooks the native composer still works and stays visible, but receives only
  the legacy `_composerSeat` / `_card` class fallback or generic scoped editor
  rules. Gallery navigation prefers the workspace
  navigation service (`ctx.uiWorkspace`: `openSession`, `startSession`,
  `forkSession`, `archiveSession`); hosts without it fall back to
  `ctx.sessions` / `ctx.workspaces` calls and, where those are also absent, to
  the native DOM row. Workspace filtering reads `useWorkspaces` /
  `ctx.workspaces` and degrades to an unfiltered gallery when no workspace
  snapshot exists. External navigation and host-page detection rely on host
  signals such as `ctx.layout.panelInfo` and observed session/selection changes;
  if a host exposes no usable signal, the overlay cannot detect that navigation
  and may remain until the user leaves it from the top nav or the host changes
  the current session. Entering the gallery or overlay settings calls the
  host `beginHostNavigation` hook (backed by optional
  `ctx.layout.beginNavigation()`) to fence pending host navigation without
  cancelling running work; an asynchronous gallery-row open resolves only if
  the user has not moved to another overlay view meanwhile. When a host main panel is active
  (`data-dsh-exhentai-native-page="true"`), the gallery pane and footer are
  hidden while the top nav stays; the web shell clears only the
  footer-reserved bottom padding and keeps the 32px top band so the fixed nav
  does not cover the panel header. Theme host-sync detection additionally
  reads the optional `ctx.configForms` (`ui-theme` snapshot,
  `value.preference`, `revision`) or legacy `ctx.settingsScope` (`ui-theme`
  namespace snapshot, `value.preference`) evidence described below. The
  dialog/sidebar rules rely on best-effort host hooks such as
  `data-shortcut-modal="settings"` / `"sidebar"`, `[data-sidebar-mask]`, and
  `[data-sidebar-opener]`; third-party plugin dialogs and onboarding modals are
  intentionally left to the host's own token styling. DSH 0.2.x
  moved Settings into the account menu, so **Open Host Settings** opens that
  menu and picks the entry (the menu is portalled outside `#root`). A DSH UI
  refactor can reduce decorative and adapter fidelity, but the native composer,
  native token palette, and settings switch continue to work. Older `0.1.x`
  hosts emitting best-effort L2 warnings for the newer composer data hooks or
  `openSession` stay supported through the documented fallbacks.

## Theme lifecycle and external switches

- There is **no startup stabilization window or timeout-based retry**. On
  enable/disable the skin re-baselines the host's durable theme-settings
  evidence; on every `theme/change` it reads the current evidence — the
  optional `ctx.configForms` (or `ctx.get('configForms')`) `ui-theme` form
  (`snapshot`, `value.preference`, `revision`) or the legacy
  `ctx.settingsScope` / `ctx.get('settingsScope')` `ui-theme` namespace
  (`snapshot`, `value.preference`), in a `ready` / `unavailable` state — and
  compares it with the previously observed snapshot, revision, and
  preference.
- A non-self, non-skin `theme/change` while the skin is enabled is a host sync
  only when all of these hold: the settings snapshot or `revision` actually
  refreshed since the previous observation; the durable `value.preference`
  did **not** change; the event's `snapshot.preference` equals that durable
  value (a durable third-party preference counts as well as a built-in); and
  the evidence is ready. A matching host sync records built-in
  `previous-theme` when applicable and retries switching to the skin. This
  covers a cold start once the host refreshes its settings snapshot and
  re-emits the durable preference, and unrelated host settings writes at any
  time (a settings write makes the host's `ThemeRuntime.adopt()` re-emit the
  unchanged durable preference with a refreshed snapshot/revision). Hosts
  exposing neither evidence source never retry.
- Every other non-skin event is a deliberate external switch and wins: a
  changed durable preference (an explicit Appearance write), a matching event
  with no snapshot/revision refresh, a third-party or mismatched event
  without matching host evidence, or a host with no evidence. The skin clears
  any pending retry, schedules no timer or re-assert on `theme/change`,
  removes its active marker, stores `ds-hentai:enabled=off`, and updates
  `ds-hentai:previous-theme` to the chosen built-in preference when the
  snapshot carries one.
- Built-in preferences written by the skin's own switch are tracked
  (`selfThemeWriteTargets`): the host's write echo after a fast
  disable/re-enable or a skin appearance write (the durable preference moves
  to the skin-written built-in value with a refreshed snapshot/revision) is
  recognized as skin sync, not as an external Appearance change.
- The explicit **Settings → General** master buttons drive
  `ctx.theme.setTheme`: Enable applies the skin, System appearance restores
  `previous-theme`. The appearance radios only record the built-in preference
  used when the skin is off. Disabling and disposing clean up the stylesheet, body/html
  markers, subscribers, and timers; a stale `data-dsh-exhentai-composer`
  attribute from an older build is removed defensively.

## Responsive and accessibility behavior

- At widths up to 800 px, the Action column hides, gallery controls use
  compact sizing, and the top nav becomes one horizontally scrollable row with
  the return-to-session button pinned first. At 640 px the category chips wrap
  into a compact ~76×24 grid, the search row stays compact, the
  Workspaces filter and pagination wrap, and table cells use narrow spacing.
- When the left sidebar is hidden (explicit `ds-hentai:native-sidebar=off` or
  the full-width gallery/Settings pages), the narrow-screen drawer mask and
  opener (`[data-sidebar-mask]`, `[data-sidebar-opener]`) are removed with
  it, and the narrow sidebar drawer (`role="dialog"`,
  `data-shortcut-modal="sidebar"`) stays hidden with the column instead of
  being treated as a modal. An explicit left-sidebar `off` leaves the native
  right sidebar column, track, and controls untouched. On session view with
  the sidebar on, the narrow drawer works normally; if it is open when the
  user enters the full-width gallery, the mask and sidebar hide and returning
  to the session restores the host's drawer state.
- The native composer stays visible and interactive at narrow widths; the
  gallery and its top-bar controls do not cover the composer's
  `[data-composer-seat]` / `[data-composer-card]` region, and the native
  editor is never hidden or replaced by the skin.
- `prefers-reduced-motion: reduce` disables decorative transitions and
  animations.
- `forced-colors: active` removes cosmetic box-shadows and restores
  system-colored borders.
- Overlay controls are labeled (`aria-label` / `aria-pressed` / `aria-current`
  / `aria-selected`), including workspace filters, gallery view controls, and
  the return-to-current-session button (which is omitted when there is no
  current session). The native composer/send path remains the conversation
  control path.
- Dialog styling is scoped to the host Settings dialog
  (`data-shortcut-modal="settings"`, or older hosts' dialog inside the left
  sidebar column) and its button/disabled overrides. Third-party plugin
  dialogs and host onboarding modals keep the host's token-driven look; the
  skin's own `.dsh-ex-modal` Rename dialog keeps its separate overlay/box, and
  a hidden left column does not clip a host Settings dialog mounted inside it.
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

Overlay pages (Front Page, Settings, …) hide the official
`[class*="_sidebarCol"]` and `_rightbarCol` / `_detailsCol` columns as well as
Desktop's `dshDesktopSidebar*` / `SidebarSurface` surfaces; the official
columns are collapsed to width 0 (not `display: none`) so host dialogs
mounted there can still be pulled out, and the narrow-screen drawer mask and
opener are removed. On the session surface the native left sidebar shows when
the Chat/Trajectory option is on and the stored
`ds-hentai:native-sidebar` preference is not `off`; an explicit `off` hides
only the left sidebar column, drawer mask/opener, and resize handles, leaving
the right sidebar's column, track, and controls untouched while the center
column spans the first two tracks without a gutter. The overlay-page hide is
the same in `dsh web`; session-with-sidebar and all other browser layout rules
are unchanged.

The overlay uses `pointer-events: none !important` and must **not** set
`-webkit-app-region` on `.dsh-ex-chrome`. A live install shows
`html[data-dsh-exhentai-desktop="inset-v5"]`.

## Recovery

Use **Settings → General → DsHentai dark gallery skin / DsHentai 深色画廊皮肤 → System appearance / 系统外观**. If the settings
UI cannot be opened, removing the plugin and restarting DSH removes every
effect:

```sh
dsh plugin --profile web remove ds-hentai
dsh web
```

The table below is the last complete `npm run test:compat:all` scan, run for
release `0.7.5`, and is regenerated by that command. It is preserved
validation history; it predates the `0.3.0-rc.4`, `0.3.0-rc.5`, and
`0.4.0-alpha.1` catalog entries and is not expanded by the `0.8.0` validation
or the 2026-12-26 post-release check (no full re-scan was run).
`test/compat/catalog.json` lists `0.3.0-rc.4`, `0.3.0-rc.5`, and
`0.4.0-alpha.1` as L2/L3 hosts and records
`verifiedThrough: "0.3.0-rc.5"`. `npm run test:compat` additionally probes
the explicit hosts listed in the catalog (the 0.2.2 rcs, `0.2.3-alpha.3`,
`0.3.0-rc.2/rc.3/rc.4/rc.5`, `0.4.0-alpha.1`, and `latest`). On the `0.8.0`
tree, the 2026-12-26 evaluation reported L2 with 0 failures: 7/7 CSS adapters
and no missing needles for `0.3.0-rc.5` and `0.4.0-alpha.1`; release
validation had reported 7/7 CSS adapters for `0.3.0-rc.4` and `latest`, plus
six best-effort warnings on older `0.1.x` hosts. Historically the
pin/`latest` probe reported 7/7 CSS adapters with no warnings and the L3
install + Playwright smoke passed 6/6 against `0.3.0-rc.3` on the 0.7.5
bundle; the `0.8.0` tree's isolated Chromium L3 passed 14/14 on
`0.3.0-rc.4` at release and passed 14/14 on each of `0.3.0-rc.5` and
`0.4.0-alpha.1` in the 2026-12-26 check, with no real model requests; a
packed-tarball re-check in a temporary copy reproduced build/check, L1, and
L2 with matching hashes. The local `npm run test:e2e` default and scheduled
workflow target are `0.3.0-rc.5`; `0.4.0-alpha.1` is tested explicitly with
`--version 0.4.0-alpha.1`.

<!-- compat-matrix:start -->

## Published DSH matrix

Scanned `@deepseek-ai/dsh` on 2026-12-17T10:21:41.770Z (plugin `0.7.5`).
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
| `0.2.3-alpha.3` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.2.3-alpha.4` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.3.0-alpha.1` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.3.0-rc.1` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.3.0-rc.2` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |
| `0.3.0-rc.3` | gallery | full-rc6 | pass | pass | yes | yes | 7/7 |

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
| L1 | `npm test` (includes `npm run test:l1`) | jsdom + mock Cordis faces: `full-rc6`, `no-overlay`, `no-locale`, `no-sessions`. Theme register and General row; overlay try/catch, markers, Desktop inset, dispose; native composer stays mounted/unobstructed with no composer mode or send bridge and the legacy `ds-hentai:composer` value ignored; native sidebar default and explicit preference; theme host sync only with an actual snapshot/revision refresh and an unchanged durable preference (built-in or durable third-party), cold start without a refresh yields, changed preference or no evidence yields and is not reclaimed, and a fast disable/re-enable treats the host write echo as skin sync; full-width gallery search/pagination/scroll/return-to-session; Front Page retains filter/page/scroll from a session and resets them from the gallery or Settings; empty-profile baseline and external selection; pending host navigation and slow async openSession are superseded without cancelling work; external session/panel navigation exits the gallery; Workspaces gallery filter; `uiWorkspace` New/Fork/Archive paths and legacy fallbacks. **Release 0.8.0: 49/49 passed in full `npm test`.** **Post-release 2026-12-26: the 49 existing tests still pass; a declaration test keeps the Cordis `4.2.2-alpha.*` tuple, lockfile agreement, and catalog hosts in sync (current 50/50).** |
| L2 | `npm run test:compat` | Preflights the catalog (composer hooks, workspace filter, current-session selectors, `uiWorkspace` and composer `data-*` needles must stay), resolves pin/`latest` from `@deepseek-ai/dsh`, then `npm pack` matching `@deepseek-ai/dsh-client-*` packages. Stable strings must remain; CSS-module suffixes (`_sessionRow`, `_bubble`, …) and best-effort host hooks warn if missing. Offline local runs skip instead of failing; CI does not. **Release 0.8.0: 0 failures; `0.3.0-rc.4` and `latest` 7/7 CSS adapters; six best-effort warnings on older `0.1.x` hosts.** **Post-release 2026-12-26 evaluation: `0.3.0-rc.5` and `0.4.0-alpha.1` both 0 failures and 7/7 CSS adapters.** |
| L1+L2 matrix | `npm run test:compat:all` | Every published `@deepseek-ai/dsh` version. Writes the matrix in this file; it never touches `package.json` (the field `dshCompatibility` was removed in `0.7.0`). The matrix above is the preserved 0.7.5 scan; re-run `npm run test:compat:all` to extend it with `0.3.0-rc.4`, `0.3.0-rc.5`, and `0.4.0-alpha.1` (newer results are recorded in Validation status and the L2/L3 rows; the 2026-12-26 check did not run a full re-scan). |
| L3 | `npm run test:e2e` | Temporary `DSH_HOME`, `npx @deepseek-ai/dsh@<ver> plugin --profile web add ./ds-hentai-*.tgz`, `dsh web --no-open --host 127.0.0.1`, Playwright smoke. `dsh plugin` is a pnpm forwarder, so the script bootstraps a Corepack pnpm shim when PATH has none (the nightly job installs pnpm explicitly); `0.2.2` needs Node >= 24.9 and the `0.2.3+` / `0.3.0` lines need `^24.22.3 || >=26.13.1`. Dismisses preview/onboarding dialogs when present, then checks: plugin applies with the legacy composer dock gone; Front Page is full width and has no composer-mode setting; one skinned native editor is visible with host plugin slots unobstructed; attachments use the host draft slot and release cleanly; gallery search/page/scroll/return, Front Page restoring state from a session and resetting it from the gallery/Settings; Workspaces gallery filter; New Session; Fork refusal notice staying in the gallery; Archive staying on the list and dropping Return when no session is current; external host panel/session switches collapsing the gallery; native sidebar default and explicit-off persistence; an external Appearance switch not reclaimed and native General re-enabling the skin; Open Host Settings; and a narrow 390 px viewport where the native composer stays unoccluded. **Release 0.8.0: isolated Chromium L3 on `0.3.0-rc.4` passed 14/14 with no real model requests**; a packed-tarball re-check in a temporary copy reproduced build/check, L1, and L2 with matching hashes (historical 0.7.5 bundle: 6/6 on `0.3.0-rc.3`). **Post-release 2026-12-26: isolated Chromium L3 passed 14/14 on each of `0.3.0-rc.5` and `0.4.0-alpha.1`.** Local and scheduled workflow target: `0.3.0-rc.5` (`0.4.0-alpha.1` explicit via `--version`). Nightly / `workflow_dispatch` in `.github/workflows/compat-e2e.yml`. |

L3 binds only to loopback and deletes the temporary home unless `DSH_E2E_KEEP_HOME=1`. It does not need a live LLM. Point at an already running GUI with `--url http://127.0.0.1:3080`.

# Changelog

## 0.8.0

_Release date: 2026-12-19._

- **One native composer, skinned in place.** The separate skin composer dock
  is gone: no `ComposerDock`, no skin-vs-native composer setting, and no
  send/attachment/reference/queue/stop bridge. The native composer is the only
  input; the skin paints the host's `data-composer-seat` /
  `data-composer-card` / `data-composer-input` / `data-composer-dock` hooks in
  place (with legacy `_composerSeat` / `_card` fallbacks) without hiding or
  covering them, so host controls for models, access mode, commands, and
  attachments stay usable. A stored `ds-hentai:composer` value is ignored
  (not read, written, or deleted), and attachments stay on the host's own
  draft slots.
- **Theme sync is evidence-only.** The 2.5 s startup window and timer-based
  retry are gone. A non-skin `theme/change` counts as host sync only when the
  host settings snapshot/revision actually refreshed while the durable
  preference stayed unchanged (built-in or durable third-party preference);
  only then does the skin retry. A changed durable preference, a matching
  event with no refresh, a third-party event without evidence, or no host
  settings evidence is an external switch: the skin turns off
  (`ds-hentai:enabled=off`), records the chosen built-in `previous-theme`, and
  never reclaims the theme. Echoes of the skin's own built-in preference
  writes are tracked (`selfThemeWriteTargets`) so a fast disable/re-enable is
  not misread as an external change.
- **Gallery and Workspaces navigation.** Front Page is full width and keeps
  filter, workspace selection, search, 25-row page, and scroll state in
  memory. Returning from a session via Front Page restores that state;
  clicking Front Page from the gallery or Settings resets to all sessions,
  page 1, and top scroll (category chips are kept). Workspaces is a gallery
  filter over the host workspace list (`[data-dsh-exhentai-workspace]`), not a
  native panel jump. New Session / Fork / Open prefer `ctx.uiWorkspace`
  (`startSession`, `forkSession` + `openSession`, `openSession`) and Archive
  prefers `uiWorkspace.archiveSession`, with legacy
  `sessions`/`workspaces`/DOM fallbacks. Archive leaves the list open and
  removes the archived row; failures show a dismissible error notice instead
  of switching to an empty session. The return-to-session control
  (`.dsh-ex-current-session`) appears only when a current session exists.
- **External navigation and race safety.** Host-driven session selection or an
  active host panel collapses the gallery back to the session and yields the
  panel; an initially empty profile establishes its baseline on first mount.
  Entering the gallery or Settings calls `ctx.layout.beginNavigation()`
  through the `beginHostNavigation` hook to fence pending host navigation, and
  a slow asynchronous row open no longer pulls the user out after they changed
  views. Running sessions and creation work are never cancelled.
- **Sidebars, dialogs, and layout isolation.** The native left sidebar is shown
  and skinned by default. An explicit `ds-hentai:native-sidebar=off` now hides
  only the left column (plus the narrow-screen drawer mask/opener and resize
  handles); the native right sidebar column, track, and controls stay
  untouched. Gallery and Settings pages hide both sidebar columns for the
  full-width layout. Only the host Settings dialog
  (`data-shortcut-modal="settings"`, or the legacy sidebar-mounted non-drawer
  dialog) gets the ExHentai stuffbox; third-party plugin dialogs and
  onboarding keep host tokens, and the narrow-screen sidebar drawer
  (`data-shortcut-modal="sidebar"`) is not treated as a modal. The native-page
  state keeps the 32px top nav band and removes only the footer band;
  800/640 px responsive rules, focus states, reduced-motion, and
  forced-colors handling were reworked, and `chips=off` now neutralizes the
  gallery category pills.
- **Host compatibility and theming.** Removed the `--dsw-font-family`
  override: root and main content inherit host fonts, while the gallery chrome
  and right sidebar keep their local ExHentai stack. Added 0.3
  sidebar/card/menu/preview tokens while keeping semantic
  error/success/warn colors. The `react` peer now accepts
  `^18.2.0 || ^19.0.0`; `@deepseek-ai/dsh-client-runtime` remains an optional
  peer/injection for older hosts. The catalog preflight and probes require
  the native composer hooks and `uiWorkspace` methods, and L3 now targets DSH
  `0.3.0-rc.4` (Node `^24.22.3 || >=26.13.1`) with matching e2e/workflow pins.
- **Demo, previews, and build.** The static demo now renders the native
  composer/sidebar hooks, workspace/session navigation, and the new gallery
  interactions; `docs/preview*.png` were refreshed. `build:demo` writes files
  by content instead of copying metadata (avoiding EPERM on ACL/FUSE shares)
  and accepts `--out` / `DEMO_OUT_DIR` for alternate preview output.
- **Verification.** Full `npm test` passes (49/49 L1). L2 reports 0 failures:
  `0.3.0-rc.4` and `latest` are both 7/7 CSS adapters, while older `0.1.x`
  hosts emit six best-effort warnings (not failures). Isolated Chromium L3 on
  DSH `0.3.0-rc.4` passes 14/14 with no real model requests. A packed-tarball
  re-check in a temporary copy reproduced the build/check, L1, and L2 results
  with matching `lib`/`src`/`demo` hashes, so that L3 result applies to the
  validated tree. `test/compat/catalog.json` records
  `verifiedThrough: 0.3.0-rc.4`; the historical 0.7.5 validation and published
  matrix remain in `docs/COMPATIBILITY.md`.

## 0.7.5

- **Native host pages no longer get covered by the session chrome.** DSH 0.2.3
  mounts Plugins, Workspaces and Automation as global central panels while the
  overlay still reports session view, so the composer dock and status footer
  painted over them. The skin now tracks `ctx.layout.panelInfo.activePanelId`
  through `ctx.reflect` (no new required injection) and hides the session-only
  chrome while a panel is active; hosts without that observable keep their
  previous behaviour. The L3 suite gains a guard that Plugins hides the
  composer and reopening a session restores it.
- **Composer adapters for the 0.2.3 surface.** `@ Plugins` inserts canonical
  plugin mentions; `Voice` switches to the native composer and clicks its
  microphone, with a `Skin composer` return button; `@ Files` lists files and
  sessions through optional `remote.fileReferences` /
  `remote.sessionReferenceResolver` injections; `Commands` reads the live
  `remote.commands` catalog plus `remote.skills`; and `Host` exposes native
  session-header utilities. Every new namespace is an optional injection, so
  older hosts keep loading unchanged.
- **Files attachments use the draft API DSH actually ships.** The first cut of
  the Files panel targeted `createDraftImages` / `draftImages` / `addImages`,
  which never existed on the 0.1.x or 0.2.x client: attaching silently fell
  through to a synthetic `DragEvent` drop (or a hidden file input), and the
  thumbnail grid rendered raw draft uuids with no preview because
  `conversation.draftImages` never resolved. The bridge now matches the host
  contract the native composer uses:
  `conversation.createDrafts(sessionId, files, uploadImages)` →
  `conversation.input.shell(sessionId).addAttachments(ids)`, names and
  object-URL previews through `conversation.resolveDraftAttachments(ids)`, and
  `shell.removeAttachment(id)` plus `conversation.releaseDraftAttachment(id)`
  on removal (batch `releaseDraftAttachments` when the composer refuses the
  attachments) so preview URLs and background uploads are not leaked. The
  `0.2.3`-only third `createDrafts` argument is passed for ordinary sessions
  and ignored by older hosts. The DOM drop/file-input intake remains only for
  hosts that expose no conversation service at all, and the panel state is now
  named `draftAttachments` (it carries files as well as images).
- **Stop and Queue.** Running sessions get a `Stop` chip
  (`conversation.cancel`, native stop fallback); queued messages appear in a
  `Queue` panel with Steer/Remove through `updateQueue`. Stop/Queue still
  need a running turn to verify end to end.
- **Message action strips** (read aloud, feedback, copy) and the new panels use
  the skin palette.
- **Compatibility work since 0.7.4.** Peer ranges cover Cordis 4.2 alpha;
  `react` and `@deepseek-ai/dsh-client-runtime` are optional peers; the L3
  probe checks the web-shell boot graph instead of the removed `/plugins`
  routes; the nightly e2e job pins Node 24.22.3; and the catalog records
  `0.2.3-alpha.3` (L2 7/7, L3 6/6).
- **Verification.** L1 passes 26/26; L3 passes 6/6 on both `0.2.3-alpha.3` and
  `0.2.2-rc.5`. The new L3 Files case attaches a real 1×1 PNG, asserts the
  resolved name and `blob:` preview, then removes it; the pre-fix tarball
  fails that test. Real-host checks cover @ plugin/file/session references, the
  live command catalog, native-page chrome, and draft attachment thumbnails.

## 0.7.4

- **The native left sidebar is shown by default.** Session view now keeps DSH's
  native session sidebar visible instead of hiding it, matching the standard DSH
  layout. Front Page and Settings still hide it through the existing
  `data-dsh-exhentai-view` CSS rule, the Settings → General row keeps its
  Show/Hide pair, and a stored `ds-hentai:native-sidebar=off` choice is still
  honoured, so anyone who prefers the Front Page table can turn it off. The
  default is read in one place (`readNativeSidebar()`) with matching fallbacks in
  the settings panel and overlay store; settings copy, READMEs and ARCHITECTURE
  note the new default.
- **Demo previews no longer squeeze the conversation column.** The static demo
  host now mirrors DSH's AppFrame: the sidebar/center drag handle is an
  absolutely positioned strip instead of an unstyled grid child (which took the
  `1fr` track and pushed the conversation into the details column whenever the
  native sidebar was shown), and the details track defaults to width 0 with
  `overflow: hidden`, matching DSH's collapsed details column. This bug lived in
  `demo-src/` only — the published `lib/client.js` bundle and real DSH layouts
  were never affected.
- **`npm run capture` works again.** The demo models a fresh DSH profile with no
  active session, so the capture script opens the first native sidebar row before
  shooting; `docs/preview-*.png` are regenerated (the session and right-sidebar
  shots now show the default left sidebar, and the settings shot shows Show
  selected).
- **Verification.** L1 passes 24/24 with the new `sidebarOn` default assertion,
  the demo build/check pass, and a Playwright probe on the local demo confirms
  the session column takes the full remaining width (`240px | 1fr | 0`) with the
  sidebar shown.

## 0.7.3

- **Gallery rows open their conversation again.** The skin's Front Page rows
  selected a Session through `createNativeBridge.selectSession`, which called
  `props.useSessions()` inside the click handler (an invalid Hook call whose
  error was swallowed), then probed `ctx.sessions.select/setCurrent/open` — none
  of which exist on DSH 0.2.2 — and finally matched the native sidebar row by
  title text. Rows of a **collapsed** Workspace are not mounted at all (and the
  skin hides the native sidebar), so that match silently failed, while
  `openSession` ignored the `false` return and still switched the overlay to the
  session surface: the native main view stayed on the previous/blank
  conversation, which reads as "clicked a conversation, nothing loads". The
  bridge now uses the host navigation entry `ctx.uiWorkspace.openSession(id)`
  first, keeps the legacy `sessions` service for older hosts/demo, addresses
  native rows by `[data-row-key="session:<id>"]` (expanding a collapsed
  Workspace and polling briefly), and only then falls back to title text. A
  selection the host cannot accept is reported and no longer switches the
  overlay, and no Hook is called from the handler.
- **Regression coverage.** L1 gains four `selectSession` cases (uiWorkspace
  path, legacy service path, collapsed-Workspace expansion + `data-row-key`
  click, and the failure return). L3 gains a Playwright test that seeds two
  blank Sessions through the authenticated host `session/create` RPC, reloads
  the gallery, clicks a non-selected row, and asserts the main view lands on a
  `[data-conversation-content][data-conversation-session]` — this is the exact
  path the old fallback broke silently.
- **Verified through DSH `0.2.2-rc.5` (`latest`).** L1 passes 24/24 and L2
  probes `0.2.2-rc.1`…`0.2.2-rc.5` plus `0.2.3-alpha.1/2` with 7/7 CSS
  adapters and no warnings; a fresh `DSH_HOME` install of the packed tarball
  on `0.2.2-rc.5` passes the Playwright smoke (including the new gallery-row
  test). The pin moves to `0.2.2-rc.5` in the e2e harness/workflow, the
  catalog gains explicit `0.2.2-rc.1`/`0.2.2-rc.5` L2/L3 hosts and
  `verifiedThrough: 0.2.2-rc.5`, and the compatibility/architecture docs and
  READMEs follow. The `0.2.3-alpha` line is not the pin: it raises the Node
  floor to `^24.22.3` and changes client bundle/CSS-module layout.

## 0.7.2

- **DSH Desktop 0.2.x title bar.** `0.2.x` replaced the old
  `.dshNativeFrame` / `.dshDesktop*CaptionRow` markup with
  `html[data-windows-titlebar]` plus an inline `--dsh-windows-titlebar-height`
  on Windows, and `html[data-platform="darwin"]` drag rows on macOS. Neither
  old detector matched: the chrome started at `top: 0` over the 40px caption,
  the nav bar's blanket `-webkit-app-region: no-drag` subtracted the drag band,
  and body `padding-top` pushed the caption out from under the native window
  controls. The plugin now recognizes both generations, insets the chrome by
  the published caption height, keeps the page body at `0`, reserves the nav
  band in the app columns (including the sidebar strip), and makes the macOS
  top bar itself draggable.
- **L3 unblocked: pnpm and Node 24.** `dsh plugin` is a pnpm forwarder, so the
  smoke now bootstraps a Corepack pnpm shim when PATH has none, and the nightly
  workflow installs pnpm explicitly. The pin moves to `0.2.2-rc.1`, which
  requires Node >= 24.9, so the job runs Node 24.
- **Message bubble hook.** DSH 0.2.2 moved the user bubble to `ui-primitives`
  and marks it with `data-message-bubble`; the skin accepts that attribute
  alongside the hashed `_bubble` class, and the L2 catalog allows either
  pattern.
- **Generated file modes.** `build:client` / `build:demo` normalize the mode
  of the files they write, so ACL/FUSE shares (fnOS) do not leave a generated
  bundle unreadable for other users.
- **Verified through `0.2.2-rc.1`.** L1 passes 20/20, L2 (pin + `latest`)
  passes with no failures, and L3 passes 3/3 against a real install.

## 0.7.1

- **DSH 0.2.x settings entry.** `0.2.x` moved Settings from a standalone
  `_trigger` into the account menu, and the menu is portalled outside `#root`.
  **Open Host Settings** now opens the account-menu row (label text may run into
  the shortcut, e.g. `设置Ctrl+Alt+,`), so the native General row and recovery
  switch stay reachable while the skin is on.
- **Current session from main-view retention.** DSH from `0.1.6-alpha.2` no
  longer carries `SessionListState.current`; selection is expressed by the row
  whose `retainedBy.mainView` is set. Session lists and the current id now fall
  back to that field, so the gallery highlights the open session on `0.1.6`+ /
  `0.2.x`. The demo host emits the same snapshot shape, and L1 covers it.
- **Demo build restored.** The `0.7.1` session fix accidentally overwrote
  `demo-src/boot.js` with a copy of the demo host, so `npm run build:demo`
  stopped emitting the `__DS_HENTAI_DEMO__` marker and the demo shell, and
  `npm test` failed at `check:demo`. The entry point mounts the shell and the
  `__ModuleLoader__` envelope again, `check:demo` now also asserts the demo
  entry and shell markers, and the retained-session snapshot lives in
  `demo-src/host.js` where the plugin reads it.
- **0.2.x L3 hardening.** The Playwright smoke dismisses the first-run
  `Preview Notice` / `Get started` dialogs before asserting the chrome, and a
  new test walks **Open Host Settings** to the native General row.
- **Release workflow names the npm auth failure.** npm's OIDC helper returns
  silently when trusted publishing is unavailable, so `npm publish` only ever
  reported a bare `ENEEDAUTH`. The workflow now asserts npm ≥ 11.5.1, performs
  the same id_token exchange before the slow test steps and prints the
  registry's answer (404 = trusted publisher missing or mismatched, 401 = token
  refused). The endpoint answers `201 Created` on success, so any 2xx passes,
  and a success body — which carries the short-lived npm token — is never
  echoed. A failed publish is re-run once with `--loglevel=verbose`. The
  probe is skipped when the version is already on npm, so a Release-only retry
  still needs no trusted publisher.
- **Release waits for npm validation.** The post-publish check gave a new
  version three 5-second tries; `0.7.1` was accepted by the registry
  (`+ ds-hentai@0.7.1`, provenance logged to sigstore) yet sat at **Validating**
  for about ten minutes, so a healthy publish was reported as a failure. The
  publish step now reads `/<name>/<version>` directly (no npm cache,
  cache-busted) and waits up to 30 minutes, states exactly what to do if a
  version still is not servable at the end, and treats npm's "cannot publish
  over the previously published versions" as "already published" instead of a
  failure. The helper lives inside the workflow, not in `scripts/`: the job
  checks out the *release tag*, so a script added to `main` afterwards is not in
  that tree (adding one broke the `v0.7.1` retry with `Cannot find module`).
- **Windows probe fix.** `scripts/compat-lib.mjs` extracts package tarballs with
  relative paths, so Git Bash/MSYS `tar` no longer reads the `D:` drive as a
  remote host.
- **Verified through `0.2.1-rc.2`.** `npm run test:compat:all` scanned all 36
  published `@deepseek-ai/dsh` versions (L1/L2 green; 0.2.x gallery with 7/7
  CSS adapters) and regenerated `docs/COMPATIBILITY.md`. L3 on `0.2.1-rc.2`
  passes 3/3; README and catalog metadata were updated.

## 0.7.0

- **Right sidebar.** The skin covers the sidebar DSH added after `0.1.0-rc.6` —
  the guide panel, dockkit tab strip, files tree, and terminal frame — via
  semantic hooks (`data-sidebar-right-*`, `data-dockkit-*`, `data-files-*`), since
  that feature mixes two class conventions and a suffix selector such as
  `[class$="_tab"]` would silently miss the dockkit chrome. Guide entries become
  zebra rows, tabs lose their 12px pill, and the stock hero glyph (`#3c3c3d` on a
  `#34353b` panel, ~1.06:1) is recoloured locally rather than by redefining the
  host's shared static token.
- **Fixed a stray 1px rule** down the middle of the conversation: DSH keeps
  `[data-sidebar-right-panel]` in the DOM at full size while the sidebar is
  closed, so styling it unconditionally painted a background and left border over
  an empty box. Every right-sidebar rule is now gated on
  `[data-sidebar-right-open="true"]`.
- **Composer chips and a new setting.** `[Workspace files]` and `[New terminal]`
  open the matching native pane on demand; the terminal entry's handler sits on an
  inner button, so the inner control is clicked. **原生右侧边栏 / Native right
  sidebar** (default on, in the host General row and the skin's Settings pane)
  hides the sidebar's only DSH-shipped entry point when switched off, so the empty
  `开始` panel never appears on its own.
- **Chips only where they work.** The two right-pane chips render only when the
  host actually ships the right sidebar (detected through
  `[data-sidebar-right-panel]` / the guide entry / the opener, re-checked briefly
  after mount), so hosts without that sidebar no longer show two buttons that do
  nothing. The static demo gained a fake right sidebar — guide panel, dockkit
  strip, files tree, terminal — so the sidebar skin and both chips are previewable
  without installing DSH, and `docs/preview-sidebar.png` joins the README
  screenshots.
- **Theme layer** adds `--dsw-alias-label-quaternary`,
  `--dsw-alias-state-warning-primary`, and the malformed
  `--dsw-alias-brand-primary-new-colorprimary-new-color` the `0.1.7` browser pane
  asks for (a host-side template artifact, inert once the host fixes the name).
- **Verified through DSH `0.1.7-rc.1`** (`next`), plus `0.1.5-rc.3`,
  `0.1.6-alpha.2`, and `0.1.7-alpha.1/2`: stable APIs, `shell.overlay`, locale, and
  the gallery chrome all load with no page errors, and the peer range already
  admits every one of them. `0.1.7-rc.1` loads the same 57 client bundles as
  `0.1.7-alpha.2`, and its fresh-profile `内测声明` / API-key dialogs are host-side.
- **The compatibility matrix left `package.json`.** `dshCompatibility` held ~150
  lines of per-version probe rows that nothing reads at install or run time, so the
  field is gone (243 lines to 97) and `npm run test:compat:all` now writes
  `docs/COMPATIBILITY.md` only.
- **Harness fixes.** `scripts/e2e-dsh.mjs` handles the DSH `>= 0.1.5` browser auth
  gate (launch token to session cookie to Playwright storage state), which had been
  failing every L3 smoke from `0.1.5-rc.2` on. `test/compat/catalog.json` scans
  `ui-chat` (where `_bubble` moved) and the two sidebar packages, and
  `scripts/compat-lib.mjs` treats a package a version never published as *not
  applicable* instead of a miss. README screenshots include the overlay Settings
  pane.

## 0.6.0
- DSH Desktop: gallery chrome is `position: fixed` just below the command bar
  / caption, without body padding that clipped the sidebar, without overlay
  `no-drag`, and with overlay-page sidebar hide plus an advanced-mode caption
  drag strip.
- Vercel static demo: build writes `demo/` (source lives in `demo-src/`) so the
  project Output Directory named `demo` matches after Vercel clears that folder.

## 0.5.0

- Settings copy (host General row and overlay Settings pane) follows the host
  `zh` / `en` locale via `ctx.locale`. Gallery chrome stays English.
- Static demo (`demo/` → `dist/demo`): same `src/` chrome on a fake DSH host,
  no harness / agent / model calls. `npm run preview` locally; GitHub Actions
  can deploy `dist/demo` to Vercel.
- Compatibility automation: L1 jsdom contract fixtures, L2 npm package probes
  against DSH pin/`latest`, `npm run test:compat:all` for every published CLI
  version (writes `package.json#dshCompatibility` and this matrix), and optional
  isolated Playwright smoke (`npm run test:e2e`).
- Peer range for `@deepseek-ai/dsh-client-*` starts at `0.0.1-rc.5` (first
  `shell.overlay` gallery host) and allows later harness versions, including
  `0.1.x-rc` / `0.2.x-rc` prereleases, via an explicit `||` branch per
  `major.minor.patch` tuple. A lone `>=0.0.1-rc.5` silently excludes every
  `0.1.0-*` and `0.1.1-*` prerelease. Overlay-less hosts keep tokens and the
  General switch; native sidebar/composer stay visible without chrome.

## 0.4.0

- Settings: native sidebar show/hide, and a mutually exclusive native vs
  skin composer. Session view CSS-hides the unused chrome; native nodes stay
  in the DOM as click backends.
- Composer dock is a multiline Search box with per-option `[ Model ]`
  `[ Access ]` `[ Agent ]` `[ Effort ]` `[ Commands ]` `[ Files ]` links
  instead of one Advanced Options dump. Slash lines run as commands.
- Session log export and file drop on the skin composer.

## 0.3.0

- Compact/Extended **Action** column: Rename, Fork, and Archive drive native
  session APIs (`session.rename`, `sessions.fork`, `workspaces.archiveSession`).
- Nav drops Watched. Popular is an index sort (message count, then recency).
- Advanced Options lists live host models and access-mode presets
  (`/permission`), not fictional channel/region radios.
- Gallery chips and row tags follow native `session.tags`, then workspace,
  then model, padding to ten with calculated category ids.

## 0.2.0

Gallery chrome, not just a token recolor.

- `shell.overlay` gallery shell: top nav, centered index pane, compact session
  table, search-style composer (Search / Clear / Advanced / File Search),
  details meta strip, and a status footer (model / units / connection /
  delivery / proxy).
- Display modes Minimal / Compact / Extended / Thumbnail; category filters;
  local favorites; fictional model-channel and region radios in the ExHentai
  option-group style.
- Native adapters drive DSH session select, send, attach, settings, and new
  session; conversation Markdown and tool cards stay native.
- Settings row adds Front Page display mode. Extra `localStorage` keys for
  mode, favs, model, region, and category filters.
- CSS rebuilds the active shell toward a centered gallery box (index covers
  the three-pane frame; session view hides the sidebar and native composer
  dock).

## 0.1.0

Initial release.

- Register `dsh-exhentai` dark theme: monochrome charcoal token palette
  (`#34353b` base, `#4f535b` panels, `#8d8d8d` 2px borders, `#ff3333`/`#00e639`
  status accents).
- Scoped decorative stylesheet under `body[data-dsh-exhentai-active="true"]`:
  form chrome, scrollbars, bubbles, session-row hover/selected, primary button,
  header banner, tooltip yellow ink, best-effort category-chip accents.
- General-settings row with independent appearance and category-chips switches;
  appearance restores the previous built-in theme.
- Reversible `localStorage` persistence (`enabled`, `chips`, `previous-theme`).
- Build (`npm run build`) + check (`npm run check`) scripts.

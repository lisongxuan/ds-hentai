# Architecture

## Goal

Add a reversible ExHentai.org-style dark gallery appearance to the DSH Web
GUI: token palette plus a structural chrome overlay around native surfaces.
The plugin does not edit DSH files, open a debug port, keep a parallel
conversation store, or replace the composer. Conversation content, the
composer/editor, both sidebars, workspace navigation, and settings remain
host-owned; the skin only paints them and adds gallery navigation around the
host's own actions.

## Package shape

```text
ds-hentai
├─ dsh.bundle → cordis.patch.yml → host no-op loader entry
├─ dsh.client → lib/client.js → browser ThemeRuntime / CSS / overlay / settings
└─ demo-src/ → demo/ → static preview (fake ctx, fixtures, no DSH)
```

The host half exists only so `dsh plugin --profile web add ...` can compose the
package as a standard profile bundle. All behavior is browser-local.

The static demo loads the same `lib/client.js` factory through a fake
`window.__ModuleLoader__` and a Cordis-shaped `ctx` (`theme`, `slots`,
`sessions`, `workspaces`, `uiWorkspace`, `locale`, `layout`, `modelDirectories`).
The fake host renders DSH's native composer contract (`data-composer-seat`,
`data-composer-card`, `data-composer-input`), the native sidebar and right
sidebar contracts (`data-sidebar-right-panel`,
`data-sidebar-right-guide-entry`, the dockkit strip, files tree, terminal), and
an in-memory `uiWorkspace` navigation service (`openSession`, `startSession`,
`forkSession`, `archiveSession`) plus session/workspace snapshots and
`panelInfo`. Conversation bubbles and fixtures are a stand-in DOM tree so
session/composer CSS has something to paint. `native.*` paths mutate the
in-memory store. `demo-src/` is not in the npm `files` whitelist.

## Runtime flow

1. Register `dsh-exhentai` with `ctx.theme.register()` using the `--dsw-*`
   override dictionary (`colorScheme: 'dark'`). The presenter
   (`ui-layout`'s `ThemePresenter`) already applies the snapshot's `active`
   tokens as inline variables on `body` and toggles
   `body[data-ds-dark-theme]` from `colorScheme`. The dictionary covers the
   0.3 sidebar, card, menu, and preview tokens and keeps semantic
   error/success/warn colors; it deliberately does **not** override
   `--dsw-font-family`: root and main content inherit the host font, while
   the gallery chrome and right sidebar keep their local ExHentai stack.
2. Restore the per-browser enabled flag from `localStorage`; first install
   defaults to enabled. No new `localStorage` or `sessionStorage` keys are
   added for gallery interaction state.
3. Drive the active state from `theme/change` as the single truth.
   `setEnabled(true)` switches to the skin through `ctx.theme.setTheme()` and
   `setEnabled(false)` restores the recorded built-in `previous-theme`.
   On enabling/disabling it re-baselines the host's durable theme-settings
   evidence. There is **no startup window or timeout-based retry**. On each
   `theme/change` the skin reads the host settings snapshot — the optional
   `ctx.configForms` (or `ctx.get('configForms')`) `ui-theme` form (`snapshot`,
   `value.preference`, `revision`) or the legacy `ctx.settingsScope` /
   `ctx.get('settingsScope')` `ui-theme` namespace (`snapshot`,
   `value.preference`), in a `ready` / `unavailable` state — and compares it
   with the previously observed snapshot, revision, and preference. A
   non-self, non-skin event is treated as a host sync only when all hold:
   - the host settings snapshot or `revision` actually refreshed since the
     previous observation;
   - the host's durable `value.preference` did **not** change;
   - the event's `snapshot.preference` equals that durable value (built-in or
     third-party); and
   - the host settings evidence is ready.

   Only then does the skin record the built-in `previous-theme` when
   applicable and retry switching back to `THEME_ID`. This covers a cold start
   once the host refreshes its settings snapshot and re-emits the durable
   preference, and any unrelated host settings write whose
   `ThemeRuntime.adopt()` re-emits the unchanged durable preference with a
   refreshed snapshot/revision. Every other non-skin event is an external
   switch: a changed durable preference (an actual Appearance write), a
   matching event with no snapshot/revision refresh, a third-party event
   without matching host evidence, or a host exposing neither evidence source.
   The skin clears any pending retry, records the built-in `previous-theme`
   when applicable, persists `ds-hentai:enabled=off`, removes its active
   state, and never schedules a timer or `theme/change` re-assert to take the
   theme back. Built-in preferences written by the skin's own switch are
   tracked (`selfThemeWriteTargets`) so the host's write echo from a fast
   disable/re-enable or a skin appearance write (durable preference moves to
   the skin-written built-in value with a refreshed snapshot/revision) is
   recognized as skin sync rather than an external change. The next explicit
   Enable from settings applies the skin again.
4. Install one `<style data-plugin="ds-hentai">` scoped under
   `body[data-dsh-exhentai-active="true"]`; the stylesheet (and no network
   request) carries token decorations and layout transforms.
5. Set body markers for CSS:
   - `data-dsh-exhentai-active="true"` while the skin owns the theme;
   - `data-dsh-exhentai-chips="on"|"off"`;
   - `data-dsh-exhentai-view="index"|"session"|"settings"`;
   - `data-dsh-exhentai-sidebar="on"|"off"` and
     `data-dsh-exhentai-right-sidebar="on"|"off"`;
   - `data-dsh-exhentai-panel="<activePanelId>"` while a host main panel is
     active and the skin is active, plus `data-dsh-exhentai-native-page="true"`
     when that panel is showing in session view.
   `data-dsh-exhentai-composer` is no longer written; disposal still removes it
   defensively. `html[data-dsh-exhentai-installed="true"]` and the Desktop
   markers (`data-dsh-exhentai-desktop`, `data-dsh-exhentai-window`) stay.
6. Register a General-settings item: appearance (Enable skin / System
   appearance), category color chips, native left sidebar (show/hide, default
   show, explicit preference kept), native right sidebar (default show), and
   Front Page display mode. The old Composer row and `composer.*` copy keys are
   removed. Settings labels register a `ds-hentai` dictionary on `ctx.locale`
   (`zh` / `en`) and re-render on `locale/change`; the gallery chrome itself is
   not localized.
7. Register a `shell.overlay` list entry (`ds-hentai-chrome`) that owns only
   the gallery chrome: top nav, Front Page gallery, Workspaces filter, settings
   pane, error notice, and status footer link. It does **not** render a second
   composer, option panels, attachment/queue/voice controls, or right-pane
   shortcut chips. The `ComposerDock`, the send/attachment/reference/queue/stop
   bridge, and their `native.*` hooks are gone.
8. Full-width gallery flow:
   - `index` view is the full-width gallery; layout CSS hides the native left
     sidebar (and right/details columns) there so the gallery spans the page.
     Search, category filters, workspace filter, page number (25 rows per
     page), and scroll position are kept in memory. Opening a session,
     forking, or a successful archive does not reset them, and the
     return-to-session control does not discard them.
   - **Front Page** restores that retained state when clicked from `session`
     view (last filter, workspace selection, query, page, and scroll). When
     clicked while already in `index` view (any filter) or in `settings`, it
     resets to all sessions: `filter='all'`, workspace filter `all`, empty
     query, page 0, and scroll at the top. Category chips are not reset.
     Popular / Favorites / Workspaces still switch the gallery filter; a
     subsequent Front Page click from the gallery resets all as above.
   - The top-nav **Workspaces** entry opens `index` with the Workspaces filter,
     resets the page to 0 and the scroll to the top, and resets the selected
     workspace to all when coming from another filter. `.dsh-ex-workspaces` renders an
     **All workspaces** control plus one `[data-dsh-exhentai-workspace]`
     button per known workspace (from the host workspace snapshot and session
     workspace fields) and filters the gallery rows locally. It does not call
     host `openWorkspace`, does not click "Add workspace", and does not open a
     host Workspaces panel.
   - Archived session ids from the host are filtered out of the rows. If the
     current page would fall out of range after a row disappears, the page
     clamps to the last valid page.
9. Navigation and actions:
   - A gallery row calls `ctx.uiWorkspace.openSession(id)` when the 0.3
     workspace navigation service exists. Older hosts fall back to
     `ctx.sessions` (`open` / `select` / `setCurrent`) and then the native DOM
     row (expanding a collapsed workspace first). A failed open reports an
     error instead of switching the overlay to an empty session; the notice
     (`[data-dsh-exhentai-notice="error"]`) is click-dismissable and also
     clears after 8 s.
   - New Session prefers `uiWorkspace.startSession()`; Fork prefers
     `uiWorkspace.forkSession(id)` and then opens the returned child through
     `uiWorkspace.openSession(childId)`; Archive prefers
     `uiWorkspace.archiveSession(id)`. Legacy fallbacks use `ctx.sessions`
     (`create` / `fork` / `open`) and `ctx.workspaces.archiveSession` or the
     native DOM control. Fork and archive failures show the same visible
     error notice and keep the current overlay view.
   - Archiving keeps the gallery open: a successful archive leaves the list
     (the row disappears through the host snapshot) instead of navigating to an
     empty conversation or resetting filter/page/scroll.
10. External navigation yields to the host:
    - The overlay tracks the host's main-view session id from `props.useSessions`.
      The first mounted value primes the tracker without collapsing, even when
      no session is current yet. After that, any non-null change of the
      current session (new session, native row, shortcut, …) while the
      overlay is not in `session` view collapses it back to `session`; a
      change to `null` does not collapse.
    - Host main-panel state comes from `ctx.layout.panelInfo` (read through
      `ctx.reflect.get('layout') || ctx.layout`, with `ctx.get('layout')` as an
      extra probe). The first snapshot is a baseline; a later transition to
      active, or a change of active panel id while not in `session` view, also
      collapses to `session`. The panel id is mirrored into
      `data-dsh-exhentai-panel` and `data-dsh-exhentai-native-page` marks the
      state so CSS keeps the session-only overlay chrome (gallery and footer)
      off the host panel; the top nav stays available. On the web shell that
      native-page state clears only the footer-reserved bottom padding and
      keeps the 32px top band (`body` padding-top), so the fixed nav does not
      cover the host panel header. When the skin itself enters the gallery or
      overlay settings while a host panel is active, it calls
      `layout.selectPanel(null)` first to return the host to the conversation.
    - Entering `index` or `settings` also calls the host's
      `beginHostNavigation` hook (backed by the optional
      `ctx.layout.beginNavigation()`). That fences a pending host navigation
      such as an async New Session or workspace connect so it cannot pull the
      user out of the page they just opened; it only aborts the navigation
      signal and never cancels running sessions, generation, or creation work.
      A pending gallery-row open is fenced as well by an overlay navigation
      epoch: an asynchronous open only enters `session` when the user has not
      moved to the gallery or settings meanwhile, so a late resolve cannot
      pull the user back. Archiving still leaves the overlay on the gallery
      list; Fork still opens the child session and enters `session` view.
    - The top bar renders `button.dsh-ex-current-session` only when the overlay
      is not in `session` view and a current session exists. Clicking it
      returns to `session` view without discarding the gallery's in-memory
      state.
11. Stay in `shell.overlay` (no `document.body` portal). The gallery chrome is
    `position: fixed` with `--ex-desktop-inset`: the published Windows caption
    height (`data-windows-titlebar` + `--dsh-windows-titlebar-height`) on 0.2.x
    Desktop, the legacy 36px framed command bar, or its 32/20px advanced
    caption. Keep `body` padding at `0` on Desktop and reserve the nav band
    inside the app columns. macOS Desktop keeps inset `0` and makes the nav
    strip the drag surface. Legacy advanced gets a `.dsh-ex-desktop-drag` strip;
    never set `-webkit-app-region: no-drag` on the full overlay. Dispose the
    watcher with the stylesheet fiber.
12. Dispose theme registration, the stylesheet, the overlay, subscribers,
    timers, and state markers with the owning Cordis fiber. `setEnabled(false)`
    returns to `previous-theme`; disposal removes the stylesheet and every
    body/html marker it wrote.

## Native interaction boundary

The overlay is replacement *chrome*, not a second agent runtime. It does not
copy prompts or session payloads out of DSH, and it does not synthesize send,
attachment, reference, queue, or stop actions.

- **Composer:** the native composer is the only input. The skin restyles the
  host's `[data-composer-seat]`, `[data-composer-card]`,
  `[data-composer-input]`, and `[data-composer-dock]` nodes in place; it never
  hides them with `display: none`, `visibility: hidden`, `opacity: 0`, zero
  height, or `pointer-events: none`. The native editor's element, handler,
  disabled state, and accessible name are untouched. Hosts without those data
  hooks fall back to the legacy CSS-module class hooks (`_composerSeat` /
  `_card`) or generic scoped editor rules, so the native composer stays
  working and visible. The old `ds-hentai:composer` preference has no effect.
- **Navigation:** selecting a gallery row, New Session, Fork, and Archive
  ultimately call `ctx.uiWorkspace` (0.3.x) or the legacy `sessions` /
  `workspaces` service; the last resort is clicking the native DOM control for
  the same action. The plugin injects no document-level key logger; the
  gallery's own search input only listens on its node. `props.useSessions` is a
  React hook and is never invoked from a click handler.
- **Workspaces gallery filter:** a local view over the host's workspace
  snapshot. It never mutates workspace registrations, never creates a
  workspace, and never calls the host's native Workspaces panel.
- **Sidebars:** the native left sidebar is shown and skinned by default unless
  the user explicitly stored `ds-hentai:native-sidebar=off`; with it hidden,
  sessions remain reachable from the top-nav gallery. An explicit left-sidebar
  `off` hides only the left sidebar column, its narrow-screen drawer mask and
  opener (`[data-sidebar-mask]`, `[data-sidebar-opener]`), and the resize
  handles; the center column spans the first two tracks, and the native right
  sidebar column, track, and controls remain untouched. Gallery and Settings
  pages likewise hide the left/right sidebar columns and drawer mask/opener
  for the full-width layout; on session view with the sidebar on, the narrow
  drawer works normally, and opening the full-width gallery while a drawer is
  open hides the mask/sidebar and returning to session restores the host's
  drawer state. The native right sidebar (guide panel, dockkit
  strip, files tree, terminal) is skinned in place; the right-sidebar
  preference hides only the native opener through its marker. The old
  composer-dock `Workspace files` / `New terminal` shortcuts are gone with the
  dock.
- **External navigation:** host-driven session changes and active main panels
  collapse the gallery back to `session`; the overlay then uses the
  native-page markers so the host panel/controls are not covered. The skin
  does not intercept native sidebar clicks, host links, or panel switches.
- **Dialogs:** the ExHentai dialog treatment is limited to the host Settings
  modal (`data-shortcut-modal="settings"`, or on older hosts a
  `role="dialog"` inside the left sidebar column): only that dialog gets the
  ExHentai stuffbox surface/border and button/disabled overrides. Third-party
  plugin dialogs and host onboarding modals keep the host's token-driven look.
  The skin's own Rename dialog (`.dsh-ex-modal`) keeps its separate overlay
  and box. The
  narrow-screen sidebar drawer is itself `role="dialog"`
  (`data-shortcut-modal="sidebar"`) and is navigation, not a modal: it stays
  hidden with the column. A host Settings dialog mounted inside a hidden
  left column is pulled out as a centered fixed overlay instead of being
  clipped by the sidebar.
- **Theme:** an external theme switch — a changed durable preference, a
  matching event with no host settings refresh, a third-party event without
  matching evidence, or a host with no settings evidence — removes the skin's
  active state and stores `ds-hentai:enabled=off`; it is not pulled back. A
  host settings refresh that re-emits the unchanged durable preference is
  treated as host sync, and echoes of the skin's own built-in preference
  writes are tracked so they are not misread as external. The user re-enables
  from Settings.
- **Host Settings:** on 0.2.x the settings entry lives in the account menu;
  **Open Host Settings** opens that menu and picks the entry (the menu is
  portalled outside `#root`).

The gallery's category chips, filters, table/thumbnail layout, pagination,
favorites hearts, and status footer link are local presentation. No quota,
billing, delivery, or model-usage values are invented or transmitted.

## Persistence

Browser `localStorage` keys:

- `ds-hentai:enabled=on|off` (master switch; an external theme switch stores
  `off`)
- `ds-hentai:chips=on|off`
- `ds-hentai:previous-theme` (`light` | `dark` | `system`)
- `ds-hentai:mode` (`minimal` | `minimalplus` | `compact` | `extended` | `thumbnail`)
- `ds-hentai:favs` (JSON array of session ids)
- `ds-hentai:cats` (category chip filter state); `ds-hentai:model` and
  `ds-hentai:region` remain persisted values without a current chrome control
- `ds-hentai:native-sidebar=on|off` (native left sidebar; default `on` when
  the key is absent, explicit `off` is preserved)
- `ds-hentai:native-right-sidebar=on|off` (native right sidebar and its
  opener; default `on` when the key is absent)

Removed / ignored legacy preference:

- `ds-hentai:composer` is no longer read, written, or deleted. Stored `skin` /
  `native` values are ignored because the native composer is the only input.
  No migration is performed.

Front Page filter, query, page, scroll position, and Workspaces selection are
in-memory only and reset on reload. No prompts, replies, credentials, or usage
telemetry are stored or transmitted; favorites store session ids only.

## Build

`src/client.js` and `src/skin.css` are the deterministic bundle inputs.
`npm run build` embeds the CSS into the standard `window.__ModuleLoader__.load`
envelope at `lib/client.js`. `npm run check` validates the envelope, the
absence of unresolved placeholders, the absence of top-level ESM imports, and a
size budget. `npm run build:demo` bundles `demo-src/boot.js` with React, then
appends `lib/client.js` into `demo/app.js`.

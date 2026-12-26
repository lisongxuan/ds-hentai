# ds-hentai

English | [简体中文](README.zh-CN.md)

**ExHentai.org-inspired UI** for DeepSeek Harness. Charcoal background, light-gray text, gray borders. The session list reads like a gallery index, and the native composer wears the same gallery skin — there is only one input.

**[Live demo](https://dshentai-demo.arkady14.site)** — static preview (fake host, no harness).

![Front Page](docs/preview.png)

![Session](docs/preview-session.png)

![Right sidebar](docs/preview-sidebar.png)

![Settings](docs/preview-settings.png)

## Install

```sh
# from npm (prebuilt)
npx @deepseek-ai/dsh plugin --profile web add ds-hentai
# or straight from GitHub
npx @deepseek-ai/dsh plugin --profile web add github:<owner>/ds-hentai
```

Restart `dsh web` and refresh the page. Later skin updates only need a refresh.

## Features

- **Top nav** — Front Page, New Session, Popular, Workspaces, Favorites, Settings.
- **Front Page** — a full-width gallery: filter by category, search sessions, page through results (25 per page), keep scrolling inside the gallery, and switch between a table and thumbnails. Compact / Extended rows include Rename / Fork / Archive, and the heart toggles Favorites. When a session is current and you are in the gallery or settings, a return-to-session control in the top bar takes you back without discarding the gallery's search/page state. Clicking Front Page from a session returns to the last gallery filter, Workspaces selection, search, page, and scroll; clicking it from the gallery or Settings goes back to all sessions with those cleared and page/scroll reset (category chips stay).
- **Workspaces** — the Workspaces top-nav entry opens the gallery's Workspaces filter, which narrows the rows locally by workspace (it does not open a host Workspaces panel). New Session / Fork / Open prefer the host workspace navigation, and archiving a session takes it out of the gallery list while leaving the list open.
- **Session view** — conversation content and the composer stay native. The native composer is the only input: the skin restyles its native seat, card, and editor instead of adding a second box, and the old skin search dock plus its send / attachment / reference bridge are gone. The native left sidebar is still shown and skinned by default, with an explicit Hide preference preserved; hiding the left sidebar leaves the native right sidebar and its track untouched. The native right sidebar keeps its skin (guide panel, dockkit tab strip, files tree, terminal frame).
- **Favorites** — tap the heart on a row; Favorites shows only starred sessions.
- **External navigation and themes** — when the host navigates outside the gallery (a different session from the native sidebar, or a host main panel such as Plugins), the gallery collapses back to the session and yields to the host panel instead of covering it; entering the gallery supersedes a pending host navigation such as a slow New Session without cancelling running work, and a late gallery-row open does not pull you back out. A deliberate theme change made outside the skin is respected: it switches the skin off and is not taken back (re-enable it from Settings), while unrelated host settings refreshes keep the skin on.

## Settings

Change these under **Settings → General**, or from the top-nav **Settings** page.
Labels follow the host interface language (`zh` / `en`).

- **DsHentai dark gallery skin — Enable skin / System appearance** — master switch. Off restores the DSH look you had before.
- **Category color chips** — keep or mute the colored category pills in the gallery.
- **Native sidebar** — whether the session page shows the left session list (shown by default). An explicit Hide is remembered; when hidden, pick sessions from the gallery and top nav instead. Hiding the left sidebar does not hide the native right sidebar.
- **Native right sidebar** — on by default. Off hides the sidebar's opener, so the empty `开始` panel never opens on its own.
- **Front Page display mode** — how the session list is laid out. The Front Page footer dropdown changes the same setting.

The earlier **Composer** setting is gone together with the skin composer dock.
A `ds-hentai:composer` value left in browser storage is ignored: every host
uses the native composer. Existing native-sidebar, right-sidebar, and display
preferences keep working. A deliberate theme switch made outside the skin
turns the skin off (the master switch follows) instead of switching it back;
unrelated host settings refreshes do not turn it off. Re-enable it here.

| Mode | What you see |
| ---- | ------------ |
| **Minimal** | Table, no tags |
| **Minimal+** | Table with tags |
| **Compact** | Table, tags + Rename / Fork / Archive (default) |
| **Extended** | Same as Compact |
| **Thumbnail** | Card grid |

To restore the built-in look, set the master switch to **System appearance**. If Settings will not open:

```sh
dsh plugin --profile web remove ds-hentai
dsh web
```

## Development

```sh
npm install
npm run build      # src/client.js + src/skin.css → lib/client.js
npm run check      # validate bundle envelope / placeholders / no ESM import / size budget
npm run build:demo # static preview → demo/ (demo-src/ fake host, no harness)
npm run preview    # build:demo + serve http://127.0.0.1:4173/
npm run capture    # screenshot Front Page / session / Settings into docs/preview*.png
npm test           # build + check + L1 + demo
npm run test:compat  # L2: probe published DSH packages (pin + latest)
npm run test:compat:all  # L1 + L2 every published @deepseek-ai/dsh version; writes docs/COMPATIBILITY.md
npm run test:e2e     # L3: isolated DSH_HOME + Chromium/Playwright against 0.3.0-rc.5 (needs Node ^24.22.3 / >=26.13.1 + pnpm; verified: 14/14)
npm run test:e2e:latest  # L3 against npm latest
npm pack --dry-run # release-view gate
```

The static demo reuses `src/client.js` and `src/skin.css`. `demo-src/` is only a fake DSH host, fixtures, a stand-in conversation pane with the native composer hooks (`data-composer-seat` / `data-composer-card` / `data-composer-input`), and a fake right sidebar (guide panel, files tree, terminal) so the sidebar skin is previewable; `npm run build:demo` writes the static site to `demo/` (Vercel output directory). Search, settings, gallery navigation, and session chrome stay local; nothing calls DeepSeek Harness, an agent, or a model API. Hosted copy: [dshentai-demo.arkady14.site](https://dshentai-demo.arkady14.site).


## Layout

- `src/client.js` — plugin body (`THEME`, apply state machine, settings row, `shell.overlay` gallery chrome and Workspaces filter; no composer dock or send bridge)
- `src/skin.css` — scoped decoration + layout rebuild for the gallery, native composer, and sidebars
- `demo-src/` — static preview host (fixtures + fake `ctx`); not shipped on npm
- `scripts/build-client.mjs` — wrap `window.__ModuleLoader__.load(...)` into `lib/client.js`
- `scripts/build-demo.mjs` — embed the plugin bundle in `demo/`
- `scripts/capture-preview.mjs` — screenshot Front Page / session / Settings into `docs/preview*.png`
- `screenshots.json` — storefront gallery order (paths relative to this file)
- `docs/ARCHITECTURE.md` — runtime data flow and boundaries
- `docs/COMPATIBILITY.md` — baseline, layer stability, recovery
- `test/compat/catalog.json` — executable probe catalog for L1/L2/L3

## Notes

Browser-only plugin; it does not edit DSH files. Sessions, replies, settings, workspace navigation, and the native composer still belong to DeepSeek Harness — this skin only paints the chrome. Preferences stay in the local browser; the legacy `ds-hentai:composer` preference is ignored. Install floor is DSH `0.0.1-rc.5` (first `shell.overlay` host); later harness versions including `0.3.x-rc` builds are allowed.

Verification history: historical release `0.7.5` was verified through DSH `0.3.0-rc.3` (L2: 7/7 CSS adapters, L3: 6/6 on Node 24.22.3), and its published matrix remains in [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md). The `0.8.0` tree (2026-12-19) passed release validation ahead of publication: full `npm test` with 49/49 L1; L2 with 0 failures (`0.3.0-rc.4` and `latest` both 7/7 CSS adapters, with six best-effort warnings on older `0.1.x` hosts); and an isolated Chromium L3 run on DSH `0.3.0-rc.4` passing 14/14 without sending real model requests. A packed-tarball re-check in a temporary copy reproduced the build/check, L1, and L2 results with matching `lib`/`src`/`demo` hashes. `test/compat/catalog.json` recorded `verifiedThrough: 0.3.0-rc.4` at release. A 2026-12-26 post-release check (no version bump, see [docs/COMPATIBILITY-2026-12-26.md](docs/COMPATIBILITY-2026-12-26.md)) verified DSH `0.3.0-rc.5` and `0.4.0-alpha.1`: L2 0 failures with 7/7 CSS adapters each, L1 49/49 in the shared mock suite (plus one new declaration test, 50/50 current), and isolated Chromium L3 14/14 each; the Cordis peer range now explicitly admits `4.2.2-alpha.*`, the catalog records `verifiedThrough: 0.3.0-rc.5` and lists both hosts, the default L3 pin/workflow target is `0.3.0-rc.5` (`0.4.0-alpha.1` explicit), and the published matrix remains the preserved `0.7.5` scan with no full re-scan. (`npm run test:e2e:latest` targets npm `latest`; the historical L3 default pin was `0.2.2-rc.5`.) See [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md).

## License

[MIT](LICENSE)

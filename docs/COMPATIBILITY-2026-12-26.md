# DSH compatibility evaluation — 2026-12-26

Scope: validate the `ds-hentai` `0.8.0` tree (commit `2609ef7`, clean
worktree) against the two published DSH versions that were not covered by
`verifiedThrough: "0.3.0-rc.4"`: the newer 0.3.0 prerelease and the 0.4.0
alpha line. This is an evaluation record only; no plugin source, catalog, or
existing documentation was modified during the evaluation. The minimal
remediation applied afterwards is recorded at the end of this document; the
rest of the record below is preserved as observed.

## Versions observed

Queried the official npm registry on 2026-12-26 (Asia/Shanghai):

```sh
export npm_config_cache=/tmp/compat-npm-cache
npm view @deepseek-ai/dsh dist-tags --json
npm view @deepseek-ai/dsh versions --json
```

`dist-tags`:

- `latest`: `0.3.0-rc.4` (already validated in `docs/COMPATIBILITY.md`)
- `next`: `0.3.0-rc.5` (new)
- `alpha`: `0.4.0-alpha.1` (new)

The version list ends at `0.3.0-rc.4`, `0.3.0-rc.5`, `0.4.0-alpha.1`; no
other 0.3.x or 0.4.x versions are published. Both new CLI versions declare
`engines.node: "^24.22.3 || >=26.13.1"`; the matching
`@deepseek-ai/dsh-client-*` packages are published for both versions.

Environment: Node `v24.22.3`, npm `11.19.1`, pnpm `12.29.0`, Linux. The default
npm cache (`/vol1/@appshare/Harness/.npm`) is root-owned and unwritable in this
session, so every npm/npx invocation used a throwaway cache
(`/tmp/compat-npm-cache`, `/tmp/compat-e2e-npm-cache`). No global npm or git
configuration was changed.

## Results

| DSH version | L2 support | Stable/overlay/locale | CSS adapters | Missing needles | L1 face | L1 (single shared mock suite) | Isolated L3 (Chromium) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `0.3.0-rc.5` | gallery | pass / yes / yes | 7/7 | none | `full-rc6` | 49/49 pass (shared run) | 14/14 pass (`3.2m`) |
| `0.4.0-alpha.1` | gallery | pass / yes / yes | 7/7 | none | `full-rc6` | 49/49 pass (shared run) | 14/14 pass (`4.5m`) |

No L2 failures and no L2 warnings for either version. Every catalog needle hit:
`shell.overlay`, `theme/change`, `setTheme`, `settings.general.item`,
`locale/change`, all four composer `data-*` hooks, all four workspace
navigation needles, the right-sidebar guide needles, the files-sidebar needles,
and all seven CSS-module adapters (`_bubble`, `_sessionRow`, `_primary`,
`_newSession`, `_frame`, `_sidebarCol`, `_titleRow`).

### Commands run

```sh
# Static bundle check (existing lib/client.js, no rebuild)
node scripts/check.mjs
# => {"ok":true,"clientBytes":240015}

# L1 (49 tests over the mock Cordis faces; one shared suite run)
node --test --test-timeout=30000 test/compat/l1.test.mjs
# => tests 49, pass 49, fail 0

# L2: same probeHosts()/probeVersion() path as scripts/probe-dsh.mjs, with the
# existing catalog, for the two new hosts (catalog untouched)
npm_config_cache=/tmp/compat-npm-cache node /tmp/probe-new.mjs

# L3: existing isolated e2e script, local 0.8.0 tarball, temporary DSH_HOME
DSH_E2E_NPM_CACHE=/tmp/compat-e2e-npm-cache \
npm_config_cache=/tmp/compat-e2e-npm-cache \
node scripts/e2e-dsh.mjs --version 0.3.0-rc.5 --port 43185

DSH_E2E_NPM_CACHE=/tmp/compat-e2e-npm-cache \
npm_config_cache=/tmp/compat-e2e-npm-cache \
node scripts/e2e-dsh.mjs --version 0.4.0-alpha.1 --port 43186
```

The L2 helper used for this evaluation is saved at
`test-results/compat-2026-12-26/probe-new.mjs`. It calls `probeHosts(catalog,
[{id:'0.3.0-rc.5',...},{id:'0.4.0-alpha.1',...}])`; it does not edit the
catalog or docs.

Raw evidence:

- `test-results/compat-2026-12-26/l1.log` (original raw spec output: 49 named
  tests, `tests 49 / pass 49 / fail 0`)
- `test-results/compat-2026-12-26/l1-absolute-node.log` (fresh rerun with the
  absolute Node binary and `node` absent from `PATH`: again 49 `✔` lines and
  `tests 49 / pass 49 / fail 0`)
- `test-results/compat-2026-12-26/l2-probe.json`
- `test-results/compat-2026-12-26/e2e-0.3.0-rc.5.log`
- `test-results/compat-2026-12-26/e2e-0.4.0-alpha.1.log`

The L3 runs used the existing 14-test Playwright smoke (plugin applies, Front
Page/layout, native composer + attachments, gallery search/page/scroll/return,
Workspaces filter, New Session, Fork refusal, Archive, external navigation,
native sidebar persistence, external Appearance switch and native General
re-enable, Open Host Settings, narrow viewport). Playwright reported
`14 passed` for both runs with exit code 0. The temporary `DSH_HOME` was
fresh per run and removed afterwards; the suite does not need a live LLM or
provider credentials.

## Isolation and side effects

- The two `dsh web` instances were the ones spawned by the existing e2e
  harness, bound to loopback on ephemeral ports `43185` and `43186` with
  temporary `DSH_HOME` directories; each was stopped in the harness `finally`.
- The pre-existing GUI on `127.0.0.1:13080` (PID `1655848`, the
  0.3.0-rc.2 server) was not stopped, restarted, or contacted. After the runs,
  `ss` showed only `127.0.0.1:13080` listening among the relevant ports, no
  leftover `dsh web`/Playwright processes, and the `13080` PID was unchanged.
- No `npm run build`, `npm test`, or `npm run test:compat:all` was run:
  `npm test`/`build` would rewrite tracked generated files, and
  `test:compat:all` rewrites the existing `docs/COMPATIBILITY.md`. Tracked
  files were unchanged before and after the evaluation; only this new report
  and `test-results/compat-2026-12-26/` artifacts were created.

## Coverage boundaries

- **L1** is jsdom plus mock Cordis faces (`full-rc6`, `no-overlay`,
  `no-locale`, `no-sessions`); it does not execute a real DSH runtime. The
  49-test L1 suite ran once as a single shared mock suite, not once per host.
  Both new hosts were inferred as `full-rc6` from their L2 results and are
  covered by that run.
- **L2** is a static text probe over the published client packages; it proves
  the expected strings/hooks are still present, not their runtime semantics.
  The catalog was not extended with the new hosts; `test:compat` and
  `test:e2e` defaults still target `0.3.0-rc.4`, and `catalog.json` still
  records `verifiedThrough: "0.3.0-rc.4"`.
- **L3** is an isolated Chromium smoke against the local `ds-hentai@0.8.0`
  tarball, not the published npm package, and covers the 14 existing UI
  scenarios above rather than every host feature. DSH Desktop title-bar
  behavior and real model/network flows were not part of this run.

## Findings and follow-ups

1. **Advisory peer-range mismatch with DSH 0.4.0-alpha.1's Cordis.**
   `@deepseek-ai/dsh@0.4.0-alpha.1` depends on
   `@deepseek-ai/cordis ~4.2.2-alpha.3` (resolves to `4.2.2-alpha.3` or
   `4.2.2-alpha.4`). The plugin's current peer range is
   `^4.0.1 || >=4.2.0-alpha.0 <5.0.0`; checked with npm's bundled
   `semver.satisfies()`, neither `4.2.2-alpha.3` nor `4.2.2-alpha.4` satisfies
   it because the prerelease comparator only admits the `4.2.0` tuple.
   `0.3.0-rc.5` (`cordis ~4.2.1` → `4.2.1`) satisfies the range. This did not
   block install or runtime in the tested pnpm 12.29.0 workflow, but it is a
   real peer-contract gap for the 0.4.0 line and could fail under stricter
   peer enforcement. If the 0.4.0 alpha line is to be supported, the Cordis
   peer range needs extending in `package.json` (out of scope here).
2. **`pnpm` peer warnings are not version-specific.** Both `plugin add` runs
   printed `6 peer dependencies have issues` (`@deepseek-ai/cordis`,
   `dsh-client-locale`, `dsh-client-ui-layout`, and three more). The isolated
   profile only declares `ds-hentai`; the six non-optional host peers are
   provided by the DSH runtime, so pnpm reports them as missing. The same
   warning appeared for `0.3.0-rc.5`; it did not block startup or any test.
3. **Catalog/documentation status is unchanged.** `0.3.0-rc.5` and
   `0.4.0-alpha.1` are now tested in this evaluation but are not yet listed in
   `test/compat/catalog.json`, not the default e2e target, and not in the
   published matrix. Updating `verifiedThrough`, the catalog hosts, the e2e
   default, and the validation section of `docs/COMPATIBILITY.md` is a
   separate release-owner decision.

## Conclusion

Within the covered L1/L2/L3 scope, `ds-hentai@0.8.0` is compatible with both
newly published DSH versions. L1 ran once as a single shared mock suite
(49/49 pass); both hosts infer the `full-rc6` face and are covered by that
same run, not by separate per-host L1 runs. `0.3.0-rc.5` and
`0.4.0-alpha.1` each pass an L2 probe with 0 failures and 7/7 CSS adapters on
the `gallery` face and the 14/14 isolated Chromium e2e smoke. No functional
blocker was observed. The only actionable compatibility risk is the
`@deepseek-ai/cordis` peer range not admitting the `4.2.2-alpha.*` versions
used by DSH 0.4.0-alpha.1; the catalog/e2e defaults and existing compatibility
documentation remain at `0.3.0-rc.4` and should be updated before declaring
the new versions part of the verified baseline.

## Remediation applied after the evaluation

The minimal fixes below were applied to the `0.8.0` tree without bumping the
plugin version, publishing, or changing the `@deepseek-ai/dsh-client-*` peer
ranges / `dsh` runtime inject list. The evaluation record above is preserved.

1. **Cordis peer declaration (resolves finding 1).** `package.json` and the
   root `package-lock.json` entry now declare
   `@deepseek-ai/cordis` as
   `^4.0.1 || >=4.2.0-alpha.0 <5.0.0 || >=4.2.2-alpha.0 <4.2.3`. Re-checked
   with npm's bundled semver 7.8.5: `4.2.2-alpha.3` and `4.2.2-alpha.4` (the
   versions DSH `0.4.0-alpha.1` resolves) satisfy the range, while the old
   range rejected both; `4.2.1` (used by `0.3.0-rc.5`) still satisfies, and
   `4.2.3-alpha.*` / `5.0.0` remain outside. The L1 suite gains one
   declaration test that keeps the explicit tuple, package/lock agreement,
   and the matching catalog hosts in sync; current L1 is 50/50 (the 49
   original tests still pass).
2. **Catalog (resolves finding 3, catalog part).** `test/compat/catalog.json`
   lists `0.3.0-rc.5` and `0.4.0-alpha.1` as `full-rc6` L2/L3 hosts and
   records `verifiedThrough: "0.3.0-rc.5"`.
3. **E2E and workflow default (resolves finding 3, pin part).**
   `scripts/e2e-dsh.mjs` and `.github/workflows/compat-e2e.yml` now pin
   `0.3.0-rc.5`; `0.4.0-alpha.1` remains an explicit test target via
   `--version 0.4.0-alpha.1` (or `workflow_dispatch`).
4. **Documentation.** `docs/COMPATIBILITY.md`, `README.md`, and
   `README.zh-CN.md` record this check and its limits. The published matrix
   remains the preserved `0.7.5` scan; no full `npm run test:compat:all`
   re-scan was run, and no rows were fabricated.

The limits listed under "Coverage boundaries" still apply to the recorded
result: shared L1 mock run, static L2 text probe, local-tarball 14-scenario
Chromium L3, and no Desktop title-bar or real model/network coverage. Finding
2 (the non-version-specific pnpm host-peer warnings) is unchanged.

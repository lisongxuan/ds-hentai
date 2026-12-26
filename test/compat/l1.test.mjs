import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { before, test } from 'node:test'
import { faceById, loadCatalog, root } from './catalog.mjs'
import { bootPlugin, createPluginWorld, readBundle } from './load-plugin.mjs'
import { createMockCtx, THEME_ID } from './mock-ctx.mjs'

const require = createRequire(resolve(root, 'package.json'))
const React = require('react')
// react-dom must be loaded after a jsdom window exists: its DOM feature
// detection captures `window` at module evaluation time (input/change events
// silently stop firing otherwise).
let reactDomClient = null
function loadReactDom() {
  if (!reactDomClient) reactDomClient = require('react-dom/client')
  const act = typeof React.act === 'function' ? React.act : require('react-dom/test-utils').act
  return { ReactDOMClient: reactDomClient, act }
}

const catalog = await loadCatalog()
const bundle = await readBundle()

// Cross-realm (vm/jsdom) values serialize to their JSON shape for assertions.
const plain = (value) => JSON.parse(JSON.stringify(value))
const delay = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms))

function sel(name) {
  const value = catalog.selectors[name]
  if (!value) throw new Error(`missing selector ${name}`)
  return value
}

async function withFace(faceId, fn) {
  const face = faceById(catalog, faceId)
  const session = await bootPlugin(face, bundle)
  try {
    return await fn(session, face)
  } finally {
    session.dispose()
  }
}

async function withWorld(faceId, options, fn) {
  const world = createPluginWorld(bundle)
  if (options && options.storage) {
    for (const [key, value] of Object.entries(options.storage)) {
      world.win.localStorage.setItem(key, String(value))
    }
  }
  const harness = createMockCtx(faceById(catalog, faceId), world.win, (options && options.mock) || {})
  if (options && typeof options.beforeApply === 'function') {
    await options.beforeApply(harness, world)
  }
  world.plugin.apply(harness.ctx)
  try {
    return await fn({ world, harness, document: world.document, win: world.win })
  } finally {
    harness.disposeEffects()
    world.destroy()
  }
}

function makeUseObservable(source) {
  const subscribe = (listener) => (source && typeof source.subscribe === 'function'
    ? source.subscribe(listener)
    : () => {})
  const getSnapshot = () => (source && typeof source.getSnapshot === 'function'
    ? source.getSnapshot()
    : null)
  return (selector) => {
    // The real host binds these observables through useSyncExternalStore;
    // matching that avoids stale snapshot renders when a store notifies.
    const snapshot = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
    return typeof selector === 'function' ? selector(snapshot) : snapshot
  }
}

// Mount the real overlay component into the test document so gallery/nav
// regressions exercise the public DOM contract (view marker, buttons, rows)
// instead of private component state.
async function mountOverlay(session) {
  const { harness, document, win } = session
  const overlay = harness.slot('shell.overlay')
  assert.ok(overlay, 'shell.overlay must register')
  const saved = {
    window: globalThis.window,
    document: globalThis.document,
    HTMLElement: globalThis.HTMLElement,
    Node: globalThis.Node,
    MutationObserver: globalThis.MutationObserver,
    IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT
  }
  const savedNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  globalThis.window = win
  globalThis.document = document
  // React DOM reads `navigator` at module evaluation time; Node 20 has no
  // global navigator and Node >= 21 exposes a getter-only one.
  Object.defineProperty(globalThis, 'navigator', {
    value: win.navigator,
    configurable: true,
    writable: true,
    enumerable: true
  })
  globalThis.HTMLElement = win.HTMLElement
  globalThis.Node = win.Node
  globalThis.MutationObserver = win.MutationObserver
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const { ReactDOMClient, act } = loadReactDom()
  const container = document.createElement('div')
  container.id = 'ds-hentai-test-overlay'
  document.body.appendChild(container)
  const reactRoot = ReactDOMClient.createRoot(container)
  const useSessions = makeUseObservable(harness.sessions && harness.sessions.list)
  const useWorkspaces = makeUseObservable(harness.workspaces && harness.workspaces.list)
  const usePanelInfo = makeUseObservable(harness.panelInfo)
  const render = async () => {
    const props = Object.assign({}, overlay.hooks, {
      inject: overlay.hooks,
      useSessions,
      useWorkspaces,
      usePanelInfo
    })
    await act(async () => {
      reactRoot.render(React.createElement(overlay.component, props))
    })
  }
  await render()
  return {
    container,
    document,
    async act(fn) {
      await act(async () => {
        await fn()
      })
    },
    async click(node) {
      assert.ok(node, 'expected a node to click')
      await act(async () => {
        node.click()
      })
    },
    async unmount() {
      await act(async () => {
        reactRoot.unmount()
      })
      container.remove()
      if (savedNavigator) Object.defineProperty(globalThis, 'navigator', savedNavigator)
      else delete globalThis.navigator
      Object.assign(globalThis, saved)
    }
  }
}

async function withMountedOverlay(faceId, fn, options = {}) {
  const face = faceById(catalog, faceId)
  const session = await bootPlugin(face, bundle)
  if (typeof options.prepare === 'function') await options.prepare(session)
  let ui = null
  try {
    ui = await mountOverlay(session)
    return await fn(session, ui)
  } finally {
    if (ui) await ui.unmount()
    session.dispose()
  }
}

function navButton(document, label) {
  return [...document.querySelectorAll('.dsh-ex-nb button')]
    .find((node) => String(node.textContent || '').trim().toLowerCase() === label.toLowerCase()) || null
}

function sessionSnapshot(entries, currentId) {
  const ids = []
  const byId = {}
  for (const entry of entries) {
    const id = String(entry.id)
    ids.push(id)
    byId[id] = {
      id,
      displayTitle: entry.title || id,
      running: false,
      blank: false,
      updatedAt: entry.updatedAt || 1,
      retainedBy: id === currentId ? { mainView: 1 } : {},
      tags: entry.tags || [],
      projectionValues: { tags: entry.tags || [] }
    }
  }
  return { ids, byId, phase: 'ready', projectionsBySession: {} }
}

function twoWorkspaceState() {
  return {
    sessions: sessionSnapshot([
      { id: 's1', title: 'Alpha session', tags: ['chat'], updatedAt: 2 },
      { id: 's2', title: 'Beta session', tags: ['code'], updatedAt: 1 }
    ], 's1'),
    workspaces: {
      items: [
        { workspaceId: 'w1', path: '/tmp/alpha', title: 'Alpha Workspace', sessionIds: ['s1'] },
        { workspaceId: 'w2', path: '/tmp/beta', title: 'Beta Workspace', sessionIds: ['s2'] }
      ],
      archivedSessionIds: [],
      pinnedSessionIds: [],
      phase: 'ready',
      state: 'idle',
      error: null
    }
  }
}

function setInputValue(win, input, value) {
  const descriptor = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value')
  descriptor.set.call(input, value)
  input.dispatchEvent(new win.Event('input', { bubbles: true }))
}

function composerOcclusionRules(css) {
  const offending = []
  const rule = /([^{}]+)\{([^{}]*)\}/g
  let match
  while ((match = rule.exec(css))) {
    const selector = match[1]
    const body = match[2]
    if (!/(data-composer-(?:seat|card|input|dock)|_composerSeat)/.test(selector)) continue
    if (/(display\s*:\s*none|visibility\s*:\s*hidden|pointer-events\s*:\s*none|(?:^|[;\s])opacity\s*:\s*0(?:\s*[;}]|$)|height\s*:\s*0(?:\s*[;}]|$)|max-height\s*:\s*0(?:\s*[;}]|$))/i.test(body)) {
      offending.push(`${selector.trim()} {${body.trim()}}`)
    }
  }
  return offending
}

function cssRules(css) {
  const rules = []
  const rule = /([^{}]+)\{([^{}]*)\}/g
  let match
  while ((match = rule.exec(css))) {
    rules.push({ selector: match[1].trim(), body: match[2] })
  }
  return rules
}

before(() => {
  assert.equal(catalog.baseline, '0.1.0-rc.6')
  assert.ok(Array.isArray(catalog.faces) && catalog.faces.length > 0)
  assert.ok(catalog.theme.id === THEME_ID)
})

test('bundle exports the client plugin contract', async () => {
  const session = await bootPlugin(faceById(catalog, 'full-rc6'), bundle)
  try {
    assert.equal(session.plugin.THEME_ID, THEME_ID)
    assert.equal(Array.from(session.plugin.inject).join(','), 'theme,slots,locale')
    assert.equal(typeof session.plugin.apply, 'function')
    assert.equal(session.plugin.THEME.tokens[catalog.theme.token], catalog.theme.tokenValue)
  } finally {
    session.dispose()
  }
})

test('package declarations cover the verified Cordis tuple and stay in lockstep with the catalog', async () => {
  const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))
  const lock = JSON.parse(await readFile(resolve(root, 'package-lock.json'), 'utf8'))
  const cordis = pkg.peerDependencies['@deepseek-ai/cordis']
  const branches = cordis.split('||').map((branch) => branch.trim())
  // DSH 0.4.0-alpha.1 resolves Cordis ~4.2.2-alpha.3; node-semver only admits
  // a prerelease when a comparator carries a prerelease on the same tuple.
  assert.ok(
    branches.includes('>=4.2.2-alpha.0 <4.2.3'),
    'the Cordis peer range must keep the explicit 4.2.2-alpha.* tuple'
  )
  assert.equal(lock.packages[''].version, pkg.version)
  assert.deepEqual(lock.packages[''].peerDependencies, pkg.peerDependencies)
  for (const [name, range] of Object.entries(pkg.peerDependencies)) {
    if (name.startsWith('@deepseek-ai/dsh-client-')) {
      assert.equal(range, catalog.peerRange, `${name} must match catalog.peerRange`)
    }
  }
  assert.ok(
    catalog.hosts.some((host) => host.id === catalog.verifiedThrough),
    'verifiedThrough must name a catalog host'
  )
  for (const version of ['0.3.0-rc.5', '0.4.0-alpha.1']) {
    const host = catalog.hosts.find((item) => item.id === version)
    assert.ok(host, `${version} must be a catalog host`)
    assert.equal(host.kind, 'npm')
    assert.equal(host.face, 'full-rc6')
    assert.deepEqual(host.layers, ['l2', 'l3'])
  }
})

test('full-rc6 registers theme, settings, overlay, locale, and markers', async () => {
  await withFace('full-rc6', (session) => {
    const { harness, document } = session
    const themeReg = harness.themeHistory.find((item) => item.op === 'register')
    assert.ok(themeReg)
    assert.equal(themeReg.spec.id, THEME_ID)
    assert.equal(themeReg.spec.colorScheme, 'dark')
    assert.equal(themeReg.spec.tokens[catalog.theme.token], catalog.theme.tokenValue)
    assert.ok(harness.themeHistory.some((item) => item.op === 'setTheme' && item.id === THEME_ID))

    const settings = harness.slot('settings.general.item')
    const overlay = harness.slot('shell.overlay')
    assert.ok(settings, 'settings.general.item must register')
    assert.ok(overlay, 'shell.overlay must register on full face')
    assert.equal(overlay.id, 'ds-hentai-chrome')
    assert.equal(typeof settings.hooks.setEnabled, 'function')
    assert.equal(typeof overlay.hooks.native.listSessions, 'function')

    assert.ok(harness.locale)
    assert.equal(typeof harness.locale.bind('ds-hentai'), 'function')

    assert.ok(document.documentElement.matches(sel('installed')))
    assert.ok(document.body.matches(sel('active')))
    assert.ok(document.querySelector(sel('style')))
    assert.ok(document.body.matches(sel('chipsOn')))
    // The native composer is the only editor: no composer-mode marker remains.
    assert.equal(document.body.getAttribute('data-dsh-exhentai-composer'), null)
    assert.equal(document.body.hasAttribute('data-dsh-exhentai-composer'), false)
    // Native left sidebar is shown by default (was hidden before 0.7.4-dev)
    assert.ok(document.body.matches(sel('sidebarOn')))

    const listed = overlay.hooks.native.listSessions()
    assert.ok(Array.isArray(listed) && listed.some((item) => item.id === 's1'))
  })
})

test('settings master switch restores the previous built-in theme', async () => {
  await withFace('full-rc6', (session) => {
    const settings = session.harness.slot('settings.general.item')
    assert.equal(settings.hooks.getEnabled(), true)
    settings.hooks.setEnabled(false)
    assert.equal(settings.hooks.getEnabled(), false)
    assert.equal(session.document.body.getAttribute('data-dsh-exhentai-active'), null)
    assert.ok(session.harness.themeHistory.some((item) => item.op === 'setTheme' && item.id === 'dark'))
    settings.hooks.setEnabled(true)
    assert.ok(session.document.body.matches(sel('active')))
    const last = session.harness.themeHistory.filter((item) => item.op === 'setTheme').at(-1)
    assert.equal(last.id, THEME_ID)
  })
})

test('no-overlay degrades without throwing and keeps the stable layer', async () => {
  await withFace('no-overlay', (session, face) => {
    assert.equal(face.expectOverlay, false)
    assert.ok(session.harness.slot('settings.general.item'))
    assert.equal(session.harness.slot('shell.overlay'), null)
    assert.ok(session.document.documentElement.matches(sel('installed')))
    assert.ok(session.document.body.matches(sel('active')))
    assert.ok(session.document.querySelector(sel('style')))
    assert.ok(session.harness.themeHistory.some((item) => item.op === 'register'))
  })
})

test('no-locale falls back and still applies the skin', async () => {
  await withFace('no-locale', (session) => {
    assert.equal(session.harness.locale, null)
    assert.ok(session.harness.slot('settings.general.item'))
    assert.ok(session.harness.slot('shell.overlay'))
    assert.ok(session.document.body.matches(sel('active')))
    const t = session.harness.slot('settings.general.item').hooks.t
    assert.equal(typeof t, 'function')
    assert.ok(String(t('skin.enable')).length > 0)
  })
})

test('no-sessions keeps chrome registration and listSessions returns an array', async () => {
  await withFace('no-sessions', (session) => {
    const overlay = session.harness.slot('shell.overlay')
    assert.ok(overlay)
    const rows = overlay.hooks.native.listSessions()
    assert.ok(Array.isArray(rows))
    assert.equal(overlay.hooks.native.startSession(), false)
    // Sending belongs to the native composer; no parallel send bridge is kept.
    assert.equal(overlay.hooks.native.sendPrompt, undefined)
  })
})

test('listSessions reads the current session from main-view retention', async () => {
  await withFace('full-rc6', (session) => {
    const overlay = session.harness.slot('shell.overlay')
    const legacy = overlay.hooks.native.listSessions()
    assert.equal(legacy.find((item) => item.id === 's1')?.selected, true)

    session.harness.sessions.list.getSnapshot = () => ({
      ids: ['s-old', 's-main'],
      byId: {
        's-old': {
          id: 's-old',
          displayTitle: 'Old session',
          running: false,
          blank: false,
          updatedAt: 1,
          retainedBy: {}
        },
        's-main': {
          id: 's-main',
          displayTitle: 'Current session',
          running: false,
          blank: false,
          updatedAt: 2,
          retainedBy: { mainView: 1 }
        }
      },
      phase: 'ready',
      projectionsBySession: {}
    })

    const rows = overlay.hooks.native.listSessions()
    assert.equal(rows.find((item) => item.id === 's-main')?.selected, true)
    assert.equal(rows.find((item) => item.id === 's-old')?.selected, false)
  })
})

test('disposing the fiber removes stylesheet and markers', async () => {
  const session = await bootPlugin(faceById(catalog, 'full-rc6'), bundle)
  assert.ok(session.document.querySelector(sel('style')))
  session.harness.disposeEffects()
  assert.equal(session.document.querySelector(sel('style')), null)
  assert.equal(session.document.documentElement.getAttribute('data-dsh-exhentai-installed'), null)
  assert.equal(session.document.body.getAttribute('data-dsh-exhentai-active'), null)
  session.destroy()
})

test('gallery chrome CSS reserves a desktop titlebar inset', async () => {
  await withFace('full-rc6', (session) => {
    const css = session.document.querySelector(sel('style')).textContent
    assert.match(css, /--ex-desktop-inset/)
    assert.match(css, /dshDesktopWindowsCaptionRow/)
    assert.match(css, /dshDesktopSidebarSurface/)
    assert.match(css, /data-windows-titlebar/)
    assert.match(css, /--dsh-windows-titlebar-height|40px/)
    assert.match(css, /data-platform="darwin"/)
    assert.match(css, /dsh-ex-desktop-drag/)
    assert.match(css, /data-dsh-exhentai-window="advanced"/)
    assert.match(css, /\.dsh-ex-chrome\s*\{[^}]*position:\s*fixed/s)
    assert.match(css, /\.dsh-ex-chrome\s*\{[^}]*top:\s*var\(--ex-desktop-inset/s)
    assert.match(css, /\.dsh-ex-chrome\s*\{[^}]*pointer-events:\s*none\s*!important/s)
    assert.doesNotMatch(css, /\.dsh-ex-chrome\s*\{[^}]*-webkit-app-region:\s*no-drag/s)
    // The nav strip must not subtract itself from the Desktop drag rows.
    assert.doesNotMatch(css, /\.dsh-ex-nb\s*\{[^}]*-webkit-app-region:\s*no-drag/s)
    assert.match(css, /html\[data-platform="darwin"\]\s*\.dsh-ex-nb\s*\{[^}]*-webkit-app-region:\s*drag/s)
    assert.equal(session.document.documentElement.getAttribute('data-dsh-exhentai-desktop'), 'inset-v5')
  })
})

test('overlapping Desktop titlebar sets --ex-desktop-inset and clears on dispose', async () => {
  const world = createPluginWorld(bundle)
  const bar = world.document.createElement('div')
  bar.className = 'dshNativeFrame'
  bar.setAttribute('data-dsh-desktop-frame', 'titlebar')
  bar.getBoundingClientRect = () => ({
    x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 36, width: 800, height: 36,
    toJSON() { return {} }
  })
  world.document.body.appendChild(bar)

  const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win)
  world.plugin.apply(harness.ctx)
  assert.equal(world.document.documentElement.style.getPropertyValue('--ex-desktop-inset'), '36px')
  assert.equal(world.document.documentElement.getAttribute('data-dsh-exhentai-desktop'), 'inset-v5')
  assert.equal(world.document.documentElement.getAttribute('data-dsh-exhentai-window'), 'framed')

  harness.disposeEffects()
  assert.equal(world.document.documentElement.style.getPropertyValue('--ex-desktop-inset'), '')
  assert.equal(world.document.documentElement.getAttribute('data-dsh-exhentai-desktop'), null)
  assert.equal(world.document.documentElement.getAttribute('data-dsh-exhentai-window'), null)
  world.destroy()
})

test('Windows 0.2.x titlebar marker insets by the published caption height', async () => {
  const world = createPluginWorld(bundle)
  world.document.documentElement.setAttribute('data-windows-titlebar', '')
  world.document.documentElement.style.setProperty('--dsh-windows-titlebar-height', '40px')
  const slot = world.document.createElement('div')
  slot.setAttribute('data-shell-overlay', '')
  slot.getBoundingClientRect = () => ({
    x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 800, width: 800, height: 800,
    toJSON() { return {} }
  })
  world.document.body.appendChild(slot)

  const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win)
  world.plugin.apply(harness.ctx)
  assert.equal(world.document.documentElement.style.getPropertyValue('--ex-desktop-inset'), '40px')
  assert.equal(world.document.documentElement.getAttribute('data-dsh-exhentai-window'), 'framed')
  harness.disposeEffects()
  assert.equal(world.document.documentElement.style.getPropertyValue('--ex-desktop-inset'), '')
  assert.equal(world.document.documentElement.getAttribute('data-dsh-exhentai-window'), null)
  world.destroy()
})

test('Windows 0.2.x titlebar without a published height falls back to 40px', async () => {
  const world = createPluginWorld(bundle)
  world.document.documentElement.setAttribute('data-windows-titlebar', '')
  const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win)
  world.plugin.apply(harness.ctx)
  assert.equal(world.document.documentElement.style.getPropertyValue('--ex-desktop-inset'), '40px')
  harness.disposeEffects()
  world.destroy()
})

test('Windows 0.2.x titlebar does not double-inset an overlay already below it', async () => {
  const world = createPluginWorld(bundle)
  world.document.documentElement.setAttribute('data-windows-titlebar', '')
  world.document.documentElement.style.setProperty('--dsh-windows-titlebar-height', '40px')
  const root = world.document.createElement('div')
  root.id = 'root'
  root.style.transform = 'translateZ(0)'
  root.getBoundingClientRect = () => ({
    x: 0, y: 40, top: 40, left: 0, right: 800, bottom: 800, width: 800, height: 760,
    toJSON() { return {} }
  })
  const slot = world.document.createElement('div')
  slot.setAttribute('data-shell-overlay', '')
  slot.getBoundingClientRect = root.getBoundingClientRect
  root.appendChild(slot)
  world.document.body.appendChild(root)

  const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win)
  world.plugin.apply(harness.ctx)
  assert.equal(world.document.documentElement.style.getPropertyValue('--ex-desktop-inset'), '')
  harness.disposeEffects()
  world.destroy()
})

test('macOS Desktop marker leaves the chrome at the window top', async () => {
  const world = createPluginWorld(bundle)
  world.document.documentElement.setAttribute('data-platform', 'darwin')
  const row = world.document.createElement('div')
  row.setAttribute('data-window-drag', '')
  world.document.body.appendChild(row)

  const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win)
  world.plugin.apply(harness.ctx)
  assert.equal(world.document.documentElement.style.getPropertyValue('--ex-desktop-inset'), '')
  assert.equal(world.document.documentElement.getAttribute('data-dsh-exhentai-window'), 'macos')
  harness.disposeEffects()
  assert.equal(world.document.documentElement.getAttribute('data-dsh-exhentai-window'), null)
  world.destroy()
})

test('overlay below the titlebar still insets unless it contains position:fixed', async () => {
  const world = createPluginWorld(bundle)
  const bar = world.document.createElement('div')
  bar.className = 'dshNativeFrame'
  bar.getBoundingClientRect = () => ({
    x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 36, width: 800, height: 36,
    toJSON() { return {} }
  })
  const slot = world.document.createElement('div')
  slot.setAttribute('data-shell-overlay', '')
  slot.getBoundingClientRect = () => ({
    x: 0, y: 36, top: 36, left: 0, right: 800, bottom: 800, width: 800, height: 764,
    toJSON() { return {} }
  })
  world.document.body.appendChild(bar)
  world.document.body.appendChild(slot)

  const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win)
  world.plugin.apply(harness.ctx)
  assert.equal(world.document.documentElement.style.getPropertyValue('--ex-desktop-inset'), '36px')
  harness.disposeEffects()
  world.destroy()
})

test('transformed overlay already below the titlebar does not double-inset', async () => {
  const world = createPluginWorld(bundle)
  const bar = world.document.createElement('div')
  bar.className = 'dshNativeFrame'
  bar.getBoundingClientRect = () => ({
    x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 36, width: 800, height: 36,
    toJSON() { return {} }
  })
  const slot = world.document.createElement('div')
  slot.setAttribute('data-shell-overlay', '')
  slot.style.transform = 'translateY(0px)'
  slot.getBoundingClientRect = () => ({
    x: 0, y: 36, top: 36, left: 0, right: 800, bottom: 800, width: 800, height: 764,
    toJSON() { return {} }
  })
  world.document.body.appendChild(bar)
  world.document.body.appendChild(slot)

  const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win)
  world.plugin.apply(harness.ctx)
  assert.equal(world.document.documentElement.style.getPropertyValue('--ex-desktop-inset'), '')
  harness.disposeEffects()
  world.destroy()
})

test('shifted #root below the titlebar still insets unless it contains position:fixed', async () => {
  const world = createPluginWorld(bundle)
  const bar = world.document.createElement('div')
  bar.className = 'dshNativeFrame'
  bar.getBoundingClientRect = () => ({
    x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 36, width: 800, height: 36,
    toJSON() { return {} }
  })
  const root = world.document.createElement('div')
  root.id = 'root'
  root.getBoundingClientRect = () => ({
    x: 0, y: 36, top: 36, left: 0, right: 800, bottom: 800, width: 800, height: 764,
    toJSON() { return {} }
  })
  world.document.body.appendChild(bar)
  world.document.body.appendChild(root)

  const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win)
  world.plugin.apply(harness.ctx)
  assert.equal(world.document.documentElement.style.getPropertyValue('--ex-desktop-inset'), '36px')
  harness.disposeEffects()
  world.destroy()
})

test('transformed #root that contains the overlay does not double-inset', async () => {
  const world = createPluginWorld(bundle)
  const bar = world.document.createElement('div')
  bar.className = 'dshNativeFrame'
  bar.getBoundingClientRect = () => ({
    x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 36, width: 800, height: 36,
    toJSON() { return {} }
  })
  const root = world.document.createElement('div')
  root.id = 'root'
  root.style.transform = 'translateZ(0)'
  root.getBoundingClientRect = () => ({
    x: 0, y: 36, top: 36, left: 0, right: 800, bottom: 800, width: 800, height: 764,
    toJSON() { return {} }
  })
  const slot = world.document.createElement('div')
  slot.setAttribute('data-shell-overlay', '')
  slot.getBoundingClientRect = () => ({
    x: 0, y: 36, top: 36, left: 0, right: 800, bottom: 800, width: 800, height: 764,
    toJSON() { return {} }
  })
  root.appendChild(slot)
  world.document.body.appendChild(bar)
  world.document.body.appendChild(root)

  const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win)
  world.plugin.apply(harness.ctx)
  assert.equal(world.document.documentElement.style.getPropertyValue('--ex-desktop-inset'), '')
  harness.disposeEffects()
  world.destroy()
})

test('advanced overlay covering the caption still insets when content viewport is below', async () => {
  const world = createPluginWorld(bundle)
  const bar = world.document.createElement('div')
  bar.className = 'dshDesktopWindowsCaptionRow'
  bar.getBoundingClientRect = () => ({
    x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 32, width: 800, height: 32,
    toJSON() { return {} }
  })
  const viewport = world.document.createElement('div')
  viewport.setAttribute('data-dsh-desktop-content-viewport', '')
  viewport.getBoundingClientRect = () => ({
    x: 0, y: 32, top: 32, left: 0, right: 800, bottom: 800, width: 800, height: 768,
    toJSON() { return {} }
  })
  const slot = world.document.createElement('div')
  slot.className = 'dshDesktopOverlay'
  slot.getBoundingClientRect = () => ({
    x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 800, width: 800, height: 800,
    toJSON() { return {} }
  })
  world.document.body.appendChild(bar)
  world.document.body.appendChild(viewport)
  world.document.body.appendChild(slot)

  const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win)
  world.plugin.apply(harness.ctx)
  assert.equal(world.document.documentElement.style.getPropertyValue('--ex-desktop-inset'), '32px')
  assert.equal(world.document.documentElement.getAttribute('data-dsh-exhentai-window'), 'advanced')
  harness.disposeEffects()
  world.destroy()
})

test('advanced still insets when #root is shifted below the caption', async () => {
  const world = createPluginWorld(bundle)
  const bar = world.document.createElement('div')
  bar.className = 'dshDesktopWindowsCaptionRow'
  bar.getBoundingClientRect = () => ({
    x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 32, width: 800, height: 32,
    toJSON() { return {} }
  })
  const root = world.document.createElement('div')
  root.id = 'root'
  root.getBoundingClientRect = () => ({
    x: 0, y: 32, top: 32, left: 0, right: 800, bottom: 800, width: 800, height: 768,
    toJSON() { return {} }
  })
  const slot = world.document.createElement('div')
  slot.className = 'dshDesktopOverlay'
  slot.getBoundingClientRect = () => ({
    x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 800, width: 800, height: 800,
    toJSON() { return {} }
  })
  world.document.body.appendChild(bar)
  world.document.body.appendChild(root)
  world.document.body.appendChild(slot)

  const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win)
  world.plugin.apply(harness.ctx)
  assert.equal(world.document.documentElement.style.getPropertyValue('--ex-desktop-inset'), '32px')
  assert.equal(world.document.documentElement.getAttribute('data-dsh-exhentai-window'), 'advanced')
  harness.disposeEffects()
  world.destroy()
})

test('gallery selection prefers the native uiWorkspace navigation entry', async () => {
  await withFace('full-rc6', (session) => {
    const overlay = session.harness.slot('shell.overlay')
    // A throwing hook must never be called from the click path again: the old
    // implementation called props.useSessions() in the handler and swallowed
    // the resulting invalid-hook-call error.
    const props = { useSessions() { throw new Error('hook called outside render') } }
    const result = overlay.hooks.native.selectSession({ id: 's1', title: 'Hello session' }, props)
    assert.equal(result, true)
    assert.deepEqual(session.harness.uiWorkspace.openCalls, ['s1'])
  })
})

test('gallery selection keeps older hosts working through the sessions service', async () => {
  const world = createPluginWorld(bundle)
  const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win, { uiWorkspace: false })
  const selected = []
  harness.sessions.select = (id) => selected.push(id)
  world.plugin.apply(harness.ctx)
  const overlay = harness.slot('shell.overlay')
  assert.equal(overlay.hooks.native.selectSession({ id: 's1' }), true)
  assert.deepEqual(selected, ['s1'])
  harness.disposeEffects()
  world.destroy()
})

test('gallery selection expands a collapsed workspace and clicks the data-row-key row', async () => {
  const world = createPluginWorld(bundle)
  const root = world.document.createElement('div')
  root.id = 'root'
  const workspaceRow = world.document.createElement('div')
  workspaceRow.setAttribute('data-row-key', 'workspace:w1')
  workspaceRow.setAttribute('aria-expanded', 'false')
  const clicks = []
  workspaceRow.addEventListener('click', () => {
    workspaceRow.setAttribute('aria-expanded', 'true')
    const row = world.document.createElement('div')
    row.className = 'hZ_sessionRow'
    row.setAttribute('data-row-key', 'session:s1')
    row.addEventListener('click', () => clicks.push('s1'))
    root.appendChild(row)
  })
  root.appendChild(workspaceRow)
  world.document.body.appendChild(root)

  const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win, { uiWorkspace: false })
  delete harness.sessions.select
  delete harness.sessions.setCurrent
  delete harness.sessions.open
  world.plugin.apply(harness.ctx)
  const overlay = harness.slot('shell.overlay')
  const pending = overlay.hooks.native.selectSession({ id: 's1', title: 'Hello session' })
  assert.ok(pending && typeof pending.then === 'function', 'collapsed-workspace fallback is asynchronous')
  assert.equal(await pending, true)
  assert.equal(workspaceRow.getAttribute('aria-expanded'), 'true')
  assert.deepEqual(clicks, ['s1'])
  harness.disposeEffects()
  world.destroy()
})

test('gallery selection reports failure when no native row can be found', async () => {
  const world = createPluginWorld(bundle)
  const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win, { uiWorkspace: false })
  delete harness.sessions.select
  delete harness.sessions.setCurrent
  delete harness.sessions.open
  world.plugin.apply(harness.ctx)
  const overlay = harness.slot('shell.overlay')
  assert.equal(overlay.hooks.native.selectSession({ id: 'missing', title: 'Nowhere' }), false)
  harness.disposeEffects()
  world.destroy()
})

test('parallel send and attachment bridges are removed with the skin composer', async () => {
  await withFace('full-rc6', (session) => {
    const overlay = session.harness.slot('shell.overlay')
    const native = overlay.hooks.native
    const removed = [
      'sendPrompt', 'sendPlain', 'runCommand', 'attachFiles', 'listDraftFiles',
      'readDraftImages', 'removeDraftImage', 'listReferences', 'listCommands',
      'listSkills', 'listPlugins', 'clickVoiceInput', 'listHostUtilities',
      'readQueue', 'subscribeQueue', 'updateQueue', 'isRunning', 'stopGeneration',
      'openSessionLog', 'openSearch', 'openCommands', 'openModelPicker',
      'openWorkspace', 'openRightPane', 'hostHasRightPane'
    ]
    for (const name of removed) {
      assert.equal(native[name], undefined, `${name} must not be exposed by the native bridge`)
    }
    const kept = [
      'readConnection', 'selectSession', 'openSession', 'startSession',
      'openSettings', 'closeSettings', 'listSessions', 'listWorkspaces',
      'listModels', 'selectModel', 'readPermissions', 'setPermission',
      'readPreset', 'listPresets', 'selectPreset', 'readSessionStats',
      'renameSession', 'forkSession', 'archiveSession', 'listLocales',
      'readLocale', 'setLocale', 'openConfigFile'
    ]
    for (const name of kept) {
      assert.equal(typeof native[name], 'function', `${name} must remain available`)
    }
    // `openSession` is the documented alias of `selectSession`, and selection
    // accepts a bare session id as well as a session row.
    assert.equal(native.openSession('s1'), true)
    assert.deepEqual(plain(session.harness.uiWorkspace.openCalls), ['s1'])
  })
})

test('native composer is the only editor: no skin dock, composer setting, or send bridge', async () => {
  await withMountedOverlay('full-rc6', async (session, ui) => {
    const { document, harness } = session
    const overlay = harness.slot('shell.overlay')
    assert.equal(overlay.hooks.native.sendPrompt, undefined)
    assert.equal(overlay.hooks.native.sendPlain, undefined)
    const settings = harness.slot('settings.general.item')
    assert.equal(settings.hooks.getComposerMode, undefined)
    assert.equal(settings.hooks.setComposerMode, undefined)
    assert.equal(settings.hooks.subscribeComposerMode, undefined)
    assert.equal(document.body.getAttribute('data-dsh-exhentai-composer'), null)
    assert.equal(document.querySelector('.dsh-ex-composer'), null)
    // The settings pane keeps the gallery/sidebar/right-sidebar controls but
    // no longer offers a composer mode choice.
    await ui.click(navButton(document, 'Settings'))
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'settings')
    const pane = document.querySelector('.dsh-ex-index')
    assert.ok(pane, 'settings pane must render')
    assert.equal(document.querySelector('input[name="dsh-ex-composer"]'), null)
    assert.doesNotMatch(pane.textContent, /Composer|对话输入框|Skin composer|Native composer/)
  })
})

test('legacy ds-hentai:composer preference is ignored', async () => {
  for (const value of ['skin', 'native']) {
    const world = createPluginWorld(bundle)
    world.win.localStorage.setItem('ds-hentai:composer', value)
    const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win)
    world.plugin.apply(harness.ctx)
    try {
      assert.ok(world.document.body.matches(sel('active')))
      assert.equal(world.document.body.getAttribute('data-dsh-exhentai-composer'), null)
      assert.equal(world.document.body.hasAttribute('data-dsh-exhentai-composer'), false)
      const css = world.document.querySelector(sel('style')).textContent
      assert.doesNotMatch(css, /data-dsh-exhentai-composer/)
      assert.doesNotMatch(css, /\.dsh-ex-composer(?![-\w])/)
    } finally {
      harness.disposeEffects()
      world.destroy()
    }
  }
})

test('native composer slot stays mounted and unobstructed by the skin', async () => {
  const world = createPluginWorld(bundle)
  const { document } = world
  const seat = document.createElement('div')
  seat.setAttribute('data-composer-seat', '')
  const card = document.createElement('div')
  card.setAttribute('data-composer-card', '')
  const input = document.createElement('textarea')
  input.setAttribute('data-composer-input', '')
  const dock = document.createElement('div')
  dock.setAttribute('data-composer-dock', '')
  card.appendChild(input)
  seat.appendChild(card)
  document.body.appendChild(seat)
  document.body.appendChild(dock)

  const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win)
  world.plugin.apply(harness.ctx)
  const session = { harness, document, win: world.win }
  let ui = null
  try {
    const css = document.querySelector(sel('style')).textContent
    assert.deepEqual(composerOcclusionRules(css), [])
    assert.match(css, /\.dsh-ex-chrome\s*\{[^}]*pointer-events:\s*none\s*!important/s)
    assert.equal(document.querySelector(sel('composerSeat')), seat)
    assert.equal(document.querySelector(sel('composerCard')), card)
    assert.equal(document.querySelector(sel('composerInput')), input)
    assert.equal(document.querySelector(sel('composerDock')), dock)
    assert.equal(seat.isConnected, true)
    assert.equal(card.isConnected, true)
    assert.equal(input.isConnected, true)
    assert.equal(dock.isConnected, true)

    ui = await mountOverlay(session)
    assert.equal(document.querySelector(sel('composerSeat')), seat)
    assert.equal(document.querySelector(sel('composerCard')), card)
    assert.equal(document.querySelector(sel('composerInput')), input)
    assert.equal(document.querySelector(sel('composerDock')), dock)
    assert.equal(seat.isConnected, true)
    assert.equal(seat.closest('.dsh-ex-chrome'), null)
    assert.equal(document.querySelector('.dsh-ex-composer'), null)
  } finally {
    if (ui) await ui.unmount()
    harness.disposeEffects()
    world.destroy()
  }
})

test('native sidebar is skinned by default and keeps an explicit preference', async () => {
  await withFace('full-rc6', (session) => {
    const { document, harness } = session
    assert.ok(document.body.matches(sel('sidebarOn')))
    assert.equal(document.body.matches(sel('sidebarOff')), false)
    const css = document.querySelector(sel('style')).textContent
    // The default sidebar is skinned, and the gallery view remains full width
    // by hiding the native sidebar column on non-session surfaces.
    assert.match(css, /_sidebarCol/)
    assert.match(css, /:not\(\[data-dsh-exhentai-view="session"\]\)/)
    const settings = harness.slot('settings.general.item')
    assert.equal(settings.hooks.getNativeSidebar(), true)
    settings.hooks.setNativeSidebar(false)
    assert.ok(document.body.matches(sel('sidebarOff')))
    assert.equal(session.win.localStorage.getItem('ds-hentai:native-sidebar'), 'off')
    settings.hooks.setNativeSidebar(true)
    assert.ok(document.body.matches(sel('sidebarOn')))
    assert.equal(session.win.localStorage.getItem('ds-hentai:native-sidebar'), 'on')
  })

  // An explicit off preference survives boot instead of snapping back to on.
  await withWorld('full-rc6', { storage: { 'ds-hentai:native-sidebar': 'off' } }, ({ document, harness }) => {
    assert.ok(document.body.matches(sel('sidebarOff')))
    assert.equal(document.body.matches(sel('sidebarOn')), false)
    assert.equal(harness.slot('settings.general.item').hooks.getNativeSidebar(), false)
  })
  await withWorld('full-rc6', { storage: { 'ds-hentai:native-sidebar': 'on' } }, ({ document, harness }) => {
    assert.ok(document.body.matches(sel('sidebarOn')))
    assert.equal(harness.slot('settings.general.item').hooks.getNativeSidebar(), true)
  })
})

test('nav-review CSS isolation: sidebar off, narrow overlay, host dialogs, workspace empty', async () => {
  await withFace('full-rc6', (session) => {
    const css = session.document.querySelector(sel('style')).textContent
    const rules = cssRules(css)

    // 1) sidebar=off hides only the left column. The right sidebar column is
    // hidden only on non-session surfaces; session+off spans the centre over
    // the hidden left track instead of squeezing the frame to `0 1fr 0`.
    const offRightbar = rules.filter((rule) =>
      rule.selector.includes('[data-dsh-exhentai-sidebar="off"]')
      && /(_rightbarCol|\[data-rightbar-col\])/.test(rule.selector))
    for (const rule of offRightbar) {
      assert.ok(
        rule.selector.includes(':not([data-dsh-exhentai-view="session"])'),
        `sidebar=off must not hide the rightbar on the session surface: ${rule.selector}`
      )
    }
    assert.ok(
      rules.some((rule) =>
        rule.selector.includes(':not([data-dsh-exhentai-view="session"])')
        && /(_rightbarCol|\[data-rightbar-col\])/.test(rule.selector)),
      'non-session gallery still hides the rightbar column'
    )
    assert.ok(
      rules.some((rule) =>
        rule.selector.includes('[data-dsh-exhentai-view="session"][data-dsh-exhentai-sidebar="off"]')
        && rule.selector.includes('_centerCol')
        && /grid-column:\s*1\s*\/\s*3/.test(rule.body)),
      'session+off spans the centre column over the hidden left track'
    )
    const offFrame = rules.filter((rule) =>
      rule.selector.includes('[data-dsh-exhentai-sidebar="off"]')
      && /(_frame|DesktopFrame)/.test(rule.selector))
    assert.deepEqual(
      offFrame.map((rule) => rule.selector),
      [],
      'session+off must not compress the frame grid to 0 1fr 0'
    )

    // 2) The narrow sidebar drawer mask/opener belong to the left sidebar and
    // are hidden only when that sidebar is hidden.
    const maskRules = rules.filter((rule) => /(data-sidebar-mask|data-sidebar-opener)/.test(rule.selector))
    assert.ok(maskRules.length > 0, 'narrow sidebar mask/opener rules must exist')
    for (const rule of maskRules) {
      assert.ok(
        rule.selector.includes(':is(:not([data-dsh-exhentai-view="session"]), [data-dsh-exhentai-sidebar="off"])'),
        `mask/opener hidden only with a hidden left sidebar: ${rule.selector}`
      )
      assert.match(rule.body, /display:\s*none/)
      assert.match(rule.body, /pointer-events:\s*none/)
    }

    // 3) Dialog skinning is limited to the host settings modal and legacy
    // non-drawer sidebar dialogs; the sidebar drawer (`data-shortcut-modal=
    // "sidebar"`) and third-party dialogs are never matched generically.
    const dialogRules = rules.filter((rule) => rule.selector.includes('[role="dialog"]'))
    assert.ok(dialogRules.length > 0, 'host settings dialog rules must exist')
    for (const rule of dialogRules) {
      const allowed = rule.selector.includes('[data-shortcut-modal="settings"]')
        || (rule.selector.includes('[class*="_sidebarCol"]') && rule.selector.includes(':not([data-shortcut-modal="sidebar"])'))
      assert.ok(allowed, `dialog skin must not target generic/third-party dialogs: ${rule.selector}`)
      if (rule.selector.includes('data-shortcut-modal="sidebar"')) {
        assert.ok(
          rule.selector.includes(':not([data-shortcut-modal="sidebar"])'),
          `sidebar drawer must stay excluded from dialog skinning: ${rule.selector}`
        )
      }
    }
    assert.doesNotMatch(css, /body\[data-dsh-exhentai-active="true"\]\s*\[role="dialog"\]/)

    // 4) The empty-workspace state is keyed only by the data attribute.
    assert.match(css, /\[data-dsh-exhentai-workspace-empty\]/)
    assert.doesNotMatch(css, /\.dsh-ex-workspaces-empty/)
  })
})

test('cold-start theme switch without a settings refresh yields immediately', async () => {
  const session = await bootPlugin(faceById(catalog, 'full-rc6'), bundle)
  try {
    const { harness, document, win } = session
    assert.ok(document.body.matches(sel('active')))
    // Cold start with no host settings snapshot/revision refresh: even an
    // event matching the durable built-in preference is an external switch.
    // There is no evidence-less boot timer that retries the skin.
    const before = harness.themeHistory.filter((item) => item.op === 'setTheme').length
    harness.theme.setTheme('dark')
    await delay(80)
    const after = harness.themeHistory.filter((item) => item.op === 'setTheme')
    assert.equal(after.length, before + 1, 'plugin must not call setTheme after an external switch')
    assert.equal(after.at(-1).id, 'dark')
    assert.equal(harness.theme.getTheme().active.id, 'dark')
    assert.equal(document.body.getAttribute('data-dsh-exhentai-active'), null)
    assert.equal(document.body.matches(sel('inactiveBody')), true)
    assert.equal(harness.slot('settings.general.item').hooks.getEnabled(), false)
    assert.equal(win.localStorage.getItem('ds-hentai:enabled'), 'off')
    assert.equal(win.localStorage.getItem('ds-hentai:previous-theme'), 'dark')
  } finally {
    session.dispose()
  }
})

test('external theme switch without matching host evidence is never reclaimed', async () => {
  // Host durable preference is `system`, so a built-in `light` event is a
  // deliberate external switch, not a late adoption.
  await withWorld('full-rc6', {
    storage: { 'ds-hentai:enabled': 'on' },
    mock: { configForms: { status: 'ready', preference: 'system' } }
  }, async ({ harness, document, win }) => {
    harness.theme.setTheme('light')
    await delay(40)
    const ids = harness.themeHistory.filter((item) => item.op === 'setTheme').map((item) => item.id)
    assert.equal(ids.filter((id) => id === THEME_ID).length, 1, 'only the boot switch to the skin')
    assert.equal(ids.at(-1), 'light')
    assert.equal(document.body.getAttribute('data-dsh-exhentai-active'), null)
    assert.equal(win.localStorage.getItem('ds-hentai:enabled'), 'off')
  })

  // Older hosts with neither configForms nor settingsScope have no adoption
  // evidence: an external built-in switch immediately wins.
  await withWorld('full-rc6', {
    storage: { 'ds-hentai:enabled': 'on' },
    mock: { configForms: false }
  }, async ({ harness, document, win }) => {
    harness.theme.setTheme('dark')
    await delay(40)
    const ids = harness.themeHistory.filter((item) => item.op === 'setTheme').map((item) => item.id)
    assert.equal(ids.filter((id) => id === THEME_ID).length, 1, 'only the boot switch to the skin')
    assert.equal(ids.at(-1), 'dark')
    assert.equal(document.body.getAttribute('data-dsh-exhentai-active'), null)
    assert.equal(win.localStorage.getItem('ds-hentai:enabled'), 'off')
  })
})

test('host settings refresh re-adopts the unchanged durable preference', async () => {
  const session = await bootPlugin(faceById(catalog, 'full-rc6'), bundle)
  try {
    const { harness, document, win } = session
    assert.ok(document.body.matches(sel('active')))
    // A settings write elsewhere on the Host triggers ThemeRuntime.adopt(),
    // re-emitting the durable preference together with a refreshed settings
    // snapshot/revision. That is adoption, not a deliberate external switch.
    harness.configForms.setPreference('dark')
    harness.theme.setTheme('dark')
    await delay(80)
    const afterAdopt = harness.themeHistory.filter((item) => item.op === 'setTheme').map((item) => item.id)
    assert.equal(afterAdopt.at(-1), THEME_ID)
    assert.ok(document.body.matches(sel('active')))
    assert.equal(win.localStorage.getItem('ds-hentai:enabled'), 'on')

    // The same matching built-in event with no settings snapshot/revision
    // change is a deliberate external switch and wins.
    const before = harness.themeHistory.filter((item) => item.op === 'setTheme').length
    harness.theme.setTheme('dark')
    await delay(80)
    const after = harness.themeHistory.filter((item) => item.op === 'setTheme')
    assert.equal(after.length, before + 1)
    assert.equal(after.at(-1).id, 'dark')
    assert.equal(document.body.getAttribute('data-dsh-exhentai-active'), null)
    assert.equal(win.localStorage.getItem('ds-hentai:enabled'), 'off')
  } finally {
    session.dispose()
  }
})

test('changed host durable preference during boot is an external switch', async () => {
  await withWorld('full-rc6', {
    storage: { 'ds-hentai:enabled': 'on' },
    mock: { preference: 'system', configForms: { status: 'ready', preference: 'system' } }
  }, async ({ harness, document, win }) => {
    assert.ok(document.body.matches(sel('active')))
    assert.equal(harness.theme.getTheme().active.id, THEME_ID)
    // A settings write changes the durable preference (system -> light) and
    // the Host re-emits it during the boot window. Even though the snapshot
    // and revision changed, the durable preference changed too: it is a
    // deliberate external switch, not an unrelated Host adopt.
    harness.configForms.setPreference('light')
    harness.theme.setTheme('light')
    await delay(80)
    const ids = harness.themeHistory.filter((item) => item.op === 'setTheme').map((item) => item.id)
    assert.equal(ids.at(-1), 'light')
    assert.equal(ids.filter((id) => id === THEME_ID).length, 1, 'skin must not retry after the durable preference changed')
    assert.equal(harness.theme.getTheme().active.id, 'light')
    assert.equal(document.body.getAttribute('data-dsh-exhentai-active'), null)
    assert.equal(win.localStorage.getItem('ds-hentai:enabled'), 'off')
  })
})

test('settings refresh with an unchanged durable preference is adopted at any time', async () => {
  await withWorld('full-rc6', {
    storage: { 'ds-hentai:enabled': 'on' },
    mock: { preference: 'system', configForms: { status: 'ready', preference: 'system' } }
  }, async ({ harness, document, win }) => {
    assert.ok(document.body.matches(sel('active')))
    // Unrelated settings write: the snapshot/revision refresh while the
    // durable preference stays `system`; the Host re-emits `system`. The skin
    // adopts it and restores itself without any boot timer.
    harness.configForms.set({ value: { preference: 'system' } })
    harness.theme.setTheme('system')
    await delay(80)
    const ids = harness.themeHistory.filter((item) => item.op === 'setTheme').map((item) => item.id)
    assert.equal(ids.at(-1), THEME_ID)
    assert.ok(document.body.matches(sel('active')))
    assert.equal(win.localStorage.getItem('ds-hentai:enabled'), 'on')
  })
})

test('durable third-party preference adopts only with a refresh; active switches yield', async () => {
  const registerThirdParty = (harness) => {
    harness.theme.register({ id: 'third-party', colorScheme: 'dark', tokens: {} })
  }

  // The durable preference is already third-party and a settings refresh
  // re-emits it unchanged: that is host synchronization, so the enabled skin
  // restores itself.
  await withWorld('full-rc6', {
    storage: { 'ds-hentai:enabled': 'on' },
    mock: { preference: 'dark', configForms: { status: 'ready', preference: 'third-party' } },
    beforeApply: registerThirdParty
  }, async ({ harness, document, win }) => {
    assert.equal(harness.theme.getTheme().active.id, THEME_ID)
    harness.configForms.set({ value: { preference: 'third-party' } })
    harness.theme.setTheme('third-party')
    await delay(80)
    const ids = harness.themeHistory.filter((item) => item.op === 'setTheme').map((item) => item.id)
    assert.equal(ids.at(-1), THEME_ID)
    assert.ok(document.body.matches(sel('active')))
    assert.equal(win.localStorage.getItem('ds-hentai:enabled'), 'on')
  })

  // The same durable third-party preference without a settings refresh is an
  // external switch and wins.
  await withWorld('full-rc6', {
    storage: { 'ds-hentai:enabled': 'on' },
    mock: { preference: 'dark', configForms: { status: 'ready', preference: 'third-party' } },
    beforeApply: registerThirdParty
  }, async ({ harness, document, win }) => {
    assert.equal(harness.theme.getTheme().active.id, THEME_ID)
    harness.theme.setTheme('third-party')
    await delay(80)
    const ids = harness.themeHistory.filter((item) => item.op === 'setTheme').map((item) => item.id)
    assert.equal(ids.filter((id) => id === THEME_ID).length, 1)
    assert.equal(ids.at(-1), 'third-party')
    assert.equal(document.body.getAttribute('data-dsh-exhentai-active'), null)
    assert.equal(win.localStorage.getItem('ds-hentai:enabled'), 'off')
  })

  // An active switch to a third-party theme also changes the durable
  // preference, so it yields even when the snapshot/revision refreshed.
  await withWorld('full-rc6', {
    storage: { 'ds-hentai:enabled': 'on' },
    mock: { preference: 'dark', configForms: { status: 'ready', preference: 'dark' } },
    beforeApply: registerThirdParty
  }, async ({ harness, document, win }) => {
    assert.equal(harness.theme.getTheme().active.id, THEME_ID)
    harness.configForms.setPreference('third-party')
    harness.theme.setTheme('third-party')
    await delay(80)
    const ids = harness.themeHistory.filter((item) => item.op === 'setTheme').map((item) => item.id)
    assert.equal(ids.filter((id) => id === THEME_ID).length, 1)
    assert.equal(ids.at(-1), 'third-party')
    assert.equal(document.body.getAttribute('data-dsh-exhentai-active'), null)
    assert.equal(win.localStorage.getItem('ds-hentai:enabled'), 'off')
  })
})

test('quick disable and re-enable treats the host write echo as skin sync', async () => {
  await withWorld('full-rc6', {
    storage: { 'ds-hentai:enabled': 'on' },
    mock: { preference: 'dark', configForms: { status: 'ready', preference: 'dark' } }
  }, async ({ harness, document, win }) => {
    const overlay = harness.slot('shell.overlay')
    const settings = harness.slot('settings.general.item')
    assert.equal(harness.theme.getTheme().active.id, THEME_ID)
    // Pick an appearance while enabled, then disable and quickly re-enable
    // before the Host's asynchronous write echo lands.
    overlay.hooks.setAppearance('light')
    settings.hooks.setEnabled(false)
    assert.equal(document.body.getAttribute('data-dsh-exhentai-active'), null)
    settings.hooks.setEnabled(true)
    assert.ok(document.body.matches(sel('active')))
    // Host echo of the skin's own built-in write: durable preference moves to
    // `light` and the event re-emits `light` with a refreshed snapshot. It is
    // our own write, not an external Appearance change.
    harness.configForms.setPreference('light')
    harness.theme.setTheme('light')
    await delay(80)
    const ids = harness.themeHistory.filter((item) => item.op === 'setTheme').map((item) => item.id)
    assert.equal(ids.at(-1), THEME_ID)
    assert.ok(document.body.matches(sel('active')))
    assert.equal(win.localStorage.getItem('ds-hentai:enabled'), 'on')
  })
})

test('full-width gallery keeps search, pagination, scrolling, and returns to the current session', async () => {
  const entries = Array.from({ length: 30 }, (_, index) => ({
    id: `s${index + 1}`,
    title: `Session ${String(index + 1).padStart(2, '0')}`,
    tags: ['chat'],
    updatedAt: 30 - index
  }))
  const snapshot = sessionSnapshot(entries, 's1')
  await withMountedOverlay('full-rc6', async (session, ui) => {
    const { document, win } = session
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'session')
    await ui.click(navButton(document, 'Front Page'))
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'index')
    const css = document.querySelector(sel('style')).textContent
    // Full-width gallery: non-session surfaces hide the native sidebar column.
    assert.match(css, /:not\(\[data-dsh-exhentai-view="session"\]\)/)
    const search = document.querySelector('input[aria-label="Search sessions"]')
    assert.ok(search, 'gallery search input must remain')
    const pane = document.querySelector('.dsh-ex-index')
    assert.ok(pane, 'gallery index pane must render')
    assert.match(css, /\.dsh-ex-index\s*\{[^}]*overflow:\s*(auto|scroll)/s)
    const rows = () => [...document.querySelectorAll('.dsh-ex-itg tbody tr')]
    assert.equal(rows().length, 25)
    assert.match(pane.textContent, /1 \/ 2/)
    const next = [...pane.querySelectorAll('button')].find((node) => /^Next/.test(node.textContent.trim()))
    assert.ok(next && !next.disabled)
    await ui.click(next)
    assert.equal(rows().length, 5)
    assert.match(pane.textContent, /2 \/ 2/)
    // Search narrows the gallery rows.
    await ui.act(async () => {
      setInputValue(win, search, 'Session 30')
    })
    assert.equal(rows().length, 1)
    assert.match(rows()[0].textContent, /Session 30/)
    // Return to the current session from the gallery.
    const back = document.querySelector(sel('currentSession'))
    assert.ok(back, 'current-session return control must be offered when a session is selected')
    await ui.click(back)
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'session')
    assert.equal(document.querySelector('.dsh-ex-index'), null)
  }, { prepare: (session) => session.harness.setSessions(snapshot) })
})

test('Front Page preserves gallery page and scroll when returning from a session', async () => {
  const entries = Array.from({ length: 30 }, (_, index) => ({
    id: `s${index + 1}`,
    title: `Session ${String(index + 1).padStart(2, '0')}`,
    tags: ['chat'],
    updatedAt: 30 - index
  }))
  const snapshot = sessionSnapshot(entries, 's1')
  await withMountedOverlay('full-rc6', async (session, ui) => {
    const { document, win } = session
    await ui.click(navButton(document, 'Front Page'))
    const pane = document.querySelector('.dsh-ex-index')
    assert.ok(pane)
    const next = [...pane.querySelectorAll('button')].find((node) => /^Next/.test(node.textContent.trim()))
    assert.ok(next)
    await ui.click(next)
    assert.match(pane.textContent, /2 \/ 2/)
    await ui.act(async () => {
      pane.scrollTop = 137
      pane.dispatchEvent(new win.Event('scroll'))
    })
    // Leave the gallery for the conversation, then return through Front Page.
    const back = document.querySelector(sel('currentSession'))
    assert.ok(back)
    await ui.click(back)
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'session')
    await ui.click(navButton(document, 'Front Page'))
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'index')
    const restored = document.querySelector('.dsh-ex-index')
    assert.ok(restored)
    assert.match(restored.textContent, /2 \/ 2/)
    assert.equal(restored.scrollTop, 137)
    assert.equal([...document.querySelectorAll('.dsh-ex-itg tbody tr')].length, 5)
  }, { prepare: (session) => session.harness.setSessions(snapshot) })
})

test('Front Page from the gallery or settings resets filters, page, and scroll', async () => {
  const entries = Array.from({ length: 30 }, (_, index) => ({
    id: `s${index + 1}`,
    title: `Session ${String(index + 1).padStart(2, '0')}`,
    tags: ['chat'],
    updatedAt: 30 - index
  }))
  const sessions = sessionSnapshot(entries, 's1')
  const workspaces = {
    items: [
      { workspaceId: 'w1', path: '/tmp/alpha', title: 'Alpha Workspace', sessionIds: entries.map((entry) => entry.id) },
      { workspaceId: 'w2', path: '/tmp/beta', title: 'Beta Workspace', sessionIds: [] }
    ],
    archivedSessionIds: [],
    pinnedSessionIds: [],
    phase: 'ready',
    state: 'idle',
    error: null
  }
  await withMountedOverlay('full-rc6', async (session, ui) => {
    const { document, win } = session
    const search = () => document.querySelector('input[aria-label="Search sessions"]')
    const setGalleryState = async () => {
      await ui.act(async () => {
        setInputValue(win, search(), 'Session')
      })
      await ui.click(navButton(document, 'Workspaces'))
      const alpha = [...document.querySelectorAll(sel('workspaceFilter'))]
        .find((node) => node.getAttribute('data-dsh-exhentai-workspace') === 'w1')
      assert.ok(alpha)
      await ui.click(alpha)
      const pane = document.querySelector('.dsh-ex-index')
      assert.ok(pane)
      const next = [...pane.querySelectorAll('button')].find((node) => /^Next/.test(node.textContent.trim()))
      assert.ok(next)
      await ui.click(next)
      assert.match(pane.textContent, /2 \/ 2/)
      await ui.act(async () => {
        pane.scrollTop = 137
        pane.dispatchEvent(new win.Event('scroll'))
      })
    }
    const assertReset = () => {
      assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'index')
      const pane = document.querySelector('.dsh-ex-index')
      assert.ok(pane)
      assert.equal(pane.getAttribute('data-filter'), 'all')
      const all = [...document.querySelectorAll(sel('workspaceFilter'))]
        .find((node) => node.getAttribute('data-dsh-exhentai-workspace') === 'all')
      assert.ok(all)
      assert.equal(all.getAttribute('aria-pressed'), 'true')
      assert.equal(search().value, '')
      assert.match(pane.textContent, /1 \/ 2/)
      assert.equal(pane.scrollTop, 0)
      assert.equal([...document.querySelectorAll('.dsh-ex-itg tbody tr')].length, 25)
    }

    await ui.click(navButton(document, 'Front Page'))
    await setGalleryState()
    // Clicking Front Page while already in the gallery is an explicit reset.
    await ui.click(navButton(document, 'Front Page'))
    assertReset()

    await setGalleryState()
    // Clicking Front Page from Settings is also an explicit reset.
    await ui.click(navButton(document, 'Settings'))
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'settings')
    await ui.click(navButton(document, 'Front Page'))
    assertReset()
  }, {
    prepare: (session) => {
      session.harness.setSessions(sessions)
      session.harness.setWorkspaces(workspaces)
    }
  })
})

test('gallery omits the return-to-session control when no session is current', async () => {
  const snapshot = sessionSnapshot([{ id: 's1', title: 'Idle session' }], null)
  await withMountedOverlay('full-rc6', async (session, ui) => {
    const { document } = session
    await ui.click(navButton(document, 'Front Page'))
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'index')
    assert.equal(document.querySelector(sel('currentSession')), null)
  }, { prepare: (session) => session.harness.setSessions(snapshot) })
})

test('external selection in an initially empty profile exits the gallery', async () => {
  const empty = sessionSnapshot([{ id: 's2', title: 'Fresh session' }], null)
  await withMountedOverlay('full-rc6', async (session, ui) => {
    const { document, harness } = session
    assert.equal(document.querySelector(sel('currentSession')), null)
    await ui.click(navButton(document, 'Front Page'))
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'index')
    await ui.act(async () => {
      harness.selectSessionExternally('s2')
    })
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'session')
    assert.equal(document.querySelector('.dsh-ex-index'), null)
  }, { prepare: (session) => session.harness.setSessions(empty) })
})

test('entering the gallery or settings supersedes pending host navigation without cancelling work', async () => {
  await withMountedOverlay('full-rc6', async (session, ui) => {
    const { document, harness } = session
    const pending = harness.layout.beginNavigation()
    assert.equal(harness.layout.beginNavigationCalls, 1)
    assert.equal(pending.aborted, false)
    await ui.click(navButton(document, 'Front Page'))
    assert.equal(harness.layout.beginNavigationCalls, 2)
    assert.equal(pending.aborted, true)
    assert.equal(harness.layout.navigationSignal.aborted, false)
    // Entering the gallery only supersedes pending navigation; it does not
    // open, fork, or archive anything on the host.
    assert.deepEqual(plain(harness.uiWorkspace.openCalls), [])
    assert.deepEqual(plain(harness.uiWorkspace.forkCalls), [])
    assert.deepEqual(plain(harness.uiWorkspace.archiveCalls), [])
    assert.deepEqual(plain(harness.sessions.openCalls), [])
    assert.deepEqual(plain(harness.workspaces.archiveCalls), [])
    // Entering Settings from the gallery also supersedes pending navigation;
    // returning to the session surface does not start a new one.
    const beforeSettings = harness.layout.beginNavigationCalls
    await ui.click(navButton(document, 'Settings'))
    assert.equal(harness.layout.beginNavigationCalls, beforeSettings + 1)
    const back = document.querySelector(sel('currentSession'))
    assert.ok(back)
    await ui.click(back)
    assert.equal(harness.layout.beginNavigationCalls, beforeSettings + 1)
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'session')
  })
})

test('a slow openSession promise does not pull the user back out of the gallery', async () => {
  const state = twoWorkspaceState()
  await withMountedOverlay('full-rc6', async (session, ui) => {
    const { document, harness } = session
    const native = harness.slot('shell.overlay').hooks.native
    const calls = []
    let pendingResolve = null
    native.openSession = (arg) => {
      calls.push(arg && typeof arg === 'object' ? (arg.id || arg.sessionId) : arg)
      return new Promise((resolve) => {
        pendingResolve = resolve
      })
    }
    const betaRow = () => [...document.querySelectorAll('.dsh-ex-itg tbody tr')]
      .find((row) => /Beta session/.test(row.textContent))

    await ui.click(navButton(document, 'Front Page'))
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'index')
    // Legacy fallback opens asynchronously; while it is pending the user
    // clicks Front Page in the gallery again.
    await ui.act(async () => {
      betaRow().click()
    })
    assert.deepEqual(plain(calls), ['s2'])
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'index')
    await ui.click(navButton(document, 'Front Page'))
    await ui.act(async () => {
      pendingResolve(true)
      await Promise.resolve()
    })
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'index')
    assert.ok(document.querySelector('.dsh-ex-index'), 'late resolve must keep the gallery visible')

    // Same with a Settings visit while the slow open is pending.
    await ui.act(async () => {
      betaRow().click()
    })
    assert.deepEqual(plain(calls), ['s2', 's2'])
    await ui.click(navButton(document, 'Settings'))
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'settings')
    await ui.act(async () => {
      pendingResolve(true)
      await Promise.resolve()
    })
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'settings')
  }, {
    prepare: (session) => {
      session.harness.setSessions(state.sessions)
      session.harness.setWorkspaces(state.workspaces)
    }
  })
})

test('external session selection or panel activation exits the gallery', async () => {
  const state = twoWorkspaceState()
  await withMountedOverlay('full-rc6', async (session, ui) => {
    const { document, harness } = session
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'session')
    await ui.click(navButton(document, 'Front Page'))
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'index')
    // External session selection (native sidebar row / host shortcut).
    await ui.act(async () => {
      harness.selectSessionExternally('s2')
    })
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'session')
    assert.equal(document.querySelector('.dsh-ex-index'), null)

    // External host panel activation (Plugins, Workspaces, …).
    await ui.click(navButton(document, 'Front Page'))
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'index')
    await ui.act(async () => {
      harness.selectPanel('plugins')
    })
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'session')
    assert.equal(document.body.getAttribute('data-dsh-exhentai-panel'), 'plugins')
    assert.ok(document.body.matches(sel('nativePage')))
    await ui.act(async () => {
      harness.selectPanel(null)
    })
    assert.equal(document.body.getAttribute('data-dsh-exhentai-panel'), null)
    assert.equal(document.body.matches(sel('nativePage')), false)
  }, {
    prepare: (session) => {
      session.harness.setSessions(state.sessions)
      session.harness.setWorkspaces(state.workspaces)
    }
  })
})

test('workspace filter narrows gallery rows by workspace', async () => {
  const state = twoWorkspaceState()
  await withMountedOverlay('full-rc6', async (session, ui) => {
    const { document, win } = session
    await ui.click(navButton(document, 'Front Page'))
    // The Workspaces nav item lands in the gallery filter, not a host page
    // that hides the gallery.
    const nav = navButton(document, 'Workspaces')
    assert.ok(nav, 'Workspaces nav item must exist')
    await ui.click(nav)
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'index')
    assert.equal(document.querySelector('.dsh-ex-index').getAttribute('data-filter'), 'workspaces')
    assert.equal(nav.getAttribute('aria-current'), 'page')
    assert.deepEqual(plain(session.harness.uiWorkspace.openWorkspaceCalls), [])
    const controls = () => [...document.querySelectorAll(sel('workspaceFilter'))]
    assert.ok(controls().length >= 2, 'gallery must expose workspace filter controls')
    const rows = () => [...document.querySelectorAll('.dsh-ex-itg tbody tr')]
    assert.equal(rows().length, 2)
    const beta = controls().find((node) => {
      const text = `${node.getAttribute('data-dsh-exhentai-workspace') || ''} ${node.getAttribute('value') || ''} ${node.textContent || ''}`
      return /beta|w2/i.test(text)
    })
    assert.ok(beta, 'workspace filter must identify the Beta workspace')
    await ui.act(async () => {
      if (beta.tagName === 'OPTION') {
        const select = beta.closest('select')
        select.value = beta.value
        select.dispatchEvent(new win.Event('change', { bubbles: true }))
      } else {
        beta.click()
      }
    })
    assert.equal(rows().length, 1)
    assert.match(rows()[0].textContent, /Beta session/)
    assert.doesNotMatch(rows()[0].textContent, /Alpha session/)
  }, {
    prepare: (session) => {
      session.harness.setSessions(state.sessions)
      session.harness.setWorkspaces(state.workspaces)
    }
  })
})

test('new and fork prefer uiWorkspace and open the resulting session', async () => {
  const state = twoWorkspaceState()
  await withMountedOverlay('full-rc6', async (session, ui) => {
    const { document, harness } = session
    await ui.click(navButton(document, 'Front Page'))
    const alphaRow = [...document.querySelectorAll('.dsh-ex-itg tbody tr')]
      .find((row) => /Alpha session/.test(row.textContent))
    assert.ok(alphaRow)
    const fork = [...alphaRow.querySelectorAll('button')]
      .find((node) => node.textContent.trim() === 'Fork')
    assert.ok(fork, 'Fork action must be rendered')
    await ui.act(async () => {
      fork.click()
    })
    await delay(30)
    await ui.act(async () => {})
    assert.deepEqual(plain(harness.uiWorkspace.forkCalls), ['s1'])
    assert.deepEqual(plain(harness.uiWorkspace.openCalls), ['fork-s1'])
    assert.deepEqual(plain(harness.sessions.forkCalls), [])
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'session')

    // New Session goes through uiWorkspace.startSession, not sessions.create.
    await ui.click(navButton(document, 'New Session'))
    await delay(30)
    await ui.act(async () => {})
    assert.deepEqual(plain(harness.uiWorkspace.startCalls), [null])
    assert.deepEqual(plain(harness.sessions.createCalls), [])
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'session')
  }, {
    prepare: (session) => {
      session.harness.setSessions(state.sessions)
      session.harness.setWorkspaces(state.workspaces)
    }
  })
})

test('archive prefers uiWorkspace and keeps the gallery list even for the current session', async () => {
  const state = twoWorkspaceState()
  await withMountedOverlay('full-rc6', async (session, ui) => {
    const { document, harness } = session
    await ui.click(navButton(document, 'Front Page'))
    const rows = [...document.querySelectorAll('.dsh-ex-itg tbody tr')]
    const currentRow = rows.find((row) => row.getAttribute('aria-selected') === 'true')
      || rows.find((row) => /Alpha session/.test(row.textContent))
    assert.ok(currentRow)
    const archive = [...currentRow.querySelectorAll('button')]
      .find((node) => node.textContent.trim() === 'Archive')
    assert.ok(archive, 'Archive action must be rendered')
    await ui.act(async () => {
      archive.click()
    })
    await delay(60)
    await ui.act(async () => {})
    assert.deepEqual(plain(harness.uiWorkspace.archiveCalls), ['s1'])
    assert.deepEqual(plain(harness.workspaces.archiveCalls), ['s1'])
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'index')
    assert.ok(document.querySelector('.dsh-ex-index'), 'archive must leave the gallery list visible')
    assert.equal(
      [...document.querySelectorAll('.dsh-ex-itg tbody tr')].some((row) => /Alpha session/.test(row.textContent)),
      false
    )
    assert.equal(
      document.querySelector(sel('currentSession')),
      null,
      'archive clears the return-to-session control when no session is current'
    )
    // External selection from the other workspace (null -> new session) must
    // still exit the gallery to the session surface.
    await ui.act(async () => {
      harness.selectSessionExternally('s2')
    })
    assert.equal(document.body.getAttribute('data-dsh-exhentai-view'), 'session')
    assert.equal(document.querySelector('.dsh-ex-index'), null)
  }, {
    prepare: (session) => {
      session.harness.setSessions(state.sessions)
      session.harness.setWorkspaces(state.workspaces)
    }
  })
})

test('older hosts keep start and fork fallbacks without uiWorkspace', async () => {
  const world = createPluginWorld(bundle)
  const harness = createMockCtx(faceById(catalog, 'full-rc6'), world.win, { uiWorkspace: false })
  world.plugin.apply(harness.ctx)
  try {
    const native = harness.slot('shell.overlay').hooks.native
    assert.equal(native.startSession(), true)
    assert.equal(harness.sessions.createCalls.length, 1)
    assert.equal(await native.forkSession('s1'), 'fork-s1')
    assert.deepEqual(plain(harness.sessions.forkCalls), ['s1'])
    assert.deepEqual(plain(harness.sessions.openCalls), ['fork-s1'])
  } finally {
    harness.disposeEffects()
    world.destroy()
  }
})

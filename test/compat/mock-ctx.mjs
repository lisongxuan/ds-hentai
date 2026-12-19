const THEME_ID = 'dsh-exhentai'

// DSH 0.2.x/0.3.x session list shape: `ids` + `byId` + phase + projections.
// The selected session is the row whose `retainedBy.mainView` is positive.
function createSessions() {
  const listeners = new Set()
  let snapshot = {
    ids: ['s1'],
    byId: {
      s1: {
        id: 's1',
        displayTitle: 'Hello session',
        running: false,
        blank: false,
        updatedAt: 1,
        retainedBy: { mainView: 1 },
        tags: ['chat'],
        projectionValues: { tags: ['chat'] }
      }
    },
    phase: 'ready',
    projectionsBySession: {}
  }
  const notify = () => {
    for (const listener of [...listeners]) {
      try { listener(snapshot) } catch {}
    }
  }
  const withSelection = (current) => {
    const byId = {}
    for (const key of Object.keys(snapshot.byId || {})) {
      const item = snapshot.byId[key] || {}
      const retainedBy = Object.assign({}, item.retainedBy || {})
      if (key === current) retainedBy.mainView = Math.max(1, Number(retainedBy.mainView) || 0)
      else delete retainedBy.mainView
      byId[key] = Object.assign({}, item, { retainedBy })
    }
    snapshot = Object.assign({}, snapshot, { byId, currentId: current })
    notify()
  }
  const addSession = (id, title) => {
    const key = String(id)
    if (!snapshot.ids.includes(key)) snapshot = Object.assign({}, snapshot, { ids: [...snapshot.ids, key] })
    const item = snapshot.byId[key] || {
      id: key,
      displayTitle: String(title || key),
      running: false,
      blank: false,
      updatedAt: Date.now(),
      retainedBy: {},
      tags: [],
      projectionValues: {}
    }
    snapshot = Object.assign({}, snapshot, { byId: Object.assign({}, snapshot.byId, { [key]: item }) })
    return key
  }
  const sessions = {
    list: {
      getSnapshot: () => snapshot,
      subscribe(listener) {
        listeners.add(listener)
        return () => listeners.delete(listener)
      }
    },
    getSnapshot: () => snapshot,
    selectCalls: [],
    openCalls: [],
    forkCalls: [],
    createCalls: [],
    select(id) {
      sessions.selectCalls.push(String(id))
      withSelection(String(id))
    },
    open(id) {
      sessions.openCalls.push(String(id))
      withSelection(String(id))
    },
    setCurrent(id) {
      withSelection(id == null ? null : String(id))
    },
    setSnapshot(next) {
      snapshot = next
      notify()
    },
    addSession(id, title) {
      const key = addSession(id, title)
      notify()
      return key
    },
    async fork({ sessionId, onCreated } = {}) {
      sessions.forkCalls.push(String(sessionId))
      const childId = addSession(`fork-${sessionId}`, `${sessionId} fork`)
      if (typeof onCreated === 'function') onCreated(childId)
      return childId
    },
    create(opts) {
      sessions.createCalls.push(opts || null)
      const id = addSession(`s-${snapshot.ids.length + 1}`, 'New session')
      return { id }
    },
    subscribe(listener) {
      return sessions.list.subscribe(listener)
    }
  }
  return sessions
}

function createWorkspaces() {
  const listeners = new Set()
  let snapshot = {
    items: [
      {
        workspaceId: 'w1',
        path: '/tmp/workspace-one',
        title: 'Workspace One',
        sessionIds: ['s1'],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z'
      }
    ],
    archivedSessionIds: [],
    pinnedSessionIds: [],
    phase: 'ready',
    state: 'idle',
    error: null
  }
  const notify = () => {
    for (const listener of [...listeners]) {
      try { listener(snapshot) } catch {}
    }
  }
  const archive = (id) => {
    const key = String(id)
    if (!snapshot.archivedSessionIds.includes(key)) {
      snapshot = Object.assign({}, snapshot, { archivedSessionIds: [...snapshot.archivedSessionIds, key] })
    }
    notify()
  }
  const workspaces = {
    list: {
      getSnapshot: () => snapshot,
      subscribe(listener) {
        listeners.add(listener)
        return () => listeners.delete(listener)
      }
    },
    archiveCalls: [],
    async archiveSession(id, opts) {
      workspaces.archiveCalls.push(String(id))
      archive(id)
      void opts
    },
    archive(id) {
      archive(id)
    },
    setSnapshot(next) {
      snapshot = Object.assign({}, next)
      notify()
    },
    subscribe(listener) {
      return workspaces.list.subscribe(listener)
    }
  }
  return workspaces
}

function faceLocale() {
  const dicts = new Map()
  let current = 'zh'
  return {
    register(ns, pack) {
      dicts.set(ns, pack)
      return () => dicts.delete(ns)
    },
    bind(ns) {
      return (key) => {
        const pack = dicts.get(ns) || {}
        const table = pack[current] || pack.zh || pack.en || {}
        return table[key] || key
      }
    },
    getLocale: () => current,
    setLocale(id) { current = id },
    list: () => [{ id: 'zh', label: '中文' }, { id: 'en', label: 'English' }],
    dictionary(ns) { return dicts.get(ns) || null }
  }
}

export function createMockCtx(face, win, options = {}) {
  const themeHistory = []
  const effects = []
  const listeners = new Map()
  const slots = []
  const locale = face.locale ? faceLocale() : null
  const sessions = face.sessions ? createSessions() : null
  const workspaces = face.sessions ? createWorkspaces() : null
  const connection = face.sessions
    ? { getSnapshot: () => ({ state: 'connected' }) }
    : null

  const builtinThemes = [
    { id: 'light', colorScheme: 'light', tokens: {} },
    { id: 'dark', colorScheme: 'dark', tokens: {} }
  ]
  const themes = builtinThemes.map((item) => Object.assign({}, item, { tokens: { ...item.tokens } }))
  let preference = options.preference || 'dark'
  let revision = 0
  const themeSnapshot = () => {
    const resolved = preference === 'system' ? 'dark' : preference
    const active = themes.find((item) => item.id === resolved) || themes[0]
    return {
      preference,
      active: { id: active.id, colorScheme: active.colorScheme, tokens: { ...active.tokens } },
      themes: themes.map((item) => ({ id: item.id, colorScheme: item.colorScheme, tokens: { ...item.tokens } })),
      revision,
      fontSizes: { text: 14, code: 13, terminal: 13 },
      fontFamilies: { text: '', code: '', terminal: '' }
    }
  }
  const theme = {
    register(spec) {
      themeHistory.push({ op: 'register', spec })
      if (spec && spec.id && !themes.some((item) => item.id === spec.id)) {
        themes.push({
          id: spec.id,
          colorScheme: spec.colorScheme || 'dark',
          tokens: { ...(spec.tokens || {}) }
        })
      }
      return () => {
        themeHistory.push({ op: 'unregister', id: spec && spec.id })
        const index = themes.findIndex((item) => item.id === (spec && spec.id))
        if (index >= 0) themes.splice(index, 1)
        if (preference === (spec && spec.id)) preference = 'dark'
      }
    },
    setTheme(id) {
      themeHistory.push({ op: 'setTheme', id })
      if (id !== 'system' && !themes.some((item) => item.id === id)) {
        throw new Error(`theme "${id}" is not registered`)
      }
      if (preference === id) return
      preference = id
      revision += 1
      const snapshot = theme.getTheme()
      for (const handler of [...(listeners.get('theme/change') || [])]) handler(snapshot)
    },
    getTheme() {
      return themeSnapshot()
    },
    listThemes() {
      return themes.map((item) => item.id)
    }
  }

  // DSH 0.3.x exposes durable settings forms through `ctx.configForms`; the
  // skin reads `get('ui-theme').getSnapshot()` to tell a late Host theme
  // adoption (status ready + matching preference) from an external switch.
  // Default to a ready form carrying the boot preference; pass
  // `{ configForms: false }` to model older hosts without that observable.
  const configFormsOption = options.configForms === false
    ? null
    : (options.configForms || {})
  const configFormsListeners = new Set()
  let configFormsSnapshot = configFormsOption
    ? {
        status: configFormsOption.status || 'ready',
        revision: configFormsOption.revision !== undefined ? configFormsOption.revision : 0,
        value: configFormsOption.value || { preference: configFormsOption.preference || preference }
      }
    : null
  const notifyConfigForms = () => {
    for (const listener of [...configFormsListeners]) {
      try { listener(configFormsSnapshot) } catch {}
    }
  }
  const configForms = configFormsOption
    ? {
        get(name) {
          if (name !== 'ui-theme') return null
          return {
            getSnapshot: () => configFormsSnapshot,
            subscribe(listener) {
              configFormsListeners.add(listener)
              return () => configFormsListeners.delete(listener)
            }
          }
        },
        set(next) {
          const revision = next && next.revision !== undefined
            ? next.revision
            : (Number(configFormsSnapshot.revision) || 0) + 1
          configFormsSnapshot = Object.assign({}, configFormsSnapshot, next, { revision })
          notifyConfigForms()
        },
        setPreference(next) {
          configFormsSnapshot = Object.assign({}, configFormsSnapshot, {
            revision: (Number(configFormsSnapshot.revision) || 0) + 1,
            value: Object.assign({}, configFormsSnapshot.value || {}, { preference: next })
          })
          notifyConfigForms()
        }
      }
    : null

  // DSH 0.3.x root panel navigation observable. `selectPanel` mirrors the
  // host's `ctx.layout.selectPanel`: null returns to the Conversation, a key
  // selects a global main panel (Plugins, Workspaces, …). External navigation
  // in L1 is simulated by updating this source and/or the session list.
  const panelListeners = new Set()
  let activePanelId = null
  let navigationController = null
  const panelInfo = {
    getSnapshot: () => ({ activePanelId }),
    subscribe(listener) {
      panelListeners.add(listener)
      return () => panelListeners.delete(listener)
    }
  }
  const layout = {
    panelInfo,
    selectPanelCalls: [],
    selectPanel(id) {
      const next = id == null ? null : String(id)
      layout.selectPanelCalls.push(next)
      activePanelId = next
      const snapshot = panelInfo.getSnapshot()
      for (const listener of [...panelListeners]) {
        try { listener(snapshot) } catch {}
      }
    },
    beginNavigationCalls: 0,
    beginNavigation() {
      layout.beginNavigationCalls += 1
      if (navigationController) navigationController.abort()
      navigationController = new AbortController()
      return navigationController.signal
    },
    get navigationSignal() {
      return navigationController ? navigationController.signal : null
    },
    toggleSidebar() {},
    openRightbar() {},
    closeRightbar() {},
    open() { return true },
    close() { return true },
    show() { return true },
    hide() { return true }
  }

  // DSH 0.3.x native session navigation entry point (`ctx.uiWorkspace`).
  // Recording the ids lets L1 assert that a gallery action reaches the host
  // instead of falling back to DOM text matching. Pass `{ uiWorkspace: false }`
  // to exercise older hosts / DOM fallbacks.
  const workspaceCalls = { open: [], start: [], fork: [], archive: [], openWorkspace: [], connect: [] }
  const uiWorkspace = face.sessions && options.uiWorkspace !== false
    ? {
        openCalls: workspaceCalls.open,
        startCalls: workspaceCalls.start,
        forkCalls: workspaceCalls.fork,
        archiveCalls: workspaceCalls.archive,
        openWorkspaceCalls: workspaceCalls.openWorkspace,
        connectCalls: workspaceCalls.connect,
        openSession(target) {
          const id = target && typeof target === 'object'
            ? (target.sessionId || target.id)
            : target
          const value = id == null ? '' : String(id)
          workspaceCalls.open.push(value)
          if (sessions && value) sessions.setCurrent(value)
        },
        startSession(workspaceId, opts) {
          workspaceCalls.start.push(workspaceId == null ? null : String(workspaceId))
          if (sessions) {
            const id = sessions.addSession(`s-${sessions.list.getSnapshot().ids.length + 1}`, 'New session')
            sessions.setCurrent(id)
          }
          void opts
        },
        async forkSession(sessionId, onCreated) {
          workspaceCalls.fork.push(String(sessionId))
          const childId = options.forkChildId
            ? String(options.forkChildId)
            : (sessions ? sessions.addSession(`fork-${sessionId}`, `${sessionId} fork`) : `fork-${sessionId}`)
          if (typeof onCreated === 'function') onCreated(childId)
          return childId
        },
        async archiveSession(sessionId, archiveOptions) {
          workspaceCalls.archive.push(String(sessionId))
          if (workspaces) await workspaces.archiveSession(sessionId, archiveOptions)
          if (sessions) {
            const snap = sessions.list.getSnapshot()
            const current = Object.keys(snap.byId || {}).find((id) => {
              const retained = snap.byId[id] && snap.byId[id].retainedBy
              return retained && Number(retained.mainView) > 0
            })
            if (current === String(sessionId)) sessions.setCurrent(null)
          }
        },
        async openWorkspace(workspaceId, beforeOpen) {
          workspaceCalls.openWorkspace.push(String(workspaceId))
          const id = `ws-${workspaceId}-session`
          if (sessions) sessions.addSession(id, 'Workspace session')
          if (typeof beforeOpen === 'function') beforeOpen(id)
          uiWorkspace.openSession(id)
        },
        async connectWorkspace(workspaceId) {
          workspaceCalls.connect.push(String(workspaceId))
          return `ws-${workspaceId}-session`
        }
      }
    : null

  // DSH 0.1.x+ conversation draft-attachment face: createDrafts creates runtime
  // drafts, the per-session shell holds their ids, resolveDraftAttachments maps
  // them back to descriptors, releaseDraftAttachment(s) drops them.
  const draftMap = new Map()
  let draftSeq = 0
  const conversationShell = {
    sessionId: null,
    attachmentIds: [],
    addedBatches: [],
    removed: [],
    frozen: false,
    state: {
      getSnapshot() { return { attachmentIds: [...conversationShell.attachmentIds] } },
      subscribe() { return () => {} }
    },
    addAttachments(ids) {
      if (conversationShell.frozen) return false
      conversationShell.addedBatches.push(ids.map(String))
      conversationShell.attachmentIds = [...conversationShell.attachmentIds, ...ids]
      return true
    },
    removeAttachment(id) {
      const before = conversationShell.attachmentIds.length
      conversationShell.attachmentIds = conversationShell.attachmentIds.filter((item) => item !== id)
      if (conversationShell.attachmentIds.length === before) return false
      conversationShell.removed.push(id)
      return true
    }
  }
  const conversation = options.conversation === false
    ? null
    : {
        createCalls: [],
        releasedBatches: [],
        releasedIds: [],
        input: {
          shell(sessionId) {
            conversationShell.sessionId = String(sessionId)
            return conversationShell
          },
          for() { return conversationShell }
        },
        createDrafts(sessionId, files, uploadImages) {
          conversation.createCalls.push({ sessionId: String(sessionId), names: files.map((file) => file.name), uploadImages })
          return files.map((file) => {
            const id = 'draft-' + String(++draftSeq)
            const image = typeof file.type === 'string' && file.type.startsWith('image/')
            const draft = {
              id,
              kind: image ? 'image' : 'file',
              file,
              ...image ? { previewUrl: 'blob:' + id } : {}
            }
            draftMap.set(id, draft)
            return draft
          })
        },
        resolveDraftAttachments(ids) {
          return ids.map((id) => draftMap.get(id)).filter(Boolean)
        },
        releaseDraftAttachments(drafts) {
          conversation.releasedBatches.push(drafts.map((draft) => draft.id))
          for (const draft of drafts) draftMap.delete(draft.id)
        },
        releaseDraftAttachment(id) {
          conversation.releasedIds.push(id)
          draftMap.delete(id)
        }
      }

  const serviceOf = (name) => {
    if (name === 'theme') return theme
    if (name === 'locale') return locale
    if (name === 'sessions') return sessions
    if (name === 'uiWorkspace') return uiWorkspace
    if (name === 'conversation') return conversation
    if (name === 'workspaces') return workspaces
    if (name === 'connection') return connection
    if (name === 'layout') return layout
    if (name === 'configForms') return configForms
    return null
  }

  const ctx = {
    theme,
    locale,
    sessions,
    workspaces,
    uiWorkspace,
    conversation,
    connection,
    layout,
    configForms,
    get(name) {
      return serviceOf(name)
    },
    reflect: {
      get(name) {
        return serviceOf(name)
      }
    },
    on(event, handler) {
      const list = listeners.get(event) || []
      list.push(handler)
      listeners.set(event, list)
      return () => {
        const next = (listeners.get(event) || []).filter((item) => item !== handler)
        listeners.set(event, next)
      }
    },
    effect(fn, label) {
      const dispose = fn()
      const entry = {
        label,
        dispose: () => {
          if (typeof dispose === 'function') dispose()
        }
      }
      effects.push(entry)
      return entry.dispose
    },
    slots: {
      inject(name, factory) {
        if (name === 'shell.overlay' && !face.overlay) {
          throw new Error('slot not declared: shell.overlay')
        }
        return factory()
      },
      register(meta, component) {
        const hooks = typeof meta.inject === 'function' ? meta.inject() : {}
        const row = { name: meta.name, id: meta.id, meta, hooks, component }
        slots.push(row)
        return () => {
          const index = slots.indexOf(row)
          if (index >= 0) slots.splice(index, 1)
        }
      }
    }
  }

  void win

  return {
    ctx,
    theme,
    themeHistory,
    listeners,
    effects,
    slots,
    locale,
    sessions,
    uiWorkspace,
    workspaces,
    conversation,
    conversationShell,
    draftMap,
    layout,
    panelInfo,
    configForms,
    slot(name) {
      return slots.find((item) => item.name === name) || null
    },
    emit(event, payload) {
      for (const handler of [...(listeners.get(event) || [])]) handler(payload)
    },
    setSessions(snapshot) {
      if (sessions) sessions.setSnapshot(snapshot)
    },
    setWorkspaces(snapshot) {
      if (workspaces) workspaces.setSnapshot(snapshot)
    },
    selectSessionExternally(id) {
      if (sessions) sessions.setCurrent(id)
    },
    selectPanel(id) {
      layout.selectPanel(id)
    },
    disposeEffects() {
      for (let i = effects.length - 1; i >= 0; i -= 1) effects[i].dispose()
    }
  }
}

export { THEME_ID }

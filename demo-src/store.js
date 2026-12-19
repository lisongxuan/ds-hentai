import {
  CANNED_REPLY,
  COMMAND_REPLY,
  MESSAGES,
  MODEL_DIRECTORY,
  PERMISSION_OPTIONS,
  SESSIONS,
  WORKSPACES
} from './fixtures.js'

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function sessionRecord(item, currentId) {
  return {
    id: item.id,
    title: item.title,
    subtitle: item.subtitle || '',
    updatedAt: item.updatedAt,
    cwd: item.cwd || '',
    model: item.model || '',
    workspace: item.workspace || '',
    tags: Array.isArray(item.tags) ? item.tags.slice() : [],
    messageCount: item.messageCount || (item.messages && item.messages.length) || 0,
    selected: item.id === currentId,
    permission: item.permission || 'workspace-write',
    stats: item.stats || null,
    tokens: item.tokens || null,
    provider: item.provider || 'demo',
    modelId: item.modelId || 'demo-static',
    reasoningEffort: item.reasoningEffort || 'medium',
    projectionValues: {
      sessionStats: item.stats || null,
      tokenUsage: item.tokens || null,
      tags: item.tags
    }
  }
}

export function createDemoStore() {
  // Match a fresh DSH profile: the shell opens without an active session.
  // The fixture sessions remain available from the native sidebar and the
  // gallery, and become active when the user opens one of their rows.
  const initialCurrent = null
  let state = {
    currentId: initialCurrent,
    sessions: SESSIONS.map((item) => sessionRecord(item, initialCurrent)),
    messages: clone(MESSAGES),
    drafts: {},
    workspaces: clone(WORKSPACES),
    models: clone(MODEL_DIRECTORY),
    preset: 'Standard mode',
    locale: 'en',
    settingsOpen: false,
    rightSidebar: { open: false, active: 'guide', tabs: [{ id: 'guide', title: 'Start', kind: 'guide' }] },
    notice: null
  }
  const listeners = new Set()

  const notify = () => {
    for (const listener of listeners) listener()
  }
  const subscribe = (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
  const getSnapshot = () => state
  const setState = (next) => {
    state = next
    notify()
  }
  const update = (patch) => {
    setState(Object.assign({}, state, typeof patch === 'function' ? patch(state) : patch))
  }

  const sessionOf = (sessionId) => state.sessions.find((item) => item.id === sessionId) || null
  const current = () => sessionOf(state.currentId)
  const workspaceOf = (sessionId) => {
    const found = state.workspaces.items.find((item) => item.sessionIds.includes(sessionId))
    return found || null
  }
  const workspaceById = (workspaceId) => state.workspaces.items.find((item) => item.id === workspaceId) || null

  const select = (sessionId) => {
    if (!sessionId || !state.sessions.some((item) => item.id === sessionId)) return false
    update({
      currentId: sessionId,
      sessions: state.sessions.map((item) => Object.assign({}, item, { selected: item.id === sessionId })),
      settingsOpen: false
    })
    return true
  }

  const create = (workspaceId) => {
    const source = current()
    const requested = typeof workspaceId === 'string' && workspaceId ? workspaceById(workspaceId) : null
    const inherited = source ? workspaceOf(source.id) : null
    const target = requested || inherited || state.workspaces.items[0] || null
    const workspace = target ? target.title : ''
    const id = `s-new-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`
    const row = sessionRecord({
      id,
      title: 'New session',
      subtitle: 'Blank session',
      updatedAt: Date.now(),
      cwd: workspace ? `/projects/${workspace}` : '/demo',
      model: 'Static (no API)',
      workspace,
      tags: ['chat'],
      messageCount: 0,
      permission: 'workspace-write',
      modelId: 'demo-static',
      provider: 'demo'
    }, id)
    const workspaces = clone(state.workspaces)
    if (target) {
      const group = workspaces.items.find((item) => item.id === target.id)
      if (group) group.sessionIds = [id].concat(group.sessionIds)
    }
    update({
      currentId: id,
      sessions: [row].concat(state.sessions.map((item) => Object.assign({}, item, { selected: false }))),
      messages: Object.assign({}, state.messages, { [id]: [] }),
      workspaces,
      settingsOpen: false
    })
    return id
  }

  const rename = (sessionId, title) => {
    const next = String(title || '').trim()
    if (!sessionId || !next) return { ok: false, error: { message: 'title required' } }
    update({
      sessions: state.sessions.map((item) => (
        item.id === sessionId ? Object.assign({}, item, { title: next, updatedAt: Date.now() }) : item
      ))
    })
    return { ok: true }
  }

  // Mirrors uiWorkspace.forkSession: creates the child without changing the
  // current selection unless the caller explicitly asks to open it. Callers
  // navigate with uiWorkspace.openSession(childId) afterwards.
  const fork = ({ sessionId, increaseTitle, open = false } = {}) => {
    const src = sessionOf(sessionId)
    if (!src) return null
    const id = `s-fork-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`
    const title = increaseTitle ? `${src.title} (fork)` : src.title
    const row = sessionRecord(Object.assign({}, src, {
      id,
      title,
      subtitle: 'Forked session',
      updatedAt: Date.now(),
      messageCount: (state.messages[sessionId] || []).length
    }), open ? id : state.currentId)
    const workspaces = clone(state.workspaces)
    const group = workspaces.items.find((item) => item.sessionIds.includes(sessionId))
    if (group) group.sessionIds = [id].concat(group.sessionIds)
    update({
      currentId: open ? id : state.currentId,
      sessions: [row].concat(state.sessions.map((item) => Object.assign({}, item, { selected: open ? false : item.selected }))),
      messages: Object.assign({}, state.messages, { [id]: clone(state.messages[sessionId] || []) }),
      drafts: Object.assign({}, state.drafts, { [id]: (state.drafts[sessionId] || []).slice() }),
      workspaces
    })
    return id
  }

  // Mirrors uiWorkspace.archiveSession: the row stays in the Session
  // Controller list, leaves its Workspace group, and enters the archive set
  // the browser views filter on. Archiving the current session clears the
  // selection.
  const archive = (sessionId) => {
    if (!sessionOf(sessionId)) return false
    const nextId = state.currentId === sessionId ? null : state.currentId
    const workspaces = clone(state.workspaces)
    if (!workspaces.archivedSessionIds.includes(sessionId)) {
      workspaces.archivedSessionIds = workspaces.archivedSessionIds.concat(sessionId)
    }
    for (const item of workspaces.items) {
      item.sessionIds = item.sessionIds.filter((id) => id !== sessionId)
    }
    update({
      currentId: nextId,
      sessions: state.sessions.map((item) => Object.assign({}, item, { selected: item.id === nextId })),
      workspaces
    })
    return true
  }

  const unarchive = (sessionId) => {
    const row = sessionOf(sessionId)
    if (!row) return false
    const workspaces = clone(state.workspaces)
    workspaces.archivedSessionIds = workspaces.archivedSessionIds.filter((id) => id !== sessionId)
    const group = workspaces.items.find((item) => item.title === row.workspace)
      || workspaces.items.find((item) => item.path === row.cwd)
      || workspaces.items[0]
    if (group && !group.sessionIds.includes(sessionId)) {
      group.sessionIds = [sessionId].concat(group.sessionIds)
    }
    update({ workspaces })
    return true
  }

  const appendMessage = (sessionId, role, text) => {
    const lines = (state.messages[sessionId] || []).concat([{ role, text }])
    const messages = Object.assign({}, state.messages, { [sessionId]: lines })
    const sessions = state.sessions.map((item) => {
      if (item.id !== sessionId) return item
      const stats = Object.assign({}, item.stats || {}, {
        turns: Math.ceil(lines.filter((row) => row.role === 'user').length)
      })
      return Object.assign({}, item, {
        messageCount: lines.length,
        updatedAt: Date.now(),
        stats,
        projectionValues: Object.assign({}, item.projectionValues, { sessionStats: stats })
      })
    })
    update({ messages, sessions })
  }

  const send = (text, sessionId) => {
    const id = sessionId || state.currentId
    const trimmed = String(text || '').trim()
    if (!id || !trimmed) return false
    appendMessage(id, 'user', trimmed)
    if (/^\/[A-Za-z][\w-]*/.test(trimmed)) {
      appendMessage(id, 'assistant', COMMAND_REPLY(trimmed))
    } else {
      appendMessage(id, 'assistant', CANNED_REPLY)
    }
    return true
  }

  const attach = (fileList, sessionId) => {
    const id = sessionId || state.currentId
    if (!id) return false
    const names = Array.prototype.map.call(fileList || [], (file) => file && file.name).filter(Boolean)
    if (!names.length) return false
    const drafts = Object.assign({}, state.drafts, {
      [id]: (state.drafts[id] || []).concat(names)
    })
    update({ drafts })
    appendMessage(id, 'assistant', `Demo: queued ${names.join(', ')}. Files are not uploaded or sent to a model.`)
    return true
  }

  const listDrafts = (sessionId) => (state.drafts[sessionId] || []).slice()

  const setPermission = (sessionId, preset) => {
    if (!sessionId || !preset) return false
    update({
      sessions: state.sessions.map((item) => (
        item.id === sessionId ? Object.assign({}, item, { permission: preset }) : item
      ))
    })
    return true
  }

  const readPermission = (sessionId) => {
    const row = sessionOf(sessionId)
    return {
      currentValue: (row && row.permission) || 'workspace-write',
      options: PERMISSION_OPTIONS.slice()
    }
  }

  const selectModel = (sessionId, selection) => {
    if (!sessionId || !selection || selection.model == null) return false
    const groups = state.models.groups || []
    const group = groups.find((item) => item.id === selection.provider) || groups[0]
    const model = ((group && group.models) || []).find((item) => item.id === selection.model)
    const label = (model && model.name) || selection.model
    const models = clone(state.models)
    models.current = {
      provider: selection.provider || (group && group.id) || '',
      model: selection.model,
      reasoningEffort: selection.reasoningEffort || selection.effort || (models.current && models.current.reasoningEffort) || ''
    }
    update({
      models,
      sessions: state.sessions.map((item) => (
        item.id === sessionId
          ? Object.assign({}, item, {
            model: label,
            modelId: selection.model,
            provider: models.current.provider,
            reasoningEffort: models.current.reasoningEffort
          })
          : item
      ))
    })
    return true
  }

  const command = (sessionId, line) => {
    const trimmed = String(line || '').trim()
    if (!sessionId || !trimmed) return { ok: false }
    if (trimmed.startsWith('/permission ')) {
      const preset = trimmed.slice('/permission '.length).trim()
      setPermission(sessionId, preset)
      appendMessage(sessionId, 'assistant', COMMAND_REPLY(trimmed))
      return { ok: true, value: { matched: true } }
    }
    send(trimmed, sessionId)
    return { ok: true, value: { matched: true } }
  }

  const setRightSidebar = (patch) => update({ rightSidebar: Object.assign({}, state.rightSidebar, patch) })

  const openRightSidebar = () => { setRightSidebar({ open: true }); return true }
  const closeRightSidebar = () => { setRightSidebar({ open: false }); return true }
  const toggleRightSidebar = () => { setRightSidebar({ open: !state.rightSidebar.open }); return true }

  const activateRightTab = (id) => {
    if (!state.rightSidebar.tabs.some((tab) => tab.id === id)) return false
    setRightSidebar({ active: id, open: true })
    return true
  }

  const closeRightTab = (id) => {
    if (id === 'guide') return false
    const tabs = state.rightSidebar.tabs.filter((tab) => tab.id !== id)
    setRightSidebar({ tabs, active: state.rightSidebar.active === id ? 'guide' : state.rightSidebar.active })
    return true
  }

  // Mirrors what the host does when a guide entry is clicked: open a pane tab.
  const openRightPane = (kind) => {
    const id = kind === 'terminal' ? 'terminal' : 'files'
    const title = id === 'terminal' ? 'cmd.exe' : 'Files'
    const tabs = state.rightSidebar.tabs.some((tab) => tab.id === id)
      ? state.rightSidebar.tabs
      : state.rightSidebar.tabs.concat([{ id, title, kind: id }])
    setRightSidebar({ tabs, active: id, open: true })
    return true
  }

  const setNotice = (message) => {
    update({ notice: message || null })
  }

  return {
    subscribe,
    getSnapshot,
    get: getSnapshot,
    current,
    select,
    create,
    rename,
    fork,
    archive,
    unarchive,
    send,
    attach,
    listDrafts,
    setPermission,
    readPermission,
    selectModel,
    command,
    setNotice,
    openSettings: () => update({ settingsOpen: true }),
    closeSettings: () => update({ settingsOpen: false }),
    openWorkspace: () => { setNotice('Demo: workspaces are filtered from the gallery Workspaces tab.'); return false },
    closeWorkspace: () => false,
    openRightSidebar,
    closeRightSidebar,
    toggleRightSidebar,
    activateRightTab,
    closeRightTab,
    openRightPane,
    setPreset: (label) => update({ preset: String(label || '') }),
    setLocale: (id) => update({ locale: String(id || 'en') })
  }
}

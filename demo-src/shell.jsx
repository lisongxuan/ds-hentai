import React, { useEffect, useRef, useSyncExternalStore } from 'react'

const PRESETS = ['Standard mode', 'PTC mode', 'Minimal mode', 'Creator mode']

function rowClass(session, currentId) {
  return session.id === currentId ? 'dshDemo_sessionRow dshDemo_selected' : 'dshDemo_sessionRow'
}

// --- Fake right sidebar (DSH's dockkit surface) ---------------------------
// Mirrors the real host's semantic contract so the skin's right-sidebar CSS
// has something to style: data-sidebar-right-panel / -guide / -guide-entry,
// the dockkit tab strip, and the files / terminal panes. The panel element
// stays mounted when closed (only [data-sidebar-right-open] goes away), which
// is what makes the skin's open-state gating observable here.

const FILE_ROWS = [
  { kind: 'dir', name: 'src', size: '' },
  { kind: 'dir', name: 'test', size: '' },
  { kind: 'file', name: 'README.md', size: '3.1 kB' },
  { kind: 'file', name: 'package.json', size: '1.9 kB' },
  { kind: 'file', name: 'skin.css', size: '49.2 kB' }
]

const TERMINAL_LINES = [
  'Microsoft Windows [Version 10.0.26100.3476]',
  '(c) Microsoft Corporation. All rights reserved.',
  '',
  'D:\\demo\\playground> dir',
  ' Directory of D:\\demo\\playground',
  '',
  '08/28/2026  09:14 AM    <DIR>          src',
  '08/28/2026  09:14 AM             3,172 README.md',
  '08/28/2026  09:14 AM             1,940 package.json',
  'D:\\demo\\playground> _'
]

function entryIcon(kind) {
  const base = {
    className: 'dshDemo_entryIcon',
    viewBox: '0 0 24 24',
    width: 22,
    height: 22,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true'
  }
  if (kind === 'terminal') {
    return React.createElement('svg', base,
      React.createElement('path', { d: 'M5 8l4 4-4 4' }),
      React.createElement('path', { d: 'M12 16h7' })
    )
  }
  return React.createElement('svg', base,
    React.createElement('path', { d: 'M4 6h6l2 2h8v10H4z' }),
    React.createElement('path', { d: 'M4 10h16' })
  )
}

function guidePane(store) {
  return React.createElement('section', {
    className: 'dshDemo_pane',
    'data-dockkit-pane': 'push',
    'data-dockkit-pane-active': 'true'
  },
    React.createElement('div', { className: 'dshDemo_guide', 'data-sidebar-right-guide': 'true' },
      React.createElement('span', { className: 'dshDemo_hero' }, 'Get started'),
      React.createElement('div', { className: 'dshDemo_entryCell' },
        React.createElement('button', {
          type: 'button',
          className: 'dshDemo_entry',
          'data-sidebar-right-guide-entry': 'files',
          onClick: () => store.openRightPane('files')
        },
          entryIcon('files'),
          React.createElement('span', { className: 'dshDemo_entryText' },
            React.createElement('span', { className: 'dshDemo_entryTitle' }, 'Workspace files'),
            React.createElement('span', { className: 'dshDemo_entryDescription' }, 'Browse files in the session workspace')
          )
        )
      ),
      React.createElement('div', { className: 'dshDemo_entryCell' },
        React.createElement('div', {
          className: 'dshDemo_entry dshDemo_entryWide',
          'data-sidebar-right-guide-entry': 'terminal'
        },
          React.createElement('button', {
            type: 'button',
            className: 'dshDemo_entryMain',
            onClick: () => store.openRightPane('terminal')
          },
            entryIcon('terminal'),
            React.createElement('span', { className: 'dshDemo_text' },
              React.createElement('span', { className: 'dshDemo_title' }, 'New terminal'),
              React.createElement('span', { className: 'dshDemo_description' }, 'Run commands in the session workspace')
            )
          ),
          React.createElement('button', {
            type: 'button',
            className: 'dshDemo_entryTrigger',
            'aria-label': 'Terminal options',
            onClick: () => store.setNotice('Demo: terminal options are not available.')
          }, '⌄')
        )
      )
    )
  )
}

function filesPane(store) {
  return React.createElement('section', {
    className: 'dshDemo_pane',
    'data-dockkit-pane': 'push',
    'data-dockkit-pane-active': 'true'
  },
    React.createElement('div', { className: 'dshDemo_files', 'data-files-state': 'ready' },
      React.createElement('div', { className: 'dshDemo_filesBand' },
        React.createElement('span', { className: 'dshDemo_filesPath', 'data-files-path': 'true' }, 'D:\\demo\\playground'),
        React.createElement('button', {
          type: 'button',
          className: 'dshDemo_iconBtn',
          'data-files-reload': 'true',
          'aria-label': 'Reload',
          onClick: () => store.setNotice('Demo: reload is a no-op in the static preview.')
        }, '⟳')
      ),
      React.createElement('div', { className: 'dshDemo_filesBody', 'data-files-body': 'true' },
        FILE_ROWS.map((row) => React.createElement('div', {
          key: row.name,
          className: 'dshDemo_filesRow',
          'data-files-row': row.name
        },
          React.createElement('span', { className: 'dshDemo_filesEntry', 'data-files-entry': row.name },
            row.kind === 'dir' ? `${row.name}\\` : row.name),
          React.createElement('span', { className: 'dshDemo_filesSize' }, row.size)
        ))
      ),
      React.createElement('code', { className: 'dshDemo_filesCode', 'data-files-code': 'true' },
        'Static preview: no filesystem access.')
    )
  )
}

function terminalPane() {
  return React.createElement('section', {
    className: 'dshDemo_pane',
    'data-dockkit-pane': 'push',
    'data-dockkit-pane-active': 'true'
  },
    React.createElement('div', { className: 'dshDemo_terminal', 'data-sidebar-terminal': 'true' },
      React.createElement('div', { className: 'dshDemo_screen' },
        TERMINAL_LINES.map((line, index) => React.createElement('div', { key: index }, line || '\u00a0'))
      )
    )
  )
}

function DemoRightSidebar({ state, store }) {
  const bar = state.rightSidebar
  const tabs = bar.tabs
  const activeTab = tabs.find((tab) => tab.id === bar.active) || tabs[0]
  const attrs = {
    className: 'dshDemo_rightSidebar',
    'data-sidebar-right-panel': 'push',
    'data-sidebar-right-region-nudge': 'true'
  }
  if (bar.open) attrs['data-sidebar-right-open'] = 'true'

  return React.createElement('aside', attrs,
    bar.open
      ? React.createElement('div', {
        className: 'dshDemo_dockkitSurface',
        'data-dockkit-surface': 'push',
        'data-dockkit-host': 'dock',
        'data-dockkit-column': 'right'
      },
        React.createElement('header', { className: 'dshDemo_strip', 'data-dockkit-strip': 'true' },
          React.createElement('div', { className: 'dshDemo_stripTabs', 'data-dockkit-strip-tabs': 'true' },
            tabs.map((tab) => React.createElement('div', {
              key: tab.id,
              className: tab.id === activeTab.id ? 'dshDemo_tab dshDemo_tabActive' : 'dshDemo_tab',
              'data-dockkit-tab': tab.id,
              role: 'tab',
              'aria-selected': tab.id === activeTab.id ? 'true' : 'false',
              onClick: () => store.activateRightTab(tab.id)
            },
              React.createElement('span', { className: 'dshDemo_tabTitle', 'data-dockkit-tab-title': 'true' }, tab.title),
              tab.id === 'guide'
                ? null
                : React.createElement('button', {
                  type: 'button',
                  className: 'dshDemo_tabClose',
                  'data-dockkit-tab-close': 'true',
                  'aria-label': `Close ${tab.title}`,
                  onClick: (event) => {
                    event.stopPropagation()
                    store.closeRightTab(tab.id)
                  }
                }, '×')
            ))
          ),
          React.createElement('button', {
            type: 'button',
            className: 'dshDemo_iconBtn',
            'data-dockkit-add-tab': 'true',
            'aria-label': 'New tab',
            onClick: () => store.activateRightTab('guide')
          }, '+'),
          React.createElement('button', {
            type: 'button',
            className: 'dshDemo_iconBtn',
            'data-dockkit-split-button': 'true',
            'aria-label': 'Split right',
            onClick: () => store.setNotice('Demo: split panes are not available.')
          }, '⇋'),
          React.createElement('span', { className: 'dshDemo_mode', 'data-sidebar-right-mode': 'push' }, 'Push'),
          React.createElement('button', {
            type: 'button',
            className: 'dshDemo_iconBtn',
            'data-sidebar-right-toggle': 'true',
            'aria-label': 'Close right sidebar',
            onClick: () => store.closeRightSidebar()
          }, '×')
        ),
        activeTab.kind === 'files'
          ? filesPane(store)
          : (activeTab.kind === 'terminal' ? terminalPane() : guidePane(store))
      )
      : null
  )
}


function formatRowTime(value) {
  if (!value) return ''
  return new Date(value).toISOString().slice(0, 16).replace('T', ' ')
}

function NativeComposer({ store, current }) {
  const inputRef = useRef(null)
  const fileRef = useRef(null)
  const [empty, setEmpty] = React.useState(true)

  React.useEffect(() => {
    if (inputRef.current) inputRef.current.textContent = ''
    setEmpty(true)
  }, [current && current.id])

  const readDraft = () => {
    const node = inputRef.current
    if (!node) return ''
    return String(node.innerText || node.textContent || '').replace(/\u00a0/g, ' ').trim()
  }
  const send = () => {
    if (!current) return
    const text = readDraft()
    if (!text) return
    if (store.send(text, current.id)) {
      if (inputRef.current) inputRef.current.textContent = ''
      setEmpty(true)
    }
  }
  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !(event.nativeEvent && event.nativeEvent.isComposing)) {
      event.preventDefault()
      send()
    }
  }
  const onInput = () => setEmpty(readDraft() === '')
  const onPickFiles = (event) => {
    const files = event.target.files
    if (current && files && files.length) store.attach(files, current.id)
    event.target.value = ''
  }
  const drafts = current ? store.listDrafts(current.id) : []

  return (
    <div className="dshDemo_composerSeat" data-composer-seat="" data-conversation-region="composer">
      <div className="dshDemo_composerCard" data-composer-card="">
        {drafts.length > 0 && (
          <div className="dshDemo_draftRail" data-composer-attachments="">
            {drafts.map((name, index) => (
              <span key={`${name}-${index}`} className="dshDemo_attach">{name}</span>
            ))}
          </div>
        )}
        <div className="dshDemo_editorWrap" data-input-scroll="">
          <div
            ref={inputRef}
            className="dshDemo_composerInput"
            data-composer-input=""
            data-phase="idle"
            contentEditable
            role="textbox"
            aria-label="Prompt"
            aria-multiline="true"
            data-placeholder="Message DeepSeek..."
            suppressContentEditableWarning
            onInput={onInput}
            onKeyDown={onKeyDown}
          />
          {empty && (
            <div className="dshDemo_composerPlaceholder" data-composer-placeholder="" aria-hidden="true">
              Message DeepSeek...
            </div>
          )}
        </div>
        <div className="dshDemo_composerRow">
          <div className="dshDemo_composerTools">
            <button
              type="button"
              className="dshDemo_add"
              aria-label="Add files"
              onClick={() => { if (fileRef.current) fileRef.current.click() }}
            >+</button>
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              aria-label="Attach files"
              onChange={onPickFiles}
            />
            {current && <span className="dshDemo_composerMeta">{current.permission || 'workspace-write'}</span>}
            {current && <span className="dshDemo_composerMeta">{current.model || 'Demo model'}</span>}
          </div>
          <button type="button" className="dshDemo_primary" aria-label="Send" disabled={empty} onClick={send}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M8.3125 0.980183C8.66767 1.0531 8.97902 1.20418 9.2627 1.43233C9.48724 1.61297 9.73029 1.85793 9.97949 2.10714L14.707 6.83468L13.293 8.24874L9 3.95577V15.0417H7V3.95577L2.70703 8.24874L1.29297 6.83468L6.02051 2.10714C6.26971 1.85793 6.51277 1.61297 6.7373 1.43233C6.97662 1.23986 7.28445 1.04402 7.6875 0.980183C7.8973 0.947006 8.1031 0.95516 8.3125 0.980183Z" fill="currentColor" />
            </svg>
          </button>
        </div>
      </div>
      <div className="dshDemo_composerDock" data-composer-dock="">
        <span className="dshDemo_dockNote">Static demo — no model calls</span>
      </div>
    </div>
  )
}

function NativeSidebar({ state, store, collapsed, onToggleWorkspace }) {
  const byId = new Map(state.sessions.map((item) => [item.id, item]))
  const groups = (state.workspaces.items || []).map((item) => {
    const id = item.workspaceId || item.id
    return {
      id,
      title: item.title || id,
      sessions: (item.sessionIds || []).map((sessionId) => byId.get(sessionId)).filter(Boolean)
    }
  })
  const listed = new Set()
  for (const group of groups) for (const session of group.sessions) listed.add(session.id)
  const archived = new Set(state.workspaces.archivedSessionIds || [])
  const ungrouped = state.sessions.filter((session) => !listed.has(session.id) && !archived.has(session.id))
  if (ungrouped.length) groups.push({ id: 'ungrouped', title: 'Ungrouped', sessions: ungrouped })

  return (
    <aside className="dshDemo_sidebarCol dshDemo_sidebar" data-sidebar="">
      <div className="dshDemo_brand dshDemo_rail">
        <strong>deepseek</strong> HARNESS
        <span className="dshDemo_brandNote"> demo</span>
      </div>
      <button
        type="button"
        className="dshDemo_newSession"
        aria-label="New session"
        onClick={() => store.create()}
      >New session</button>
      <div className="dshDemo_tree" role="tree" aria-label="Workspaces and sessions">
        {groups.map((group) => {
          const expanded = collapsed[group.id] !== true
          return (
            <div key={group.id} className="dshDemo_workspaceGroup">
              <div
                className="dshDemo_projectRow"
                data-row-key={`workspace:${group.id}`}
                role="treeitem"
                aria-expanded={expanded}
                tabIndex={0}
                onClick={() => onToggleWorkspace(group.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onToggleWorkspace(group.id)
                  }
                }}
              >
                <span className="dshDemo_folder" aria-hidden="true">{expanded ? '▾' : '▸'}</span>
                <span className="dshDemo_projectTitle dshDemo_title">{group.title}</span>
                {group.id !== 'ungrouped' && (
                  <button
                    type="button"
                    className="dshDemo_rowAction"
                    aria-label={`New session in ${group.title}`}
                    onClick={(event) => { event.stopPropagation(); store.create(group.id) }}
                  >+</button>
                )}
              </div>
              {expanded && group.sessions.map((session) => (
                <button
                  key={session.id}
                  type="button"
                  role="treeitem"
                  className={rowClass(session, state.currentId)}
                  data-row-key={`session:${session.id}`}
                  aria-selected={session.id === state.currentId}
                  onClick={() => store.select(session.id)}
                >
                  <span className="dshDemo_title">{session.title}</span>
                  <span className="dshDemo_time">{formatRowTime(session.updatedAt)}</span>
                </button>
              ))}
            </div>
          )
        })}
      </div>
      <div className="dshDemo_sidebarFoot">
        <button
          type="button"
          className="dshDemo_preset"
          aria-label={`Agent preset for this session: ${state.preset}`}
        >{state.preset}</button>
        <div role="menu" className="dshDemo_presetMenu" aria-label="Agent presets">
          {PRESETS.map((label) => (
            <button key={label} type="button" role="menuitem" onClick={() => store.setPreset(label)}>{label}</button>
          ))}
        </div>
        <button
          type="button"
          className="dshDemo_trigger dshDemo_rail"
          aria-label="Settings"
          aria-expanded={state.settingsOpen ? 'true' : 'false'}
          onClick={() => (state.settingsOpen ? store.closeSettings() : store.openSettings())}
        >Settings</button>
      </div>
    </aside>
  )
}

export function DemoShell({ store }) {
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
  const [collapsed, setCollapsed] = React.useState({})
  const current = state.sessions.find((item) => item.id === state.currentId) || null
  const messages = (current && state.messages[current.id]) || []

  React.useEffect(() => {
    if (!state.notice) return undefined
    const timer = window.setTimeout(() => store.setNotice(null), 4200)
    return () => window.clearTimeout(timer)
  }, [state.notice, store])

  React.useEffect(() => {
    if (!state.settingsOpen) return undefined
    window.dispatchEvent(new Event('dsh-demo-settings-slot'))
    return undefined
  }, [state.settingsOpen])

  const toggleWorkspace = (id) => {
    setCollapsed((prev) => Object.assign({}, prev, { [id]: !prev[id] }))
  }

  return (
    <div
      className={state.rightSidebar.open ? 'dshDemo_rightOpen dshDemo_frame' : 'dshDemo_frame'}
      id="dsh-demo-frame"
    >
      <NativeSidebar
        state={state}
        store={store}
        collapsed={collapsed}
        onToggleWorkspace={toggleWorkspace}
      />
      <div className="dshDemo_handle" aria-hidden="true" />
      {current ? (
        <main className="dshDemo_centerCol">
          <header className="dshDemo_header">
            <div className="dshDemo_titleRow">
              <span className="dshDemo_crumb">Demo</span>
              <span className="dshDemo_crumbSep"> / </span>
              <span className="dshDemo_crumbCurrent">{current.title}</span>
            </div>
            <div className="dshDemo_fallbackNav">
              <button type="button" className="dshDemo_primary" onClick={() => store.openSettings()}>Host Settings</button>
            </div>
            <button
              type="button"
              className="dshDemo_iconBtn dshDemo_rightOpener"
              aria-label="Open right sidebar"
              aria-expanded={state.rightSidebar.open ? 'true' : 'false'}
              onClick={() => store.toggleRightSidebar()}
            >⌸</button>
          </header>
          <div className="dshDemo_thread" aria-label="Conversation">
            {messages.length === 0
              ? <p className="dshDemo_dim">No messages in this session yet. Type below in the native composer and press Enter.</p>
              : messages.map((item, index) => (
                <article
                  key={`${item.role}-${index}`}
                  className={item.role === 'user' ? 'dshDemo_user_bubble' : 'dshDemo_assistant_bubble'}
                >{item.text}</article>
              ))}
          </div>
          <NativeComposer store={store} current={current} />
        </main>
      ) : (
        <main className="dshDemo_centerCol dshDemo_emptyCenter">
          <header className="dshDemo_header">
            <div className="dshDemo_titleRow"><span className="dshDemo_crumb">Demo</span></div>
            <div className="dshDemo_fallbackNav">
              <button type="button" className="dshDemo_primary" onClick={() => store.openSettings()}>Host Settings</button>
            </div>
            <button
              type="button"
              className="dshDemo_iconBtn dshDemo_rightOpener"
              aria-label="Open right sidebar"
              aria-expanded={state.rightSidebar.open ? 'true' : 'false'}
              onClick={() => store.toggleRightSidebar()}
            >⌸</button>
          </header>
          <div className="dshDemo_emptyState">
            <h1>DeepSeek Harness</h1>
            <p>Select a session in the sidebar, start a new one, or open a row from the gallery.</p>
            <button type="button" className="dshDemo_primary" onClick={() => store.create()}>New session</button>
          </div>
        </main>
      )}
      <aside className="dshDemo_detailsCol dshDemo_details">
        <h2>Details</h2>
        {current ? (
          <table>
            <tbody>
              <tr><th>Workspace</th><td>{current.workspace || '—'}</td></tr>
              <tr><th>Model</th><td>{current.model || '—'}</td></tr>
              <tr><th>Access</th><td>{current.permission || '—'}</td></tr>
              <tr><th>Messages</th><td>{String(current.messageCount || 0)}</td></tr>
            </tbody>
          </table>
        ) : <p className="dshDemo_dim">Select a session.</p>}
      </aside>
      <DemoRightSidebar state={state} store={store} />
      {state.settingsOpen && (
        <div className="dshDemo_settings dshDemo_dialog" role="dialog" aria-label="Host Settings">
          <div className="dshDemo_dialogHead">
            <h2 className="dshDemo_sectionTitle">Host Settings</h2>
            <button type="button" className="dshDemo_close" aria-label="Close" onClick={() => store.closeSettings()}>×</button>
          </div>
          <p className="dshDemo_dim">Plugin Market, provider API keys, and configuration files are not available in this static preview.</p>
          <button type="button" onClick={() => store.setNotice('Demo: configuration files are not available.')}>Open configuration file</button>
          <div id="dsh-demo-settings-slot" />
        </div>
      )}
      {state.notice && <div className="dshDemo_toast" role="status">{state.notice}</div>}
    </div>
  )
}

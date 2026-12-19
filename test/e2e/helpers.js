import { expect } from '@playwright/test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

export const catalog = JSON.parse(
  readFileSync(resolve(here, '../compat/catalog.json'), 'utf8')
)
export const sel = catalog.selectors
export const expectChrome = process.env.DSH_E2E_EXPECT_CHROME !== '0'
export const shotDir = resolve(here, '../../test-results/compat-screenshots')
export const PLUGIN_ERROR = /ds-hentai|exhentai/i

export function trackPageErrors(page) {
  const pageErrors = []
  page.on('pageerror', (err) => { pageErrors.push(String(err)) })
  return pageErrors
}

export function expectNoPluginErrors(pageErrors) {
  const pluginErrors = pageErrors.filter((msg) => PLUGIN_ERROR.test(msg))
  expect(pluginErrors, pluginErrors.join('\n') || 'plugin page errors').toEqual([])
}

export function trackRequests(page) {
  const requests = []
  page.on('request', (request) => {
    requests.push({
      url: request.url(),
      method: request.method(),
      body: request.postData() || ''
    })
  })
  return requests
}

/**
 * The suite never submits a prompt: native sending would reach a paid model.
 * Keep a guard so an accidental Enter/send click is reported as such instead of
 * silently spending a request.
 */
export function expectNoPromptRequests(requests) {
  const prompts = requests.filter((item) =>
    /\/api\/session\/prompt(?:\?|$)/.test(item.url)
    || /"method"\s*:\s*"session\/prompt"/.test(item.body)
  )
  expect(prompts, `unexpected prompt request(s): ${JSON.stringify(prompts)}`).toEqual([])
}

export async function waitForPlugin(page, timeout = 45_000) {
  await expect(page.locator(sel.installed)).toBeAttached({ timeout })
}

/**
 * DSH 0.2.x/0.3.x greets a fresh browser context with preview/onboarding
 * dialogs. They cover the chrome, so dismiss them before asserting real UI.
 * The overlay marker lands before the dialogs mount, hence the initial wait.
 * Prefer the dialog's own close control: Preview Notice's Continue button
 * advances into the separate "Get started" sign-in dialog on 0.3.x.
 */
async function topDialogState(page) {
  const dialog = page.locator('[role="dialog"]:visible').first()
  if (!(await dialog.count())) return { present: false, label: '' }
  return { present: true, label: (await dialog.getAttribute('aria-label')) || '' }
}

async function dismissTopDialog(page) {
  const before = await topDialogState(page)
  if (!before.present) return false
  const dialog = page.locator('[role="dialog"]:visible').first()
  const cont = dialog.getByRole('button', { name: /^(Continue|继续)$/i }).first()
  const labelledClose = dialog.locator('button[aria-label="Close"], button[aria-label="关闭"]').first()
  const namedClose = dialog.getByRole('button', { name: /^(Close|关闭)$/i }).first()
  // Preview Notice's Continue is its only real action (its headless modal
  // ignores a backdrop/X close, and 0.3.x then advances to "Get started").
  if (await cont.count()) {
    if (await cont.isDisabled()) {
      await page.waitForTimeout(200)
      return true
    }
    await cont.click({ timeout: 1_500 }).catch(() => {})
  } else if (await labelledClose.count()) await labelledClose.click({ timeout: 1_500 }).catch(() => {})
  else if (await namedClose.count()) await namedClose.click({ timeout: 1_500 }).catch(() => {})
  else await page.keyboard.press('Escape')
  // Wait for this step to actually advance (async acknowledge on the host)
  // or hand over to the next onboarding dialog before deciding again.
  const deadline = Date.now() + 2_400
  while (Date.now() < deadline) {
    await page.waitForTimeout(120)
    const after = await topDialogState(page)
    if (!after.present || after.label !== before.label) break
  }
  return true
}

export async function dismissFirstRun(page, options = {}) {
  const windowMs = options.windowMs ?? 3_500
  const settleMs = options.settleMs ?? 550
  const started = Date.now()
  let lastDismissedAt = 0
  let dismissed = 0
  while (Date.now() - started < windowMs && dismissed < 8) {
    const hasDialog = await dismissTopDialog(page)
    if (hasDialog) {
      lastDismissedAt = Date.now()
      dismissed += 1
      continue
    }
    if (dismissed > 0 && Date.now() - lastDismissedAt >= settleMs) return
    await page.waitForTimeout(120)
  }
}

export async function bootApp(page, options = {}) {
  const {
    expectActive = true,
    reload = false,
    quick = false
  } = options
  if (reload) await page.reload({ waitUntil: 'domcontentloaded' })
  else await page.goto('/', { waitUntil: 'domcontentloaded' })
  await waitForPlugin(page)
  // The rc.4 "Get started" onboarding step mounts about 2.4 s after boot in
  // every fresh browser context (the preview notice step may come first).
  // Keep the full window on reloads too; leaving it open marks #root inert
  // and would make every later click retry until timeout.
  await dismissFirstRun(page, quick ? { windowMs: 3_000, settleMs: 450 } : undefined)
  if (expectActive) {
    await expect(page.locator(sel.active)).toBeAttached({ timeout: 30_000 })
    await expect(page.locator(sel.chrome)).toBeVisible({ timeout: 30_000 })
    await page.waitForTimeout(250)
  } else {
    await page.waitForTimeout(150)
  }
}

async function postRpc(page, method, request) {
  const response = await page.request.post(new URL(`/api/${method}`, page.url()).href, {
    headers: { 'content-type': 'application/json' },
    data: {
      type: 'client-request',
      rpcId: randomUUID(),
      method,
      payload: { args: { request } }
    }
  })
  expect(response.ok(), `${method} HTTP ${response.status()}`).toBe(true)
  const body = await response.json().catch(() => ({}))
  expect(body.result?.ok, `${method}: ${JSON.stringify(body)}`).toBe(true)
  return body.result.value
}

// Register one workspace over an existing temp directory so seeded sessions
// attach to it (the composer's editable state and gallery filtering keys off
// workspace attachment, not just a cwd on the Session header).
export async function createWorkspace(page, path) {
  const value = await postRpc(page, 'workspace/create', { path })
  const workspaceId = value?.workspace?.workspaceId || value?.workspace?.id
  expect(workspaceId, 'workspace/create returned a workspace id').toBeTruthy()
  return String(workspaceId)
}

// Create one blank Session through the authenticated host RPC. This is the
// same `session/create` unary the native UI calls; seeding gives the gallery
// known conversations without sending a prompt or reaching a model.
export async function createBlankSession(page, request) {
  const value = await postRpc(page, 'session/create', typeof request === 'string' ? { cwd: request } : request)
  const sessionId = value?.sessionId || value?.id
  expect(sessionId, 'session/create returned a session id').toBeTruthy()
  return sessionId
}

export async function renameSession(page, sessionId, title) {
  await postRpc(page, 'session/rename', { sessionId, title })
}

export async function seedWorkspace(page, prefix, count = 1) {
  const dir = await mkdtemp(join(tmpdir(), `ds-hentai-e2e-${prefix}-`))
  const name = basename(dir)
  const workspaceId = await createWorkspace(page, dir)
  const ids = []
  for (let index = 0; index < count; index += 1) {
    const sessionId = await createBlankSession(page, { workspaceId })
    // A deterministic "chat" title/category keeps every seeded row visible
    // regardless of how the gallery's category chip filter narrows hashed
    // categories, and makes the row text identify the workspace too.
    await renameSession(page, sessionId, `${name} ${index + 1} chat`)
    ids.push(sessionId)
  }
  return { dir, name, workspaceId, ids }
}

export async function removeDirs(...dirs) {
  for (const dir of dirs.flat()) {
    await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}

export function chromeButton(page, name) {
  return page.locator(sel.chrome).getByRole('button', { name, exact: true }).first()
}

export async function goFrontPage(page) {
  const button = chromeButton(page, 'Front Page')
  await expect(button).toBeVisible({ timeout: 15_000 })
  await button.click()
  await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'index', { timeout: 15_000 })
  await expect(page.locator('.dsh-ex-index')).toBeVisible({ timeout: 15_000 })
  await page.waitForTimeout(150)
}

export async function openWorkspacesGallery(page) {
  const button = chromeButton(page, 'Workspaces')
  await expect(button).toBeVisible({ timeout: 15_000 })
  await button.click()
  await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'index', { timeout: 15_000 })
  await expect(page.locator('.dsh-ex-index')).toHaveAttribute('data-filter', 'workspaces', { timeout: 15_000 })
  await expect(page.locator('.dsh-ex-workspaces')).toBeVisible({ timeout: 15_000 })
}

export function galleryRows(page) {
  return page.locator('.dsh-ex-itg tbody tr')
}

export async function conversationSessionId(page) {
  return page.evaluate(() => {
    const node = document.querySelector('[data-conversation-content]')
    return node ? node.getAttribute('data-conversation-session') : null
  })
}

export async function waitForSessionView(page, sessionId) {
  await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'session', { timeout: 15_000 })
  const content = page.locator('[data-conversation-content]').first()
  if (sessionId) await expect(content).toHaveAttribute('data-conversation-session', sessionId, { timeout: 20_000 })
  else await expect(content).toHaveAttribute('data-conversation-session', /^session-/, { timeout: 20_000 })
  await expect(page.locator(sel.composerCard)).toBeVisible({ timeout: 15_000 })
}

export async function openGalleryRow(page, row) {
  await expect(row).toBeVisible({ timeout: 15_000 })
  await row.click()
  await waitForSessionView(page)
  await expect(page.locator('.dsh-ex-index')).toHaveCount(0, { timeout: 10_000 })
  return conversationSessionId(page)
}

export async function openSessionFromGallery(page, row) {
  await goFrontPage(page)
  return openGalleryRow(page, row)
}

export async function seedAndOpenSession(page, prefix) {
  const work = await seedWorkspace(page, prefix, 1)
  await bootApp(page, { reload: true, quick: true })
  const row = galleryRows(page).filter({ hasText: work.name }).first()
  const sessionId = await openSessionFromGallery(page, row)
  return { ...work, sessionId, row }
}

export async function setLocalStorage(page, key, value) {
  await page.evaluate(([name, val]) => {
    window.localStorage.setItem(name, val)
  }, [key, value])
}

export async function getBodyThemeToken(page, token) {
  return page.evaluate((name) => getComputedStyle(document.body).getPropertyValue(name).trim(), token)
}

export async function openNativePluginsPanel(page) {
  const button = page.locator([
    '[class*="_sidebarCol"] button[aria-label="Plugins"]',
    '[class*="_sidebarCol"] button[aria-label="插件"]',
    'button[aria-label="Plugins"]',
    'button[aria-label="插件"]'
  ].join(', ')).first()
  await expect(button).toBeAttached({ timeout: 15_000 })
  // The gallery hides the native sidebar column, so the host entry is clicked
  // programmatically — the same host navigation path a sidebar click runs.
  await button.evaluate((node) => node.click())
}

/**
 * External navigation started by the host's own workspace action rather than
 * the gallery. Blank sessions are only listed in the native sidebar while
 * current, so the stable host entry is the workspace row's "New session in
 * <name>" action. The gallery hides that column in index view, so dispatch the
 * click programmatically; React runs the same host handler a user click does.
 */
export async function externalStartSessionInWorkspace(page, workspaceName) {
  const result = await page.evaluate((name) => {
    const rows = [...document.querySelectorAll('[data-row-key^="workspace:"]')]
    const row = rows.find((node) => (node.textContent || '').includes(name))
    if (!row) return { ok: false, reason: 'workspace-row-missing' }
    const buttons = [...row.querySelectorAll('button[aria-label]')]
    const hit = buttons.find((node) =>
      /^(New session in |在.*新建会话)/.test(node.getAttribute('aria-label') || '')
    )
    if (!hit) {
      return { ok: false, reason: 'new-session-button-missing', labels: buttons.map((node) => node.getAttribute('aria-label')) }
    }
    hit.click()
    return { ok: true, label: hit.getAttribute('aria-label') }
  }, workspaceName)
  expect(result.ok, `external workspace new-session: ${JSON.stringify(result)}`).toBe(true)
  return result.label
}

export async function openNativeSettingsViaAccountMenu(page) {
  const account = page.locator('button[aria-label="Account menu"], button[aria-label="账号菜单"]').first()
  await expect(account).toBeAttached({ timeout: 15_000 })
  await account.evaluate((node) => {
    if (node.getAttribute('aria-expanded') !== 'true') node.click()
  })
  const item = page.getByRole('menuitem', { name: /^(Settings|设置)/ }).first()
  await expect(item).toBeVisible({ timeout: 10_000 })
  await item.click()
  await expect(page.getByRole('button', { name: /^(Light|浅色)$/ }).first()).toBeVisible({ timeout: 15_000 })
}

export async function openNativeGeneralSettings(page) {
  const account = page.locator('button[aria-label="Account menu"], button[aria-label="账号菜单"]').first()
  await expect(account).toBeVisible({ timeout: 15_000 })
  await account.click()
  const item = page.getByRole('menuitem', { name: /^(Settings|设置)/ }).first()
  await expect(item).toBeVisible({ timeout: 10_000 })
  await item.click()
  await expect(page.getByRole('button', { name: /^(Enable skin|启用皮肤)$/ }).first()).toBeVisible({ timeout: 15_000 })
}

export function skinTitlePattern() {
  return /(?:DsHentai|ExHentai)[^\n]*(?:gallery skin|画廊皮肤)|深色画廊皮肤/i
}

export function errorNotice(page) {
  return page.locator('[data-dsh-exhentai-notice="error"]')
}

import { expect, test } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import {
  bootApp,
  catalog,
  chromeButton,
  conversationSessionId,
  errorNotice,
  expectChrome,
  expectNoPluginErrors,
  expectNoPromptRequests,
  externalStartSessionInWorkspace,
  galleryRows,
  getBodyThemeToken,
  goFrontPage,
  openGalleryRow,
  openNativeGeneralSettings,
  openNativePluginsPanel,
  openNativeSettingsViaAccountMenu,
  openWorkspacesGallery,
  removeDirs,
  seedWorkspace,
  sel,
  setLocalStorage,
  shotDir,
  skinTitlePattern,
  trackPageErrors,
  trackRequests
} from './helpers.js'

test.describe.configure({ timeout: 120_000 })

test.beforeAll(async () => {
  await mkdir(shotDir, { recursive: true })
})

const THEME_VALUE = catalog.theme.tokenValue.replace('#', '').toLowerCase()

// 1x1 transparent PNG: the host only accepts real image media for image drafts.
const PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
)

test('stable layer: plugin applies cleanly and the legacy composer dock is gone', async ({ page }) => {
  const pageErrors = trackPageErrors(page)
  await bootApp(page)

  await expect(page.locator(sel.installed)).toBeAttached()
  await expect(page.locator(sel.active)).toBeAttached()
  await expect(page.locator(sel.style)).toBeAttached()
  const bg = await getBodyThemeToken(page, catalog.theme.token)
  expect(bg.toLowerCase()).toContain(THEME_VALUE)

  // The parallel composer dock, its mode marker, and its bridge are removed.
  await expect(page.locator('.dsh-ex-composer')).toHaveCount(0)
  await expect(page.locator('body[data-dsh-exhentai-composer]')).toHaveCount(0)

  await page.screenshot({ path: resolve(shotDir, 'active.png'), fullPage: true })

  if (expectChrome) {
    await expect(page.locator(sel.chrome)).toBeVisible()
    await page.screenshot({ path: resolve(shotDir, 'chrome.png'), fullPage: true })
  }

  expectNoPluginErrors(pageErrors)
})

test('chrome: Front Page is full width and composer mode is no longer a setting', async ({ page }) => {
  test.skip(!expectChrome, 'DSH_E2E_EXPECT_CHROME=0')
  const pageErrors = trackPageErrors(page)
  await bootApp(page)

  await expect(page.locator(sel.chrome)).toBeVisible({ timeout: 30_000 })
  await goFrontPage(page)
  await expect(chromeButton(page, 'Front Page')).toBeVisible()
  const index = page.locator('.dsh-ex-index')
  await expect(index).toBeVisible()
  const box = await index.boundingBox()
  const viewport = page.viewportSize()
  expect(box, 'gallery index box').toBeTruthy()
  expect(box.width).toBeGreaterThanOrEqual(viewport.width - 16)
  // Index view takes the full width: the native sidebar column steps aside.
  await expect.poll(async () => page.evaluate(() => {
    const node = document.querySelector('[class*="_sidebarCol"]')
    if (!node) return true
    const style = getComputedStyle(node)
    const rect = node.getBoundingClientRect()
    return style.visibility === 'hidden' || style.display === 'none' || rect.width <= 1
  }), { timeout: 10_000 }).toBe(true)

  await page.screenshot({ path: resolve(shotDir, 'front-page.png'), fullPage: true })

  // The skin Settings pane still exists, but no composer-mode selector remains.
  await chromeButton(page, 'Settings').click()
  await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'settings')
  await expect(page.locator(sel.chrome)).toContainText(/Gallery Skin|画廊皮肤|Front Page Display|首页显示|Appearance|外观/i)
  await expect(page.locator('[name="dsh-ex-composer"]')).toHaveCount(0)
  await expect(page.locator(sel.chrome)).not.toContainText(/Skin composer|Native composer|皮肤输入框|原生输入框/i)
  await expect(page.locator('body[data-dsh-exhentai-composer]')).toHaveCount(0)

  expectNoPluginErrors(pageErrors)
})

test('native composer: one skinned editor with host plugin slots unobstructed', async ({ page }) => {
  test.skip(!expectChrome, 'DSH_E2E_EXPECT_CHROME=0')
  const pageErrors = trackPageErrors(page)
  const requests = trackRequests(page)
  await bootApp(page)
  const work = await seedWorkspace(page, 'composer', 1)
  // The old composer preference must be ignored and never written back.
  await setLocalStorage(page, 'ds-hentai:composer', 'native')
  try {
    await bootApp(page, { reload: true, quick: true })
    const row = galleryRows(page).filter({ hasText: work.name }).first()
    await goFrontPage(page)
    await openGalleryRow(page, row)

    await expect(page.locator('.dsh-ex-composer')).toHaveCount(0)
    await expect(page.locator('body[data-dsh-exhentai-composer]')).toHaveCount(0)

    const seat = page.locator(sel.composerSeat).first()
    const card = page.locator(sel.composerCard).first()
    const input = page.locator(sel.composerInput).first()
    const dock = page.locator(sel.composerDock).first()
    await expect(seat).toBeVisible({ timeout: 20_000 })
    await expect(card).toBeVisible()
    await expect(input).toBeVisible()
    await expect(input).toHaveAttribute('contenteditable', 'true')
    await expect(dock).toBeAttached()

    // The injected stylesheet reaches the native composer hooks (the skin
    // paints the host card in place instead of mounting a parallel editor).
    const css = await page.locator(sel.style).first().textContent()
    expect(css).toMatch(/data-composer-(?:seat|card|input|dock)/)
    const cardBackground = await card.evaluate((node) => getComputedStyle(node).backgroundColor)
    expect(cardBackground).not.toBe('rgba(0, 0, 0, 0)')

    // Built-in host plugins own the composer slots. None of them may be
    // covered, hidden, or hit-tested away by the skin chrome.
    const commandsByName = card.getByRole('button', { name: /Add files or run commands|添加文件或调用指令/i })
    const model = card.getByRole('button', { name: /Select model|选择模型/i }).first()
    const permission = card.getByRole('button', { name: /Access mode|访问模式/i }).first()
    await expect(commandsByName.first()).toBeVisible()
    await expect(model).toBeVisible()
    await expect(permission).toBeVisible()
    await expect(card.locator('input[type="file"]')).toBeAttached()

    const hit = await page.evaluate(() => {
      const composerCard = document.querySelector('[data-composer-card]')
      const inputNode = document.querySelector('[data-composer-input]')
      const targets = [
        inputNode,
        ...composerCard.querySelectorAll('button[aria-label]')
      ].filter(Boolean)
      return targets.map((target) => {
        const rect = target.getBoundingClientRect()
        const x = rect.left + rect.width / 2
        const y = rect.top + rect.height / 2
        const at = document.elementFromPoint(x, y)
        return {
          label: target.getAttribute('aria-label') || target.tagName,
          inCard: !!(at && composerCard.contains(at)),
          inChrome: !!(at && at.closest('.dsh-ex-chrome')),
          reachable: !!(at && (at === target || target.contains(at) || at.contains(target)))
        }
      })
    })
    expect(hit.length, 'composer plugin controls sampled').toBeGreaterThanOrEqual(3)
    for (const item of hit) {
      expect(item.inCard, `${item.label} is covered by the skin`).toBe(true)
      expect(item.inChrome, `${item.label} is covered by skin chrome`).toBe(false)
      expect(item.reachable, `${item.label} is not the element under its own center`).toBe(true)
    }

    // Typing stays in the native editor. No Enter/send is issued, so no model
    // request can happen; the request guard below also enforces that.
    await input.click()
    await page.keyboard.type('draft kept local; never sent')
    await expect(input).toContainText('draft kept local; never sent')
    await page.keyboard.press('Control+A')
    await page.keyboard.press('Backspace')
    await expect(input).not.toContainText('draft kept local; never sent')

    await page.screenshot({ path: resolve(shotDir, 'native-composer.png'), fullPage: true })
    expectNoPromptRequests(requests)
    expectNoPluginErrors(pageErrors)
  } finally {
    await removeDirs(work.dir)
  }
})

test('native composer: attachments use the host draft slot and release cleanly', async ({ page }) => {
  test.skip(!expectChrome, 'DSH_E2E_EXPECT_CHROME=0')
  const pageErrors = trackPageErrors(page)
  const requests = trackRequests(page)
  await bootApp(page)
  const work = await seedWorkspace(page, 'attach', 1)
  try {
    await bootApp(page, { reload: true, quick: true })
    await goFrontPage(page)
    await openGalleryRow(page, galleryRows(page).filter({ hasText: work.name }).first())

    const card = page.locator(sel.composerCard).first()
    await expect(card.locator('input[type="file"]')).toBeAttached({ timeout: 15_000 })
    await card.locator('input[type="file"]').setInputFiles({
      name: 'pixel.png',
      mimeType: 'image/png',
      buffer: PIXEL_PNG
    })

    // The host's conversation.input.attachments slot renders the image draft,
    // not the deleted skin Files panel.
    const preview = card.locator('img[src^="blob:"]').first()
    await expect(preview).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('.dsh-ex-files')).toHaveCount(0)

    const remove = card.getByRole('button', { name: /^(Remove image|移除图片)/i }).first()
    await expect(remove).toBeVisible({ timeout: 10_000 })
    await remove.click()
    await expect(card.locator('img[src^="blob:"]')).toHaveCount(0, { timeout: 10_000 })

    expectNoPromptRequests(requests)
    expectNoPluginErrors(pageErrors)
  } finally {
    await removeDirs(work.dir)
  }
})

test('gallery: full-width search, page navigation, scroll, and return to the session', async ({ page }) => {
  test.skip(!expectChrome, 'DSH_E2E_EXPECT_CHROME=0')
  const pageErrors = trackPageErrors(page)
  const requests = trackRequests(page)
  await bootApp(page)
  const work = await seedWorkspace(page, 'pages', 26)
  try {
    await bootApp(page, { reload: true, quick: true })
    await goFrontPage(page)

    const index = page.locator('.dsh-ex-index')
    const viewport = page.viewportSize()
    const box = await index.boundingBox()
    expect(box).toBeTruthy()
    expect(box.width).toBeGreaterThanOrEqual(viewport.width - 16)

    const searchInput = page.locator('.dsh-ex-search-row').getByLabel('Search sessions')
    await expect(searchInput).toBeVisible()
    await searchInput.fill(work.name)
    await page.locator('.dsh-ex-search-row').getByRole('button', { name: 'Search', exact: true }).click()

    // 26 sessions in one workspace → 25 on page one, 1 on page two.
    await expect(galleryRows(page)).toHaveCount(25, { timeout: 15_000 })
    const nav = page.locator('.dsh-ex-searchnav')
    await expect(nav).toContainText(/1\s*\/\s*2/)
    await nav.getByRole('button', { name: 'Next >' }).click()
    await expect(galleryRows(page)).toHaveCount(1, { timeout: 10_000 })
    await expect(nav).toContainText(/2\s*\/\s*2/)
    await expect(nav.getByRole('button', { name: 'Next >' })).toBeDisabled()
    await expect(nav.getByRole('button', { name: '< Prev' })).toBeEnabled()

    await nav.getByRole('button', { name: '< Prev' }).click()
    await expect(galleryRows(page)).toHaveCount(25, { timeout: 10_000 })
    await expect(nav).toContainText(/1\s*\/\s*2/)

    // The full-width index remains a real scroll container.
    const scroll = await index.evaluate((node) => {
      node.scrollTop = node.scrollHeight
      return {
        overflow: getComputedStyle(node).overflowY,
        scrollHeight: node.scrollHeight,
        clientHeight: node.clientHeight,
        scrollTop: node.scrollTop
      }
    })
    expect(scroll.scrollHeight).toBeGreaterThan(scroll.clientHeight)
    expect(scroll.scrollTop).toBeGreaterThan(0)
    await expect(galleryRows(page).last()).toBeInViewport({ timeout: 5_000 })
    const savedScroll = scroll.scrollTop

    const openedId = await openGalleryRow(page, galleryRows(page).last())
    await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'session')
    await expect(page.locator(sel.currentSession)).toHaveCount(0)

    // Front Page from a session restores the last gallery view: filter, query,
    // page and scroll survive, and Return to session is offered.
    await goFrontPage(page)
    await expect(searchInput).toHaveValue(work.name)
    await expect(page.locator('.dsh-ex-searchnav')).toContainText(/1\s*\/\s*2/)
    await expect(galleryRows(page)).toHaveCount(25, { timeout: 15_000 })
    await expect.poll(
      async () => page.locator('.dsh-ex-index').evaluate((node) => node.scrollTop),
      { timeout: 5_000 }
    ).toBeGreaterThan(savedScroll - 80)
    const back = page.locator(sel.currentSession).first()
    await expect(back).toBeVisible({ timeout: 10_000 })
    await expect(back).toHaveAttribute('data-dsh-exhentai-current-session', 'true')
    await expect(back).toContainText(/Back to session|返回会话/i)
    await back.click()
    await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'session', { timeout: 15_000 })
    await expect(page.locator('[data-conversation-content]').first()).toHaveAttribute(
      'data-conversation-session',
      openedId,
      { timeout: 15_000 }
    )
    await expect(page.locator(sel.composerCard).first()).toBeVisible({ timeout: 15_000 })
    await expect(page.locator(sel.currentSession)).toHaveCount(0, { timeout: 5_000 })

    // Clicking Front Page while already in the gallery (not coming from the
    // session view) is an explicit reset to all sessions, page one, top scroll.
    await goFrontPage(page)
    await expect(searchInput).toHaveValue(work.name)
    await goFrontPage(page)
    await expect(searchInput).toHaveValue('')
    await expect(page.locator('.dsh-ex-searchnav')).toContainText(/1\s*\//)
    await expect.poll(
      async () => page.locator('.dsh-ex-index').evaluate((node) => node.scrollTop),
      { timeout: 5_000 }
    ).toBe(0)

    // Settings -> Front Page also resets instead of restoring the old query.
    await searchInput.fill(work.name)
    await page.locator('.dsh-ex-search-row').getByRole('button', { name: 'Search', exact: true }).click()
    await expect(galleryRows(page)).toHaveCount(25, { timeout: 15_000 })
    await chromeButton(page, 'Settings').click()
    await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'settings')
    await goFrontPage(page)
    await expect(searchInput).toHaveValue('')
    await expect(page.locator('.dsh-ex-searchnav')).toContainText(/1\s*\//)
    await expect(page.locator('.dsh-ex-index')).toHaveAttribute('data-filter', 'all')

    await page.screenshot({ path: resolve(shotDir, 'gallery-full.png'), fullPage: true })
    expectNoPromptRequests(requests)
    expectNoPluginErrors(pageErrors)
  } finally {
    await removeDirs(work.dir)
  }
})

test('gallery: Workspaces opens the gallery filter and narrows rows by workspace', async ({ page }) => {
  test.skip(!expectChrome, 'DSH_E2E_EXPECT_CHROME=0')
  const pageErrors = trackPageErrors(page)
  await bootApp(page)
  const alpha = await seedWorkspace(page, 'ws-alpha', 2)
  const beta = await seedWorkspace(page, 'ws-beta', 1)
  try {
    await bootApp(page, { reload: true, quick: true })
    await openWorkspacesGallery(page)

    // Workspaces is an in-gallery filter, not a jump to the native panel.
    await expect(chromeButton(page, 'Workspaces')).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('.dsh-ex-ido .dsh-ex-workspaces')).toBeVisible()
    await expect(page.locator('.dsh-ex-index')).toHaveAttribute('data-filter', 'workspaces')

    const all = page.locator('button.dsh-ex-workspace[data-dsh-exhentai-workspace="all"]')
    await expect(all).toBeVisible()
    await expect(all).toHaveAttribute('aria-pressed', 'true')
    await expect(all).toHaveAttribute('data-active', 'true')

    const alphaButton = page.locator(sel.workspaceFilter).filter({ hasText: alpha.name }).first()
    await expect(alphaButton).toBeVisible({ timeout: 15_000 })
    await alphaButton.click()
    await expect(alphaButton).toHaveAttribute('aria-pressed', 'true')
    await expect(alphaButton).toHaveAttribute('data-active', 'true')
    await expect(all).toHaveAttribute('aria-pressed', 'false')
    await expect(galleryRows(page)).toHaveCount(2, { timeout: 15_000 })

    const betaButton = page.locator(sel.workspaceFilter).filter({ hasText: beta.name }).first()
    await expect(betaButton).toBeVisible({ timeout: 15_000 })
    await betaButton.click()
    await expect(betaButton).toHaveAttribute('aria-pressed', 'true')
    await expect(galleryRows(page)).toHaveCount(1, { timeout: 15_000 })

    await all.click()
    await expect(all).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(async () => galleryRows(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(3)

    // The workspace filter survives returning from a session, but clicking
    // Front Page while on the gallery (or from Settings) resets it.
    await alphaButton.click()
    await expect(galleryRows(page)).toHaveCount(2, { timeout: 15_000 })
    await openGalleryRow(page, galleryRows(page).first())
    await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'session')
    await goFrontPage(page)
    await expect(page.locator('.dsh-ex-index')).toHaveAttribute('data-filter', 'workspaces')
    await expect(alphaButton).toHaveAttribute('aria-pressed', 'true')
    await expect(galleryRows(page)).toHaveCount(2, { timeout: 15_000 })
    await goFrontPage(page)
    await expect(page.locator('.dsh-ex-index')).toHaveAttribute('data-filter', 'all')
    await expect(all).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(async () => galleryRows(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(3)

    await page.screenshot({ path: resolve(shotDir, 'workspaces.png'), fullPage: true })
    expectNoPluginErrors(pageErrors)
  } finally {
    await removeDirs(alpha.dir, beta.dir)
  }
})

test('chrome: New Session opens the native composer', async ({ page }) => {
  test.skip(!expectChrome, 'DSH_E2E_EXPECT_CHROME=0')
  const pageErrors = trackPageErrors(page)
  const requests = trackRequests(page)
  await bootApp(page)
  const work = await seedWorkspace(page, 'new-session', 1)
  try {
    await bootApp(page, { reload: true, quick: true })
    await goFrontPage(page)
    await chromeButton(page, 'New Session').click()
    await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'session', { timeout: 15_000 })
    await expect(page.locator('.dsh-ex-index')).toHaveCount(0)
    await expect(page.locator(sel.composerCard).first()).toBeVisible({ timeout: 15_000 })
    await expect(page.locator(sel.composerInput).first()).toBeVisible()
    expectNoPromptRequests(requests)
    expectNoPluginErrors(pageErrors)
  } finally {
    await removeDirs(work.dir)
  }
})

test('chrome: Fork a blank session reports the host refusal and stays in the gallery', async ({ page }) => {
  test.skip(!expectChrome, 'DSH_E2E_EXPECT_CHROME=0')
  const pageErrors = trackPageErrors(page)
  const requests = trackRequests(page)
  await bootApp(page)
  const work = await seedWorkspace(page, 'fork', 1)
  try {
    await bootApp(page, { reload: true, quick: true })
    await goFrontPage(page)
    const row = galleryRows(page).filter({ hasText: work.name }).first()
    await expect(row).toBeVisible({ timeout: 15_000 })
    await row.getByRole('button', { name: 'Fork', exact: true }).click()

    // The Fork action must go through the host uiWorkspace path.
    await expect.poll(
      () => requests.some((item) => /\/api\/session\/fork(?:\?|$)/.test(item.url)),
      { timeout: 15_000 }
    ).toBe(true)

    // A blank session has no completed turn, so the host refuses; the skin
    // must surface the failure and keep the gallery rather than switch to an
    // empty/previous session.
    const notice = errorNotice(page).first()
    await expect(notice).toBeVisible({ timeout: 15_000 })
    await expect(notice).toContainText(/Could not fork session|无法分叉/i)
    await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'index')
    await expect(page.locator('.dsh-ex-index')).toBeVisible()
    expectNoPromptRequests(requests)
    expectNoPluginErrors(pageErrors)
  } finally {
    await removeDirs(work.dir)
  }
})

test('chrome: Archive stays on the gallery list and drops the return action when no session is current', async ({ page }) => {
  test.skip(!expectChrome, 'DSH_E2E_EXPECT_CHROME=0')
  const pageErrors = trackPageErrors(page)
  await bootApp(page)
  const work = await seedWorkspace(page, 'archive', 1)
  const next = await seedWorkspace(page, 'archive-next', 1)
  try {
    await bootApp(page, { reload: true, quick: true })
    await goFrontPage(page)
    const row = galleryRows(page).filter({ hasText: work.name }).first()
    await openGalleryRow(page, row)
    await goFrontPage(page)

    // The archived session is the current one, so Return is offered now.
    await expect(page.locator(sel.currentSession).first()).toBeVisible({ timeout: 10_000 })

    const toArchive = galleryRows(page).filter({ hasText: work.name }).first()
    await expect(toArchive).toBeVisible({ timeout: 15_000 })
    await toArchive.getByRole('button', { name: 'Archive', exact: true }).click()

    await expect(toArchive).toHaveCount(0, { timeout: 15_000 })
    await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'index')
    await expect(page.locator('.dsh-ex-index')).toBeVisible()
    // Archiving the current session clears the host current id: no invalid
    // "Back to session" action may remain.
    await expect(page.locator(sel.currentSession)).toHaveCount(0, { timeout: 15_000 })
    await expect(errorNotice(page)).toHaveCount(0)

    // With no current Session, an external host navigation must still leave
    // the gallery instead of keeping a stale index on screen.
    await externalStartSessionInWorkspace(page, next.name)
    await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'session', { timeout: 15_000 })
    await expect(page.locator('[data-conversation-content]').first()).toHaveAttribute(
      'data-conversation-session',
      /^session-/,
      { timeout: 20_000 }
    )
    expect(await conversationSessionId(page)).not.toBe(work.ids[0])
    await expect(page.locator('.dsh-ex-index')).toHaveCount(0)
    expectNoPluginErrors(pageErrors)
  } finally {
    await removeDirs(work.dir, next.dir)
  }
})

test('navigation: host panels and external session switches collapse the gallery; Front Page returns', async ({ page }) => {
  test.skip(!expectChrome, 'DSH_E2E_EXPECT_CHROME=0')
  const pageErrors = trackPageErrors(page)
  const requests = trackRequests(page)
  await bootApp(page)
  const alpha = await seedWorkspace(page, 'nav-alpha', 1)
  const beta = await seedWorkspace(page, 'nav-beta', 1)
  try {
    await bootApp(page, { reload: true, quick: true })
    await goFrontPage(page)
    await openGalleryRow(page, galleryRows(page).filter({ hasText: alpha.name }).first())
    const firstId = await conversationSessionId(page)
    await goFrontPage(page)

    // Opening a native main panel from the gallery (Plugins lives in the
    // hidden native sidebar) is external navigation: the gallery collapses,
    // the host panel is visible, and the native-page flag is published.
    await openNativePluginsPanel(page)
    await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-native-page', 'true', { timeout: 15_000 })
    await expect(page.locator('[data-plugin-panel]')).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'session', { timeout: 15_000 })
    await expect(page.locator('.dsh-ex-index')).toHaveCount(0)
    await expect(chromeButton(page, 'Front Page')).toBeVisible()

    // The top nav still returns to the gallery and closes the host panel.
    await chromeButton(page, 'Front Page').click()
    await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'index', { timeout: 15_000 })
    await expect(page.locator('body')).not.toHaveAttribute('data-dsh-exhentai-native-page', 'true')
    await expect(page.locator('[data-plugin-panel]')).toBeHidden({ timeout: 10_000 })
    await expect(page.locator('.dsh-ex-index')).toBeVisible()

    // A session switch the skin did not initiate (native sidebar row) must
    // also leave the gallery instead of keeping a stale index on screen.
    await externalStartSessionInWorkspace(page, beta.name)
    await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'session', { timeout: 15_000 })
    await expect(page.locator('[data-conversation-content]').first()).toHaveAttribute(
      'data-conversation-session',
      /^session-/,
      { timeout: 20_000 }
    )
    expect(await conversationSessionId(page)).not.toBe(firstId)
    await expect(page.locator('.dsh-ex-index')).toHaveCount(0)

    expectNoPromptRequests(requests)
    expectNoPluginErrors(pageErrors)
  } finally {
    await removeDirs(alpha.dir, beta.dir)
  }
})

test('sidebar: native sidebar is on and skinned by default; explicit off persists and top nav still switches sessions', async ({ page }) => {
  test.skip(!expectChrome, 'DSH_E2E_EXPECT_CHROME=0')
  const pageErrors = trackPageErrors(page)
  const requests = trackRequests(page)
  await bootApp(page)
  const alpha = await seedWorkspace(page, 'side-alpha', 1)
  const beta = await seedWorkspace(page, 'side-beta', 1)
  try {
    await bootApp(page, { reload: true, quick: true })
    await goFrontPage(page)
    await openGalleryRow(page, galleryRows(page).filter({ hasText: alpha.name }).first())
    await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-sidebar', 'on')
    const sidebarCol = page.locator('[class*="_sidebarCol"]').first()
    await expect(sidebarCol).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('[data-sidebar-toggle]').first()).toBeVisible()
    await expect(page.locator(sel.composerCard).first()).toBeVisible()
    await page.screenshot({ path: resolve(shotDir, 'sidebar-on.png'), fullPage: true })

    // Explicitly keep the native sidebar off across a reload.
    await setLocalStorage(page, 'ds-hentai:native-sidebar', 'off')
    await bootApp(page, { reload: true, quick: true })
    await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-sidebar', 'off')
    await expect.poll(async () => page.evaluate(() => {
      const node = document.querySelector('[class*="_sidebarCol"]')
      if (!node) return true
      const style = getComputedStyle(node)
      const rect = node.getBoundingClientRect()
      return style.display === 'none' || style.visibility === 'hidden' || rect.width <= 1 || rect.height <= 1
    }), { timeout: 10_000 }).toBe(true)
    await expect(page.locator(sel.chrome)).toBeVisible()
    await expect(page.locator(sel.composerCard).first()).toBeVisible({ timeout: 15_000 })

    // Turning the left sidebar off must not hide the native right sidebar:
    // its opener still opens a right pane beside the conversation.
    const rightOpener = page.getByRole('button', { name: /Open right sidebar|打开右侧边栏/i }).first()
    await expect(rightOpener).toBeVisible({ timeout: 10_000 })
    await rightOpener.click()
    await expect(page.locator('[data-sidebar-right-panel][data-sidebar-right-open]').first()).toBeVisible({ timeout: 10_000 })
    expect(await page.evaluate(() => {
      const col = document.querySelector('[class*="_rightbarCol"], [data-rightbar-col]')
      return col ? col.getBoundingClientRect().width : 0
    })).toBeGreaterThan(0)

    // With the sidebar hidden, the top nav remains the way to switch sessions.
    const firstId = await conversationSessionId(page)
    await goFrontPage(page)
    await expect(page.locator(sel.chrome)).toBeVisible()
    const second = galleryRows(page).filter({ hasText: beta.name }).first()
    await expect(second).toBeVisible({ timeout: 15_000 })
    await second.click()
    await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'session', { timeout: 15_000 })
    await expect(page.locator('[data-conversation-content]').first()).toHaveAttribute(
      'data-conversation-session',
      beta.ids[0],
      { timeout: 20_000 }
    )
    expect(await conversationSessionId(page)).not.toBe(firstId)
    await expect(page.locator(sel.composerCard).first()).toBeVisible()

    // The return action also works while the sidebar preference is off.
    await goFrontPage(page)
    await expect(page.locator(sel.currentSession).first()).toBeVisible({ timeout: 10_000 })
    await page.locator(sel.currentSession).first().click()
    await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'session', { timeout: 15_000 })

    expectNoPromptRequests(requests)
    expectNoPluginErrors(pageErrors)
  } finally {
    await removeDirs(alpha.dir, beta.dir)
  }
})

test('theme: external Appearance change is not reclaimed after the startup window; native General re-enables the skin', async ({ page }) => {
  test.skip(!expectChrome, 'DSH_E2E_EXPECT_CHROME=0')
  const pageErrors = trackPageErrors(page)
  const requests = trackRequests(page)
  await bootApp(page)

  // Startup restoration still works when the skin is enabled.
  await bootApp(page, { reload: true, quick: true })
  await expect(page.locator(sel.active)).toBeAttached({ timeout: 20_000 })
  expect((await getBodyThemeToken(page, catalog.theme.token)).toLowerCase()).toContain(THEME_VALUE)

  // Let the startup stabilization window pass before switching from the host.
  await page.waitForTimeout(3_000)

  await openNativeSettingsViaAccountMenu(page)
  // The small native settings page carries the same General item row as the
  // old Open Host Settings test, and the host Appearance controls.
  await expect(page.getByText(skinTitlePattern()).first()).toBeVisible({ timeout: 15_000 })
  await expect(page.locator(sel.chrome)).toBeVisible()
  await page.getByRole('button', { name: /^(Light|浅色)$/ }).first().click()

  await expect(page.locator(sel.active)).toHaveCount(0, { timeout: 10_000 })
  await expect(page.locator(sel.chrome)).toHaveCount(0, { timeout: 10_000 })
  expect((await getBodyThemeToken(page, catalog.theme.token)).toLowerCase()).not.toContain(THEME_VALUE)

  // The old bug re-asserted the skin right after the host switched.
  await page.waitForTimeout(3_200)
  await expect(page.locator(sel.active)).toHaveCount(0)
  expect((await getBodyThemeToken(page, catalog.theme.token)).toLowerCase()).not.toContain(THEME_VALUE)
  expect(await page.evaluate(() => localStorage.getItem('ds-hentai:enabled'))).toBe('off')

  // Disabling persists across reload: startup restore must not steal the
  // external theme back.
  await bootApp(page, { reload: true, quick: true, expectActive: false })
  await page.waitForTimeout(3_000)
  await expect(page.locator(sel.active)).toHaveCount(0)
  await expect(page.locator(sel.chrome)).toHaveCount(0)
  expect((await getBodyThemeToken(page, catalog.theme.token)).toLowerCase()).not.toContain(THEME_VALUE)

  // Re-enable from the native General row, then verify the palette returns.
  await openNativeGeneralSettings(page)
  await page.getByRole('button', { name: /^(Enable skin|启用皮肤)$/ }).first().click()
  await expect(page.locator(sel.active)).toBeAttached({ timeout: 15_000 })
  await expect(page.locator(sel.chrome)).toBeVisible({ timeout: 15_000 })
  expect((await getBodyThemeToken(page, catalog.theme.token)).toLowerCase()).toContain(THEME_VALUE)
  expect(await page.evaluate(() => localStorage.getItem('ds-hentai:enabled'))).toBe('on')

  // Clicking the host's already-persisted Appearance choice (Light) is still a
  // deliberate user switch: the settings snapshot does not refresh first, so
  // it must yield instead of being mistaken for a host settings sync.
  const light = page.getByRole('button', { name: /^(Light|浅色)$/ }).first()
  if (await light.count()) {
    await expect(light).toBeVisible({ timeout: 10_000 })
    await light.click()
    await expect(page.locator(sel.active)).toHaveCount(0, { timeout: 10_000 })
    await page.waitForTimeout(1_800)
    await expect(page.locator(sel.active)).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('ds-hentai:enabled'))).toBe('off')
  }

  expectNoPromptRequests(requests)
  expectNoPluginErrors(pageErrors)
})

test('settings: Open Host Settings from the skin reaches the native General row', async ({ page }) => {
  test.skip(!expectChrome, 'DSH_E2E_EXPECT_CHROME=0')
  const pageErrors = trackPageErrors(page)
  await bootApp(page)
  await chromeButton(page, 'Settings').click()
  await expect(page.locator('body')).toHaveAttribute('data-dsh-exhentai-view', 'settings')
  const openHost = page.locator(sel.chrome).getByRole('button', { name: /Open Host Settings|打开宿主设置/i }).first()
  await expect(openHost).toBeVisible({ timeout: 10_000 })
  await openHost.click()
  await expect(page.getByText(skinTitlePattern()).first()).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('button', { name: /^(Enable skin|启用皮肤)$/ }).first()).toBeVisible({ timeout: 10_000 })
  expectNoPluginErrors(pageErrors)
})

test('narrow viewport: gallery, native composer, and top-nav switching stay reachable and unoccluded', async ({ page }) => {
  test.skip(!expectChrome, 'DSH_E2E_EXPECT_CHROME=0')
  await page.setViewportSize({ width: 390, height: 844 })
  const pageErrors = trackPageErrors(page)
  const requests = trackRequests(page)
  await bootApp(page)
  const alpha = await seedWorkspace(page, 'narrow-alpha', 1)
  const beta = await seedWorkspace(page, 'narrow-beta', 1)
  try {
    await bootApp(page, { reload: true, quick: true })
    await goFrontPage(page)
    await expect(page.locator(sel.chrome)).toBeVisible()
    await expect(page.locator('.dsh-ex-index')).toBeVisible()
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth
    }))
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 2)
    // A narrow-screen drawer mask must never cover the full-width gallery.
    await expect.poll(async () => page.evaluate(() => {
      const mask = document.querySelector('[data-sidebar-mask]')
      if (!mask) return true
      const style = getComputedStyle(mask)
      const rect = mask.getBoundingClientRect()
      return style.display === 'none' || style.visibility === 'hidden'
        || rect.width <= 1 || rect.height <= 1 || style.pointerEvents === 'none'
    }), { timeout: 5_000 }).toBe(true)

    // Search stays operable at the narrow width.
    const searchInput = page.locator('.dsh-ex-search-row').getByLabel('Search sessions')
    await expect(searchInput).toBeVisible({ timeout: 15_000 })
    await searchInput.fill(alpha.name)
    await page.locator('.dsh-ex-search-row').getByRole('button', { name: 'Search', exact: true }).click()
    await expect(galleryRows(page)).toHaveCount(1, { timeout: 15_000 })
    await page.locator('.dsh-ex-search-row').getByRole('button', { name: 'Clear', exact: true }).click()
    await expect.poll(async () => galleryRows(page).count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2)
    await page.screenshot({ path: resolve(shotDir, 'narrow-gallery.png'), fullPage: true })

    await openGalleryRow(page, galleryRows(page).filter({ hasText: alpha.name }).first())
    const card = page.locator(sel.composerCard).first()
    const input = page.locator(sel.composerInput).first()
    await expect(card).toBeVisible({ timeout: 20_000 })
    await expect(input).toBeVisible()
    const rect = await card.boundingBox()
    expect(rect, 'narrow composer box').toBeTruthy()
    expect(rect.x).toBeGreaterThanOrEqual(-1)
    expect(rect.x + rect.width).toBeLessThanOrEqual(390 + 1)
    expect(rect.y).toBeGreaterThanOrEqual(-1)
    expect(rect.y + rect.height).toBeLessThanOrEqual(844 + 1)

    const hit = await page.evaluate(() => {
      const composerCard = document.querySelector('[data-composer-card]')
      const inputNode = document.querySelector('[data-composer-input]')
      const rect = inputNode.getBoundingClientRect()
      const at = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
      return {
        inCard: !!(at && composerCard.contains(at)),
        inChrome: !!(at && at.closest('.dsh-ex-chrome')),
        reachable: !!(at && (at === inputNode || inputNode.contains(at) || at.contains(inputNode)))
      }
    })
    expect(hit.inCard, 'native input covered by skin').toBe(true)
    expect(hit.inChrome, 'native input covered by chrome').toBe(false)
    expect(hit.reachable, 'native input is not the element under its own center').toBe(true)
    const sidebarOverlap = await page.evaluate(() => {
      const sidebar = document.querySelector('[class*="_sidebarCol"]')
      if (!sidebar) return false
      const frame = document.querySelector('[data-sidebar-drawer]')
      if (frame && frame.hasAttribute('data-sidebar-collapsed')) return false
      const style = getComputedStyle(sidebar)
      if (style.display === 'none' || style.visibility === 'hidden') return false
      const rect = sidebar.getBoundingClientRect()
      const inputNode = document.querySelector('[data-composer-input]')
      const inputRect = inputNode.getBoundingClientRect()
      return rect.width > 1 && rect.height > 1 && rect.right > inputRect.left && rect.left < inputRect.right
        && rect.bottom > inputRect.top && rect.top < inputRect.bottom
    })
    expect(sidebarOverlap, 'sidebar overlaps the native composer on narrow screens').toBe(false)
    await page.screenshot({ path: resolve(shotDir, 'narrow-composer.png'), fullPage: true })

    // Top nav remains a working way to switch sessions at narrow widths.
    const firstId = await conversationSessionId(page)
    await goFrontPage(page)
    await expect(chromeButton(page, 'Settings')).toBeVisible()
    await openGalleryRow(page, galleryRows(page).filter({ hasText: beta.name }).first())
    await expect(page.locator('[data-conversation-content]').first()).toHaveAttribute(
      'data-conversation-session',
      beta.ids[0],
      { timeout: 20_000 }
    )
    expect(await conversationSessionId(page)).not.toBe(firstId)
    await expect(card).toBeVisible()

    expectNoPromptRequests(requests)
    expectNoPluginErrors(pageErrors)
  } finally {
    await removeDirs(alpha.dir, beta.dir)
  }
})

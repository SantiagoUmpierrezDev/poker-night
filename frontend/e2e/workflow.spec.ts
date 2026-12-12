import { expect, test } from '@playwright/test'
import { addGroupPlayers, cashOut, createGroup, playerRow, startGame, uid } from './helpers'

test('creates a group, adds players and rejects a duplicate name', async ({ page }) => {
  const { name } = await createGroup(page, { buyIn: '200', refills: 2, currency: 'USD' })
  await expect(page.getByText('Buy-in $200, 2 refills')).toBeVisible()
  await expect(page.getByText('No players yet.')).toBeVisible()

  await addGroupPlayers(page, ['Ann', 'Bob'])
  await expect(page.getByLabel('Player name')).toHaveValue('')

  await page.getByLabel('Player name').fill('ann')
  await page.getByRole('button', { name: 'Add player' }).click()
  await expect(page.getByRole('alert')).toHaveText('A player with that name already exists in this group.')

  await page.goto('/')
  await expect(page.getByRole('link', { name })).toBeVisible()
  await page.getByRole('button', { name: `Remove ${name} from my groups` }).click()
  await expect(page.getByRole('link', { name })).toHaveCount(0)
})

test('starts a game and the pot is players x buy-in', async ({ page }) => {
  await createGroup(page, { buyIn: '100' })
  await startGame(page, ['Ann', 'Bob', 'Cy'])
  await expect(page.getByTestId('bank-total')).toHaveText('$300')
  await expect(page.getByText('3 buy-ins')).toBeVisible()
  await expect(page.getByRole('button', { name: '+ Refill' })).toHaveCount(3)
  // The group page now offers the game in progress.
  await page.getByRole('link', { name: 'Back' }).click()
  await expect(page.getByText('Game in progress')).toBeVisible()
})

test('refills update the pot, warn near the limit, and can be undone', async ({ page }) => {
  await createGroup(page, { buyIn: '100', refills: 2 })
  await startGame(page, ['Ann', 'Bob'])
  const ann = playerRow(page, 'Ann')
  const bank = page.getByTestId('bank-total')

  await ann.getByRole('button', { name: '+ Refill' }).click()
  await expect(bank).toHaveText('$300')
  await expect(ann.getByText('1 refill left')).toBeVisible()
  await expect(ann.getByRole('img', { name: '1 of 2 refills used' })).toBeVisible()
  await expect(page.getByText('1 refill', { exact: true })).toBeVisible()
  await expect(page.getByText('Last: Ann refilled')).toBeVisible()

  await ann.getByRole('button', { name: '+ Refill' }).click()
  await expect(bank).toHaveText('$400')
  await expect(ann.getByText('Max reached')).toBeVisible()
  await expect(playerRow(page, 'Bob').getByText('Max reached')).toHaveCount(0)

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(bank).toHaveText('$300')
  await expect(ann.getByText('1 refill left')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(bank).toHaveText('$200')
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0)
})

test('a late player from the group joins the running game', async ({ page }) => {
  await createGroup(page, { buyIn: '100' })
  await addGroupPlayers(page, ['Ann', 'Bob', 'Cy'])
  await startGame(page, ['Ann', 'Bob'])
  await expect(page.getByTestId('bank-total')).toHaveText('$200')

  await page.getByRole('button', { name: '+ Add late player' }).click()
  // Players already at the table are not suggested.
  await expect(page.getByRole('button', { name: '+ Ann' })).toHaveCount(0)
  await page.getByRole('button', { name: '+ Cy' }).click()
  await expect(playerRow(page, 'Cy')).toBeVisible()
  await expect(page.getByTestId('bank-total')).toHaveText('$300')
  await expect(page.getByRole('button', { name: '+ Add late player' })).toBeVisible()
})

test('settles with matching totals using the minimum number of transfers, then pays and closes', async ({ page }) => {
  await createGroup(page, { buyIn: '100' })
  await startGame(page, ['Ann', 'Bob', 'Cy', 'Dee', 'Eli'])
  // Nets +70, +50, -50, -40, -30: greedy matching needs 4 transfers, the optimum is 3.
  await cashOut(page, { Ann: 170, Bob: 150, Cy: 50, Dee: 60, Eli: 70 })
  await expect(page.getByText('Difference')).toBeVisible()
  await page.getByRole('button', { name: 'Settle up' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Settle up' })).toBeVisible()
  await expect(page.getByText('totals match')).toBeVisible()
  await expect(page.getByText('3 transfers, 0 paid')).toBeVisible()
  const transfers = page.getByRole('checkbox')
  await expect(transfers).toHaveCount(3)

  await transfers.first().click()
  await expect(page.getByText('3 transfers, 1 paid')).toBeVisible()
  // Paid transfers can no longer be reopened.
  await expect(page.getByRole('button', { name: 'Reopen' })).toHaveCount(0)
  await transfers.nth(1).click()
  await expect(page.getByText('3 transfers, 2 paid')).toBeVisible()
  await transfers.nth(2).click()
  await expect(page.getByText('3 transfers, 3 paid')).toBeVisible()

  await page.getByRole('button', { name: 'Close game' }).click()
  await expect(page.getByText('Closed', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Close game' })).toHaveCount(0)
})

test('reopening a settled game returns to the cash-out screen', async ({ page }) => {
  await createGroup(page, { buyIn: '100' })
  await startGame(page, ['Ann', 'Bob'])
  await cashOut(page, { Ann: 150, Bob: 50 })
  await page.getByRole('button', { name: 'Settle up' }).click()
  await expect(page.getByText('1 transfer, 0 paid')).toBeVisible()

  page.once('dialog', (d) => void d.accept())
  await page.getByRole('button', { name: 'Reopen' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Cash out' })).toBeVisible()
  await expect(page.getByLabel('Ann', { exact: true })).toHaveValue('150')
})

test('a cash-out difference blocks Settle up until "Settle anyway" splits it', async ({ page }) => {
  await createGroup(page, { buyIn: '100' })
  await startGame(page, ['Ann', 'Bob'])
  // 200 in play, 180 leaving: 20 missing, 10 each.
  await cashOut(page, { Ann: 130, Bob: 50 })
  await expect(page.getByRole('button', { name: 'Settle up' })).toBeDisabled()
  await expect(page.getByRole('alert').filter({ hasText: 'is missing' })).toContainText('$20 is missing')
  await expect(page.getByRole('alert').filter({ hasText: 'is missing' })).toContainText('$10 each')

  await page.getByRole('button', { name: 'Settle anyway' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Settle up' })).toBeVisible()
  await expect(page.getByText('$20 split evenly')).toBeVisible()
 
  await expect(page.getByText('+$40')).toBeVisible()
  await expect(page.getByText('−$40')).toBeVisible()
  await expect(page.getByText('1 transfer, 0 paid')).toBeVisible()
})

test('a second device sees refills through polling and a stale action shows the conflict toast', async ({ page, browser, baseURL }) => {
  await createGroup(page, { buyIn: '100' })
  const sessionId = await startGame(page, ['Ann', 'Bob'])

  const other = await browser.newContext({ baseURL, locale: 'en-US', viewport: { width: 412, height: 915 } })
  const page2 = await other.newPage()
  // Freeze device 2's view of the game so it is deterministically stale (polling would otherwise race the check below).
  let frozen: Awaited<ReturnType<import('@playwright/test').Route['fetch']>> | undefined
  const sessionGet = new RegExp(`/api/sessions/${sessionId}$`)
  await page2.route(sessionGet, async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    frozen ??= await route.fetch()
    return route.fulfill({ response: frozen })
  })
  await page2.goto(`/sessions/${sessionId}`)
  await expect(page2.getByTestId('bank-total')).toHaveText('$200')

  // Part 1: polling (5 s) on a fresh device. Device 3 is not frozen.
  const third = await browser.newContext({ baseURL, locale: 'en-US' })
  const page3 = await third.newPage()
  await page3.goto(`/sessions/${sessionId}`)
  await expect(page3.getByTestId('bank-total')).toHaveText('$200')
  await playerRow(page, 'Ann').getByRole('button', { name: '+ Refill' }).click()
  await expect(page.getByTestId('bank-total')).toHaveText('$300')
  await expect(page3.getByTestId('bank-total')).toHaveText('$300', { timeout: 10_000 })

  // Part 2: the game gets settled on device 1; device 2 still shows it open and its refill is rejected.
  await cashOut(page, { Ann: 150, Bob: 150 })
  await page.getByRole('button', { name: 'Settle up' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Settle up' })).toBeVisible()
  await playerRow(page2, 'Bob').getByRole('button', { name: '+ Refill' }).click()
  await expect(page2.getByRole('alert')).toContainText('Could not add the refill: the game changed or is no longer open.')

  await other.close()
  await third.close()
})

test('the share button copies the game link, or uses the native share sheet when there is one', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  // Desktop Chromium on Windows/ChromeOS ships navigator.share; remove it to exercise the clipboard branch deterministically.
  await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }))
  await createGroup(page, { buyIn: '100' })
  await startGame(page, ['Ann', 'Bob'])

  await page.getByRole('button', { name: 'Share link' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Link copied' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url())

  await page.evaluate(() => {
    ;(window as unknown as { shared: unknown }).shared = null
    Object.defineProperty(navigator, 'share', { value: (d: unknown) => { (window as unknown as { shared: unknown }).shared = d; return Promise.resolve() }, configurable: true })
  })
  await page.getByRole('button', { name: 'Share link' }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { shared: { url?: string } | null }).shared?.url)).toBe(page.url())
})

test('the settle screen can copy a text summary', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }))
  await createGroup(page, { buyIn: '100' })
  await startGame(page, ['Ann', 'Bob'])
  await cashOut(page, { Ann: 150, Bob: 50 })
  await page.getByRole('button', { name: 'Settle up' }).click()
  await page.getByRole('button', { name: 'Share summary' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Summary copied' })).toBeVisible()
  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(text).toContain('Bob → Ann: $50')
})

test('theme persists across a reload', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Switch to dark theme' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Switch to light theme' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('the language toggle switches to Spanish and persists', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'My groups' })).toBeVisible()
  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'ES' }).click()
  await expect(page.getByRole('heading', { name: 'Mis grupos' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Mis grupos' })).toBeVisible()

  // The flow works in Spanish too.
  const name = `Grupo ${uid()}`
  await page.getByLabel('Nombre del grupo').fill(name)
  await page.getByRole('button', { name: 'Crear grupo' }).click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Agregar jugador' })).toBeVisible()
})

test('deep links open a game directly; unknown ids show the not-found states', async ({ page, browser, baseURL }) => {
  await createGroup(page, { buyIn: '100' })
  const sessionId = await startGame(page, ['Ann', 'Bob'])

  const fresh = await browser.newContext({ baseURL, locale: 'en-US' })
  const p = await fresh.newPage()
  await p.goto(`/sessions/${sessionId}`)
  await expect(p.getByTestId('bank-total')).toHaveText('$200')
  // Opening a game also adds its group to "My groups" on that device.
  await expect.poll(() => p.evaluate(() => localStorage.getItem('myGroups'))).toContain('Group ')
  await p.goto('/')
  await expect(p.getByRole('link', { name: /Group / })).toBeVisible()

  const missing = '00000000-0000-0000-0000-000000000000'
  await p.goto(`/sessions/${missing}`)
  await expect(p.getByRole('alert')).toHaveText("This game doesn't exist.")
  await p.goto(`/groups/${missing}`)
  await expect(p.getByRole('alert')).toHaveText("This group doesn't exist anymore.")
  await p.getByRole('link', { name: 'Back to my groups' }).click()
  await expect(p.getByRole('heading', { name: 'My groups' })).toBeVisible()
  await fresh.close()
})

import { expect, test } from '@playwright/test'
import { addGroupPlayers, cashOut, createGroup, playerRow, startGame, uid } from './helpers'

async function playAndSettle(page: import('@playwright/test').Page, names: string[], amounts: Record<string, number>) {
  await page.getByRole('link', { name: 'New game' }).click()
  for (const n of names) {
    await page.getByLabel('Add player or pick from group').fill(n)
    await page.getByLabel('Add player or pick from group').press('Enter')
  }
  await page.getByRole('button', { name: /^Start game with/ }).click()
  await expect(page.getByTestId('bank-total')).toBeVisible()
  await cashOut(page, amounts)
  await page.getByRole('button', { name: 'Settle up' }).click()
  await page.getByRole('button', { name: 'Close game' }).click()
  await page.getByRole('link', { name: 'Back' }).click()
}

test('leaderboard ranks players across settled games', async ({ page }) => {
  await createGroup(page, { buyIn: '100' })
  await addGroupPlayers(page, ['Ann', 'Bob'])
  await expect(page.getByRole('heading', { name: 'Leaderboard' })).toHaveCount(0)

  await playAndSettle(page, ['Ann', 'Bob'], { Ann: 150, Bob: 50 })
  await playAndSettle(page, ['Ann', 'Bob'], { Ann: 120, Bob: 80 })

  await expect(page.getByText('Based on 2 finished games')).toBeVisible()
  const rows = page.getByRole('list').filter({ has: page.getByLabel('Position 1') }).getByRole('listitem')
  await expect(rows.nth(0)).toContainText('Ann')
  await expect(rows.nth(0)).toContainText('+$70')
  await expect(rows.nth(1)).toContainText('Bob')
  await expect(rows.nth(1)).toContainText('−$70')
})

test('a game created by mistake can be deleted', async ({ page }) => {
  await createGroup(page)
  await startGame(page, ['Ann', 'Bob'])
  page.once('dialog', (d) => void d.accept())
  await page.getByRole('button', { name: 'Delete game' }).click()

  await expect(page.getByText('No games yet.')).toBeVisible()
  await expect(page.getByText('Game in progress')).toHaveCount(0)
})

test('a group can be renamed and Home shows the new name', async ({ page }) => {
  await createGroup(page)
  const name = `Renamed ${uid()}`
  await page.getByRole('button', { name: 'Rename group' }).click()
  await page.getByLabel('Group name').fill(name)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()

  await page.getByRole('link', { name: 'Back' }).click()
  await expect(page.getByRole('link', { name })).toBeVisible()
})

test('the group share button copies the group link', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }))
  const { id } = await createGroup(page)

  await page.getByRole('button', { name: 'Share group' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Link copied' })).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toContain(`/groups/${id}`)
  expect(copied).toMatch(/^Join the group .* on Poker Night http/)
})

test('a late player added by mistake can be removed and the pot goes back', async ({ page }) => {
  await createGroup(page, { buyIn: '100' })
  await addGroupPlayers(page, ['Cat'])
  await startGame(page, ['Ann', 'Bob'])
  await expect(page.getByTestId('bank-total')).toHaveText('$200')

  await page.getByRole('button', { name: '+ Add late player' }).click()
  await page.getByRole('button', { name: '+ Cat' }).click()
  await expect(page.getByTestId('bank-total')).toHaveText('$300')

  // A player with a refill can't be removed.
  await playerRow(page, 'Ann').getByRole('button', { name: '+ Refill' }).click()
  await expect(page.getByTestId('bank-total')).toHaveText('$400')
  await expect(page.getByRole('button', { name: 'Remove Ann from the game' })).toHaveCount(0)

  page.once('dialog', (d) => void d.accept())
  await page.getByRole('button', { name: 'Remove Cat from the game' }).click()
  await expect(page.getByTestId('bank-total')).toHaveText('$300')
  await expect(page.getByText('Cat', { exact: true })).toHaveCount(0)
})

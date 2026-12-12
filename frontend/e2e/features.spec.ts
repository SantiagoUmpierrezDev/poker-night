import { expect, test } from '@playwright/test'
import { addGroupPlayers, cashOut, createGroup, startGame } from './helpers'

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

import { expect, type Page } from '@playwright/test'

// Every test makes its own group, so tests are independent and can run in parallel.
export const uid = () => Math.random().toString(36).slice(2, 8)

export const idFromUrl = (page: Page, segment: 'groups' | 'sessions') => new RegExp(`/${segment}/([0-9a-f-]{36})`).exec(page.url())![1]

export async function createGroup(page: Page, opts: { name?: string; buyIn?: string; refills?: number; currency?: 'UYU' | 'USD' } = {}) {
  const name = opts.name ?? `Group ${uid()}`
  await page.goto('/')
  await page.getByLabel('Group name').fill(name)
  if (opts.buyIn) await page.getByLabel('Default buy-in').fill(opts.buyIn)
  // The stepper starts at 5.
  for (let n = 5; n > (opts.refills ?? 5); n--) await page.getByRole('button', { name: 'Fewer refills' }).click()
  if (opts.currency) await page.getByLabel('Currency').selectOption(opts.currency)
  await page.getByRole('button', { name: 'Create group' }).click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  return { name, id: idFromUrl(page, 'groups') }
}

export async function addGroupPlayers(page: Page, names: string[]) {
  for (const n of names) {
    await page.getByLabel('Player name').fill(n)
    await page.getByRole('button', { name: 'Add player' }).click()
    await expect(page.getByRole('listitem').filter({ hasText: n }).first()).toBeVisible()
  }
}

// From a group page: opens "New game", picks (or creates) each player by typing the name, starts the game.
export async function startGame(page: Page, names: string[]) {
  await page.getByRole('link', { name: 'New game' }).click()
  for (const n of names) {
    await page.getByLabel('Add player or pick from group').fill(n)
    await page.getByLabel('Add player or pick from group').press('Enter')
    await expect(page.getByRole('button', { name: `Remove ${n}` })).toBeVisible()
  }
  await page.getByRole('button', { name: /^Start game with/ }).click()
  await expect(page.getByTestId('bank-total')).toBeVisible()
  return idFromUrl(page, 'sessions')
}

export const playerRow = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) })

export async function cashOut(page: Page, amounts: Record<string, number>) {
  await page.getByRole('link', { name: 'End game & cash out' }).click()
  for (const [name, amount] of Object.entries(amounts)) await page.getByLabel(name, { exact: true }).fill(String(amount))
}

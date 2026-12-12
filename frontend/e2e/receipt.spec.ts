import { expect, test } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { cashOut, createGroup, startGame } from './helpers'

test.beforeEach(({ page }) =>
  // No share sheet in the test browser: the receipt takes the download path.
  page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true })
  }))

for (const [lang, button] of [['en', 'Share summary'], ['es', 'Compartir resumen']] as const) {
  test(`downloads the receipt as a PNG (${lang})`, async ({ page }) => {
    await createGroup(page, { buyIn: '100' })
    await startGame(page, ['Ann', 'Bob', 'Cy'])
    await page.getByRole('button', { name: '+ Refill' }).nth(1).click()
    await cashOut(page, { Ann: 250, Bob: 50, Cy: 100 })
    await page.getByRole('button', { name: 'Settle up' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Settle up' })).toBeVisible()
    // The helpers speak English; switch language on the settle screen.
    if (lang === 'es') {
      await page.evaluate(() => localStorage.setItem('lang', 'es'))
      await page.reload()
    }

    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: button }).click()
    const file = await download
    expect(file.suggestedFilename()).toMatch(/^poker-night-\d{4}-\d{2}-\d{2}\.png$/)

    const path = await file.path()
    const png = readFileSync(path)
    expect(png.subarray(1, 4).toString()).toBe('PNG')
    expect(png.readUInt32BE(16)).toBe(1080)
    expect(png.readUInt32BE(20)).toBeGreaterThan(1200)
    mkdirSync('test-results', { recursive: true })
    writeFileSync(`test-results/receipt-${lang}.png`, png)
  })
}

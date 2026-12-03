import { test, expect } from '@playwright/test'

const DEMO_ID = 'adm-growth-mk01'

test.describe('Portfolio Returns', () => {
  test('tab navigation from summary to returns', async ({ page }) => {
    await page.goto(`/portfolios/${DEMO_ID}`)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Growth Sleeve/, {
      timeout: 10_000
    })
    await page.getByRole('link', { name: 'Returns' }).click()
    await expect(page).toHaveURL(new RegExp(`/portfolios/${DEMO_ID}/returns$`), {
      timeout: 5_000
    })
  })

  test('renders stats, heatmap, and annual list', async ({ page }) => {
    await page.goto(`/portfolios/${DEMO_ID}/returns`)
    await expect(page.locator('.pr-kpis .kpi')).toHaveCount(6, { timeout: 10_000 })
    await expect(page.locator('.heatmap-chart canvas').first()).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('.arl li').first()).toBeVisible()
  })

  test('hovering an annual row highlights it', async ({ page }) => {
    await page.goto(`/portfolios/${DEMO_ID}/returns`)
    const firstRow = page.locator('.arl li').first()
    await expect(firstRow).toBeVisible({ timeout: 10_000 })
    await firstRow.hover()
    await expect(page.locator('.arl li.is-dimmed').first()).toBeVisible({ timeout: 2_000 })
  })

  test('filtering to a security updates the URL and matches its card figure', async ({ page }) => {
    await page.goto(`/portfolios/${DEMO_ID}/returns`)
    await page.getByRole('button', { name: /Securities/ }).click()
    await page.getByLabel('Search tickers').fill('qqq')
    await page.getByLabel('Search tickers').press('Enter')
    await page.getByRole('button', { name: 'Done' }).click()
    await expect(page).toHaveURL(/securities=BBG000BSWKH7/, { timeout: 5_000 })
    await expect(page.locator('.pr-filter-note')).toContainText('QQQ')

    const card = page.locator('.cbs')
    await card.locator('.seg button', { hasText: 'YTD' }).click()
    const qqq = card.locator('.cbs-row', { hasText: 'QQQ' })
    await expect(qqq).toHaveClass(/on/)
    const contribution = (await qqq.locator('.cbs-val').innerText()).trim()
    await expect(page.locator('.arl li').first()).toContainText(contribution)

    await page.getByRole('button', { name: 'Show all securities' }).click()
    await expect(page).not.toHaveURL(/securities=/)
  })
})

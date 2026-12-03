import { test, expect } from '@playwright/test'

const createRequest = (page: import('@playwright/test').Page) =>
  page.waitForRequest(
    (r) => r.method() === 'POST' && new URL(r.url()).pathname.endsWith('/portfolios')
  )

test.describe('Strategy parameters', () => {
  test('edits weighted holdings and sends them as pvbt text', async ({ page }) => {
    await page.goto('/portfolios/new?strategy=bnh')
    await page.locator('.pc-preset-select').selectOption('SixtyForty')
    await expect(page.locator('.ae-row')).toHaveCount(2)
    await expect(page.locator('.ae-total')).toContainText('Invested 100%')

    await page.locator('.ae-pct').nth(0).fill('70')
    await expect(page.locator('.ae-total')).toContainText('Total 110%')
    await expect(page.getByRole('button', { name: 'Create portfolio' })).toBeDisabled()

    await page.locator('.ae-pct').nth(0).fill('50')
    await expect(page.locator('.ae-total')).toContainText('cash 10%')

    const req = createRequest(page)
    await page.getByRole('button', { name: 'Create portfolio' }).click()
    const body = (await req).postDataJSON() as { parameters: Record<string, unknown> }
    expect(body.parameters.holdings).toBe('SPY:0.5,IEF:0.4')
  })

  test('sends typed values for numbers, lists, tickers, choices and switches', async ({
    page
  }) => {
    await page.goto('/portfolios/new?strategy=adm')
    await expect(page.locator('#pc-param-lookback')).toHaveValue('12')
    await page
      .locator('.spf', { hasText: 'Rebalancing frequency' })
      .getByRole('button', { name: 'Weekly' })
      .click()
    await page.getByRole('switch').click()

    const req = createRequest(page)
    await page.getByRole('button', { name: 'Create portfolio' }).click()
    const body = (await req).postDataJSON() as { parameters: Record<string, unknown> }
    expect(body.parameters).toMatchObject({
      lookback: 12,
      top_n: 3,
      rebalance_threshold: 0.05,
      'risk-on': 'VTI,VEA,VWO',
      'cash-ticker': 'BIL',
      period: 'Weekly',
      'trend-filter': false
    })
  })
})

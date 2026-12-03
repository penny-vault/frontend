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

  test('sends typed values for numbers, lists, tickers, choices and switches', async ({ page }) => {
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
    expect(body.parameters).toEqual({
      lookback: 12,
      top_n: 3,
      rebalance_threshold: 0.05,
      factors: 'Value,Momentum',
      levered: '',
      'min-holdings': '',
      signal: '',
      'risk-on': 'VTI,VEA,VWO',
      'cash-ticker': 'BIL',
      period: 'Weekly',
      'trend-filter': false
    })
  })

  test('starts from the defaults and resets before applying a preset', async ({ page }) => {
    await page.goto('/portfolios/new?strategy=adm')
    const preset = page.getByRole('combobox', { name: 'Preset' })
    // adm has a preset named "default", so the defaults option says so plainly.
    await expect(preset.locator('option:checked')).toHaveText('Strategy defaults')
    await expect(page.locator('#pc-param-lookback')).toHaveValue('12')

    await preset.selectOption('aggressive')
    await expect(page.locator('#pc-param-lookback')).toHaveValue('6')
    await expect(page.getByRole('button', { name: 'Momentum', pressed: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Value', pressed: false })).toBeVisible()

    // "quality" sets only factors: lookback goes back to the default, not 6.
    await preset.selectOption('quality')
    await expect(page.locator('#pc-param-lookback')).toHaveValue('12')
    await expect(page.getByRole('button', { name: 'Quality', pressed: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Momentum', pressed: false })).toBeVisible()

    await preset.selectOption('')
    await expect(page.getByRole('button', { name: 'Value', pressed: true })).toBeVisible()
  })

  test('multiple choice can pick any number, including none', async ({ page }) => {
    await page.goto('/portfolios/new?strategy=adm')
    await page.getByRole('button', { name: 'Value' }).click()
    await page.getByRole('button', { name: 'Momentum' }).click()
    await expect(page.getByRole('button', { name: 'Create portfolio' })).toBeEnabled()

    const req = createRequest(page)
    await page.getByRole('button', { name: 'Create portfolio' }).click()
    const body = (await req).postDataJSON() as { parameters: Record<string, unknown> }
    expect(body.parameters.factors).toBe('')
  })

  test('shows the allowed range and blocks values outside it', async ({ page }) => {
    await page.goto('/portfolios/new?strategy=adm')
    const lookback = page.locator('#pc-param-lookback')
    await expect(lookback).toHaveAttribute('min', '1')
    await expect(lookback).toHaveAttribute('max', '24')
    await expect(page.locator('#pc-param-lookback-hint')).toContainText('Allowed: 1 to 24.')

    await lookback.fill('30')
    await expect(page.locator('#pc-param-lookback-error')).toContainText('from 1 to 24')
    await expect(page.getByRole('button', { name: 'Create portfolio' })).toBeDisabled()

    // 0 is a real lower limit.
    await page.locator('#pc-param-min-holdings').fill('-1')
    await lookback.fill('12')
    await expect(page.locator('#pc-param-min-holdings-error')).toContainText('at least 0')
    await page.locator('#pc-param-min-holdings').fill('0')
    await expect(page.getByRole('button', { name: 'Create portfolio' })).toBeEnabled()
  })

  test('an optional pick-one parameter has a blank option', async ({ page }) => {
    await page.goto('/portfolios/new?strategy=adm')
    const signal = page.locator('#pc-param-signal')
    await expect(signal.locator('option:checked')).toHaveText('Not set')
    await signal.selectOption('EMA')
    await signal.selectOption('')
    await expect(page.getByRole('button', { name: 'Create portfolio' })).toBeEnabled()
  })

  test('says so when ticker search fails', async ({ page }) => {
    // The mocks answer search through a service worker, which page.route can't
    // see, so fail the request in the page instead.
    await page.addInitScript(() => {
      const realFetch = window.fetch
      window.fetch = (input, init) => {
        const url = input instanceof Request ? input.url : String(input)
        if (url.includes('/security?')) return Promise.resolve(new Response('', { status: 404 }))
        return realFetch(input, init)
      }
    })
    await page.goto('/portfolios/new?strategy=adm')
    await page.locator('#pc-param-risk-on').fill('tl')
    await expect(page.getByRole('alert').filter({ hasText: 'Ticker search failed' })).toBeVisible()

    await page.locator('#pc-param-risk-on').fill('')
    await expect(page.getByText('Ticker search failed')).toHaveCount(0)
  })

  test('only the latest ticker search shows', async ({ page }) => {
    // Searches for "V" fail slowly; later searches answer normally. A late
    // failure for "V" must not show over the results for "VT".
    await page.addInitScript(() => {
      const realFetch = window.fetch
      window.fetch = (input, init) => {
        const url = input instanceof Request ? input.url : String(input)
        if (
          url.includes('/security?') &&
          new URL(url, location.href).searchParams.get('q') === 'V'
        ) {
          return new Promise((resolve) =>
            setTimeout(() => resolve(new Response('', { status: 404 })), 800)
          )
        }
        return realFetch(input, init)
      }
    })
    await page.goto('/portfolios/new?strategy=adm')
    const input = page.locator('#pc-param-risk-on')
    await input.pressSequentially('V')
    await page.waitForTimeout(300) // let the "V" search go out
    await input.pressSequentially('T')
    await expect(page.getByRole('option', { name: /VTI/ })).toBeVisible()
    await page.waitForTimeout(900) // the "V" failure arrives
    await expect(page.getByText('Ticker search failed')).toHaveCount(0)
    await expect(page.getByRole('option', { name: /VTI/ })).toBeVisible()
  })
})

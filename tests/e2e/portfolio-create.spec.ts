import { test, expect } from '@playwright/test'

test.describe('New portfolio', () => {
  test('sends the initial value as initialCash', async ({ page }) => {
    await page.goto('/portfolios/new?strategy=adm')
    await expect(page.locator('#pc-value')).toBeVisible({ timeout: 10_000 })
    await page.locator('#pc-value').fill('250000')

    const request = page.waitForRequest(
      (r) => r.method() === 'POST' && new URL(r.url()).pathname.endsWith('/portfolios')
    )
    await page.getByRole('button', { name: 'Create portfolio' }).click()
    const body = (await request).postDataJSON() as Record<string, unknown>
    expect(body.initialCash).toBe(250000)
  })

  test('leaves initialCash out when the field is empty', async ({ page }) => {
    await page.goto('/portfolios/new?strategy=adm')
    await expect(page.locator('#pc-value')).toBeVisible({ timeout: 10_000 })

    const request = page.waitForRequest(
      (r) => r.method() === 'POST' && new URL(r.url()).pathname.endsWith('/portfolios')
    )
    await page.getByRole('button', { name: 'Create portfolio' }).click()
    const body = (await request).postDataJSON() as Record<string, unknown>
    expect(body).not.toHaveProperty('initialCash')
  })

  test('rejects a zero or negative initial value', async ({ page }) => {
    await page.goto('/portfolios/new?strategy=adm')
    await expect(page.locator('#pc-value')).toBeVisible({ timeout: 10_000 })
    const submit = page.getByRole('button', { name: 'Create portfolio' })

    for (const v of ['0', '-500']) {
      await page.locator('#pc-value').fill(v)
      await expect(page.locator('#pc-value-error')).toContainText('more than $0')
      await expect(page.locator('#pc-value')).toHaveAttribute('aria-invalid', 'true')
      await expect(submit).toBeDisabled()
    }

    await page.locator('#pc-value').fill('')
    await expect(page.locator('#pc-value-error')).toHaveCount(0)
    await expect(submit).toBeEnabled()
  })
})

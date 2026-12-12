import { test, expect, type Page } from '@playwright/test'

const palette = (page: Page) => page.getByRole('dialog', { name: 'Search' })
const GROWTH = '/portfolios/adm-growth-mk01'

async function openPortfolio(page: Page, path = '') {
  await page.goto(GROWTH + path)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Growth Sleeve')
}

test.describe('Search palette', () => {
  test('opens from the keyboard and the top bar, and Escape closes it', async ({ page }) => {
    await page.goto('/portfolios')
    await expect(page.locator('.portfolio-card')).toHaveCount(3)
    await page.keyboard.press('ControlOrMeta+k')
    await expect(page.getByRole('combobox', { name: 'Search' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(palette(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Search', exact: true }).click()
    await expect(page.getByRole('combobox', { name: 'Search' })).toBeFocused()
  })

  test('portfolio and view together go straight to the view', async ({ page }) => {
    await page.goto('/portfolios')
    await expect(page.locator('.portfolio-card')).toHaveCount(3)
    await page.keyboard.press('/')
    await page.keyboard.type('growth risk')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(new RegExp(`${GROWTH}/risk$`))
    await expect(palette(page)).toHaveCount(0)
  })

  test('arrow keys move the highlight', async ({ page }) => {
    await openPortfolio(page)
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.press('ArrowDown')
    await expect(palette(page).getByRole('option', { selected: true })).toContainText(
      'vs. Benchmark'
    )
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(new RegExp(`${GROWTH}/vs-benchmark`))
  })

  test('choosing another strategy restarts the create page', async ({ page }) => {
    await page.goto('/portfolios/new?strategy=bnh')
    await expect(page.locator('.pc-strategy-name')).toHaveText('Buy and Hold')
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type('adaptive momentum')
    await palette(page)
      .getByRole('group', { name: 'New portfolio from a strategy' })
      .getByRole('option')
      .first()
      .click()
    await expect(page.locator('.pc-strategy-name')).toHaveText('Adaptive Momentum')
  })

  test('opens the shortcut list', async ({ page }) => {
    await page.goto('/portfolios')
    await expect(page.locator('.portfolio-card')).toHaveCount(3)
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type('keyboard')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible()
  })
})

test.describe('Keyboard shortcuts', () => {
  test('numbers switch views and brackets step portfolios on the same view', async ({ page }) => {
    await openPortfolio(page)
    await page.keyboard.press('4')
    await expect(page).toHaveURL(new RegExp(`${GROWTH}/risk$`))
    await page.keyboard.press(']')
    await expect(page).not.toHaveURL(new RegExp(GROWTH))
    await expect(page).toHaveURL(/\/risk$/)
    await page.keyboard.press('[')
    await expect(page).toHaveURL(new RegExp(`${GROWTH}/risk$`))
  })

  test('g sequences go to pages', async ({ page }) => {
    await openPortfolio(page)
    await page.keyboard.press('g')
    await page.keyboard.press('s')
    await expect(page).toHaveURL(/\/strategies$/)
  })

  test('plain keys are left alone while typing or with a dialog open', async ({ page }) => {
    await page.goto('/strategies')
    const filter = page.getByPlaceholder('Filter by name, code, repo...')
    await filter.fill('')
    await filter.pressSequentially('gpn/?')
    await expect(filter).toHaveValue('gpn/?')
    await expect(page).toHaveURL(/\/strategies$/)

    await openPortfolio(page)
    await page.keyboard.press('?')
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible()
    await page.keyboard.press('4')
    await expect(page).toHaveURL(new RegExp(`${GROWTH}$`))
  })
})

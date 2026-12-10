import { expect, test } from '@playwright/test'

test('the app loads without errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  await page.goto('/')
  await expect(page.locator('main.app')).toBeAttached()
  expect(errors).toEqual([])
})

import { test, expect } from '@playwright/test'

test.describe('Middleware auth', () => {
  test('chưa đăng nhập vào /dashboard bị đá về /login kèm redirect', async ({ page }) => {
    await page.goto('/dashboard')
    // Slash trong query có thể mã hóa (%2F) hoặc không, tùy trình duyệt
    await expect(page).toHaveURL(/\/login\?redirect=(%2F|\/)dashboard/)
  })

  test('đăng nhập demo xong quay lại đúng trang bị chặn', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login/)
    // Chờ Nuxt hydrate xong thì handler @click mới gắn vào nút
    await page.waitForLoadState('networkidle')

    await page.getByRole('button', { name: /tạo cookie giả/i }).click()

    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  })
})

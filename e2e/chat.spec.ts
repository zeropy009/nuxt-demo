import { test, expect } from '@playwright/test'

// Đăng nhập demo bằng cách set cookie trực tiếp (nhanh hơn click qua login)
test.beforeEach(async ({ context }) => {
  await context.addCookies([{
    name: 'auth_token',
    value: 'demo-token-e2e-test',
    url: 'http://localhost:3002'
  }])
})

test('chat: gửi tin nhắn và thấy nó xuất hiện (round-trip WebSocket)', async ({ page }) => {
  await page.goto('/chat')

  // Chờ WebSocket kết nối xong
  await expect(page.locator('.status-open')).toBeVisible()

  const text = 'xin chao tu e2e ' + Date.now()
  await page.getByPlaceholder('Nhập tin nhắn…').fill(text)
  await page.getByRole('button', { name: 'Gửi' }).click()

  // Server broadcast lại cho chính người gửi → tin phải hiện trong khung chat
  await expect(page.locator('.chat-box')).toContainText(text)
})

test('chat giữa 2 người: A gửi, B nhận được', async ({ browser }) => {
  const ctxA = await browser.newContext()
  const ctxB = await browser.newContext()
  for (const [ctx, token] of [[ctxA, 'demo-token-userA'], [ctxB, 'demo-token-userB']] as const) {
    await ctx.addCookies([{ name: 'auth_token', value: token, url: 'http://localhost:3002' }])
  }

  const pageA = await ctxA.newPage()
  const pageB = await ctxB.newPage()
  await pageA.goto('/chat')
  await pageB.goto('/chat')
  await expect(pageA.locator('.status-open')).toBeVisible()
  await expect(pageB.locator('.status-open')).toBeVisible()

  const text = 'tin nhan xuyen tab ' + Date.now()
  await pageA.getByPlaceholder('Nhập tin nhắn…').fill(text)
  await pageA.getByRole('button', { name: 'Gửi' }).click()

  // B (tab khác) phải nhận được tin của A qua WebSocket
  await expect(pageB.locator('.chat-box')).toContainText(text)

  await ctxA.close()
  await ctxB.close()
})

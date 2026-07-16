import { test, expect } from '@playwright/test'

test.beforeEach(async ({ context }) => {
  await context.addCookies([{
    name: 'auth_token',
    value: 'demo-token-live-e2e',
    url: 'http://localhost:3002'
  }])
})

test('live: vào phòng, phát trực tiếp bằng camera giả, thấy badge LIVE', async ({ page }) => {
  await page.goto('/live/e2e-room')
  await expect(page.locator('.status-open')).toBeVisible()

  // Trước khi phát: nút "Phát trực tiếp" hiện, chưa có badge LIVE
  await expect(page.getByRole('button', { name: /Phát trực tiếp/ })).toBeVisible()

  // Bấm phát — camera giả (config launchOptions) tự cấp quyền + stream
  await page.getByRole('button', { name: /Phát trực tiếp/ }).click()

  // Sau khi phát: badge LIVE + nút điều khiển camera/micro xuất hiện
  await expect(page.locator('.live-badge')).toBeVisible()
  await expect(page.getByRole('button', { name: /Tắt camera/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Tắt micro/ })).toBeVisible()
})

test('live: host phát → người xem tab khác nhận được video', async ({ browser }) => {
  const ctxHost = await browser.newContext()
  const ctxViewer = await browser.newContext()
  for (const ctx of [ctxHost, ctxViewer]) {
    await ctx.addCookies([{ name: 'auth_token', value: 'demo-' + Math.random(), url: 'http://localhost:3002' }])
  }

  const host = await ctxHost.newPage()
  const viewer = await ctxViewer.newPage()
  await host.goto('/live/e2e-p2p')
  await viewer.goto('/live/e2e-p2p')
  await expect(host.locator('.status-open')).toBeVisible()
  await expect(viewer.locator('.status-open')).toBeVisible()

  await host.getByRole('button', { name: /Phát trực tiếp/ }).click()
  await expect(viewer.locator('.live-badge')).toBeVisible()

  // Người xem: phần tử <video> thứ 2 (remote) phải nhận được stream có kích thước
  await expect.poll(async () => {
    return viewer.evaluate(() => {
      const v = document.querySelectorAll('video')[1] as HTMLVideoElement | undefined
      return v?.videoWidth ?? 0
    })
  }, { timeout: 15_000 }).toBeGreaterThan(0)

  await ctxHost.close()
  await ctxViewer.close()
})

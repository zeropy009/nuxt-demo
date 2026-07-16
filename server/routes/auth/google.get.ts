// Route OAuth Google: GET /auth/google
// - Lần gọi đầu (chưa có ?code): tự chuyển hướng sang trang đăng nhập Google
// - Google xác thực xong redirect về đây kèm ?code: module tự đổi code lấy
//   thông tin user rồi gọi onSuccess
const oauthHandler = defineOAuthGoogleEventHandler({
  async onSuccess(event, { user }) {
    // Lưu thông tin user vào session (cookie đã mã hóa bằng NUXT_SESSION_PASSWORD)
    await setUserSession(event, {
      user: {
        email: user.email,
        name: user.name,
        picture: user.picture
      },
      loggedInAt: Date.now()
    })

    // Quay về trang user định vào trước khi bị bắt đăng nhập (nếu có).
    // safeInternalPath chặn open redirect (kể cả '//evil.com').
    const redirect = getCookie(event, 'oauth_redirect')
    deleteCookie(event, 'oauth_redirect')
    return sendRedirect(event, safeInternalPath(redirect, '/dashboard'))
  },

  onError(event, error) {
    console.error('[auth/google] OAuth error:', error)
    return sendRedirect(event, '/login?error=google')
  }
})

export default defineEventHandler((event) => {
  // Lần xuất phát (bấm nút login): ghi nhớ đích đến vào cookie tạm,
  // vì query string không sống sót qua vòng redirect sang Google
  const redirect = safeInternalPath(getQuery(event).redirect, '')
  if (redirect) {
    setCookie(event, 'oauth_redirect', redirect, {
      maxAge: 600, // 10 phút — đủ cho một lần đăng nhập
      httpOnly: true,
      sameSite: 'lax'
    })
  }
  return oauthHandler(event)
})

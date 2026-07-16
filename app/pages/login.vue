<script setup lang="ts">
const route = useRoute()
const token = useCookie('auth_token')
const { loggedIn, user } = useUserSession()

// Đính kèm trang cần quay về vào link OAuth — server sẽ ghi nhớ qua cookie.
// safeInternalPath chuẩn hóa + chặn open redirect (kể cả '//evil.com').
const googleLoginUrl = computed(() => {
  const redirect = safeInternalPath(route.query.redirect, '')
  return redirect
    ? `/auth/google?redirect=${encodeURIComponent(redirect)}`
    : '/auth/google'
})

function login() {
  // Demo: gán token giả. Thực tế đây là chỗ gọi API đăng nhập.
  token.value = 'demo-token-' + Math.random().toString(36).slice(2)
  // Quay lại trang bị chặn trước đó (do middleware auth đính vào query).
  navigateTo(safeInternalPath(route.query.redirect, '/'))
}
</script>

<template>
  <div>
    <h1>Đăng nhập</h1>

    <p v-if="route.query.redirect" class="notice">
      Bạn bị middleware <code>auth</code> chuyển về đây vì chưa đăng nhập.
      Sau khi đăng nhập sẽ quay lại: <code>{{ route.query.redirect }}</code>
    </p>

    <p v-if="route.query.error === 'google'" class="notice notice--error">
      Đăng nhập Google thất bại. Kiểm tra Client ID/Secret trong <code>.env</code>
      và redirect URI đã đăng ký trên Google Cloud Console.
    </p>

    <p v-if="loggedIn" class="notice notice--ok">
      Đã đăng nhập Google với tài khoản <strong>{{ user?.email }}</strong> —
      <NuxtLink to="/dashboard">vào Dashboard</NuxtLink>
    </p>

    <div class="login-options">
      <!-- OAuth: chuyển hướng sang Google, xong Google gọi về /auth/google -->
      <a :href="googleLoginUrl" class="btn-google">
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
        </svg>
        Đăng nhập với Google
      </a>

      <button @click="login">Đăng nhập (tạo cookie giả)</button>
    </div>
  </div>
</template>

<style scoped>
.notice {
  background: #fff3cd;
  border: 1px solid #ffe08a;
  padding: 0.75rem 1rem;
  border-radius: 6px;
}
.notice--error {
  background: #fdecea;
  border-color: #f5b5b1;
}
.notice--ok {
  background: #e6f7ef;
  border-color: #9fdcc0;
}
.login-options {
  display: flex;
  gap: 1rem;
  align-items: center;
  margin-top: 1rem;
}
.btn-google {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border: 1px solid #dadce0;
  border-radius: 6px;
  background: white;
  color: #3c4043;
  font-weight: 600;
  text-decoration: none;
}
.btn-google:hover {
  background: #f8f9fa;
}
</style>

// Named middleware — chỉ chạy ở trang nào khai báo definePageMeta({ middleware: 'auth' })
// Chấp nhận 1 trong 2: session Google thật (nuxt-auth-utils) hoặc cookie demo.
// Cả hai đều đọc được ở server (SSR) lẫn client — không bị nháy màn hình.
export default defineNuxtRouteMiddleware((to) => {
  const { loggedIn } = useUserSession()
  const token = useCookie('auth_token')

  if (!loggedIn.value && !token.value) {
    // Lưu lại trang định vào để đăng nhập xong quay lại đúng chỗ
    return navigateTo({
      path: '/login',
      query: { redirect: to.fullPath },
    })
  }
})

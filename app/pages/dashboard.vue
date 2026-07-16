<script setup lang="ts">
definePageMeta({
  // Chuỗi middleware của trang này, chạy theo đúng thứ tự trong mảng
  // (sau khi toàn bộ middleware global đã chạy xong):
  middleware: [
    // 1. Inline middleware — chặn điều hướng bằng abortNavigation
    (to) => {
      if (to.query.blocked === '1') {
        return abortNavigation(
          createError({ statusCode: 403, statusMessage: 'Bị chặn bởi inline middleware (?blocked=1)' }),
        )
      }
    },
    // 2. Named middleware — app/middleware/auth.ts
    'auth',
  ],
})

const token = useCookie('auth_token')
const { loggedIn, user, clear } = useUserSession()

async function logout() {
  token.value = null   // xóa cookie demo
  await clear()        // xóa session Google (gọi API xóa cookie session)
  navigateTo('/')
}
</script>

<template>
  <div>
    <h1>Dashboard</h1>
    <p>Bạn thấy trang này nghĩa là đã lọt qua cả chuỗi middleware: inline → <code>auth</code>.</p>

    <div v-if="loggedIn" class="user-card">
      <img v-if="user?.picture" :src="user.picture" alt="" class="avatar" referrerpolicy="no-referrer">
      <div>
        <strong>{{ user?.name }}</strong><br>
        <span>{{ user?.email }}</span><br>
        <small>Đăng nhập qua Google OAuth</small>
      </div>
    </div>
    <p v-else>Token demo hiện tại: <code>{{ token }}</code></p>

    <p>
      Thử truy cập <NuxtLink to="/dashboard?blocked=1">/dashboard?blocked=1</NuxtLink>
      để xem inline middleware hủy điều hướng bằng <code>abortNavigation()</code>.
    </p>
    <button @click="logout">Đăng xuất</button>
  </div>
</template>

<style scoped>
.user-card {
  display: flex;
  align-items: center;
  gap: 1rem;
  background: white;
  border: 1px solid #ddd;
  border-radius: 8px;
  padding: 1rem;
  margin: 1rem 0;
  max-width: 400px;
}
.avatar {
  width: 56px;
  height: 56px;
  border-radius: 50%;
}
</style>

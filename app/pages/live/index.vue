<script setup lang="ts">
definePageMeta({
  middleware: 'auth',
})

const newRoom = ref('')
const { data: rooms, refresh } = await useFetch('/api/live-rooms')

// Sảnh tự làm mới mỗi 5 giây để thấy phòng mới/số người thay đổi
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => refresh(), 5000)
})
onBeforeUnmount(() => clearInterval(timer))

function createRoom() {
  // Chuẩn hóa tên phòng thành slug: chữ thường, số, gạch ngang
  const id = newRoom.value.trim().toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // bỏ dấu tiếng Việt
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (id) navigateTo(`/live/${id}`)
}
</script>

<template>
  <div>
    <h1>Phòng live</h1>

    <form class="create-form" @submit.prevent="createRoom">
      <input v-model="newRoom" placeholder="Tên phòng mới (VD: hop-team)…">
      <button type="submit" :disabled="!newRoom.trim()">Tạo / vào phòng</button>
    </form>

    <p v-if="!rooms?.length" class="empty">
      Chưa có phòng nào đang mở — tạo phòng đầu tiên đi!
    </p>

    <ul v-else class="room-list">
      <li v-for="room in rooms" :key="room.id">
        <NuxtLink :to="`/live/${room.id}`" class="room-card">
          <span class="room-name">{{ room.id }}</span>
          <span v-if="room.live" class="badge badge--live">
            ● LIVE — {{ room.hostName }}
          </span>
          <span v-else class="badge">chưa phát</span>
          <span class="room-count">{{ room.viewers }} người</span>
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.create-form {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1.5rem;
}
.create-form input {
  flex: 1;
  max-width: 320px;
  padding: 0.5rem 0.75rem;
  border: 1px solid #ccc;
  border-radius: 6px;
  font-size: 1rem;
}
.empty { color: #777; }

.room-list {
  list-style: none;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-width: 480px;
}
.room-card {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  background: white;
  border: 1px solid #ddd;
  border-radius: 8px;
  padding: 0.75rem 1rem;
  text-decoration: none;
  color: inherit;
}
.room-card:hover { border-color: #00dc82; }
.room-name { font-weight: 600; }
.badge {
  font-size: 0.8rem;
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
  background: #eee;
  color: #666;
}
.badge--live {
  background: #fde8e8;
  color: #c81e1e;
  font-weight: 600;
}
.room-count {
  margin-left: auto;
  color: #777;
  font-size: 0.9rem;
}
</style>

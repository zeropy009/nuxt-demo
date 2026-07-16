<script setup lang="ts">
definePageMeta({
  // Chặn người chưa đăng nhập — dùng chung middleware auth với dashboard
  middleware: 'auth',
})

// Giao thức chat lấy từ nguồn dùng chung với server — shared/types/live.ts
// (tin chào mừng có thêm "you" + "history", các tin thường chỉ có user + text)
import type { WsChatServerMessage as ChatMessage } from '#shared/types/live'

const messages = ref<ChatMessage[]>([])
const input = ref('')
const myName = ref('')
const chatBox = ref<HTMLElement>()

// Cuộn khung chat xuống tin mới nhất (sau khi DOM cập nhật)
function scrollChatToBottom() {
  nextTick(() => {
    if (chatBox.value) chatBox.value.scrollTop = chatBox.value.scrollHeight
  })
}

// Tầng WebSocket dùng chung — chỉ cần khai báo cách xử lý tin đến
const { status, send: wsSend, connect } = useAppSocket('/_ws', {
  onMessage(msg: ChatMessage) {
    // Tin chào mừng từ server: báo tên của mình + lịch sử chat trước đó
    if (msg.you) {
      myName.value = msg.you
    }
    if (msg.history) {
      messages.value = [...msg.history]
    }
    messages.value.push(msg)
    scrollChatToBottom()
  }
})

function send() {
  const text = input.value.trim()
  if (!text) return
  if (wsSend(text)) input.value = ''
}
</script>

<template>
  <div>
    <h1>Chat qua WebSocket</h1>
    <p>
      Trạng thái:
      <strong :class="`status-${status}`">{{ status }}</strong>
      <span v-if="myName"> — bạn là <code>{{ myName }}</code></span>
    </p>
    <p>
      Mở trang này ở <strong>2 tab trình duyệt</strong> và gửi tin nhắn qua lại —
      tin nhắn đến ngay lập tức, không cần reload.
    </p>

    <div ref="chatBox" class="chat-box">
      <p v-if="messages.length === 0" class="empty">Chưa có tin nhắn nào…</p>
      <div
        v-for="(msg, i) in messages"
        :key="i"
        class="chat-msg"
        :class="{ 'chat-msg--server': msg.user === 'server', 'chat-msg--me': msg.user === myName }"
      >
        <span class="chat-user">{{ msg.user === myName ? 'bạn' : msg.user }}</span>
        <span>{{ msg.text }}</span>
      </div>
    </div>

    <form class="chat-form" @submit.prevent="send">
      <input
        v-model="input"
        placeholder="Nhập tin nhắn…"
        :disabled="status !== 'open'"
      >
      <button type="submit" :disabled="status !== 'open'">Gửi</button>
      <button v-if="status === 'closed'" type="button" @click="connect">Kết nối lại</button>
    </form>
  </div>
</template>

<style scoped>
.status-open { color: #00a86b; }
.status-connecting { color: #d97706; }
.status-closed { color: #dc2626; }

.chat-box {
  background: white;
  border: 1px solid #ddd;
  border-radius: 8px;
  padding: 1rem;
  height: 320px;
  overflow-y: auto;
  margin-bottom: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.empty { color: #999; }

.chat-msg {
  display: flex;
  gap: 0.5rem;
  align-items: baseline;
}
.chat-msg--server { color: #888; font-style: italic; }
.chat-msg--me .chat-user { color: #00a86b; }

.chat-user {
  font-weight: 600;
  font-family: monospace;
  flex-shrink: 0;
}

.chat-form {
  display: flex;
  gap: 0.5rem;
}
.chat-form input {
  flex: 1;
  padding: 0.5rem 0.75rem;
  border: 1px solid #ccc;
  border-radius: 6px;
  font-size: 1rem;
}
</style>

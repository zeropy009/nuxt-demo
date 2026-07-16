<script setup lang="ts">
definePageMeta({
  middleware: 'auth',
})

const route = useRoute()
const roomId = route.params.id as string

// Giao thức WebSocket lấy từ nguồn dùng chung với server — shared/types/live.ts
import type {
  ChatMessage as ChatMsg,
  LiveServerMessage as ServerMessage,
  RoomPeer,
  SignalData
} from '#shared/types/live'

const myPeerId = ref('')
const myName = ref('')
const hostId = ref<string | null>(null)
const hostName = ref('')
const peers = ref<RoomPeer[]>([])
const messages = ref<ChatMsg[]>([])
const input = ref('')
const camError = ref('')

const isHost = computed(() => hostId.value !== null && hostId.value === myPeerId.value)
const liveActive = computed(() => hostId.value !== null)

const localVideo = ref<HTMLVideoElement>()
const remoteVideo = ref<HTMLVideoElement>()
const chatBox = ref<HTMLElement>()

let localStream: MediaStream | null = null
// Chủ phòng: 1 kết nối P2P cho mỗi người xem. Người xem: 1 kết nối tới chủ phòng.
const pcs = new Map<string, RTCPeerConnection>()
// ICE candidate đến TRƯỚC khi setRemoteDescription xong sẽ bị addIceCandidate
// từ chối → xếp hàng ở đây, nạp lại sau khi remote description sẵn sàng
const pendingIce = new Map<string, RTCIceCandidateInit[]>()
// Video từ xa mở đầu ở trạng thái tắt tiếng để không bị trình duyệt chặn autoplay
const remoteMuted = ref(true)
// Trạng thái camera/micro của chủ phòng (tắt tạm bằng track.enabled —
// kết nối giữ nguyên, người xem thấy màn đen/im lặng, bật lại là có ngay)
const camOn = ref(true)
const micOn = ref(true)
// Trạng thái camera/micro của CHỦ PHÒNG nhìn từ phía người xem
// (đồng bộ qua tin media-state để người xem biết vì sao màn đen/im lặng)
const hostCamOn = ref(true)
const hostMicOn = ref(true)

// ICE server cấu hình qua .env:
// - NUXT_PUBLIC_ICE_SERVERS (JSON, STUN + TURN) — ưu tiên, cần cho 2 thiết bị khác mạng
// - NUXT_PUBLIC_STUN_URL — fallback khi không set danh sách đầy đủ
const runtimeConfig = useRuntimeConfig()

function buildIceServers(): RTCIceServer[] {
  if (runtimeConfig.public.iceServers) {
    try {
      return JSON.parse(runtimeConfig.public.iceServers)
    } catch (e) {
      console.error('[live] NUXT_PUBLIC_ICE_SERVERS không phải JSON hợp lệ, dùng STUN mặc định', e)
    }
  }
  return [{ urls: runtimeConfig.public.stunUrl }]
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: buildIceServers()
}

// Cuộn khung chat xuống tin mới nhất (sau khi DOM cập nhật)
function scrollChatToBottom() {
  nextTick(() => {
    if (chatBox.value) chatBox.value.scrollTop = chatBox.value.scrollHeight
  })
}

// Tầng WebSocket dùng chung với chat. Live truyền thêm ?room và tự xử lý
// giao thức riêng (signaling WebRTC) trong onMessage. Đóng kết nối → dọn RTC.
const { status, send: wsSend } = useAppSocket(
  `/_live?room=${encodeURIComponent(roomId)}`,
  {
    onClose: cleanupRtc,
    async onMessage(msg: ServerMessage) {
      switch (msg.type) {
        case 'joined':
        myPeerId.value = msg.peerId
        myName.value = msg.you
        hostId.value = msg.hostId
        hostCamOn.value = msg.hostCamOn ?? true
        hostMicOn.value = msg.hostMicOn ?? true
        peers.value = msg.peers
        // Lịch sử chat của phòng — thay toàn bộ khung chat (kể cả khi reconnect)
        messages.value = [...(msg.history ?? [])]
        scrollChatToBottom()
        break

      case 'peer-joined':
        peers.value.push({ peerId: msg.peerId, name: msg.name })
        // Mình đang phát → chủ động mời người mới xem
        if (isHost.value && localStream) await offerTo(msg.peerId)
        break

      case 'peer-left':
        peers.value = peers.value.filter(p => p.peerId !== msg.peerId)
        pcs.get(msg.peerId)?.close()
        pcs.delete(msg.peerId)
        break

      case 'live-started':
        hostId.value = msg.hostId
        hostName.value = msg.hostName
        hostCamOn.value = true
        hostMicOn.value = true
        break

      case 'live-denied':
        // Ai đó đã phát trước mình (đua click) — hủy nỗ lực phát, chuyển sang xem
        localStream?.getTracks().forEach(t => t.stop())
        localStream = null
        cleanupRtc()
        if (localVideo.value) localVideo.value.srcObject = null
        hostId.value = msg.hostId
        hostName.value = msg.hostName
        camError.value = 'Phòng đã có người phát trực tiếp — bạn chuyển sang xem.'
        break

      case 'media-state':
        hostCamOn.value = msg.camOn
        hostMicOn.value = msg.micOn
        break

      case 'live-stopped':
        hostId.value = null
        if (remoteVideo.value) remoteVideo.value.srcObject = null
        cleanupRtc()
        break

      case 'chat':
        messages.value.push({ user: msg.user, text: msg.text })
        scrollChatToBottom()
        break

      case 'signal':
        await onSignal(msg.from, msg.data)
        break
      }
    }
  }
)

// ==== WebRTC ====

function newPc(peerId: string) {
  const pc = new RTCPeerConnection(RTC_CONFIG)
  pc.onicecandidate = (e) => {
    if (e.candidate) wsSend({ type: 'signal', to: peerId, data: { ice: e.candidate } })
  }
  pcs.set(peerId, pc)
  return pc
}

// Chủ phòng gửi lời mời (offer) kèm stream camera tới 1 người xem
async function offerTo(viewerId: string) {
  const pc = newPc(viewerId)
  localStream!.getTracks().forEach(t => pc.addTrack(t, localStream!))
  const offer = await pc.createOffer()
  await pc.setLocalDescription(offer)
  wsSend({ type: 'signal', to: viewerId, data: { sdp: pc.localDescription } })
}

// Nạp các ICE candidate đã xếp hàng trong lúc chờ remote description
async function flushPendingIce(from: string) {
  const pc = pcs.get(from)
  const queue = pendingIce.get(from)
  pendingIce.delete(from)
  if (!pc || !queue) return
  for (const candidate of queue) {
    try {
      await pc.addIceCandidate(candidate)
    } catch { /* candidate hỏng thì bỏ, còn lại vẫn đủ nối */ }
  }
}

async function onSignal(from: string, data: SignalData) {
  if (data.sdp) {
    if (data.sdp.type === 'offer') {
      // Người xem nhận offer từ chủ phòng → trả answer, gắn video vào màn hình
      const pc = newPc(from)
      pc.ontrack = (e) => {
        if (remoteVideo.value) {
          remoteVideo.value.srcObject = e.streams[0] ?? null
          // Gọi play() tường minh — autoplay có thể không tự chạy dù đã muted
          remoteVideo.value.play().catch(() => {})
        }
      }
      await pc.setRemoteDescription(data.sdp)
      await flushPendingIce(from)
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      wsSend({ type: 'signal', to: from, data: { sdp: pc.localDescription } })
    } else {
      // Chủ phòng nhận answer từ người xem
      const pc = pcs.get(from)
      if (pc) {
        await pc.setRemoteDescription(data.sdp)
        await flushPendingIce(from)
      }
    }
  } else if (data.ice) {
    const pc = pcs.get(from)
    if (pc?.remoteDescription) {
      try {
        await pc.addIceCandidate(data.ice)
      } catch { /* candidate hỏng thì bỏ */ }
    } else {
      // Chưa sẵn sàng → xếp hàng chờ flushPendingIce
      const queue = pendingIce.get(from) ?? []
      queue.push(data.ice)
      pendingIce.set(from, queue)
    }
  }
}

async function startLive() {
  camError.value = ''
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
  } catch {
    camError.value = 'Không mở được camera/micro — kiểm tra quyền trình duyệt.'
    return
  }
  // Mỗi buổi phát bắt đầu với camera + micro đang bật
  camOn.value = true
  micOn.value = true
  if (localVideo.value) localVideo.value.srcObject = localStream
  hostId.value = myPeerId.value
  hostName.value = myName.value
  wsSend({ type: 'start-live' })
  // Mời tất cả người đang trong phòng
  for (const p of peers.value) await offerTo(p.peerId)
}

function stopLive() {
  wsSend({ type: 'stop-live' })
  hostId.value = null
  cleanupRtc()
  localStream?.getTracks().forEach(t => t.stop())
  localStream = null
  if (localVideo.value) localVideo.value.srcObject = null
}

function cleanupRtc() {
  pcs.forEach(pc => pc.close())
  pcs.clear()
  pendingIce.clear()
}

// Tắt/bật tạm thời camera hoặc micro trong lúc phát —
// track vẫn tồn tại trong kết nối, chỉ ngừng sản xuất dữ liệu.
// Đồng thời báo trạng thái cho cả phòng để người xem biết.
function toggleCam() {
  camOn.value = !camOn.value
  localStream?.getVideoTracks().forEach(t => { t.enabled = camOn.value })
  wsSend({ type: 'media-state', camOn: camOn.value, micOn: micOn.value })
}

function toggleMic() {
  micOn.value = !micOn.value
  localStream?.getAudioTracks().forEach(t => { t.enabled = micOn.value })
  wsSend({ type: 'media-state', camOn: camOn.value, micOn: micOn.value })
}

function sendChat() {
  const text = input.value.trim()
  if (text) {
    wsSend({ type: 'chat', text })
    input.value = ''
  }
}

// useAppSocket đã tự mở kết nối lúc mounted và đóng lúc unmounted.
// Ở đây chỉ cần giải phóng camera/micro và dọn kết nối P2P khi rời trang.
// (Server tự phát 'live-stopped' cho phòng khi chủ phòng ngắt WebSocket.)
onBeforeUnmount(() => {
  localStream?.getTracks().forEach(t => t.stop())
  cleanupRtc()
})
</script>

<template>
  <div>
    <h1>
      Phòng: {{ roomId }}
      <span v-if="liveActive" class="live-badge">● LIVE</span>
    </h1>
    <p>
      Trạng thái: <strong :class="`status-${status}`">{{ status }}</strong>
      <span v-if="myName"> — bạn là <code>{{ myName }}</code></span>
      — <NuxtLink to="/live">← danh sách phòng</NuxtLink>
    </p>

    <div class="room-layout">
      <!-- Cột video -->
      <div class="video-col">
        <div class="video-wrap">
          <!-- Chủ phòng thấy camera của mình; người xem thấy stream từ xa -->
          <video
            v-show="isHost"
            ref="localVideo"
            autoplay
            muted
            playsinline
            class="video"
          />
          <video
            v-show="!isHost && liveActive"
            ref="remoteVideo"
            autoplay
            playsinline
            :muted="remoteMuted"
            class="video"
          />
          <div v-if="!liveActive" class="video video--placeholder">
            Chưa có ai phát trực tiếp
          </div>

          <!-- Người xem: báo trạng thái thiết bị của chủ phòng -->
          <div v-if="!isHost && liveActive && !hostCamOn" class="video-overlay">
            📷 Chủ phòng đang tắt camera
          </div>
          <span v-if="!isHost && liveActive && !hostMicOn" class="mic-off-badge">
            🎙 Chủ phòng đang tắt micro
          </span>

          <!-- Chủ phòng: báo trạng thái thiết bị của chính mình trên preview -->
          <div v-if="isHost && !camOn" class="video-overlay">
            📷 Camera của bạn đang tắt
          </div>
          <span v-if="isHost && !micOn" class="mic-off-badge">
            🎙 Micro của bạn đang tắt
          </span>
        </div>

        <div class="controls">
          <button v-if="!liveActive" @click="startLive">🎥 Phát trực tiếp</button>
          <template v-else-if="isHost">
            <button class="btn-stop" @click="stopLive">⏹ Dừng phát</button>
            <button :class="{ 'btn-off': !camOn }" @click="toggleCam">
              {{ camOn ? '📷 Tắt camera' : '📷 Bật camera' }}
            </button>
            <button :class="{ 'btn-off': !micOn }" @click="toggleMic">
              {{ micOn ? '🎙 Tắt micro' : '🎙 Bật micro' }}
            </button>
          </template>
          <template v-else>
            <span>Đang xem live của <strong>{{ hostName }}</strong></span>
            <button @click="remoteMuted = !remoteMuted">
              {{ remoteMuted ? '🔊 Bật tiếng' : '🔇 Tắt tiếng' }}
            </button>
          </template>
        </div>
        <p v-if="camError" class="cam-error">{{ camError }}</p>

        <div class="viewer-list">
          <strong>Trong phòng ({{ peers.length + 1 }}):</strong>
          <span class="viewer">{{ myName }} (bạn)</span>
          <span v-for="p in peers" :key="p.peerId" class="viewer">{{ p.name }}</span>
        </div>
      </div>

      <!-- Cột chat -->
      <div class="chat-col">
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
        <form class="chat-form" @submit.prevent="sendChat">
          <input
            v-model="input"
            placeholder="Nhập tin nhắn…"
            :disabled="status !== 'open'"
          >
          <button type="submit" :disabled="status !== 'open'">Gửi</button>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.live-badge {
  font-size: 0.9rem;
  color: #c81e1e;
  background: #fde8e8;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  vertical-align: middle;
}
.status-open { color: #00a86b; }
.status-connecting { color: #d97706; }
.status-closed { color: #dc2626; }

.room-layout {
  display: flex;
  gap: 1.5rem;
  align-items: flex-start;
  flex-wrap: wrap;
}
.video-col { flex: 2; min-width: 320px; }
.chat-col { flex: 1; min-width: 280px; }

.video {
  width: 100%;
  aspect-ratio: 16 / 9;
  background: #111;
  border-radius: 8px;
  object-fit: cover;
}
.video--placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #888;
  background: #222;
}
.video-wrap {
  position: relative;
}
.video-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.75);
  color: white;
  font-weight: 600;
  border-radius: 8px;
}
.mic-off-badge {
  position: absolute;
  top: 0.6rem;
  left: 0.6rem;
  background: rgba(0, 0, 0, 0.65);
  color: white;
  font-size: 0.8rem;
  padding: 0.25rem 0.6rem;
  border-radius: 999px;
}
.controls {
  margin-top: 0.75rem;
  display: flex;
  gap: 0.75rem;
  align-items: center;
}
.btn-stop { background: #c81e1e; }
.btn-off { background: #777; }
.cam-error { color: #dc2626; }

.viewer-list {
  margin-top: 0.75rem;
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  align-items: center;
}
.viewer {
  background: white;
  border: 1px solid #ddd;
  border-radius: 999px;
  padding: 0.15rem 0.6rem;
  font-size: 0.85rem;
}

.chat-box {
  background: white;
  border: 1px solid #ddd;
  border-radius: 8px;
  padding: 1rem;
  height: 320px;
  overflow-y: auto;
  margin-bottom: 0.75rem;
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

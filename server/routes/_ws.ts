// WebSocket chat chung — client kết nối tới ws://localhost:3002/_ws
// Dùng chung mô hình với phòng live: một Map<peerId, RoomMember> + broadcastToPeers
// (trước đây dùng pub/sub của crossws — đã thống nhất về một cơ chế).
// Vào cửa cần 1 trong 2 loại vé (kiểm ở hook upgrade, trước khi bắt tay):
//   - session Google (nuxt-auth-utils) → hiện tên/email thật
//   - cookie demo auth_token           → hiện tên demo-xxxxx
// Không vé nào → từ chối 401. Tên do server tự xác định nên không giả mạo được.

// Thành viên đang online trong phòng chat chung
const members = new Map<string, RoomMember>()

// ---- Lịch sử chat: giữ 100 tin gần nhất, ghi xuống .data/kv qua Nitro storage ----
const HISTORY_KEY = 'chat:history'
const HISTORY_MAX = 100
let history: ChatMessage[] | undefined

async function getHistory() {
  // Lần đầu sau khi server khởi động: nạp từ đĩa vào RAM
  history ??= (await useStorage('data').getItem<ChatMessage[]>(HISTORY_KEY)) ?? []
  return history
}

async function appendHistory(msg: ChatMessage) {
  const h = await getHistory()
  h.push(msg)
  if (h.length > HISTORY_MAX) h.splice(0, h.length - HISTORY_MAX)
  await useStorage('data').setItem(HISTORY_KEY, h)
}

// Helper xác thực (wsGoogleName, wsDemoToken, wsPeerName) và broadcastToPeers
// nằm ở server/utils/live.ts, Nitro tự auto-import.

export default defineWebSocketHandler({
  async upgrade(request) {
    const hasGoogle = Boolean(await wsGoogleName(request))
    const hasDemo = Boolean(wsDemoToken(request.headers.get('cookie')))
    if (!hasGoogle && !hasDemo) {
      // Chặn từ trước khi nâng cấp kết nối — script lạ không qua được
      throw createError({ statusCode: 401, statusMessage: 'Chưa đăng nhập' })
    }
  },

  async open(peer) {
    const name = await wsPeerName(peer)
    members.set(peer.id, { peer, name })

    // Gửi riêng cho người vừa vào — trường "you" để client biết tên của mình,
    // trường "history" chứa các tin nhắn trước đó
    peer.send(JSON.stringify({
      user: 'server',
      text: `Chào mừng ${name}!`,
      you: name,
      history: await getHistory()
    }))

    // Báo cho những người còn lại
    broadcastToPeers(members, { user: 'server', text: `${name} đã tham gia` }, peer.id)
  },

  async message(peer, message) {
    const text = sanitizeChatText(message.text())
    if (!text) return
    const name = members.get(peer.id)?.name ?? peer.id.slice(0, 8)
    const msg: ChatMessage = { user: name, text }
    // Gửi cho tất cả (gồm cả người gửi) để giao diện thống nhất
    broadcastToPeers(members, msg)
    await appendHistory(msg)
  },

  close(peer) {
    const name = members.get(peer.id)?.name
    members.delete(peer.id)
    if (name) {
      broadcastToPeers(members, { user: 'server', text: `${name} đã rời đi` })
    }
  },

  error(peer, error) {
    console.error('[ws] error', peer.id, error)
  }
})

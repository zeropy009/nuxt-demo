import type { Peer } from 'crossws'
// Các type giao thức (ChatMessage, LiveClientMessage...) nằm ở shared/types/live.ts —
// Nuxt tự auto-import cho cả server lẫn app, không cần re-export ở đây
import type { ChatMessage } from '#shared/types/live'

// ==== Xác thực dùng chung cho các WebSocket handler (_ws.ts, _live.ts) ====

// Đọc cookie demo từ header (upgrade request/peer không phải H3Event
// đầy đủ nên không dùng getCookie được)
export function wsDemoToken(cookieHeader: string | null | undefined) {
  return cookieHeader?.match(/(?:^|;\s*)auth_token=([^;]+)/)?.[1]
}

// Lấy tên hiển thị từ session Google, trả undefined nếu chưa đăng nhập Google.
// Chú ý: chưa có session thì getUserSession cố TẠO session mới (ghi cookie) —
// điều không làm được trên kết nối WebSocket nên nó throw → bắt lại.
export async function wsGoogleName(peerOrRequest: Parameters<typeof getUserSession>[0]) {
  try {
    const session = await getUserSession(peerOrRequest)
    if (session.user) {
      return session.user.name || session.user.email
    }
  } catch {
    // không có session cookie
  }
  return undefined
}

// Tên hiển thị cuối cùng của một peer: ưu tiên Google, không thì demo-xxxxx.
// Dùng chung cho hook open của cả _ws.ts lẫn _live.ts.
export async function wsPeerName(peer: Peer) {
  const google = await wsGoogleName(peer)
  if (google) return google
  const demo = wsDemoToken(peer.request?.headers?.get('cookie'))
  return `demo-${demo?.slice(-8) ?? peer.id.slice(0, 8)}`
}

// ==== Cơ chế broadcast dùng chung cho mọi WebSocket handler ====
// Cả chat chung (_ws.ts) lẫn phòng live (_live.ts) đều dùng chung mô hình:
// một Map<peerId, RoomMember> + broadcastToPeers, thay vì mỗi nơi một kiểu.

export interface RoomMember {
  peer: Peer
  name: string
}

// Chuẩn hóa nội dung tin nhắn từ client: trim, bỏ tin rỗng, cắt độ dài tối đa.
// Trả null nếu không hợp lệ (không phải chuỗi / rỗng). Dùng chung cho _ws và _live.
const MAX_CHAT_LENGTH = 2000
export function sanitizeChatText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const text = raw.trim()
  if (!text) return null
  return text.slice(0, MAX_CHAT_LENGTH)
}

// Gửi 1 tin (JSON hóa) cho mọi thành viên, trừ exceptId nếu có
export function broadcastToPeers(
  members: Map<string, RoomMember>,
  msg: unknown,
  exceptId?: string
) {
  const data = JSON.stringify(msg)
  for (const [id, { peer }] of members) {
    if (id !== exceptId) peer.send(data)
  }
}

// ==== Trạng thái các phòng live (trong RAM — 1 instance server) ====

// Giữ lại tên cũ cho tương thích: LiveChatMessage === ChatMessage
export type LiveChatMessage = ChatMessage

export interface LiveRoom {
  id: string
  // peer.id của người đang phát sóng; undefined = phòng chưa có ai phát
  hostId?: string
  // Trạng thái camera/micro của chủ phòng — lưu để người vào sau cũng biết
  hostCamOn: boolean
  hostMicOn: boolean
  peers: Map<string, RoomMember>
  // Lịch sử chat của phòng (bản trong RAM, đồng bộ xuống đĩa mỗi tin)
  history: LiveChatMessage[]
}

export const liveRooms = new Map<string, LiveRoom>()

// peer.id -> room.id, để hook message/close tìm lại phòng của peer
export const livePeerRoom = new Map<string, string>()

// Gửi 1 tin cho mọi người trong phòng live (trừ exceptId nếu có)
export function liveBroadcast(room: LiveRoom, msg: unknown, exceptId?: string) {
  broadcastToPeers(room.peers, msg, exceptId)
}

// ==== Lịch sử chat theo phòng: giữ 100 tin gần nhất, lưu .data/kv qua Nitro storage ====
// Phòng trống bị xóa khỏi RAM nhưng lịch sử vẫn nằm trên đĩa — mở lại phòng là thấy chat cũ.

const LIVE_HISTORY_MAX = 100

function liveHistoryKey(roomId: string) {
  return `live:history:${roomId}`
}

export async function loadLiveHistory(roomId: string) {
  return (await useStorage('data').getItem<LiveChatMessage[]>(liveHistoryKey(roomId))) ?? []
}

export async function appendLiveHistory(room: LiveRoom, msg: LiveChatMessage) {
  room.history.push(msg)
  if (room.history.length > LIVE_HISTORY_MAX) {
    room.history.splice(0, room.history.length - LIVE_HISTORY_MAX)
  }
  await useStorage('data').setItem(liveHistoryKey(room.id), room.history)
}

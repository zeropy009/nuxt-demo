// ==== Giao thức WebSocket dùng chung giữa client và server ====
// Nguồn duy nhất cho shape các tin nhắn — đổi giao thức chỉ sửa file này,
// compiler sẽ bắt lệch ở cả 2 phía (app/ lẫn server/).

// Một tin chat hiển thị được (dùng cho cả chat chung lẫn chat trong phòng live)
export interface ChatMessage {
  user: string
  text: string
}

// Một người trong phòng live
export interface RoomPeer {
  peerId: string
  name: string
}

// Gói tín hiệu WebRTC được relay qua server (offer/answer hoặc ICE candidate)
export interface SignalData {
  sdp?: RTCSessionDescriptionInit
  ice?: RTCIceCandidateInit
}

// ---- Chat chung (/_ws) ----
// Server -> client: tin chat, kèm 2 trường chỉ có trong tin chào mừng
export type WsChatServerMessage = ChatMessage & {
  // Tên hiển thị của CHÍNH người nhận (chỉ có trong tin chào mừng)
  you?: string
  // Lịch sử tin nhắn trước đó (chỉ có trong tin chào mừng)
  history?: ChatMessage[]
}

// ---- Phòng live (/_live) ----
// Server -> client
export type LiveServerMessage =
  | { type: 'joined', peerId: string, you: string, hostId: string | null, hostCamOn: boolean, hostMicOn: boolean, peers: RoomPeer[], history: ChatMessage[] }
  | { type: 'peer-joined', peerId: string, name: string }
  | { type: 'peer-left', peerId: string, name: string }
  | { type: 'live-started', hostId: string, hostName: string }
  | { type: 'live-denied', hostId: string, hostName: string }
  | { type: 'live-stopped' }
  | { type: 'media-state', camOn: boolean, micOn: boolean }
  | { type: 'chat', user: string, text: string }
  | { type: 'signal', from: string, data: SignalData }

// Client -> server (dữ liệu đến từ ngoài — server vẫn phải kiểm tra runtime,
// type này chỉ mô tả shape MONG ĐỢI, không thay được validate)
export type LiveClientMessage =
  | { type: 'chat', text: string }
  | { type: 'start-live' }
  | { type: 'stop-live' }
  | { type: 'media-state', camOn: boolean, micOn: boolean }
  | { type: 'signal', to: string, data: SignalData }

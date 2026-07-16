// WebSocket phòng live: ws://host/_live?room=<id>
// Vai trò: quản lý thành viên phòng, chat theo phòng, và làm kênh signaling
// cho WebRTC (chuyển tiếp offer/answer/ICE giữa chủ phòng và người xem —
// video KHÔNG đi qua server, chỉ tín hiệu thiết lập kết nối P2P).
//
// Giao thức (JSON) client -> server:
//   { type: 'chat', text }            gửi tin nhắn trong phòng
//   { type: 'start-live' }            bắt đầu phát (thành chủ phòng)
//   { type: 'stop-live' }             dừng phát
//   { type: 'signal', to, data }      chuyển tiếp tín hiệu WebRTC tới 1 peer
// server -> client:
//   { type: 'joined', peerId, you, hostId, peers }   trạng thái lúc vào phòng
//   { type: 'peer-joined' | 'peer-left', peerId, name }
//   { type: 'live-started', hostId, hostName } | { type: 'live-stopped' }
//   { type: 'chat', user, text }
//   { type: 'signal', from, data }

export default defineWebSocketHandler({
  async upgrade(request) {
    // Cùng luật với /_ws: cần session Google hoặc cookie demo
    const hasGoogle = Boolean(await wsGoogleName(request))
    const hasDemo = Boolean(wsDemoToken(request.headers.get('cookie')))
    if (!hasGoogle && !hasDemo) {
      throw createError({ statusCode: 401, statusMessage: 'Chưa đăng nhập' })
    }
  },

  async open(peer) {
    const roomId = new URL(peer.request?.url ?? 'http://x/').searchParams.get('room')
    if (!roomId) {
      peer.close(4000, 'Thiếu tham số ?room=')
      return
    }

    const name = await wsPeerName(peer)

    let room = liveRooms.get(roomId)
    if (!room) {
      // Phòng mới (hoặc mở lại): nạp lịch sử chat từ đĩa.
      // Kiểm tra lại sau await vì có thể 2 người cùng vào lúc phòng chưa tồn tại.
      const history = await loadLiveHistory(roomId)
      room = liveRooms.get(roomId)
        ?? { id: roomId, hostCamOn: true, hostMicOn: true, peers: new Map(), history }
      liveRooms.set(roomId, room)
    }
    room.peers.set(peer.id, { peer, name })
    livePeerRoom.set(peer.id, roomId)

    // Trạng thái phòng cho người mới: mình là ai, ai đang phát, ai đang ở đây,
    // và lịch sử chat trước đó
    peer.send(JSON.stringify({
      type: 'joined',
      peerId: peer.id,
      you: name,
      hostId: room.hostId ?? null,
      hostCamOn: room.hostCamOn,
      hostMicOn: room.hostMicOn,
      peers: [...room.peers.entries()]
        .filter(([id]) => id !== peer.id)
        .map(([id, p]) => ({ peerId: id, name: p.name })),
      history: room.history
    }))

    liveBroadcast(room, { type: 'peer-joined', peerId: peer.id, name }, peer.id)
    liveBroadcast(room, { type: 'chat', user: 'server', text: `${name} đã vào phòng` })
  },

  async message(peer, message) {
    const roomId = livePeerRoom.get(peer.id)
    const room = roomId ? liveRooms.get(roomId) : undefined
    const me = room?.peers.get(peer.id)
    if (!room || !me) return

    // Shape mong đợi từ shared/types/live.ts — dữ liệu ngoài nên các case
    // bên dưới vẫn kiểm tra runtime (typeof, sanitize) trước khi dùng
    let msg: LiveClientMessage
    try {
      msg = JSON.parse(message.text())
    } catch {
      return
    }

    switch (msg.type) {
      case 'chat': {
        const text = sanitizeChatText(msg.text)
        if (text) {
          const chatMsg = { user: me.name, text }
          liveBroadcast(room, { type: 'chat', ...chatMsg })
          await appendLiveHistory(room, chatMsg)
        }
        break
      }

      case 'start-live':
        // Chặn đua: đã có người khác đang phát → từ chối, báo host thật cho client
        if (room.hostId && room.hostId !== peer.id) {
          const currentHost = room.peers.get(room.hostId)
          peer.send(JSON.stringify({
            type: 'live-denied',
            hostId: room.hostId,
            hostName: currentHost?.name ?? ''
          }))
          break
        }
        room.hostId = peer.id
        // Buổi phát mới luôn bắt đầu với camera + micro bật
        room.hostCamOn = true
        room.hostMicOn = true
        liveBroadcast(room, { type: 'live-started', hostId: peer.id, hostName: me.name })
        break

      case 'media-state':
        // Chỉ chủ phòng mới được cập nhật trạng thái camera/micro
        if (room.hostId === peer.id) {
          room.hostCamOn = Boolean(msg.camOn)
          room.hostMicOn = Boolean(msg.micOn)
          liveBroadcast(room, {
            type: 'media-state',
            camOn: room.hostCamOn,
            micOn: room.hostMicOn
          }, peer.id)
        }
        break

      case 'stop-live':
        if (room.hostId === peer.id) {
          room.hostId = undefined
          liveBroadcast(room, { type: 'live-stopped' })
        }
        break

      case 'signal':
        // Chuyển tiếp tín hiệu WebRTC tới đúng 1 peer trong CÙNG phòng.
        // Bảo mật: chỉ cho phép trao đổi GIỮA chủ phòng và người xem — người
        // xem không thể gửi offer cho người xem khác để chiếm màn hình họ.
        if (typeof msg.to === 'string' && (peer.id === room.hostId || msg.to === room.hostId)) {
          room.peers.get(msg.to)?.peer.send(JSON.stringify({
            type: 'signal',
            from: peer.id,
            data: msg.data
          }))
        }
        break
    }
  },

  close(peer) {
    const roomId = livePeerRoom.get(peer.id)
    livePeerRoom.delete(peer.id)
    const room = roomId ? liveRooms.get(roomId) : undefined
    if (!room) return

    const name = room.peers.get(peer.id)?.name
    room.peers.delete(peer.id)

    // Chủ phòng thoát = buổi phát kết thúc
    if (room.hostId === peer.id) {
      room.hostId = undefined
      liveBroadcast(room, { type: 'live-stopped' })
    }

    if (room.peers.size === 0) {
      liveRooms.delete(room.id)
    } else if (name) {
      liveBroadcast(room, { type: 'peer-left', peerId: peer.id, name })
      liveBroadcast(room, { type: 'chat', user: 'server', text: `${name} đã rời phòng` })
    }
  },

  error(peer, error) {
    console.error('[live] error', peer.id, error)
  }
})

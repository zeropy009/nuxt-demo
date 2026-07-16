// GET /api/live-rooms — danh sách phòng live đang mở (cho trang sảnh /live)
export default defineEventHandler(() => {
  return [...liveRooms.values()].map(room => ({
    id: room.id,
    viewers: room.peers.size,
    live: Boolean(room.hostId),
    hostName: room.hostId ? room.peers.get(room.hostId)?.name ?? null : null
  }))
})

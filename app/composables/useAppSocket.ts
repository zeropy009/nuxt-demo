// Tầng vận chuyển WebSocket dùng chung cho chat (/_ws) và live (/_live).
// Lo phần chung: dựng URL ws/wss theo giao thức trang, quản lý trạng thái kết nối,
// mở khi vào trang / đóng khi rời trang, hàm gửi, và TỰ KẾT NỐI LẠI khi rớt.
// Phần xử lý tin đến (khác nhau giữa chat và live) do trang truyền vào qua onMessage.

export type SocketStatus = 'connecting' | 'open' | 'closed'

interface UseAppSocketOptions {
  // Xử lý mỗi tin nhận được (đã JSON.parse sẵn)
  onMessage: (data: any) => void | Promise<void>
  onOpen?: () => void
  onClose?: () => void
  // Tự kết nối khi component mounted (mặc định true)
  immediate?: boolean
}

// Backoff tăng dần khi kết nối lại: 1s, 2s, 4s, 8s, tối đa 10s
const RECONNECT_MAX_DELAY = 10_000

export function useAppSocket(path: string, options: UseAppSocketOptions) {
  const status = ref<SocketStatus>('connecting')
  let ws: WebSocket | undefined
  let manualClose = false           // true khi chủ động đóng (rời trang) → không reconnect
  let retry = 0                     // số lần thử lại liên tiếp, để tính backoff
  let retryTimer: ReturnType<typeof setTimeout> | undefined

  function open() {
    // Chỉ chạy ở trình duyệt (trang được SSR)
    if (import.meta.server) return
    const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
    ws = new WebSocket(`${protocol}://${location.host}${path}`)
    status.value = 'connecting'

    ws.onopen = () => {
      status.value = 'open'
      retry = 0                     // kết nối lại thành công → reset backoff
      options.onOpen?.()
    }
    ws.onmessage = (event) => {
      options.onMessage(JSON.parse(event.data))
    }
    ws.onclose = () => {
      status.value = 'closed'
      options.onClose?.()
      if (!manualClose) scheduleReconnect()
    }
  }

  function scheduleReconnect() {
    const delay = Math.min(RECONNECT_MAX_DELAY, 1000 * 2 ** retry)
    retry++
    retryTimer = setTimeout(open, delay)
  }

  // (Re)kết nối chủ động — cũng dùng cho nút "Kết nối lại"
  function connect() {
    manualClose = false
    retry = 0
    if (retryTimer) clearTimeout(retryTimer)
    open()
  }

  // Gửi: chuỗi thì gửi nguyên văn, object thì JSON hóa.
  // Trả về true nếu đã gửi, false nếu kết nối chưa sẵn sàng.
  function send(payload: unknown): boolean {
    if (ws?.readyState !== WebSocket.OPEN) return false
    ws.send(typeof payload === 'string' ? payload : JSON.stringify(payload))
    return true
  }

  function close() {
    manualClose = true              // đánh dấu cố ý đóng → chặn auto-reconnect
    if (retryTimer) clearTimeout(retryTimer)
    ws?.close()
  }

  if (options.immediate !== false) {
    onMounted(connect)
  }
  onBeforeUnmount(close)

  return { status, send, connect, close }
}

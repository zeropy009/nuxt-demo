// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  modules: ['nuxt-auth-utils'],
  runtimeConfig: {
    public: {
      // STUN server cho WebRTC (trang live). Ghi đè bằng NUXT_PUBLIC_STUN_URL trong .env
      stunUrl: 'stun:stun.l.google.com:19302',
      // Danh sách ICE server đầy đủ dạng JSON (STUN + TURN kèm credential).
      // Nếu set (qua NUXT_PUBLIC_ICE_SERVERS) sẽ được ưu tiên thay cho stunUrl.
      // Cần TURN khi 2 thiết bị khác mạng (điện thoại 4G...) không nối P2P trực tiếp được.
      iceServers: ''
    }
  },
  devServer: {
    // Port 3000-3001 đã bị dev container khác chiếm (127.0.0.1)
    port: 3002
  },
  nitro: {
    experimental: {
      websocket: true
    }
  }
})

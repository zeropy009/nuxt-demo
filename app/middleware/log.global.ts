// Global middleware — tự động chạy cho MỌI lần điều hướng, không cần khai báo.
// Mở console của trình duyệt VÀ terminal chạy `npm run dev` để thấy nó chạy ở cả 2 nơi:
// - Lần tải đầu (F5): log xuất hiện ở terminal (server, SSR) rồi ở browser console (hydrate)
// - Bấm link chuyển trang: chỉ log ở browser console (client-side navigation)
export default defineNuxtRouteMiddleware((to, from) => {
  const side = import.meta.server ? 'SERVER' : 'CLIENT'
  console.log(`[middleware log.global][${side}] ${from.fullPath} -> ${to.fullPath}`)
})

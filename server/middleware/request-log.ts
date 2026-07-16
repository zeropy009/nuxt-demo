// SERVER middleware (Nitro) — khác hoàn toàn route middleware!
// Chạy trên server cho MỌI HTTP request (trang, API, cả file _nuxt/*),
// không tham gia điều hướng client-side. Log chỉ xuất hiện ở terminal.
export default defineEventHandler((event) => {
  console.log(`[server middleware] ${event.method} ${getRequestURL(event).pathname}`)
})

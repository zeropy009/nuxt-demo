// Khai báo shape của session cho nuxt-auth-utils (module augmentation).
// Đặt trong shared/ để cả app lẫn server đều nhìn thấy type này.
// Phải khớp với dữ liệu ghi bằng setUserSession trong server/routes/auth/google.get.ts
declare module '#auth-utils' {
  interface User {
    email: string
    name: string
    picture?: string
  }

  interface UserSession {
    loggedInAt: number
  }
}

export {}

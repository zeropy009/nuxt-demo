<template>
  <div class="layout">
    <NuxtRouteAnnouncer />
    <nav class="nav">
      <NuxtLink to="/">Trang chủ</NuxtLink>
      <NuxtLink to="/dashboard">Dashboard (cần đăng nhập)</NuxtLink>
      <NuxtLink to="/chat">Chat (WebSocket)</NuxtLink>
      <NuxtLink to="/live">Live</NuxtLink>
      <NuxtLink to="/login">Đăng nhập</NuxtLink>
    </nav>
    <main class="main">
      <NuxtPage />
    </main>
  </div>
</template>

<style>
body {
  font-family: system-ui, sans-serif;
  margin: 0;
  background: #f5f5f5;
}
.nav {
  display: flex;
  gap: 1rem;
  padding: 1rem 2rem;
  background: #00dc82;
}
.nav a {
  color: #003543;
  text-decoration: none;
  font-weight: 600;
}
.nav a.router-link-active {
  text-decoration: underline;
}
.main {
  padding: 2rem;
}
button {
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 6px;
  background: #003543;
  color: white;
  cursor: pointer;
  font-size: 1rem;
}
</style>

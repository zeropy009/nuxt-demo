// Chuẩn hóa giá trị ?redirect thành một đường dẫn nội bộ AN TOÀN, hoặc fallback.
// Chống open redirect: chỉ nhận path bắt đầu bằng '/' NHƯNG loại '//' và '/\'
// vì trình duyệt hiểu '//evil.com' là chuyển sang domain khác.
export function safeInternalPath(
  raw: unknown,
  fallback = '/'
): string {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (typeof value !== 'string') return fallback
  if (!value.startsWith('/')) return fallback
  // '//host' hoặc '/\host' đều bị trình duyệt coi là protocol-relative URL
  if (value.startsWith('//') || value.startsWith('/\\')) return fallback
  return value
}

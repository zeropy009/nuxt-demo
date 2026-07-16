import { describe, it, expect } from 'vitest'
import { safeInternalPath } from '../shared/utils/redirect'

describe('safeInternalPath — chống open redirect', () => {
  it('nhận đường dẫn nội bộ hợp lệ', () => {
    expect(safeInternalPath('/chat')).toBe('/chat')
    expect(safeInternalPath('/live/room-1?x=1')).toBe('/live/room-1?x=1')
  })

  it('chặn URL tuyệt đối ra domain ngoài', () => {
    expect(safeInternalPath('https://evil.com')).toBe('/')
    expect(safeInternalPath('http://evil.com/path')).toBe('/')
  })

  it('chặn protocol-relative URL (//host và /\\host)', () => {
    // Đây là lỗ hổng đã sửa: '//evil.com' bắt đầu bằng '/' nhưng vẫn ra ngoài
    expect(safeInternalPath('//evil.com')).toBe('/')
    expect(safeInternalPath('/\\evil.com')).toBe('/')
  })

  it('chuẩn hóa mảng (?redirect=a&redirect=b) — lấy phần tử đầu', () => {
    expect(safeInternalPath(['/dashboard', '/chat'])).toBe('/dashboard')
    expect(safeInternalPath(['//evil.com'])).toBe('/')
  })

  it('dùng fallback khi giá trị không hợp lệ', () => {
    expect(safeInternalPath(undefined, '/dashboard')).toBe('/dashboard')
    expect(safeInternalPath('', '/dashboard')).toBe('/dashboard')
    expect(safeInternalPath(123, '/dashboard')).toBe('/dashboard')
    expect(safeInternalPath('relative/path', '/dashboard')).toBe('/dashboard')
  })
})

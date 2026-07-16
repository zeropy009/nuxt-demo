import { describe, it, expect } from 'vitest'
import { sanitizeChatText } from '../server/utils/live'

describe('sanitizeChatText — validate tin nhắn phía server', () => {
  it('trim khoảng trắng đầu/cuối', () => {
    expect(sanitizeChatText('  xin chao  ')).toBe('xin chao')
  })

  it('loại tin rỗng / chỉ khoảng trắng', () => {
    expect(sanitizeChatText('')).toBeNull()
    expect(sanitizeChatText('   ')).toBeNull()
    expect(sanitizeChatText('\n\t ')).toBeNull()
  })

  it('loại giá trị không phải chuỗi', () => {
    expect(sanitizeChatText(undefined)).toBeNull()
    expect(sanitizeChatText(null)).toBeNull()
    expect(sanitizeChatText(123)).toBeNull()
    expect(sanitizeChatText({ text: 'x' })).toBeNull()
  })

  it('cắt tin quá dài về tối đa 2000 ký tự', () => {
    const long = 'a'.repeat(5000)
    expect(sanitizeChatText(long)?.length).toBe(2000)
  })

  it('giữ nguyên tin hợp lệ độ dài bình thường', () => {
    expect(sanitizeChatText('tin nhắn bình thường')).toBe('tin nhắn bình thường')
  })
})

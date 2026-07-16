import { describe, it, expect } from 'vitest'
import { wsDemoToken } from '../server/utils/live'

describe('wsDemoToken — đọc cookie demo từ header', () => {
  it('lấy đúng token khi cookie đứng một mình', () => {
    expect(wsDemoToken('auth_token=demo-token-abc123')).toBe('demo-token-abc123')
  })

  it('lấy đúng token khi nằm giữa các cookie khác', () => {
    expect(wsDemoToken('foo=1; auth_token=xyz789; bar=2')).toBe('xyz789')
    expect(wsDemoToken('bar=2;auth_token=nospace')).toBe('nospace')
  })

  it('trả undefined khi không có cookie auth_token', () => {
    expect(wsDemoToken('foo=1; bar=2')).toBeUndefined()
    expect(wsDemoToken('')).toBeUndefined()
    expect(wsDemoToken(null)).toBeUndefined()
    expect(wsDemoToken(undefined)).toBeUndefined()
  })

  it('không nhầm với cookie có tên chứa auth_token', () => {
    // "my_auth_token" không được khớp như "auth_token"
    expect(wsDemoToken('my_auth_token=wrong')).toBeUndefined()
  })
})

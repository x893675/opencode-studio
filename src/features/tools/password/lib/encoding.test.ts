import { describe, expect, it } from 'vitest'
import { bytesToBase32, bytesToBase64, bytesToBase64Url, bytesToHex, encodeSecret } from './encoding'

const ascii = (text: string) => new TextEncoder().encode(text)

describe('bytesToBase32', () => {
  // RFC 4648 §10 官方向量（输出不带 padding）
  it.each([
    ['', ''],
    ['f', 'MY'],
    ['fo', 'MZXQ'],
    ['foo', 'MZXW6'],
    ['foob', 'MZXW6YQ'],
    ['fooba', 'MZXW6YTB'],
    ['foobar', 'MZXW6YTBOI'],
  ])('encodes %o as %s', (input, expected) => {
    expect(bytesToBase32(ascii(input))).toBe(expected)
  })
})

describe('base64 family', () => {
  it('keeps padding for standard base64 and strips it for base64url', () => {
    expect(bytesToBase64(ascii('f'))).toBe('Zg==')
    expect(bytesToBase64(ascii('fo'))).toBe('Zm8=')
    expect(bytesToBase64(ascii('foobar'))).toBe('Zm9vYmFy')
    expect(bytesToBase64Url(ascii('f'))).toBe('Zg')
  })

  it('uses - and _ in base64url', () => {
    // 0xfb 0xff 0xbf → 标准 +/ 变成 -_
    expect(bytesToBase64(new Uint8Array([0xfb, 0xff, 0xbf]))).toBe('+/+/')
    expect(bytesToBase64Url(new Uint8Array([0xfb, 0xff, 0xbf]))).toBe('-_-_')
  })

  it('encodes hex with two digits per byte', () => {
    expect(bytesToHex(new Uint8Array([0, 1, 15, 16, 255]))).toBe('00010f10ff')
  })

  it('dispatches by encoding name', () => {
    const bytes = ascii('foobar')
    expect(encodeSecret(bytes, 'hex')).toBe('666f6f626172')
    expect(encodeSecret(bytes, 'base32')).toBe('MZXW6YTBOI')
    expect(encodeSecret(bytes, 'base64')).toBe('Zm9vYmFy')
  })
})

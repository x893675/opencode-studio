const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

function encodeBase64WithAlphabet(bytes: Uint8Array, alphabet: string, pad: boolean): string {
  let out = ''
  let i = 0
  for (; i + 2 < bytes.length; i += 3) {
    const chunk = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]
    out += alphabet[(chunk >> 18) & 63]
    out += alphabet[(chunk >> 12) & 63]
    out += alphabet[(chunk >> 6) & 63]
    out += alphabet[chunk & 63]
  }

  const remainder = bytes.length - i
  if (remainder === 1) {
    const chunk = bytes[i] << 16
    out += alphabet[(chunk >> 18) & 63]
    out += alphabet[(chunk >> 12) & 63]
    if (pad) out += '=='
  } else if (remainder === 2) {
    const chunk = (bytes[i] << 16) | (bytes[i + 1] << 8)
    out += alphabet[(chunk >> 18) & 63]
    out += alphabet[(chunk >> 12) & 63]
    out += alphabet[(chunk >> 6) & 63]
    if (pad) out += '='
  }
  return out
}

export function bytesToBase64(bytes: Uint8Array): string {
  return encodeBase64WithAlphabet(bytes, BASE64_ALPHABET, true)
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return encodeBase64WithAlphabet(bytes, BASE64URL_ALPHABET, false)
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = ''
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0')
  return out
}

/**
 * RFC 4648 base32：TOTP 生态（Google Authenticator 等）使用大写、无 padding 的形式。
 */
export function bytesToBase32(bytes: Uint8Array): string {
  let out = ''
  let buffer = 0
  let bits = 0
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += BASE32_ALPHABET[(buffer >> (bits - 5)) & 31]
      bits -= 5
    }
    buffer &= (1 << bits) - 1
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(buffer << (5 - bits)) & 31]
  }
  return out
}

export type SecretEncoding = 'base64' | 'base64url' | 'hex' | 'base32'

export function encodeSecret(bytes: Uint8Array, encoding: SecretEncoding): string {
  switch (encoding) {
    case 'base64':
      return bytesToBase64(bytes)
    case 'base64url':
      return bytesToBase64Url(bytes)
    case 'hex':
      return bytesToHex(bytes)
    case 'base32':
      return bytesToBase32(bytes)
  }
}

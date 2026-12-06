/**
 * OpenSSH 密钥格式的纯函数实现（`openssh-key-v1`）。
 *
 * 这一层只负责「给定密钥材料 → 字节 / 文本」，随机数与 WebCrypto 由调用方注入，
 * 方便用固定种子做 golden 测试。格式参考 PROTOCOL.key：
 *
 *   "openssh-key-v1\0"
 *   string ciphername / kdfname / kdfoptions
 *   uint32 nkeys
 *   string publickey
 *   string encrypted_privatekey
 */
import bcryptPbkdf from 'bcrypt-pbkdf'
import { ctr } from '@noble/ciphers/aes.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToBase64 } from './encoding'

export type SshAlgorithm = 'ed25519' | 'rsa' | 'ecdsa'

export interface Ed25519KeyMaterial {
  type: 'ed25519'
  /** 32 字节公钥 */
  publicKey: Uint8Array
  /** 64 字节私钥（seed ‖ publicKey），OpenSSH 的存储形式 */
  privateKey: Uint8Array
}

export interface EcdsaKeyMaterial {
  type: 'ecdsa'
  curve: 'nistp256'
  /** 未压缩点 0x04 ‖ X ‖ Y */
  publicKey: Uint8Array
  /** 32 字节标量 */
  privateKey: Uint8Array
}

export interface RsaKeyMaterial {
  type: 'rsa'
  n: bigint
  e: bigint
  d: bigint
  p: bigint
  q: bigint
  /** q⁻¹ mod p，PKCS#8 里的 coefficient 可直接复用 */
  iqmp: bigint
}

export type SshKeyMaterial = Ed25519KeyMaterial | EcdsaKeyMaterial | RsaKeyMaterial

const OPENSSH_MAGIC = new TextEncoder().encode('openssh-key-v1\0')
const BCRYPT_ROUNDS = 16
const PRIVATE_KEY_BLOCK_SIZE = 8
const ENCRYPTED_KEY_BLOCK_SIZE = 16

export const SSH_ALGORITHM_NAMES: Record<SshAlgorithm, string> = {
  ed25519: 'ssh-ed25519',
  rsa: 'ssh-rsa',
  ecdsa: 'ecdsa-sha2-nistp256',
}

export function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

export function uint32(value: number): Uint8Array {
  const out = new Uint8Array(4)
  new DataView(out.buffer).setUint32(0, value >>> 0, false)
  return out
}

export function sshString(data: Uint8Array | string): Uint8Array {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data
  return concatBytes(uint32(bytes.length), bytes)
}

/** 正整数的的最短大端表示（0 → 空数组） */
export function bigintToBytes(value: bigint): Uint8Array {
  if (value < 0n) throw new Error('bigintToBytes: 只支持非负整数')
  if (value === 0n) return new Uint8Array(0)
  let hex = value.toString(16)
  if (hex.length % 2 === 1) hex = `0${hex}`
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

/**
 * SSH mpint：两补码大端、最短表示；最高位为 1 时必须补一个 0x00，
 * 否则接收方会读成负数（这也是手写 OpenSSH 格式最容易踩的坑）。
 */
export function sshMpint(value: bigint): Uint8Array {
  const bytes = bigintToBytes(value)
  if (bytes.length === 0) return uint32(0)
  if ((bytes[0] & 0x80) !== 0) {
    return sshString(concatBytes(new Uint8Array([0]), bytes))
  }
  return sshString(bytes)
}

export function buildPublicKeyBlob(key: SshKeyMaterial): Uint8Array {
  switch (key.type) {
    case 'ed25519':
      return concatBytes(sshString('ssh-ed25519'), sshString(key.publicKey))
    case 'rsa':
      return concatBytes(sshString('ssh-rsa'), sshMpint(key.e), sshMpint(key.n))
    case 'ecdsa':
      return concatBytes(sshString('ecdsa-sha2-nistp256'), sshString('nistp256'), sshString(key.publicKey))
  }
}

export function buildPublicKeyLine(key: SshKeyMaterial, comment?: string): string {
  const blob = bytesToBase64(buildPublicKeyBlob(key))
  const suffix = comment?.trim() ? ` ${comment.trim()}` : ''
  return `${SSH_ALGORITHM_NAMES[key.type]} ${blob}${suffix}`
}

/** OpenSSH 指纹：SHA256 + base64，去掉 padding */
export function sshFingerprint(key: SshKeyMaterial): string {
  const digest = sha256(buildPublicKeyBlob(key))
  return `SHA256:${bytesToBase64(digest).replace(/=+$/, '')}`
}

function buildPrivateKeyFields(key: SshKeyMaterial): Uint8Array {
  switch (key.type) {
    case 'ed25519':
      return concatBytes(sshString('ssh-ed25519'), sshString(key.publicKey), sshString(key.privateKey))
    case 'ecdsa':
      return concatBytes(
        sshString('ecdsa-sha2-nistp256'),
        sshString('nistp256'),
        sshString(key.publicKey),
        sshMpint(BigInt(`0x${toHex(key.privateKey)}`)),
      )
    case 'rsa':
      return concatBytes(
        sshString('ssh-rsa'),
        sshMpint(key.n),
        sshMpint(key.e),
        sshMpint(key.d),
        sshMpint(key.iqmp),
        sshMpint(key.p),
        sshMpint(key.q),
      )
  }
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

function padToBlockSize(data: Uint8Array, blockSize: number): Uint8Array {
  const remainder = data.length % blockSize
  if (remainder === 0) return data
  const padding = new Uint8Array(blockSize - remainder)
  for (let i = 0; i < padding.length; i++) padding[i] = i + 1
  return concatBytes(data, padding)
}

export interface BuildPrivateKeyOptions {
  key: SshKeyMaterial
  comment?: string
  /** 为空则输出未加密私钥 */
  passphrase?: string
  /** 测试注入：返回 n 字节随机数据 */
  random?: (length: number) => Uint8Array
}

export interface OpenSshPrivateKey {
  /** 完整 PEM 文本（含 BEGIN/END 行） */
  text: string
  /** 是否带口令加密 */
  encrypted: boolean
  publicKeyLine: string
  fingerprint: string
}

export function buildOpenSshPrivateKey(options: BuildPrivateKeyOptions): OpenSshPrivateKey {
  const random = options.random ?? defaultRandom
  const comment = options.comment?.replace(/[\r\n]+/g, ' ').trim() ?? ''
  const passphrase = options.passphrase ?? ''

  const checkInt = random(4)
  const checkValue = new DataView(checkInt.buffer, checkInt.byteOffset, 4).getUint32(0, false)

  const plain = concatBytes(
    uint32(checkValue),
    uint32(checkValue),
    buildPrivateKeyFields(options.key),
    sshString(comment),
  )

  const encrypted = passphrase.length > 0
  const blockSize = encrypted ? ENCRYPTED_KEY_BLOCK_SIZE : PRIVATE_KEY_BLOCK_SIZE
  const padded = padToBlockSize(plain, blockSize)

  const publicBlob = buildPublicKeyBlob(options.key)

  let cipherName = 'none'
  let kdfName = 'none'
  let kdfOptions: Uint8Array<ArrayBufferLike> = new Uint8Array(0)
  let privateSection: Uint8Array<ArrayBufferLike> = padded

  if (encrypted) {
    cipherName = 'aes256-ctr'
    kdfName = 'bcrypt'
    const salt = random(16)
    kdfOptions = concatBytes(sshString(salt), uint32(BCRYPT_ROUNDS))

    const keyMaterial = new Uint8Array(48)
    const passBytes = new TextEncoder().encode(passphrase)
    bcryptPbkdf.pbkdf(passBytes, passBytes.length, salt, salt.length, keyMaterial, 48, BCRYPT_ROUNDS)

    const cipher = ctr(keyMaterial.slice(0, 32), keyMaterial.slice(32, 48))
    privateSection = new Uint8Array(cipher.encrypt(padded))
  }

  const blob = concatBytes(
    OPENSSH_MAGIC,
    sshString(cipherName),
    sshString(kdfName),
    sshString(kdfOptions),
    uint32(1),
    sshString(publicBlob),
    sshString(privateSection),
  )

  return {
    text: toPem(blob),
    encrypted,
    publicKeyLine: buildPublicKeyLine(options.key, comment),
    fingerprint: sshFingerprint(options.key),
  }
}

function defaultRandom(length: number): Uint8Array {
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  return bytes
}

function toPem(blob: Uint8Array): string {
  const base64 = bytesToBase64(blob)
  const lines: string[] = []
  for (let i = 0; i < base64.length; i += 70) {
    lines.push(base64.slice(i, i + 70))
  }
  return `-----BEGIN OPENSSH PRIVATE KEY-----\n${lines.join('\n')}\n-----END OPENSSH PRIVATE KEY-----\n`
}

/**
 * 只用于测试与调试：解析我们自己产出的私钥结构。
 * 生产路径不需要回读私钥，所以没有做成完整解析器。
 */
export interface ParsedOpenSshPrivateKey {
  cipherName: string
  kdfName: string
  publicBlob: Uint8Array
  privateSection: Uint8Array
}

class Reader {
  private offset = 0
  private readonly bytes: Uint8Array

  constructor(bytes: Uint8Array) {
    this.bytes = bytes
  }

  get done(): boolean {
    return this.offset >= this.bytes.length
  }

  readUint32(): number {
    const view = new DataView(this.bytes.buffer, this.bytes.byteOffset + this.offset, 4)
    this.offset += 4
    return view.getUint32(0, false)
  }

  readBytes(length: number): Uint8Array {
    const out = this.bytes.slice(this.offset, this.offset + length)
    this.offset += length
    return out
  }

  readString(): Uint8Array {
    return this.readBytes(this.readUint32())
  }
}

export function parseOpenSshPrivateKey(text: string, passphrase?: string): ParsedOpenSshPrivateKey {
  const body = text
    .replace(/-----BEGIN OPENSSH PRIVATE KEY-----/, '')
    .replace(/-----END OPENSSH PRIVATE KEY-----/, '')
    .replace(/\s+/g, '')
  const blob = base64ToBytes(body)

  const magic = new TextDecoder().decode(blob.slice(0, OPENSSH_MAGIC.length))
  if (magic !== 'openssh-key-v1\0') throw new Error('不是 OpenSSH 私钥')

  const reader = new Reader(blob.slice(OPENSSH_MAGIC.length))
  const cipherName = new TextDecoder().decode(reader.readString())
  const kdfName = new TextDecoder().decode(reader.readString())
  const kdfOptions = reader.readString()
  const nkeys = reader.readUint32()
  if (nkeys !== 1) throw new Error('只支持单密钥私钥')
  const publicBlob = reader.readString()
  let privateSection = reader.readString()

  if (cipherName !== 'none') {
    if (!passphrase) throw new Error('该私钥需要口令')
    if (cipherName !== 'aes256-ctr' || kdfName !== 'bcrypt') throw new Error(`不支持的加密方式 ${cipherName}`)
    const kdfReader = new Reader(kdfOptions)
    const salt = kdfReader.readString()
    const rounds = kdfReader.readUint32()
    const keyMaterial = new Uint8Array(48)
    const passBytes = new TextEncoder().encode(passphrase)
    bcryptPbkdf.pbkdf(passBytes, passBytes.length, salt, salt.length, keyMaterial, 48, rounds)
    privateSection = ctr(keyMaterial.slice(0, 32), keyMaterial.slice(32, 48)).decrypt(privateSection)
  }

  return { cipherName, kdfName, publicBlob, privateSection }
}

function base64ToBytes(base64: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const clean = base64.replace(/=+$/, '')
  const out: number[] = []
  let buffer = 0
  let bits = 0
  for (const char of clean) {
    const value = alphabet.indexOf(char)
    if (value < 0) throw new Error('非法 base64')
    buffer = (buffer << 6) | value
    bits += 6
    if (bits >= 8) {
      bits -= 8
      out.push((buffer >> bits) & 0xff)
    }
    buffer &= (1 << bits) - 1
  }
  return new Uint8Array(out)
}

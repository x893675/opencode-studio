import { describe, expect, it } from 'vitest'
import { parsePkcs8RsaPrivateKey } from './rsaDer'
import {
  bigintToBytes,
  buildOpenSshPrivateKey,
  buildPublicKeyBlob,
  buildPublicKeyLine,
  concatBytes,
  parseOpenSshPrivateKey,
  sshMpint,
  uint32,
  type SshKeyMaterial,
} from './ssh'
import { bytesToBase64 } from './encoding'

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

/** RFC 8032 §7.1 TEST 1：固定种子一定有固定公钥 */
const RFC8032_SEED = fromHex('9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60')
const RFC8032_PUBLIC = fromHex('d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a')

const deterministicRandom = (length: number) => new Uint8Array(length).fill(0x2a)

class Reader {
  private offset = 0
  private readonly bytes: Uint8Array

  constructor(bytes: Uint8Array) {
    this.bytes = bytes
  }

  uint32(): number {
    const value = new DataView(this.bytes.buffer, this.bytes.byteOffset + this.offset, 4).getUint32(0, false)
    this.offset += 4
    return value
  }

  bytesOf(length: number): Uint8Array {
    const out = this.bytes.slice(this.offset, this.offset + length)
    this.offset += length
    return out
  }

  string(): Uint8Array {
    return this.bytesOf(this.uint32())
  }

  rest(): Uint8Array {
    return this.bytes.slice(this.offset)
  }
}

describe('ssh primitives', () => {
  it('encodes uint32 big-endian', () => {
    expect([...uint32(1)]).toEqual([0, 0, 0, 1])
    expect([...uint32(0x01020304)]).toEqual([1, 2, 3, 4])
  })

  it('encodes mpint with a leading zero when the high bit is set', () => {
    // 0x80 的最高位是 1：不补 0 会被读成负数
    expect(toHex(sshMpint(0x80n))).toBe('000000020080')
    expect(toHex(sshMpint(0x7fn))).toBe('000000017f')
    expect(toHex(sshMpint(0n))).toBe('00000000')
  })

  it('strips leading zeros from big integers', () => {
    expect(toHex(bigintToBytes(0x00ffn))).toBe('ff')
    expect(toHex(bigintToBytes(0xff00n))).toBe('ff00')
  })
})

describe('OpenSSH private key', () => {
  const key: SshKeyMaterial = {
    type: 'ed25519',
    publicKey: RFC8032_PUBLIC,
    privateKey: concatBytes(RFC8032_SEED, RFC8032_PUBLIC),
  }

  it('wraps the blob in PEM markers and reports the algorithm', () => {
    const result = buildOpenSshPrivateKey({ key, comment: 'test@example', random: deterministicRandom })
    expect(result.text.startsWith('-----BEGIN OPENSSH PRIVATE KEY-----\n')).toBe(true)
    expect(result.text.trimEnd().endsWith('-----END OPENSSH PRIVATE KEY-----')).toBe(true)
    expect(result.encrypted).toBe(false)
    expect(result.publicKeyLine).toBe(`ssh-ed25519 ${bytesToBase64(buildPublicKeyBlob(key))} test@example`)
    expect(result.fingerprint.startsWith('SHA256:')).toBe(true)
  })

  it('round-trips the unencrypted structure', () => {
    const result = buildOpenSshPrivateKey({ key, comment: 'test@example', random: deterministicRandom })
    const parsed = parseOpenSshPrivateKey(result.text)

    expect(parsed.cipherName).toBe('none')
    expect(parsed.kdfName).toBe('none')
    expect(toHex(parsed.publicBlob)).toBe(toHex(buildPublicKeyBlob(key)))

    const reader = new Reader(parsed.privateSection)
    const check1 = reader.uint32()
    const check2 = reader.uint32()
    expect(check1).toBe(check2)

    expect(new TextDecoder().decode(reader.string())).toBe('ssh-ed25519')
    expect(toHex(reader.string())).toBe(toHex(RFC8032_PUBLIC))
    expect(toHex(reader.string())).toBe(toHex(concatBytes(RFC8032_SEED, RFC8032_PUBLIC)))
    expect(new TextDecoder().decode(reader.string())).toBe('test@example')

    // 剩余的是递增填充：1, 2, 3 …
    const padding = reader.rest()
    expect(padding.length).toBeGreaterThan(0)
    expect([...padding]).toEqual(Array.from({ length: padding.length }, (_, index) => index + 1))
  })

  it('encrypts with a passphrase and decrypts back to the same fields', () => {
    const result = buildOpenSshPrivateKey({
      key,
      comment: 'encrypted@example',
      passphrase: 'correct horse battery staple',
      random: deterministicRandom,
    })
    expect(result.encrypted).toBe(true)

    expect(() => parseOpenSshPrivateKey(result.text)).toThrow('该私钥需要口令')

    const parsed = parseOpenSshPrivateKey(result.text, 'correct horse battery staple')
    expect(parsed.cipherName).toBe('aes256-ctr')
    const reader = new Reader(parsed.privateSection)
    expect(reader.uint32()).toBe(reader.uint32())
    expect(new TextDecoder().decode(reader.string())).toBe('ssh-ed25519')
    expect(toHex(reader.string())).toBe(toHex(RFC8032_PUBLIC))
    expect(toHex(reader.string())).toBe(toHex(concatBytes(RFC8032_SEED, RFC8032_PUBLIC)))
    expect(new TextDecoder().decode(reader.string())).toBe('encrypted@example')
  })

  it('keeps the comment on the public key line and drops newlines', () => {
    const result = buildOpenSshPrivateKey({ key, comment: 'a\nb', random: deterministicRandom })
    expect(result.publicKeyLine.endsWith(' a b')).toBe(true)
    expect(buildPublicKeyLine(key, undefined)).toBe(`ssh-ed25519 ${bytesToBase64(buildPublicKeyBlob(key))}`)
  })
})

/**
 * 固定的 2048 位 RSA 私钥（PKCS#8，由 WebCrypto 生成一次后固化）。
 * 用固定 fixture 而不是运行时生成：jsdom 里没有 SubtleCrypto，且失败时更容易复现。
 */
const RSA_PKCS8_HEX =
  '308204bd020100300d06092a864886f70d0101010500048204a7308204a30201000282010100c48d2387648a13537c698f0165b844295dda93c6401a66e25eaa65a44286d27e394c8ac94dc23e32959d68242d4b242ba26e19fce5c3b077522795c990d111d026c85da160c9f8273c1c69b832d68ba92ef22c9f52dd9c84e159aec44634eaf842eaf2ebd087a091c7207663c97c36dd6b9603e4b5f30034b9d6e6986460e633260d4ee0d7b313fc283c776a91809d1a3ab4ab74c51ecb9917c735890f460e9f22ccf5aeae1396f8cc4e634ed4ddfb2d6a30618eacadc634a83270a1907b17684b5d22c50b6e1fba2302304e82bb7338a17a48bb546d6af0855750741433ad97b297dd1c98573c06eaf25000f5b7fe0523924fb872c61239809f037f33417a3d0203010001028201002a8a63b4b3a980da5274a45b889113cba2412337c6fb0fe691d7ae8d194b05f704ded0b1162fe2f75ed3854d43325ebf44f63090c08814c3169873be7f26090574c76c20780aeeb74b36d918e183f71164944cdd24f9cb1d258b1c1ce61720fe1fb9ab5f27b09b2bc21e0011c3f3ab0a4c75591d60d619e6cf8c3837a68e24746eaecc77b124e32d3639aa256aa795b2526324a908a4a49706bb4afe4ff7cb0a041003a9689298a6ed52c691dda72c4cafb2a139fbfed806147d3ee9552563d0e153199ce0a2fb443b4f38df1027bb128527bf36a9fee0e7b6046cd9c80e1f6f2053f7c4fc5dd28791d41dd3be3fec434c7b5ac1e987fe65281df8ad830a8d0102818100ff578beb7122fdef92ba6e28d68202d3343a78cf7552beb3a22ad39ba4584cea102a4422ffb2e77d3909bc9f47a226e8e546b061bc29b2197804f52f053a8bbef20ceace26c1b9e8a7568a85ef04eccc14138d433cf6491c9915d7da0b04ce9948449472a0601cb5d2adf4d60fe421f9fb59e7eef536c513338fecd3f2a376bd02818100c50ece9982056fc5b88835fa587f8eaef183ef0da41621f6d31ec19b35d919cb1b7f195e0d4a94f16217d4c70727c7624ea7bf1d8f08914e3ed15044391a6ddc0f94429cf27b8b3c9887a5d9bd73d0e97e5f22f2bb7041f82eb49e6f71d13d29c0a7d61b1e05d0af2511910d50e021c22d172a7b9046f0945212ed6bbcee098102818067a338ff4ee44cfd3828c31d803334c254a886f06d463070e899495a1ad25c25847a233db15b03ea2784743291f896a260acd85a52ecf984acda164a076d43db3493599a62d0ae8c679f108a5c013bbb794a96437c32da69e9189c8bbb7d2ffdb6ff5ee14786bb20716a79bd88a5a7c4b6e83ee316542c99268c7c2b6a883e61028181008c8548927303897707662a87c14004f17fcc435608e2b78999775f3c5d23d99eda96c1f22dac3796020b58722d0a12c669ac793e8cd6e13758d84e52b81dbea5a47e671a2058352c1ae0f045db3191924fc96bd488113f19c9c4870e95ad4dde4e41e10e2954a041a53f679e8543af0f16b4645904c3719f72ff884ac1c9450102818042f2c336131ddab92676dd70b3bbf285709125aa15f8999a7f9b638ce95b4e2463c141498341a539b3f915406dd4203c7bb5c07b2b3da25bc3f49de7175dee6639aa1754b244bd3c3adfcbccf0db7deb0b080032f0a14abc253a0b1db4ad06d412a968068609faf876b69c9a8db9bda73794388330a2c5485320b6c7a2b84a53'

describe('RSA key material', () => {
  it('parses PKCS#8 and builds a valid OpenSSH key', () => {
    const parts = parsePkcs8RsaPrivateKey(fromHex(RSA_PKCS8_HEX))

    expect(parts.e).toBe(65537n)
    expect(parts.n.toString(2).length).toBe(2048)
    // p * q = n 是 RSA 最基本的自洽检查
    expect(parts.p * parts.q).toBe(parts.n)

    const key: SshKeyMaterial = { type: 'rsa', ...parts }
    const result = buildOpenSshPrivateKey({ key, comment: 'rsa@example', random: deterministicRandom })
    expect(result.publicKeyLine.startsWith('ssh-rsa ')).toBe(true)

    const parsed = parseOpenSshPrivateKey(result.text)
    const reader = new Reader(parsed.privateSection)
    reader.uint32()
    reader.uint32()
    expect(new TextDecoder().decode(reader.string())).toBe('ssh-rsa')
  })
})

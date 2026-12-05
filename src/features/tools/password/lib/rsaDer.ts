/**
 * PKCS#8 → RSA 私钥字段的最小 DER 解析。
 *
 * WebCrypto 只能导出 pkcs8，而 OpenSSH 私钥需要 n/e/d/p/q/iqmp，所以这里
 * 只解析 RSA 需要的三层结构，不做通用 ASN.1：
 *
 *   PrivateKeyInfo ::= SEQUENCE { INTEGER 0, SEQUENCE {…}, OCTET STRING }
 *   RSAPrivateKey  ::= SEQUENCE { version, n, e, d, p, q, dp, dq, qi }
 */
export interface RsaPrivateKeyParts {
  n: bigint
  e: bigint
  d: bigint
  p: bigint
  q: bigint
  /** q⁻¹ mod p，与 OpenSSH 的 iqmp 同义 */
  iqmp: bigint
}

interface DerElement {
  tag: number
  value: Uint8Array
}

function readElement(bytes: Uint8Array, offset: number): { element: DerElement; next: number } {
  if (offset + 2 > bytes.length) throw new Error('DER: 数据被截断')
  const tag = bytes[offset]
  let cursor = offset + 1
  let length = bytes[cursor++]

  if (length & 0x80) {
    const lengthBytes = length & 0x7f
    if (lengthBytes === 0 || lengthBytes > 4) throw new Error('DER: 不支持的长度编码')
    length = 0
    for (let i = 0; i < lengthBytes; i++) {
      length = length * 256 + bytes[cursor++]
    }
  }

  const end = cursor + length
  if (end > bytes.length) throw new Error('DER: 长度超出数据范围')
  return { element: { tag, value: bytes.slice(cursor, end) }, next: end }
}

function readChildren(container: Uint8Array): DerElement[] {
  const children: DerElement[] = []
  let offset = 0
  while (offset < container.length) {
    const { element, next } = readElement(container, offset)
    children.push(element)
    offset = next
  }
  return children
}

function readBigint(element: DerElement): bigint {
  if (element.tag !== 0x02) throw new Error(`DER: 期望 INTEGER，实际 0x${element.tag.toString(16)}`)
  if (element.value.length === 0) return 0n
  const hex = Array.from(element.value, byte => byte.toString(16).padStart(2, '0')).join('')
  return BigInt(`0x${hex}`)
}

export function parsePkcs8RsaPrivateKey(der: Uint8Array): RsaPrivateKeyParts {
  const outer = readElement(der, 0)
  if (outer.element.tag !== 0x30) throw new Error('DER: 顶层不是 SEQUENCE')

  const privateKeyInfo = readChildren(outer.element.value)
  if (privateKeyInfo.length < 3) throw new Error('DER: PrivateKeyInfo 字段不足')
  const octet = privateKeyInfo[2]
  if (octet.tag !== 0x04) throw new Error('DER: 第三个字段不是 OCTET STRING')

  const rsa = readElement(octet.value, 0)
  if (rsa.element.tag !== 0x30) throw new Error('DER: RSAPrivateKey 不是 SEQUENCE')

  const fields = readChildren(rsa.element.value)
  if (fields.length < 9) throw new Error('DER: RSAPrivateKey 字段不足')

  return {
    n: readBigint(fields[1]),
    e: readBigint(fields[2]),
    d: readBigint(fields[3]),
    p: readBigint(fields[4]),
    q: readBigint(fields[5]),
    iqmp: readBigint(fields[8]),
  }
}

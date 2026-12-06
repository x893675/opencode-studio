import { ed25519 } from '@noble/curves/ed25519.js'
import { p256 } from '@noble/curves/nist.js'
import { parsePkcs8RsaPrivateKey } from './rsaDer'
import { concatBytes, type SshKeyMaterial } from './ssh'

export type SshKeyAlgorithm = 'ed25519' | 'rsa-2048' | 'rsa-3072' | 'rsa-4096' | 'ecdsa-p256'

export const SSH_KEY_ALGORITHMS: SshKeyAlgorithm[] = ['ed25519', 'rsa-3072', 'rsa-2048', 'rsa-4096', 'ecdsa-p256']

/**
 * `crypto.subtle` 只在安全上下文（https / localhost / Tauri）存在。
 * 局域网 HTTP 部署下 RSA 用不了，Ed25519 / ECDSA 走纯 JS 不受影响。
 */
export function hasWebCrypto(): boolean {
  return typeof crypto !== 'undefined' && typeof crypto.subtle?.generateKey === 'function'
}

export function isSshAlgorithmAvailable(algorithm: SshKeyAlgorithm): boolean {
  return algorithm.startsWith('rsa-') ? hasWebCrypto() : true
}

export function sshAlgorithmUsesWebCrypto(algorithm: SshKeyAlgorithm): boolean {
  return algorithm.startsWith('rsa-')
}

/** 默认不填注释：OpenSSH 允许没有注释，用户需要时自己输入 */
export function defaultComment(): string {
  return ''
}

export function defaultPrivateKeyFileName(algorithm: SshKeyAlgorithm): string {
  if (algorithm === 'rsa-2048' || algorithm === 'rsa-3072' || algorithm === 'rsa-4096') return 'id_rsa'
  if (algorithm === 'ecdsa-p256') return 'id_ecdsa'
  return 'id_ed25519'
}

export async function generateSshKeyMaterial(algorithm: SshKeyAlgorithm): Promise<SshKeyMaterial> {
  switch (algorithm) {
    case 'ed25519': {
      const secret = ed25519.utils.randomSecretKey()
      const publicKey = ed25519.getPublicKey(secret)
      return { type: 'ed25519', publicKey, privateKey: concatBytes(secret, publicKey) }
    }
    case 'ecdsa-p256': {
      const secret = p256.utils.randomSecretKey()
      // false = 未压缩点（0x04 ‖ X ‖ Y），OpenSSH 的 Q 就是这个形式
      const publicKey = p256.getPublicKey(secret, false)
      return { type: 'ecdsa', curve: 'nistp256', publicKey, privateKey: secret }
    }
    case 'rsa-2048':
    case 'rsa-3072':
    case 'rsa-4096': {
      if (!hasWebCrypto()) throw new Error('password.ssh.error.insecureContext')
      const modulusLength = Number(algorithm.slice(4))
      const params: RsaHashedKeyGenParams = {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength,
        publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
        hash: 'SHA-256',
      }
      const pair = (await crypto.subtle.generateKey(params, true, ['sign', 'verify'])) as CryptoKeyPair
      const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey))
      const parts = parsePkcs8RsaPrivateKey(pkcs8)
      return { type: 'rsa', ...parts }
    }
  }
}

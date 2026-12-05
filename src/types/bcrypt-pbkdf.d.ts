// bcrypt-pbkdf 没有发布类型声明；这里只声明我们实际用到的 C 风格签名。
declare module 'bcrypt-pbkdf' {
  interface BcryptPbkdf {
    /** pass/passlen 与 salt/saltlen 都要显式给出长度；结果写入 key（长度 keylen） */
    pbkdf(
      pass: Uint8Array,
      passlen: number,
      salt: Uint8Array,
      saltlen: number,
      key: Uint8Array,
      keylen: number,
      rounds: number,
    ): number
  }

  const bcryptPbkdf: BcryptPbkdf
  export default bcryptPbkdf
}

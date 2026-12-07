/// <reference types="node" />

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

export function resolveBuildVersion({
  baseVersion,
  sha,
  refType,
  refName,
}: {
  baseVersion: string
  sha: string
  refType?: string
  refName?: string
}): string {
  if (refType === 'tag') {
    const version = (refName ?? '').replace(/^v/, '')
    if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
      throw new Error(`Invalid release tag: ${refName}`)
    }
    if (version !== baseVersion) {
      throw new Error(`Release tag ${refName} does not match package.json version ${baseVersion}`)
    }
    return version
  }
  if (!/^[0-9a-f]{7,40}$/i.test(sha)) {
    throw new Error('Build commit SHA is missing or invalid. Set BUILD_COMMIT_SHA when building without Git.')
  }
  return `${baseVersion}-dev.${sha.slice(0, 7).toLowerCase()}`
}

/** GitHub refs are authoritative: main builds remain dev builds even at a tagged commit. */
export function getBuildVersion(env: NodeJS.ProcessEnv = process.env, root = new URL('../', import.meta.url)): string {
  const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8')) as { version: string }
  const refType = env.BUILD_REF_TYPE || env.GITHUB_REF_TYPE
  const refName = env.BUILD_REF_NAME || env.GITHUB_REF_NAME
  const sha =
    env.BUILD_COMMIT_SHA ||
    env.GITHUB_SHA ||
    (refType === 'tag' ? '' : execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim())
  const version = resolveBuildVersion({ baseVersion: pkg.version, sha, refType, refName })
  if (refType === 'tag') {
    const tauri = JSON.parse(readFileSync(new URL('src-tauri/tauri.conf.json', root), 'utf8')) as { version: string }
    const cargo = readFileSync(new URL('src-tauri/Cargo.toml', root), 'utf8')
    const cargoVersion = cargo.match(/\[package\][\s\S]*?^version\s*=\s*"([^"]+)"/m)?.[1]
    if (tauri.version !== version || cargoVersion !== version) {
      throw new Error(`Release ${version} does not match Tauri/Cargo manifest versions`)
    }
  }
  return version
}

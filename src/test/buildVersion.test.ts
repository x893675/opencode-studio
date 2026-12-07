import { describe, expect, it } from 'vitest'
import { pathToFileURL } from 'node:url'
import { getBuildVersion, resolveBuildVersion } from '../../scripts/buildVersion'

describe('build version', () => {
  const input = { baseVersion: '0.7.30', sha: 'abcdef1234567890' }

  it('main 和本地构建追加固定 7 位 commit', () => {
    expect(resolveBuildVersion(input)).toBe('0.7.30-dev.abcdef1')
    expect(resolveBuildVersion({ ...input, refType: 'branch', refName: 'main' })).toBe('0.7.30-dev.abcdef1')
  })

  it('tag 构建显示纯发布版本，不要求 Git SHA', () => {
    expect(resolveBuildVersion({ ...input, sha: '', refType: 'tag', refName: 'v0.7.30' })).toBe('0.7.30')
  })

  it('tag 与基础版本不一致或无效时拒绝构建', () => {
    expect(() => resolveBuildVersion({ ...input, refType: 'tag', refName: 'v0.7.31' })).toThrow('does not match')
    expect(() => resolveBuildVersion({ ...input, refType: 'tag', refName: 'latest' })).toThrow('Invalid release tag')
  })

  it('非发布构建不能在缺少 commit 时伪装成正式版本', () => {
    expect(() => resolveBuildVersion({ ...input, sha: '' })).toThrow('Build commit SHA')
  })

  it('Docker 参数优先于 GitHub 环境，且 tag 检查真实发布 manifest', () => {
    const root = pathToFileURL(`${process.cwd()}/`)
    const version = getBuildVersion(
      {
        BUILD_COMMIT_SHA: 'abcdef1234567890',
        BUILD_REF_TYPE: 'branch',
        GITHUB_REF_TYPE: 'tag',
        GITHUB_REF_NAME: 'v0.0.0',
      },
      root,
    )
    const baseVersion = version.split('-dev.')[0]
    expect(version).toBe(`${baseVersion}-dev.abcdef1`)
    expect(getBuildVersion({ GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: `v${baseVersion}` }, root)).toBe(baseVersion)
  })
})

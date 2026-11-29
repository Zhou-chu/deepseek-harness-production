/**
 * @linxin666/dsh-witness — 只读文件访问守卫。
 *
 * witness 的文件工具全部经由本模块解析路径。规则：
 *   1. 目标必须位于允许根（主会话 cwd）之内 —— 用 resolve + relative 前缀判定，
 *      拒绝 `..` 逃逸与绝对路径注入；
 *   2. 解析后做 realpath 复核，符号链接指向根外同样拒绝；
 *   3. 本模块只提供"读"的路径校验；写操作在工具层根本不存在。
 */

import path from 'node:path'
import fs from 'node:fs'

/**
 * 把用户提供的路径安全地解析到允许根内。
 * @param {string} root 允许根（绝对路径）。
 * @param {string} target 用户输入（相对/绝对均可）。
 * @returns {{ ok: true, absolute: string } | { ok: false, reason: string }}
 */
export function resolveInside(root, target) {
  if (typeof target !== 'string' || target.trim() === '') return { ok: false, reason: 'path is empty' }
  const rootAbs = path.resolve(root)
  // 绝对路径直接参与判定；相对路径基于根拼接。Windows 下同时接受 / 与 \。
  const candidate = path.isAbsolute(target) ? path.resolve(target) : path.resolve(rootAbs, target)
  const rel = path.relative(rootAbs, candidate)
  if (rel === '' ) {
    // 目标即根本身：对目录类工具合法。
    return { ok: true, absolute: rootAbs }
  }
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return { ok: false, reason: `path escapes the workspace root: ${target}` }
  }
  return { ok: true, absolute: candidate }
}

/**
 * realpath 复核：解析符号链接后仍须落在根内。
 * 需要真实文件系统；测试可传 fakeFs。
 * @param {string} root 允许根。
 * @param {string} absolute resolveInside 返回的绝对路径。
 * @param {{ realpathSync?: (p: string) => string }} [fsLike] 注入的 fs 面（默认 node:fs）。
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function verifyRealpathInside(root, absolute, fsLike) {
  const fsImpl = fsLike ?? { realpathSync: (p) => fs.realpathSync(p) }
  let real
  try {
    real = fsImpl.realpathSync(absolute)
  } catch {
    // 不存在或不可解析：交由后续读操作报错，这里不拦截（保持错误语义贴近真实 IO）。
    return { ok: true }
  }
  const rootReal = (() => {
    try { return fsImpl.realpathSync(path.resolve(root)) } catch { return path.resolve(root) }
  })()
  const rel = path.relative(rootReal, real)
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return { ok: false, reason: 'symlink resolves outside the workspace root' }
  }
  return { ok: true }
}

/** 文件遍历时默认忽略的目录名（性能与噪声双重考量）。 */
export const DEFAULT_IGNORE_DIRS = Object.freeze([
  'node_modules', '.git', '.svn', '.hg', 'dist', 'build', 'out',
  '.next', '.nuxt', 'coverage', '.cache', '.pnpm', '__pycache__',
])

/**
 * 判断目录名是否应被遍历忽略。
 * @param {string} name
 * @param {readonly string[]} extra 用户配置追加的忽略项。
 */
export function shouldIgnoreDir(name, extra = []) {
  return DEFAULT_IGNORE_DIRS.includes(name) || extra.includes(name)
}

/**
 * 字节数人性化（工具结果预览用）。
 * @param {number} bytes
 */
export function humanBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '?'
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`
}

/**
 * @linxin666/dsh-witness — 运行时断言与不变量。
 *
 * 风格对齐宿主 dsh-invariants：断言失败抛出带稳定前缀的 Error，
 * 便于在宿主日志里一眼定位来源插件。
 */

/** 所有断言错误共用的前缀。 */
const PREFIX = '[dsh-witness]'

/**
 * 断言条件为真，否则抛错。
 * @param {unknown} condition
 * @param {string} message
 * @returns {void}
 */
export function invariant(condition, message) {
  if (!condition) throw new Error(`${PREFIX} invariant violated: ${message}`)
}

/**
 * 断言值为非空字符串。
 * @param {unknown} value
 * @param {string} name 字段名（进入错误消息）。
 * @returns {string}
 */
export function assertNonEmptyString(value, name) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${PREFIX} ${name} must be a non-empty string`)
  }
  return value
}

/**
 * 断言值为正数（safe integer）。
 * @param {unknown} value
 * @param {string} name
 * @returns {number}
 */
export function assertPositiveInt(value, name) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${PREFIX} ${name} must be a positive safe integer`)
  }
  return value
}

/** @returns {never} 标记不可达分支（穷尽性检查用）。 */
export function never(value) {
  throw new Error(`${PREFIX} unreachable branch: ${JSON.stringify(value) ?? 'undefined'}`)
}

/**
 * 幂等应用护栏：同一进程内同插件的重复 apply 只让第一次生效。
 *
 * 场景：loader/HMR 对同一模块工厂的二次执行会再次调用 apply，若不拦截
 * 会注册出第二套路由与服务。护栏用全局符号位记录"存活实例"；并在 Fiber
 * 卸载（stop / update / undefine）时释放，保证插件之后还能正常重新挂载。
 *
 * @template T
 * @param {string} owner 插件名（进入告警日志）。
 * @param {(ctx: import('@deepseek-ai/cordis').Context, config?: Record<string, unknown>) => T} impl 真正的 apply 实现。
 * @returns {(ctx: import('@deepseek-ai/cordis').Context, config?: Record<string, unknown>) => T | undefined}
 */
export function mountOnce(owner, impl) {
  const CLAIM = Symbol.for('dsh-witness.apply-claim')
  return function guardedApply(ctx, config) {
    if (globalThis[CLAIM] === true) {
      console.warn(`${PREFIX} duplicate apply from ${owner} suppressed (an instance is already alive)`)
      return undefined
    }
    globalThis[CLAIM] = true
    ctx.effect(() => () => {
      globalThis[CLAIM] = false
    }, 'dsh-witness: apply claim')
    return impl(ctx, config)
  }
}

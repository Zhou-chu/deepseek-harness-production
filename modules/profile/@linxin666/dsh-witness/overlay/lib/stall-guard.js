/**
 * 流式停滞看门狗（stall guard）。
 *
 * 语义：不是"整个请求最多 N 秒"，而是"连续 N 秒收不到任何流式分块才判死"。
 * 思考型模型长时间只吐推理增量是完全正常的——只要还在吐字（含 reasoning-delta），
 * 看门狗就持续续期，绝不截断正常思考。
 */

/**
 * @param {{
 *   timeoutMs: number,
 *   parentSignal?: AbortSignal,
 *   reasonMessage: string,
 * }} options
 * @returns {{
 *   signal: AbortSignal,
 *   kick(): void,
 *   dispose(): void,
 * }}
 */
export function createStallGuard(options) {
  const timeoutMs = Math.max(1_000, Number(options?.timeoutMs) || 15_000)
  const controller = new AbortController()
  const parent = options?.parentSignal
  let timer = null
  let disposed = false

  /** @param {unknown} reason */
  const abortAll = (reason) => {
    if (controller.signal.aborted) return
    controller.abort(reason instanceof Error ? reason : new Error(String(reason ?? 'aborted')))
  }

  const arm = () => {
    if (disposed || controller.signal.aborted) return
    if (timer !== null) clearTimeout(timer)
    timer = setTimeout(() => abortAll(new Error(options?.reasonMessage ?? 'stream stalled')), timeoutMs)
  }
  arm()

  /** 外部取消（用户停止/插件卸载）透传为本守卫的中止。 */
  const onParentAbort = () => abortAll(parent?.reason ?? new Error('aborted'))
  if (parent !== undefined) {
    if (parent.aborted) abortAll(parent.reason ?? new Error('aborted'))
    else parent.addEventListener('abort', onParentAbort, { once: true })
  }

  return {
    signal: controller.signal,
    /** 每收到任何分块（文本/推理/工具/usage）都调用一次，重置停滞计时。 */
    kick() {
      if (controller.signal.aborted || disposed) return
      arm()
    },
    /** 结束时调用：清计时器、摘监听。 */
    dispose() {
      disposed = true
      if (timer !== null) clearTimeout(timer)
      timer = null
      parent?.removeEventListener('abort', onParentAbort)
    },
  }
}

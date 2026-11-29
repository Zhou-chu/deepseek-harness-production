export function hasPendingTurn(state) {
  const queued = Array.isArray(state.queue) ? state.queue.length > 0 : Boolean(state.queue)
  return Boolean(state.running || queued || state.pendingInput?.length)
}

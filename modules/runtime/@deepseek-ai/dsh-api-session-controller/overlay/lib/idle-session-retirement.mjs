import { getHeapStatistics } from 'node:v8';

function integer(name, fallback, minimum) {
  const value = Number(process.env[name]);
  return Number.isSafeInteger(value) && value >= minimum ? value : fallback;
}

/**
 * Owns the teardown capabilities for ordinary agents created by the Web controller.
 * A history follower holds a reference for the complete response lifetime. New
 * controller operations take their normal resume path after a completed teardown.
 */
export class IdleSessionRetirement {
  #ctx;
  #entries = new Map();
  #references = new Map();
  #draining = false;
  #stopped = false;
  #idleLimit = integer('DSH_WEB_MAX_IDLE_SESSIONS', 4, 1);
  #idleMs = integer('DSH_WEB_IDLE_SESSION_GRACE_MS', 5 * 60_000, 1000);
  #sweepMs = integer('DSH_WEB_IDLE_SESSION_SWEEP_MS', 15_000, 200);

  constructor(ctx) {
    this.#ctx = ctx;
    ctx.on('agent/status', ({ agent }) => this.touch(agent.id));
    ctx.on('session/event', session => this.touch(session.id));
    ctx.on('agent/disposed', ({ agent }) => {
      const entry = this.#entries.get(agent.id);
      if (entry?.handle.agent === agent && !entry.draining) this.#entries.delete(agent.id);
    });
    ctx.effect(() => {
      const timer = setInterval(() => {
        void this.#sweep().catch(error => ctx.logger.warn('idle-session sweep failed: ' + error.name));
      }, this.#sweepMs);
      timer.unref();
      return () => {
        this.#stopped = true;
        clearInterval(timer);
        this.#entries.clear();
        this.#references.clear();
      };
    }, 'web idle-session retirement');
  }

  own(handle) {
    this.#entries.set(handle.agent.id, { handle, touched: performance.now() });
    return handle.agent;
  }

  touch(sessionId) {
    const entry = this.#entries.get(sessionId);
    if (entry) entry.touched = performance.now();
    return entry?.draining;
  }

  isRetiring(sessionId) {
    return this.#entries.get(sessionId)?.draining !== undefined;
  }

  retain(sessionId) {
    this.#references.set(sessionId, (this.#references.get(sessionId) ?? 0) + 1);
    return () => {
      const remaining = this.#references.get(sessionId) ?? 0;
      if (remaining <= 1) this.#references.delete(sessionId);
      else this.#references.set(sessionId, remaining - 1);
      this.touch(sessionId);
    };
  }

  async *follow(sessionId, open) {
    const release = this.retain(sessionId);
    try {
      const draining = this.touch(sessionId);
      if (draining) await draining;
      yield* open();
    } finally {
      release();
    }
  }

  #mayRelease(entry) {
    const { agent } = entry.handle;
    return this.#ctx.agents.get(agent.id) === agent && agent.status === 'idle'
      && !agent.inbox.hasPending && !this.#references.has(agent.id);
  }

  async #sweep() {
    if (this.#draining || this.#stopped) return;
    this.#draining = true;
    try {
      const heap = getHeapStatistics();
      const underPressure = heap.used_heap_size >= Math.min(4 * 1024 ** 3, heap.heap_size_limit * 0.57);
      const grace = underPressure ? Math.min(this.#idleMs, 45_000) : this.#idleMs;
      const idle = [...this.#entries.values()].filter(entry => this.#mayRelease(entry))
        .sort((a, b) => a.touched - b.touched);
      let remaining = idle.length;
      for (const entry of idle) {
        if (this.#stopped || (!underPressure && remaining <= this.#idleLimit)) break;
        if (performance.now() - entry.touched < grace || !this.#mayRelease(entry)) continue;
        const settled = this.#release(entry);
        entry.draining = settled;
        try {
          if (await settled) remaining--;
        } finally {
          entry.draining = undefined;
        }
      }
    } finally {
      this.#draining = false;
    }
  }

  async #release(entry) {
    const { handle, touched } = entry;
    const { agent } = handle;
    let flushed;
    try {
      // The maintenance admission checks the driver's true idle boundary, including
      // background maintenance that the public idle status deliberately hides.
      flushed = await agent.runMaintenance(() => this.#ctx.sessions.flush(agent.session));
    } catch (error) {
      this.#ctx.logger.debug('idle-session release deferred: ' + error.name);
      return false;
    }
    if (!flushed || this.#stopped || entry.touched !== touched || !this.#mayRelease(entry)) return false;
    try {
      await handle.dispose();
    } catch (error) {
      this.#ctx.logger.warn('idle-session disposal failed: ' + error.name);
      return false;
    } finally {
      if (this.#ctx.agents.get(agent.id) !== agent && this.#entries.get(agent.id) === entry) {
        this.#entries.delete(agent.id);
      }
    }
    this.#ctx.logger.info('released an idle Web session from memory');
    return true;
  }
}

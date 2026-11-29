const catalogs = new WeakMap();

/** Shares bounded browser wait time while the adapter completes a single lookup. */
export function createBrowserModelCatalog({ deadlineMs = 4000, freshMs = 15000, staleMs = 300000 } = {}) {
  const entries = new Map();
  return async function read(providers, load, defaultSelection) {
    const ids = new Set(providers.map(provider => provider.id));
    for (const id of entries.keys()) if (!ids.has(id)) entries.delete(id);
    const result = await Promise.all(providers.map(provider => {
      let entry = entries.get(provider.id);
      if (entry === undefined || entry.name !== provider.name) {
        entry = { name: provider.name, good: undefined, time: 0, pending: undefined };
        entries.set(provider.id, entry);
      }
      const failure = message => ({ kind: 'failure', failure: { id: provider.id, name: provider.name, message } });
      const fallback = value => entry.good !== undefined && Date.now() - entry.time < staleMs ? entry.good : value;
      const timedOut = () => fallback(failure('Provider model catalog timed out'));
      if (entry.good !== undefined && Date.now() - entry.time < freshMs) return entry.good;
      if (entry.pending !== undefined) return entry.pending.expired ? timedOut() : entry.pending.visible;
      const pending = { expired: false, visible: undefined };
      entry.pending = pending;
      pending.visible = new Promise(resolve => {
        const timer = setTimeout(() => {
          pending.expired = true;
          resolve(timedOut());
        }, deadlineMs);
        Promise.resolve().then(() => load(provider)).then(value => {
          if (value.kind === 'group') {
            entry.good = value;
            entry.time = Date.now();
            return resolve(value);
          }
          resolve(fallback(value));
        }, error => resolve(fallback(failure(error instanceof Error ? error.message : String(error))))).finally(() => {
          clearTimeout(timer);
          entry.pending = undefined;
        });
      });
      return pending.visible;
    }));
    const groups = result.flatMap(item => item.kind === 'group' && item.group.models.length > 0 ? [item.group] : []);
    return {
      default: { ...defaultSelection },
      routableProviders: groups.map(group => group.id),
      groups,
      failures: result.flatMap(item => item.kind === 'failure' ? [item.failure] : []),
    };
  };
}

export function browserModelCatalog(registry, load, defaultSelection) {
  let read = catalogs.get(registry);
  if (read === undefined) {
    read = createBrowserModelCatalog();
    catalogs.set(registry, read);
  }
  return read(registry.listProviders(), load, defaultSelection);
}

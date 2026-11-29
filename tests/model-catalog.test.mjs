import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { test } from 'node:test';
import { createBrowserModelCatalog } from '../modules/runtime/@deepseek-ai/dsh-api-session-controller/overlay/lib/browser-model-catalog.mjs';

test('a stalled provider has one outstanding lookup and leaves healthy models selectable', async () => {
  const read = createBrowserModelCatalog({ deadlineMs: 25 });
  const slow = { id: 'slow', name: 'Slow fixture' };
  const fast = { id: 'fast', name: 'Fast fixture' };
  const group = provider => ({ kind: 'group', group: { ...provider, models: [{ id: 'model', name: 'Model' }] } });
  let finishSlow;
  let slowCalls = 0;
  const load = provider => {
    if (provider.id === fast.id) return group(provider);
    slowCalls++;
    return new Promise(resolve => { finishSlow = resolve; });
  };
  const selection = { provider: fast.id, model: 'model' };
  const catalog = () => read([slow, fast], load, selection);
  const results = await Promise.all([catalog(), catalog(), catalog()]);
  for (const result of [...results, await catalog()]) {
    assert.deepEqual(result.default, selection);
    assert.deepEqual(result.routableProviders, ['fast']);
    assert.deepEqual(result.failures.map(value => value.id), ['slow']);
  }
  assert.equal(slowCalls, 1);
  finishSlow(group(slow));
  await setImmediate();
  assert.deepEqual((await catalog()).routableProviders, ['slow', 'fast']);
  assert.deepEqual((await read([fast], load, selection)).routableProviders, ['fast']);
});

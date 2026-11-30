import { RemoteError } from 'file:///E:/DeepSeekHarness-3199/runtime/0.2.2-rc.5/node_modules/@deepseek-ai/dsh-typert-protocol/lib/index.js';
import { createDeveloperMessage } from 'file:///E:/DeepSeekHarness-3199/runtime/0.2.2-rc.5/node_modules/@deepseek-ai/dsh-llm/lib/index.js';
import { handoffText } from './archive-handoff.mjs';
import { readNativeArchive } from './archive-reader.mjs';
import { targetId } from './archive-target.mjs';

export const name = 'gtep-native-history';
export const inject = ['sessionController', 'sessions', 'agents', 'workspaceRegistry'];

const original = Symbol.for('cordis.original');
function archiveAddress(address) {
  if (address.kind === 'session') return address.sessionId === targetId;
  if (address.childSessionId === targetId) {
    throw new RemoteError('subagent/not-found', 'subagent is unavailable', {
      parentSessionId: address.parentSessionId,
      childSessionId: address.childSessionId,
    });
  }
  return false;
}

function readRequest(request) {
  const { throughSeq, beforeSeq, maxMessages = 50, turnWindow } = request;
  if (throughSeq !== undefined && (!Number.isSafeInteger(throughSeq) || throughSeq < -1 || Object.is(throughSeq, -0))) {
    throw new RemoteError('gateway/bad-request', 'throughSeq must be an integer greater than or equal to -1', {});
  }
  if (beforeSeq !== undefined && (!Number.isSafeInteger(beforeSeq) || beforeSeq < 0 || Object.is(beforeSeq, -0))) {
    throw new RemoteError('gateway/bad-request', 'beforeSeq must be a non-negative safe integer', {});
  }
  if (!Number.isSafeInteger(maxMessages) || maxMessages <= 0) {
    throw new RemoteError('gateway/bad-request', 'maxMessages must be a positive safe integer', {});
  }
  if (turnWindow !== undefined && (!Number.isSafeInteger(turnWindow.minMessages)
    || turnWindow.minMessages <= 0 || turnWindow.minMessages > maxMessages)) {
    throw new RemoteError('gateway/bad-request', 'turnWindow.minMessages must be a positive safe integer no greater than maxMessages', {});
  }
  if (turnWindow !== undefined && (!Number.isSafeInteger(turnWindow.minTurns) || turnWindow.minTurns <= 0)) {
    throw new RemoteError('gateway/bad-request', 'turnWindow.minTurns must be a positive safe integer', {});
  }
  return { ...request, maxMessages };
}

async function read(ctx, request, signal) {
  const archive = await readNativeArchive(ctx, request, signal);
  if (archive === undefined || archive.header.cwd === undefined) {
    throw new RemoteError('session/not-found', 'The local archive is unavailable', {
      sessionId: request.address.sessionId,
    });
  }
  return archive;
}

function checkReadOnly(id) {
  if (id === targetId) {
    throw new RemoteError('session/agent-busy',
      'This archived session is read-only. Use “Fork session” to continue in a new session.', {
        reason: 'ARCHIVE_READ_ONLY',
        action: 'fork',
      });
  }
}

function metadataRequest(sessionId) {
  return { address: { kind: 'session', sessionId }, beforeSeq: 0 };
}

function untilAborted(signal) {
  if (signal.aborted) return Promise.resolve();
  return new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }));
}

function install(target, method, wrap) {
  const descriptor = Object.getOwnPropertyDescriptor(target, method);
  const existing = target[method];
  if (typeof existing !== 'function' || (descriptor && (!('value' in descriptor) || !descriptor.configurable))) {
    throw new Error(`Unexpected existing ${method} definition`);
  }
  const replacement = wrap(existing);
  Object.defineProperty(target, method, { configurable: true, enumerable: descriptor?.enumerable ?? false,
    writable: true, value: replacement });
  return () => {
    if (Object.getOwnPropertyDescriptor(target, method)?.value !== replacement) return;
    if (descriptor === undefined) delete target[method];
    else Object.defineProperty(target, method, descriptor);
  };
}

async function continueArchive(ctx, controller, sessionAgents, signal) {
  const archive = await read(ctx, readRequest({
    address: { kind: 'session', sessionId: targetId },
    maxMessages: 40,
  }), signal);
  const workspace = ctx.workspaceRegistry.list().find(candidate => candidate.sessionIds.includes(targetId))
    ?? (archive.header.cwd === undefined
      ? undefined
      : await ctx.workspaceRegistry.resolveByPath(archive.header.cwd).catch(() => undefined));
  const created = await controller.create({
    ...(workspace === undefined
      ? (archive.header.cwd === undefined ? {} : { cwd: archive.header.cwd })
      : { workspaceId: workspace.id }),
    ...(archive.header.agentPreset === undefined ? {} : { agentPreset: archive.header.agentPreset }),
  });
  const resolved = ctx.agents.get(created.sessionId) ?? (await sessionAgents.resolveAgent(created.sessionId)).agent;
  if (resolved === undefined) throw new RemoteError('gateway/internal', 'The continuation session has no agent', {});
  try {
    await controller.rename({ sessionId: created.sessionId, title: '快速交付会话（继续）' });
  } catch {
    // The title service is optional; the continuation still works without it.
  }
  resolved.session.append('developer/message', {
    turn: 1,
    step: 1,
    message: createDeveloperMessage({
      source: { kind: 'system-prompt' },
      content: [{ type: 'text', text: handoffText(archive.page.records.map(row => row.event)) }],
    }),
  }, { surfaceOp: 'append' });
  return { sessionId: created.sessionId };
}

export async function apply(ctx) {
  const controller = ctx.sessionController[original];
  const registry = ctx.agents[original];
  const history = controller.historyController;
  const state = controller.stateController;
  const web = controller.webController;
  const sessionAgents = controller.agents;
  const lifetime = new AbortController();
  await read(ctx, metadataRequest(targetId), lifetime.signal);

  ctx.effect(() => {
    if (ctx.sessions.get(targetId) !== undefined || ctx.agents.get(targetId) !== undefined
      || sessionAgents.resumes.has(targetId) || sessionAgents.claims.has(targetId)) {
      throw new Error('The archived session is currently in use');
    }
    const scopedRead = (request, signal) => read(ctx, request, AbortSignal.any([signal, lifetime.signal]));
    const restore = [];
    const undo = () => {
      lifetime.abort();
      for (const remove of restore.reverse()) remove();
    };
    try {
      restore.push(install(history, 'events', existing => async function (request, signal) {
        if (!archiveAddress(request.address)) return Reflect.apply(existing, this, arguments);
        return (await scopedRead(readRequest(request), signal)).page;
      }));
      restore.push(install(history, 'projections', existing => async function (request, signal) {
        if (request.sessionId !== targetId) return Reflect.apply(existing, this, arguments);
        return { kind: 'sequenced', ...(await scopedRead(metadataRequest(request.sessionId), signal)).projections };
      }));
      restore.push(install(state, 'readState', existing => async function (sessionId, signal) {
        if (sessionId !== targetId) return Reflect.apply(existing, this, arguments);
        const archive = await scopedRead(metadataRequest(sessionId), signal);
        return { cursor: archive.page.cursor, active: false, running: false, queue: null, pendingInput: [] };
      }));
      restore.push(install(web, 'follow', existing => async function* (request, signal) {
        if (!archiveAddress(request.address)) return yield* Reflect.apply(existing, this, arguments);
        const readSignal = AbortSignal.any([signal, lifetime.signal]);
        const archive = await read(ctx, readRequest(request), readSignal);
        readSignal.throwIfAborted();
        yield { type: 'snapshot', header: { ...archive.header }, projections: archive.projections, ...archive.page,
          ...(request.assistantStream ? { assistantStream: { revision: 0 } } : {}) };
        await untilAborted(readSignal);
      }));
      restore.push(install(controller, 'fork', existing => async function (request, signal) {
        if (request.sessionId !== targetId) return Reflect.apply(existing, this, arguments);
        return continueArchive(ctx, controller, sessionAgents, signal ?? lifetime.signal);
      }));
      for (const method of ['prompt', 'wait']) {
        restore.push(install(controller, method, existing => function (request, signal) {
          checkReadOnly(request.sessionId);
          return Reflect.apply(existing, this, arguments);
        }));
      }
      for (const method of ['resume', 'claim']) {
        restore.push(install(sessionAgents, method, existing => function (sessionId, input) {
          checkReadOnly(sessionId);
          return Reflect.apply(existing, this, arguments);
        }));
      }
      restore.push(install(registry, 'resume', existing => function (options) {
        checkReadOnly(options.resumeSessionId);
        return Reflect.apply(existing, this, arguments);
      }));
      return undo;
    } catch (error) {
      undo();
      throw error;
    }
  }, 'gtep-native-history');
}

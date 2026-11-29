/** Build a bounded, text-only handoff from an archived session tail. */

const MAX_MESSAGES = 24;
const MAX_MESSAGE_CHARS = 2000;
const MAX_SUMMARY_CHARS = 12000;
const MAX_TOTAL_CHARS = 48000;

export function contentText(content) {
  if (!Array.isArray(content)) return '';
  const texts = [];
  const tools = [];
  for (const part of content) {
    if (part?.type === 'text' && typeof part.text === 'string') texts.push(part.text);
    if (part?.type === 'tool-call' && typeof part.name === 'string') tools.push(part.name);
  }
  const names = [...new Set(tools)];
  return [texts.join('\n'), names.length === 0 ? '' : `[调用工具: ${names.join(', ')}]`]
    .filter(Boolean).join('\n');
}

function textOnly(content) {
  if (!Array.isArray(content)) return '';
  return content.filter(part => part?.type === 'text' && typeof part.text === 'string')
    .map(part => part.text).join('\n');
}

export function handoffText(events) {
  const rows = (Array.isArray(events) ? events : [])
    .filter(event => event?.type === 'user/message' || event?.type === 'assistant/message');
  const compaction = (Array.isArray(events) ? events : [])
    .filter(event => event?.type === 'compaction/summary')
    .at(-1)?.data?.summary;
  const lines = [];
  for (const event of rows.slice(-MAX_MESSAGES)) {
    const text = textOnly(event.type === 'user/message'
      ? event.data.content : event.data.message.content).trim();
    if (text) lines.push(`${event.type === 'user/message' ? '用户' : '助手'}：${text.slice(0, MAX_MESSAGE_CHARS)}`);
  }
  const summary = typeof compaction === 'string' && compaction.trim()
    ? `最近一次压缩摘要：${compaction.trim().slice(0, MAX_SUMMARY_CHARS)}` : undefined;
  const body = [
    '【从归档会话继续】',
    '原会话超过 256 MiB 回放上限，已从归档尾部提取最近上下文。',
    ...(summary === undefined ? [] : ['', summary]),
    '',
    lines.join('\n\n'),
    '',
    '请基于以上上下文继续。',
  ].join('\n');
  return body.length > MAX_TOTAL_CHARS ? `${body.slice(0, MAX_TOTAL_CHARS)}\n…（已截断）` : body;
}

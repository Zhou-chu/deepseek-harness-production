import assert from 'node:assert/strict'
import test from 'node:test'
import { contentText, handoffText } from '../modules/desktop/gtep-native-history/overlay/archive-handoff.mjs'

const user = (text, seq = 0) => ({ type: 'user/message', seq, time: seq,
  data: { content: [{ type: 'text', text }], source: { kind: 'user' } } })
const assistant = (content, seq = 0) => ({ type: 'assistant/message', seq, time: seq,
  data: { message: { content } } })

test('contentText keeps text and tool names but drops tool arguments', () => {
  const text = contentText([
    { type: 'text', text: 'visible' },
    { type: 'tool-call', name: 'pwsh', arguments: '{"secret":"do-not-copy"}' },
    { type: 'tool-call', name: 'pwsh', arguments: '{}' },
  ])
  assert.match(text, /visible/)
  assert.match(text, /\[调用工具: pwsh\]/)
  assert.doesNotMatch(text, /do-not-copy/)
})

test('handoffText includes the latest compaction summary and text, skipping tool-only turns', () => {
  const text = handoffText([
    { type: 'compaction/summary', seq: 1, time: 1, data: { summary: 'older summary' } },
    user('older user'),
    user('latest user'),
    assistant([{ type: 'text', text: 'latest answer' }, { type: 'tool-call', name: 'read', arguments: '{"path":"x"}' }]),
    assistant([{ type: 'tool-call', name: 'secret-tool', arguments: '{"secret":"do-not-copy"}' }]),
    { type: 'compaction/summary', seq: 5, time: 5, data: { summary: 'latest summary' } },
  ])
  assert.match(text, /latest summary/)
  assert.doesNotMatch(text, /older summary/)
  assert.match(text, /latest user/)
  assert.match(text, /latest answer/)
  assert.doesNotMatch(text, /\[调用工具: read\]/)
  assert.doesNotMatch(text, /secret-tool|do-not-copy|"path":"x"/)
  assert.match(text, /请基于以上上下文继续/)
})

test('handoffText bounds the total handoff size', () => {
  const events = Array.from({ length: 40 }, (_, index) => user('x'.repeat(5000), index))
  const text = handoffText(events)
  assert.ok(text.length <= 48000 + '\n…（已截断）'.length)
  assert.match(text, /已截断/)
})

test('handoffText tolerates an empty archive tail', () => {
  const text = handoffText([])
  assert.match(text, /从归档会话继续/)
  assert.match(text, /请基于以上上下文继续/)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

// Exercise the renderer's actual presentation functions without booting Electron.
const source = readFileSync(new URL('../src/renderer/renderer.js', import.meta.url), 'utf8')
const functionSource = name => {
  const match = source.match(new RegExp(`function ${name}\\([^]*?\\n}`))
  assert.ok(match, `Missing renderer function ${name}`)
  return match[0]
}
const kind = vm.runInNewContext(
  ['isWaiting', 'isDone', 'bubbleKind'].map(functionSource).join('\n') + '\nbubbleKind',
)

test('completion and failure labels take precedence over local event source', () => {
  assert.equal(kind({ source: 'local', type: 'agent_done' }), 'done')
  assert.equal(kind({ source: 'local', type: 'task_done' }), 'done')
  assert.equal(kind({ source: 'local', type: 'task_failed' }), 'failed')
  assert.equal(kind({ source: 'local', type: 'task_waiting' }), 'waiting')
  assert.equal(kind({ source: 'local', type: 'task_started' }), 'agent')
})

test('long and multiline messages can be expanded without rendering their HTML', () => {
  const bubble = { innerHTML: '', classList: { remove() {} } }
  const context = {
    bubble, uiSettings: { taskBubblesVisible: false }, agentTaskBoardState: { todayTasks: [] },
    companionModeActive: false, activeBubbleEvent: null,
    bubbleLog: [{ id: '1', title: 'Review', kind: 'waiting', text: '<script>alert(1)</script>' + '长消息'.repeat(30), event: {} }],
    targetForEvent: () => null, areBubbleActionsCoolingDown: () => false,
    bubbleShareButtonHtml: () => '', userTaskBubbleHtml: () => '', looseSessionBubbleHtml: () => '',
    positionBubble() {},
    escapeHtml: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
  }
  vm.runInNewContext(functionSource('renderBubbles') + '\nrenderBubbles()', context)
  assert.match(bubble.innerHTML, /<details class="bubble-expanded-text">/)
  assert.match(bubble.innerHTML, /等你处理/)
  assert.ok(!bubble.innerHTML.includes('<script>'))
  context.bubbleLog[0].text = '一\n二\n三'
  vm.runInNewContext(functionSource('renderBubbles') + '\nrenderBubbles()', context)
  assert.match(bubble.innerHTML, /<details /)
  context.bubbleLog[0].text = '完成'
  vm.runInNewContext(functionSource('renderBubbles') + '\nrenderBubbles()', context)
  assert.ok(!bubble.innerHTML.includes('<details '))
})

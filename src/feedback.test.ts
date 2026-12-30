import assert from 'node:assert/strict'
import { describe, it, mock } from 'node:test'
import { saveFeedback, type Feedback } from './feedback'

const SERVER = { name: 'pustak', version: '1.0.0' }
const report: Feedback = { tool: 'write_page', severity: 'low', task: 'Publish a page', what_happened: 'The error did not name the bad path' }

const fakeDb = (run: (args: unknown[]) => void) =>
  ({ prepare: () => ({ bind: (...args: unknown[]) => ({ run: async () => run(args) }) }) }) as unknown as D1Database

describe('saveFeedback', () => {
  it('stores the report with the server name and version', async () => {
    const saved: unknown[][] = []
    const result = await saveFeedback(fakeDb((args) => saved.push(args)), SERVER, report)
    assert.ok(result.saved)
    assert.deepEqual(saved, [[result.id, 'pustak', '1.0.0', 'write_page', 'low', report.task, report.what_happened, null]])
  })

  it('tells the agent to move on when the report cannot be stored', async () => {
    const log = mock.method(console, 'error', () => {})
    const result = await saveFeedback(fakeDb(() => { throw new Error('D1 down') }), SERVER, report)
    assert.equal(result.saved, false)
    assert.match(result.message, /carry on/)
    assert.doesNotMatch(result.message, /D1 down/)
    log.mock.restore()
  })
})

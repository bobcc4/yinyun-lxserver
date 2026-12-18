import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const source = fs.readFileSync('public/music/app.js', 'utf8')
const start = source.indexOf('async function handleUrlImport()')
const end = source.indexOf('// 上传自定义源到服务器', start)
assert.ok(start > 0 && end > start, 'handleUrlImport source range not found')

function run(replies: any[], options: { inputUrl?: string; retryStatus?: number; retryOk?: boolean } = {}) {
  const inputUrl = options.inputUrl ?? 'https://example.com/path/src.js?token=1'
  const retryStatus = options.retryStatus ?? 200
  const retryOk = options.retryOk ?? (retryStatus >= 200 && retryStatus < 300)
  const bodies: any[] = []
  const errors: string[] = []
  const successes: string[] = []
  let loadCount = 0
  const context = vm.createContext({
    console,
    localStorage: { getItem: (key: string) => key === 'lx_sync_user' ? 'alice' : null },
    isUserLoggedIn: () => true,
    getUserAuthHeaders: () => ({}),
    showInput: async () => inputUrl,
    showSelect: async () => true,
    showInfo() {},
    showSuccess: (message: string) => successes.push(message),
    showError: (message: string) => errors.push(message),
    handleAdminAuth: async () => true,
    loadCustomSources: () => { loadCount += 1 },
    fetch: async (_url: string, init: any) => {
      bodies.push(JSON.parse(init.body))
      const isRetry = bodies.length > 1
      const reply = replies.shift()
      return {
        status: isRetry ? retryStatus : 200,
        ok: isRetry ? retryOk : true,
        json: async () => {
          if (reply instanceof Error) throw reply
          return reply
        },
      }
    },
  })
  vm.runInContext(source.slice(start, end) + '\nglobalThis.handleUrlImport = handleUrlImport;', context)
  return { bodies, errors, successes, get loadCount() { return loadCount }, call: () => (context as any).handleUrlImport() }
}

test('url import retry after unsafe-VM confirmation keeps the parsed filename', async () => {
  const t = run([
    { requireUnsafe: true, message: 'unsafe' },
    { success: true, filename: 'src.js' },
  ], { inputUrl: 'https://example.com/path/src.js?redirect=https://cdn.test/other#v2' })
  await t.call()
  assert.deepEqual(t.errors, [])
  assert.deepEqual(t.successes, ['已导入: src.js'])
  assert.equal(t.loadCount, 1)
  assert.equal(t.bodies.length, 2)
  assert.equal(t.bodies[0].filename, 'src.js')
  assert.equal(t.bodies[1].filename, 'src.js')
  assert.equal(t.bodies[1].allowUnsafeVM, true)
})

test('url import reports a failed retry instead of success', async () => {
  const t = run([
    { requireUnsafe: true },
    { success: false, error: 'dup' },
  ], { retryStatus: 500, retryOk: false })
  await t.call()
  assert.deepEqual(t.errors, ['导入失败: dup'])
  assert.deepEqual(t.successes, [])
  assert.equal(t.loadCount, 0)
})

test('url import reports HTTP status when retry returns non-JSON', async () => {
  const t = run([
    { requireUnsafe: true },
    new SyntaxError('Unexpected token <'),
  ], { retryStatus: 502, retryOk: false })
  await t.call()
  assert.deepEqual(t.errors, ['导入失败: HTTP 502'])
  assert.deepEqual(t.successes, [])
  assert.equal(t.loadCount, 0)
})

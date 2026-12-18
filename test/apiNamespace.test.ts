import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import path from 'node:path'
import { classifyApiNamespace } from '../src/server/apiNamespace'

test('classifies each API namespace without rewriting paths', () => {
  assert.equal(classifyApiNamespace('/api/auth/login'), 'native')
  assert.equal(classifyApiNamespace('/api/library/tracks'), 'native')
  assert.equal(classifyApiNamespace('/api/admin/status'), 'admin')
  assert.equal(classifyApiNamespace('/api/player/music/search'), 'player')
  assert.equal(classifyApiNamespace('/api'), 'native')
})

test('keeps health unversioned and ignores unrelated paths', () => {
  assert.equal(classifyApiNamespace('/api/health'), 'none')
  assert.equal(classifyApiNamespace('/api-v1'), 'none')
  assert.equal(classifyApiNamespace('/rest/ping.view'), 'none')
})

test('server route implementation uses unversioned /api paths', () => {
  const source = fs.readFileSync(path.join(process.cwd(), 'src/server/server.ts'), 'utf8')
  assert.doesNotMatch(source, /\/api\/v1/)
  assert.match(source, /pathname === '\/api\/admin\/login'/)
  assert.match(source, /pathname === '\/api\/player\/music\/search'/)
  assert.match(source, /pathname === '\/api\/health'/)
})

test('background lyric fetching accepts numeric platform song IDs', () => {
  const source = fs.readFileSync(path.join(process.cwd(), 'src/server/server.ts'), 'utf8')
  assert.match(source, /let songmid = String\(songInfo\.songmid \|\| songInfo\.songId \|\| songInfo\.id \|\| ''\)/)
})
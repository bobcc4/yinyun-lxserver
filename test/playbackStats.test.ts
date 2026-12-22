import assert from 'node:assert/strict'
import test from 'node:test'
import { buildPlaybackStats } from '../src/server/subsonic/scrobbleStats'
import { resolveClientDisplayName } from '../src/server/subsonic/clientDisplayNames'
import type { ScrobbleEntry } from '../src/server/subsonic/store'

test('client display names map known aliases and keep unknown names', () => {
  assert.equal(resolveClientDisplayName('subsonic', 'Musiver').displayName, '音流')
  assert.equal(resolveClientDisplayName('subsonic', 'LMP').displayName, 'LMP')
  assert.equal(resolveClientDisplayName('subsonic', 'Amcfy Music').displayName, '箭头')
  assert.equal(resolveClientDisplayName('subsonic', 'Subsonic').displayName, '未识别客户端')
  assert.equal(resolveClientDisplayName('subsonic', '').displayName, '未识别客户端')
  assert.deepEqual(resolveClientDisplayName('subsonic', 'fnMusic'), {
    displayName: 'fnMusic',
    mapped: false,
  })
  assert.deepEqual(resolveClientDisplayName('web', ''), {
    displayName: 'Web 播放器',
    mapped: true,
  })
})

test('playback stats groups clients by display name and keeps raw names', () => {
  const now = Date.now()
  const entries: ScrobbleEntry[] = [
    { id: 'tx_1', time: now, source: 'web', clientName: 'Web 播放器', clientVersion: 'v2.0.1' },
    { id: 'tx_2', time: now, source: 'web', clientName: 'Web 播放器', clientVersion: 'v2.0.1' },
    { id: 'tx_1', time: now - 86400000, source: 'subsonic', clientName: 'Musiver', clientVersion: '1.16.1' },
    { id: 'tx_3', time: now - 86400000, source: 'subsonic', clientName: 'Amcfy Music', clientVersion: '1.13.0' },
    { id: 'tx_4', time: now - 86400000, source: 'subsonic', clientName: 'fnMusic', clientVersion: '1.16.1' },
  ]
  const stats = buildPlaybackStats(entries)
  assert.equal(stats.totalPlays, 5)
  assert.equal(stats.totalSongs, 4)
  assert.equal(stats.clients.length, 4)

  const web = stats.clients.find(client => client.name === 'Web 播放器')
  assert.equal(web?.plays, 2)
  assert.equal(web?.uniqueSongs, 2)
  assert.equal(web?.mapped, true)

  const yinliu = stats.clients.find(client => client.name === '音流')
  assert.equal(yinliu?.plays, 1)
  assert.deepEqual(yinliu?.rawNames, ['Musiver'])
  assert.equal(yinliu?.mapped, true)

  const arrow = stats.clients.find(client => client.name === '箭头')
  assert.deepEqual(arrow?.rawNames, ['Amcfy Music'])
  assert.equal(arrow?.mapped, true)

  const unknown = stats.clients.find(client => client.name === 'fnMusic')
  assert.equal(unknown?.mapped, false)
  assert.deepEqual(unknown?.rawNames, ['fnMusic'])
})

test('playback stats labels generic Subsonic records as unidentified', () => {
  const stats = buildPlaybackStats([
    { id: 'tx_sub', time: Date.now(), source: 'subsonic', clientName: 'Subsonic' },
  ])
  assert.equal(stats.clients[0].name, '未识别客户端')
  assert.deepEqual(stats.clients[0].rawNames, ['Subsonic'])
  assert.equal(stats.clients[0].mapped, false)
})

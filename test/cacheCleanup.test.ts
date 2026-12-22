import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

const setup = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'yinyun-cache-cleanup-'))
  const userPath = path.join(root, 'users')
  fs.mkdirSync(userPath, { recursive: true })
  fs.writeFileSync(path.join(root, 'serverInfo.json'), JSON.stringify({ serverId: 'test' }))
  process.env.CACHE_PATH = path.join(root, 'cache-root')
  process.env.MUSIC_PATH = path.join(root, 'music-root')
  global.lx = {
    dataPath: root,
    userPath,
    config: {
      'user.enableCacheSizeLimit': false,
      'user.cacheSizeLimit': 2000,
      'cache.maxAgeDays': 14,
      'cache.unplayedMaxAgeDays': 7,
    },
  } as any
  return root
}

const oldDate = (days: number) => new Date(Date.now() - days * 86400000)

test('cache cleanup only deletes old /cache files, never /music', async () => {
  const root = setup()
  try {
    const fileCache = await import('../src/server/fileCache')
    const cacheDir = fileCache.getCacheDir('admin', false)
    const musicDir = fileCache.getCacheDir('admin', true)
    fs.mkdirSync(cacheDir, { recursive: true })
    fs.mkdirSync(musicDir, { recursive: true })

    const oldCache = path.join(cacheDir, 'old.mp3')
    const newCache = path.join(cacheDir, 'new.mp3')
    const oldMusic = path.join(musicDir, 'old.mp3')
    fs.writeFileSync(oldCache, Buffer.alloc(1024))
    fs.writeFileSync(newCache, Buffer.alloc(1024))
    fs.writeFileSync(oldMusic, Buffer.alloc(1024))
    fs.utimesSync(oldCache, oldDate(30), oldDate(30))
    fs.utimesSync(oldMusic, oldDate(30), oldDate(30))

    global.lx.config['cache.maxAgeDays'] = 14
    global.lx.config['cache.unplayedMaxAgeDays'] = 0
    const result = await fileCache.checkAndCleanupCache('admin')
    assert.equal(result.deletedCount, 1)
    assert.equal(fs.existsSync(oldCache), false)
    assert.equal(fs.existsSync(newCache), true)
    assert.equal(fs.existsSync(oldMusic), true)

    const stats = fileCache.getCacheStats('admin')
    assert.equal(stats.totalSize, stats.cache.totalSize)
    assert.equal(stats.sizeLimitScope, 'cache')
    assert.ok(stats.music.totalSize > 0)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('unplayed cache expires before played cache when history exists', async () => {
  const root = setup()
  try {
    const fileCache = await import('../src/server/fileCache')
    const store = await import('../src/server/subsonic/store')
    const cacheDir = fileCache.getCacheDir('admin', false)
    fs.mkdirSync(cacheDir, { recursive: true })

    const played = path.join(cacheDir, 'played.mp3')
    const unplayed = path.join(cacheDir, 'unplayed.mp3')
    fs.writeFileSync(played, Buffer.alloc(1024))
    fs.writeFileSync(unplayed, Buffer.alloc(1024))
    fs.utimesSync(played, oldDate(10), oldDate(10))
    fs.utimesSync(unplayed, oldDate(10), oldDate(10))

    const index = fileCache.indexManager.load('admin', 'cache')
    index.set('tx_played', { id: 'tx_played', filename: 'played.mp3', size: 1024 } as any)
    index.set('tx_unplayed', { id: 'tx_unplayed', filename: 'unplayed.mp3', size: 1024 } as any)
    fileCache.indexManager.save('admin', 'cache')
    store.writeScrobbles('admin', [{ id: 'tx_played', time: Date.now() }])

    global.lx.config['cache.maxAgeDays'] = 30
    global.lx.config['cache.unplayedMaxAgeDays'] = 7
    const result = await fileCache.checkAndCleanupCache('admin')
    assert.equal(result.deletedCount, 1)
    assert.equal(fs.existsSync(played), true)
    assert.equal(fs.existsSync(unplayed), false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('capacity cleanup counts and deletes only /cache', async () => {
  const root = setup()
  try {
    const fileCache = await import('../src/server/fileCache')
    const cacheDir = fileCache.getCacheDir('admin', false)
    const musicDir = fileCache.getCacheDir('admin', true)
    fs.mkdirSync(cacheDir, { recursive: true })
    fs.mkdirSync(musicDir, { recursive: true })

    const first = path.join(cacheDir, 'first.mp3')
    const second = path.join(cacheDir, 'second.mp3')
    const music = path.join(musicDir, 'library.mp3')
    fs.writeFileSync(first, Buffer.alloc(700 * 1024))
    fs.writeFileSync(second, Buffer.alloc(700 * 1024))
    fs.writeFileSync(music, Buffer.alloc(2 * 1024 * 1024))
    fs.utimesSync(first, oldDate(2), oldDate(2))
    fs.utimesSync(second, oldDate(1), oldDate(1))

    global.lx.config['user.enableCacheSizeLimit'] = true
    global.lx.config['user.cacheSizeLimit'] = 1
    global.lx.config['cache.maxAgeDays'] = 0
    global.lx.config['cache.unplayedMaxAgeDays'] = 0
    const result = await fileCache.checkAndCleanupCache('admin')
    assert.equal(result.deletedCount, 1)
    assert.equal(fs.existsSync(first), false)
    assert.equal(fs.existsSync(second), true)
    assert.equal(fs.existsSync(music), true)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

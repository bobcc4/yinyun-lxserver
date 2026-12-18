import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { MusicTagger } from '../src/server/musicTagger'
import {
  createExternalMusicLibrary,
  getExternalLocation,
  getExternalMusicPath,
} from '../src/server/externalMusicLibraries'

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'yinyun-file-cache-'))
const previousCwd = process.cwd()
let fileCache: typeof import('../src/server/fileCache')

test.before(async () => {
  process.chdir(root)
  global.lx = {
    dataPath: path.join(root, 'data'),
    config: { users: [{ name: 'admin' }] },
  } as any
  fileCache = await import('../src/server/fileCache')
})

test.after(() => {
  process.chdir(previousCwd)
  try {
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
  } catch (error: any) {
    if (error?.code !== 'EPERM') throw error
  }
})

test('does not create a lyric sidecar when no audio file exists', () => {
  const song = { id: 'wy_123', songmid: 123, source: 'wy', name: '测试歌曲', singer: '测试歌手', albumName: '测试专辑' }
  const saved = fileCache.saveLyricCache(song, { lyric: '[00:01.00]歌词' }, 'admin')
  const cacheDir = fileCache.getCacheDir('admin')

  assert.equal(saved, false)
  assert.equal(fs.readdirSync(cacheDir).some(file => file.endsWith('.lrc')), false)
})

test('does not use a lower-quality cache for a higher-quality playback request', () => {
  const source = path.resolve(previousCwd, 'public/music/assets/medias/filters/bright-hall.wav')
  const username = 'quality-cache'
  const cacheDir = fileCache.getCacheDir(username)
  const lowFilename = 'same-song-128k.wav'
  const highFilename = 'same-song-flac.wav'
  fs.copyFileSync(source, path.join(cacheDir, lowFilename))
  fs.copyFileSync(source, path.join(cacheDir, highFilename))
  const songId = 'tx_quality_cache'
  const base = { id: songId, name: '同一首歌', singer: '测试歌手', source: 'tx', songmid: 'quality_cache' }
  fileCache.indexManager.update(username, { ...base, filename: lowFilename, folder: 'cache', quality: '128k' } as any, 'cache')
  fileCache.indexManager.update(username, { ...base, filename: highFilename, folder: 'cache', quality: 'flac' } as any, 'cache')

  const highRequest = fileCache.checkCache({ ...base, quality: 'flac' }, username)
  assert.equal(highRequest.exists, true)
  assert.equal(highRequest.quality, 'flac')
  assert.equal(highRequest.filename, highFilename)

  fs.unlinkSync(path.join(cacheDir, highFilename))
  fileCache.indexManager.remove(username, songId, 'cache', 'flac')
  const missingHighRequest = fileCache.checkCache({ ...base, quality: 'flac' }, username)
  assert.equal(missingHighRequest.exists, false)

  const lowRequest = fileCache.checkCache({ ...base, quality: '128k' }, username)
  assert.equal(lowRequest.exists, true)
  assert.equal(lowRequest.quality, '128k')
})

test('fixed default storage still discovers nested music in the legacy data location', async () => {
  assert.equal(fileCache.getCacheLocation(), 'root')
  assert.equal(fileCache.getCacheDir('legacy', true), path.join(root, 'music', 'legacy'))
  assert.equal(fileCache.getCacheDir('legacy', false), path.join(root, 'cache', 'legacy'))
  const legacyRoot = fileCache.getCacheDir('legacy', true, 'data')
  const nested = path.join(legacyRoot, 'artist', 'album')
  fs.mkdirSync(nested, { recursive: true })
  const filename = path.join(nested, 'retained.wav')
  fs.copyFileSync(path.join(previousCwd, 'public/music/assets/medias/filters/bright-hall.wav'), filename)
  await fileCache.syncCacheIndex('legacy', ['music'], 'data')
  const list = await fileCache.getCacheList('legacy')
  const song = list.find(item => item.filename === 'artist/album/retained.wav')
  assert.ok(song)
  assert.equal(song.storageLocation, 'data')
  assert.equal(fs.existsSync(filename), true)
  assert.equal(fs.existsSync(path.join(root, 'music', 'legacy', 'artist', 'album', 'retained.wav')), false)
})

test('uses configured cache and download roots without changing data storage', () => {
  const cacheRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'yinyun-cache-root-'))
  const musicRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'yinyun-music-root-'))
  const previousCachePath = process.env.CACHE_PATH
  const previousMusicPath = process.env.MUSIC_PATH

  try {
    process.env.CACHE_PATH = cacheRoot
    process.env.MUSIC_PATH = musicRoot
    assert.equal(fileCache.getCacheDir('paths', false), path.join(cacheRoot, 'paths'))
    assert.equal(fileCache.getCacheDir('paths', true), path.join(musicRoot, 'paths'))
    assert.equal(fileCache.getCoverCacheDir('paths'), path.join(cacheRoot, 'cover_cache', 'paths'))
    assert.equal(fileCache.getCacheDir('paths', false, 'data'), path.join(root, 'data', 'cache', 'paths'))
  } finally {
    if (previousCachePath === undefined) delete process.env.CACHE_PATH
    else process.env.CACHE_PATH = previousCachePath
    if (previousMusicPath === undefined) delete process.env.MUSIC_PATH
    else process.env.MUSIC_PATH = previousMusicPath
    fs.rmSync(cacheRoot, { recursive: true, force: true })
    fs.rmSync(musicRoot, { recursive: true, force: true })
  }
})

test('deleting a legacy-location file leaves its root-location namesake intact', async () => {
  const filename = 'same-name.wav'
  const rootDir = fileCache.getCacheDir('legacy-delete', true, 'root')
  const dataDir = fileCache.getCacheDir('legacy-delete', true, 'data')
  const sample = path.join(previousCwd, 'public/music/assets/medias/filters/bright-hall.wav')
  for (const dir of [rootDir, dataDir]) {
    fs.copyFileSync(sample, path.join(dir, filename))
    fs.writeFileSync(path.join(dir, 'same-name.lrc'), '[00:01.00]Test')
  }
  await fileCache.syncCacheIndex('legacy-delete', ['music'], 'root')
  await fileCache.syncCacheIndex('legacy-delete', ['music'], 'data')
  assert.equal(fileCache.removeCacheFile(filename, 'legacy-delete', 'music', 'data').deleted, true)
  assert.equal(fs.existsSync(path.join(dataDir, filename)), false)
  assert.equal(fs.existsSync(path.join(dataDir, 'same-name.lrc')), false)
  assert.equal(fs.existsSync(path.join(rootDir, filename)), true)
  assert.equal(fs.existsSync(path.join(rootDir, 'same-name.lrc')), true)
  assert.throws(() => fileCache.removeCacheFile(filename, 'legacy-delete', 'music', 'external:test'), /Invalid storage/)
})

test('batch metadata completion writes Album Artist into the audio tags', async () => {
  const source = path.resolve(previousCwd, 'public/music/assets/medias/filters/bright-hall.wav')
  const filename = 'metadata-batch-test.wav'
  const musicDir = fileCache.getCacheDir('admin', true)
  const target = path.join(musicDir, filename)
  fs.copyFileSync(source, target)

  const stats = fs.statSync(target)
  fileCache.indexManager.update('admin', {
    id: 'wy_metadata_batch_test',
    name: 'Metadata batch test',
    singer: 'Track artist',
    albumArtist: 'Album artist',
    album: 'Test album',
    source: 'wy',
    quality: 'wav',
    filename,
    folder: 'music',
    mtime: stats.mtimeMs,
    size: stats.size,
    ext: 'wav',
  } as any, 'music')

  const result = await fileCache.batchUpdateMetadata([filename], 'admin')
  assert.deepEqual(result, { successCount: 1, failCount: 0 })

  const tagger = new MusicTagger()
  try {
    tagger.loadPath(target)
    assert.equal(tagger.albumArtist, 'Album artist')
  } finally {
    tagger.dispose()
  }
})

test('writes lyrics beside the indexed audio file with its actual quality name', async () => {
  const cacheDir = fileCache.getCacheDir('admin')
  const filename = '盛夏的果实 - 莫文蔚 - flac - 含情莫莫 莫文蔚全精选辑.flac'
  fs.writeFileSync(path.join(cacheDir, filename), Buffer.from('not-a-real-flac'))
  await fileCache.syncCacheIndex('admin', ['cache'])

  const saved = fileCache.saveLyricCache({
    id: '盛夏的果实 - 莫文蔚 - flac - 含情莫莫 莫文蔚全精选辑',
    source: 'unknown',
    name: '盛夏的果实',
    singer: '莫文蔚',
    albumName: '含情莫莫 莫文蔚全精选辑',
  }, { lyric: '[00:01.00]盛夏的果实' }, 'admin')

  assert.equal(saved, true)
  assert.equal(fs.existsSync(path.join(cacheDir, filename.replace(/\.flac$/, '.lrc'))), true)
  assert.equal(fs.existsSync(path.join(cacheDir, '盛夏的果实 - 莫文蔚 - unknown - 含情莫莫 莫文蔚全精选辑.lrc')), false)
})

test('cache index sync removes only generated orphan unknown lyrics', async () => {
  const cacheDir = fileCache.getCacheDir('admin')
  const orphan = path.join(cacheDir, '孤立歌曲 - 歌手 - unknown - 专辑.lrc')
  const userLyric = path.join(cacheDir, '用户歌词.lrc')
  fs.writeFileSync(orphan, '[00:01.00]旧版残留')
  fs.writeFileSync(userLyric, '[00:01.00]保留')

  await fileCache.syncCacheIndex('admin', ['cache'])

  assert.equal(fs.existsSync(orphan), false)
  assert.equal(fs.existsSync(userLyric), true)
})

test('deleting audio also removes its legacy unknown lyric', async () => {
  const cacheDir = fileCache.getCacheDir('admin')
  const filename = '待删除 - 歌手 - flac - 专辑.flac'
  const unknownLyric = path.join(cacheDir, '待删除 - 歌手 - unknown - 专辑.lrc')
  fs.writeFileSync(path.join(cacheDir, filename), Buffer.from('not-a-real-flac'))
  await fileCache.syncCacheIndex('admin', ['cache'])
  fs.writeFileSync(unknownLyric, '[00:01.00]旧版残留')

  const result = fileCache.removeCacheFile(filename, 'admin', 'cache')

  assert.equal(result.deleted, true)
  assert.equal(fs.existsSync(unknownLyric), false)
})

test('external cover lookup only reads the music index', async () => {
  const library = createExternalMusicLibrary('admin', 'cover-test')
  const location = getExternalLocation(library)
  const externalDir = getExternalMusicPath(library)
  const filename = 'external-cover-test.mp3'
  fs.mkdirSync(externalDir, { recursive: true })
  fs.writeFileSync(path.join(externalDir, filename), Buffer.from('not-a-real-mp3'))

  await fileCache.syncCacheIndex('admin', ['music'], location)
  const cover = await fileCache.getCacheCover(filename, 'admin', location)

  assert.equal(cover, null)
})

test('local generated IDs retrieve embedded lyrics and prefer a sibling LRC', () => {
  const filename = 'local-embedded-lyrics.wav'
  const target = path.join(fileCache.getCacheDir('admin', true), filename)
  fs.copyFileSync(path.resolve(previousCwd, 'public/music/assets/medias/filters/bright-hall.wav'), target)
  const tagger = new MusicTagger()
  try {
    tagger.loadPath(target)
    tagger.title = 'Local song'
    tagger.artist = 'Local artist'
    tagger.lyrics = '[00:01.00]Embedded lyrics'
    tagger.save()
  } finally { tagger.dispose() }
  const checkTagger = new MusicTagger().loadPath(target)
  assert.equal(checkTagger.lyrics, '[00:01.00]Embedded lyrics')
  checkTagger.dispose()
  fileCache.indexManager.update('admin', {
    id: 'unknown_local_song', source: 'unknown', name: 'Local song', singer: 'Local artist',
    album: '', filename, folder: 'music', quality: 'wav', ext: 'wav', size: fs.statSync(target).size, mtime: Date.now(),
  }, 'music')
  const song = { source: 'wy', songmid: 'unknown_local_song', name: 'Local song', singer: 'Local artist' }
  assert.equal(fileCache.getLocalLyrics(song, 'admin').source, 'embedded')
  fs.writeFileSync(target.replace(/\.wav$/, '.lrc'), '[00:01.00]Sidecar lyrics')
  assert.equal(fileCache.getLocalLyrics(song, 'admin').source, 'sidecar')
})

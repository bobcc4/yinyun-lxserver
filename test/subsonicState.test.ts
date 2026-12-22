import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

const withTempRoot = async (name: string, run: (root: string, userPath: string) => Promise<void>) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `yinyun-${name}-`))
  const userPath = path.join(root, 'users')
  fs.mkdirSync(userPath, { recursive: true })
  fs.writeFileSync(path.join(root, 'serverInfo.json'), JSON.stringify({ serverId: 'test' }))
  global.lx = {
    dataPath: root,
    userPath,
    config: { users: [{ name: 'admin', password: 'password' }] },
  } as any
  try {
    await run(root, userPath)
  } finally {
    const user = await import('../src/user')
    user.releaseUserSpace('admin', true)
    fs.rmSync(root, { recursive: true, force: true })
  }
}

test('Subsonic store caps playback history and queue', async () => {
  await withTempRoot('subsonic-store', async () => {
    const store = await import('../src/server/subsonic/store')
    const user = 'admin'

    for (let index = 0; index < 50; index++) {
      await store.withSubsonicLock(user, async () => {
        store.writeScrobbles(user, [
          ...store.readScrobbles(user),
          { id: `tx_${index}`, time: index },
        ])
      })
    }
    const scrobbles = store.readScrobbles(user)
    assert.equal(scrobbles.length, 50)
    assert.equal(scrobbles[49].id, 'tx_49')

    const manyIds = Array.from({ length: 1200 }, (_, index) => `tx_${index}`)
    store.writePlayQueue(user, { ids: manyIds, current: 'tx_0', changed: 1 })
    assert.equal(store.readPlayQueue(user)?.ids.length, 1000)

    store.writeScrobbles(user, [
      { id: 'tx_dup', time: 1000 },
      { id: 'tx_dup', time: 2000 },
      { id: 'tx_dup', time: 20000 },
    ])
    assert.equal(store.readScrobbles(user).filter(entry => entry.id === 'tx_dup').length, 2)

    store.writeScrobbles(user, [{ id: 'tx_meta', time: 1000, source: 'subsonic' }])
    assert.equal(store.appendScrobbles(user, [{ id: 'tx_meta', time: 2000, source: 'subsonic', clientName: 'Arrow', clientVersion: '1.2.3' }]), 0)
    const metaEntry = store.readScrobbles(user).find(entry => entry.id === 'tx_meta')
    assert.equal(metaEntry?.clientName, 'Arrow')
    assert.equal(metaEntry?.clientVersion, '1.2.3')

    store.setLocalStarred(user, 'local_abc', true)
    assert.ok(store.readLocalStarred(user).local_abc)
    store.setLocalStarred(user, 'local_abc', false)
    assert.deepEqual(store.readLocalStarred(user), {})
  })
})

test('Subsonic user radio stations can be created, updated and removed', async () => {
  await withTempRoot('subsonic-radio', async () => {
    const radio = await import('../src/server/subsonic/radioStations')
    const user = 'admin'
    const station = radio.addRadioStation(user, 'Test Radio', 'https://radio.example/stream.mp3')
    assert.match(station.id, /^radio_usr_/)
    assert.equal(radio.listRadioStations(user).length, 1)

    radio.updateRadioStation(user, station.id, 'Renamed', 'https://radio.example/new.mp3')
    const updated = radio.listRadioStations(user)[0]
    assert.equal(updated.name, 'Renamed')
    assert.equal(updated.streamUrl, 'https://radio.example/new.mp3')

    assert.equal(radio.removeRadioStation(user, station.id), true)
    assert.equal(radio.listRadioStations(user).length, 0)
  })
})

test('Subsonic state endpoints persist playback, queue and radio data', async () => {
  await withTempRoot('subsonic-state-http', async () => {
    const { subsonicHandler } = await import('../src/server/subsonic')
    const store = await import('../src/server/subsonic/store')
    const server = http.createServer((req, res) => {
      void subsonicHandler.handleRequest(req, res, new URL(req.url || '/', 'http://127.0.0.1'))
    })
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', resolve)
    })
    try {
      const address = server.address()
      assert.ok(address && typeof address !== 'string')
      const origin = `http://127.0.0.1:${address.port}`
      const call = async (method: string, query: string, body?: URLSearchParams) => {
        const response = await fetch(`${origin}/rest/${method}.view?${query}&f=json`, {
          method: body ? 'POST' : 'GET',
          ...(body ? {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body,
          } : {}),
        })
        assert.equal(response.status, 200)
        return await response.json() as any
      }

      const scrobble = await call('scrobble', 'u=admin&p=password&id=tx_scrobble&time=1700000000&submission=true&c=Arrow&v=1.2.3')
      assert.equal(scrobble['subsonic-response'].status, 'ok')
      const scrobbleEntry = store.readScrobbles('admin')[0]
      assert.equal(scrobbleEntry.source, 'subsonic')
      assert.equal(scrobbleEntry.clientName, 'Arrow')
      assert.equal(scrobbleEntry.clientVersion, '1.2.3')
      assert.equal(store.readScrobbles('admin').length, 1)

      const nowPlaying = await call('getNowPlaying', 'u=admin&p=password')
      assert.equal(nowPlaying['subsonic-response'].status, 'ok')
      assert.ok(Array.isArray(nowPlaying['subsonic-response'].nowPlaying.entry))

      const dupTime = Math.floor(Date.now() / 1000)
      await call('scrobble', `u=admin&p=password&id=tx_dup&time=${dupTime}&submission=true`)
      await call('reportPlayback', 'u=admin&p=password&mediaId=tx_dup&state=stopped')
      assert.equal(store.readScrobbles('admin').filter(entry => entry.id === 'tx_dup').length, 1)

      const bookmarkBody = new URLSearchParams({ id: 'tx_scrobble', position: '1234', comment: 'resume' })
      const bookmark = await call('createBookmark', 'u=admin&p=password', bookmarkBody)
      assert.equal(bookmark['subsonic-response'].status, 'ok')
      assert.equal(store.readBookmarks('admin')[0].position, 1234)

      const queueBody = new URLSearchParams({ id: 'tx_scrobble', current: 'tx_scrobble', position: '567' })
      const queue = await call('savePlayQueue', 'u=admin&p=password', queueBody)
      assert.equal(queue['subsonic-response'].status, 'ok')
      assert.equal(store.readPlayQueue('admin')?.position, 567)
      const playQueue = await call('getPlayQueue', 'u=admin&p=password')
      assert.equal(playQueue['subsonic-response'].playQueue.current, 'tx_scrobble')
      const xmlQueueResponse = await fetch(`${origin}/rest/getPlayQueue.view?u=admin&p=password`)
      const xmlQueue = await xmlQueueResponse.text()
      assert.match(xmlQueue, /<playQueue[^>]*current="tx_scrobble"/)

      const byIndexBody = new URLSearchParams({ id: 'tx_scrobble', currentIndex: '0', position: '99' })
      const savedByIndex = await call('savePlayQueueByIndex', 'u=admin&p=password', byIndexBody)
      assert.equal(savedByIndex['subsonic-response'].status, 'ok')
      const queueByIndex = await call('getPlayQueueByIndex', 'u=admin&p=password')
      assert.equal(queueByIndex['subsonic-response'].playQueueByIndex.currentIndex, 0)

      const radioBody = new URLSearchParams({ name: 'HTTP Radio', streamUrl: 'https://radio.example/live.mp3' })
      const created = await call('createInternetRadioStation', 'u=admin&p=password', radioBody)
      assert.equal(created['subsonic-response'].status, 'ok')
      const stations = await call('getInternetRadioStations', 'u=admin&p=password')
      assert.equal(stations['subsonic-response'].internetRadioStations.internetRadioStation.length, 1)
      const radioId = stations['subsonic-response'].internetRadioStations.internetRadioStation[0].id

      const deleted = await call('deleteInternetRadioStation', `u=admin&p=password&id=${encodeURIComponent(radioId)}`)
      assert.equal(deleted['subsonic-response'].status, 'ok')
      const emptyStations = await call('getInternetRadioStations', 'u=admin&p=password')
      assert.equal(emptyStations['subsonic-response'].internetRadioStations.internetRadioStation.length, 0)

      const indexes = await call('getIndexes', 'u=admin&p=password')
      assert.equal(indexes['subsonic-response'].status, 'ok')
      assert.ok(Array.isArray(indexes['subsonic-response'].indexes.child))

      const artists = await call('getArtists', 'u=admin&p=password')
      assert.equal(artists['subsonic-response'].status, 'ok')
      assert.ok(Array.isArray(artists['subsonic-response'].artists.index))

      const extensions = await call('getOpenSubsonicExtensions', 'u=admin&p=password')
      assert.equal(extensions['subsonic-response'].status, 'ok')
      const extensionNames = extensions['subsonic-response'].openSubsonicExtensions.map((extension: any) => extension.name)
      assert.ok(extensionNames.includes('playbackReport'))
      assert.ok(extensionNames.includes('indexBasedQueue'))

      const albumList = await call('getAlbumList2', 'u=admin&p=password&type=alphabeticalByName&size=5')
      assert.equal(albumList['subsonic-response'].status, 'ok')
      assert.ok(Array.isArray(albumList['subsonic-response'].albumList2.album))
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()))
    }
  })
})

import test from 'node:test'
import assert from 'node:assert/strict'
import bd from '../src/modules/utils/musicSdk/bd/index.js'
import kg from '../src/modules/utils/musicSdk/kg/index.js'
import kw from '../src/modules/utils/musicSdk/kw/index.js'
import mg from '../src/modules/utils/musicSdk/mg/index.js'
import wy from '../src/modules/utils/musicSdk/wy/index.js'
import musicSdk from '../src/modules/utils/musicSdk/index.js'
import txSearch from '../src/modules/utils/musicSdk/tx/extendSearch.js'
import txMusicSearch from '../src/modules/utils/musicSdk/tx/musicSearch.js'
import txLyric, { decodeLyric, parseTxLyric } from '../src/modules/utils/musicSdk/tx/lyric.js'
import { decodeQrc } from '../src/modules/utils/musicSdk/tx/qrcDecode.js'

test('Baidu source is not registered', () => {
  assert.equal(musicSdk.bd, undefined)
  assert.equal(musicSdk.sources.some(item => item.id === 'bd'), false)
})

test('entity search extensions are exposed by kg/kw/mg', () => {
  for (const sdk of [kg, kw, mg]) {
    assert.equal(typeof sdk.extendSearch?.searchSinger, 'function')
    assert.equal(typeof sdk.extendSearch?.searchAlbum, 'function')
    assert.equal(typeof sdk.extendDetail?.getArtistDetail, 'function')
    assert.equal(typeof sdk.extendDetail?.getArtistAlbums, 'function')
    assert.equal(typeof sdk.extendDetail?.getArtistSongs, 'function')
    assert.equal(typeof sdk.extendDetail?.getAlbumSongs, 'function')
  }
})

test('existing platforms still expose their core search entrypoints', () => {
  for (const sdk of [bd, wy]) {
    assert.equal(typeof sdk.musicSearch?.search, 'function')
  }
})

test('TX signed search and lyric modules load together', async () => {
  assert.equal(typeof txSearch.searchSinger, 'function')
  assert.equal(typeof txSearch.searchAlbum, 'function')
  assert.equal(typeof txSearch.parseSearchResponse, 'function')
  assert.equal(typeof txMusicSearch.search, 'function')
  assert.equal(typeof txLyric.getLyric, 'function')
  assert.equal(typeof decodeLyric, 'function')
  assert.equal(await decodeQrc(''), '')
})

test('TX QRC parser keeps line and word-level timing', () => {
  const parsed = parseTxLyric('[1000,1500]Hello(1000,400) world(1400,600)', '', '')
  assert.equal(parsed.lyric, '[00:01.000]Hello world')
  assert.equal(parsed.lxlyric, '[00:01.000]<0,400>Hello<400,600> world')
})
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  handleAlbumResult,
  handleSingerResult,
  parseSearchResponse,
} from '../src/modules/utils/musicSdk/tx/extendSearch.js'
import { zzcSign } from '../src/modules/utils/musicSdk/tx/utils/crypto.js'

test('TX signed search produces a stable zzc signature', async () => {
  assert.equal(await zzcSign('{"a":1}'), 'zzc7746109xq501htmv4ipz7c8owlxfpihjm1fd695c7')
  assert.equal(await zzcSign('{"query":"周杰伦"}'), 'zzcd01dd27o7bhc94y5rowjwmo133r17pred2357df2')
})

test('TX singer response keeps platform ids, avatar and total', () => {
  const parsed = parseSearchResponse({
    meta: { sum: 42 },
    body: {
      singer: {
        list: [{
          singerMID: '001JDzPT3JdvqK',
          singerName: '王力宏',
          singerPic: 'https://img.test/artist.jpg',
          albumNum: 76,
        }],
      },
    },
  }, 'singer')

  assert.equal(parsed.total, 42)
  assert.deepEqual(parsed.list, [{
    id: '001JDzPT3JdvqK',
    mid: '001JDzPT3JdvqK',
    name: '王力宏',
    picUrl: 'https://img.test/artist.jpg',
    albumSize: 76,
    source: 'tx',
  }])
})

test('TX album response accepts current and legacy field shapes', () => {
  assert.deepEqual(handleAlbumResult([{
    albummid: '002ElVxf43rOue',
    name: '心中的日月',
    singer: '王力宏',
    singer_id: '265',
    song_num: 11,
    publish_date: '2004-12-31',
    pic: 'https://img.test/album.jpg',
  }])[0], {
    id: '002ElVxf43rOue',
    mid: '002ElVxf43rOue',
    name: '心中的日月',
    picUrl: 'https://img.test/album.jpg',
    artistName: '王力宏',
    artistId: '265',
    size: 11,
    publishTime: '2004-12-31',
    source: 'tx',
  })

  assert.equal(handleAlbumResult([{
    albumMID: '002ElVxf43rOue',
    albumName: '心中的日月',
    singer_list: [{ name: '王力宏', mid: '001JDzPT3JdvqK' }],
    song_count: 11,
  }])[0].artistId, '001JDzPT3JdvqK')
})

test('TX empty search does not invent a total', () => {
  assert.deepEqual(parseSearchResponse({ body: { singer: { list: [] } } }, 'singer'), {
    list: [],
    total: 0,
  })
  assert.deepEqual(handleSingerResult([]), [])
})
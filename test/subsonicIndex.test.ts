import assert from 'node:assert/strict'
import test from 'node:test'
import { getArtistIndexKey } from '../src/server/utils/artistIndex'

test('Subsonic artist index groups Chinese artists by pinyin initial', () => {
  assert.equal(getArtistIndexKey('黄霄云'), 'H')
  assert.equal(getArtistIndexKey('周杰伦'), 'Z')
  assert.equal(getArtistIndexKey('五月天'), 'W')
  assert.equal(getArtistIndexKey('阿肆'), 'A')
  assert.equal(getArtistIndexKey('ABC'), 'A')
  assert.equal(getArtistIndexKey('123'), '#')
  assert.equal(getArtistIndexKey(''), '#')
})

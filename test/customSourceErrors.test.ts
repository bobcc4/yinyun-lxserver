import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CUSTOM_SOURCE_ERROR,
  CUSTOM_SOURCE_UNAVAILABLE,
  getCustomSourceErrorCode,
  isPermanentCustomSourceError,
} from '../src/server/customSourceErrors'

test('classifies expired custom-source credentials as unavailable', () => {
  assert.equal(isPermanentCustomSourceError('音源脚本密钥版本已更新，请重新获取最新脚本'), true)
  assert.equal(isPermanentCustomSourceError('授权已过期'), true)
  assert.equal(isPermanentCustomSourceError('license expired'), true)
  assert.equal(getCustomSourceErrorCode('音源脚本密钥版本已更新'), CUSTOM_SOURCE_UNAVAILABLE)
})

test('keeps transient network and parse errors retryable', () => {
  assert.equal(isPermanentCustomSourceError('请求超时'), false)
  assert.equal(isPermanentCustomSourceError('返回了非音频内容'), false)
  assert.equal(isPermanentCustomSourceError(''), false)
  assert.equal(getCustomSourceErrorCode('请求超时'), CUSTOM_SOURCE_ERROR)
})
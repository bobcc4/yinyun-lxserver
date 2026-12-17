import test from 'node:test'
import assert from 'node:assert/strict'
import { validateDownloadedScript, validateDownloadedText } from '../src/server/scriptValidation'

test('accepts a normal custom source script', () => {
  const source = '/* @name demo */\nmodule.exports = { sources: { tx: {} } }'
  assert.equal(validateDownloadedScript(source, 'application/javascript'), source)
  assert.equal(validateDownloadedScript(source, 'text/plain'), source)
})

test('rejects media, HTML, JSON and binary payloads mislabeled as scripts', () => {
  assert.throws(() => validateDownloadedScript('audio', 'audio/mpeg'), /media/)
  assert.throws(() => validateDownloadedScript('<!doctype html><html></html>', 'text/html'), /HTML/)
  assert.throws(() => validateDownloadedScript('{"update":true}', 'application/json'), /JSON/)
  assert.throws(() => validateDownloadedScript('fLaC\0\0\0', 'text/plain'), /audio\/binary/)
  assert.throws(() => validateDownloadedScript('plain\0text', 'text/plain'), /null bytes/)
})

test('accepts update JSON but still rejects non-text responses', () => {
  const manifest = '{"downloadUrl":"https://example.test/source.js"}'
  assert.equal(validateDownloadedText(manifest, 'application/json'), manifest)
  assert.throws(() => validateDownloadedText('<!doctype html>', 'text/html'), /HTML/)
  assert.throws(() => validateDownloadedText('fLaCdata', 'text/plain'), /audio\/binary/)
})
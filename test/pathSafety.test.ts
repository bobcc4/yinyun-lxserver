import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { resolveContainedPath, isContainedPath } from '../src/server/pathSafety'

const makeTempRoot = () => fs.mkdtempSync(path.join(os.tmpdir(), 'yinyun-path-safety-'))

test('resolves files inside the managed root and rejects lexical escapes', () => {
  const root = makeTempRoot()
  try {
    fs.writeFileSync(path.join(root, 'song.mp3'), 'audio')
    assert.equal(resolveContainedPath(root, 'song.mp3'), path.join(root, 'song.mp3'))
    assert.equal(resolveContainedPath(root, 'sub/../song.mp3'), path.join(root, 'song.mp3'))
    assert.throws(() => resolveContainedPath(root, '../outside.mp3'), /traversal/i)
    assert.equal(isContainedPath(root, '../outside.mp3'), false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('rejects a junction/symlink whose real target is outside the root', (t) => {
  const root = makeTempRoot()
  const outside = makeTempRoot()
  const link = path.join(root, 'outside-link')
  try {
    fs.writeFileSync(path.join(outside, 'secret.txt'), 'secret')
    try {
      fs.symlinkSync(outside, link, process.platform === 'win32' ? 'junction' : 'dir')
    } catch (error: any) {
      t.skip(`symlink unavailable: ${error?.code || error?.message}`)
      return
    }
    assert.throws(() => resolveContainedPath(root, 'outside-link/secret.txt'), /traversal/i)
  } finally {
    for (const dir of [root, outside]) {
      try { fs.rmSync(dir, { recursive: true, force: true }) } catch { /* best effort */ }
    }
  }
})
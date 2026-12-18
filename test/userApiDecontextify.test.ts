import test from 'node:test'
import assert from 'node:assert/strict'
import { decontextify } from '../src/server/userApi'

test('decontextify preserves primitives, Buffer, Uint8Array, arrays, plain objects, and Error', () => {
  assert.equal(decontextify(null), null)
  assert.equal(decontextify(undefined), undefined)
  assert.equal(decontextify(42), 42)
  assert.equal(decontextify('hello'), 'hello')
  assert.equal(decontextify(true), true)

  const origBuf = Buffer.from([1, 2, 3, 4])
  const outBuf = decontextify(origBuf)
  assert.ok(Buffer.isBuffer(outBuf))
  assert.notEqual(outBuf, origBuf)
  assert.deepEqual(outBuf, origBuf)

  const origUint8 = new Uint8Array([9, 8, 7])
  const outUint8 = decontextify(origUint8)
  assert.ok(Buffer.isBuffer(outUint8))
  assert.deepEqual(Array.from(outUint8), [9, 8, 7])

  const origErr = new Error('boom')
  const outErr = decontextify(origErr)
  assert.ok(outErr instanceof Error)
  assert.notEqual(outErr, origErr)
  assert.equal(outErr.message, 'boom')
  assert.equal(outErr.stack, origErr.stack)

  const nested = { a: 1, b: [2, { c: 'ok', d: null }], e: undefined }
  const outNested = decontextify(nested)
  assert.notEqual(outNested, nested)
  assert.deepEqual(outNested, nested)
})

test('decontextify handles self-referencing, mutually referencing, array cycles, and branching cyclic graphs in milliseconds', () => {
  const selfObj: any = { name: 'root' }
  selfObj.self = selfObj
  const outSelf = decontextify(selfObj)
  assert.equal(outSelf.name, 'root')
  assert.equal(outSelf.self, outSelf)
  assert.notEqual(outSelf, selfObj)

  const a: any = { id: 'a' }
  const b: any = { id: 'b', a }
  a.b = b
  const outA = decontextify(a)
  assert.equal(outA.id, 'a')
  assert.equal(outA.b.id, 'b')
  assert.equal(outA.b.a, outA)

  const arr: any[] = [1]
  arr.push(arr)
  const outArr = decontextify(arr)
  assert.equal(outArr[0], 1)
  assert.equal(outArr[1], outArr)

  const nodes: any[] = Array.from({ length: 12 }, (_, i) => ({ id: i }))
  for (let i = 0; i < nodes.length; i++) {
    nodes[i].next1 = nodes[(i + 1) % nodes.length]
    nodes[i].next2 = nodes[(i + 2) % nodes.length]
    nodes[i].next3 = nodes[(i + 3) % nodes.length]
    nodes[i].prev = nodes[(i + nodes.length - 1) % nodes.length]
    nodes[i].list = [nodes[i], nodes[(i + 1) % nodes.length]]
  }

  const start = performance.now()
  const outGraph = decontextify(nodes[0])
  const elapsedMs = performance.now() - start
  assert.equal(outGraph.id, 0)
  assert.equal(outGraph.next1.id, 1)
  assert.equal(outGraph.next1.prev, outGraph)
  assert.equal(outGraph.list[0], outGraph)
  assert.ok(elapsedMs < 200, `Expected cyclic graph decontextify to finish in <200ms, took ${elapsedMs.toFixed(2)}ms`)
})

test('decontextify enforces maxDepth limit on deeply nested acyclic objects', () => {
  let deep: any = { leaf: true }
  for (let i = 0; i < 60; i++) deep = { child: deep }
  const out = decontextify(deep)
  let cursor = out
  let depth = 0
  while (cursor && typeof cursor === 'object' && 'child' in cursor) {
    cursor = cursor.child
    depth++
  }
  assert.equal(depth, 32)
  assert.equal(cursor, undefined)
})

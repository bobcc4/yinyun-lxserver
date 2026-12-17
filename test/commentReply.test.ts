import test from 'node:test'
import assert from 'node:assert/strict'
import txComment from '../src/modules/utils/musicSdk/tx/comment.js'
import kgComment from '../src/modules/utils/musicSdk/kg/comment.js'
import wyComment from '../src/modules/utils/musicSdk/wy/comment.js'

test('comment SDKs expose the reply pagination entrypoint', () => {
  assert.equal(typeof txComment.getReplyComment, 'function')
  assert.equal(typeof kgComment.getReplyComment, 'function')
  assert.equal(typeof wyComment.getReplyComment, 'function')
})

test('TX hot comments expose a reply root id and reply count', () => {
  const [comment] = txComment.filterHotComment([{
    SeqNo: 1,
    CmId: 9001,
    ReplyCnt: 7,
    Content: 'hello',
    PubTime: 1700000000,
    Nick: 'tester',
    Avatar: 'https://img.test/avatar.jpg',
    SubComments: [],
  }])
  assert.equal(comment.replyId, 9001)
  assert.equal(comment.replyNum, 7)
})

test('KG comments expose a reply root id and reply count', () => {
  const [comment] = kgComment.filterComment([{
    id: 100,
    content: 'hello',
    addtime: '2026-01-01T00:00:00.000Z',
    user_name: 'tester',
    user_pic: 'https://img.test/avatar.jpg',
    like: { likenum: 2 },
    reply_num: 3,
  }])
  assert.equal(comment.id, 100)
  assert.equal(comment.replyNum, 3)
})

test('WY comments expose a reply root id and reply count', () => {
  const [comment] = wyComment.filterComment([{
    commentId: 200,
    content: 'hello',
    time: 1700000000,
    user: { nickname: 'tester', avatarUrl: 'https://img.test/avatar.jpg', userId: 1 },
    replyCount: 4,
  }])
  assert.equal(comment.replyId, 200)
  assert.equal(comment.replyNum, 4)
})
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { getUserDirname } from '@/user'
import { File } from '@/constants'

/**
 * Subsonic 用户状态存储。
 *
 * 只保存协议扩展所需的状态，不重复保存音云已有的歌单/收藏数据：
 * - scrobbles：播放历史，保存 id、时间、来源和客户端信息；
 * - playqueue：跨设备续播的播放队列；
 * - bookmarks：书签；
 * - localState.starred：本地/外部库歌曲、专辑、歌手的星标。
 */
export interface ScrobbleEntry {
  id: string
  time: number
  completed?: boolean
  source?: 'subsonic' | 'web'
  clientName?: string
  clientVersion?: string
}

export interface PlayQueueState {
  ids: string[]
  current?: string
  currentIndex?: number
  position?: number
  changed: number
  changedBy?: string
}

export interface BookmarkEntry {
  id: string
  position: number
  comment: string
  created: number
}

export interface SubsonicLocalState {
  starred?: Record<string, string>
}

export interface SubsonicFileData {
  scrobbles?: ScrobbleEntry[]
  playqueue?: PlayQueueState | null
  bookmarks?: BookmarkEntry[]
  localState?: SubsonicLocalState
}

export const MAX_SCROBBLES = 2000
export const MAX_QUEUE_IDS = 1000

const locks = new Map<string, Promise<unknown>>()

export const userDirPath = (user: string): string =>
  path.join(global.lx.userPath, getUserDirname(user))

export const subsonicFilePath = (user: string): string =>
  path.join(userDirPath(user), File.subsonicJSON)

const writeJsonAtomic = (file: string, value: unknown): void => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(value), 'utf8')
  fs.renameSync(tmp, file)
}

const readJsonObject = (file: string): Record<string, any> => {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch (error: any) {
    if (error?.code === 'ENOENT') return {}
    console.warn(`[SubsonicStore] 读取失败 ${file}:`, error?.message || error)
    return {}
  }
}

export const readSubsonicData = (user: string): SubsonicFileData => {
  return readJsonObject(subsonicFilePath(user)) as SubsonicFileData
}

export const writeSubsonicData = (user: string, data: SubsonicFileData): void => {
  writeJsonAtomic(subsonicFilePath(user), data)
}

export const updateSubsonicField = <K extends keyof SubsonicFileData>(
  user: string,
  key: K,
  value: SubsonicFileData[K],
): void => {
  const data = readSubsonicData(user)
  data[key] = value
  writeSubsonicData(user, data)
}

/**
 * 同一用户的 subsonic.json 读-改-写串行化，避免并发 scrobble/star 相互覆盖。
 */
export const withSubsonicLock = <T>(user: string, task: () => Promise<T>): Promise<T> => {
  const previous = locks.get(user) ?? Promise.resolve()
  const run = (): Promise<T> => task()
  const next = previous.then(run, run)
  const tail = next.then(() => undefined, () => undefined)
  locks.set(user, tail)
  void tail.then(() => {
    if (locks.get(user) === tail) locks.delete(user)
  })
  return next
}

export const SCROBBLE_DEDUPE_WINDOW_MS = 10_000

const mergeScrobbleMetadata = (target: ScrobbleEntry, incoming: ScrobbleEntry): void => {
  if (!target.source && incoming.source) target.source = incoming.source
  if (!target.clientName && incoming.clientName) target.clientName = incoming.clientName
  if (!target.clientVersion && incoming.clientVersion) target.clientVersion = incoming.clientVersion
}

/**
 * 把同一首歌在短时间内的多次上报折叠为一次。
 *
 * 箭头/音流等客户端可能同时发送 scrobble 和 reportPlayback(stopped)，
 * 或者在一次播放中重复调用 scrobble；LMP 只发一种，所以不会重复。
 */
export const dedupeScrobbles = (
  list: ScrobbleEntry[],
  windowMs = SCROBBLE_DEDUPE_WINDOW_MS,
): ScrobbleEntry[] => {
  const result: ScrobbleEntry[] = []
  const lastTimeById = new Map<string, number>()
  const lastIndexById = new Map<string, number>()
  for (const entry of list) {
    if (!entry || typeof entry.id !== 'string' || !Number.isFinite(entry.time)) continue
    const lastTime = lastTimeById.get(entry.id)
    if (lastTime !== undefined && Math.abs(entry.time - lastTime) <= windowMs) {
      const lastIndex = lastIndexById.get(entry.id)
      if (lastIndex !== undefined) mergeScrobbleMetadata(result[lastIndex], entry)
      continue
    }
    result.push(entry)
    lastTimeById.set(entry.id, entry.time)
    lastIndexById.set(entry.id, result.length - 1)
  }
  return result
}

export const readScrobbles = (user: string): ScrobbleEntry[] => {
  const value = readSubsonicData(user).scrobbles
  if (!Array.isArray(value)) return []
  return dedupeScrobbles(value as ScrobbleEntry[])
}

export const writeScrobbles = (user: string, list: ScrobbleEntry[]): void => {
  const deduped = dedupeScrobbles(list)
  const trimmed = deduped.length > MAX_SCROBBLES ? deduped.slice(deduped.length - MAX_SCROBBLES) : deduped
  updateSubsonicField(user, 'scrobbles', trimmed)
}

/**
 * 追加播放历史并在锁内顺带清理旧文件里的重复记录。
 * 返回实际新增条数，便于调用方观察是否被去重。
 */
export const appendScrobbles = (
  user: string,
  entries: ScrobbleEntry[],
  windowMs = SCROBBLE_DEDUPE_WINDOW_MS,
): number => {
  const list = readScrobbles(user)
  const lastTimeById = new Map<string, number>()
  const lastIndexById = new Map<string, number>()
  list.forEach((entry, index) => {
    lastTimeById.set(entry.id, entry.time)
    lastIndexById.set(entry.id, index)
  })

  let added = 0
  for (const entry of entries) {
    if (!entry || typeof entry.id !== 'string' || !Number.isFinite(entry.time)) continue
    const lastTime = lastTimeById.get(entry.id)
    if (lastTime !== undefined && Math.abs(entry.time - lastTime) <= windowMs) {
      const lastIndex = lastIndexById.get(entry.id)
      if (lastIndex !== undefined) mergeScrobbleMetadata(list[lastIndex], entry)
      continue
    }
    list.push(entry)
    lastTimeById.set(entry.id, entry.time)
    lastIndexById.set(entry.id, list.length - 1)
    added++
  }
  writeScrobbles(user, list)
  return added
}

export const readPlayQueue = (user: string): PlayQueueState | null => {
  const value = readSubsonicData(user).playqueue
  if (!value || !Array.isArray(value.ids)) return null
  return value
}

export const writePlayQueue = (user: string, state: PlayQueueState): void => {
  updateSubsonicField(user, 'playqueue', {
    ...state,
    ids: state.ids.slice(0, MAX_QUEUE_IDS),
  })
}

export const readBookmarks = (user: string): BookmarkEntry[] => {
  const value = readSubsonicData(user).bookmarks
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is BookmarkEntry => !!item && typeof item.id === 'string')
    .map(item => ({
      id: item.id,
      position: Math.max(0, Math.floor(Number(item.position) || 0)),
      comment: typeof item.comment === 'string' ? item.comment : '',
      created: Number(item.created) || Date.now(),
    }))
}

export const writeBookmarks = (user: string, list: BookmarkEntry[]): void => {
  updateSubsonicField(user, 'bookmarks', list)
}

export const readLocalStarred = (user: string): Record<string, string> => {
  const starred = readSubsonicData(user).localState?.starred
  if (!starred || typeof starred !== 'object' || Array.isArray(starred)) return {}
  return { ...starred }
}

export const setLocalStarred = (user: string, id: string, starred: boolean, timestamp = Date.now()): void => {
  const data = readSubsonicData(user)
  const localState: SubsonicLocalState = { ...(data.localState || {}) }
  const entries = { ...(localState.starred || {}) }
  if (starred) entries[id] = new Date(timestamp).toISOString()
  else delete entries[id]
  localState.starred = entries
  data.localState = localState
  writeSubsonicData(user, data)
}

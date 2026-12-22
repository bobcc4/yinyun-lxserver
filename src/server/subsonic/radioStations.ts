import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { File } from '@/constants'
import { subsonicFilePath } from './store'

/**
 * 用户自建网络电台。
 *
 * 与平台只读电台不同，用户自建电台由客户端提交 streamUrl，
 * 按用户写入 data/users/<user>/radioStations.json，互不影响。
 */
export interface RadioStation {
  id: string
  name: string
  streamUrl: string
  homepageUrl?: string
}

const radioFilePath = (user: string): string =>
  path.join(path.dirname(subsonicFilePath(user)), File.radioStationsJSON)

const writeJsonAtomic = (file: string, value: unknown): void => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(value), 'utf8')
  fs.renameSync(tmp, file)
}

const readStations = (user: string): RadioStation[] => {
  try {
    const parsed = JSON.parse(fs.readFileSync(radioFilePath(user), 'utf8'))
    return Array.isArray(parsed?.stations) ? parsed.stations : []
  } catch (error: any) {
    if (error?.code !== 'ENOENT') {
      console.warn(`[SubsonicStore] 读取电台失败 ${user}:`, error?.message || error)
    }
    return []
  }
}

const writeStations = (user: string, stations: RadioStation[]): void => {
  writeJsonAtomic(radioFilePath(user), { stations })
}

export const listRadioStations = (user: string): RadioStation[] =>
  readStations(user).map(station => ({ ...station }))

export const addRadioStation = (
  user: string,
  name: string,
  streamUrl: string,
  homepageUrl?: string,
): RadioStation => {
  const station: RadioStation = {
    id: `radio_usr_${crypto.randomUUID()}`,
    name,
    streamUrl,
    ...(homepageUrl ? { homepageUrl } : {}),
  }
  const stations = readStations(user)
  stations.push(station)
  writeStations(user, stations)
  return { ...station }
}

export const updateRadioStation = (
  user: string,
  id: string,
  name?: string,
  streamUrl?: string,
  homepageUrl?: string,
): RadioStation | null => {
  const stations = readStations(user)
  const station = stations.find(item => item.id === id)
  if (!station) return null
  if (name !== undefined) station.name = name
  if (streamUrl !== undefined) station.streamUrl = streamUrl
  if (homepageUrl !== undefined) station.homepageUrl = homepageUrl
  writeStations(user, stations)
  return { ...station }
}

export const removeRadioStation = (user: string, id: string): boolean => {
  const stations = readStations(user)
  const index = stations.findIndex(item => item.id === id)
  if (index < 0) return false
  stations.splice(index, 1)
  writeStations(user, stations)
  return true
}

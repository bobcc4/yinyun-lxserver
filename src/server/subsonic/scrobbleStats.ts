import type { ScrobbleEntry } from './store'
import { resolveClientDisplayName } from './clientDisplayNames'

export interface PlaybackStatsClient {
  source: 'subsonic' | 'web' | 'unknown'
  name: string
  rawNames: string[]
  mapped: boolean
  versions: string[]
  plays: number
  uniqueSongs: number
}

export interface PlaybackStats {
  clients: PlaybackStatsClient[]
  totalPlays: number
  totalSongs: number
}

export const buildPlaybackStats = (scrobbles: ScrobbleEntry[]): PlaybackStats => {
  const clients = new Map<string, {
    source: PlaybackStatsClient['source']
    name: string
    rawNames: Set<string>
    mapped: boolean
    versions: Set<string>
    plays: number
    songs: Set<string>
  }>()
  const allSongs = new Set<string>()

  for (const entry of scrobbles) {
    if (!entry || typeof entry.id !== 'string' || !Number.isFinite(entry.time)) continue
    allSongs.add(entry.id)
    const source: PlaybackStatsClient['source'] = entry.source === 'web'
      ? 'web'
      : entry.source === 'subsonic'
        ? 'subsonic'
        : 'unknown'
    const display = resolveClientDisplayName(source, entry.clientName)
    const key = `${source}\u0000${display.displayName}`
    let client = clients.get(key)
    if (!client) {
      client = {
        source,
        name: display.displayName,
        rawNames: new Set(),
        mapped: display.mapped,
        versions: new Set(),
        plays: 0,
        songs: new Set(),
      }
      clients.set(key, client)
    }
    client.plays++
    client.songs.add(entry.id)
    const rawName = String(entry.clientName || '').trim()
    if (rawName) client.rawNames.add(rawName)
    const version = String(entry.clientVersion || '').trim()
    if (version) client.versions.add(version)
  }

  return {
    clients: Array.from(clients.values())
      .map(client => ({
        source: client.source,
        name: client.name,
        rawNames: Array.from(client.rawNames).sort(),
        mapped: client.mapped,
        versions: Array.from(client.versions).sort(),
        plays: client.plays,
        uniqueSongs: client.songs.size,
      }))
      .sort((a, b) => (b.plays - a.plays) || a.name.localeCompare(b.name, 'zh-CN')),
    totalPlays: scrobbles.length,
    totalSongs: allSongs.size,
  }
}

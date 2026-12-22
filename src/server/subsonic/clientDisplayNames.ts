export interface ClientDisplayInfo {
  displayName: string
  mapped: boolean
}

const CLIENT_DISPLAY_NAMES: Record<string, string> = {
  'musiver': '音流',
  'lmp': 'LMP',
  'amcfy music': '箭头',
}

const GENERIC_CLIENT_NAMES = new Set([
  'subsonic',
  'subsonic 客户端',
  'subsonic client',
])

const normalizeClientName = (value: unknown): string => (
  String(value || '').trim().replace(/\s+/g, ' ').toLowerCase()
)

export const resolveClientDisplayName = (
  source: 'subsonic' | 'web' | 'unknown' | string,
  clientName: unknown,
): ClientDisplayInfo => {
  if (source === 'web') return { displayName: 'Web 播放器', mapped: true }
  const rawName = String(clientName || '').trim()
  const normalized = normalizeClientName(rawName)
  if (!normalized || GENERIC_CLIENT_NAMES.has(normalized)) {
    return { displayName: '未识别客户端', mapped: false }
  }
  const displayName = CLIENT_DISPLAY_NAMES[normalized]
  if (displayName) return { displayName, mapped: true }
  return { displayName: rawName, mapped: false }
}

export const NO_AVAILABLE_SOURCE = 'NO_AVAILABLE_SOURCE'
export const CUSTOM_SOURCE_ERROR = 'CUSTOM_SOURCE_ERROR'
export const CUSTOM_SOURCE_UNAVAILABLE = 'CUSTOM_SOURCE_UNAVAILABLE'

const PERMANENT_SOURCE_ERROR_PATTERNS = [
  /密钥版本已更新/i,
  /重新获取最新脚本/i,
  /音源脚本密钥/i,
  /密钥(?:已)?(?:过期|失效|无效)/i,
  /授权(?:已)?(?:过期|失效|失败|无效)/i,
  /脚本(?:已)?过期/i,
  /license\s*(?:expired|invalid|required)/i,
  /key\s*(?:version|expired|invalid)/i,
]

export const isPermanentCustomSourceError = (message: unknown): boolean => {
  const text = String(message || '').trim()
  if (!text) return false
  return PERMANENT_SOURCE_ERROR_PATTERNS.some(pattern => pattern.test(text))
}

export const getCustomSourceErrorCode = (message: unknown): string => (
  isPermanentCustomSourceError(message) ? CUSTOM_SOURCE_UNAVAILABLE : CUSTOM_SOURCE_ERROR
)
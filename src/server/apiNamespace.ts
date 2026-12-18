export const API_PREFIX = '/api'

export type ApiNamespace = 'native' | 'admin' | 'player' | 'none'

export const classifyApiNamespace = (pathname: string): ApiNamespace => {
  if (pathname === '/api/health') return 'none'
  if (pathname === `${API_PREFIX}/admin` || pathname.startsWith(`${API_PREFIX}/admin/`)) return 'admin'
  if (pathname === `${API_PREFIX}/player` || pathname.startsWith(`${API_PREFIX}/player/`)) return 'player'
  if (pathname === API_PREFIX || pathname.startsWith(`${API_PREFIX}/`)) return 'native'
  return 'none'
}
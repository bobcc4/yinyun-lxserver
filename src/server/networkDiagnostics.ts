export interface NetworkFailureContext {
  source?: string
  quality?: string
  host?: string
  [key: string]: unknown
}

/**
 * 诊断日志：不改播放逻辑，只把 fetch failed 底层的网络原因打出来。
 * Node 原生 fetch 的 DNS/连接/TLS 错误通常在 error.cause 里。
 */
export const logNetworkFailure = (
  scope: string,
  error: any,
  context: NetworkFailureContext = {},
): void => {
  const cause = error?.cause || {}
  const causeErrors = Array.isArray(cause?.errors)
    ? cause.errors.map((nested: any) => ({
      name: nested?.name,
      code: nested?.code,
      message: nested?.message,
      errno: nested?.errno,
      syscall: nested?.syscall,
      hostname: nested?.hostname,
    }))
    : undefined
  console.warn(`[${scope}] network failure`, {
    ...context,
    name: error?.name,
    message: error?.message,
    code: error?.code,
    errno: error?.errno,
    syscall: error?.syscall,
    causeName: cause?.name,
    causeCode: cause?.code,
    causeMessage: cause?.message,
    causeErrno: cause?.errno,
    causeSyscall: cause?.syscall,
    causeHostname: cause?.hostname,
    causeErrors,
  })
}

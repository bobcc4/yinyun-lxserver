export const withTimeout = <T>(promise: Promise<T>, timeoutMs: number): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`Timeout after ${timeoutMs}ms`)), timeoutMs)
    promise.then(
      value => {
        if (timer) clearTimeout(timer)
        resolve(value)
      },
      error => {
        if (timer) clearTimeout(timer)
        reject(error)
      },
    )
  })
}

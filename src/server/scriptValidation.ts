const NON_TEXT_CONTENT_TYPE_RE = /^(?:audio|video|image)\//i
const BINARY_CONTENT_TYPES = new Set(['application/octet-stream', 'application/zip', 'application/pdf'])
const BINARY_MAGIC_PREFIXES = ['fLaC', 'ID3', 'OggS', 'RIFF']

const normalizedContentType = (contentType?: string) =>
  String(contentType || '').split(';')[0].trim().toLowerCase()

const asBuffer = (raw: Buffer | string) => Buffer.isBuffer(raw) ? raw : Buffer.from(raw, 'utf-8')

const assertTextPayload = (raw: Buffer | string, contentType?: string, allowJson = false) => {
  const type = normalizedContentType(contentType)
  if (NON_TEXT_CONTENT_TYPE_RE.test(type)) {
    throw new Error(`download is media (${type}), not a text payload`)
  }
  if (type === 'text/html' || type === 'application/xhtml+xml') {
    throw new Error('download is an HTML page, not a direct text/script URL')
  }
  if (BINARY_CONTENT_TYPES.has(type)) {
    throw new Error(`download is a binary file (${type}), not text`)
  }
  if (allowJson && (type === 'application/json' || type === 'text/json')) return

  const buffer = asBuffer(raw)
  const headAscii = buffer.subarray(0, 16).toString('latin1')
  if (BINARY_MAGIC_PREFIXES.some(prefix => headAscii.startsWith(prefix))) {
    throw new Error('download contains an audio/binary file header, not a text payload')
  }
  if (buffer.subarray(0, 512).includes(0)) {
    throw new Error('download contains binary null bytes, not a valid text file')
  }
}

/**
 * Validate a downloaded custom-source script before it reaches the VM sandbox.
 * This intentionally rejects JSON, media, HTML and binary payloads.
 */
export function validateDownloadedScript(raw: Buffer | string, contentType?: string): string {
  const type = normalizedContentType(contentType)
  if (type === 'application/json' || type === 'text/json') {
    throw new Error(`download is JSON (${type}), not a JavaScript source script`)
  }
  assertTextPayload(raw, contentType)

  const text = asBuffer(raw).toString('utf-8')
  const trimmedStart = text.trimStart()
  if (/^<!doctype\s+html/i.test(trimmedStart) || /^<html[\s>]/i.test(trimmedStart)) {
    throw new Error('download is an HTML page, not a JavaScript source script')
  }
  if (/^\s*[\[{]/.test(trimmedStart)) {
    throw new Error('download is JSON, not a JavaScript source script')
  }
  return text
}

/**
 * Validate an update manifest download. JSON is allowed, but media/HTML/binary
 * payloads are still rejected before parsing.
 */
export function validateDownloadedText(raw: Buffer | string, contentType?: string): string {
  assertTextPayload(raw, contentType, true)
  const text = asBuffer(raw).toString('utf-8')
  const trimmedStart = text.trimStart()
  if (/^<!doctype\s+html/i.test(trimmedStart) || /^<html[\s>]/i.test(trimmedStart)) {
    throw new Error('download is an HTML page, not a direct update manifest')
  }
  return text
}
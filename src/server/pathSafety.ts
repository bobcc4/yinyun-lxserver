import * as fs from 'fs'
import * as path from 'path'

const isInside = (root: string, target: string): boolean => {
  const relative = path.relative(root, target)
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
}

/**
 * Resolve a relative path under a managed root. Both the lexical path and the
 * nearest existing ancestor's real path must remain inside the root. The
 * ancestor check catches symlinks/junctions even when the target does not exist
 * yet (e.g. a cache write).
 */
export const resolveContainedPath = (root: string, relativePath: string): string => {
  if (typeof relativePath !== 'string' || relativePath.includes('\0')) {
    throw new Error('Invalid managed file path')
  }

  const base = path.resolve(root)
  const target = path.resolve(base, relativePath)
  if (!isInside(base, target)) {
    throw new Error('Path traversal detected')
  }

  let ancestor = target
  while (!fs.existsSync(ancestor) && ancestor !== path.dirname(ancestor)) {
    ancestor = path.dirname(ancestor)
  }

  if (fs.existsSync(base)) {
    const realBase = fs.realpathSync(base)
    const realAncestor = fs.realpathSync(ancestor)
    if (!isInside(realBase, realAncestor)) {
      throw new Error('Path traversal detected')
    }
  }

  return target
}

export const isContainedPath = (root: string, target: string): boolean => {
  try {
    resolveContainedPath(root, target)
    return true
  } catch {
    return false
  }
}
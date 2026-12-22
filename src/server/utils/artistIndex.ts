const PY_INDEX_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'W', 'X', 'Y', 'Z']
const PY_INDEX_BOUNDS = ['吖', '八', '嚓', '哒', '妸', '发', '旮', '哈', '讥', '咔', '垃', '妈', '拏', '噢', '妑', '七', '呥', '仨', '他', '哇', '夕', '丫', '匝']
const pyCollator = typeof Intl !== 'undefined' ? new Intl.Collator('zh-Hans-CN') : null

/** 中文歌手按拼音首字母分组，英文按首字母；其他归入 #。 */
export function getArtistIndexKey(name: string): string {
  const ch = (name || '').trim().charAt(0)
  if (!ch) return '#'
  if (/[a-zA-Z]/.test(ch)) return ch.toUpperCase()
  if (!/[\u4e00-\u9fa5]/.test(ch)) return '#'
  if (pyCollator) {
    for (let index = PY_INDEX_BOUNDS.length - 1; index >= 0; index--) {
      if (pyCollator.compare(ch, PY_INDEX_BOUNDS[index]) >= 0) return PY_INDEX_LETTERS[index]
    }
  }
  return '#'
}

// Model ids as people say them, with a colour per family.

export type ModelLook = { name: string; family: string; color: string }

// Cloudscape's categorical chart palette, as CSS variables the picture defines per theme.
const FAMILY_COLOR: Record<string, string> = {
  opus: 'var(--m-opus)',
  sonnet: 'var(--m-sonnet)',
  haiku: 'var(--m-haiku)',
  fable: 'var(--m-fable)',
}

/** `claude-opus-5-5` -> Opus 5.5; `claude-sonnet-4-5-20250929` -> Sonnet 4.5; anything else as given. */
export const modelLook = (id: string | undefined): ModelLook | null => {
  if (!id) return null
  const bare = id.replace(/\[.*?\]$/, '').replace(/^(us|eu|apac|global)\.anthropic\./, '').replace(/^anthropic\//, '')
  const m = /claude-([a-z]+)-(\d+)(?:-(\d{1,2})(?!\d))?/i.exec(bare) ?? /claude-(\d+)(?:-(\d{1,2}))?-([a-z]+)/i.exec(bare)
  if (m) {
    const isNew = isNaN(Number(m[1]))
    const family = (isNew ? m[1] : m[3])!.toLowerCase()
    const major = isNew ? m[2] : m[1]
    const minor = isNew ? m[3] : m[2]
    const name = `${family[0]!.toUpperCase()}${family.slice(1)} ${major}${minor ? `.${minor}` : ''}`
    return { name, family, color: FAMILY_COLOR[family] ?? 'var(--m-other)' }
  }
  const family = Object.keys(FAMILY_COLOR).find(f => bare.toLowerCase().includes(f))
  if (family) return { name: family[0]!.toUpperCase() + family.slice(1), family, color: FAMILY_COLOR[family]! }
  return { name: bare.length > 18 ? bare.slice(0, 17) + '…' : bare, family: 'other', color: 'var(--m-other)' }
}

export const money = (usd: number | undefined) =>
  usd === undefined ? '' : usd < 0.01 ? (usd > 0 ? '<$0.01' : '$0') : usd < 10 ? `$${usd.toFixed(2)}` : `$${usd.toFixed(1)}`

import type { Picture } from './theme'

// The app leaves a wide gap between pictures, so panels that belong together
// are drawn as one picture, each nested at its height in the stack. Where the
// stack would be too long for one picture, they stay apart.

/** The longest picture the app takes, with some room to spare. */
const MOST = 120_000
/** The space between two panels: their own shadow and margin already make most of it. */
const GAP = 4

export type Part = { picture: Picture; alt: string }

/** The parts as one picture, or null where they do not fit in one. */
export const stack = (parts: Part[]): Part | null => {
  if (parts.length < 2) return parts[0] ?? null
  const length = parts.reduce((n, p) => n + p.picture.svg.length, 0)
  if (length > MOST) return null
  const width = Math.max(...parts.map(p => p.picture.width))
  let y = 0
  let body = ''
  parts.forEach((p, i) => {
    if (i) y += GAP
    body += p.picture.svg.replace(/^<svg /, `<svg x="0" y="${y}" `)
    y += p.picture.height
  })
  return {
    picture: { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${y}" viewBox="0 0 ${width} ${y}">${body}</svg>`, width, height: y },
    alt: parts.map(p => p.alt).join(' '),
  }
}

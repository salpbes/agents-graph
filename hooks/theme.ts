import { modelLook } from './models'

// The two looks the pictures come in, and the pieces both draw with.
//  comic: ink outlines, hard shadows, halftone dots, Impact headlines, Comic Sans body.
//  clean: Cloudscape's visual-refresh tokens (containers, badges, status indicators).
// Fonts are the system's: an SVG drawn as an image cannot load web fonts.

export type Picture = { svg: string; width: number; height: number }
export type Look = 'comic' | 'clean'

let look: Look = 'comic'
export const setLook = (l: Look) => {
  look = l
}
export const isComic = () => look === 'comic'

/** Which colours: the system's, or one of them whatever the system says. */
export type Tone = 'auto' | 'light' | 'dark'
let tone: Tone = 'auto'
export const setTone = (t: Tone) => {
  tone = t
}
// The dark colours sit in one media query: always on for dark, never for light.
const toned = (css: string) =>
  tone === 'auto' ? css : css.replace('(prefers-color-scheme:dark)', tone === 'dark' ? 'all' : 'not all')

/** What the pane paints behind the pictures when a tone is forced, and the text on it. */
export const backdrop = (): { bg: string; text: string; on: string } | null =>
  tone === 'auto' ? null
  : tone === 'light' ? { bg: isComic() ? '#f3efe6' : '#f6f6f9', text: '#5a5560', on: '#b8441f' }
  : { bg: isComic() ? '#17161d' : '#0f141a', text: '#b3a993', on: '#ff9a6c' }

// ---- text -----------------------------------------------------------------------

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
export const cut = (s: string, max: number) => {
  const flat = s.replace(/\s+/g, ' ').trim()
  return max < 2 ? '' : flat.length > max ? flat.slice(0, max - 1).trimEnd() + '…' : flat
}
export const CHAR = 6.6
// Comic Sans runs wider than Open Sans: every width estimate grows with it.
const scale = () => (isComic() ? 1.12 : 1)
export const fit = (s: string, px: number, char = CHAR) => cut(s, Math.floor(px / (char * scale())))
export const wrap = (s: string, px: number, lines = 2, char = CHAR): string[] => {
  const max = Math.max(4, Math.floor(px / (char * scale())))
  const words = s.replace(/\s+/g, ' ').trim().split(' ')
  const out: string[] = []
  let cur = ''
  for (const w of words) {
    if (!cur) cur = w
    else if ((cur + ' ' + w).length <= max) cur += ' ' + w
    else {
      out.push(cur)
      cur = w
    }
  }
  if (cur) out.push(cur)
  if (out.length > lines) {
    const kept = out.slice(0, lines)
    kept[lines - 1] = cut(out.slice(lines - 1).join(' '), max)
    return kept
  }
  return out.map(l => cut(l, max))
}
/** Headlines shout in comic. */
export const shout = (s: string) => (isComic() ? s.toUpperCase() : s)

// ---- stylesheets ----------------------------------------------------------------

const CLEAN = `<style>
:root{--bg:#ffffff;--paper:#ffffff;--div:#c6c6cd;--div2:#ebebf0;--body:#0f141a;--sec:#424650;--head:#0f141a;--label:#0f141a;--counter:#656871;--inactive:#656871;--input:#8c8c94;
--ok:#00802f;--err:#db0000;--warn:#855900;--info:#006ce0;--track:#ebebf0;--bar:#006ce0;--badge-text:#f9f9fa;--badge-grey:#424650;--ink:#424650;--yellow:#fbd332;--bubble:#f6f6f9;
--m-opus:#8456ce;--m-sonnet:#688ae8;--m-haiku:#2ea597;--m-fable:#c33d69;--m-other:#424650}
@media (prefers-color-scheme:dark){:root{--bg:#161d26;--paper:#161d26;--div:#424650;--div2:#232b37;--body:#c6c6cd;--sec:#c6c6cd;--head:#ebebf0;--label:#dedee3;--counter:#a4a4ad;--inactive:#a4a4ad;--input:#656871;
--ok:#2bb534;--err:#ff7a7a;--warn:#fbd332;--info:#42b4ff;--track:#333843;--bar:#42b4ff;--badge-grey:#656871;--ink:#a4a4ad;--bubble:#1b232d;
--m-opus:#b088f5;--m-sonnet:#486de8;--m-haiku:#018977;--m-fable:#e07f9d;--m-other:#656871}}
text{font-family:"Open Sans","Helvetica Neue",Roboto,"Segoe UI",Arial,sans-serif;fill:var(--body);font-size:12.5px}
.h{font-size:15px;font-weight:700;fill:var(--head)}.h4{font-size:13px;font-weight:700;fill:var(--head)}
.cnt{fill:var(--counter);font-weight:400}.sec{fill:var(--sec)}.sm{font-size:11.5px}.lab{font-weight:700;fill:var(--label);font-size:11.5px}
.ina{fill:var(--inactive)}.b{font-weight:700}.end{text-anchor:end}.num{font-variant-numeric:tabular-nums}
.box{fill:var(--bg);stroke:var(--div2);stroke-width:1}.card{fill:var(--bg);stroke:var(--div);stroke-width:1;stroke-opacity:.55}
.line{stroke:var(--div2);stroke-width:1}.conn{stroke:var(--div);stroke-width:1.5;fill:none}
.badge{font-size:10.5px;font-weight:700;fill:var(--badge-text)}.bubble{fill:var(--bubble);stroke:none}
.tok{fill:var(--bg);stroke:var(--input);stroke-width:1}.tok.on{stroke:var(--info)}.tok.x{stroke:var(--err)}
.spark{fill:none;stroke-width:1.5;stroke-linejoin:round;stroke-linecap:round}
</style>`

const COMIC = `<style>
:root{--bg:#fffdf6;--paper:#fffdf6;--ink:#1b1b1f;--shadow:#1b1b1f;--div:#1b1b1f;--div2:#1b1b1f;--body:#1b1b1f;--sec:#4a4550;--head:#1b1b1f;--label:#1b1b1f;--counter:#6a6470;--inactive:#8a8590;--input:#1b1b1f;
--ok:#1fa855;--err:#e8402f;--warn:#e89a00;--info:#2f7ee6;--yellow:#ffd23f;--track:#efe9da;--bar:#2f7ee6;--badge-text:#ffffff;--badge-grey:#55505c;--bubble:#ffffff;--dots:#1b1b1f;
--m-opus:#9b5de5;--m-sonnet:#3a86ff;--m-haiku:#06b98a;--m-fable:#ff5d8f;--m-other:#7d8597}
@media (prefers-color-scheme:dark){:root{--bg:#22202c;--paper:#22202c;--ink:#f3ead6;--shadow:#000000;--div:#f3ead6;--div2:#f3ead6;--body:#f3ead6;--sec:#d4cab6;--head:#fff7e2;--label:#fff7e2;--counter:#b3a993;--inactive:#9a927f;--input:#f3ead6;
--ok:#3ddc84;--err:#ff6b5b;--warn:#ffc233;--info:#5aa2ff;--yellow:#ffd23f;--track:#3a3646;--bar:#5aa2ff;--badge-grey:#6d6778;--bubble:#2e2b3b;--dots:#fff7e2;
--m-opus:#b388ff;--m-sonnet:#5c9dff;--m-haiku:#2bd9a8;--m-fable:#ff7aa8;--m-other:#8d99ae}}
text{font-family:"Comic Neue","Comic Sans MS","Chalkboard SE","Segoe Print",cursive;fill:var(--body);font-size:12.5px}
.h{font-family:Bangers,Impact,Haettenschweiler,"Arial Narrow Bold","Arial Black",sans-serif;font-size:19px;letter-spacing:.04em;fill:var(--head)}
.h4{font-family:Bangers,Impact,Haettenschweiler,"Arial Narrow Bold","Arial Black",sans-serif;font-size:15px;letter-spacing:.05em;fill:var(--head)}
.cnt{fill:var(--counter);font-family:"Comic Neue","Comic Sans MS",cursive;font-size:12px;letter-spacing:0}
.sec{fill:var(--sec)}.sm{font-size:11.5px}.lab{font-weight:700;fill:var(--label);font-size:11.5px}
.ina{fill:var(--inactive)}.b{font-weight:700}.end{text-anchor:end}.num{font-variant-numeric:tabular-nums}
.box{fill:var(--paper);stroke:var(--ink);stroke-width:2.5}.card{fill:var(--paper);stroke:var(--ink);stroke-width:2}
.line{stroke:var(--ink);stroke-width:1.2;stroke-dasharray:2 4;stroke-linecap:round;opacity:.45}.conn{stroke:var(--ink);stroke-width:2.5;fill:none;stroke-linecap:round}
.badge{font-family:Impact,Haettenschweiler,"Arial Black",sans-serif;font-size:11.5px;letter-spacing:.05em;fill:var(--badge-text)}
.bubble{fill:var(--bubble);stroke:var(--ink);stroke-width:1.8}
.tok{fill:var(--paper);stroke:var(--ink);stroke-width:1.8}.tok.on{fill:var(--yellow)}.tok.x{stroke:var(--err)}
.spark{fill:none;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.burst{fill:var(--yellow);stroke:var(--ink);stroke-width:2;stroke-linejoin:round}
.sfx{font-family:Bangers,Impact,Haettenschweiler,"Arial Black",sans-serif;font-size:13px;letter-spacing:.06em;fill:#1b1b1f}
</style>`

const COMIC_DEFS = `<defs>
<pattern id="dots" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="3.5" cy="3.5" r="1.1" style="fill:var(--dots)" fill-opacity=".09"/></pattern>
<pattern id="stripes" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="5" height="10" fill="#fff" fill-opacity=".28"/><animateTransform attributeName="patternTransform" type="translate" additive="sum" from="0 0" to="10 0" dur="0.8s" repeatCount="indefinite"/></pattern>
</defs>`

export const svg = (w: number, h: number, body: string): Picture => ({
  svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${toned(isComic() ? COMIC + COMIC_DEFS : CLEAN)}${body}</svg>`,
  width: w,
  height: h,
})

/** Room a panel's hard shadow needs below and to the right. */
export const SHADOW = () => (isComic() ? 4 : 0)

/** A container: comic gets a hard offset shadow and, with `dots`, a halftone. */
export const panel = (x: number, y: number, w: number, h: number, rx = 16, cls = 'box', dots = false) => {
  if (!isComic()) return `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`
  const r = Math.min(rx, 12)
  return (
    `<rect x="${x + 4}" y="${y + 4}" width="${w}" height="${h}" rx="${r}" style="fill:var(--shadow)"/>` +
    `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>` +
    (dots ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="url(#dots)"/>` : '')
  )
}

/** A progress bar; comic bars are thick, outlined, and their stripes march while `moving`. */
export const progressBar = (x: number, y: number, w: number, share: number, fill = 'var(--bar)', moving = false) => {
  const len = Math.max(share > 0 ? 6 : 0, w * Math.min(1, share))
  if (!isComic()) {
    return `<rect x="${x}" y="${y}" width="${w}" height="4" rx="2" fill="var(--track)"/><rect x="${x}" y="${y}" width="${len.toFixed(1)}" height="4" rx="2" fill="${fill}"/>`
  }
  return (
    `<rect x="${x}" y="${y - 2}" width="${w}" height="9" rx="4.5" fill="var(--track)" stroke="var(--ink)" stroke-width="1.8"/>` +
    (len ? `<rect x="${x}" y="${y - 2}" width="${len.toFixed(1)}" height="9" rx="4.5" fill="${fill}" stroke="var(--ink)" stroke-width="1.8"/>` : '') +
    (len && moving ? `<rect x="${x + 1}" y="${y - 1}" width="${Math.max(0, len - 2).toFixed(1)}" height="7" rx="3.5" fill="url(#stripes)"/>` : '')
  )
}

/** A badge: Cloudscape's flat label, or a comic sticker, outlined and a little tilted. */
export const badge = (label: string, fill: string, x: number, y: number, align: 'start' | 'end' = 'start') => {
  const text = shout(label)
  const w = text.length * (isComic() ? 6.6 : 6.3) + 14
  const left = align === 'end' ? x - w : x
  if (!isComic()) {
    return { w, out: `<rect x="${left}" y="${y}" width="${w}" height="18" rx="4" fill="${fill}"/><text x="${left + 7}" y="${y + 12.6}" class="badge">${esc(text)}</text>` }
  }
  const cx = left + w / 2
  return {
    w,
    out: `<g transform="rotate(-2 ${cx} ${y + 9})"><rect x="${left + 2}" y="${y + 2}" width="${w}" height="18" rx="3" style="fill:var(--shadow)"/>` +
      `<rect x="${left}" y="${y}" width="${w}" height="18" rx="3" fill="${fill}" stroke="var(--ink)" stroke-width="1.8"/>` +
      `<text x="${left + 7}" y="${y + 13.4}" class="badge">${esc(text)}</text></g>`,
  }
}
export const modelBadge = (id: string | undefined, x: number, y: number, align: 'start' | 'end' = 'start') => {
  const look = modelLook(id)
  return look ? badge(look.name, look.color, x, y, align) : { w: 0, out: '' }
}

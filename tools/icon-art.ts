/** The icon as code, so every size can be cut from the same drawing. `box` is the part of the drawing to show. */
export function iconArt(box: [number, number, number, number], px: number, opt: { radius?: number; river?: boolean } = {}): string {
  const river = 'M352-400V-40C352 90 150 130 150 256S352 420 352 560V900';
  const line = (d: string, color: string, w: number, more = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" ${more}/>`;
  let stripes = '';
  for (let i = -12; i < 14; i++) stripes += `<path d="M${i * 100 - 300} 900L${i * 100 + 1000} -400"/>`;
  let dots = '';
  for (let y = -400; y < 900; y += 58) for (let x = 380 + ((y / 58) % 2 ? 29 : 0); x < 900; x += 58) dots += `<circle cx="${x}" cy="${y}" r="12"/>`;
  const [x, y, w, h] = box;
  const r = ((opt.radius ?? 0) * w) / 512;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="${box.join(' ')}"><defs><clipPath id="r"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/></clipPath><clipPath id="l"><path d="M352-400V-40C352 90 150 130 150 256S352 420 352 560V900H-600V-400Z"/></clipPath></defs>
<g clip-path="url(#r)"><rect x="-600" y="-400" width="1600" height="1400" fill="#1f8a4c"/><g fill="#6cc04f">${dots}</g>
<g clip-path="url(#l)"><rect x="-600" y="-400" width="1600" height="1400" fill="#d8232f"/><g stroke="#a01420" stroke-width="24">${stripes}</g></g>
${line(river, '#ecd6a6', 142)}${line(river, '#1b1730', 118)}${line(river, '#1f63a8', 98)}
${line('M330-400V-40C330 80 126 130 126 256S330 430 330 560V900', '#a9d6f5', 10, 'stroke-dasharray="44 74"')}${line('M374-400V-40C374 100 174 136 174 256S374 410 374 560V900', '#a9d6f5', 10, 'stroke-dasharray="30 92" stroke-dashoffset="40"')}
<circle cx="365" cy="300" r="118" fill="#1f8a4c" opacity="0"/>
<g stroke="#1b1730" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"><path d="M294 258H438L432 344H300Z" fill="#f6dfae"/><path d="M350 284h36v60h-36z" fill="#7a3b22" stroke-width="10"/><path d="M318 176H412L472 264H258Z" fill="#ffcf3f"/><path d="M340 186L312 254M365 186V254M390 186L418 254" stroke="#fff7e2" stroke-width="7"/><path d="M318 176H412" stroke-width="18"/></g></g></svg>`;
}

/** Whole icon; round-safe crop for Android; the crop used by the adaptive icon layer. */
export const FULL: [number, number, number, number] = [0, 0, 512, 512];
export const ROUND: [number, number, number, number] = [18, -16, 544, 544];
export const ADAPTIVE: [number, number, number, number] = [-22, -56, 624, 624];

/** The picture behind the name: one red bank that breaks, one green bank that grows, the river between them. */
export const LOGO_RIVER = 'M392 -30 C392 40 330 62 250 74 S96 96 74 140 S40 210 8 262';

export function logoArt(): string {
  let stripes = '';
  for (let i = -6; i < 22; i++) stripes += `<path d="M${i * 24} 250L${i * 24 + 260} -10"/>`;
  let dots = '';
  for (let j = 0; j < 10; j++) for (let i = 0; i < 18; i++) dots += `<circle cx="${i * 24 + (j % 2) * 12}" cy="${j * 24 + 8}" r="3.4"/>`;
  return `<svg class="logoart" viewBox="0 0 390 230" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs><clipPath id="lb"><path d="M392 -30 C392 40 330 62 250 74 S96 96 74 140 S40 210 8 262 L-40 262 L-40 -40 L392 -40Z"/></clipPath></defs>
<rect x="-10" y="-10" width="420" height="260" fill="#1f8a4c"/><g fill="#6cc04f">${dots}</g>
<g clip-path="url(#lb)"><rect x="-10" y="-10" width="420" height="260" fill="#d8232f"/><g stroke="#a91524" stroke-width="7">${stripes}</g></g>
<g fill="none" stroke-linecap="round"><path d="${LOGO_RIVER}" stroke="#ecd6a6" stroke-width="56"/><path d="${LOGO_RIVER}" stroke="#1b1730" stroke-width="47"/><path d="${LOGO_RIVER}" stroke="#1f63a8" stroke-width="40"/>
<path class="wave" d="${LOGO_RIVER}" stroke="#a9d6f5" stroke-width="3.500" stroke-dasharray="14 26" transform="translate(-7 -7)"/><path class="wave" d="${LOGO_RIVER}" stroke="#a9d6f5" stroke-width="3.500" stroke-dasharray="10 32" transform="translate(7 8)"/></g></svg>`;
}

type Child = Node | string | null | undefined | false;

/** Tiny element builder. Text always goes in as text, never as markup. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Record<string, unknown> = {}, ...kids: Child[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = String(v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'style') e.setAttribute('style', String(v));
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c) e.append(c);
  return e;
}

/** Icons, drawn on a 24 by 24 grid with one stroke style. */
const PATHS = {
  pause: '<path d="M8 5v14M16 5v14"/>',
  back: '<path d="M14 5l-7 7 7 7M7.5 12H20"/>',
  undo: '<path d="M9 5L4.5 9.5 9 14M5 9.500h8.500a5 5 0 0 1 0 10H9"/>',
  gear: '<circle cx="12" cy="12" r="3.200"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M5.600 18.400l2.200-2.200M16.200 7.800l2.200-2.200"/>',
  star: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1.100 5.900L12 16.800l-5.300 2.900 1.100-5.900L3.500 9.700l5.900-.8z"/>',
  award: '<circle cx="12" cy="9" r="5.500"/><path d="M8.500 13.500L7 21l5-2.800L17 21l-1.500-7.500"/>',
  chart: '<path d="M4 20h16M7 20v-6M12 20V6M17 20v-9"/>',
  help: '<path d="M8.500 9a3.500 3.500 0 1 1 5 3.200c-1 .5-1.500 1.100-1.500 2.300M12 18.300v.2"/>',
  lock: '<path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>',
  rice: '<path d="M12 21c0-6 .5-9 3.500-14M15.500 7c-.3-2 .6-3.300 2-4 .7 1.600.2 3.300-2 4zM14 11c1.400-1.500 3-1.700 4.500-1-.7 1.700-2.300 2.200-4.500 1zM13 15c1.500-1.400 3.200-1.500 4.600-.6-.9 1.600-2.500 1.900-4.600.6zM13.500 11.500c-.3-2-1.600-3.100-3.200-3.200-.1 1.800 1 3 3.200 3.200zM12.500 15.500c-.5-1.900-1.900-2.900-3.600-2.800 0 1.800 1.300 2.900 3.600 2.800z"/>',
  hand: '<path d="M7 12V6.500a1.500 1.500 0 0 1 3 0V11M10 10.500v-6a1.500 1.500 0 0 1 3 0V11M13 10.500V6a1.500 1.500 0 0 1 3 0v6M16 11a1.500 1.500 0 0 1 3 0v3.500c0 4-2.500 6.500-6 6.500s-5-1.500-6.500-4.500L4.500 13c-.5-1.200 1-2 2-1l1.500 2"/>',
  lantern: '<path d="M9 5a3 3 0 0 1 6 0M8 7h8M8.500 7L7 17h10L15.500 7M6.500 17h11v3h-11zM12 10.500c1.500 1.700 1.500 3.500 0 4.300-1.500-.8-1.500-2.600 0-4.300z"/>',
  cloud: '<path d="M7 15a4 4 0 0 1 .5-8 5 5 0 0 1 9.500 1.300A3.500 3.500 0 0 1 17 15zM8.500 18l-.8 2.500M12.500 18l-.8 2.500M16.500 18l-.8 2.500"/>',
  bulb: '<path d="M9 17.500h6M10 20.500h4M12 3.500a5.500 5.500 0 0 0-3.300 9.900c.8.700 1.300 1.600 1.300 2.600h4c0-1 .5-1.900 1.300-2.600A5.500 5.500 0 0 0 12 3.500z"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M5.600 18.400l1.800-1.800M16.600 7.400l1.800-1.800"/>',
  loop: '<path d="M12 12c-2-3-3.500-4-5.300-4a4 4 0 0 0 0 8c1.800 0 3.300-1 5.300-4 2-3 3.500-4 5.300-4a4 4 0 0 1 0 8c-1.800 0-3.300-1-5.300-4z"/>',
  map: '<path d="M8 3c0 5 8 4 8 9s-8 4-8 9"/><circle cx="17.500" cy="5.500" r="1.800"/><circle cx="6" cy="13" r="1.800"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
} as const;
export type IconName = keyof typeof PATHS;

export function icon(name: IconName, cls = ''): SVGSVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'i ' + cls);
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = PATHS[name];
  return s;
}

export function button(cls: string, onTap: () => void, ...kids: Child[]): HTMLButtonElement {
  return el('button', { class: cls, type: 'button', onclick: onTap }, ...kids);
}

export function starRow(st: readonly boolean[], cls = ''): HTMLElement {
  const n = st.filter(Boolean).length;
  const row = el('span', { class: 'stars ' + cls, role: 'img', 'aria-label': `${n}/3` });
  for (const on of st) row.append(icon('star', on ? 'on' : 'off'));
  return row;
}

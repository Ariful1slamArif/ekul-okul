import { NAMES_EN, en } from './en.ts';
import type { Key } from './en.ts';
import { NAMES_BN, bn } from './bn.ts';

export type Lang = 'en' | 'bn';
export type { Key };
let lang: Lang = 'en';

export const getLang = (): Lang => lang;
export function setLang(l: Lang): void {
  lang = l;
  document.documentElement.lang = l;
}

const DIGITS = '০১২৩৪৫৬৭৮৯';
/** Numbers in the digits of the current language. */
export function num(n: number | string): string {
  const s = String(n);
  return lang === 'bn' ? s.replace(/[0-9]/g, (d) => DIGITS[Number(d)]!) : s;
}

export function t(key: Key, vars: Record<string, string | number> = {}): string {
  const raw: string = (lang === 'bn' ? bn : en)[key];
  return raw.replace(/\{(\w+)\}/g, (_, k: string) => num(vars[k] ?? ''));
}

/** Picks the singular key when n is 1. */
export const tn = (one: Key, many: Key, n: number, vars: Record<string, string | number> = {}): string =>
  t(n === 1 ? one : many, { n, ...vars });

/** Bangla names are stored in the form that takes the ending "র", because they are only used as owners. */
export function personName(id: number): string {
  const list = lang === 'bn' ? NAMES_BN : NAMES_EN;
  return list[id % list.length]!;
}

import './style.css';
import { Kit, Sounds, musicStep } from './audio.ts';
import { setLang, t } from './i18n/index.ts';
import type { Lang } from './i18n/index.ts';
import { bindNativeEvents, isNative, makeBuzzer, nativeMirror, readNativeSave } from './platform.ts';
import { SaveFile, freshSave, webStore } from './save.ts';
import { App } from './ui/app.ts';
import { el } from './ui/dom.ts';

// older web views do not have rounded rectangles on canvas
if (!('roundRect' in CanvasRenderingContext2D.prototype)) {
  (CanvasRenderingContext2D.prototype as { roundRect: unknown }).roundRect = function (this: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
  };
}

const root = document.getElementById('app')!;

function firstLang(): Lang {
  return (navigator.languages ?? [navigator.language]).some((l) => l?.toLowerCase().startsWith('bn')) ? 'bn' : 'en';
}

function showError(): void {
  if (document.querySelector('.fatal')) return;
  document.body.append(el('div', { class: 'veil fatal' }, el('div', { class: 'box', role: 'alertdialog', 'aria-label': t('err.title') },
    el('h2', {}, t('err.title')), el('p', {}, t('err.text')),
    el('button', { class: 'btn main', type: 'button', onclick: () => location.reload() }, el('b', {}, t('err.reload'))))));
}

async function boot(): Promise<void> {
  setLang(firstLang());
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const save = new SaveFile(webStore(), await readNativeSave(), () => freshSave(firstLang(), calm));
  save.mirror = await nativeMirror();
  setLang(save.data.settings.lang);

  const sample = save.data.settings.lang === 'bn' ? 'এ কূল' : 'Ekul';
  await Promise.race([
    Promise.all([document.fonts.load('700 24px Atma', sample), document.fonts.load('400 16px "Hind Siliguri"', sample)]),
    new Promise((r) => setTimeout(r, 2500)), // a slow font never blocks the game
  ]).catch(() => undefined);

  const sounds = new Sounds();
  sounds.buzzer = await makeBuzzer();
  const app = new App(root, save, sounds);

  const unlock = () => sounds.unlock();
  // iPhones allow sound when the finger lifts, not when it touches
  for (const e of ['pointerdown', 'pointerup', 'click']) window.addEventListener(e, unlock, { passive: true, capture: true });
  window.addEventListener('keydown', unlock);

  const vis = () => (document.hidden ? app.sleep() : app.wake());
  document.addEventListener('visibilitychange', vis);
  window.addEventListener('pagehide', () => app.sleep());
  app.exitApp = await bindNativeEvents({ back: () => app.back(), pause: () => app.sleep(), resume: () => app.wake() });

  app.showMenu();
  document.getElementById('splash')?.remove();
  if (save.note === 'recovered') app.toast(t('save.recovered'));
  if (save.note === 'lost') app.toast(t('save.lost'));
  if (save.note === 'memory') app.toast(t('save.memory'));

  if (import.meta.env.VITE_TEST_HOOK === '1') Object.assign(window, { __app: app, __audio: { Kit, musicStep } });

  const canCache = import.meta.env.PROD && import.meta.env.VITE_SINGLE !== '1' && !isNative() && 'serviceWorker' in navigator;
  if (canCache) navigator.serviceWorker.register('sw.js').catch(() => undefined);
}

window.addEventListener('error', showError);
window.addEventListener('unhandledrejection', showError);
boot().catch(showError);

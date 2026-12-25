import { AWARDS, newAwards, totalStars } from '../core/awards.ts';
import type { AwardId, Moment } from '../core/awards.ts';
import { bankPlans, carryHouses } from '../core/bot.ts';
import { CHAPTERS, LEVELS, WINS_TO_OPEN, levelById, levelOpen, levelsOf, nextLevel, riverOpen } from '../core/campaign.ts';
import { dailySeed, dayKey, runOver, startRun } from '../core/endless.ts';
import type { BoonId, Run } from '../core/endless.ts';
import type { LevelDef, LoseReason } from '../core/level.ts';
import { flood, housesLeft } from '../core/rules.ts';
import type { State } from '../core/rules.ts';
import type { Sounds } from '../audio.ts';
import { getLang, num, setLang, t, tn } from '../i18n/index.ts';
import type { Key } from '../i18n/index.ts';
import type { SaveFile } from '../save.ts';
import { BoardView } from '../view/board.ts';
import { PALETTES } from '../view/palette.ts';
import { iconUrl } from '../view/sprites.ts';
import type { IconId } from '../view/sprites.ts';
import { button, el, icon, starRow } from './dom.ts';
import type { IconName } from './dom.ts';
import { logoArt } from './logo.ts';
import { Play, goalNotes, goalText, newLevel, starText } from './play.ts';
import type { Session } from './play.ts';

export const VERSION = '1.0.0';
type Screen = 'menu' | 'map' | 'play';

const BOON_ART: Record<BoonId, IconId> = {
  hands: 'hand', bamboo: 'bamboo', roots: 'grass', fish: 'fish', carry: 'house', reach: 'bamboo', boats: 'boat', silt: 'grass', spade: 'dig', lantern: 'lantern',
};

export class App {
  readonly save: SaveFile;
  readonly sounds: Sounds;
  private root: HTMLElement;
  private screen: Screen = 'menu';
  private play: Play | null = null;
  private poster: BoardView | null = null;
  private posterTimer: ReturnType<typeof setTimeout> | undefined;
  private dialogs: { node: HTMLElement; back: HTMLElement | null; close: () => void; sticky: boolean }[] = [];
  private toasts: HTMLElement;
  /** closes the app on Android; does nothing on the web */
  exitApp: (() => void) | null = null;

  constructor(root: HTMLElement, save: SaveFile, sounds: Sounds) {
    this.root = root;
    this.save = save;
    this.sounds = sounds;
    this.toasts = el('div', { class: 'toasts', 'aria-live': 'polite' });
    document.body.append(this.toasts);
    this.applySettings();
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.dialogs.length) {
        e.preventDefault();
        e.stopPropagation();
        this.closeTop();
      }
    }, true);
  }

  get dialogOpen(): boolean { return this.dialogs.length > 0; }
  get playing(): Play | null { return this.play; }

  applySettings(): void {
    const s = this.save.data.settings;
    setLang(s.lang);
    this.sounds.setVolume(s.music, s.sound);
    this.sounds.buzzOn = s.buzz;
    document.documentElement.classList.toggle('calm', s.calm);
    this.play?.setCalm(s.calm);
    if (this.poster) this.poster.calm = s.calm;
  }

  // ------------------------------------------------------------ screens

  private swap(node: HTMLElement, screen: Screen): void {
    clearTimeout(this.posterTimer);
    this.poster?.destroy();
    this.poster = null;
    if (screen !== 'play') {
      this.play?.destroy();
      this.play = null;
    }
    while (this.dialogs.length) this.dialogs.at(-1)!.close();
    this.screen = screen;
    node.classList.add('enter');
    this.root.replaceChildren(node);
  }

  showMenu(): void {
    const d = this.save.data;
    const cur = d.current && levelById(d.current.id) ? d.current : null;
    const target = cur ? levelById(cur.id)! : nextLevel(d);
    const fresh = Object.keys(d.levels).length === 0 && !cur;
    const art = el('div', { class: 'logo' });
    art.innerHTML = logoArt();
    const [w1, w2] = getLang() === 'bn' ? ['এ কূল', 'ও কূল'] : ['Ekul', 'Okul'];
    art.append(
      el('h1', { 'aria-label': t('app.name') }, el('span', { class: 'w1', 'data-t': w1 }, w1!), el('span', { class: 'w2', 'data-t': w2 }, w2!)),
      el('p', { 'data-t': t('app.sub') }, t('app.sub')),
    );
    const scene = el('div', { class: 'scene' });
    const go = button('btn main', () => (cur ? this.resumeLevel() : target ? this.startLevel(target) : this.showMap()),
      el('b', {}, t(fresh ? 'menu.start' : 'menu.continue')),
      target && !fresh ? el('small', {}, `${num(target.id)}  ${t(target.id as Key)}`) : '');
    const nav = (key: Key, ic: IconName, fn: () => void) => button('btn', () => { this.sounds.play('tap'); fn(); }, icon(ic), el('span', {}, t(key)));
    const small = (key: Key, ic: IconName, fn: () => void) => button('link', () => { this.sounds.play('tap'); fn(); }, icon(ic), el('span', {}, t(key)));
    const node = el('main', { class: 'menu' }, art, scene,
      el('div', { class: 'sheet' }, go,
        el('div', { class: 'row3' }, nav('menu.rivers', 'map', () => this.showMap()), nav('menu.endless', 'loop', () => this.openRunIntro('endless')), nav('menu.daily', 'sun', () => this.openRunIntro('daily'))),
        el('div', { class: 'row4' }, small('menu.awards', 'award', () => this.openAwards()), small('menu.stats', 'chart', () => this.openStats()), small('menu.help', 'help', () => this.openHelp()), small('menu.settings', 'gear', () => this.openSettings()))));
    this.swap(node, 'menu');
    document.documentElement.style.setProperty('--page', PALETTES[(target?.chapter ?? 1) - 1]!.page);
    this.startPoster(scene, target?.chapter ?? 1);
    this.sounds.startMusic(target?.chapter ?? 1);
  }

  /** A river that plays itself behind the menu. */
  private startPoster(scene: HTMLElement, chapter: number): void {
    const view = new BoardView(scene, { poster: true });
    this.poster = view;
    view.calm = this.save.data.settings.calm;
    let run = startRun('endless', Math.floor(Math.random() * 1e9));
    view.setState(run.state, false);
    view.setPalette(chapter);
    view.layout();
    view.start();
    const next = () => {
      this.posterTimer = setTimeout(() => {
        if (this.poster !== view || document.hidden || this.dialogOpen || view.calm) return next();
        const plan = carryHouses(bankPlans(run.state, 6).at(-1)!, 1).at(-1)!;
        view.setState(plan.state);
        this.posterTimer = setTimeout(() => {
          if (this.poster !== view) return;
          const f = flood(plan.state);
          void view.playFlood(f.state, f.report).then(() => {
            run = { ...run, state: f.state };
            if (runOver(run) !== 'on' || run.state.year > 12) {
              run = startRun('endless', Math.floor(Math.random() * 1e9));
              if (this.poster === view) view.setState(run.state, false);
            }
            next();
          });
        }, 900);
      }, 2600);
    };
    next();
  }

  showMap(focus?: number): void {
    const d = this.save.data;
    const list = el('div', { class: 'rivers' });
    for (const c of CHAPTERS) {
      const pal = PALETTES[c - 1]!;
      const open = riverOpen(d, c);
      const got = levelsOf(c).reduce((n, l) => n + (d.levels[l.id]?.stars.filter(Boolean).length ?? 0), 0);
      const card = el('section', {
        class: 'river' + (open ? '' : ' shut'), id: 'river-' + c,
        style: `--a:${pal.crops[1]};--b:${pal.crops[0]};--w:${pal.water};--wl:${pal.waterLine};--f:${pal.frame};--m:${pal.frameMark}`,
      });
      card.append(el('div', { class: 'rhead' },
        el('h2', {}, t(`river.${c}` as Key)),
        el('span', { class: 'got' }, icon('star', 'on'), `${num(got)}/${num(18)}`),
        el('p', {}, open ? t(`river.${c}.about` as Key) : t('river.locked', { n: WINS_TO_OPEN, river: t(`river.${c - 1}` as Key) }))));
      const path = el('div', { class: 'path' });
      path.innerHTML = '<svg viewBox="0 0 360 96" preserveAspectRatio="none" aria-hidden="true"><path class="o" d="M-10 30C40 30 45 66 90 66S140 30 180 30 225 66 270 66 320 30 370 30"/><path class="w" d="M-10 30C40 30 45 66 90 66S140 30 180 30 225 66 270 66 320 30 370 30"/><path class="l" d="M-10 30C40 30 45 66 90 66S140 30 180 30 225 66 270 66 320 30 370 30"/></svg>';
      levelsOf(c).forEach((l, i) => {
        const can = levelOpen(d, l.id);
        const rec = d.levels[l.id];
        const b = button('node' + (rec?.wins ? ' won' : can ? ' new' : ''), () => { this.sounds.play('tap'); this.openLevelCard(l); },
          can ? el('b', {}, num(i + 1)) : icon('lock'), rec ? starRow(rec.stars) : '');
        b.setAttribute('aria-label', `${num(l.id)} ${t(l.id as Key)}`);
        b.disabled = !can;
        path.append(b);
      });
      card.append(path);
      list.append(card);
    }
    const node = el('main', { class: 'map' },
      el('header', { class: 'bar' }, button('round', () => { this.sounds.play('tap'); this.showMenu(); }, icon('back'), el('span', { class: 'sr' }, t('common.back'))),
        el('h1', {}, t('menu.rivers')), el('span', { class: 'got' }, icon('star', 'on'), `${num(totalStars(d))}/${num(LEVELS.length * 3)}`)),
      list);
    this.swap(node, 'map');
    document.documentElement.style.setProperty('--page', '#1b1730');
    const at = focus ?? nextLevel(d)?.chapter ?? 1;
    if (at > 1) node.querySelector('#river-' + at)?.scrollIntoView({ block: 'center' });
  }

  private openPlay(session: Session): void {
    this.play?.destroy();
    this.play = new Play(this, session);
    this.swap(this.play.root, 'play');
    this.play.view.layout();
    this.sounds.startMusic(this.play.chapter);
  }

  startLevel(def: LevelDef): void {
    this.sounds.play('tap');
    this.openPlay(newLevel(def));
    this.play!.remember();
  }

  resumeLevel(): void {
    const cur = this.save.data.current;
    const def = cur && levelById(cur.id);
    if (!cur || !def) return this.showMap();
    this.sounds.play('tap');
    this.openPlay({ kind: 'level', def, states: cur.states.slice(), bambooUsed: cur.bambooUsed });
  }

  startEndless(resume: boolean): void {
    const slot = this.save.data.endless;
    const run = resume && slot.run ? slot.run : startRun('endless', (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
    slot.run = run;
    this.save.flush();
    this.openPlay({ kind: 'run', run });
  }

  startDaily(resume: boolean): void {
    const slot = this.save.data.daily;
    const day = dayKey(new Date());
    if (slot.day !== day) {
      slot.day = day;
      slot.today = 0;
      slot.days += 1;
      slot.run = null;
    }
    const run = resume && slot.run ? slot.run : startRun('daily', dailySeed(day));
    slot.run = run;
    for (const a of this.grant({})) this.toastAward(a);
    this.save.flush();
    this.openPlay({ kind: 'run', run });
  }

  // ------------------------------------------------------------ dialogs

  private dialog(cls: string, label: string, body: (Node | string)[], opt: { sticky?: boolean; onClose?: () => void } = {}): () => void {
    const box = el('div', { class: 'box ' + cls, role: 'dialog', 'aria-modal': 'true', 'aria-label': label, tabindex: '-1' }, ...body);
    const node = el('div', { class: 'veil' }, box);
    const back = document.activeElement as HTMLElement | null;
    let done = false;
    const close = () => {
      if (done) return;
      done = true;
      this.dialogs = this.dialogs.filter((d) => d.node !== node);
      node.remove();
      opt.onClose?.();
      if (back?.isConnected) back.focus({ preventScroll: true });
    };
    if (!opt.sticky) node.addEventListener('pointerdown', (e) => { if (e.target === node) close(); });
    node.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const f = [...box.querySelectorAll<HTMLElement>('button:not(:disabled),input,a[href]')];
      if (!f.length) return;
      const first = f[0]!;
      const last = f.at(-1)!;
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    this.dialogs.push({ node, back, close, sticky: !!opt.sticky });
    document.body.append(node);
    box.focus({ preventScroll: true });
    return close;
  }

  private closeTop(): void {
    const d = this.dialogs.at(-1);
    if (d && !d.sticky) d.close();
  }

  /** The Android back button, and the back gesture. */
  back(): void {
    if (this.dialogs.length) {
      const top = this.dialogs.at(-1)!;
      if (top.sticky) this.showMenu();
      else top.close();
    } else if (this.screen === 'play') this.openPause();
    else if (this.screen === 'map') this.showMenu();
    else this.exitApp?.();
  }

  private head(title: string, close: () => void): HTMLElement {
    return el('div', { class: 'dhead' }, el('h2', {}, title), button('round', () => { this.sounds.play('tap'); close(); }, icon('back'), el('span', { class: 'sr' }, t('common.close'))));
  }

  private openLevelCard(def: LevelDef): void {
    const rec = this.save.data.levels[def.id];
    const names = starText(def);
    const tasks = el('ul', { class: 'tasks' }, ...names.map((n, i) => el('li', {}, icon('star', rec?.stars[i] ? 'on' : 'off'), n)));
    const cur = this.save.data.current;
    const mine = cur?.id === def.id && cur.states.length > 0;
    const body: (Node | string)[] = [
      el('p', { class: 'over' }, `${t(`river.${def.chapter}` as Key)} ${num(def.id)}`),
      el('h2', {}, t(def.id as Key)),
      el('p', { class: 'goalline' }, goalText(def)),
      el('p', { class: 'soft' }, goalNotes(def)),
      tasks,
    ];
    if (mine) body.push(button('btn main', () => this.resumeLevel(), el('b', {}, t('menu.continue'))));
    body.push(button(mine ? 'btn' : 'btn main', () => this.startLevel(def), el('b', {}, mine ? t('lose.retry') : t('menu.start'))));
    this.dialog('level', t(def.id as Key), body);
  }

  private openRunIntro(mode: 'endless' | 'daily'): void {
    const d = this.save.data;
    const slot = d[mode];
    const today = dayKey(new Date());
    const run = mode === 'daily' && d.daily.day !== today ? null : slot.run;
    const lines: Node[] = [];
    if (mode === 'endless' && d.endless.best) lines.push(el('p', { class: 'best' }, tn('run.best1', 'run.best', d.endless.bestYears, { r: d.endless.best, y: d.endless.bestYears })));
    if (mode === 'daily') {
      if (d.daily.day === today && d.daily.today) lines.push(el('p', { class: 'best' }, t('daily.today', { r: d.daily.today })));
      if (d.daily.days) lines.push(el('p', { class: 'soft' }, t('daily.days', { n: d.daily.days })));
    }
    const go = (resume: boolean) => (mode === 'endless' ? this.startEndless(resume) : this.startDaily(resume));
    const buttons: Node[] = [];
    if (run) buttons.push(button('btn main', () => { this.sounds.play('tap'); go(true); }, el('b', {}, t(mode === 'endless' ? 'endless.resume' : 'daily.resume', { n: run.state.year + 1 }))));
    const again = mode === 'daily' && (run || (d.daily.day === today && d.daily.today > 0));
    buttons.push(button(run ? 'btn' : 'btn main', () => { this.sounds.play('tap'); go(false); }, el('b', {}, t(mode === 'endless' ? 'endless.go' : again ? 'daily.again' : 'daily.go'))));
    const title = t(mode === 'endless' ? 'menu.endless' : 'menu.daily');
    this.dialog('intro', title, [el('h2', {}, title), el('p', {}, t(mode === 'endless' ? 'endless.intro' : 'daily.intro')), ...lines, ...buttons]);
  }

  openPause(): void {
    const p = this.play;
    if (!p || this.dialogOpen) return;
    this.sounds.play('tap');
    p.clock();
    p.view.stop();
    const ses = p.session;
    let close = () => undefined as void;
    const body: (Node | string)[] = [el('h2', {}, t('pause.title'))];
    if (ses.kind === 'level') {
      const names = starText(ses.def);
      body.push(el('p', { class: 'goalline' }, goalText(ses.def)), el('p', { class: 'soft' }, goalNotes(ses.def)),
        el('ul', { class: 'tasks' }, ...names.map((n) => el('li', {}, icon('star', 'off'), n))));
    } else body.push(el('p', { class: 'goalline' }, tn('run.score1', 'run.score', ses.run.state.year, { r: ses.run.state.rice, y: ses.run.state.year })), ...this.boonList(ses.run));
    body.push(button('btn main', () => close(), el('b', {}, t('pause.resume'))));
    if (p.canGoBack && !p.flooding) body.push(button('btn', () => { close(); p.goBackYear(); }, el('b', {}, t('pause.back'))));
    if (ses.kind === 'level') body.push(button('btn', () => this.startLevel(ses.def), el('b', {}, t('pause.restart'))));
    body.push(
      el('div', { class: 'row2' },
        button('btn', () => this.openHelp(), icon('help'), el('span', {}, t('menu.help'))),
        button('btn', () => this.openSettings(), icon('gear'), el('span', {}, t('menu.settings')))),
      button('btn plain', () => { this.save.flush(); if (ses.kind === 'level') this.showMap(ses.def.chapter); else this.showMenu(); }, el('span', {}, t('pause.quit'))));
    close = this.dialog('pause', t('pause.title'), body, { onClose: () => { if (this.play === p) p.view.start(); } });
  }

  private boonList(run: Run): Node[] {
    if (!run.boons.length) return [];
    const names = [...new Set(run.boons)].map((b) => {
      const n = run.boons.filter((q) => q === b).length;
      return t(`boon.${b}` as Key) + (n > 1 ? ' ×' + num(n) : '');
    });
    return [el('ul', { class: 'chips' }, ...names.map((n) => el('li', {}, n)))];
  }

  openWin(def: LevelDef, st: [boolean, boolean, boolean], s: State): void {
    this.play?.view.celebrate();
    this.sounds.play('win');
    this.sounds.buzz(40);
    const names = starText(def);
    const next = nextLevel(this.save.data, def.id);
    const last = LEVELS.at(-1)!.id === def.id;
    const big = starRow(st, 'big');
    [...big.children].forEach((c, i) => {
      (c as SVGElement).style.animationDelay = 0.25 + i * 0.28 + 's';
      if (st[i]) setTimeout(() => { if (big.isConnected) this.sounds.play('star', i); }, 300 + i * 280);
    });
    const body: (Node | string)[] = [
      big, el('h2', {}, t(st[1] ? 'win.perfect' : 'win.title')),
      last ? el('p', {}, t('win.last')) : '',
      el('ul', { class: 'tasks' }, ...names.map((n, i) => el('li', { class: st[i] ? '' : 'miss' }, icon('star', st[i] ? 'on' : 'off'), n))),
      el('p', { class: 'soft' }, tn('run.score1', 'run.score', s.year, { r: s.rice, y: s.year })),
    ];
    if (next && next.id !== def.id) body.push(button('btn main', () => this.startLevel(next), el('b', {}, t('win.next')), el('small', {}, `${num(next.id)}  ${t(next.id as Key)}`)));
    body.push(el('div', { class: 'row2' },
      button('btn', () => this.startLevel(def), el('b', {}, t('win.replay'))),
      button('btn', () => { this.sounds.play('tap'); this.showMap(def.chapter); }, el('b', {}, t('win.map')))));
    this.dialog('win', t('win.title'), body, { sticky: true });
  }

  openLose(reason: LoseReason): void {
    const p = this.play;
    if (!p || p.session.kind !== 'level') return;
    const def = p.session.def;
    this.sounds.play('lose');
    const text: Record<LoseReason, Key> = { houses: 'lose.houses', school: 'lose.school', ghat: 'lose.ghat', time: 'lose.time', '': 'lose.time' };
    let close = () => undefined as void;
    close = this.dialog('lose', t('lose.title'), [
      el('h2', {}, t('lose.title')), el('p', {}, t(text[reason])),
      button('btn main', () => { close(); p.goBackYear(); }, el('b', {}, t('lose.back'))),
      el('div', { class: 'row2' },
        button('btn', () => this.startLevel(def), el('b', {}, t('lose.retry'))),
        button('btn', () => { this.sounds.play('tap'); this.showMap(def.chapter); }, el('b', {}, t('win.map')))),
    ], { sticky: true });
  }

  openBoon(run: Run, offers: BoonId[], take: (b: BoonId) => void): void {
    this.sounds.play('award');
    let close = () => undefined as void;
    close = this.dialog('boons', t('boon.title'), [
      el('h2', {}, t('boon.title')),
      el('p', {}, t(housesLeft(run.state) < 12 ? 'boon.sub' : 'boon.subFull', { n: run.state.rice })),
      ...offers.map((b) => button('boon', () => { this.sounds.play('drop'); close(); take(b); },
        el('img', { src: iconUrl(BOON_ART[b]), alt: '' }), el('span', {}, el('b', {}, t(`boon.${b}` as Key)), el('small', {}, t(`boon.${b}.d` as Key))))),
    ], { sticky: true });
  }

  openRunOver(run: Run, done: boolean, best: boolean): void {
    this.sounds.play(done || best ? 'win' : 'lose');
    if (done || best) this.play?.view.celebrate();
    const d = this.save.data;
    this.dialog('win', t(done ? 'run.done' : 'run.over'), [
      el('h2', {}, t(done ? 'run.done' : 'run.over')),
      el('p', { class: 'score' }, icon('rice'), el('b', {}, num(run.state.rice))),
      el('p', {}, tn('run.score1', 'run.score', run.state.year, { r: run.state.rice, y: run.state.year })),
      best ? el('p', { class: 'best' }, t('run.newBest')) : el('p', { class: 'soft' }, run.mode === 'endless' ? tn('run.best1', 'run.best', d.endless.bestYears, { r: d.endless.best, y: d.endless.bestYears }) : t('daily.today', { r: d.daily.today })),
      ...this.boonList(run),
      button('btn main', () => { this.sounds.play('tap'); if (run.mode === 'endless') this.startEndless(false); else this.startDaily(false); }, el('b', {}, t(run.mode === 'endless' ? 'run.again' : 'daily.again'))),
      button('btn', () => { this.sounds.play('tap'); this.showMenu(); }, el('b', {}, t('run.menu'))),
    ], { sticky: true });
  }

  private openAwards(): void {
    let close = () => undefined as void;
    const got = this.save.data.awards;
    close = this.dialog('list', t('awards.title'), [
      this.head(`${t('awards.title')} ${num(Object.keys(got).length)}/${num(AWARDS.length)}`, () => close()),
      el('ul', { class: 'awards' }, ...AWARDS.map((a) => el('li', { class: a in got ? 'got' : '' }, icon(a in got ? 'award' : 'lock'),
        el('span', {}, el('b', {}, t(`a.${a}` as Key)), el('small', {}, t(`a.${a}.d` as Key)))))),
    ]);
  }

  private openStats(): void {
    let close = () => undefined as void;
    const d = this.save.data;
    const s = d.stats;
    const mins = Math.floor(s.seconds / 60);
    const time = mins >= 60 ? t('stats.hours', { h: Math.floor(mins / 60), m: mins % 60 }) : t('stats.minutes', { m: mins });
    const wins = Object.values(d.levels).filter((l) => l.wins > 0).length;
    const rows: [Key, string][] = [
      ['stats.stars', `${num(totalStars(d))}/${num(LEVELS.length * 3)}`], ['stats.wins', `${num(wins)}/${num(LEVELS.length)}`],
      ['stats.endless', d.endless.best ? tn('stats.run1', 'stats.run', d.endless.bestYears, { r: d.endless.best, y: d.endless.bestYears }) : '–'], ['stats.daily', d.daily.best ? num(d.daily.best) : '–'],
      ['stats.floods', num(s.floods)], ['stats.rice', num(s.rice)], ['stats.moved', num(s.moved)], ['stats.lost', num(s.lost)],
      ['stats.bamboo', num(s.bamboo)], ['stats.grass', num(s.grass)], ['stats.lakes', num(s.lakes)], ['stats.time', time],
    ];
    close = this.dialog('list', t('stats.title'), [this.head(t('stats.title'), () => close()),
      el('dl', { class: 'stats' }, ...rows.map(([k, v]) => el('div', {}, el('dt', {}, t(k)), el('dd', {}, v))))]);
  }

  openHelp(): void {
    let close = () => undefined as void;
    const rows = ([1, 2, 3, 4, 5, 6] as const).map((i) => el('li', {}, el('b', {}, t(`help.${i}.t` as Key)), el('p', {}, t(`help.${i}` as Key))));
    close = this.dialog('list', t('menu.help'), [this.head(t('menu.help'), () => close()), el('ol', { class: 'help' }, ...rows), el('p', { class: 'soft keys' }, t('help.keys'))]);
  }

  openSettings(): void {
    const s = this.save.data.settings;
    let close = () => undefined as void;
    const changed = () => { this.applySettings(); this.save.touch(); };
    const lang = (id: 'en' | 'bn', name: string) => {
      const b = button('seg', () => {
        if (s.lang === id) return;
        s.lang = id;
        changed();
        this.sounds.play('tap');
        this.redraw();
        this.openSettings();
      }, name);
      b.setAttribute('aria-pressed', String(s.lang === id));
      b.lang = id;
      return b;
    };
    const slider = (key: Key, k: 'music' | 'sound') => {
      const i = el('input', { type: 'range', min: '0', max: '1', step: '0.1', value: String(s[k]), id: 'set-' + k });
      i.addEventListener('input', () => { s[k] = Number(i.value); changed(); });
      i.addEventListener('change', () => this.sounds.play('bamboo'));
      return el('label', { class: 'line', for: 'set-' + k }, el('span', {}, t(key)), i);
    };
    const toggle = (key: Key, k: 'buzz' | 'fast' | 'calm') => {
      const i = el('input', { type: 'checkbox', role: 'switch', id: 'set-' + k, checked: s[k] });
      i.addEventListener('change', () => { s[k] = i.checked; changed(); this.sounds.play('tap'); if (k === 'buzz') this.sounds.buzz(20); });
      return el('label', { class: 'line', for: 'set-' + k }, el('span', {}, t(key)), i);
    };
    close = this.dialog('list settings', t('set.title'), [
      this.head(t('set.title'), () => close()),
      el('div', { class: 'line' }, el('span', {}, t('set.lang')), el('div', { class: 'segs' }, lang('en', 'English'), lang('bn', 'বাংলা'))),
      slider('set.music', 'music'), slider('set.sound', 'sound'), toggle('set.buzz', 'buzz'), toggle('set.fast', 'fast'), toggle('set.calm', 'calm'),
      el('details', { class: 'about' }, el('summary', {}, t('set.about')), el('p', {}, t('about.text')), el('p', {}, t('about.privacy')), el('p', { class: 'soft' }, t('about.version', { v: VERSION }))),
      button('btn plain danger', () => this.askReset(), el('span', {}, t('set.reset'))),
    ]);
  }

  private askReset(): void {
    let close = () => undefined as void;
    close = this.dialog('ask', t('set.reset'), [
      el('h2', {}, t('set.reset')), el('p', {}, t('set.resetAsk')),
      button('btn main', () => close(), el('b', {}, t('common.cancel'))),
      button('btn danger', () => { this.save.reset(this.save.data.settings); this.showMenu(); }, el('b', {}, t('set.resetYes'))),
    ]);
  }

  /** Builds the current screen again, for example after the language changed. */
  private redraw(): void {
    if (this.screen === 'play' && this.play) {
      const { session } = this.play;
      while (this.dialogs.length) this.dialogs.at(-1)!.close();
      this.openPlay(session);
    } else if (this.screen === 'map') this.showMap();
    else this.showMenu();
  }

  // ------------------------------------------------------------ awards and notes

  grant(m: Moment): AwardId[] {
    const list = newAwards(this.save.data, m, LEVELS);
    for (const a of list) this.save.data.awards[a] = Date.now();
    return list;
  }

  toastAward(a: AwardId): void {
    this.sounds.play('award');
    this.toast(t('toast.award', { name: t(`a.${a}` as Key) }), 'award');
  }

  private waiting: [string, IconName | undefined][] = [];

  /** Short messages at the top. They wait for each other, so they never cover the board together. */
  toast(text: string, ic?: IconName): void {
    this.waiting.push([text, ic]);
    if (!this.toasts.childElementCount) this.nextToast();
  }

  private nextToast(): void {
    const next = this.waiting.shift();
    if (!next) return;
    const n = el('div', { class: 'toast' }, next[1] ? icon(next[1]) : '', el('span', {}, next[0]));
    this.toasts.append(n);
    const stay = this.waiting.length ? 1500 : 1800 + next[0].length * 45;
    setTimeout(() => n.classList.add('bye'), stay);
    setTimeout(() => { n.remove(); this.nextToast(); }, stay + 350);
  }

  /** The app went to the background: stop the clock, the drawing and the music, and save. */
  sleep(): void {
    this.play?.clock();
    this.play?.view.stop();
    this.poster?.stop();
    this.sounds.sleep();
    this.save.flush();
  }

  wake(): void {
    if (this.play && !(this.dialogs.length && this.dialogs[0]!.node.querySelector('.pause'))) this.play.view.start();
    this.poster?.start();
    this.sounds.wake();
  }
}

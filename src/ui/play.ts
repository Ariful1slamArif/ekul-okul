/** One sitting at the river: a campaign level, an endless run or the daily river. */
import { lanternsLeft, offerBoons, runOver, takeBoon } from '../core/endless.ts';
import type { BoonId, Run } from '../core/endless.ts';
import { judge, startLevel, stars } from '../core/level.ts';
import type { LevelDef } from '../core/level.ts';
import {
  LAKE, SILT, act, at, computeHits, digTargets, flood, grassTargets, handsLeft, handsTotal, housesLeft, moveTargets, riverMask,
} from '../core/rules.ts';
import type { Action, FloodReport, State, Tool } from '../core/rules.ts';
import { think } from '../core/hint.ts';
import type { HintAsk, HintReply } from '../core/hint.ts';
import HintWorker from '../hint.worker.ts?worker&inline';
import { getLang, num, personName, t, tn } from '../i18n/index.ts';
import { BoardView } from '../view/board.ts';
import { iconUrl } from '../view/sprites.ts';
import type { App } from './app.ts';
import { button, el, icon } from './dom.ts';
import { LESSONS } from './lessons.ts';
import type { Step } from './lessons.ts';

export type Session =
  | { kind: 'level'; def: LevelDef; states: State[]; bambooUsed: number }
  | { kind: 'run'; run: Run };

export const newLevel = (def: LevelDef): Session => ({ kind: 'level', def, states: [startLevel(def)], bambooUsed: 0 });

export function goalText(def: LevelDef): string {
  const y = def.years;
  const g = def.goal;
  if (g.kind === 'keep') {
    if (def.fixed?.some((f) => f[0] === 'school')) return y === 1 ? t('goal.keepSchool1') : t('goal.keepSchool', { y });
    return g.houses === 1 ? t('goal.keep1', { y }) : t('goal.keep', { n: g.houses, y });
  }
  if (g.kind === 'rice') return t('goal.rice', { n: g.rice, y });
  if (g.kind === 'ghat') return t('goal.ghat', { y });
  return tn('goal.lakes1', 'goal.lakes', g.lakes, { y });
}

/** Extra conditions that would lose the level, in words. */
export function goalNotes(def: LevelDef): string {
  const out: string[] = [];
  const school = def.fixed?.some((f) => f[0] === 'school');
  if (school && def.goal.kind !== 'keep') out.push(t('goal.school'));
  if (!(def.goal.kind === 'keep' && !school)) out.push(tn('goal.min1', 'goal.min', def.keep));
  return out.join(' ');
}

export const starText = (def: LevelDef): [string, string, string] => [
  t('star.goal'), t('star.safe'), 'rice' in def.star3 ? t('star.rice', { n: def.star3.rice }) : t('star.by', { n: def.star3.by }),
];

const TOOLS: Tool[] = ['bamboo', 'grass', 'dig'];

export class Play {
  readonly root: HTMLElement;
  readonly view: BoardView;
  session: Session;
  private app: App;
  private undo: State[] = [];
  private tool: Tool | null = null;
  private picked = -1;
  private note = '';
  private steps: Step[] = [];
  private step = 0;
  private busy = false;
  /** The result is known: no further flood will come. Only a flood decides it, digging a lake alone does not. */
  private over = false;
  private closed = false;
  private lastSeen = performance.now();
  private worker: Worker | null = null;
  private asking = 0;
  private cursor = { x: 3, y: 4, on: false };
  private down: { id: number; x: number; y: number; dragging: boolean; pid: number } | null = null;
  private els!: {
    goal: HTMLElement; year: HTMLElement; rice: HTMLElement; lanterns: HTMLElement; say: HTMLElement; sayText: HTMLElement; sayNext: HTMLButtonElement;
    hands: HTMLElement; tools: Record<string, HTMLButtonElement>; undo: HTMLButtonElement; hint: HTMLButtonElement; flood: HTMLButtonElement; live: HTMLElement;
  };

  constructor(app: App, session: Session) {
    this.app = app;
    this.session = session;
    this.root = el('main', { class: 'play' });
    const wrap = el('div', { class: 'boardwrap' });
    this.view = new BoardView(wrap, { onSound: (s, n) => { app.sounds.play(s, n); this.feel(s); } });
    this.build(wrap);
    const set = app.save.data.settings;
    this.view.calm = set.calm;
    this.view.setState(this.state, false);
    this.view.setPalette(this.chapter);
    document.documentElement.style.setProperty('--page', this.view.palette.page);
    this.loadLesson();
    this.refresh();
    wrap.addEventListener('pointerdown', this.onDown);
    wrap.addEventListener('pointermove', this.onMove);
    wrap.addEventListener('pointerup', this.onUp);
    wrap.addEventListener('pointercancel', this.onCancel);
    wrap.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', this.onKey);
    this.view.start();
    this.afterLoad();
  }

  get state(): State {
    return this.session.kind === 'level' ? this.session.states.at(-1)! : this.session.run.state;
  }

  get chapter(): number {
    return this.session.kind === 'level' ? this.session.def.chapter : 1 + (this.session.run.seed % 5);
  }

  get canGoBack(): boolean {
    return this.session.kind === 'level' && this.session.states.length > 1;
  }

  get flooding(): boolean { return this.busy; }

  destroy(): void {
    this.closed = true;
    this.view.destroy();
    this.worker?.terminate();
    window.removeEventListener('keydown', this.onKey);
    this.root.remove();
  }

  // ------------------------------------------------------------ layout

  private build(wrap: HTMLElement): void {
    const tools: Record<string, HTMLButtonElement> = {};
    for (const id of TOOLS) {
      const b = button('tool', () => this.pickTool(id), el('img', { src: iconUrl(id as 'bamboo' | 'grass' | 'dig'), alt: '', draggable: 'false' }), el('span', {}, t(`tool.${id}` as 'tool.bamboo')));
      b.dataset.tool = id;
      tools[id] = b;
    }
    const live = el('div', { class: 'sr', 'aria-live': 'polite' });
    const goal = el('div', { class: 'goal' });
    const year = el('div', { class: 'cal' });
    const rice = el('div', { class: 'count' });
    const lanterns = el('div', { class: 'lanterns' });
    const sayText = el('p');
    const sayNext = button('saynext', () => this.stepDone('tap'), icon('next'));
    const say = el('div', { class: 'say' }, sayText, sayNext);
    const hands = el('div', { class: 'hands' });
    const undo = button('tool small', () => this.doUndo(), icon('undo'), el('span', {}, t('tool.undo')));
    const hint = button('tool small', () => this.askHint(), icon('bulb'), el('span', {}, t('tool.hint')));
    const floodBtn = button('flood', () => void this.letFlood(), icon('cloud'), el('span', {}, t('play.flood')));
    this.els = { goal, year, rice, lanterns, say, sayText, sayNext, hands, tools, undo, hint, flood: floodBtn, live };
    this.root.append(
      el('header', { class: 'hud' },
        button('round', () => this.app.openPause(), icon('pause'), el('span', { class: 'sr' }, t('play.pause'))),
        el('div', { class: 'mid' }, goal, year),
        el('div', { class: 'right' }, rice, lanterns)),
      wrap,
      say,
      el('footer', { class: 'tray' }, hands, el('div', { class: 'tools' }, ...TOOLS.map((k) => tools[k]!), undo, hint), floodBtn),
      live,
    );
  }

  refresh(): void {
    const s = this.state;
    const e = this.els;
    const ses = this.session;
    e.goal.textContent = ses.kind === 'level' ? goalText(ses.def) : t(ses.run.mode === 'daily' ? 'goal.daily' : 'goal.endless');
    const target = ses.kind === 'level' && ses.def.goal.kind === 'rice' ? ses.def.goal.rice : 0;
    e.rice.replaceChildren(icon('rice'), el('b', {}, num(s.rice)), target ? el('small', {}, '/' + num(target)) : '');
    e.lanterns.replaceChildren();
    if (ses.kind === 'run') {
      const n = lanternsLeft(ses.run);
      e.lanterns.setAttribute('role', 'img');
      e.lanterns.setAttribute('aria-label', t('run.lanterns', { n }));
      for (let i = 0; i < ses.run.lanterns; i++) e.lanterns.append(icon('lantern', i < n ? 'on' : 'off'));
    } else if (ses.def.goal.kind === 'lakes') {
      e.lanterns.append(el('span', { class: 'mini' }, el('img', { src: iconUrl('fish', 48), alt: '' }), num(s.lakes) + '/' + num(ses.def.goal.lakes)));
    } else {
      e.lanterns.append(el('span', { class: 'mini' }, el('img', { src: iconUrl('house', 48), alt: '' }), num(housesLeft(s)) + '/' + num(ses.def.keep)));
    }
    this.calendar();
    const left = handsLeft(s);
    const total = handsTotal(s);
    e.hands.replaceChildren(...Array.from({ length: total }, (_, i) => icon('hand', i < left ? 'on' : 'off')), el('span', {}, left === 0 ? t('tool.hands0') : tn('tool.hands1', 'tool.hands', left)));
    for (const id of TOOLS) {
      const b = e.tools[id]!;
      b.hidden = !s.tools.includes(id);
      b.setAttribute('aria-pressed', String(this.tool === id));
      b.classList.toggle('spent', left < (id === 'dig' ? s.mods.digCost : 1));
      b.disabled = this.busy;
    }
    e.undo.disabled = this.busy || this.undo.length === 0;
    e.hint.disabled = this.busy;
    e.flood.disabled = this.busy;
    this.say();
  }

  private calendar(): void {
    const s = this.state;
    const total = this.session.kind === 'level' ? this.session.def.years : this.session.run.mode === 'daily' ? 12 : 0;
    const from = total && total <= 12 ? 0 : s.year;
    const to = total && total <= 12 ? total : s.year + 7;
    const row: Node[] = [];
    if (!total) row.push(el('b', { class: 'yr' }, num(s.year + 1)));
    for (let y = from; y < to; y++) {
      const p = s.plan[y] ?? {};
      const cls = 'pip' + (y < s.year ? ' past' : y === s.year ? ' now' : '') + (p.big ? ' big' : '');
      const label = [t('common.year', { n: y + 1 }), p.big ? t('st.big', { n: p.big }) : '', p.shift !== undefined ? t('l.3-3.a') : ''].filter(Boolean).join('. ');
      const pip = el('span', { class: cls, title: label });
      if (p.big) pip.append('+' + num(p.big));
      if (p.shift !== undefined) pip.append(el('i', { class: 'arr' }));
      row.push(pip);
    }
    this.els.year.replaceChildren(...row);
    this.els.year.setAttribute('role', 'img');
    this.els.year.setAttribute('aria-label', t('common.year', { n: Math.min(s.year + 1, total || s.year + 1) }));
  }

  // ------------------------------------------------------------ the line of text under the board

  private say(): void {
    const s = this.state;
    const e = this.els;
    const step = this.over ? undefined : this.current();
    e.say.classList.toggle('lesson', !!step && !this.busy);
    e.sayNext.hidden = !(step && step.until === 'tap') || this.busy;
    e.flood.classList.toggle('glow', step?.glow === 'flood' && !this.busy);
    for (const id of TOOLS) e.tools[id]!.classList.toggle('glow', step?.glow === id && this.tool !== id);
    let text: string;
    if (this.busy) text = t('st.rain');
    else if (this.over) text = '';
    else if (this.note) text = this.note;
    else if (step) text = t(step.key);
    else if (this.picked >= 0) text = this.houseText(this.picked);
    else if (this.tool === 'bamboo') text = computeHits(s).some((h) => !h.edge && !h.held) ? t('st.bamboo') : t('st.bambooNone');
    else if (this.tool === 'grass') text = t('st.grass');
    else if (this.tool === 'dig') text = digTargets(s).length ? t('st.dig') : t('st.digNone');
    else {
      const r = flood(s).report;
      const rice = r.harvest.reduce((n, h) => n + h.total, 0);
      const fixed = r.lostFixed.map((i) => s.fixed[i]!.kind);
      if (fixed.includes('school')) text = t('st.school');
      else if (fixed.includes('ghat')) text = t('st.ghat');
      else if (r.lostHouses.length) text = tn('st.risk1', 'st.risk', r.lostHouses.length, { r: rice });
      else text = t('st.calm', { r: rice });
      e.say.classList.toggle('risk', r.lostHouses.length > 0 || r.lostFixed.length > 0);
      e.sayText.textContent = text;
      this.view.setPointer(null);
      return;
    }
    e.say.classList.remove('risk');
    e.sayText.textContent = text;
    this.view.setPointer(!this.busy && !this.note && step?.hand ? step.hand(s) : null);
  }

  private houseText(id: number): string {
    const s = this.state;
    const name = personName(id);
    if (!moveTargets(s, id).length) return t('st.houseStuck', { name });
    const line = flood(s).report.harvest.find((h) => h.id === id);
    return line ? t('st.house', { name, r: line.total }) : t('st.houseDoomed', { name });
  }

  private flash(text: string): void {
    this.note = text;
    this.say();
  }

  private loadLesson(): void {
    this.steps = [];
    this.step = 0;
    if (this.session.kind !== 'level') return;
    const { id } = this.session.def;
    if (this.app.save.data.seen[id]) return;
    this.steps = LESSONS[id] ?? [];
  }

  private current(): Step | undefined {
    const step = this.steps[this.step];
    return step && step.year === this.state.year ? step : undefined;
  }

  private stepDone(what: Step['until']): void {
    const step = this.current();
    if (!step) return;
    const hit = step.until === what || (step.until === 'act' && what !== 'tap') || (what === 'flood');
    if (!hit) return;
    if (what === 'flood') while (this.steps[this.step] && this.steps[this.step]!.year < this.state.year + 1) this.step++;
    else this.step++;
    if (this.step >= this.steps.length && this.session.kind === 'level') {
      this.app.save.data.seen[this.session.def.id] = true;
      this.app.save.touch();
    }
    this.note = '';
    this.say();
  }

  // ------------------------------------------------------------ actions

  private pickTool(id: Tool): void {
    if (this.busy) return;
    this.app.sounds.play('tap');
    this.note = '';
    this.picked = -1;
    this.tool = this.tool === id ? null : id;
    this.showTargets();
    this.refresh();
  }

  private showTargets(): void {
    const s = this.state;
    if (this.picked >= 0) this.view.setSelection(this.picked, handsAllowMove(s, this.picked) ? moveTargets(s, this.picked) : []);
    else if (this.tool === 'grass') this.view.setSelection(-1, handsLeft(s) > 0 ? grassTargets(s) : []);
    else if (this.tool === 'dig') this.view.setSelection(-1, handsLeft(s) >= s.mods.digCost ? digTargets(s) : []);
    else this.view.setSelection(-1, []);
  }

  private setState(s: State): void {
    this.asking++; // a hint for the old position is no use any more
    if (this.session.kind === 'level') this.session.states[this.session.states.length - 1] = s;
    else this.session.run = { ...this.session.run, state: s };
  }

  private tryAct(a: Action): boolean {
    const before = this.state;
    const n = act(before, a);
    if (!n) {
      this.app.sounds.play('no');
      if (handsLeft(before) < 1) this.flash(t('st.noHands'));
      else if (a.t === 'dig' && handsLeft(before) < before.mods.digCost) this.flash(t('st.needDig', { n: before.mods.digCost }));
      return false;
    }
    this.undo.push(before);
    this.setState(n);
    this.note = '';
    const snd = this.app.sounds;
    if (a.t === 'bamboo') {
      snd.play('bamboo');
      snd.buzz(12);
      const h = computeHits(n).find((q) => q.x === a.x && q.y === a.y);
      if (h?.held) this.note = this.current() ? '' : t('st.held');
      this.view.burst(a.x + 0.5, a.y + 0.2, 5, '#efcf6a', 1.4);
    } else if (a.t === 'unbamboo') snd.play('unbamboo');
    else if (a.t === 'grass') { snd.play('grass'); snd.buzz(10); }
    else if (a.t === 'dig') {
      snd.play('dig');
      snd.buzz(30);
      this.view.burst(a.x + 0.5, a.y + 0.5, 18, '#cfe5ff', 2.6);
    } else snd.play('drop');
    this.view.setState(n);
    this.clearPick(false);
    this.stepDone(a.t === 'unbamboo' ? 'act' : a.t);
    this.showTargets();
    this.refresh();
    this.remember();
    return true;
  }

  private doUndo(): void {
    if (this.busy) return;
    const s = this.undo.pop();
    if (!s) return;
    this.app.sounds.play('unbamboo');
    this.setState(s);
    this.note = '';
    this.clearPick(false);
    this.view.setState(s);
    this.showTargets();
    this.refresh();
    this.remember();
  }

  goBackYear(): void {
    if (this.busy || this.session.kind !== 'level' || this.session.states.length < 2) return;
    this.session.states.pop();
    this.over = false;
    this.undo = [];
    this.note = '';
    this.clearPick(true);
    this.view.setState(this.state, false);
    this.view.layout();
    this.refresh();
    this.remember();
  }

  private clearPick(tool: boolean): void {
    this.picked = -1;
    if (tool) this.tool = null;
    this.view.setSelection(-1, []);
  }

  private bambooAt(x: number, y: number): void {
    const s = this.state;
    const h = computeHits(s).find((q) => q.x === x && q.y === y && !q.edge);
    if (!h) return;
    const rows = s.bamboo[at(s, x, y)]!;
    if (!s.tools.includes('bamboo')) return;
    if (!h.held && handsLeft(s) > 0) {
      this.tryAct({ t: 'bamboo', x, y });
      return;
    }
    if (rows > 0) {
      // full, or no hands left: take it all back
      let cur = s;
      for (let i = 0; i < rows; i++) cur = act(cur, { t: 'unbamboo', x, y }) ?? cur;
      this.undo.push(s);
      this.setState(cur);
      this.app.sounds.play('unbamboo');
      this.note = '';
      this.view.setState(cur);
      this.refresh();
      this.remember();
      return;
    }
    this.app.sounds.play('no');
    this.flash(h.held ? t('st.held') : t('st.noHands'));
  }

  private tapBoard(fx: number, fy: number): void {
    const s = this.state;
    const x = Math.floor(fx);
    const y = Math.floor(fy);
    this.note = '';
    const inBoard = x >= 0 && y >= 0 && x < s.w && y < s.h;
    if (inBoard && this.picked >= 0 && moveTargets(s, this.picked).some((c) => c.x === x && c.y === y)) {
      this.tryAct({ t: 'move', id: this.picked, x, y });
      return;
    }
    let mark: { x: number; y: number } | null = null;
    let near = 0.62;
    for (const h of computeHits(s)) {
      if (h.edge) continue;
      const d = Math.hypot(h.x + 0.5 - h.dx * 0.62 - fx, h.y + 0.5 - h.dy * 0.62 - fy);
      if (d < near) { near = d; mark = h; }
    }
    const house = inBoard ? s.houses.find((h) => !h.lost && h.x === x && h.y === y) : undefined;
    if (mark && s.tools.includes('bamboo') && (near < 0.4 || !house)) {
      this.bambooAt(mark.x, mark.y);
      return;
    }
    if (inBoard && this.tool === 'grass' && grassTargets(s).some((c) => c.x === x && c.y === y)) {
      this.tryAct({ t: 'grass', x, y });
      return;
    }
    if (inBoard && this.tool === 'dig' && digTargets(s).some((c) => c.x === x && c.y === y)) {
      this.tryAct({ t: 'dig', x, y });
      return;
    }
    if (house) {
      this.app.sounds.play('lift');
      this.picked = this.picked === house.id ? -1 : house.id;
      this.tool = null;
    } else {
      this.picked = -1;
      const f = inBoard ? s.fixed.find((q) => !q.lost && q.x === x && q.y === y) : undefined;
      const i = y * s.w + x;
      if (f) this.note = t(f.kind === 'school' ? 'st.school.info' : f.kind === 'ghat' ? 'st.ghat.info' : 'st.banyan.info');
      else if (inBoard && s.land[i] === LAKE) this.note = t('st.lake.info', { n: s.mods.lakeRice });
      else if (inBoard && s.land[i] === SILT) this.note = tn('st.silt.info1', 'st.silt.info', s.age[i]! >= 1 ? 1 : 2);
      else if (this.tool) this.app.sounds.play('no');
      this.stepDone('tap');
    }
    this.showTargets();
    this.refresh();
  }

  // ------------------------------------------------------------ pointer and keys

  private onDown = (e: PointerEvent): void => {
    this.app.sounds.unlock();
    if (e.button > 0) return;
    this.cursor.on = false;
    this.view.setCursor(null);
    if (this.busy) {
      this.view.speed = 4;
      return;
    }
    const p = this.view.toBoard(e.clientX, e.clientY);
    const s = this.state;
    const h = s.houses.find((q) => !q.lost && q.x === Math.floor(p.x) && q.y === Math.floor(p.y));
    this.down = { id: h ? h.id : -1, x: e.clientX, y: e.clientY, dragging: false, pid: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  private onMove = (e: PointerEvent): void => {
    const d = this.down;
    if (!d || d.pid !== e.pointerId || this.busy) return;
    if (!d.dragging) {
      if (d.id < 0 || Math.hypot(e.clientX - d.x, e.clientY - d.y) < 9) return;
      const s = this.state;
      if (!handsAllowMove(s, d.id)) {
        this.app.sounds.play('no');
        this.flash(t('st.noHands'));
        this.down = null;
        return;
      }
      d.dragging = true;
      this.tool = null;
      this.picked = d.id;
      this.note = '';
      this.app.sounds.play('lift');
      this.app.sounds.buzz(8);
      this.showTargets();
      this.refresh();
      this.view.setPointer(null);
    }
    const p = this.view.toBoard(e.clientX, e.clientY);
    this.view.setDrag({ id: d.id, x: p.x, y: p.y });
  };

  private onUp = (e: PointerEvent): void => {
    const d = this.down;
    this.down = null;
    if (!d || d.pid !== e.pointerId || this.busy) return;
    const p = this.view.toBoard(e.clientX, e.clientY);
    if (!d.dragging) {
      this.tapBoard(p.x, p.y);
      return;
    }
    this.view.setDrag(null);
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    if (moveTargets(this.state, d.id).some((c) => c.x === x && c.y === y) && this.tryAct({ t: 'move', id: d.id, x, y })) return;
    this.app.sounds.play('drop');
    this.clearPick(false);
    this.refresh();
  };

  private onCancel = (): void => {
    this.down = null;
    this.view.setDrag(null);
    this.clearPick(false);
    this.refresh();
  };

  private onKey = (e: KeyboardEvent): void => {
    if (this.app.dialogOpen || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    const c = this.cursor;
    const s = this.state;
    const onButton = document.activeElement instanceof HTMLButtonElement;
    if (k.startsWith('Arrow')) {
      if (c.on) {
        c.x = Math.max(0, Math.min(s.w - 1, c.x + (k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0)));
        c.y = Math.max(0, Math.min(s.h - 1, c.y + (k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0)));
      }
      c.on = true;
      (document.activeElement as HTMLElement | null)?.blur();
      this.view.setCursor(c);
      this.els.live.textContent = this.describe(c.x, c.y);
    } else if (k === 'Enter' || k === ' ') {
      if (onButton) return;
      if (this.busy) this.view.speed = 4;
      else if (c.on) this.keyTap();
      else return;
    } else if (k === '1' || k === '2' || k === '3') {
      const id = TOOLS[Number(k) - 1]!;
      if (s.tools.includes(id)) this.pickTool(id);
    } else if (k === 'u' || k === 'U') this.doUndo();
    else if (k === 'h' || k === 'H') this.askHint();
    else if (k === 'f' || k === 'F') void this.letFlood();
    else if (k === 'Escape' || k === 'p') this.app.openPause();
    else return;
    e.preventDefault();
  };

  /** Enter on a plot does the most useful thing there. */
  private keyTap(): void {
    const { x, y } = this.cursor;
    const s = this.state;
    const hit = computeHits(s).find((h) => !h.edge && ((h.x === x && h.y === y) || (h.x - h.dx === x && h.y - h.dy === y)));
    const house = s.houses.some((h) => !h.lost && h.x === x && h.y === y);
    if (hit && this.picked < 0 && this.tool !== 'grass' && (!house || this.tool === 'bamboo') && s.tools.includes('bamboo')) this.bambooAt(hit.x, hit.y);
    else this.tapBoard(x + 0.5, y + 0.5);
    this.els.live.textContent = this.els.sayText.textContent;
  }

  private describe(x: number, y: number): string {
    const s = this.state;
    const i = at(s, x, y);
    const h = s.houses.find((q) => !q.lost && q.x === x && q.y === y);
    const f = s.fixed.find((q) => !q.lost && q.x === x && q.y === y);
    const hit = computeHits(s).find((q) => !q.edge && q.x === x && q.y === y);
    const parts = [
      riverMask(s)[i] ? t('say.cell.river') : h ? t('say.cell.house', { name: personName(h.id) }) : f ? t(f.kind === 'school' ? 'st.school.info' : f.kind === 'ghat' ? 'st.ghat.info' : 'st.banyan.info') :
        s.land[i] === LAKE ? t('say.cell.lake') : s.land[i] === SILT ? t('say.cell.silt') : t('say.cell.land'),
    ];
    if (hit) parts.push(t('say.cell.hit', { n: hit.force - hit.hold > 0 ? hit.force - hit.hold : 0 }));
    if (flood(s).report.eroded.some((c) => c.x === x && c.y === y)) parts.push(t('say.cell.loss'));
    return parts.join(', ');
  }

  // ------------------------------------------------------------ hints

  private askHint(): void {
    if (this.busy) return;
    this.app.sounds.play('tap');
    const n = ++this.asking;
    this.els.hint.disabled = true;
    this.flash(t('st.hint.think'));
    const ask: HintAsk = { n, state: this.state, def: this.session.kind === 'level' ? this.session.def : null };
    // some places do not allow workers; then the answer is worked out here
    const here = () => { if (n === this.asking && !this.closed) this.showHint(think(ask)); };
    try {
      this.worker ??= new HintWorker();
      const late = setTimeout(here, 4000);
      this.worker.onmessage = (e: MessageEvent<HintReply>) => { clearTimeout(late); this.showHint(e.data); };
      this.worker.onerror = (e) => { e.preventDefault(); clearTimeout(late); here(); };
      this.worker.postMessage(ask);
    } catch {
      setTimeout(here, 30);
    }
  }

  private showHint({ n, actions }: HintReply): void {
    if (n !== this.asking || this.busy || this.closed) return;
    this.asking++;
    this.els.hint.disabled = false;
    this.app.save.data.stats.hints += 1;
    if (!actions) return this.flash(t('st.hint.none'));
    const a = actions[0];
    if (!a) return this.flash(t('st.hint.flood'));
    this.clearPick(true);
    if (a.t === 'grass' || a.t === 'dig') this.tool = a.t;
    this.note = a.t === 'move' ? t('st.hint.move', { name: personName(a.id) }) : t(`st.hint.${a.t}` as 'st.hint.bamboo');
    this.showTargets();
    this.refresh();
    const h = a.t === 'move' ? this.state.houses.find((q) => q.id === a.id)! : null;
    const hit = a.t === 'bamboo' ? computeHits(this.state).find((q) => q.x === a.x && q.y === a.y) : undefined;
    this.view.setPointer(h
      ? { x: h.x, y: h.y, kind: 'drag', tx: a.x, ty: a.y }
      : { x: a.x - (hit ? hit.dx * 0.62 : 0), y: a.y - (hit ? hit.dy * 0.62 : 0), kind: 'tap', tx: 0, ty: 0 });
  }

  // ------------------------------------------------------------ the flood

  private feel(s: string): void {
    if (s === 'break') this.app.sounds.buzz(60);
    if (s === 'hold') this.app.sounds.buzz(25);
    if (s === 'lost') this.app.sounds.buzz(90);
  }

  async letFlood(): Promise<void> {
    if (this.busy || this.closed) return;
    this.app.sounds.unlock();
    this.busy = true;
    this.asking++;
    const before = this.state;
    this.stepDone('flood');
    const { state: after, report } = flood(before);
    this.count(before, after, report);
    // the result is stored before the animation, so closing the app now loses nothing
    if (this.session.kind === 'level') {
      this.session.bambooUsed += before.bamboo.reduce((n, b) => n + b, 0);
      this.session.states.push(after);
    } else this.session.run = { ...this.session.run, state: after };
    this.undo = [];
    this.note = '';
    this.clearPick(true);
    const end = this.settle(report);
    this.app.save.flush();
    this.refresh();
    this.view.speed = this.app.save.data.settings.fast ? 2.2 : 1;
    await this.view.playFlood(after, report);
    if (this.closed) return;
    this.busy = false;
    this.els.live.textContent = t('say.flooded', { l: report.lostHouses.length, r: report.harvest.reduce((n, h) => n + h.total, 0) });
    this.refresh();
    for (const a of end.awards) this.app.toastAward(a);
    end.then();
  }

  private count(before: State, after: State, r: FloodReport): void {
    const st = this.app.save.data.stats;
    st.floods += 1;
    st.bamboo += before.bamboo.reduce((n, b) => n + b, 0);
    st.grass += before.planted;
    st.moved += before.houses.filter((h) => !h.lost && (h.x !== h.ox || h.y !== h.oy)).length;
    st.lost += r.lostHouses.length;
    st.lakes += after.lakes - before.lakes + before.digs;
    st.rice += after.rice - before.rice;
    this.clock();
  }

  /** Adds play time, ignoring long gaps when nobody touched the game. */
  clock(): void {
    const now = performance.now();
    this.app.save.data.stats.seconds += Math.min(90, (now - this.lastSeen) / 1000);
    this.lastSeen = now;
  }

  /** Works out what follows this flood and writes it to the save. */
  private settle(report: FloodReport): { awards: ReturnType<App['grant']>; then: () => void } {
    const d = this.app.save.data;
    if (this.session.kind === 'level') {
      const { def, states, bambooUsed } = this.session;
      const s = states.at(-1)!;
      const j = judge(def, s);
      this.over = j.outcome !== 'on';
      if (j.outcome === 'on') {
        d.current = { id: def.id, states, bambooUsed };
        return { awards: this.app.grant({ report }), then: () => undefined };
      }
      const rec = d.levels[def.id] ?? { stars: [false, false, false], rice: 0, wins: 0, plays: 0 };
      rec.plays += 1;
      const st = stars(def, s);
      if (j.outcome === 'won') {
        rec.wins += 1;
        rec.stars = [rec.stars[0] || st[0], rec.stars[1] || st[1], rec.stars[2] || st[2]];
        rec.rice = Math.max(rec.rice, s.rice);
        d.current = null;
      } else {
        // keep the lost level in the save, so "go back one year" also works after a restart
        d.current = { id: def.id, states, bambooUsed };
      }
      d.levels[def.id] = rec;
      const awards = this.app.grant({ report, ...(j.outcome === 'won' ? { wonLevel: { def, bambooUsed } } : {}) });
      return { awards, then: () => (j.outcome === 'won' ? this.app.openWin(def, st, s) : this.app.openLose(j.reason)) };
    }
    const run = this.session.run;
    const slot = run.mode === 'endless' ? d.endless : d.daily;
    slot.run = run;
    const awards = this.app.grant({ report, run });
    const over = runOver(run);
    this.over = over !== 'on';
    if (over === 'on') return { awards, then: () => this.maybeBoon() };
    slot.run = null;
    const newBest = run.state.rice > slot.best;
    slot.best = Math.max(slot.best, run.state.rice);
    if (run.mode === 'endless') d.endless.bestYears = Math.max(d.endless.bestYears, run.state.year);
    else d.daily.today = Math.max(d.daily.today, run.state.rice);
    return { awards, then: () => this.app.openRunOver(run, over === 'done', newBest) };
  }

  private maybeBoon(): void {
    if (this.session.kind !== 'run') return;
    const run = this.session.run;
    if (run.state.rice < run.nextAt || runOver(run) !== 'on') return;
    const offers = offerBoons(run);
    if (!offers.length) return;
    this.app.openBoon(run, offers, (b: BoonId) => {
      const next = takeBoon(run, b);
      this.session = { kind: 'run', run: next };
      (run.mode === 'endless' ? this.app.save.data.endless : this.app.save.data.daily).run = next;
      const awards = this.app.grant({ run: next });
      this.app.save.flush();
      this.view.setState(next.state);
      this.refresh();
      for (const a of awards) this.app.toastAward(a);
      this.maybeBoon();
    });
  }

  /** After opening a saved game: show the result or the choice that was still open. */
  private afterLoad(): void {
    if (this.session.kind === 'run') {
      queueMicrotask(() => { if (!this.closed) this.maybeBoon(); });
      return;
    }
    const { def, states } = this.session;
    const j = judge(def, states.at(-1)!);
    if (j.outcome !== 'lost') return;
    this.over = true;
    this.say();
    queueMicrotask(() => { if (!this.closed) this.app.openLose(j.reason); });
  }

  /** Keeps the unfinished game in the save file. */
  remember(): void {
    const d = this.app.save.data;
    if (this.session.kind === 'level') {
      d.current = { id: this.session.def.id, states: this.session.states, bambooUsed: this.session.bambooUsed };
    } else {
      const { run } = this.session;
      (run.mode === 'endless' ? d.endless : d.daily).run = run;
    }
    this.app.save.touch();
  }

  setCalm(on: boolean): void {
    this.view.calm = on;
    this.view.wake();
  }

  get language(): string { return getLang(); }
}

/** A house that already moved this year can move again for free. */
function handsAllowMove(s: State, id: number): boolean {
  if (!s.tools.includes('move')) return false;
  const h = s.houses.find((q) => q.id === id);
  if (!h) return false;
  if (h.x !== h.ox || h.y !== h.oy) return true;
  if (handsLeft(s) > 0) return true;
  const moved = s.houses.filter((q) => !q.lost && (q.x !== q.ox || q.y !== q.oy)).length;
  return moved < s.mods.freeMoves;
}

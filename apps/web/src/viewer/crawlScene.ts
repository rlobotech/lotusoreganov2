import type { DungeonRoomInfo } from '@game/shared';
import { Application, Container, Graphics, Sprite, Text } from 'pixi.js';
import { loadSprite } from './sprites.ts';

/**
 * The dungeon seen from the side (Darkest Dungeon style): a stone corridor with a doorway per room,
 * torches between them and the chest at the end. The party walks right from door to door; rooms
 * show what happened (a trap's sparks, a shrine's glow, loot rising out of a chest). Everything is
 * drawn in code until there is art for it (see docs/art/dungeon_art.md).
 */

/** The scene is laid out in these units; it is scaled to the height of the canvas. */
const H = 180;
const FLOOR = 142;
const ROOM_GAP = 250;
const FIRST_ROOM = 190;
const ENTRANCE = 50;

export const roomX = (i: number): number => (i < 0 ? ENTRANCE : FIRST_ROOM + i * ROOM_GAP);

/** One letter-like mark per room kind, drawn over the doorway. */
export const ROOM_MARK: Record<string, string> = {
  fight: '⚔',
  boss: '☠',
  treasure: '◆',
  trap: '▲',
  shrine: '✚',
  curio: '?',
  chest: '▣',
};

const MARK_COLOR: Record<string, number> = {
  fight: 0xd0c0a0,
  boss: 0xff6a5a,
  treasure: 0xf2d04a,
  trap: 0xff9a4a,
  shrine: 0x8ad0ff,
  curio: 0xc08aff,
  chest: 0xf2d04a,
};

export const RARITY_COLOR: Record<string, number> = {
  common: 0xe8e0d0,
  uncommon: 0x6fdc6f,
  rare: 0x5aa8ff,
  epic: 0xc87aff,
};

const EFFECT_COLOR = { hurt: 0xff6a5a, heal: 0x8affb0, loot: 0xf2d04a, none: 0xe8e0d0 } as const;

interface Floater {
  text: Text;
  age: number;
  life: number;
}

const roomKind = (r: DungeonRoomInfo) => (r.boss ? 'boss' : r.kind);

export class CrawlScene {
  private app: Application;
  private host: HTMLElement;
  private world = new Container();
  private back = new Graphics();
  private doors = new Graphics();
  private glow = new Graphics();
  private party = new Container();
  private fx = new Graphics();
  private labels = new Container();
  private floaters: Floater[] = [];
  private rooms: DungeonRoomInfo[] = [];
  private done = new Set<number>();
  private current = -2;
  private partyX = ENTRANCE;
  private walking = false;
  private time = 0;
  private speed = 1;
  private disposed = false;
  /** A running tween: resolves when the party reaches its target. */
  private walk: { from: number; to: number; t: number; dur: number; done: () => void } | null =
    null;
  private sparks: { x: number; age: number; kind: 'trap' | 'glow' | 'fight' } | null = null;
  private chestOpen = 0;
  private observer: ResizeObserver | null = null;

  private constructor(app: Application, host: HTMLElement) {
    this.app = app;
    this.host = host;
  }

  static async create(host: HTMLElement): Promise<CrawlScene> {
    const app = new Application();
    await app.init({
      resizeTo: host,
      background: 0x0d0b10,
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    });
    const s = new CrawlScene(app, host);
    host.appendChild(app.canvas);
    app.canvas.style.display = 'block';
    s.world.addChild(s.back, s.glow, s.doors, s.labels, s.party, s.fx);
    app.stage.addChild(s.world);
    app.ticker.add((t) => {
      if (s.disposed) return;
      s.time += t.deltaMS;
      s.tick(t.deltaMS);
    });
    s.observer = new ResizeObserver(() => {
      if (!s.disposed) s.app.resize();
    });
    s.observer.observe(host);
    return s;
  }

  destroy() {
    this.disposed = true;
    this.observer?.disconnect();
    this.app.destroy(true, { children: true });
  }

  /** Playback speed (2 = twice as fast). */
  setSpeed(k: number) {
    this.speed = Math.max(0.25, k);
  }

  /**
   * Lays out the corridor. `at` is where the party stands (a room index, -1 at the entrance, or a
   * fraction for the corridor before a room); rooms before `doneUpTo` are already done.
   */
  async setup(rooms: DungeonRoomInfo[], heroes: string[], at: number, doneUpTo: number) {
    this.rooms = rooms;
    this.done = new Set(Array.from({ length: Math.max(0, doneUpTo) }, (_, i) => i));
    this.partyX = this.posOf(at);
    this.current = Math.round(at);
    this.drawCorridor();
    await this.buildParty(heroes);
  }

  /** Where the party stands for a room: just in front of its door (or under it for the chest). */
  private posOf(at: number): number {
    if (at < 0) return ENTRANCE;
    const whole = Math.floor(at);
    const x = roomX(whole) + (at - whole) * ROOM_GAP;
    return at === whole ? x - 30 : x;
  }

  private drawCorridor() {
    const g = this.back;
    g.clear();
    const end = roomX(this.rooms.length) + 200;
    // The wall: dark stone with rows of bricks.
    g.rect(-200, 0, end + 400, FLOOR).fill(0x1a1620);
    for (let y = 8, row = 0; y < FLOOR; y += 14, row++) {
      for (let x = -200 + (row % 2) * 14; x < end + 200; x += 28) {
        g.rect(x, y, 26, 12).stroke({ width: 1, color: 0x2a2432, alpha: 0.8 });
      }
    }
    // The floor.
    g.rect(-200, FLOOR, end + 400, H - FLOOR).fill(0x2a2230);
    g.moveTo(-200, FLOOR)
      .lineTo(end + 200, FLOOR)
      .stroke({ width: 2, color: 0x3d3346 });
    for (let x = -200; x < end + 200; x += 36) {
      g.moveTo(x, FLOOR + 4)
        .lineTo(x - 10, H)
        .stroke({ width: 1, color: 0x352c3e, alpha: 0.7 });
    }
    // The entrance: daylight behind the party.
    g.rect(ENTRANCE - 46, 40, 40, FLOOR - 40).fill({ color: 0x6a7a8a, alpha: 0.35 });
    this.drawDoors();
  }

  private drawDoors() {
    const d = this.doors;
    d.clear();
    this.labels.removeChildren().forEach((c) => c.destroy());
    this.rooms.forEach((r, i) => {
      const x = roomX(i);
      const kind = roomKind(r);
      const open = this.done.has(i) || i === this.current;
      // A stone arch with a dark opening (lighter once the party has been through).
      d.rect(x - 34, 52, 68, FLOOR - 52).fill(open ? 0x241d2a : 0x0b090e);
      d.moveTo(x - 38, FLOOR)
        .lineTo(x - 38, 60)
        .arc(x, 60, 38, Math.PI, 0)
        .lineTo(x + 38, FLOOR)
        .stroke({ width: 5, color: 0x5a4a3a });
      d.circle(x, 30, 13)
        .fill(0x0d0b10)
        .stroke({ width: 2, color: MARK_COLOR[kind] ?? 0xd0c0a0 });
      const mark = new Text({
        text: ROOM_MARK[kind] ?? '?',
        style: { fontFamily: 'serif', fontSize: 15, fill: MARK_COLOR[kind] ?? 0xd0c0a0 },
      });
      mark.anchor.set(0.5);
      mark.position.set(x, 30);
      if (this.done.has(i)) mark.alpha = 0.45;
      this.labels.addChild(mark);
      const name = new Text({
        text: r.name,
        style: {
          fontFamily: 'Georgia, serif',
          fontSize: 10,
          fill: 0xd8ccb0,
          stroke: { color: 0x000000, width: 3 },
        },
      });
      name.anchor.set(0.5, 0);
      name.position.set(x, FLOOR + 6);
      name.alpha = this.done.has(i) ? 0.5 : 0.9;
      this.labels.addChild(name);
      // A torch on the wall between this door and the next.
      d.rect(x + ROOM_GAP / 2 - 2, 70, 4, 16).fill(0x5a3a20);
    });
    // The chest at the end of the last corridor.
    const cx = roomX(this.rooms.length);
    d.rect(cx - 16, FLOOR - 18, 32, 18)
      .fill(0x7a4a20)
      .stroke({ width: 2, color: 0x2a1a0a });
    d.rect(cx - 16, FLOOR - 18, 32, 3).fill(0xc9a24a);
  }

  private async buildParty(heroes: string[]) {
    this.party.removeChildren().forEach((c) => c.destroy());
    const list = heroes.length > 0 ? heroes : ['', '', '', ''];
    const colors = [0x6a8ad0, 0xd06a6a, 0x6ad08a, 0xd0b06a, 0xb06ad0];
    // The leader walks in front (to the right).
    for (let i = 0; i < list.length; i++) {
      const id = list[i]!;
      const slot = new Container();
      slot.x = -i * 20;
      const tex = id ? await loadSprite(id) : null;
      if (this.disposed) return;
      if (tex) {
        const s = new Sprite(tex);
        s.anchor.set(0.5, 1);
        s.scale.set(1.4);
        slot.addChild(s);
      } else {
        const g = new Graphics();
        g.rect(-5, -20, 10, 14)
          .fill(colors[i % colors.length]!)
          .stroke({ width: 1, color: 0x111111 });
        g.circle(0, -24, 4.5).fill(0xe8c8a0).stroke({ width: 1, color: 0x111111 });
        g.scale.set(1.4);
        slot.addChild(g);
      }
      this.party.addChild(slot);
    }
    this.party.y = FLOOR;
  }

  /** Walks the party to a room (or a fraction of the way to it). */
  walkTo(at: number): Promise<void> {
    const to = this.posOf(at);
    if (Math.abs(to - this.partyX) < 1) return Promise.resolve();
    return new Promise((done) => {
      this.walking = true;
      this.walk = {
        from: this.partyX,
        to,
        t: 0,
        dur: Math.min(2600, 400 + Math.abs(to - this.partyX) * 5),
        done: () => {
          this.walking = false;
          this.current = Math.round(at);
          this.drawDoors();
          done();
        },
      };
    });
  }

  /** Shows what a room did: sparks, a glow, or loot, with its words rising over the party. */
  show(effect: 'hurt' | 'heal' | 'loot' | 'none', words: string[], room: number): Promise<void> {
    const x = room >= 0 ? roomX(room) : this.partyX;
    this.sparks =
      effect === 'none' ? null : { x, age: 0, kind: effect === 'hurt' ? 'trap' : 'glow' };
    words.forEach((w, i) => this.float(w, EFFECT_COLOR[effect], x, 70 - i * 14, i * 250));
    return this.wait(1500);
  }

  /** A door the party now stands at holds a fight. */
  fightAt(room: number): Promise<void> {
    this.sparks = { x: roomX(room), age: 0, kind: 'fight' };
    this.float('Fight!', 0xff6a5a, roomX(room), 60, 0, 20);
    return this.wait(1100);
  }

  /** The chest opens and its items rise out of it. */
  openChest(items: Array<{ name: string; rarity: string }>): Promise<void> {
    this.chestOpen = 1;
    const x = roomX(this.rooms.length);
    items.forEach((it, i) =>
      this.float(
        it.name,
        RARITY_COLOR[it.rarity] ?? 0xe8e0d0,
        x,
        80 - i * 16,
        300 + i * 400,
        12,
        4000,
      ),
    );
    return this.wait(1800 + items.length * 400);
  }

  markDone(room: number) {
    this.done.add(room);
    this.drawDoors();
  }

  private wait(ms: number): Promise<void> {
    return new Promise((done) => {
      const start = this.time;
      const check = () => {
        if (this.disposed || (this.time - start) * this.speed >= ms) return done();
        requestAnimationFrame(check);
      };
      check();
    });
  }

  private float(
    text: string,
    fill: number,
    x: number,
    y: number,
    delay = 0,
    size = 12,
    life = 2400,
  ) {
    const t = new Text({
      text,
      style: {
        fontFamily: 'Georgia, serif',
        fontSize: size,
        fontWeight: 'bold',
        fill,
        stroke: { color: 0x000000, width: 3 },
      },
    });
    t.anchor.set(0.5);
    t.position.set(x, y);
    t.alpha = 0;
    this.world.addChild(t);
    this.floaters.push({ text: t, age: -delay, life });
  }

  private tick(dt: number) {
    const step = dt * this.speed;
    // The walk.
    if (this.walk) {
      const w = this.walk;
      w.t = Math.min(w.dur, w.t + step);
      const k = w.t / w.dur;
      const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.partyX = w.from + (w.to - w.from) * ease;
      if (w.t >= w.dur) {
        this.walk = null;
        w.done();
      }
    }
    this.party.x = this.partyX;
    this.party.children.forEach((c, i) => {
      c.y = this.walking ? -Math.abs(Math.sin(this.time / 110 + i * 1.3)) * 3 : 0;
    });

    // Torch flames flicker; the room the party is at glows faintly.
    const g = this.glow;
    g.clear();
    for (let i = 0; i < this.rooms.length; i++) {
      const tx = roomX(i) + ROOM_GAP / 2;
      const f = 0.6 + 0.4 * Math.sin(this.time / 90 + i * 2.1);
      g.circle(tx, 64, 22).fill({ color: 0xff9a3a, alpha: 0.08 * f });
      g.circle(tx, 66, 4 + f).fill({ color: 0xffc06a, alpha: 0.9 });
    }
    if (this.current >= 0 && this.current < this.rooms.length) {
      g.circle(roomX(this.current), 100, 46).fill({ color: 0xf2d04a, alpha: 0.05 });
    }

    // Effects.
    const fx = this.fx;
    fx.clear();
    if (this.sparks) {
      const s = this.sparks;
      s.age += step;
      const k = s.age / 1200;
      if (k >= 1) this.sparks = null;
      else if (s.kind === 'trap') {
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 + s.age / 200;
          const r = 10 + k * 40;
          fx.circle(s.x + Math.cos(a) * r, 100 + Math.sin(a) * r * 0.6, 2.5).fill({
            color: 0xff9a4a,
            alpha: 1 - k,
          });
        }
      } else if (s.kind === 'glow') {
        fx.circle(s.x, 100, 20 + k * 30).fill({ color: 0x8ad0ff, alpha: 0.35 * (1 - k) });
      } else {
        fx.circle(s.x, 96, 40).stroke({ width: 3, color: 0xff6a5a, alpha: 0.8 * (1 - k) });
      }
    }
    if (this.chestOpen > 0) {
      const cx = roomX(this.rooms.length);
      fx.rect(cx - 16, FLOOR - 26, 32, 6).fill(0x8a5a28);
      fx.circle(cx, FLOOR - 22, 26).fill({
        color: 0xf2d04a,
        alpha: 0.12 + 0.06 * Math.sin(this.time / 200),
      });
    }
    for (const f of [...this.floaters]) {
      f.age += step;
      if (f.age < 0) continue;
      const k = f.age / f.life;
      f.text.alpha = k < 0.1 ? k * 10 : Math.max(0, 1 - (k - 0.6) / 0.4);
      f.text.y -= step * 0.012;
      if (k >= 1) {
        f.text.destroy();
        this.floaters.splice(this.floaters.indexOf(f), 1);
      }
    }

    // The camera keeps the party a little left of the middle.
    const { width, height } = this.app.screen;
    const scale = height / H;
    this.world.scale.set(scale);
    const target = width * 0.42 - this.partyX * scale;
    this.world.x = Math.min(0, target);
    this.world.y = 0;
  }
}

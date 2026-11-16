import type { PartySummary, WorldInfo } from '@game/shared';
import { Application, Container, Graphics, Text } from 'pixi.js';
import { followWindow } from './camera.ts';
import { CameraController } from './cameraController.ts';
import type { Bounds, Vec } from './iso.ts';

/**
 * Pointy-top hexes in "odd-r" offset coordinates, matching packages/world. Tiles are 32 px wide
 * (the size of the generated hex tiles); until real tile art exists they are drawn in code.
 */
export const HEX_W = 32;
const S = HEX_W / Math.sqrt(3);
const ROW_STEP = 1.5 * S;

export function hexCenter(col: number, row: number): Vec {
  return { x: (col + 0.5 + 0.5 * (row & 1)) * HEX_W, y: row * ROW_STEP + S };
}

/** Biome colours (the palette the game design uses). */
const TERRAIN_COLORS: Record<string, number> = {
  plains: 0x8dbb45,
  savanna: 0xd9c36b,
  forest: 0x278044,
  dense_forest: 0x174d32,
  hills: 0x777b37,
  swamp: 0x568d79,
  desert: 0xe6b653,
  snow: 0xb8d8f5,
  ice: 0xe6f2ff,
  ashlands: 0x6e6862,
  lava: 0xf15a24,
  mountains: 0x777783,
  river: 0x49b9f2,
  water: 0x07509b,
};

/** Overlays are drawn over the biome, which stays visible underneath. */
const ROAD_COLOR = 0x6b5535;
const BRIDGE_COLOR = 0x8a6a3a;
const FORD_COLOR = 0xd8e8f0;
const PASS_COLOR = 0xe0dccc;

const SITE_COLORS = { city: 0xe0c060, dungeon: 0xa070d0, boss_dungeon: 0xe05050 } as const;

const hash = (n: number) => {
  let h = Math.imul(n | 0, 0x9e3779b1);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
};

function hexPoints(cx: number, cy: number, size: number): number[] {
  const pts: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    pts.push(cx + size * Math.cos(a), cy + size * Math.sin(a));
  }
  return pts;
}

/** The six neighbours of a hex (odd-r offset, matching packages/world), inside the map or not. */
function hexNeighbors(col: number, row: number): Array<[number, number]> {
  const d =
    row & 1
      ? [
          [1, 0],
          [-1, 0],
          [1, -1],
          [0, -1],
          [1, 1],
          [0, 1],
        ]
      : [
          [1, 0],
          [-1, 0],
          [0, -1],
          [-1, -1],
          [0, 1],
          [-1, 1],
        ];
  return d.map(([dc, dr]) => [col + dc!, row + dr!]);
}

/** The colour of a level zone's tag for a party level: white when it fits, red when its monsters outlevel the party, grey when far below. */
export function bandColor(minLevel: number, maxLevel: number, level: number | null): number {
  if (level === null) return 0xf4ecd8;
  if (maxLevel > level + 1) return 0xff6a5a;
  if (maxLevel < level - 2) return 0xb0b0b0;
  return 0xffffff;
}

/** The hex under a point in world pixels (null outside the map). */
export function hexAtPoint(
  p: Vec,
  width: number,
  height: number,
): { col: number; row: number } | null {
  const row0 = Math.round((p.y - S) / ROW_STEP);
  let best: { col: number; row: number } | null = null;
  let bestD = Infinity;
  for (let row = row0 - 1; row <= row0 + 1; row++) {
    const col0 = Math.floor(p.x / HEX_W - 0.5 * (row & 1));
    for (let col = col0 - 1; col <= col0 + 1; col++) {
      if (col < 0 || row < 0 || col >= width || row >= height) continue;
      const c = hexCenter(col, row);
      const d = Math.hypot(p.x - c.x, p.y - c.y);
      if (d < bestD) {
        best = { col, row };
        bestD = d;
      }
    }
  }
  return best && bestD <= S + 1 ? best : null;
}

export interface MapOptions {
  onTap?: (hex: { col: number; row: number }) => void;
  onZoom?: (zoom: number) => void;
}

export class MapScene {
  private app: Application;
  private host: HTMLElement;
  private opts: MapOptions;
  private world = new Container();
  private tiles = new Graphics();
  /** Lines between level zones (thin) and between regions (stronger). */
  private borders = new Graphics();
  private locks = new Graphics();
  private marks = new Graphics();
  private overlay = new Container();
  private labels = new Map<string, Text>();
  private camera!: CameraController;
  private info: WorldInfo | null = null;
  private party: PartySummary | null = null;
  private bounds: Bounds = { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  /** The hexes picked on the map (one for a place or a route, up to ten for a hunting area). */
  private selection: Array<{ col: number; row: number }> = [];
  /** The route the party would walk to the selected hex (from the party, excluded). */
  private route: Array<{ col: number; row: number }> = [];
  /** Show the whole continent instead of the part around the party. */
  private whole = false;
  /** Where each region's name is written (the middle of its land), in world pixels. */
  private regionAt = new Map<string, Vec>();
  /** Where each level zone's band is written (the middle of its land), in world pixels. */
  private levelZoneAt = new Map<string, Vec>();
  private disposed = false;
  private cleanup: Array<() => void> = [];
  private time = 0;

  private constructor(app: Application, host: HTMLElement, opts: MapOptions) {
    this.app = app;
    this.host = host;
    this.opts = opts;
  }

  static async create(host: HTMLElement, opts: MapOptions = {}): Promise<MapScene> {
    const app = new Application();
    await app.init({
      resizeTo: host,
      background: 0x0d0b10,
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    });
    const scene = new MapScene(app, host, opts);
    scene.init();
    return scene;
  }

  private init() {
    const { app } = this;
    this.host.appendChild(app.canvas);
    app.canvas.style.touchAction = 'none';
    app.canvas.style.display = 'block';
    this.world.addChild(this.tiles, this.borders, this.locks, this.marks);
    app.stage.addChild(this.world, this.overlay);

    this.camera = new CameraController(app.canvas, {
      size: () => this.app.screen,
      bounds: () => this.bounds,
      fitBounds: () => this.windowBounds(),
      fitExact: true,
      onTap: (p) => this.tap(p),
      onZoom: (z) => this.opts.onZoom?.(z),
    });
    this.cleanup.push(() => this.camera.dispose());
    app.renderer.on('resize', () => this.camera.resized());
    const observer = new ResizeObserver(() => {
      if (!this.disposed) this.app.resize();
    });
    observer.observe(this.host);
    this.cleanup.push(() => observer.disconnect());

    app.ticker.add((ticker) => {
      if (this.disposed) return;
      this.time += ticker.deltaMS;
      this.render();
    });
  }

  destroy() {
    this.disposed = true;
    for (const fn of this.cleanup) fn();
    this.app.destroy(true, { children: true });
  }

  fit() {
    this.camera.fit();
  }

  zoomStep(dir: 1 | -1) {
    this.camera.zoomStep(dir);
  }

  setSelected(hex: { col: number; row: number } | null) {
    this.selection = hex ? [hex] : [];
  }

  setSelection(hexes: Array<{ col: number; row: number }>) {
    this.selection = hexes;
  }

  setRoute(path: Array<{ col: number; row: number }>) {
    this.route = path;
  }

  // ---------- data ----------

  setWorld(info: WorldInfo) {
    this.info = info;
    this.bounds = {
      minX: -4,
      minY: -4,
      maxX: (info.width + 0.5) * HEX_W + 4,
      maxY: (info.height - 1) * ROW_STEP + 2 * S + 4,
    };
    const g = this.tiles;
    g.clear();
    for (let row = 0; row < info.height; row++) {
      for (let col = 0; col < info.width; col++) {
        const c = hexCenter(col, row);
        const base = TERRAIN_COLORS[info.terrain[row * info.width + col]!] ?? 0x444444;
        const shade = 0.9 + hash(col * 131 + row * 7919) * 0.2;
        g.poly(hexPoints(c.x, c.y, S - 0.5))
          .fill(tint(base, shade))
          .stroke({ width: 1, color: 0x1a1a22, alpha: 0.55 });
      }
    }
    this.drawOverlays(info);
    this.drawBorders(info);
    this.findRegionNames(info);
    this.camera.fit();
  }

  /** The middle of each region's land, where its name is written. */
  private findRegionNames(info: WorldInfo) {
    const sums = new Map<string, { x: number; y: number; n: number }>();
    for (let row = 0; row < info.height; row++) {
      for (let col = 0; col < info.width; col++) {
        const i = row * info.width + col;
        const t = info.terrain[i];
        if (t === 'water' || t === 'mountains' || t === 'river') continue;
        const z = info.zoneOf[i]!;
        const c = hexCenter(col, row);
        const sum = sums.get(z) ?? { x: 0, y: 0, n: 0 };
        sum.x += c.x;
        sum.y += c.y;
        sum.n++;
        sums.set(z, sum);
      }
    }
    this.regionAt.clear();
    for (const [z, sum] of sums) this.regionAt.set(z, { x: sum.x / sum.n, y: sum.y / sum.n });

    // Each level zone's tag goes on its hex nearest the middle of its land.
    const lz = new Map<string, { x: number; y: number; n: number; best?: Vec; d?: number }>();
    const of = info.levelZoneOf ?? [];
    for (let i = 0; i < of.length; i++) {
      if (!of[i]) continue;
      const c = hexCenter(i % info.width, Math.floor(i / info.width));
      const sum = lz.get(of[i]!) ?? { x: 0, y: 0, n: 0 };
      sum.x += c.x;
      sum.y += c.y;
      sum.n++;
      lz.set(of[i]!, sum);
    }
    for (let i = 0; i < of.length; i++) {
      const sum = of[i] ? lz.get(of[i]!) : undefined;
      if (!sum) continue;
      const c = hexCenter(i % info.width, Math.floor(i / info.width));
      const d = Math.hypot(c.x - sum.x / sum.n, c.y - sum.y / sum.n);
      if (sum.d === undefined || d < sum.d) {
        sum.d = d;
        sum.best = c;
      }
    }
    this.levelZoneAt.clear();
    for (const [z, sum] of lz) if (sum.best) this.levelZoneAt.set(z, sum.best);
  }

  /** Thin lines between the level zones of a region, stronger ones between regions. */
  private drawBorders(info: WorldInfo) {
    const g = this.borders;
    g.clear();
    const of = info.levelZoneOf ?? [];
    for (let row = 0; row < info.height; row++) {
      for (let col = 0; col < info.width; col++) {
        const i = row * info.width + col;
        const a = of[i];
        if (!a) continue;
        const c = hexCenter(col, row);
        const corners = hexPoints(c.x, c.y, S - 0.5);
        for (const [nc, nr] of hexNeighbors(col, row)) {
          if (nc < 0 || nr < 0 || nc >= info.width || nr >= info.height) continue;
          const j = nr * info.width + nc;
          const b = of[j];
          // Each edge once (from the hex with the lower index), and none along the sea.
          if (!b || b === a || j < i) continue;
          const n = hexCenter(nc, nr);
          // The shared edge: the two corners nearest the neighbour's centre.
          const pts = [0, 1, 2, 3, 4, 5]
            .map((k) => ({ x: corners[2 * k]!, y: corners[2 * k + 1]! }))
            .sort((p, q) => Math.hypot(p.x - n.x, p.y - n.y) - Math.hypot(q.x - n.x, q.y - n.y));
          const region = info.zoneOf[i] !== info.zoneOf[j];
          g.moveTo(pts[0]!.x, pts[0]!.y)
            .lineTo(pts[1]!.x, pts[1]!.y)
            .stroke(
              region
                ? { width: 2.5, color: 0x1a1208, alpha: 0.75, cap: 'round' }
                : { width: 1.2, color: 0xf4ecd8, alpha: 0.4, cap: 'round' },
            );
        }
      }
    }
  }

  /** Roads, fords, bridges and passes on top of the biome colours. */
  private drawOverlays(info: WorldInfo) {
    const g = this.tiles;
    const at = (col: number, row: number) =>
      col < 0 || row < 0 || col >= info.width || row >= info.height
        ? 'none'
        : (info.overlay[row * info.width + col] ?? 'none');
    for (let row = 0; row < info.height; row++) {
      for (let col = 0; col < info.width; col++) {
        const kind = at(col, row);
        if (kind === 'none') continue;
        const c = hexCenter(col, row);
        if (kind === 'road' || kind === 'bridge') {
          const color = kind === 'road' ? ROAD_COLOR : BRIDGE_COLOR;
          const width = kind === 'road' ? 4 : 6;
          // Joined to the road/bridge hexes next to it (each pair is drawn once, from the left/upper one).
          const odd = row & 1;
          const half: Array<[number, number]> = odd
            ? [
                [1, 0],
                [0, 1],
                [1, 1],
              ]
            : [
                [1, 0],
                [-1, 1],
                [0, 1],
              ];
          for (const [dc, dr] of half) {
            const k = at(col + dc, row + dr);
            if (k !== 'road' && k !== 'bridge') continue;
            const n = hexCenter(col + dc, row + dr);
            g.moveTo(c.x, c.y).lineTo(n.x, n.y).stroke({ width, color, cap: 'round' });
          }
          g.circle(c.x, c.y, width / 2 + 0.5).fill(color);
        } else if (kind === 'ford') {
          for (const dx of [-5, 0, 5]) g.circle(c.x + dx, c.y + (dx ? 2 : -2), 2).fill(FORD_COLOR);
        } else if (kind === 'pass') {
          g.poly([c.x - 7, c.y + 5, c.x, c.y - 6, c.x + 7, c.y + 5]).stroke({
            width: 2,
            color: PASS_COLOR,
          });
        }
      }
    }
  }

  /** How many hexes wide the view around the party is (close enough to see the land around, and readable on a phone). */
  private static readonly VIEW_COLS = 9;

  /**
   * The continent is too big to read whole, so the view fits a window of a few hexes around the
   * party (shaped like the screen) and follows the party while the player has not moved the camera.
   * "Whole continent" shows everything instead.
   */
  private windowBounds(): Bounds {
    const all = this.bounds;
    if (!this.info || this.whole) return all;
    const { width, height } = this.app.screen;
    const at = this.party ? hexCenter(this.party.pos.col, this.party.pos.row) : null;
    const center = at ?? { x: (all.minX + all.maxX) / 2, y: (all.minY + all.maxY) / 2 };
    return followWindow(all, center, MapScene.VIEW_COLS * HEX_W, width, height);
  }

  /** Switches between the part around the party and the whole continent. */
  setWhole(whole: boolean) {
    this.whole = whole;
    this.camera.fit();
  }

  setParty(party: PartySummary | null) {
    const moved = party?.pos.row !== this.party?.pos.row || party?.pos.col !== this.party?.pos.col;
    this.party = party;
    this.redrawLocks();
    if (moved && this.camera?.mode === 'fit') this.camera.fit();
  }

  private zoneLocked(zoneId: string): boolean {
    const z = this.info?.zones.find((x) => x.id === zoneId);
    return !!z?.unlockedBy && !(this.party?.cleared ?? []).includes(z.unlockedBy);
  }

  private redrawLocks() {
    const info = this.info;
    this.locks.clear();
    if (!info) return;
    for (let row = 0; row < info.height; row++) {
      for (let col = 0; col < info.width; col++) {
        if (!this.zoneLocked(info.zoneOf[row * info.width + col]!)) continue;
        const c = hexCenter(col, row);
        this.locks.poly(hexPoints(c.x, c.y, S - 0.5)).fill({ color: 0x0d0b10, alpha: 0.8 });
      }
    }
  }

  // ---------- interaction ----------

  private tap(p: Vec) {
    const info = this.info;
    if (!info) return;
    const hex = hexAtPoint(this.camera.toWorld(p), info.width, info.height);
    if (hex) this.opts.onTap?.(hex);
  }

  // ---------- drawing ----------

  private label(
    key: string,
    text: string,
    pos: Vec,
    used: Set<string>,
    alpha = 1,
    bold = false,
    look: { size?: number; fill?: number } = {},
  ) {
    let t = this.labels.get(key);
    if (!t) {
      t = new Text({
        text,
        style: {
          fontFamily: 'Georgia, serif',
          fontSize: look.size ?? 11,
          fill: look.fill ?? 0xf4ecd8,
          stroke: { color: 0x000000, width: 3 },
          fontWeight: bold ? 'bold' : 'normal',
          align: 'center',
        },
      });
      t.anchor.set(0.5, 0);
      this.labels.set(key, t);
      this.overlay.addChild(t);
    }
    if (t.text !== text) t.text = text;
    if (look.fill !== undefined && t.style.fill !== look.fill) t.style.fill = look.fill;
    t.position.set(Math.round(pos.x), Math.round(pos.y));
    t.alpha = alpha;
    used.add(key);
  }

  /** The carrier pet on its way to the city and back, from the times of the trip. */
  private drawPet(m: Graphics) {
    const trip = this.party?.pet.trip;
    const party = this.party;
    if (!trip || !trip.cityAt || !party) return;
    const now = Date.now();
    const city = hexCenter(trip.cityAt.col, trip.cityAt.row);
    const from = trip.from ?? party.pos;
    const sentAt = trip.sentAt ?? trip.arriveAt - 60_000;
    const out = trip.phase === 'out';
    const t = petProgress(now, out ? sentAt : trip.arriveAt, out ? trip.arriveAt : trip.endsAt);
    const a = out ? hexCenter(from.col, from.row) : city;
    const b = out ? city : hexCenter(party.pos.col, party.pos.row);
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t - 4 + Math.sin(this.time / 140) * 1.5;
    // A little dashed trail behind it, then the pet: a brown body, ears and a pack.
    for (let i = 1; i <= 3; i++) {
      const k = Math.max(0, t - i * 0.03);
      m.circle(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k - 4, 1).fill({
        color: 0xe8d8a8,
        alpha: 0.6 - i * 0.15,
      });
    }
    m.ellipse(x, y, 5, 3.5).fill(0x9a6a3a).stroke({ width: 1, color: 0x2a1a0a });
    m.circle(x + (b.x >= a.x ? 4 : -4), y - 2, 2.5)
      .fill(0x9a6a3a)
      .stroke({ width: 1, color: 0x2a1a0a });
    m.rect(x - 2, y - 5, 4, 2.5).fill(0xc9a24a);
  }

  private render() {
    const info = this.info;
    this.world.scale.set(this.camera.zoom);
    this.world.position.set(this.camera.x, this.camera.y);
    if (!info) return;
    const used = new Set<string>();
    const m = this.marks;
    m.clear();
    const ordered = new Map<string, number>();
    if (this.party?.destination) ordered.set(this.party.destination.siteId, 1);
    // Places that taken quests are about.
    const questTargets = new Set<string>();
    for (const q of this.party?.quests.active ?? []) {
      if (q.enabled === false || q.done) continue;
      for (const o of q.objectives) if (o.siteId && !o.done) questTargets.add(o.siteId);
    }

    // The way the party would walk to the selected hex.
    const from = this.party ? hexCenter(this.party.pos.col, this.party.pos.row) : null;
    if (from && this.route.length > 0) {
      m.moveTo(from.x, from.y);
      for (const h of this.route) {
        const c = hexCenter(h.col, h.row);
        m.lineTo(c.x, c.y);
      }
      m.stroke({ width: 2.5, color: 0xf2d04a, alpha: 0.95, cap: 'round', join: 'round' });
      const end = hexCenter(
        this.route[this.route.length - 1]!.col,
        this.route[this.route.length - 1]!.row,
      );
      m.circle(end.x, end.y, 3.5).fill(0xf2d04a);
    }
    // The hunting area, and the loop the party walks in it.
    const hunt = this.party?.hunt;
    if (hunt) {
      for (const h of hunt.tiles) {
        const c = hexCenter(h.col, h.row);
        m.poly(hexPoints(c.x, c.y, S - 2))
          .fill({ color: 0xf2d04a, alpha: 0.12 })
          .stroke({ width: 1.5, color: 0xf2d04a, alpha: 0.5 + 0.5 * Math.sin(this.time / 250) });
      }
      if (hunt.loop.length > 1) {
        const first = hexCenter(hunt.loop[0]!.col, hunt.loop[0]!.row);
        m.moveTo(first.x, first.y);
        for (const h of hunt.loop.slice(1)) {
          const c = hexCenter(h.col, h.row);
          m.lineTo(c.x, c.y);
        }
        m.lineTo(first.x, first.y);
        m.stroke({ width: 1.5, color: 0xf2d04a, alpha: 0.35 });
      }
    }
    for (const h of this.selection) {
      const c = hexCenter(h.col, h.row);
      m.poly(hexPoints(c.x, c.y, S - 1)).stroke({ width: 2, color: 0xffffff });
    }

    for (const s of [...info.sites, ...(this.party?.questSites ?? [])]) {
      const c = hexCenter(s.col, s.row);
      const color = SITE_COLORS[s.kind];
      if (s.kind === 'city') {
        m.rect(c.x - 6, c.y - 4, 12, 9)
          .fill(color)
          .stroke({ width: 1, color: 0x2a2010 });
        m.poly([c.x - 8, c.y - 4, c.x, c.y - 12, c.x + 8, c.y - 4])
          .fill(0xb04a3a)
          .stroke({ width: 1, color: 0x2a2010 });
        m.rect(c.x - 1.5, c.y + 0, 3, 5).fill(0x4a3020);
      } else if (s.kind === 'dungeon') {
        m.poly([
          c.x - 8,
          c.y + 6,
          c.x - 8,
          c.y - 2,
          c.x,
          c.y - 10,
          c.x + 8,
          c.y - 2,
          c.x + 8,
          c.y + 6,
        ])
          .fill(0x3a2f4a)
          .stroke({ width: 1.5, color });
        m.rect(c.x - 3, c.y - 1, 6, 7).fill(0x0d0b10);
      } else {
        m.circle(c.x, c.y - 2, 9)
          .fill(0x4a1a1a)
          .stroke({ width: 2, color });
        m.circle(c.x - 3.5, c.y - 4, 2).fill(color);
        m.circle(c.x + 3.5, c.y - 4, 2).fill(color);
        m.rect(c.x - 3, c.y + 2, 6, 2).fill(color);
      }
      if (ordered.has(s.id) || questTargets.has(s.id)) {
        m.circle(c.x, c.y, 14).stroke({
          width: 1.5,
          color: 0xf2d04a,
          alpha: 0.5 + 0.5 * Math.sin(this.time / 250),
        });
      }

      const below = this.camera.toScreen({ x: c.x, y: c.y + 10 });
      const n = ordered.get(s.id);
      // Places in a region that is still closed are shown dimmed, like the fog over them.
      const closed = this.zoneLocked(info.zoneOf[s.row * info.width + s.col]!);
      this.label(`s-${s.id}`, n ? `${n}. ${s.name}` : s.name, below, used, closed ? 0.45 : 1, true);
    }

    // Points that quests ask the party to reach.
    for (const q of this.party?.quests.active ?? []) {
      if (q.enabled === false || q.done) continue;
      for (const o of q.objectives) {
        if (o.done || !o.hex || o.siteId) continue;
        const c = hexCenter(o.hex.col, o.hex.row);
        m.poly([c.x, c.y - 9, c.x + 6, c.y - 3, c.x, c.y + 3, c.x - 6, c.y - 3])
          .fill(0xf2d04a)
          .stroke({ width: 1, color: 0x2a2010 });
        const pos = this.camera.toScreen({ x: c.x, y: c.y + 8 });
        this.label(`q-${q.id}`, q.name, pos, used, 1, true);
      }
    }

    const { width: vw, height: vh } = this.app.screen;
    // The level band of every level zone, when the hexes are big enough to read it: white fits the
    // party, red has monsters above it, grey is far below it.
    if (HEX_W * this.camera.zoom >= 26) {
      const level = this.party?.level ?? null;
      for (const z of info.levelZones ?? []) {
        const at = this.levelZoneAt.get(z.id);
        if (!at) continue;
        const pos = this.camera.toScreen({ x: at.x, y: at.y - 4 });
        if (pos.x < -40 || pos.y < -20 || pos.x > vw + 40 || pos.y > vh + 20) continue;
        const closed = this.zoneLocked(z.region);
        this.label(
          `lz-${z.id}`,
          z.minLevel === z.maxLevel ? `${z.minLevel}` : `${z.minLevel}-${z.maxLevel}`,
          pos,
          used,
          closed ? 0.35 : 0.85,
          true,
          { size: 13, fill: bandColor(z.minLevel, z.maxLevel, level) },
        );
      }
    }

    // The name of every region (with its levels), written over the middle of its land.
    for (const z of info.zones) {
      const at = this.regionAt.get(z.id);
      if (!at) continue;
      const pos = this.camera.toScreen(at);
      if (pos.x < -80 || pos.y < -20 || pos.x > vw + 80 || pos.y > vh + 20) continue;
      const text = `${z.name.toUpperCase()}  ${z.minLevel}-${z.maxLevel}`;
      this.label(
        `z-${z.id}`,
        text,
        { x: pos.x, y: pos.y - 6 },
        used,
        this.zoneLocked(z.id) ? 0.9 : 0.5,
      );
    }

    this.drawPet(m);

    const p = this.party;
    if (p) {
      const c = hexCenter(p.pos.col, p.pos.row);
      const bob = Math.sin(this.time / 300) * 2;
      const y = c.y - 14 + bob;
      m.poly([c.x, c.y - 4, c.x - 5, y, c.x + 5, y])
        .fill(0x4aa0f2)
        .stroke({ width: 1, color: 0x0a2a4a });
      m.circle(c.x, y - 3, 5)
        .fill(0x7ac0ff)
        .stroke({ width: 1, color: 0x0a2a4a });
    }

    for (const [key, t] of this.labels) {
      if (!used.has(key)) {
        t.destroy();
        this.labels.delete(key);
      }
    }
  }
}

/** How far (0..1) along a leg of the pet's trip it is at `now`. */
export function petProgress(now: number, start: number, end: number): number {
  if (end <= start) return 1;
  return Math.max(0, Math.min(1, (now - start) / (end - start)));
}

function tint(color: number, k: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 255) * k));
  const g = Math.min(255, Math.round(((color >> 8) & 255) * k));
  const b = Math.min(255, Math.round((color & 255) * k));
  return (r << 16) | (g << 8) | b;
}

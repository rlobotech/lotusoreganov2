<script lang="ts">
  import type { PartySummary, PathInfo, WorldInfo } from '@game/shared';
  import { hexDistance } from '@game/world';
  import { onMount } from 'svelte';
  import { MapScene } from '../viewer/mapScene.ts';
  import { api, ApiError } from './api.ts';
  import { refreshParty } from './session.svelte.ts';

  type Hex = { col: number; row: number };

  let {
    world,
    party,
    onquests,
  }: { world: WorldInfo; party: PartySummary | null; onquests?: () => void } = $props();

  let host: HTMLDivElement;
  let scene = $state.raw<MapScene | null>(null);
  let zoom = $state(1);
  let whole = $state(false);
  /** The hexes picked: one (a place, or a hex to hunt on) or up to ten touching ones for a hunting area. */
  let picked = $state<Hex[]>([]);
  const hex = $derived(picked.length === 1 ? picked[0]! : null);
  const MAX_AREA = 10;
  const same = (a: Hex, b: Hex) => a.col === b.col && a.row === b.row;
  const siteAt = (h: Hex) =>
    [...world.sites, ...(party?.questSites ?? [])].find(
      (x) => x.col === h.col && x.row === h.row,
    ) ?? null;
  /** Whether every picked hex still touches the others. */
  function connected(hexes: Hex[]): boolean {
    if (hexes.length <= 1) return true;
    const seen = new Set([0]);
    const stack = [0];
    while (stack.length > 0) {
      const i = stack.pop()!;
      hexes.forEach((h, j) => {
        if (!seen.has(j) && hexDistance(hexes[i]!, h) === 1) {
          seen.add(j);
          stack.push(j);
        }
      });
    }
    return seen.size === hexes.length;
  }
  function tap(h: Hex) {
    error = '';
    if (picked.some((p) => same(p, h))) {
      const rest = picked.filter((p) => !same(p, h));
      if (!connected(rest)) {
        error = 'Remove a hex at the edge of the area first.';
        return;
      }
      picked = rest;
      return;
    }
    if (siteAt(h) || picked.length === 0 || siteAt(picked[0]!)) {
      picked = [h];
      return;
    }
    if (!picked.some((p) => hexDistance(p, h) === 1)) {
      picked = [h]; // not touching the area: start a new one
      return;
    }
    if (picked.length >= MAX_AREA) {
      error = `At most ${MAX_AREA} hexes.`;
      return;
    }
    picked = [...picked, h];
  }
  /** The route answered for the hex it was asked for (so a stale answer is never shown for another hex). */
  let answer = $state<{ key: string; info: PathInfo } | null>(null);
  const route = $derived(hex && answer?.key === `${hex.col},${hex.row}` ? answer.info : null);
  let error = $state('');

  onMount(() => {
    let alive = true;
    MapScene.create(host, {
      // Tapping the hex that is already open closes the popup.
      onTap: (h) => tap(h),
      onZoom: (z) => (zoom = z),
    }).then((s) => {
      if (!alive) return s.destroy();
      scene = s;
    });
    return () => {
      alive = false;
      scene?.destroy();
      scene = null;
    };
  });

  $effect(() => {
    scene?.setWorld(world);
  });
  $effect(() => {
    scene?.setParty(party);
  });
  $effect(() => {
    scene?.setWhole(whole);
  });
  $effect(() => {
    scene?.setSelection(picked);
  });

  // The route to the selected hex, asked again when the party moves or a region opens.
  $effect(() => {
    const target = hex ? { col: hex.col, row: hex.row } : null;
    void party?.pos.col;
    void party?.pos.row;
    void party?.cleared.length;
    if (!target || !party) {
      answer = null;
      scene?.setRoute([]);
      return;
    }
    let current = true;
    api
      .path(party.id, target)
      .then((r) => {
        if (!current) return;
        answer = { key: `${target.col},${target.row}`, info: r };
        scene?.setRoute(r.path);
      })
      .catch(() => {
        if (!current) return;
        answer = null;
        scene?.setRoute([]);
      });
    return () => {
      current = false;
    };
  });

  const index = $derived(hex ? hex.row * world.width + hex.col : -1);
  const site = $derived(hex ? siteAt(hex) : null);
  /** The regions the picked hexes lie in, as a level range. */
  const areaZones = $derived(
    [...new Set(picked.map((h) => world.zoneOf[h.row * world.width + h.col]))]
      .map((id) => world.zones.find((z) => z.id === id))
      .filter((z): z is NonNullable<typeof z> => !!z),
  );
  /** The level zones the picked hexes lie in, and the levels their monsters span. */
  const areaBands = $derived(
    [...new Set(picked.map((h) => world.levelZoneOf?.[h.row * world.width + h.col]))]
      .map((id) => world.levelZones?.find((z) => z.id === id))
      .filter((z): z is NonNullable<typeof z> => !!z),
  );
  const areaLevels = $derived.by(() => {
    const list = areaBands.length > 0 ? areaBands : areaZones;
    if (list.length === 0) return '';
    const lo = Math.min(...list.map((z) => z.minLevel));
    const hi = Math.max(...list.map((z) => z.maxLevel));
    return lo === hi ? `${lo}` : `${lo}-${hi}`;
  });
  const areaLocked = $derived(
    areaZones.some((z) => !!z.unlockedBy && !(party?.cleared ?? []).includes(z.unlockedBy)),
  );
  const hunting = $derived(
    !!party?.hunt &&
      picked.length > 0 &&
      picked.every((h) => party!.hunt!.tiles.some((t) => same(t, h))),
  );
  const zone = $derived(
    index >= 0 ? (world.zones.find((z) => z.id === world.zoneOf[index]) ?? null) : null,
  );
  /** The level zone of the hex: its name and the levels of the monsters there. */
  const band = $derived(
    index >= 0
      ? (world.levelZones?.find((z) => z.id === world.levelZoneOf?.[index]) ?? null)
      : null,
  );
  const terrain = $derived(index >= 0 ? (world.terrain[index] ?? '').replace('_', ' ') : '');
  const locked = $derived(!!zone?.unlockedBy && !(party?.cleared ?? []).includes(zone.unlockedBy));
  const here = $derived(!!hex && party?.pos.col === hex.col && party.pos.row === hex.row);
  const ordered = $derived(!!site && party?.destination?.siteId === site.id);
  const gate = $derived(site?.requiresQuest ?? null);
  const questActive = $derived(gate ? !!party?.quests.active.some((q) => q.id === gate.id) : false);
  const cleared = $derived(site ? !!party?.cleared.includes(site.id) : false);
  /** A dungeon cleared lately stays closed for a day: how long until it opens again (ms, 0 when open). */
  const lockLeft = $derived(
    site?.dungeon ? Math.max(0, (party?.dungeonLocks?.[site.id] ?? 0) - Date.now()) : 0,
  );
  const waitFor = (ms: number) => {
    const m = Math.max(1, Math.ceil(ms / 60_000));
    return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
  };
  const accessible = $derived(!locked && route?.accessible !== false);
  const title = $derived(
    site ? site.name : terrain ? terrain.charAt(0).toUpperCase() + terrain.slice(1) : '',
  );
  const kind = $derived(
    !site
      ? 'Wilderness'
      : site.kind === 'city'
        ? 'City'
        : site.kind === 'boss_dungeon'
          ? 'Boss dungeon'
          : 'Dungeon',
  );

  function travelTime(ms: number): string {
    const s = Math.round(ms / 1000);
    if (s < 60) return `${s}s`;
    const m = Math.round(s / 60);
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
  }

  async function go() {
    if (!party || !site) return;
    error = '';
    try {
      await api.setDestination(party.id, site.id);
      await refreshParty();
    } catch (err) {
      error = err instanceof ApiError ? err.message : 'Something went wrong.';
    }
  }

  async function hunt() {
    if (!party || picked.length === 0) return;
    error = '';
    try {
      await api.setHunt(party.id, picked);
      await refreshParty();
      picked = [];
    } catch (err) {
      error = err instanceof ApiError ? err.message : 'Something went wrong.';
    }
  }

  async function stopHunting() {
    if (!party) return;
    error = '';
    try {
      await api.clearHunt(party.id);
      await refreshParty();
    } catch (err) {
      error = err instanceof ApiError ? err.message : 'Something went wrong.';
    }
  }

  async function cancelDestination() {
    if (!party) return;
    error = '';
    try {
      await api.clearDestination(party.id);
      await refreshParty();
    } catch (err) {
      error = err instanceof ApiError ? err.message : 'Something went wrong.';
    }
  }

  const fmt = (z: number) => (Number.isInteger(z) ? `${z}x` : `${z.toFixed(2)}x`);
</script>

<div class="wrap">
  <div class="stage" bind:this={host}></div>
  <div class="zoom">
    <button onclick={() => scene?.zoomStep(1)} aria-label="Zoom in">+</button>
    <button onclick={() => scene?.fit()} aria-label="Centre on the party">{fmt(zoom)}</button>
    <button onclick={() => scene?.zoomStep(-1)} aria-label="Zoom out">&minus;</button>
    <button
      class:on={whole}
      aria-pressed={whole}
      aria-label={whole ? 'Back to the party' : 'Show the whole continent'}
      title={whole ? 'Back to the party' : 'Show the whole continent'}
      onclick={() => (whole = !whole)}>Map</button
    >
  </div>

  {#if picked.length > 1}
    <div class="popup" role="dialog" aria-label="Hunting area">
      <div class="head">
        <div>
          <div class="kind">Hunting area</div>
          <h3>{picked.length} hexes</h3>
        </div>
        <button class="close" aria-label="Close" onclick={() => (picked = [])}>&times;</button>
      </div>
      <div class="muted">
        {(areaBands.length > 0 ? areaBands : areaZones).map((z) => z.name).join(', ')} · monsters level
        {areaLevels}
      </div>
      {#if areaLocked}
        <div class="bad">Not accessible: a region here is closed until its guardian falls.</div>
      {:else if hunting}
        <div class="muted">The party is hunting here.</div>
        <button onclick={stopHunting}>Stop hunting</button>
      {:else if party?.status === 'active'}
        <button class="primary" onclick={hunt}>Hunt</button>
      {/if}
      {#if error}<div class="bad">{error}</div>{/if}
    </div>
  {:else if hex && zone}
    <div class="popup" role="dialog" aria-label="Area">
      <div class="head">
        <div>
          <div class="kind">{kind}</div>
          <h3>{title}</h3>
        </div>
        <button class="close" aria-label="Close" onclick={() => (picked = [])}>&times;</button>
      </div>
      {#if band}
        <div class="muted">
          {band.name}, {zone.name} · monsters level
          <span
            class:bad={!!party && band.maxLevel > party.level + 1}
            class:low={!!party && band.maxLevel < party.level - 2}
            >{band.minLevel === band.maxLevel
              ? band.minLevel
              : `${band.minLevel}-${band.maxLevel}`}</span
          >
        </div>
      {:else}
        <div class="muted">{zone.name} · level {zone.minLevel}-{zone.maxLevel}</div>
      {/if}
      {#if site?.dungeon}
        <div class="muted">
          {site.dungeon.stages} rooms · recommended level {site.dungeon.recommendedLevel}
          {#if party && site.dungeon.recommendedLevel > party.level + 1}·
            <span class="bad">dangerous</span>{/if}
          · {cleared ? 'cleared' : `rest: ${site.dungeon.restPolicy}`}
        </div>
        <div class="muted">An epic piece of gear waits in the chest at the end.</div>
        {#if lockLeft > 0}
          <div class="bad">Cleared lately: it reopens in {waitFor(lockLeft)}.</div>
        {/if}
      {/if}

      {#if locked}
        <div class="bad">Not accessible: this region is closed until its guardian falls.</div>
      {:else if route && !route.accessible}
        <div class="bad">Not accessible: the party cannot walk there.</div>
      {:else if here}
        <div class="muted">The party is here.</div>
        {#if site?.dungeon && cleared && lockLeft === 0 && !ordered && party?.status === 'active'}
          <button class="primary" onclick={go}>Go in again</button>
        {/if}
      {:else}
        {#if route}<div class="muted">About {travelTime(route.travelMs)} away</div>{/if}
        {#if gate && !questActive && !cleared}
          <div>Entry requires the quest <strong>{gate.name}</strong>.</div>
          <button class="primary" onclick={onquests}>Open quests</button>
        {:else if gate && questActive && !cleared}
          <div class="muted">The quest "{gate.name}" is active. The party is on it.</div>
        {:else if ordered}
          <div class="muted">The party is going there.</div>
          <button onclick={cancelDestination}>Cancel</button>
        {:else if party?.status === 'active'}
          {#if site}
            <button class="primary" disabled={!accessible || !route || lockLeft > 0} onclick={go}
              >Go there</button
            >
          {:else if hunting}
            <div class="muted">The party is hunting here.</div>
            <button onclick={stopHunting}>Stop hunting</button>
          {:else}
            <button class="primary" disabled={!accessible || !route} onclick={hunt}
              >Hunt here</button
            >
          {/if}
        {/if}
      {/if}
      {#if error}<div class="bad">{error}</div>{/if}
    </div>
  {/if}
</div>

<style>
  .wrap {
    position: relative;
    height: 100%;
    min-height: 220px;
  }
  .stage {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  .zoom {
    position: absolute;
    right: 8px;
    top: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .zoom button {
    background: rgba(23, 20, 28, 0.9);
  }
  .zoom button.on {
    border-color: var(--gold);
  }
  .popup {
    position: absolute;
    left: 8px;
    bottom: 8px;
    width: min(320px, calc(100% - 70px));
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 12px;
    background: rgba(23, 20, 28, 0.95);
    border: 1px solid var(--gold);
    border-radius: 8px;
  }
  .head {
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }
  h3 {
    margin: 0;
    font-size: 16px;
  }
  .kind {
    font-size: 11px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--gold);
  }
  .muted {
    color: var(--muted);
    font-size: 13px;
  }
  .bad {
    color: var(--red);
    font-size: 13px;
  }
  .close {
    padding: 0 8px;
    line-height: 1.4;
    align-self: flex-start;
  }
  .low {
    color: #a8a8a8;
  }
</style>

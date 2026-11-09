<script lang="ts">
  import type { PartySummary, PathInfo, WorldInfo } from '@game/shared';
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
  let hex = $state<Hex | null>(null);
  /** The route answered for the hex it was asked for (so a stale answer is never shown for another hex). */
  let answer = $state<{ key: string; info: PathInfo } | null>(null);
  const route = $derived(hex && answer?.key === `${hex.col},${hex.row}` ? answer.info : null);
  let error = $state('');

  onMount(() => {
    let alive = true;
    MapScene.create(host, {
      // Tapping the hex that is already open closes the popup.
      onTap: (h) => {
        error = '';
        hex = hex && hex.col === h.col && hex.row === h.row ? null : h;
      },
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

  // The route to the selected hex, asked again when the party moves or a region opens.
  $effect(() => {
    const target = hex ? { col: hex.col, row: hex.row } : null;
    void party?.pos.col;
    void party?.pos.row;
    void party?.cleared.length;
    scene?.setSelected(target);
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
  const site = $derived(
    hex ? (world.sites.find((s) => s.col === hex!.col && s.row === hex!.row) ?? null) : null,
  );
  const zone = $derived(
    index >= 0 ? (world.zones.find((z) => z.id === world.zoneOf[index]) ?? null) : null,
  );
  const terrain = $derived(index >= 0 ? (world.terrain[index] ?? '').replace('_', ' ') : '');
  const locked = $derived(!!zone?.unlockedBy && !(party?.cleared ?? []).includes(zone.unlockedBy));
  const here = $derived(!!hex && party?.pos.col === hex.col && party.pos.row === hex.row);
  const ordered = $derived(
    !!hex &&
      !!party?.orders.some((o) =>
        site
          ? o.targetSiteId === site.id
          : o.kind === 'hunt' && o.hex?.col === hex!.col && o.hex?.row === hex!.row,
      ),
  );
  const gate = $derived(site?.requiresQuest ?? null);
  const questActive = $derived(gate ? !!party?.quests.active.some((q) => q.id === gate.id) : false);
  const cleared = $derived(site ? !!party?.cleared.includes(site.id) : false);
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
    if (!party || !hex) return;
    error = '';
    try {
      if (site) await api.addOrder(party.id, site.id);
      else await api.addHuntOrder(party.id, hex);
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

  {#if hex && zone}
    <div class="popup" role="dialog" aria-label="Area">
      <div class="head">
        <div>
          <div class="kind">{kind}</div>
          <h3>{title}</h3>
        </div>
        <button class="close" aria-label="Close" onclick={() => (hex = null)}>&times;</button>
      </div>
      <div class="muted">{zone.name} · level {zone.minLevel}-{zone.maxLevel}</div>
      {#if site?.dungeon}
        <div class="muted">
          {site.dungeon.stages} stages · recommended level {site.dungeon.recommendedLevel}
          {#if party && site.dungeon.recommendedLevel > party.level + 1}·
            <span class="bad">dangerous</span>{/if}
          · {cleared ? 'cleared' : `rest: ${site.dungeon.restPolicy}`}
        </div>
      {/if}

      {#if locked}
        <div class="bad">Not accessible: this region is closed until its guardian falls.</div>
      {:else if route && !route.accessible}
        <div class="bad">Not accessible: the party cannot walk there.</div>
      {:else if here}
        <div class="muted">The party is here.</div>
      {:else}
        {#if route}<div class="muted">About {travelTime(route.travelMs)} away</div>{/if}
        {#if gate && !questActive && !cleared}
          <div>Entry requires the quest <strong>{gate.name}</strong>.</div>
          <button class="primary" onclick={onquests}>Open quests</button>
        {:else if gate && questActive && !cleared}
          <div class="muted">The quest "{gate.name}" is active. The party is on it.</div>
        {:else if ordered}
          <div class="muted">Already in the order list.</div>
        {:else if party?.status === 'active'}
          <button class="primary" disabled={!accessible || !route} onclick={go}>Go there</button>
          {#if !site}<div class="muted small">The party will hunt there.</div>{/if}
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
  .small {
    font-size: 12px;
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
</style>

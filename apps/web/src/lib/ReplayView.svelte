<script lang="ts">
  import type { CombatEvent } from '@game/engine';
  import { onMount } from 'svelte';
  import Portrait from './Portrait.svelte';
  import { Playback } from '../viewer/playback.ts';
  import { buildWheel, wheelOpacity } from '../viewer/wheel.ts';
  import { Scene } from '../viewer/scene.ts';

  let {
    events,
    autoplay = true,
    onfinished,
  }: { events: CombatEvent[]; autoplay?: boolean; onfinished?: () => void } = $props();

  let host: HTMLDivElement;
  let scene: Scene | null = null;
  let sceneReady = $state(false);
  let pb = $state.raw<Playback | null>(null);
  let tick = $state(0);
  let selectedId = $state<string | null>(null);
  let zoom = $state(1);
  let finishedFired = false;
  let wheelWidth = $state(0);

  onMount(() => {
    let alive = true;
    Scene.create(host, {
      onSelect: (id) => (selectedId = id),
      onZoom: (z) => (zoom = z),
    }).then((s) => {
      if (!alive) return s.destroy();
      scene = s;
      sceneReady = true;
    });
    return () => {
      alive = false;
      sceneReady = false;
      scene?.destroy();
      scene = null;
    };
  });

  $effect(() => {
    if (!sceneReady || !scene) return;
    const playback = new Playback(events);
    finishedFired = false;
    const stop = playback.subscribe(() => {
      tick++;
      if (playback.atEnd && !finishedFired) {
        finishedFired = true;
        onfinished?.();
      }
    });
    pb = playback;
    // Dev-only handle so effects can be inspected from the console: window.__pb.seek(i)
    if (import.meta.env.DEV) (window as unknown as { __pb?: Playback }).__pb = playback;
    scene.setPlayback(playback).then(() => {
      tick++;
      if (autoplay) playback.play();
    });
    return stop;
  });

  const view = $derived.by(() => {
    void tick;
    const p = pb;
    if (!p) return null;
    const final = p.states[p.states.length - 1]!;
    return {
      index: p.index,
      length: p.length,
      playing: p.playing,
      speed: p.speed,
      round: p.round,
      rounds: p.totalRounds,
      atEnd: p.atEnd,
      outcome: p.atEnd ? final.outcome : null,
      active: p.state.active,
      units: p.state.units,
      wheel: buildWheel(p.state, p.roundOrders),
      party: p.state.order
        .map((id) => p.state.units[id]!)
        .filter((u) => u.team === 'party' && !u.hidden && !(u.summoned && !u.alive)),
      selected: selectedId ? (p.state.units[selectedId] ?? null) : null,
    };
  });

  const speeds = [1, 2, 4];
  const fmtZoom = (z: number) => (Number.isInteger(z) ? `${z}x` : `${z.toFixed(2)}x`);
</script>

<div class="replay">
  <div class="stage" bind:this={host}>
    {#if view}
      <div class="turns" aria-label="Turn order" bind:clientWidth={wheelWidth}>
        {#each view.wheel as item (item.key)}
          {@const opacity = wheelOpacity(item.x, wheelWidth / 2)}
          {#if opacity > 0}
            {#if item.kind === 'sep'}
              <div
                class="sep"
                style="left:{wheelWidth / 2 + item.x}px;opacity:{opacity}"
                title="Next round"
              >
                &#10022;
              </div>
            {:else}
              {@const u = view.units[item.id]!}
              <div
                class="turn"
                class:active={item.id === view.active && item.round === view.round}
                style="left:{wheelWidth / 2 + item.x}px;opacity:{opacity}"
              >
                <Portrait name={u.name} sprite={u.sprite} team={u.team} size={30} />
              </div>
            {/if}
          {/if}
        {/each}
      </div>
      <div class="team" aria-label="Party">
        {#each view.party as u (u.id)}
          <div class="member" class:dead={!u.alive} class:active={u.id === view.active}>
            <Portrait name={u.name} sprite={u.sprite} team="party" size={28} />
            <div class="bars">
              <div class="mname">{u.name}</div>
              <div class="bar hp">
                <div style="width:{Math.max(0, (u.hp / u.maxHp) * 100)}%"></div>
              </div>
              {#if u.maxMana > 0}
                <div class="bar mp">
                  <div style="width:{Math.max(0, (u.mana / u.maxMana) * 100)}%"></div>
                </div>
              {/if}
            </div>
          </div>
        {/each}
      </div>
      <div class="chip">
        Round {Math.max(1, view.round)} / {view.rounds}
        {#if view.outcome}<span class="outcome {view.outcome}">{view.outcome}</span>{/if}
      </div>
      {#if view.selected}
        {@const u = view.selected}
        <div class="unit-card" class:enemy={u.team === 'enemy'}>
          <strong>{u.name}</strong> <span class="muted">L{u.level}</span>
          <div class="hp">
            <div
              class="hp-fill"
              class:enemy={u.team === 'enemy'}
              style="width:{Math.max(0, (u.hp / u.maxHp) * 100)}%"
            ></div>
          </div>
          <div class="muted">{u.hp} / {u.maxHp} HP{u.alive ? '' : ' (defeated)'}</div>
          {#if u.statuses.length}<div class="muted">{u.statuses.join(', ')}</div>{/if}
        </div>
      {/if}
    {/if}
  </div>

  {#if view && pb}
    <div class="controls">
      <input
        type="range"
        min="0"
        max={view.length}
        value={view.index}
        aria-label="Scrub replay"
        onpointerdown={() => pb?.pause()}
        oninput={(e) => pb?.seek(Number(e.currentTarget.value))}
      />
      <div class="row">
        <button onclick={() => pb?.prevTurn()} aria-label="Previous turn">&#9198; Turn</button>
        <button class="primary" onclick={() => pb?.toggle()}>
          {view.playing ? 'Pause' : view.atEnd ? 'Replay' : 'Play'}
        </button>
        <button onclick={() => pb?.nextTurn()} aria-label="Next turn">Turn &#9197;</button>
        <button onclick={() => pb?.end()}>End</button>
      </div>
      <div class="row">
        {#each speeds as s}
          <button class:active={view.speed === s} onclick={() => pb?.setSpeed(s)}>{s}x</button>
        {/each}
        <span class="spacer"></span>
        <button onclick={() => scene?.zoomStep(-1)} aria-label="Zoom out">&minus;</button>
        <button onclick={() => scene?.fit()} aria-label="Fit arena">Fit {fmtZoom(zoom)}</button>
        <button onclick={() => scene?.zoomStep(1)} aria-label="Zoom in">+</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .replay {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }
  .stage {
    position: relative;
    flex: 1;
    min-height: 220px;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #0d0b10;
  }
  .chip {
    position: absolute;
    top: 8px;
    left: 8px;
    padding: 4px 10px;
    background: rgba(13, 11, 16, 0.8);
    border: 1px solid var(--line);
    border-radius: 14px;
    font-size: 13px;
    pointer-events: none;
  }
  .outcome {
    margin-left: 8px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  .outcome.victory {
    color: #8affb0;
  }
  .outcome.defeat {
    color: #ff7a7a;
  }
  .turns {
    position: absolute;
    top: 8px;
    left: 50%;
    transform: translateX(-50%);
    width: min(520px, calc(100% - 200px));
    height: 38px;
    overflow: hidden;
    pointer-events: none;
  }
  .turn,
  .sep {
    position: absolute;
    top: 0;
    transform: translateX(-50%);
    transition:
      left 0.35s ease,
      opacity 0.35s ease;
  }
  .turn {
    padding: 2px;
    border-radius: 6px;
  }
  .turn.active {
    background: var(--gold);
  }
  .sep {
    top: 10px;
    color: var(--gold);
    font-size: 14px;
  }
  .member.dead {
    opacity: 0.35;
    filter: grayscale(1);
  }
  .team {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    left: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 96px;
    pointer-events: none;
  }
  .member {
    display: flex;
    gap: 5px;
    align-items: center;
    padding: 3px;
    background: rgba(13, 11, 16, 0.8);
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  .member.active {
    border-color: var(--gold);
  }
  .bars {
    flex: 1;
    min-width: 0;
  }
  .mname {
    font-size: 10px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bar {
    height: 4px;
    margin-top: 2px;
    background: #2a2a30;
    border-radius: 2px;
    overflow: hidden;
  }
  .bar > div {
    height: 100%;
  }
  .bar.hp > div {
    background: var(--green);
  }
  .bar.mp > div {
    background: #4a8ae0;
  }
  .unit-card {
    position: absolute;
    left: 8px;
    bottom: 8px;
    min-width: 150px;
    padding: 8px 10px;
    background: rgba(13, 11, 16, 0.88);
    border: 1px solid var(--gold);
    border-radius: 8px;
    font-size: 13px;
    pointer-events: none;
  }
  .unit-card.enemy {
    border-color: var(--red);
  }
  .hp {
    height: 6px;
    margin: 6px 0 4px;
    background: #401818;
    border-radius: 3px;
    overflow: hidden;
  }
  .hp-fill {
    height: 100%;
    background: var(--green);
  }
  .hp-fill.enemy {
    background: var(--red);
  }
  .muted {
    color: var(--muted);
    font-size: 12px;
  }
  .controls {
    padding-top: 8px;
  }
  .row {
    display: flex;
    gap: 8px;
    margin-top: 8px;
    flex-wrap: wrap;
  }
  .row .primary {
    flex: 1;
  }
  .spacer {
    flex: 1;
  }
</style>

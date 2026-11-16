<script lang="ts">
  import type { CombatEvent } from '@game/engine';
  import { onMount } from 'svelte';
  import Portrait from './Portrait.svelte';
  import { startSides } from './manage/formationView.ts';
  import UnitCard from './UnitCard.svelte';
  import SkillRow from './SkillRow.svelte';
  import { session } from './session.svelte.ts';
  import { Playback } from '../viewer/playback.ts';
  import { buildWheel, wheelOpacity } from '../viewer/wheel.ts';
  import { Scene } from '../viewer/scene.ts';
  import type { UnitView } from '../viewer/state.ts';
  import { percent } from '../viewer/percent.ts';
  import { enemyColumns, enemyColumnSize, enemyList } from '../viewer/enemyList.ts';

  let {
    events,
    autoplay = true,
    onfinished,
  }: { events: CombatEvent[]; autoplay?: boolean; onfinished?: () => void } = $props();

  /** Front or back of the formation, for each hero, from where it started. */
  const sides = $derived(startSides(events));
  let root: HTMLDivElement;
  let host: HTMLDivElement;
  let scene: Scene | null = null;
  let sceneReady = $state(false);
  let pb = $state.raw<Playback | null>(null);
  let tick = $state(0);
  /** One hero and one enemy can be open at once; selecting another of the same side replaces it. */
  let selectedHero = $state<string | null>(null);
  let selectedEnemy = $state<string | null>(null);

  function pick(id: string | null) {
    if (id === null) {
      selectedHero = selectedEnemy = null;
      return;
    }
    const team = pb?.state.units[id]?.team;
    if (team === 'party') selectedHero = id;
    else if (team === 'enemy') selectedEnemy = id;
  }
  let zoom = $state(1);
  let finishedFired = false;
  let wheelWidth = $state(0);
  let stageHeight = $state(0);
  let enemiesOpen = $state(false);
  let full = $state(false);
  /** True when the browser has no Fullscreen API for this element (iPhone Safari): a full-window overlay instead. */
  let pseudo = $state(false);
  /** The eye button: hide every piece of UI over the battle (remembered on this device). */
  const CLEAN_KEY = 'lotus.replay.clean';
  let clean = $state(readClean());

  function readClean(): boolean {
    try {
      return localStorage.getItem(CLEAN_KEY) === '1';
    } catch {
      return false;
    }
  }

  function toggleClean() {
    clean = !clean;
    try {
      localStorage.setItem(CLEAN_KEY, clean ? '1' : '0');
    } catch {
      // storage may be blocked; the choice then lasts until the page closes
    }
  }

  $effect(() => {
    if (sceneReady) scene?.setBarsHidden(clean);
  });

  function syncFullscreen() {
    if (!pseudo) full = document.fullscreenElement === root;
  }

  async function toggleFullscreen() {
    if (full) {
      if (pseudo) {
        pseudo = false;
        full = false;
      } else await document.exitFullscreen?.().catch(() => undefined);
      return;
    }
    if (document.fullscreenEnabled && root.requestFullscreen) {
      try {
        await root.requestFullscreen();
        return;
      } catch {
        // fall through to the overlay
      }
    }
    pseudo = true;
    full = true;
  }

  function onKey(e: KeyboardEvent) {
    const t = e.target as HTMLElement | null;
    const typing =
      !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    if ((e.key === 'h' || e.key === 'H') && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      toggleClean();
      return;
    }
    if (e.key === 'Escape' && pseudo && full) {
      pseudo = false;
      full = false;
    }
  }

  onMount(() => {
    let alive = true;
    Scene.create(host, {
      onSelect: pick,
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
      enemies: enemyList(p.state),
      hero: shown(p.state.units, selectedHero),
      foe: shown(p.state.units, selectedEnemy),
    };
  });

  /** The unit for an open card, or nothing when it is gone (a summon that died). */
  function shown(units: Record<string, UnitView>, id: string | null): UnitView | null {
    const u = id ? units[id] : undefined;
    return u && !u.hidden && !(u.summoned && !u.alive) ? u : null;
  }

  const speeds = [1, 2, 4];
  const fmtZoom = (z: number) => (Number.isInteger(z) ? `${z}x` : `${z.toFixed(2)}x`);
</script>

<svelte:document onfullscreenchange={syncFullscreen} onkeydown={onKey} />

<div class="replay" class:full class:pseudo class:clean bind:this={root}>
  <div class="stage" bind:this={host} bind:clientHeight={stageHeight}>
    {#if view}
      <div class="turns ui" aria-label="Turn order" bind:clientWidth={wheelWidth}>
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
                <Portrait name={u.name} sprite={u.sprite} team={u.team} size={40} />
              </div>
            {/if}
          {/if}
        {/each}
      </div>
      <div class="team ui" aria-label="Party">
        {#each view.party as u (u.id)}
          <button
            class="member hero"
            class:dead={!u.alive}
            class:active={u.id === view.active}
            class:selected={u.id === selectedHero}
            onclick={() => scene?.select(u.id)}
            title="{u.name} (level {u.level}){sides[u.id] ? `, ${sides[u.id]!.toLowerCase()}` : ''}"
          >
            <Portrait name={u.name} sprite={u.sprite} team="party" size={40} />
            <div class="bars">
              <div class="mname">{u.name}</div>
              <div class="bar health">
                <div style="width:{percent(u.hp, u.maxHp)}%"></div>
                <span class="num">{percent(u.hp, u.maxHp)}%</span>
              </div>
              {#if u.maxMana > 0}
                <div class="bar mana">
                  <div style="width:{percent(u.mana, u.maxMana)}%"></div>
                  <span class="num">{percent(u.mana, u.maxMana)}%</span>
                </div>
              {/if}
            </div>
          </button>
        {/each}
      </div>
      {@const list = enemyColumns(view.enemies, enemyColumnSize(stageHeight), enemiesOpen)}
      <div class="enemies ui" aria-label="Enemies">
        <div class="ecols">
          {#each list.columns as col, ci (ci)}
            <div class="ecol">
              {#each col as u (u.id)}
                <button
                  class="member enemy"
                  class:dead={!u.alive}
                  class:active={u.id === view.active}
                  class:selected={u.id === selectedEnemy}
                  onclick={() => scene?.select(u.id)}
                  title="{u.name} (level {u.level})"
                >
                  <Portrait name={u.name} sprite={u.sprite} team="enemy" size={40} />
                  <span class="bars">
                    <span class="mname">{u.name}</span>
                    <span class="bar health foe">
                      <span class="fill" style="width:{percent(u.hp, u.maxHp)}%"></span>
                      <span class="num">{percent(u.hp, u.maxHp)}%</span>
                    </span>
                  </span>
                </button>
              {/each}
            </div>
          {/each}
        </div>
        {#if list.canToggle}
          <button class="more" onclick={() => (enemiesOpen = !enemiesOpen)}>
            {enemiesOpen ? 'Less' : `+${list.hidden} more`}
          </button>
        {/if}
      </div>
      <div class="corner">
        <button
          class="eye"
          class:off={clean}
          onclick={toggleClean}
          aria-label={clean ? 'Show the interface' : 'Hide the interface'}
          aria-pressed={clean}
          title={clean ? 'Show the interface (H)' : 'Hide the interface (H)'}
        >
          <svg
            viewBox="0 0 24 24"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
            {#if clean}<path d="M4 4l16 16" />{/if}
          </svg>
        </button>
        <button
          class="fs ui"
          onclick={toggleFullscreen}
          aria-label={full ? 'Exit full screen' : 'Full screen'}
        >
          <svg
            viewBox="0 0 24 24"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            {#if full}
              <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
            {:else}
              <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
            {/if}
          </svg>
          <span class="fs-label">{full ? 'Exit full screen' : 'Full screen'}</span>
        </button>
      </div>
      <div class="chip ui">
        Round {Math.max(1, view.round)} / {view.rounds}
        {#if view.outcome}<span class="outcome {view.outcome}">{view.outcome}</span>{/if}
      </div>
      {#if view.hero}
        <div class="dock dock-left ui">
          <UnitCard unit={view.hero} />
          {#if view.hero.alive}<SkillRow unit={view.hero} skills={session.skills} />{/if}
        </div>
      {/if}
      {#if view.foe}
        <div class="dock dock-right ui"><UnitCard unit={view.foe} side="right" /></div>
      {/if}
    {/if}
  </div>

  {#if view && pb}
    <div class="controls ui">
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
  .corner {
    position: absolute;
    top: 8px;
    right: 8px;
    z-index: 5;
    display: flex;
    gap: 6px;
  }
  .replay.clean .ui {
    display: none;
  }
  .eye {
    display: flex;
    align-items: center;
    min-height: 0;
    min-width: 0;
    padding: 4px 8px;
    background: rgba(13, 11, 16, 0.8);
    transition: opacity 0.2s ease;
  }
  .eye.off {
    opacity: 0.35;
  }
  .eye.off:hover,
  .eye.off:focus-visible {
    opacity: 1;
  }
  .fs {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 0;
    min-width: 0;
    padding: 4px 10px;
    font-size: 13px;
    background: rgba(13, 11, 16, 0.8);
  }
  @media (max-width: 640px) {
    .fs-label {
      display: none;
    }
    .turns {
      width: min(520px, calc(100% - 200px));
    }
  }
  .replay.full {
    background: var(--bg, #0d0b10);
    padding: 8px;
  }
  .replay.pseudo {
    position: fixed;
    inset: 0;
    z-index: 100;
    height: auto;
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
    width: min(600px, calc(100% - 360px));
    height: 50px;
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
    top: 15px;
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
    width: 150px;
    pointer-events: none;
  }
  .team .member {
    pointer-events: auto;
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
  .enemies {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    right: 8px;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 6px;
    max-width: calc(100% - 120px);
  }
  .ecols {
    display: flex;
    flex-direction: row-reverse;
    gap: 6px;
  }
  .ecol {
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 150px;
  }
  .member.hero,
  .member.enemy {
    width: 100%;
    min-height: 0;
    text-align: left;
    color: inherit;
    font: inherit;
  }
  .member.selected {
    border-color: #fff;
  }
  .bar.foe {
    display: block;
    height: 17px;
  }
  .bar.foe > .fill {
    display: block;
    height: 100%;
    background: var(--red);
  }
  .more {
    min-height: 0;
    padding: 4px 10px;
    font-size: 12px;
    background: rgba(13, 11, 16, 0.8);
  }
  .member.active {
    border-color: var(--gold);
  }
  .bars {
    flex: 1;
    min-width: 0;
  }
  .mname {
    font-size: 12px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bar {
    position: relative;
    height: 13px;
    margin-top: 3px;
    background: #2a2a30;
    border-radius: 3px;
    overflow: hidden;
  }
  .bar .num {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    line-height: 1;
    color: #fff;
    text-shadow:
      0 0 2px #000,
      0 0 2px #000;
    pointer-events: none;
  }
  .bar > div {
    height: 100%;
  }
  .bar.health > div {
    background: var(--green);
  }
  .bar.mana > div {
    background: #4a8ae0;
  }
  .dock {
    position: absolute;
    bottom: 8px;
    display: flex;
    align-items: flex-end;
    gap: 8px;
  }
  .dock-left {
    left: 8px;
  }
  .dock-right {
    right: 8px;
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

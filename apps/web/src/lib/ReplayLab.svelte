<script lang="ts">
  import {
    runCombat,
    samples,
    type CombatEvent,
    type CombatInput,
    type SkillDef,
  } from '@game/engine';
  import ReplayView from './ReplayView.svelte';

  let seed = $state(1);
  /** 'normal': the sample fight. 'huge': its first enemy is a huge (2x2) one that tramples. */
  let kind = $state<'normal' | 'huge'>('normal');
  let events = $state.raw<CombatEvent[]>(runCombat(samples.input(1)).events);
  let error = $state('');
  let label = $state('Sample fight, seed 1');

  /** A shove: a melee hit that pushes the target two tiles away. */
  const shove: SkillDef = {
    id: 'shove',
    name: 'Shove',
    kind: 'damage',
    source: 'weapon',
    side: 'enemy',
    attr: 'str',
    power: 8,
    range: 1,
    manaCost: 0,
    cooldown: 2,
    push: { distance: 2 },
    vfx: 'slash_heavy',
  };

  /** The sample fight with a huge trampling enemy, and a hero who can push (and one who cannot be moved). */
  function hugeSample(s: number): CombatInput {
    const base = samples.input(s);
    const firstEnemy = base.units.findIndex((u) => u.team === 'enemy');
    const heroes = base.units.map((u, i) => (u.team === 'party' ? i : -1)).filter((i) => i >= 0);
    const units = base.units.map((u, i) => {
      if (i === firstEnemy) {
        return {
          ...u,
          size: 2,
          statuses: [
            { id: 'trample', kind: 'trample' as const, duration: 1 },
            { id: 'immobile', kind: 'immobile' as const, duration: 1 },
          ],
        };
      }
      if (i === heroes[0]) {
        return { ...u, skills: [...u.skills, 'shove'], ai: [{ skill: 'shove' }, ...u.ai] };
      }
      if (i === heroes[1]) {
        return { ...u, statuses: [{ id: 'immobile', kind: 'immobile' as const, duration: 1 }] };
      }
      return u;
    });
    return { ...base, units, skills: { ...base.skills, shove } };
  }

  function run() {
    const s = Math.max(1, Math.floor(Number(seed) || 1));
    events = runCombat(kind === 'huge' ? hugeSample(s) : samples.input(s)).events;
    label = `${kind === 'huge' ? 'Huge enemy sample' : 'Sample fight'}, seed ${s}`;
    error = '';
  }

  async function loadFile(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data) || data[0]?.t !== 'start') throw new Error('Not a combat log');
      events = data as CombatEvent[];
      label = file.name;
      error = '';
    } catch (err) {
      error = `Could not load log: ${(err as Error).message}`;
    }
  }
</script>

<section class="lab">
  <div class="bar">
    <select bind:value={kind} aria-label="Sample">
      <option value="normal">Sample fight</option>
      <option value="huge">Huge enemy (trample)</option>
    </select>
    <input type="number" min="1" bind:value={seed} aria-label="Seed" />
    <button class="primary" onclick={run}>Run fight</button>
    <label class="file">
      Load log (.json)
      <input type="file" accept="application/json,.json" onchange={loadFile} hidden />
    </label>
  </div>
  <div class="muted">
    {label}{#if error}
      <span class="err">{error}</span>{/if}
  </div>
  <div class="view">
    {#key events}
      <ReplayView {events} />
    {/key}
  </div>
</section>

<style>
  .lab {
    display: flex;
    flex-direction: column;
    gap: 8px;
    height: 100%;
    min-height: 0;
  }
  .bar {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .bar input[type='number'] {
    width: 96px;
  }
  .file {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 14px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--panel-2);
    cursor: pointer;
  }
  .view {
    flex: 1;
    min-height: 0;
  }
  .muted {
    color: var(--muted);
    font-size: 13px;
  }
  .err {
    color: #ff7a7a;
    margin-left: 8px;
  }
</style>

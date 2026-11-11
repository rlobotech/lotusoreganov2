<script lang="ts">
  import { STATUS_LABELS } from './labels.ts';
  import type { UnitView } from '../viewer/state.ts';
  import { percent } from '../viewer/percent.ts';

  let { unit }: { unit: UnitView } = $props();

  const statusName = (id: string) =>
    STATUS_LABELS[id] ?? id.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  const num = (n: number) => Math.max(0, Math.ceil(n));
</script>

<div class="card" class:enemy={unit.team === 'enemy'} class:dead={!unit.alive}>
  <div class="title">
    <strong>{unit.name}</strong>
    <span class="muted">Level {unit.level}</span>
  </div>
  <div class="line">
    <span class="muted">Health</span>
    <span
      >{num(unit.hp)} / {unit.maxHp}
      <span class="muted">({percent(unit.hp, unit.maxHp)}%)</span></span
    >
  </div>
  {#if unit.maxMana > 0}
    <div class="line">
      <span class="muted">Mana</span>
      <span
        >{num(unit.mana)} / {unit.maxMana}
        <span class="muted">({percent(unit.mana, unit.maxMana)}%)</span></span
      >
    </div>
  {/if}
  <div class="line">
    <span class="muted">Status</span>
    <span>
      {#if !unit.alive}Defeated{:else if unit.statuses.length}{unit.statuses
          .map(statusName)
          .join(', ')}{:else}<span class="muted">None</span>{/if}
    </span>
  </div>
</div>

<style>
  .card {
    min-width: 190px;
    padding: 8px 10px;
    background: rgba(13, 11, 16, 0.9);
    border: 1px solid var(--gold);
    border-radius: 8px;
    font-size: 13px;
    display: flex;
    flex-direction: column;
    gap: 3px;
    pointer-events: none;
  }
  .card.enemy {
    border-color: var(--red);
  }
  .title {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }
  .line {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }
  .muted {
    color: var(--muted);
    font-size: 12px;
  }
</style>

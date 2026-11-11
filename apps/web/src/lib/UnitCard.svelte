<script lang="ts">
  import { statusInfo } from './labels.ts';
  import type { UnitView } from '../viewer/state.ts';
  import { percent } from '../viewer/percent.ts';

  let { unit, side = 'left' }: { unit: UnitView; side?: 'left' | 'right' } = $props();

  const num = (n: number) => Math.max(0, Math.ceil(n));
</script>

<div class="unit">
  {#if unit.alive && unit.statuses.length > 0}
    <div class="icons" aria-label="Statuses">
      {#each unit.statuses as id (id)}
        {@const info = statusInfo(id)}
        <span class="status" class:bad={info.bad}>
          <button class="ico" aria-label="{info.name}: {info.effect}">{info.glyph}</button>
          <span class="tip" class:right={side === 'right'} role="tooltip">
            <strong>{info.name}</strong>
            <span>{info.effect}</span>
          </span>
        </span>
      {/each}
    </div>
  {/if}
  <div class="card" class:enemy={unit.team === 'enemy'}>
    <div class="title">
      <strong>{unit.name}</strong>
      <span class="muted">Level {unit.level}</span>
    </div>
    {#if !unit.alive}
      <div class="line"><span>Defeated</span></div>
    {/if}
    <div class="line">
      <span class="muted">Health</span>
      <span>
        {num(unit.hp)} / {unit.maxHp}
        <span class="muted">({percent(unit.hp, unit.maxHp)}%)</span>
      </span>
    </div>
    {#if unit.maxMana > 0}
      <div class="line">
        <span class="muted">Mana</span>
        <span>
          {num(unit.mana)} / {unit.maxMana}
          <span class="muted">({percent(unit.mana, unit.maxMana)}%)</span>
        </span>
      </div>
    {/if}
  </div>
</div>

<style>
  .unit {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .icons {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .status {
    position: relative;
  }
  .ico {
    width: 24px;
    height: 24px;
    min-width: 0;
    min-height: 0;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 14px;
    line-height: 1;
    color: var(--green);
    background: rgba(13, 11, 16, 0.92);
    border: 1px solid var(--green);
    border-radius: 5px;
    cursor: help;
  }
  .status.bad .ico {
    color: #ff8a8a;
    border-color: var(--red);
  }
  .tip {
    display: none;
    position: absolute;
    bottom: calc(100% + 6px);
    left: 0;
    z-index: 10;
    width: max-content;
    max-width: 220px;
    padding: 6px 8px;
    flex-direction: column;
    gap: 2px;
    background: rgba(13, 11, 16, 0.96);
    border: 1px solid var(--line);
    border-radius: 6px;
    font-size: 12px;
    pointer-events: none;
  }
  .tip.right {
    left: auto;
    right: 0;
  }
  .status:hover .tip,
  .status:focus-within .tip {
    display: flex;
  }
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
  .title,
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

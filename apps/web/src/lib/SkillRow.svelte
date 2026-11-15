<script lang="ts">
  import type { SkillInfo } from '@game/shared';
  import type { UnitView } from '../viewer/state.ts';

  let { unit, skills }: { unit: UnitView; skills: SkillInfo[] } = $props();

  const title = (id: string) => id.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  const initials = (name: string) =>
    name
      .split(/\s+/)
      .map((w) => w.charAt(0))
      .join('')
      .slice(0, 2)
      .toUpperCase();

  /** The skills a unit can pick in a fight: passive masteries take no slot and are left out. */
  const items = $derived(
    (unit.skills ?? []).flatMap((s) => {
      const info = skills.find((k) => k.id === s.id);
      if (info?.passive) return [];
      const name = info?.name ?? title(s.id);
      return [{ id: s.id, name, info, cooldown: s.cooldown, left: unit.cooldowns[s.id] ?? 0 }];
    }),
  );
</script>

{#if items.length > 0}
  <div class="skills" aria-label="Skills">
    {#each items as it (it.id)}
      <span class="skill">
        <button
          class="ico {it.info?.kind ?? 'damage'}"
          class:cooling={it.left > 0}
          aria-label="{it.name}{it.left > 0 ? `, ready in ${it.left} turns` : ''}"
        >
          <span class="letters">{initials(it.name)}</span>
          {#if it.left > 0}<span class="left">{it.left}</span>{/if}
        </button>
        <span class="tip" role="tooltip">
          <strong>{it.name}</strong>
          {#if it.info}
            <span class="muted">
              {it.info.kind}{it.info.source === 'weapon' ? ' (weapon)' : ' (spell)'}{it.info
                .damageType
                ? `, ${it.info.damageType}`
                : ''}
            </span>
            {#if it.info.kind !== 'status' && it.info.power > 0}<span>Power {it.info.power}</span
              >{/if}
            <span>Range {it.info.range}{it.info.radius ? `, area ${it.info.radius}` : ''}</span>
            {#if it.info.manaCost > 0}<span>Mana {it.info.manaCost}</span>{/if}
            {#if it.info.free}<span>Costs no action</span>{/if}
          {/if}
          {#if it.cooldown > 0}<span>Cooldown {it.cooldown} turn{it.cooldown === 1 ? '' : 's'}</span
            >{/if}
          <span class={it.left > 0 ? 'wait' : 'ready'}>
            {it.left > 0 ? `Ready in ${it.left} turn${it.left === 1 ? '' : 's'}` : 'Ready'}
          </span>
        </span>
      </span>
    {/each}
  </div>
{/if}

<style>
  .skills {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 6px;
    max-width: 340px;
  }
  .skill {
    position: relative;
  }
  .ico {
    position: relative;
    width: 40px;
    height: 40px;
    min-width: 0;
    min-height: 0;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    font-size: 14px;
    font-weight: bold;
    color: var(--text);
    background: #2a2330;
    border: 2px solid #8a6adf;
    border-radius: 6px;
    cursor: help;
  }
  .ico.damage {
    background: #3a1c1c;
    border-color: var(--red);
  }
  .ico.heal {
    background: #1c3a24;
    border-color: var(--green);
  }
  .ico.summon {
    background: #3a321c;
    border-color: var(--gold);
  }
  .cooling .letters {
    opacity: 0.4;
  }
  .left {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0, 0, 0, 0.62);
    font-size: 20px;
    color: #fff;
    text-shadow: 0 0 3px #000;
  }
  .tip {
    display: none;
    position: absolute;
    bottom: calc(100% + 6px);
    left: 0;
    z-index: 10;
    width: max-content;
    max-width: 230px;
    padding: 6px 8px;
    flex-direction: column;
    gap: 2px;
    background: rgba(13, 11, 16, 0.96);
    border: 1px solid var(--line);
    border-radius: 6px;
    font-size: 12px;
    pointer-events: none;
  }
  .skill:hover .tip,
  .skill:focus-within .tip {
    display: flex;
  }
  .muted {
    color: var(--muted);
  }
  .ready {
    color: var(--green);
  }
  .wait {
    color: #ffb36b;
  }
</style>

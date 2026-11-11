<script lang="ts">
  import {
    BASE_ATTRIBUTE,
    MAX_ATTRIBUTE,
    type DamageTypeName,
    type MemberInfo,
  } from '@game/shared';
  import { api } from '../api.ts';
  import { InventoryDnd, provideDnd } from '../inventory/dnd.svelte.ts';
  import CharacterPanel from '../inventory/CharacterPanel.svelte';
  import { DAMAGE_LABELS } from '../inventory/itemUi.ts';
  import ItemPopover from '../inventory/ItemPopover.svelte';
  import TeamStrip from '../inventory/TeamStrip.svelte';
  import { ATTR_LABELS, ATTRS, attrEffect } from '../labels.ts';
  import { mineFirst } from '../members.ts';
  import { manage, session } from '../session.svelte.ts';

  let { memberId = $bindable() }: { memberId: string | null } = $props();

  const party = $derived(session.party!);
  const members = $derived(mineFirst(party.members));
  let error = $state('');
  let scroller = $state<HTMLElement | null>(null);

  async function run(call: Parameters<typeof manage>[0]) {
    error = await manage(call);
  }

  // The worn gear is only looked at here: items open their card but cannot be moved.
  provideDnd(
    new InventoryDnd({ move: () => undefined, quick: () => undefined, owns: () => false }),
  );

  /** Selects a hero (its column is highlighted and scrolled into view), or unselects it. */
  function pick(id: string) {
    if (memberId === id) {
      memberId = null;
      return;
    }
    memberId = id;
    scroller
      ?.querySelector(`[data-member="${id}"]`)
      ?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
  }

  const PHYSICAL: DamageTypeName[] = ['piercing', 'smash', 'cut', 'blood'];
  const MAGICAL: DamageTypeName[] = [
    'fire',
    'water',
    'electric',
    'air',
    'earth',
    'poison',
    'dark',
    'light',
  ];
  const RESISTS: DamageTypeName[] = [...PHYSICAL, ...MAGICAL];

  const pct = (a: number, b: number) => (b > 0 ? Math.max(0, Math.min(100, (a / b) * 100)) : 0);
  const sorted = (m: MemberInfo) => [...m.classSkills].sort((a, b) => a.name.localeCompare(b.name));
  const atCap = (m: MemberInfo, k: (typeof ATTRS)[number]) =>
    BASE_ATTRIBUTE + m.attributes.alloc[k] >= MAX_ATTRIBUTE;
  const lower = (t: DamageTypeName) => DAMAGE_LABELS[t].toLowerCase();
</script>

<div class="attrs">
  <TeamStrip {members} selected={memberId} onselect={pick} />
  {#if error}<p class="bad">{error}</p>{/if}

  <div class="scroller" bind:this={scroller}>
    <div class="grid" style:--n={members.length}>
      <!-- One row per square; every hero is a column, so the squares line up across the party. -->
      {#each members as m (m.id)}
        <div class="cell" class:sel={m.id === memberId} data-member={m.id}>
          <CharacterPanel
            member={m}
            personalSize={party.personalBagSize}
            level={party.level}
            active={m.id === memberId}
            compact
            onpick={(who) => pick(who.id)}
          />
        </div>
      {/each}

      {#each members as m (m.id)}
        <section class="card" class:sel={m.id === memberId}>
          <h4>Main</h4>
          <div class="bar-row">
            <span class="k">HP</span>
            <div class="bar">
              <div class="fill hp" style:width="{pct(m.alive ? m.hp : 0, m.maxHp)}%"></div>
            </div>
            <span class="num">{m.alive ? m.hp : 0}/{m.maxHp}</span>
          </div>
          <div class="bar-row">
            <span class="k">MP</span>
            <div class="bar">
              <div class="fill mp" style:width="{pct(m.mana, m.maxMana)}%"></div>
            </div>
            <span class="num">{m.mana}/{m.maxMana}</span>
          </div>
          <div class="row">
            <span>Weapon</span>
            <strong>
              {#if m.combat.weapon}
                {m.combat.weapon.min + m.combat.gains.physical}-{m.combat.weapon.max +
                  m.combat.gains.physical}
                {lower(m.combat.weapon.type)}
              {:else}
                <span class="muted">Bare hands</span>
              {/if}
            </strong>
          </div>
          {#if m.combat.offWeapon}
            <div class="row">
              <span>Off hand</span>
              <strong>
                {m.combat.offWeapon.min + m.combat.gains.physical}-{m.combat.offWeapon.max +
                  m.combat.gains.physical}
                {lower(m.combat.offWeapon.type)}
              </strong>
            </div>
          {/if}
          {#each m.combat.extra as e (e.type)}
            <div class="row muted">
              <span>Extra</span><span>+{e.min}-{e.max} {lower(e.type)}</span>
            </div>
          {/each}
        </section>
      {/each}

      {#each members as m (m.id)}
        <section class="card" class:sel={m.id === memberId}>
          <h4>
            Attributes
            <span class="pts" class:has={m.points > 0}>
              {#if m.mine}{m.points} to spend{:else}look only{/if}
            </span>
          </h4>
          {#each ATTRS as k (k)}
            <div class="attr">
              <div class="top">
                <span>{ATTR_LABELS[k]}</span>
                <strong>{m.attributes.total[k]}</strong>
                <button
                  class="plus"
                  disabled={!m.mine || m.points < 1 || atCap(m, k)}
                  onclick={() => run(() => api.allocate(party.id, m.id, { [k]: 1 }))}
                  aria-label="Add a point to {ATTR_LABELS[k]} for {m.name}">+</button
                >
              </div>
              <div class="muted tiny">
                {m.attributes.base[k]}{#if m.attributes.alloc[k]}
                  +{m.attributes.alloc[k]} pts{/if}{#if m.attributes.gear[k]}
                  +{m.attributes.gear[k]} gear{/if}
              </div>
              <div class="effect tiny">{attrEffect(k, m.attributes.total[k])}</div>
            </div>
          {/each}
          <label class="check">
            <input
              type="checkbox"
              checked={m.autoAlloc}
              disabled={!m.mine}
              onchange={(e) => run(() => api.autoAlloc(party.id, m.id, e.currentTarget.checked))}
            />
            Spend new points automatically
          </label>
          <button
            class="small-btn"
            disabled={!m.mine}
            onclick={() => run(() => api.resetPoints(party.id, m.id))}
          >
            Reset spent points
          </button>
        </section>
      {/each}

      {#each members as m (m.id)}
        <section class="card" class:sel={m.id === memberId}>
          <h4>Combat</h4>
          <div class="row"><span>Evasion</span><strong>{m.derived.evasion}%</strong></div>
          <div class="row"><span>Critical chance</span><strong>{m.derived.crit}%</strong></div>
          <div class="row"><span>Initiative</span><strong>{m.derived.speed}</strong></div>
          <div class="row"><span>Move</span><strong>{m.derived.move}</strong></div>
          <div class="row">
            <span>Accuracy bonus</span><strong
              >{m.derived.accuracy > 0 ? '+' : ''}{m.derived.accuracy}%</strong
            >
          </div>
          <div class="row"><span>Mana per round</span><strong>{m.derived.manaRegen}</strong></div>
          <div class="row" title="Every level above 1 adds health, and flat damage to each hit">
            <span>From levels</span>
            <strong class="small">
              +{m.combat.gains.health} HP, +{m.combat.gains.physical} phys, +{m.combat.gains
                .magical} magic
            </strong>
          </div>
        </section>
      {/each}

      {#each members as m (m.id)}
        <section class="card" class:sel={m.id === memberId}>
          <h4>Class skills</h4>
          {#each sorted(m) as s (s.id)}
            <div class="row" class:muted={s.level === 0} title="Level {s.level} of {s.max}">
              <span>{s.name}</span>
              <span>
                {#if s.level > 0}<strong>{s.level}</strong>{:else}0{/if}
                <span class="muted tiny">/ {s.max}</span>
              </span>
            </div>
          {/each}
        </section>
      {/each}

      {#each members as m (m.id)}
        <section class="card" class:sel={m.id === memberId}>
          <h4>Resistances</h4>
          <div class="res">
            {#each RESISTS as t (t)}
              {@const r = m.combat.resist[t]}
              <div class="row">
                <span>{DAMAGE_LABELS[t]}</span>
                <span>
                  {#if r}<strong>{r.pct}%</strong>{:else}<span class="muted">0%</span>{/if}
                </span>
              </div>
            {/each}
          </div>
          <div class="muted tiny">From worn armor.</div>
        </section>
      {/each}
    </div>
  </div>
</div>

<ItemPopover worn={() => []} />

<style>
  .attrs {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
  }
  .scroller {
    overflow-x: auto;
    padding-bottom: 6px;
    scrollbar-width: thin;
  }
  /* One column per hero, as wide as an inventory panel, so five fit in 1920 px. */
  .grid {
    display: grid;
    grid-template-columns: repeat(var(--n), 264px);
    gap: 10px;
    justify-content: center;
    width: max-content;
    min-width: 100%;
    font-size: 12px;
  }
  .cell {
    display: flex;
  }
  .cell :global(.panel) {
    width: 100%;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 8px 10px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  .card.sel {
    border-color: #6a5a2a;
  }
  h4 {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin: 0 0 2px;
    font-size: 11px;
    font-weight: normal;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--gold);
  }
  .pts {
    font-size: 11px;
    letter-spacing: 0;
    text-transform: none;
    color: var(--muted);
  }
  .pts.has {
    color: #8affb0;
  }
  .row {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    padding: 2px 0;
    border-top: 1px solid var(--line);
  }
  .row:first-of-type {
    border-top: 0;
  }
  .small {
    font-size: 11px;
    font-weight: normal;
    text-align: right;
  }
  .bar-row {
    display: grid;
    grid-template-columns: 22px 1fr auto;
    align-items: center;
    gap: 6px;
  }
  .bar {
    height: 8px;
    background: #2a2a30;
    border-radius: 4px;
    overflow: hidden;
  }
  .fill {
    height: 100%;
  }
  .fill.hp {
    background: var(--green);
  }
  .fill.mp {
    background: #4a8ae0;
  }
  .num {
    font-size: 11px;
    min-width: 56px;
    text-align: right;
  }
  .attr {
    display: flex;
    flex-direction: column;
    padding: 3px 0;
    border-top: 1px solid var(--line);
  }
  .attr .top {
    display: grid;
    grid-template-columns: 1fr auto 24px;
    align-items: center;
    gap: 8px;
  }
  .plus {
    min-height: 22px;
    min-width: 22px;
    width: 22px;
    height: 22px;
    padding: 0;
    line-height: 1;
  }
  .effect {
    color: #b9d9ff;
  }
  .tiny {
    font-size: 10px;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 4px;
    font-size: 11px;
  }
  input[type='checkbox'] {
    width: 16px;
    height: 16px;
  }
  .small-btn {
    min-height: 26px;
    padding: 2px 8px;
    font-size: 11px;
    align-self: flex-start;
  }
  .res {
    display: grid;
    grid-template-columns: 1fr 1fr;
    column-gap: 12px;
  }
  .res .row:nth-child(-n + 2) {
    border-top: 0;
  }
</style>

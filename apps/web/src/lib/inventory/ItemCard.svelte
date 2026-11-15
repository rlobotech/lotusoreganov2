<script lang="ts">
  import type { ItemInfo } from '@game/shared';
  import type { Snippet } from 'svelte';
  import { caravanFacts } from '../caravanText.ts';
  import { ATTR_LABELS, ATTRS, cap } from '../labels.ts';
  import { session } from '../session.svelte.ts';
  import ItemIcon from './ItemIcon.svelte';
  import {
    DAMAGE_COLORS,
    DAMAGE_LABELS,
    DAMAGE_TYPE_ORDER,
    RARITY_COLORS,
    damageGroup,
    effectText,
    pieceType,
  } from './itemUi.ts';

  let {
    item,
    wornBy = '',
    actions,
  }: {
    item: ItemInfo;
    /** Set for an item a character wears: "Equipped by Lyra". */
    wornBy?: string;
    actions?: Snippet;
  } = $props();

  const bonuses = $derived(
    ATTRS.filter((a) => item.bonuses?.[a]).map((a) => ({
      label: ATTR_LABELS[a],
      value: item.bonuses![a]!,
    })),
  );
  const resists = $derived(
    DAMAGE_TYPE_ORDER.filter((t) => item.resist?.[t]).map((t) => ({
      type: t,
      value: item.resist![t]!,
    })),
  );
  const requires = $derived(
    ATTRS.filter((a) => item.requires?.[a]).map((a) => `${item.requires![a]} ${ATTR_LABELS[a]}`),
  );
  const skill = $derived(
    item.teachesClass ? `the ${cap(item.teachesClass)} skills (row 1 of their tree)` : '',
  );
  const properties = $derived([
    ...(item.hands ? [item.hands === 2 ? 'Two-handed' : 'One-handed'] : []),
    ...(item.weapon && item.kind === 'bow' ? ['Ranged'] : []),
  ]);
  const color = $derived(RARITY_COLORS[item.rarity]);
  /** What a caravan accessory does at its tier. */
  const caravan = $derived(
    item.caravan && session.party ? caravanFacts(item.caravan, session.party.caravanTiers) : [],
  );
</script>

<div class="card-item" style:--rarity={color}>
  <div class="head">
    <ItemIcon {item} size={40} />
    <div class="titles">
      <div class="name">{item.name}</div>
      <div class="kind">{pieceType(item)}</div>
    </div>
  </div>
  {#if wornBy}<div class="tag">Equipped by {wornBy}</div>{/if}

  {#if item.weapon || item.extra?.length}
    <section>
      {#if item.weapon}
        <div class="damage">
          <span class="big">{item.weapon.min}-{item.weapon.max}</span>
          <span class="muted">damage</span>
        </div>
        <div class="dtype" style:--c={DAMAGE_COLORS[item.weapon.type]}>
          <i></i>{damageGroup(item.weapon.type)} · {DAMAGE_LABELS[item.weapon.type]}
        </div>
      {/if}
      {#each item.extra ?? [] as e}
        <div class="dtype extra" style:--c={DAMAGE_COLORS[e.type]}>
          <i></i>+{e.min}-{e.max}
          {DAMAGE_LABELS[e.type]} <span class="muted">({damageGroup(e.type)})</span>
        </div>
      {/each}
    </section>
  {/if}

  {#if bonuses.length}
    <section>
      {#each bonuses as b (b.label)}
        <div class="row">
          <span>{b.label}</span>
          <span class={b.value > 0 ? 'up' : 'down'}>{b.value > 0 ? '+' : ''}{b.value}</span>
        </div>
      {/each}
    </section>
  {/if}

  {#if resists.length}
    <section>
      <div class="sub">Resistances</div>
      {#each resists as r (r.type)}
        <div class="row">
          <span class="dtype" style:--c={DAMAGE_COLORS[r.type]}>
            <i></i>{DAMAGE_LABELS[r.type]}
          </span>
          <span class={r.value > 0 ? 'up' : 'down'}>{r.value > 0 ? '+' : ''}{r.value}</span>
        </div>
      {/each}
    </section>
  {/if}

  {#if caravan.length}
    <section>
      <div class="sub">Caravan · Tier {item.caravan?.tier}</div>
      {#each caravan as f, i (i)}
        <div class="row"><span class="muted">{f.label}</span><span class="up">{f.value}</span></div>
      {/each}
    </section>
  {/if}

  {#if skill || item.effect}
    <section>
      <div class="sub">Special</div>
      {#if skill}<div class="effect">Teaches <strong>{skill}</strong>.</div>{/if}
      {#if item.effect}<div class="effect">{effectText(item.effect)}</div>{/if}
    </section>
  {/if}

  {#if requires.length || properties.length}
    <section>
      {#if requires.length}
        <div class="row"><span class="muted">Requires</span><span>{requires.join(', ')}</span></div>
      {/if}
      {#if properties.length}
        <div class="row">
          <span class="muted">Properties</span><span>{properties.join(', ')}</span>
        </div>
      {/if}
    </section>
  {/if}

  <footer>
    <span class="rarity">{cap(item.rarity)} · Level {item.itemLevel}</span>
    <span class="gold">{item.value} gold{item.favorite ? ' · ★' : ''}</span>
  </footer>

  {#if actions}<div class="actions">{@render actions()}</div>{/if}
</div>

<style>
  .card-item {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 250px;
    box-sizing: border-box;
    padding: 12px 14px 10px;
    background: linear-gradient(180deg, #221d2b, #15121b);
    border: 1px solid #4a3f2a;
    border-top: 3px solid var(--rarity);
    border-radius: 6px;
    box-shadow: 0 8px 28px #000b;
  }
  .head {
    display: flex;
    gap: 12px;
    align-items: center;
  }
  .titles {
    min-width: 0;
  }
  .name {
    font-weight: bold;
    font-size: 1.05em;
    color: var(--rarity);
    line-height: 1.2;
  }
  .kind {
    margin-top: 2px;
    font-size: 0.8em;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .tag {
    align-self: flex-start;
    font-size: 0.72em;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--gold);
    border: 1px solid #4a3f2a;
    border-radius: 3px;
    padding: 1px 6px;
    margin-top: -2px;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding-top: 9px;
    border-top: 1px solid #ffffff14;
  }
  .sub {
    font-size: 0.72em;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--gold);
  }
  .row {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    font-size: 0.92em;
  }
  .damage {
    display: flex;
    align-items: baseline;
    gap: 6px;
  }
  .big {
    font-size: 1.5em;
    font-weight: bold;
  }
  .dtype {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.9em;
    color: var(--c);
  }
  .dtype i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--c);
    box-shadow: 0 0 6px var(--c);
    flex: none;
  }
  .extra {
    padding-left: 1px;
  }
  .effect {
    font-size: 0.9em;
  }
  .up {
    color: var(--green);
  }
  .down {
    color: #e06a6a;
  }
  footer {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding-top: 9px;
    border-top: 1px solid #ffffff14;
    font-size: 0.8em;
  }
  .rarity {
    color: var(--rarity);
  }
  .gold {
    color: var(--muted);
  }
  .actions {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
</style>

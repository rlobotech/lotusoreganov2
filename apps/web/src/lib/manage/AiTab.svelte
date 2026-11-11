<script lang="ts">
  import { WAIT_ID, WEAPON_ATTACK_ID, type AiRuleInfo, type MemberInfo } from '@game/shared';
  import { api } from '../api.ts';
  import { HoverTips } from '../hoverTips.svelte.ts';
  import { InventoryDnd, provideDnd } from '../inventory/dnd.svelte.ts';
  import CharacterPanel from '../inventory/CharacterPanel.svelte';
  import { DAMAGE_COLORS } from '../inventory/itemUi.ts';
  import ItemPopover from '../inventory/ItemPopover.svelte';
  import TeamStrip from '../inventory/TeamStrip.svelte';
  import { mineFirst } from '../members.ts';
  import { manage, session } from '../session.svelte.ts';
  import TipCard from '../TipCard.svelte';
  import {
    actionName,
    conditionsTip,
    effectiveTarget,
    shownConditions,
    TARGET_LABELS,
    toggled,
  } from './aiView.ts';
  import { cardAttr } from './skillTips.ts';
  import { initials } from './skillTree.ts';

  let { memberId = $bindable() }: { memberId: string | null } = $props();

  const party = $derived(session.party!);
  const members = $derived(mineFirst(party.members));
  const catalog = $derived(session.skills);
  let error = $state('');
  let scroller = $state<HTMLElement | null>(null);

  // The worn gear is only looked at here: items open their card but cannot be moved.
  provideDnd(
    new InventoryDnd({ move: () => undefined, quick: () => undefined, owns: () => false }),
  );
  const tips = new HoverTips();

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

  /** Saves the whole list of a hero (the rows are saved together). */
  async function save(m: MemberInfo, rows: AiRuleInfo[]) {
    if (!m.mine) return;
    error = await manage(() => api.setAi(party.id, m.id, rows));
  }

  const skillOf = (id: string) => catalog.find((s) => s.id === id);
  const color = (id: string) => {
    const t = skillOf(id)?.damageType;
    return t ? (DAMAGE_COLORS[t as keyof typeof DAMAGE_COLORS] ?? '') : '';
  };
  const glyph = (id: string) =>
    id === WEAPON_ATTACK_ID ? '⚔' : id === WAIT_ID ? '…' : initials(actionName(id, catalog));
  const iconTip = (id: string) =>
    id === WEAPON_ATTACK_ID
      ? 'Weapon attack\nThe basic attack of the weapon in hand.'
      : id === WAIT_ID
        ? 'Wait\nDoes nothing this turn. Nothing below it is tried.'
        : '';
</script>

<svelte:window onscroll={tips.hide} />

<div class="ai">
  <TeamStrip {members} selected={memberId} onselect={pick} />
  {#if error}<p class="bad">{error}</p>{/if}

  <div class="scroller" bind:this={scroller} onscroll={tips.hide}>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="grid"
      style:--n={members.length}
      onpointerover={tips.over}
      onpointerout={tips.out}
      onpointerdown={tips.down}
    >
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
        <section class="card box" class:sel={m.id === memberId}>
          <h4>
            AI <span class="count">{m.ai.length} rows</span>
          </h4>
          <ol class="rows">
            {#each m.ai as row, i (i)}
              {@const s = skillOf(row.skill)}
              {@const target = effectiveTarget(row, catalog)}
              {@const { chips, more } = shownConditions(row)}
              <li class="row" class:off={row.on === false}>
                <span class="num">{i + 1}</span>
                <button
                  class="sw"
                  class:on={row.on !== false}
                  disabled={!m.mine}
                  data-tip={row.on === false
                    ? 'Off\nThis row is skipped.'
                    : 'On\nClick to switch it off.'}
                  onclick={() => void save(m, toggled(m.ai, i))}
                >
                  {row.on === false ? 'Off' : 'On'}
                </button>
                <span
                  class="icon"
                  class:special={!s}
                  style:--c={color(row.skill) || 'var(--gold)'}
                  data-tip={s ? undefined : iconTip(row.skill) || actionName(row.skill, catalog)}
                  data-card={s ? cardAttr(s, m) : undefined}
                >
                  {glyph(row.skill)}
                </span>
                <span class="target" class:none={!target}>
                  {target ? TARGET_LABELS[target] : '–'}
                </span>
                <span class="conds" data-tip={conditionsTip(row)}>
                  {#each chips as c, k (k)}
                    <span class="chip" class:optional={c.optional}>{c.text}</span>
                  {/each}
                  {#if more > 0}<span class="chip more">+{more}</span>{/if}
                </span>
              </li>
            {:else}
              <li class="muted small empty">No rows: this hero does nothing in a fight.</li>
            {/each}
          </ol>
        </section>
      {/each}
    </div>
  </div>
</div>

<TipCard {tips} />
<ItemPopover worn={() => []} />

<style>
  .ai {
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
  /* One column per hero, as wide as an inventory panel, like the other tabs. */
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
    gap: 4px;
    padding: 8px 10px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  .card.sel {
    border-color: #6a5a2a;
  }
  .box {
    height: 520px;
    min-height: 0;
  }
  h4 {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin: 0;
    font-size: 11px;
    font-weight: normal;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--gold);
  }
  .count {
    letter-spacing: 0;
    color: var(--muted);
  }
  .rows {
    flex: 1 1 0;
    min-height: 0;
    margin: 0;
    padding: 0 2px 0 0;
    list-style: none;
    overflow-y: auto;
    scrollbar-width: thin;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  /* One line per row, like a gambit: number, On/Off, skill, target, conditions. */
  .row {
    display: grid;
    grid-template-columns: 14px 32px 32px 44px 1fr;
    align-items: center;
    gap: 5px;
    min-height: 40px;
    padding: 3px 5px;
    background: #14111a;
    border: 1px solid var(--line);
    border-left: 3px solid #4a6aa8;
    border-radius: 6px;
  }
  .row.off {
    opacity: 0.5;
    border-left-color: #555;
  }
  .num {
    font-size: 10px;
    color: var(--muted);
    text-align: right;
  }
  .sw {
    padding: 1px 0;
    font-size: 10px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    background: #2a2630;
    border: 1px solid var(--line);
    border-radius: 4px;
    color: var(--muted);
  }
  .sw.on {
    background: #1d3a1d;
    border-color: #3f8a3f;
    color: #9fe39f;
  }
  .icon {
    width: 32px;
    height: 32px;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    color: #fff;
    border: 2px solid var(--c);
    border-radius: 50%;
    background: color-mix(in srgb, var(--c) 28%, #14111a);
    cursor: help;
    user-select: none;
  }
  .icon.special {
    border-radius: 7px;
  }
  .target {
    font-size: 11px;
    color: var(--text);
    text-align: center;
  }
  .target.none {
    color: var(--muted);
  }
  .conds {
    display: flex;
    flex-wrap: wrap;
    gap: 3px;
    min-width: 0;
    cursor: help;
  }
  .chip {
    padding: 0 5px;
    font-size: 10px;
    line-height: 1.5;
    color: var(--text);
    background: #1f1b27;
    border: 1px solid #3a3446;
    border-radius: 8px;
  }
  .chip.optional {
    font-style: italic;
    border-style: dashed;
    color: var(--muted);
  }
  .chip.more {
    color: var(--gold);
  }
  .empty {
    padding: 8px 2px;
  }
  p {
    margin: 0;
  }
</style>

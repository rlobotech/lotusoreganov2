<script lang="ts">
  import type { MemberInfo, SkillInfo } from '@game/shared';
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
  import SkillTree from './SkillTree.svelte';
  import {
    availableGroups,
    clickAction,
    dropAction,
    hasRoom,
    slotsOf,
    type SkillMove,
  } from './skillBox.ts';
  import { SkillDnd, type HeldSkill } from './skillDnd.svelte.ts';
  import { cardAttr, SPELLBOOK_TIPS, skillTip, slotTip } from './skillTips.ts';

  let { memberId = $bindable() }: { memberId: string | null } = $props();

  const party = $derived(session.party!);
  const members = $derived(mineFirst(party.members));
  const catalog = $derived(session.skills);
  const info = (id: string) => catalog.find((s) => s.id === id);
  let error = $state('');
  let scroller = $state<HTMLElement | null>(null);
  /** The class tree each hero is looking at (the first tab until it picks another). */
  let treeOf = $state<Record<string, string>>({});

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

  async function apply(m: MemberInfo, id: string, move: SkillMove | null) {
    if (!move || !m.mine) return;
    // A full set of active skills: nothing happens.
    if (move === 'carry' && !hasRoom(m)) return;
    error = await manage(() =>
      move === 'carry' ? api.carrySkill(party.id, m.id, id) : api.putDownSkill(party.id, m.id, id),
    );
  }

  const dnd = new SkillDnd((held: HeldSkill, to) => {
    const m = party.members.find((x) => x.id === held.memberId);
    if (m) void apply(m, held.id, dropAction(held.from, to));
  });

  const color = (s: SkillInfo | undefined) =>
    s?.damageType ? (DAMAGE_COLORS[s.damageType as keyof typeof DAMAGE_COLORS] ?? '') : '';
  const levelOf = (m: MemberInfo, id: string) => m.skillLevels[id]?.level ?? 1;
</script>

<svelte:window onscroll={tips.hide} />

<div class="book">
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
      <!-- One row per box; every hero is a column, so the boxes line up across the party. -->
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
          <h4 data-tip={SPELLBOOK_TIPS.active}>
            Active skills <span class="count">{m.equipped.length}/{m.equipLimit}</span>
          </h4>
          <div
            class="active"
            class:valid={dnd.accepts(m.id, 'active')}
            class:hot={dnd.accepts(m.id, 'active') && dnd.over === 'active'}
            data-zone="active"
            data-member={m.id}
          >
            {#each slotsOf(m) as slot (slot.index)}
              {@const s = slot.skill ? info(slot.skill) : undefined}
              {#if slot.skill && s}
                {@const issue = m.skillIssues[slot.skill]}
                <div
                  class="slot full"
                  class:issue={!!issue}
                  class:lifted={dnd.dragging?.id === slot.skill && dnd.dragging.memberId === m.id}
                  style:--c={color(s) || 'var(--gold)'}
                  data-tip={skillTip(s, m)}
                  data-card={cardAttr(s, m, {
                    warn: issue ? `Cannot be used now: ${issue}.` : undefined,
                  })}
                  use:dnd.draggable={{
                    memberId: m.id,
                    id: slot.skill,
                    from: 'active',
                    movable: m.mine,
                    onclick: () => void apply(m, slot.skill!, clickAction('active', true)),
                  }}
                >
                  <span class="name">{s.name}</span>
                  <span class="lv">{levelOf(m, slot.skill)}</span>
                </div>
              {:else}
                <div class="slot" class:locked={slot.locked} data-tip={slotTip(slot.index, m)}>
                  {#if slot.locked}<span class="lock">locked</span>{/if}
                </div>
              {/if}
            {/each}
          </div>

          <h4 data-tip={SPELLBOOK_TIPS.available}>Available skills</h4>
          <div
            class="available"
            class:valid={dnd.accepts(m.id, 'available')}
            class:hot={dnd.accepts(m.id, 'available') && dnd.over === 'available'}
            data-zone="available"
            data-member={m.id}
          >
            {#each availableGroups(m, catalog) as g (g.cls)}
              <div class="group">
                <div
                  class="cls"
                  data-tip="{g.name} skills
Class level {g.level}. What this hero has learned of this class."
                >
                  {g.name}
                </div>
                {#each g.skills as s (s.id)}
                  {@const carried = m.equipped.includes(s.id)}
                  <div
                    class="slot full"
                    class:carried
                    style:--c={color(s) || 'var(--gold)'}
                    data-tip={skillTip(s, m)}
                    data-card={cardAttr(s, m)}
                    use:dnd.draggable={{
                      memberId: m.id,
                      id: s.id,
                      from: 'available',
                      movable: m.mine && !carried,
                      onclick: () => void apply(m, s.id, clickAction('available', carried)),
                    }}
                  >
                    <span class="name">{s.name}</span>
                    <span class="lv">{levelOf(m, s.id)}</span>
                  </div>
                {/each}
              </div>
            {:else}
              <p class="muted small empty">
                No skills to carry yet. Read a class book in the Inventory.
              </p>
            {/each}
          </div>
        </section>
      {/each}

      {#each members as m (m.id)}
        <section class="card treebox" class:sel={m.id === memberId}>
          <SkillTree
            member={m}
            {catalog}
            cls={treeOf[m.id] ?? ''}
            onselect={(c) => (treeOf = { ...treeOf, [m.id]: c })}
          />
        </section>
      {/each}
    </div>
  </div>
</div>

<TipCard {tips} />
<ItemPopover worn={() => []} />

<style>
  .book {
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
    gap: 4px;
    padding: 8px 10px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  .card.sel {
    border-color: #6a5a2a;
  }
  /* The skill box has its own size: the active skills stay where they are and only the list scrolls. */
  .box {
    height: 440px;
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
  /* The tree box is as tall as five rows of the tree and scrolls when a tree is longer. */
  .treebox {
    height: 400px;
    min-height: 0;
  }
  .count {
    letter-spacing: 0;
    color: var(--muted);
  }
  .active {
    flex: none;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 5px;
    padding: 4px;
    margin-bottom: 4px;
    border: 1px dashed transparent;
    border-radius: 6px;
  }
  .slot {
    position: relative;
    height: 50px;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 2px 3px;
    text-align: center;
    background: #0d0b10;
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  .slot.locked {
    opacity: 0.45;
    background: repeating-linear-gradient(135deg, #0d0b10, #0d0b10 5px, #15121a 5px, #15121a 10px);
  }
  .lock {
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  .slot.full {
    border-color: var(--c);
    touch-action: pan-y;
    user-select: none;
  }
  .slot.issue {
    border-color: #d05a5a;
    box-shadow: inset 0 0 0 1px #d05a5a;
  }
  .slot.lifted {
    opacity: 0.4;
  }
  .slot .name {
    font-size: 10px;
    line-height: 1.15;
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
  }
  .slot .lv {
    position: absolute;
    right: 3px;
    bottom: 1px;
    font-size: 9px;
    color: var(--gold);
  }
  /* The available skills are icons like the active ones: four to a row, a class heading between. */
  .available {
    flex: 1 1 0;
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    grid-auto-rows: min-content;
    gap: 6px;
    padding: 2px 4px 2px 2px;
    border: 1px dashed transparent;
    border-radius: 6px;
  }
  .valid {
    border-color: #5ab85a;
  }
  .hot {
    background: #1c2a1c;
  }
  /* A class heading sticks to the top while its own skills scroll past, and the next class pushes it away. */
  .group {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    grid-auto-rows: min-content;
    gap: 6px;
  }
  .cls {
    grid-column: 1 / -1;
    position: sticky;
    top: 0;
    z-index: 1;
    padding: 3px 2px 2px;
    background: var(--panel);
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: var(--gold);
    border-bottom: 1px solid var(--line);
  }
  .slot.carried {
    opacity: 0.4;
  }
  /* The available skills are twice the size of the active boxes. */
  .available .slot {
    height: 100px;
    padding: 4px 8px;
  }
  .available .slot .name {
    font-size: 15px;
    line-height: 1.2;
  }
  .available .slot .lv {
    right: 6px;
    bottom: 4px;
    font-size: 13px;
  }
  .empty {
    grid-column: 1 / -1;
    margin: 6px 2px;
  }
  [data-tip] {
    cursor: help;
  }
  .slot.full {
    cursor: grab;
  }
  .slot.carried {
    cursor: pointer;
  }
  p {
    margin: 0;
  }
</style>

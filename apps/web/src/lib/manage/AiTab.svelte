<script lang="ts">
  import type { AiRuleInfo, MemberInfo } from '@game/shared';
  import { api } from '../api.ts';
  import { HoverTips } from '../hoverTips.svelte.ts';
  import { InventoryDnd, provideDnd } from '../inventory/dnd.svelte.ts';
  import CharacterPanel from '../inventory/CharacterPanel.svelte';
  import ItemPopover from '../inventory/ItemPopover.svelte';
  import TeamStrip from '../inventory/TeamStrip.svelte';
  import { mineFirst } from '../members.ts';
  import { manage, session } from '../session.svelte.ts';
  import TipCard from '../TipCard.svelte';
  import AiBox from './AiBox.svelte';
  import FormationView from './FormationView.svelte';

  let { memberId = $bindable() }: { memberId: string | null } = $props();

  const party = $derived(session.party!);
  const members = $derived(mineFirst(party.members));
  const catalog = $derived(session.skills);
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

  /** The heroes' gear or the formation on top; remembered in this browser. */
  const VIEW_KEY = 'lotus.aiView';
  let formation = $state(
    (() => {
      try {
        return localStorage.getItem(VIEW_KEY) === 'formation';
      } catch {
        return false;
      }
    })(),
  );
  function toggleFormation() {
    formation = !formation;
    try {
      localStorage.setItem(VIEW_KEY, formation ? 'formation' : 'gear');
    } catch {
      /* not kept */
    }
  }

  /** The hero whose AI is open for editing: the other boxes hide and this one takes the width. */
  let editing = $state<string | null>(null);

  /** Saves the whole list of a hero (each row is confirmed on its own, the list goes together). */
  async function save(m: MemberInfo, rows: AiRuleInfo[], autoAdd?: boolean): Promise<string> {
    if (!m.mine) return '';
    return manage(() => api.setAi(party.id, m.id, rows, autoAdd));
  }

  async function reset(m: MemberInfo): Promise<string> {
    return manage(() => api.resetAi(party.id, m.id));
  }

  function edit(m: MemberInfo) {
    editing = editing === m.id ? null : m.id;
    if (editing) memberId = m.id;
  }
</script>

<svelte:window onscroll={tips.hide} />

<div class="ai">
  <div class="top">
    <TeamStrip {members} selected={memberId} onselect={pick} />
    <div class="side">
      <button
        type="button"
        class="view"
        class:on={formation}
        aria-pressed={formation}
        title={formation ? "Back to the heroes' gear" : 'Show where the heroes start a fight'}
        onclick={toggleFormation}
      >
        {formation ? 'Gear' : 'Formation'}
      </button>
    </div>
  </div>

  {#if formation}<FormationView {party} {members} />{/if}

  <div class="scroller" bind:this={scroller} onscroll={tips.hide}>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="grid"
      style:--n={members.length}
      onpointerover={tips.over}
      onpointerout={tips.out}
      onpointerdown={tips.down}
    >
      {#each formation ? [] : members as m (m.id)}
        <div
          class="cell"
          class:sel={m.id === memberId}
          class:dim={!!editing && editing !== m.id}
          data-member={m.id}
        >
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
        {#if !editing || editing === m.id}
          <AiBox
            member={m}
            {catalog}
            selected={m.id === memberId}
            editing={editing === m.id}
            save={(rows, autoAdd) => save(m, rows, autoAdd)}
            reset={() => reset(m)}
            onedit={() => edit(m)}
          />
        {/if}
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
  /* The hero strip in the middle, the view button on the right (like the Inventory). */
  /* The strip is as wide as in the other tabs; the button sits at its right end. */
  .top {
    flex: none;
    position: relative;
  }
  .side {
    position: absolute;
    right: 0;
    top: 50%;
    transform: translateY(-50%);
  }
  @media (max-width: 760px) {
    .top {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .side {
      position: static;
      transform: none;
      align-self: flex-end;
    }
  }
  .view {
    min-width: 96px;
  }
  .view.on {
    color: var(--gold);
    border-color: #6a5a2a;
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
  .cell.dim {
    opacity: 0.45;
    filter: grayscale(1);
  }
</style>

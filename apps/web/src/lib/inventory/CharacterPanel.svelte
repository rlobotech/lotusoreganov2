<script lang="ts">
  import type { MemberInfo } from '@game/shared';
  import { cap } from '../labels.ts';
  import BagGrid from './BagGrid.svelte';
  import CharacterFigure from './CharacterFigure.svelte';
  import { useDnd } from './dnd.svelte.ts';
  import { encodeTarget, type DropTarget } from './itemUi.ts';
  import ItemSlot from './ItemSlot.svelte';
  import { SLOT_LAYOUT } from './layout.ts';

  let {
    member,
    personalSize,
    active = false,
    onsendgold,
    onpick,
    level,
    compact = false,
  }: {
    member: MemberInfo;
    personalSize: number;
    active?: boolean;
    /** Opens the "send gold" dialog for this character. */
    onsendgold?: (member: MemberInfo) => void;
    /** Clicking the figure selects this character, or unselects it when it is the selected one. */
    onpick?: (member: MemberInfo) => void;
    /** The party's level, shown beside the race and class (the same for everyone in the party). */
    level?: number;
    /** No gold button and no personal bag: just the name, the worn gear and the figure. */
    compact?: boolean;
  } = $props();

  const SLOT = 40;
  const dnd = useDnd();
  /** A class book dropped on the figure is read by this hero. */
  const readOn: DropTarget = $derived({ kind: 'read', memberId: member.id });
  const valid = $derived(
    !!dnd?.dragging && dnd.canDropOn(dnd.dragging.item, readOn, dnd.dragging.from),
  );
  const hot = $derived(valid && !!dnd.over && encodeTarget(dnd.over) === encodeTarget(readOn));
</script>

<section class="panel" class:active class:other={!member.mine} data-member={member.id}>
  <header>
    <div class="top">
      <h3
        data-tip="{member.name}
{cap(member.race)} {cap(member.cls)}{level !== undefined ? `, level ${level}` : ''}"
      >
        {member.name}
      </h3>
      {#if !compact}
        <button
          class="gold"
          title={member.mine ? 'Send gold to another character' : `Send gold to ${member.name}`}
          onclick={() => onsendgold?.(member)}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="6.5" />
            <path d="M8 4.5v7M6 6.5c0-1.4 4-1.4 4 0s-4 1.2-4 2.8 4 1.4 4 0" />
          </svg>
          {member.gold}
        </button>
      {/if}
    </div>
    <div
      class="classline muted small"
      data-tip="{cap(member.race)} {cap(member.cls)}
Race and class. Classes differ by their skills; every hero has the same attributes to start with."
    >
      <span>
        {cap(member.race)}
        {cap(member.cls)}{member.mine ? '' : ' · other player'}
      </span>
      {#if level !== undefined}<span
          class="lvl"
          data-tip="Level {level}
The whole party shares one level. Each level above 1 gives 1 attribute point, +20 health, +1 physical and +1 magical damage."
          >Lvl {level}</span
        >{/if}
    </div>
  </header>

  <div class="doll">
    <div class="col left">
      {#each SLOT_LAYOUT.left as slot (slot)}
        <ItemSlot
          place={{ kind: 'equip', memberId: member.id, slot }}
          item={member.equipment[slot] ?? null}
          size={SLOT}
        />
      {/each}
    </div>
    <button
      class="figure"
      class:valid
      class:hot
      data-drop={encodeTarget(readOn)}
      aria-pressed={active}
      aria-label="{active ? 'Unselect' : 'Select'} {member.name}"
      title={active ? 'Unselect' : 'Select'}
      onclick={() => onpick?.(member)}
    >
      <CharacterFigure race={member.race} cls={member.cls} alive={member.alive} size={112} />
    </button>
    <div class="col right">
      {#each SLOT_LAYOUT.right as slot (slot)}
        <ItemSlot
          place={{ kind: 'equip', memberId: member.id, slot }}
          item={member.equipment[slot] ?? null}
          size={SLOT}
        />
      {/each}
    </div>
    <div class="bottom">
      {#each SLOT_LAYOUT.bottom as slot (slot)}
        <ItemSlot
          place={{ kind: 'equip', memberId: member.id, slot }}
          item={member.equipment[slot] ?? null}
          size={SLOT}
        />
      {/each}
    </div>
  </div>

  {#if !compact}
    <BagGrid
      title="Personal bag"
      items={member.bag}
      capacity={personalSize}
      place={{ kind: 'personal', memberId: member.id }}
      columns={5}
      size={SLOT}
    />
  {/if}
</section>

<style>
  /* Exactly as wide as five slots, so the personal bag lines up with both columns of gear. */
  .panel {
    flex: 0 0 auto;
    width: calc(5 * 46px + 4 * 3px + 2 * 10px + 2px);
    scroll-snap-align: start;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .active {
    border-color: #6a5a2a;
  }
  .other {
    background: #131118;
  }
  .classline {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 2px 8px;
  }
  .lvl {
    white-space: nowrap;
  }
  header {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  h3 {
    margin: 0;
    font-size: 1.17rem;
    color: var(--gold);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .gold {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 0;
    padding: 2px 7px;
    color: var(--gold-bright);
    flex: none;
    font-size: 12px;
    line-height: 1;
    /* Georgia's old-style numerals sit low in the box; lining numerals centre like the letters. */
    font-variant-numeric: lining-nums;
  }
  .gold svg {
    width: 13px;
    height: 13px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.2;
    stroke-linecap: round;
  }
  .doll {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 6px;
    align-items: start;
  }
  .col {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .figure {
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 100%;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 6px;
    cursor: pointer;
    background: radial-gradient(ellipse at 50% 85%, #2a2236 0%, transparent 70%);
  }
  .figure:hover {
    border-color: var(--line);
  }
  .figure.valid {
    border-color: #5ab85a;
  }
  .figure.hot {
    background: #1c2a1c;
    box-shadow: 0 0 0 2px #5ab85a;
  }
  .figure[aria-pressed='true'] {
    border-color: #6a5a2a;
    background: radial-gradient(ellipse at 50% 85%, #3d3350 0%, transparent 70%);
  }
  .bottom {
    grid-column: 1 / 4;
    display: flex;
    justify-content: center;
    gap: 12px;
  }
</style>

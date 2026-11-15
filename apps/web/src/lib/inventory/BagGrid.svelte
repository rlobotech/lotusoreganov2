<script lang="ts">
  import type { ItemInfo } from '@game/shared';
  import { useDnd } from './dnd.svelte.ts';
  import ItemSlot from './ItemSlot.svelte';
  import { encodeTarget, samePlace, type ItemPlace } from './itemUi.ts';

  let {
    items,
    capacity,
    place,
    columns = 8,
    size = 40,
    title = '',
    center = false,
  }: {
    items: ItemInfo[];
    capacity: number;
    /** The bag this grid shows: dropping anywhere on it moves the item into this bag. */
    place: Extract<ItemPlace, { kind: 'bag' | 'personal' }>;
    columns?: number;
    size?: number;
    title?: string;
    /** Centers the grid in its container (a bag with a fixed number of columns). */
    center?: boolean;
  } = $props();

  const dnd = useDnd();
  // Items beyond the capacity (it can shrink) still show, so nothing is ever hidden.
  const cells = $derived(Math.max(capacity, items.length));
  const valid = $derived(
    !!dnd.dragging &&
      dnd.canDropOn(dnd.dragging.item, place, dnd.dragging.from) &&
      !samePlace(dnd.dragging.from, place),
  );
  const hot = $derived(valid && !!dnd.over && encodeTarget(dnd.over) === encodeTarget(place));
  const full = $derived(items.length >= capacity);
</script>

<div class="bag" class:valid class:hot class:center data-drop={encodeTarget(place)}>
  {#if title}
    <div class="title">
      <span>{title}</span>
      <span class="muted small" class:warn={full}>{items.length} / {capacity}</span>
    </div>
  {/if}
  <div class="grid" style:--cell="{size + 6}px" style:--cols={columns}>
    {#each { length: cells } as _, i (i)}
      <ItemSlot {place} item={items[i] ?? null} {size} droppable={false} />
    {/each}
  </div>
</div>

<style>
  .bag {
    padding: 0;
    border-radius: 6px;
    min-width: 0;
  }
  /* Highlights are shadows, not borders, so they never change the width the slots line up in. */
  .valid {
    box-shadow: 0 0 0 1px #c9a24a66;
  }
  .hot {
    box-shadow: 0 0 0 1px var(--gold-bright);
    background: #2a241222;
  }
  .title {
    display: flex;
    justify-content: space-between;
    margin-bottom: 6px;
    color: var(--gold);
  }
  .warn {
    color: #e08a4a;
  }
  .center .grid {
    justify-content: center;
    margin-inline: auto;
  }
  .grid {
    display: grid;
    gap: 3px;
    justify-content: start;
    /* As many columns as fit, never more than asked for. */
    grid-template-columns: repeat(auto-fill, var(--cell));
    max-width: calc(var(--cols) * (var(--cell) + 3px));
  }
</style>

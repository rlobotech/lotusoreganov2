<script lang="ts">
  import type { ItemInfo } from '@game/shared';
  import type { Snippet } from 'svelte';
  import { useDnd, type Held } from './dnd.svelte.ts';
  import { placeTooltip } from './gesture.ts';
  import ItemCard from './ItemCard.svelte';

  let {
    worn,
    actions: extra,
  }: {
    /** What the selected character wears in the slot(s) of an item (empty when there is nothing). */
    worn: (item: ItemInfo) => Array<{ item: ItemInfo; by: string }>;
    /** Buttons for the open card (Equip, Move, Favorite...). */
    actions?: Snippet<[Held, () => void]>;
  } = $props();

  const dnd = useDnd();
  const hovered = $derived(dnd.selected ? null : dnd.hovered);
  let tip = $state<HTMLElement | null>(null);
  let pos = $state({ x: 0, y: 0 });

  // Place the tooltip next to its item once it has a size.
  $effect(() => {
    if (!hovered || !tip) return;
    const r = tip.getBoundingClientRect();
    pos = placeTooltip(
      hovered.rect,
      { w: r.width, h: r.height },
      { w: innerWidth, h: innerHeight },
    );
  });

  const close = () => dnd.select(null);
  /** The worn items to show beside an item (never the item itself). */
  const others = (item: ItemInfo) => worn(item).filter((w) => w.item.id !== item.id);
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape') close();
  }}
/>

{#if hovered}
  <div class="tip" bind:this={tip} style:left="{pos.x}px" style:top="{pos.y}px">
    <ItemCard item={hovered.item} />
    {#each others(hovered.item) as w (w.item.id)}
      <ItemCard item={w.item} wornBy={w.by} />
    {/each}
  </div>
{/if}

{#if dnd.selected}
  {@const sel = dnd.selected}
  <button class="scrim" aria-label="Close item card" onclick={close}></button>
  <div class="sheet" role="dialog" aria-label={sel.item.name}>
    <ItemCard item={sel.item}>
      {#snippet actions()}
        {#if extra}{@render extra(sel, close)}{/if}
        <button onclick={close}>Close</button>
      {/snippet}
    </ItemCard>
    {#each others(sel.item) as w (w.item.id)}
      <ItemCard item={w.item} wornBy={w.by} />
    {/each}
  </div>
{/if}

<style>
  .tip,
  .sheet {
    position: fixed;
    z-index: 900;
    display: flex;
    gap: 8px;
    align-items: flex-start;
  }
  .tip {
    pointer-events: none;
  }
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 800;
    background: #0006;
    border: 0;
    border-radius: 0;
    padding: 0;
  }
  .sheet {
    left: 50%;
    bottom: max(12px, env(safe-area-inset-bottom));
    transform: translateX(-50%);
    max-width: calc(100vw - 16px);
    max-height: calc(100vh - 24px);
    overflow: auto;
  }
</style>

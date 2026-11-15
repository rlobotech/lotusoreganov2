<script module lang="ts">
  import type { ItemInfo } from '@game/shared';

  /** The item under the mouse and where its element is, for screens without drag and drop. */
  export class ItemHoverState {
    item = $state.raw<ItemInfo | null>(null);
    rect = $state.raw<{ left: number; top: number; right: number; bottom: number } | null>(null);

    /** Svelte action: hovering the element shows the card of `item`. */
    hover = (node: HTMLElement, item: ItemInfo) => {
      let current = item;
      const enter = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return;
        const r = node.getBoundingClientRect();
        this.item = current;
        this.rect = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      };
      const leave = () => {
        if (this.item === current) this.item = null;
      };
      node.addEventListener('pointerenter', enter);
      node.addEventListener('pointerleave', leave);
      return {
        update: (next: ItemInfo) => (current = next),
        destroy: () => {
          leave();
          node.removeEventListener('pointerenter', enter);
          node.removeEventListener('pointerleave', leave);
        },
      };
    };
  }
</script>

<script lang="ts">
  import { placeTooltip } from './gesture.ts';
  import ItemCard from './ItemCard.svelte';

  /** Draws the card of the hovered item next to it. */
  let { state: hs }: { state: ItemHoverState } = $props();
  let el = $state<HTMLElement | null>(null);
  let pos = $state({ x: 0, y: 0 });

  $effect(() => {
    if (!hs.item || !hs.rect || !el) return;
    const r = el.getBoundingClientRect();
    pos = placeTooltip(hs.rect, { w: r.width, h: r.height }, { w: innerWidth, h: innerHeight });
  });
</script>

{#if hs.item && hs.rect}
  <div class="tip" bind:this={el} style:left="{pos.x}px" style:top="{pos.y}px">
    <ItemCard item={hs.item} />
  </div>
{/if}

<style>
  .tip {
    position: fixed;
    z-index: 80;
    pointer-events: none;
  }
</style>

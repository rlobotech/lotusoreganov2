<script module lang="ts">
  // Sprites that returned an error once are not requested again.
  const missing = new Set<string>();
</script>

<script lang="ts">
  import type { CaravanKindName } from '@game/shared';
  import { caravanSprites } from './caravanView.ts';

  /**
   * The picture of a caravan slot: the sprite of the worn tier, else the nearest lower tier that
   * exists, else the plain sprite of the kind, else an outline with the slot name.
   */
  let { kind, tier = 0, label }: { kind: CaravanKindName; tier?: number; label: string } = $props();

  const urls = $derived(caravanSprites(kind, tier));
  const firstUsable = () => urls.findIndex((u) => !missing.has(u));
  let step = $state(-1);
  $effect(() => {
    void urls;
    step = firstUsable();
  });
  const url = $derived(step >= 0 ? urls[step] : undefined);
</script>

<div class="art" class:empty={!url}>
  {#if url}
    <img
      src={url}
      alt=""
      draggable="false"
      onerror={() => {
        missing.add(url);
        step = firstUsable();
      }}
    />
  {:else}
    <span>{label}</span>
  {/if}
</div>

<style>
  .art {
    width: 100%;
    aspect-ratio: 3 / 4;
    max-height: 170px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: radial-gradient(circle at 50% 70%, #2a2236, #120f17 75%);
    overflow: hidden;
  }
  .art.empty {
    border-style: dashed;
    color: var(--muted);
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    image-rendering: pixelated;
  }
</style>

<script module lang="ts">
  // Portraits that returned an error once are not requested again.
  const missing = new Set<string>();
</script>

<script lang="ts">
  import CharacterFigure from './CharacterFigure.svelte';

  /** The drawn portrait of a hero (portraits/<race>_<class>.png) when it exists, else its figure. */
  let {
    race,
    cls,
    size = 44,
    alive = true,
  }: { race: string; cls: string; size?: number; alive?: boolean } = $props();

  const url = $derived(`/portraits/${race}_${cls}.png`);
  let failedUrl = $state('');
  const usePortrait = $derived(failedUrl !== url && !missing.has(url));
</script>

{#if usePortrait}
  <img
    class="hp"
    class:dead={!alive}
    src={url}
    alt=""
    draggable="false"
    style="width:{size}px;height:{size}px"
    onerror={() => {
      missing.add(url);
      failedUrl = url;
    }}
  />
{:else}
  <CharacterFigure {race} {cls} {size} {alive} />
{/if}

<style>
  .hp {
    flex: none;
    display: block;
    image-rendering: pixelated;
  }
  .dead {
    filter: grayscale(1) brightness(0.6);
  }
</style>

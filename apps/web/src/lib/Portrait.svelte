<script lang="ts">
  import { portraitSources } from './portrait.ts';

  let {
    name,
    sprite,
    team,
    size = 32,
  }: { name: string; sprite: string | null; team: 'party' | 'enemy'; size?: number } = $props();

  const sources = $derived(portraitSources(sprite));
  /** Which source is being tried: the drawn portrait, then the crop of the front sprite, then the badge. */
  let step = $state(0);
  $effect(() => {
    void sprite;
    step = 0;
  });
  const source = $derived(sources[step] ?? null);
</script>

<span
  class="portrait"
  class:enemy={team === 'enemy'}
  style="width:{size}px;height:{size}px"
  title={name}
>
  {#if source}
    <img
      src={source.url}
      alt={name}
      style={source.crop
        ? `width:${size * source.crop.zoom}px;height:${size * source.crop.zoom}px;left:${-size * source.crop.x}px;top:${-size * source.crop.y}px`
        : `width:${size}px;height:${size}px`}
      onerror={() => (step += 1)}
    />
  {:else}
    <span class="badge" style="font-size:{Math.round(size * 0.5)}px"
      >{name.charAt(0).toUpperCase()}</span
    >
  {/if}
</span>

<style>
  .portrait {
    position: relative;
    display: inline-block;
    overflow: hidden;
    flex: none;
    background: #1f1b27;
    border: 2px solid var(--green);
    border-radius: 4px;
    box-sizing: border-box;
  }
  .portrait.enemy {
    border-color: var(--red);
  }
  img {
    position: absolute;
    image-rendering: pixelated;
    max-width: none;
  }
  .badge {
    display: flex;
    width: 100%;
    height: 100%;
    align-items: center;
    justify-content: center;
    color: var(--text);
    font-weight: bold;
  }
</style>

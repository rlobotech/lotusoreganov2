<script module lang="ts">
  /** Picture addresses that failed to load. Shared, so a portrait drawn again starts from a source that works instead of flashing the missing ones first. */
  const missing = new Set<string>();
</script>

<script lang="ts">
  import { portraitSources } from './portrait.ts';

  let {
    name,
    sprite,
    team,
    size = 32,
  }: { name: string; sprite: string | null; team: 'party' | 'enemy'; size?: number } = $props();

  const sources = $derived(portraitSources(sprite));
  const firstUsable = () => {
    const i = sources.findIndex((s) => !missing.has(s.url));
    return i < 0 ? sources.length : i;
  };
  /** Which source is being tried: the drawn portrait, then the crop of the front sprite, then the badge. */
  let step = $state(firstUsable());
  $effect(() => {
    void sprite;
    step = firstUsable();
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
      alt=""
      style={source.crop
        ? `width:${size * source.crop.zoom}px;height:${size * source.crop.zoom}px;left:${-size * source.crop.x}px;top:${-size * source.crop.y}px`
        : `width:${size}px;height:${size}px`}
      onerror={() => {
        missing.add(source?.url ?? '');
        step = firstUsable();
      }}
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

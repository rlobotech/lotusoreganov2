<script lang="ts">
  import type { HoverTips } from './hoverTips.svelte.ts';

  let { tips }: { tips: HoverTips } = $props();
  let el = $state<HTMLElement | null>(null);

  $effect(() => {
    if (tips.rect && el) tips.place(el);
  });
</script>

{#if tips.text && tips.rect}
  <div class="tipcard" bind:this={el} style="left:{tips.pos.x}px;top:{tips.pos.y}px" role="tooltip">
    {#each tips.text.split('\n') as line, i}
      {#if i === 0}<strong>{line}</strong>{:else}<span>{line}</span>{/if}
    {/each}
  </div>
{/if}

<style>
  .tipcard {
    position: fixed;
    z-index: 80;
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: max-content;
    max-width: 300px;
    padding: 8px 10px;
    background: rgba(13, 11, 16, 0.97);
    border: 1px solid var(--gold);
    border-radius: 8px;
    font-size: 12px;
    line-height: 1.35;
    pointer-events: none;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5);
  }
  strong {
    color: var(--gold);
  }
  span {
    color: var(--text);
  }
</style>

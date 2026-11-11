<script lang="ts">
  import TeamStrip from '../inventory/TeamStrip.svelte';
  import { mineFirst } from '../members.ts';
  import { session } from '../session.svelte.ts';

  let { what, onpick }: { what: string; onpick: (id: string) => void } = $props();
  const members = $derived(mineFirst(session.party?.members ?? []));
</script>

<TeamStrip {members} selected={null} onselect={onpick} />
<p class="muted hint">Pick a hero to see their {what}.</p>

<style>
  .hint {
    margin: 18px 0 0;
    text-align: center;
  }
</style>

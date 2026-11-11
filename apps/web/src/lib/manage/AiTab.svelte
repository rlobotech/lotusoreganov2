<script lang="ts">
  import { WAIT_ID, WEAPON_ATTACK_ID } from '@game/shared';
  import { api } from '../api.ts';
  import { manage, session } from '../session.svelte.ts';
  import MemberChips from './MemberChips.svelte';

  let { memberId = $bindable() }: { memberId: string } = $props();

  const party = $derived(session.party!);
  const m = $derived(party.members.find((x) => x.id === memberId) ?? party.members[0]!);
  let error = $state('');

  const nameOf = (id: string) =>
    id === WEAPON_ATTACK_ID
      ? 'Weapon attack'
      : id === WAIT_ID
        ? 'Wait'
        : (session.skills.find((s) => s.id === id)?.name ?? id);

  async function reset() {
    error = await manage(() => api.resetAi(party.id, m.id));
  }
</script>

<!-- A plain list until the AI tab is rebuilt (the rows themselves are already the new ones). -->
<div class="ai">
  <MemberChips bind:selected={memberId} />
  {#if error}<p class="bad">{error}</p>{/if}
  <ol>
    {#each m.ai as row, i (i)}
      <li class:off={row.on === false}>
        {nameOf(row.skill)}
        <span class="muted small">
          {row.target ?? ''}
          {row.conditions?.length ? `${row.conditions.length} condition(s)` : ''}
        </span>
      </li>
    {/each}
  </ol>
  {#if m.mine}<button onclick={reset}>Set default AI</button>{/if}
</div>

<style>
  .ai {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  ol {
    margin: 0;
    padding-left: 22px;
  }
  .off {
    opacity: 0.5;
  }
</style>

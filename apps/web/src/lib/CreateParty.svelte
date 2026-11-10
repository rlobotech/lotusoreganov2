<script lang="ts">
  import { api, ApiError } from './api.ts';
  import CharacterFigure from './inventory/CharacterFigure.svelte';
  import { session } from './session.svelte.ts';

  let { slot, onback, oncreated }: { slot: number; onback: () => void; oncreated: () => void } =
    $props();

  const RACES = ['human', 'elf', 'dwarf', 'orc'];
  const CLASSES = [
    'warrior',
    'barbarian',
    'paladin',
    'priest',
    'mage',
    'warlock',
    'necromancer',
    'shaman',
    'druid',
    'ranger',
    'rogue',
  ];

  let name = $state('The Wanderers');
  let members = $state([
    { name: 'Brann', race: 'dwarf', cls: 'warrior' },
    { name: 'Lyra', race: 'elf', cls: 'mage' },
    { name: 'Odo', race: 'human', cls: 'priest' },
    { name: 'Kesh', race: 'orc', cls: 'ranger' },
  ]);
  let busy = $state(false);
  let error = $state('');

  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  async function submit(e: Event) {
    e.preventDefault();
    busy = true;
    error = '';
    try {
      const { party } = await api.createParty({ name, slot, members });
      session.party = party;
      oncreated();
    } catch (err) {
      error = err instanceof ApiError ? err.message : 'Could not reach the server.';
    } finally {
      busy = false;
    }
  }
</script>

<form class="create" onsubmit={submit}>
  <h2>New game <span class="slotno">Slot {slot}</span></h2>
  <p class="muted">
    Your party hunts, explores and fights on its own, even while you are away. Choose 4 or 5
    adventurers.
  </p>
  <label>
    Party name
    <input type="text" bind:value={name} minlength="2" maxlength="30" required />
  </label>

  {#each members as m, i}
    <div class="member">
      <!-- The front view of the hero; a placeholder figure shows when there is no art yet. -->
      <CharacterFigure race={m.race} cls={m.cls} size={48} />
      <input type="text" bind:value={m.name} maxlength="20" required aria-label="Name" />
      <select bind:value={m.race} aria-label="Race">
        {#each RACES as r}<option value={r}>{cap(r)}</option>{/each}
      </select>
      <select bind:value={m.cls} aria-label="Class">
        {#each CLASSES as c}<option value={c}>{cap(c)}</option>{/each}
      </select>
      {#if i >= 4}
        <button type="button" onclick={() => members.splice(i, 1)} aria-label="Remove">
          &times;
        </button>
      {:else}
        <span></span>
      {/if}
    </div>
  {/each}
  {#if members.length < 5}
    <button
      type="button"
      onclick={() => members.push({ name: 'Wren', race: 'human', cls: 'rogue' })}
    >
      Add a 5th hero
    </button>
  {/if}

  {#if error}<p class="error">{error}</p>{/if}
  <div class="actions">
    <button type="button" onclick={onback}>Back</button>
    <button class="primary" type="submit" disabled={busy}>
      {busy ? 'Setting out...' : 'Begin the journey'}
    </button>
  </div>
</form>

<style>
  .create {
    display: flex;
    flex-direction: column;
    gap: 12px;
    max-width: 560px;
    margin: 2vh auto 0;
    padding: 20px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  .muted {
    color: var(--muted);
    font-size: 13px;
    margin: 0;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 14px;
    color: var(--muted);
  }
  label input[type='text'] {
    color: var(--text);
    font-size: 16px;
  }
  .member {
    display: grid;
    grid-template-columns: 48px 1fr 100px 100px 44px;
    gap: 6px;
    align-items: center;
  }
  select {
    font: inherit;
    color: var(--text);
    background: var(--panel-2);
    border: 1px solid var(--line);
    border-radius: 6px;
    min-height: 44px;
    padding: 0 6px;
  }
  .actions {
    display: flex;
    gap: 10px;
    justify-content: space-between;
  }
  .slotno {
    font-size: 13px;
    color: var(--muted);
    margin-left: 8px;
  }
  .error {
    color: #ff8a8a;
    margin: 0;
    font-size: 14px;
  }
  @media (max-width: 480px) {
    .member {
      grid-template-columns: 48px 1fr 1fr 44px;
    }
    .member input {
      grid-column: 2 / -1;
    }
  }
</style>

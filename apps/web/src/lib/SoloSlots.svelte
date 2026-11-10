<script lang="ts">
  import type { SlotInfo } from '@game/shared';
  import { onMount } from 'svelte';
  import { api, ApiError } from './api.ts';
  import CharacterFigure from './inventory/CharacterFigure.svelte';

  let {
    onopen,
    onnew,
    onback,
  }: {
    onopen: (partyId: string) => void;
    onnew: (slot: number) => void;
    onback: () => void;
  } = $props();

  let slots = $state<SlotInfo[] | null>(null);
  let error = $state('');

  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  export async function load() {
    try {
      slots = (await api.slots()).slots;
    } catch (err) {
      error = err instanceof ApiError ? err.message : 'Could not reach the server.';
    }
  }
  onMount(load);
</script>

<section class="solo">
  <div class="head">
    <button onclick={onback}>&larr; Back</button>
    <h2>Play Solo</h2>
  </div>

  {#if error}
    <p class="error">{error}</p>
  {:else if !slots}
    <p class="muted">Loading...</p>
  {:else}
    <div class="slots">
      {#each slots as s (s.slot)}
        <div class="slot" data-slot={s.slot}>
          {#if s.party}
            {@const p = s.party}
            <button class="open" onclick={() => onopen(p.id)}>
              <span class="top">
                <strong class="pname">{p.name}</strong>
                <span class="level">Level {p.level}</span>
              </span>
              <span class="members">
                {#each p.members as m}
                  <span class="member">
                    <CharacterFigure race={m.race} cls={m.cls} size={48} />
                    <span class="mname">{m.name}</span>
                    <span class="mclass">{cap(m.race)} {cap(m.cls)}</span>
                  </span>
                {/each}
              </span>
            </button>
          {:else}
            <div class="empty">
              <span class="label">Slot {s.slot}</span>
              <button class="primary" onclick={() => onnew(s.slot)}>New Game</button>
            </div>
          {/if}
        </div>
      {/each}
    </div>
  {/if}
</section>

<style>
  .solo {
    display: flex;
    flex-direction: column;
    gap: 14px;
    max-width: 640px;
    margin: 2vh auto 0;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  h2 {
    margin: 0;
    color: var(--gold);
  }
  .muted,
  .error {
    text-align: center;
    margin: 0;
  }
  .muted {
    color: var(--muted);
  }
  .error {
    color: #ff8a8a;
  }
  .slots {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .slot {
    position: relative;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 10px;
    min-height: 120px;
  }
  .open {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
    height: 100%;
    padding: 12px 14px;
    text-align: left;
    background: transparent;
    border: 0;
    border-radius: 10px;
    cursor: pointer;
  }
  .open:hover {
    background: var(--panel-2);
  }
  .top {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    align-items: baseline;
  }
  .pname {
    color: var(--gold);
    font-size: 17px;
  }
  .level {
    color: var(--muted);
    font-size: 14px;
  }
  .members {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .member {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 100px;
    text-align: center;
    gap: 2px;
  }
  .mname {
    color: var(--text);
    font-size: 13px;
    overflow-wrap: anywhere;
  }
  .mclass {
    color: var(--muted);
    font-size: 11px;
  }
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    min-height: 120px;
  }
  .label {
    color: var(--muted);
    font-size: 13px;
  }
</style>

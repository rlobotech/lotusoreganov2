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
  let confirming = $state<{ id: string; name: string } | null>(null);
  let deleting = $state(false);
  let deleteError = $state('');

  async function confirmDelete() {
    if (!confirming) return;
    deleting = true;
    deleteError = '';
    try {
      await api.deleteParty(confirming.id);
      confirming = null;
      await load();
    } catch (err) {
      deleteError = err instanceof ApiError ? err.message : 'Could not reach the server.';
    } finally {
      deleting = false;
    }
  }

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
            <button
              class="trash"
              title="Delete this save"
              aria-label="Delete {p.name}"
              onclick={() => {
                deleteError = '';
                confirming = { id: p.id, name: p.name };
              }}
            >
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6" />
              </svg>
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

{#if confirming}
  <div class="backdrop" role="presentation">
    <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="del-title">
      <h3 id="del-title">Delete "{confirming.name}"?</h3>
      <p>
        This removes the characters, replays and history of this save for good. It cannot be undone.
      </p>
      {#if deleteError}<p class="error">{deleteError}</p>{/if}
      <div class="buttons">
        <button onclick={() => (confirming = null)} disabled={deleting}>Cancel</button>
        <button class="danger" onclick={confirmDelete} disabled={deleting}>
          {deleting ? 'Deleting...' : 'Delete'}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .trash {
    position: absolute;
    top: 10px;
    right: 12px;
    min-height: 0;
    min-width: 0;
    padding: 4px 6px;
    background: var(--panel-2);
    color: var(--muted);
  }
  .trash:hover {
    color: #ff8a8a;
  }
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.6);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    z-index: 50;
  }
  .dialog {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 18px;
    max-width: 380px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .dialog h3 {
    margin: 0;
    color: var(--gold);
  }
  .dialog p {
    margin: 0;
    font-size: 14px;
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
  }
  .danger {
    background: #7a2323;
    border-color: #a33;
    color: #fff;
  }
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
    min-height: 28px;
    padding-right: 52px;
    display: flex;
    justify-content: space-between;
    gap: 10px;
    align-items: center;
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

<script lang="ts">
  import type { PartySummary } from '@game/shared';
  import { caravanEffect } from '../caravanText.ts';
  import CaravanSprite from './CaravanSprite.svelte';
  import { CARAVAN_SLOTS, petBusy, petStatus } from './caravanView.ts';
  import ItemSlot from './ItemSlot.svelte';

  /** The party's caravan: four slots, each an item square beside the picture of what is worn. */
  let { party }: { party: PartySummary } = $props();

  let now = $state(Date.now());
  // A clock for the pet's countdown while it is out.
  $effect(() => {
    if (!party.pet.trip) return;
    const id = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(id);
  });
</script>

<section class="caravan" aria-label="Caravan">
  <div class="head">
    <span class="title">Caravan</span>
    <span class="muted small">
      Shared by the whole party. Drag an accessory from the shared bag onto its slot; drag it back
      to take it off.
    </span>
  </div>
  <div class="slots">
    {#each CARAVAN_SLOTS as s (s.kind)}
      {@const it = party.caravan[s.kind] ?? null}
      {@const busy = s.kind === 'pet' && !!it && petBusy(party.pet)}
      <div class="slot">
        <div class="pair">
          <div class="side">
            <ItemSlot
              place={{ kind: 'caravan', slot: s.kind }}
              item={it}
              size={40}
              hint={s.label[0]}
            />
          </div>
          <CaravanSprite kind={s.kind} tier={it?.caravan?.tier ?? 0} label={s.label} />
        </div>
        <div class="info">
          <div class="name">
            {s.label}
            {#if it?.caravan}<span class="tier">Tier {it.caravan.tier}</span>{/if}
          </div>
          <div class="muted small">
            {it?.caravan ? caravanEffect(it.caravan, party.caravanTiers) : `Empty: ${s.hint}`}
          </div>
          {#if s.kind === 'pet' && it}
            {@const status = petStatus(party.pet, now)}
            {#if status}<div class="pet small">{status}</div>{/if}
            {#if busy}<div class="muted small">Busy: it cannot be taken off now.</div>{/if}
          {/if}
        </div>
      </div>
    {/each}
  </div>
</section>

<style>
  .caravan {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  .head {
    display: flex;
    align-items: baseline;
    gap: 12px;
    flex-wrap: wrap;
  }
  .title {
    color: var(--gold);
  }
  .slots {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 14px;
  }
  .slot {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }
  .pair {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 10px;
  }
  .info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding-left: 56px;
  }
  .name {
    color: var(--text);
  }
  .tier {
    margin-left: 6px;
    font-size: 11px;
    color: var(--gold);
  }
  .pet {
    color: #9fc3ff;
  }
</style>

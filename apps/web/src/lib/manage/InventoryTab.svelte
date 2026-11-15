<script lang="ts">
  import type { ItemInfo, MemberInfo, SlotName } from '@game/shared';
  import { api } from '../api.ts';
  import BagGrid from '../inventory/BagGrid.svelte';
  import CaravanView from '../inventory/CaravanView.svelte';
  import { petBusy } from '../inventory/caravanView.ts';
  import CharacterPanel from '../inventory/CharacterPanel.svelte';
  import { newSkillNames, readProblem } from '../inventory/books.ts';
  import { InventoryDnd, provideDnd, type Held } from '../inventory/dnd.svelte.ts';
  import ItemPopover from '../inventory/ItemPopover.svelte';
  import { wornInSameSlot, type DropTarget, type ItemPlace } from '../inventory/itemUi.ts';
  import TeamStrip from '../inventory/TeamStrip.svelte';
  import { mineFirst } from '../members.ts';
  import { manage, session } from '../session.svelte.ts';
  import SendGold from './SendGold.svelte';

  let { memberId = $bindable() }: { memberId: string | null } = $props();

  const party = $derived(session.party!);
  const members = $derived(mineFirst(party.members));
  /** The selected hero, or nobody (the default). */
  const focus = $derived(members.find((m) => m.id === memberId) ?? null);
  let error = $state('');
  /** What the last book taught, shown in green until the next action. */
  let notice = $state('');
  let panels = $state<HTMLElement | null>(null);
  let sending = $state<MemberInfo | null>(null);

  async function run(call: Parameters<typeof manage>[0]) {
    notice = '';
    error = await manage(call);
  }

  /** A hero reads a class book: it learns row 1 of that class tree and the book is used up. */
  async function read(item: ItemInfo, memberId: string) {
    const hero = party.members.find((m) => m.id === memberId);
    if (!hero) return;
    const problem = readProblem(hero, item, session.skills);
    if (problem) {
      notice = '';
      error = problem;
      return;
    }
    const gained = newSkillNames(hero, item, session.skills);
    await run(() => api.learn(party.id, memberId, item.id));
    if (!error) notice = `${hero.name} learned ${gained.join(', ') || item.name}.`;
  }

  /** Drops: a book on a hero is read, an accessory on its caravan slot is worn, one taken off the caravan goes to the bag. */
  const move = (item: ItemInfo, to: DropTarget, from?: ItemPlace) => {
    if (to.kind === 'read') return read(item, to.memberId);
    if (to.kind === 'caravan') return run(() => api.equipCaravan(party.id, item.id));
    if (from?.kind === 'caravan') return run(() => api.unequipCaravan(party.id, from.slot));
    return run(() => api.moveItem(party.id, item.id, to));
  };
  const owns = (id: string) => party.members.find((m) => m.id === id)?.mine ?? false;

  const dnd = new InventoryDnd({
    move: (item, from, to) => void move(item, to, from),
    owns,
    worn: (memberId, slot) =>
      party.members.find((m) => m.id === memberId)?.equipment[slot as SlotName],
    // Double or right click: wear it, or send a worn item back to the bags.
    quick: (item, from) => {
      if (from.kind === 'caravan') {
        void move(item, { kind: 'bag' }, from);
      } else if (item.caravan && from.kind === 'bag') {
        void move(item, { kind: 'caravan', slot: item.caravan.kind });
      } else if (from.kind === 'equip') {
        const bagFull = party.bag.length >= party.bagSize;
        void move(item, bagFull ? { kind: 'personal', memberId: from.memberId } : { kind: 'bag' });
      } else if (item.slot && focus?.mine) {
        void move(item, { kind: 'equip', memberId: focus.id });
      }
    },
  });
  provideDnd(dnd);

  /** What the focused character wears in the slot(s) of an item, shown beside it. */
  const wornFor = (item: ItemInfo) =>
    focus ? wornInSameSlot(item, focus.equipment).map((w) => ({ item: w, by: focus.name })) : [];

  const ownerOf = (from: ItemPlace) =>
    from.kind === 'bag' || from.kind === 'caravan' ? null : from.memberId;

  /** The hero cards or the caravan in the middle; remembered in this browser. */
  const VIEW_KEY = 'lotus.inventoryView';
  let view = $state<'heroes' | 'caravan'>(
    (() => {
      try {
        return localStorage.getItem(VIEW_KEY) === 'caravan' ? 'caravan' : 'heroes';
      } catch {
        return 'heroes';
      }
    })(),
  );
  function toggleView() {
    view = view === 'caravan' ? 'heroes' : 'caravan';
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      /* not kept */
    }
  }

  /** Selects a hero, or unselects it when it is already the selected one. */
  function show(id: string) {
    if (memberId === id) {
      memberId = null;
      return;
    }
    memberId = id;
    panels
      ?.querySelector(`[data-member="${id}"]`)
      ?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
  }
</script>

<div class="inv">
  <div class="top">
    <TeamStrip {members} selected={memberId} onselect={show} />
    <div class="side">
      <button
        type="button"
        class="view"
        class:on={view === 'caravan'}
        aria-pressed={view === 'caravan'}
        title={view === 'caravan' ? 'Back to the heroes' : 'Show the caravan'}
        onclick={toggleView}
      >
        {view === 'caravan' ? 'Heroes' : 'Caravan'}
        {#if party.pet.trip}<span class="pet-dot" title="The pet is out on a trip"></span>{/if}
      </button>
    </div>
  </div>
  {#if error}<p class="bad">{error}</p>{/if}
  {#if notice}<p class="ok">{notice}</p>{/if}

  {#if view === 'caravan'}
    <CaravanView {party} />
  {:else}
    <div class="panels" bind:this={panels}>
      {#each members as m (m.id)}
        <CharacterPanel
          member={m}
          personalSize={party.personalBagSize}
          level={party.level}
          active={m.id === memberId}
          onsendgold={(who) => (sending = who)}
          onpick={(who) => show(who.id)}
        />
      {/each}
    </div>
  {/if}

  <section class="shared">
    <div class="bar-row">
      <div class="title">
        <span>Shared bag</span>
        <span class="count" class:full={party.bag.length >= party.bagSize}>
          {party.bag.length} / {party.bagSize}
        </span>
      </div>
      <button onclick={() => run(() => api.sortBag(party.id))}>Sort</button>
    </div>
    {#if party.pendingItems.length}
      <p class="warn small">
        Waiting for a free slot: {party.pendingItems.map((i) => i.name).join(', ')}
      </p>
    {/if}
    <div class="scroll">
      <BagGrid
        items={party.bag}
        capacity={party.bagSize}
        place={{ kind: 'bag' }}
        columns={10}
        size={40}
        center
      />
    </div>
  </section>
</div>

{#if sending}<SendGold member={sending} onclose={() => (sending = null)} />{/if}

<ItemPopover worn={wornFor}>
  {#snippet actions(held: Held, close: () => void)}
    {@const owner = ownerOf(held.from)}
    {#if held.item.caravan}
      {@const kind = held.item.caravan.kind}
      {@const busy = kind === 'pet' && petBusy(party.pet)}
      {#if held.from.kind === 'caravan'}
        <button
          disabled={busy}
          title={busy ? 'The pet is busy' : 'Put it in the shared bag'}
          onclick={() => {
            void move(held.item, { kind: 'bag' }, held.from);
            close();
          }}>Take off</button
        >
      {:else if held.from.kind === 'bag'}
        <button
          disabled={busy}
          title={busy ? 'The pet is busy' : `Wear it in the ${kind} slot of the caravan`}
          onclick={() => {
            void move(held.item, { kind: 'caravan', slot: kind });
            close();
          }}>Equip in caravan</button
        >
      {/if}
    {/if}
    {#if held.from.kind === 'caravan'}
      <!-- Only Take off for a worn accessory. -->
    {:else if owner !== null && !owns(owner)}
      <span class="muted small">Belongs to another player.</span>
    {:else}
      {#if held.item.teachesClass}
        {#each focus ? [focus] : members.filter((h) => h.mine) as hero (hero.id)}
          {@const why = readProblem(hero, held.item, session.skills)}
          <button
            disabled={!!why}
            title={why ??
              `Learn the ${hero.cls === held.item.teachesClass ? 'skills' : 'first row of the skills'}`}
            onclick={() => {
              void read(held.item, hero.id);
              close();
            }}>Read: {hero.name}</button
          >
        {/each}
      {/if}
      {#if focus && held.item.slot && focus.mine}
        <button
          onclick={() => {
            void move(held.item, { kind: 'equip', memberId: focus.id });
            close();
          }}
        >
          {held.from.kind === 'equip' && held.from.memberId === focus.id
            ? 'Worn'
            : `Equip: ${focus.name}`}
        </button>
      {/if}
      {#if held.from.kind !== 'bag'}
        <button
          onclick={() => {
            void move(held.item, { kind: 'bag' });
            close();
          }}>To shared bag</button
        >
      {/if}
      {#if focus?.mine && !(held.from.kind === 'personal' && held.from.memberId === focus.id)}
        <button
          onclick={() => {
            void move(held.item, { kind: 'personal', memberId: owner ?? focus.id });
            close();
          }}>To {owner ? 'personal bag' : `${focus.name}'s bag`}</button
        >
      {/if}
      <button
        onclick={() => {
          void run(() => api.favorite(party.id, held.item.id, !held.item.favorite));
          close();
        }}>{held.item.favorite ? 'Unfavorite' : 'Favorite'}</button
      >
      {#if held.from.kind !== 'equip'}
        <button
          disabled={held.item.favorite}
          onclick={() => {
            void run(() => api.discard(party.id, held.item.id));
            close();
          }}>Discard</button
        >
      {/if}
    {/if}
  {/snippet}
</ItemPopover>

<style>
  /* Fills the menu: the party and its panels keep their height, the shared bag takes the rest and
     is the only part that scrolls. */
  .inv {
    flex: 1 1 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  /* The hero strip in the middle, the view button on the right. */
  /* The strip is as wide as in the other tabs; the button sits at its right end. */
  .top {
    flex: none;
    position: relative;
  }
  .side {
    position: absolute;
    right: 0;
    top: 50%;
    transform: translateY(-50%);
  }
  @media (max-width: 760px) {
    .top {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .side {
      position: static;
      transform: none;
      align-self: flex-end;
    }
  }
  .view {
    position: relative;
    min-width: 96px;
  }
  .view.on {
    color: var(--gold);
    border-color: #6a5a2a;
  }
  .pet-dot {
    position: absolute;
    top: -4px;
    right: -4px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #5ab0f0;
    box-shadow: 0 0 0 2px var(--bg);
  }
  .panels {
    flex: none;
    display: flex;
    gap: 10px;
    overflow-x: auto;
    scroll-snap-type: x proximity;
    padding-bottom: 4px;
    scrollbar-width: thin;
  }
  /* As wide as ten slots (10 x 46px, 3px apart) plus the padding, border and a scrollbar (18px), centered; as tall as
     its rows, and it scrolls when there are more rows than the menu has room for. */
  .shared {
    flex: 0 1 auto;
    align-self: center;
    box-sizing: border-box;
    width: min(100%, 530px);
    min-height: 150px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .scroll {
    flex: 0 1 auto;
    scrollbar-gutter: stable;
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
  }
  .bar-row {
    flex: none;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }
  .title {
    display: flex;
    align-items: baseline;
    gap: 10px;
    color: var(--gold);
  }
  .count {
    font-size: 0.85em;
    color: var(--muted);
  }
  .count.full {
    color: #e08a4a;
  }
  .warn {
    color: #e08a4a;
  }
  p {
    margin: 0;
  }
  .ok {
    color: #5ab85a;
  }
</style>

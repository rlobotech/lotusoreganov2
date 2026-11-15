<script lang="ts">
  import type { CityListInfo, QuestInfo } from '@game/shared';
  import { api, ApiError } from '../api.ts';
  import { HoverTips } from '../hoverTips.svelte.ts';
  import { manage, session } from '../session.svelte.ts';
  import TipCard from '../TipCard.svelte';
  import { boardOf, firstCity, progressText, questProgress, questTip } from './citiesView.ts';

  /** Cities on the left (teleport, quest counts), the quests on the right: taken, then the board of the selected city. */
  const party = $derived(session.party!);
  const MAX_TAKEN = 5;

  let list = $state.raw<CityListInfo | null>(null);
  let quests = $state.raw<QuestInfo[]>([]);
  let error = $state('');
  let busy = $state(false);
  let selected = $state<string | null>(null);
  let showDone = $state(false);
  /** The taken quest whose × was pressed once: the second press abandons it. */
  let abandoning = $state<string | null>(null);
  const tips = new HoverTips();

  async function load() {
    try {
      const [c, q] = await Promise.all([api.cities(party.id), api.quests(party.id)]);
      list = c;
      quests = q.quests;
      if (!selected || !c.cities.some((x) => x.id === selected)) selected = firstCity(c.cities);
    } catch (err) {
      error = err instanceof ApiError ? err.message : 'Could not load the cities.';
    }
  }

  // Reload when anything the lists depend on changes.
  $effect(() => {
    void party.level;
    void party.pos.col;
    void party.pos.row;
    void party.spendableGold;
    void party.inTown;
    void party.quests.completedCount;
    void JSON.stringify(
      party.quests.active.map((q) => [q.id, q.objectives.map((o) => o.progress)]),
    );
    void load();
  });

  async function run(call: Parameters<typeof manage>[0]) {
    busy = true;
    error = await manage(call);
    busy = false;
    await load();
  }

  const cities = $derived(list?.cities ?? []);
  const here = $derived(cities.find((c) => c.here) ?? null);
  const city = $derived(cities.find((c) => c.id === selected) ?? null);
  const taken = $derived(quests.filter((q) => q.status === 'active'));
  const finished = $derived(taken.filter((q) => q.done));
  const board = $derived(boardOf(quests, selected));

  function teleportTip(cost: number): string {
    if (!list?.canTeleport) return 'Only while waiting in a city';
    if (party.spendableGold < cost) return 'Not enough gold';
    return '';
  }
</script>

<svelte:window onscroll={tips.hide} />

{#snippet reward(q: QuestInfo)}
  <span class="reward">
    <span class="gold">{q.reward.gold}g</span>
    <span class="muted">{q.reward.xp}xp</span>
    {#if q.reward.item}<span class={q.reward.item.rarity}>{q.reward.item.name}</span>{/if}
  </span>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="cities" onpointerover={tips.over} onpointerout={tips.out} onpointerdown={tips.down}>
  <aside class="list" aria-label="Cities">
    {#if party.inTown}
      <button class="leave" disabled={busy} onclick={() => run(() => api.leaveTown(party.id))}>
        Leave town
      </button>
    {/if}
    <select
      class="picker"
      value={selected ?? ''}
      onchange={(e) => (selected = e.currentTarget.value)}
      aria-label="City"
    >
      {#each cities as c (c.id)}
        <option value={c.id}>{c.name}{c.here ? ' (here)' : ''}</option>
      {/each}
    </select>
    {#if city && city.teleportCost !== null}
      {@const why = teleportTip(city.teleportCost)}
      <button
        type="button"
        class="small mtp"
        disabled={busy || !!why}
        onclick={() => run(() => api.teleport(party.id, city.id))}
      >
        Teleport {city.teleportCost}g{why ? ` (${why})` : ''}
      </button>
    {/if}
    <ul>
      {#each cities as c (c.id)}
        <li>
          <button
            type="button"
            class="city"
            class:sel={c.id === selected}
            class:unvisited={!c.visited}
            onclick={() => (selected = c.id)}
          >
            <span class="name">{c.name}</span>
            {#if c.here}<span class="here">Here</span>{/if}
            {#if c.quests.available}
              <span class="count" data-tip="{c.quests.available} available">
                {c.quests.available}
              </span>
            {/if}
          </button>
          {#if c.teleportCost !== null}
            {@const why = teleportTip(c.teleportCost)}
            <span class="tp" data-tip={why ? `Teleport\n${why}` : undefined}>
              <button
                type="button"
                class="small"
                disabled={busy || !!why}
                onclick={() => run(() => api.teleport(party.id, c.id))}
              >
                {c.teleportCost}g
              </button>
            </span>
          {/if}
        </li>
      {/each}
    </ul>
  </aside>

  <section class="quests">
    {#if error}<p class="bad">{error}</p>{/if}

    <div class="head">
      <h4>Taken <span class="muted">{taken.length}/{MAX_TAKEN}</span></h4>
      {#if finished.length && here}
        <button
          class="primary small"
          disabled={busy}
          onclick={() => run(() => api.handInQuests(party.id))}
        >
          Hand in ({finished.length})
        </button>
      {/if}
    </div>
    {#each taken as q (q.id)}
      <div class="q" class:off={q.enabled === false && !q.done}>
        <button
          type="button"
          class="sw"
          class:on={q.enabled !== false}
          disabled={busy || q.done}
          data-tip={q.enabled === false ? 'Off' : 'On'}
          onclick={() => run(() => api.setQuestEnabled(party.id, q.id, q.enabled === false))}
        >
          {q.enabled === false ? 'Off' : 'On'}
        </button>
        <span class="qname" data-tip={questTip(q)}>{q.name}</span>
        {#if q.done}
          <span class="done">Done</span>
        {:else}
          <span class="prog">
            <span class="bar"><span style:width="{questProgress(q) * 100}%"></span></span>
            <span class="muted">{progressText(q)}</span>
          </span>
        {/if}
        {@render reward(q)}
        <span class="muted giver">{q.giverName}</span>
        <button
          type="button"
          class="x"
          class:warn={abandoning === q.id}
          disabled={busy}
          data-tip="Abandon"
          onblur={() => (abandoning = null)}
          onclick={() => {
            if (abandoning !== q.id) abandoning = q.id;
            else {
              abandoning = null;
              void run(() => api.abandonQuest(party.id, q.id));
            }
          }}>{abandoning === q.id ? 'Abandon?' : '×'}</button
        >
      </div>
    {:else}
      <div class="muted small empty">None</div>
    {/each}

    {#if city}
      <div class="head">
        <h4>{city.name}</h4>
      </div>
      {#each board.available as q (q.id)}
        {@const why = !city.here
          ? `Take it in ${city.name}`
          : taken.length >= MAX_TAKEN
            ? 'Five quests taken'
            : ''}
        <div class="q board">
          <span class="lvl">Lv {q.minLevel}</span>
          <span class="qname" data-tip={questTip(q)}>
            {q.name}{#if q.repeatable}<span class="muted rep"> ↻</span>{/if}
          </span>
          {@render reward(q)}
          <span class="take" data-tip={why || undefined}>
            <button
              type="button"
              class="small"
              disabled={busy || !!why}
              onclick={() => run(() => api.acceptQuest(party.id, q.id))}>Take</button
            >
          </span>
        </div>
      {:else}
        <div class="muted small empty">No quests</div>
      {/each}
      {#each board.locked as q (q.id)}
        <div class="q board locked">
          <span class="lvl">Lv {q.minLevel}</span>
          <span class="qname" data-tip={questTip(q)}>{q.name}</span>
          {@render reward(q)}
          <span class="muted small">{q.reason}</span>
        </div>
      {/each}
      {#if board.completed.length}
        <button type="button" class="link" onclick={() => (showDone = !showDone)}>
          Completed ({board.completed.length}) {showDone ? '▴' : '▾'}
        </button>
        {#if showDone}
          {#each board.completed as q (q.id)}
            <div class="q board locked">
              <span class="good">✓</span>
              <span class="qname" data-tip={questTip(q)}>{q.name}</span>
            </div>
          {/each}
        {/if}
      {/if}
    {/if}
  </section>
</div>

<TipCard {tips} />

<style>
  .cities {
    display: grid;
    grid-template-columns: 240px 1fr;
    gap: 12px;
    align-items: start;
    font-size: 13px;
  }
  .list,
  .quests {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  .picker,
  .mtp {
    display: none;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  li {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .city {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
    text-align: left;
    background: #14111a;
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  .city.sel {
    border-color: var(--gold);
    color: var(--gold);
  }
  .city.unvisited {
    opacity: 0.45;
  }
  .city .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .here {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #9fe39f;
  }
  .count {
    min-width: 18px;
    padding: 0 5px;
    border-radius: 9px;
    background: var(--gold);
    color: #1a1408;
    font-size: 11px;
    text-align: center;
  }
  .tp button {
    min-width: 56px;
  }
  .small {
    padding: 2px 8px;
    font-size: 11px;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 6px;
  }
  .head:first-of-type {
    margin-top: 0;
  }
  h4 {
    margin: 0;
    font-size: 11px;
    font-weight: normal;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--gold);
  }
  .q {
    display: grid;
    grid-template-columns:
      40px minmax(120px, 1.4fr) minmax(110px, 1fr) minmax(140px, 1.2fr)
      110px auto;
    align-items: center;
    gap: 8px;
    min-height: 32px;
    padding: 3px 8px;
    background: #14111a;
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  .q.board {
    grid-template-columns: 44px minmax(140px, 1.5fr) minmax(140px, 1.2fr) auto;
  }
  .q.off,
  .q.locked {
    opacity: 0.55;
  }
  .qname {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: help;
  }
  .lvl {
    font-size: 11px;
    color: var(--muted);
  }
  .rep {
    font-size: 11px;
  }
  .prog {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
  }
  .bar {
    flex: 1;
    height: 5px;
    background: #2a2630;
    border-radius: 3px;
    overflow: hidden;
  }
  .bar > span {
    display: block;
    height: 100%;
    background: var(--gold);
  }
  .done {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #9fe39f;
  }
  .reward {
    display: flex;
    gap: 6px;
    font-size: 11px;
    white-space: nowrap;
    overflow: hidden;
  }
  .gold {
    color: var(--gold);
  }
  .giver {
    font-size: 11px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sw {
    padding: 1px 0;
    font-size: 10px;
    text-transform: uppercase;
    background: #2a2630;
    border: 1px solid var(--line);
    border-radius: 4px;
    color: var(--muted);
  }
  .sw.on {
    background: #1d3a1d;
    border-color: #3f8a3f;
    color: #9fe39f;
  }
  .x {
    padding: 1px 6px;
    font-size: 11px;
  }
  .warn {
    color: var(--gold);
    border-color: #6a5a2a;
  }
  .take {
    justify-self: end;
  }
  .empty {
    padding: 4px 2px;
  }
  .link {
    align-self: flex-start;
    margin-top: 4px;
    padding: 2px 8px;
    font-size: 11px;
  }
  p {
    margin: 0;
  }
  @media (max-width: 760px) {
    .cities {
      grid-template-columns: 1fr;
    }
    .picker,
    .mtp {
      display: block;
    }
    ul {
      display: none;
    }
    .q {
      grid-template-columns: 44px 1fr auto;
    }
    .q.board {
      grid-template-columns: 1fr auto;
    }
    .q .reward,
    .q .giver,
    .q .prog,
    .q .lvl {
      display: none;
    }
  }
</style>

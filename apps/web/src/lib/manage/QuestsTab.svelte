<script lang="ts">
  import type { QuestInfo } from '@game/shared';
  import { api, ApiError } from '../api.ts';
  import { hexDistance } from '@game/world';
  import { manage, session } from '../session.svelte.ts';

  const party = $derived(session.party!);
  let quests = $state.raw<QuestInfo[]>([]);
  let error = $state('');
  let showDone = $state(false);
  /** False until the quest list has arrived, so the lists do not flash as empty. */
  let loaded = $state(false);

  async function load() {
    try {
      quests = (await api.quests(party.id)).quests;
      loaded = true;
    } catch (err) {
      error = err instanceof ApiError ? err.message : 'Could not load quests.';
    }
  }

  // Reload when anything that changes quest status changes (taking, progress, level, completion).
  $effect(() => {
    void party.level;
    void party.quests.completedCount;
    void JSON.stringify(party.quests.active.map((q) => q.objectives.map((o) => o.progress)));
    load();
  });

  async function run(call: Parameters<typeof manage>[0]) {
    error = await manage(call);
    await load();
  }

  /** The city the party is in or beside: its board is open. */
  const city = $derived(
    session.world!.sites.find((s) => s.kind === 'city' && hexDistance(party.pos, s) <= 1) ?? null,
  );
  const active = $derived(quests.filter((q) => q.status === 'active'));
  const board = $derived(city ? quests.filter((x) => x.giver === city.id) : []);
  const available = $derived(board.filter((q) => q.status === 'available'));
  const locked = $derived(board.filter((q) => q.status === 'locked'));
  const waiting = $derived(active.filter((q) => q.done));
  const done = $derived(quests.filter((q) => q.status === 'completed'));
  const pct = (a: number, b: number) => `${Math.min(100, (a / b) * 100)}%`;
</script>

<h3>Quests</h3>
<p class="muted small intro">
  Quests are taken in the city that gives them (or sent for with the carrier pet). The party works
  on every switched-on quest, the closest first, and is paid when a finished quest is handed in at
  any city.
</p>
{#if error}<p class="bad">{error}</p>{/if}

{#snippet reward(q: QuestInfo)}
  <div class="small reward">
    <span class="good">{q.reward.gold} gold</span> · {q.reward.xp} xp
    {#if q.reward.item}· <span class={q.reward.item.rarity}>{q.reward.item.name}</span>{/if}
  </div>
{/snippet}

<div class="label">Taken ({active.length} / 5)</div>
{#each active as q (q.id)}
  <div class="card">
    <div class="row">
      <strong>{q.name}</strong>
      <label class="small switch">
        <input
          type="checkbox"
          checked={q.enabled !== false}
          disabled={q.done}
          onchange={(e) => run(() => api.setQuestEnabled(party.id, q.id, e.currentTarget.checked))}
        />
        On
      </label>
    </div>
    <div class="muted small">{q.description}</div>
    {#each q.objectives as o}
      <div class="obj" class:done={o.done}>
        <div class="row small">
          <span>{o.done ? '✓ ' : ''}{o.label}</span>
          <span class="muted">{o.progress} / {o.target}</span>
        </div>
        <div class="bar thin">
          <div class="fill xp" style="width:{pct(o.progress, o.target)}"></div>
        </div>
      </div>
    {/each}
    {@render reward(q)}
    {#if q.opens}<div class="small">Opens {q.opens}.</div>{/if}
    {#if q.done}
      <div class="small good">
        Done. It is paid when handed in at a city{city ? '' : ' (the party is not in one)'}.
      </div>
    {:else if q.enabled === false}
      <div class="small muted">Switched off: the party does not go for it.</div>
    {/if}
    <div class="row">
      <span class="muted small">Given in {q.giverName}</span>
      <button onclick={() => run(() => api.abandonQuest(party.id, q.id))}>Abandon</button>
    </div>
  </div>
{:else}
  <div class="card muted small">
    {loaded ? 'No quests taken. Take one in a city.' : 'Loading...'}
  </div>
{/each}

{#if waiting.length}
  <div class="card">
    <div class="small">
      {waiting.length} finished {waiting.length === 1 ? 'quest' : 'quests'} to hand in.
    </div>
    {#if city}
      <button class="primary" onclick={() => run(() => api.handInQuests(party.id))}>
        Hand in at {city.name}
      </button>
      <div class="muted small">
        A quest is handed in whole: if its items do not fit in the shared bag, it keeps waiting.
      </div>
    {:else}
      <div class="muted small">Walk into any city to hand them in.</div>
    {/if}
  </div>
{/if}

<div class="label">{city ? `Board of ${city.name}` : 'City board'}</div>
{#if !city}
  <div class="card muted small">Quests are taken in cities. Go to one to see its board.</div>
{/if}
{#each available as q (q.id)}
  <div class="card">
    <div class="row">
      <strong>{q.name}</strong>
      <span class="muted small">Level {q.minLevel}+{q.repeatable ? ' · repeatable' : ''}</span>
    </div>
    <div class="muted small">{q.description}</div>
    {#each q.objectives as o}<div class="small">{o.label}</div>{/each}
    {@render reward(q)}
    {#if q.opens}<div class="small">Opens {q.opens}.</div>{/if}
    <button
      class="primary"
      disabled={active.length >= 5}
      onclick={() => run(() => api.acceptQuest(party.id, q.id))}
    >
      Take this quest
    </button>
  </div>
{:else}
  {#if city && loaded}
    <div class="card muted small">
      Nothing new in {city.name}. Level up and clear dungeons to unlock more.
    </div>
  {/if}
{/each}

{#if locked.length}
  <div class="label">Not yet</div>
  {#each locked as q (q.id)}
    <div class="card dim">
      <div class="row">
        <strong>{q.name}</strong>
        <span class="muted small">Level {q.minLevel}+</span>
      </div>
      <div class="bad small">{q.reason}</div>
    </div>
  {/each}
{/if}

{#if done.length}
  <button onclick={() => (showDone = !showDone)}>
    {showDone ? 'Hide' : 'Show'} completed ({done.length})
  </button>
  {#if showDone}
    {#each done as q (q.id)}
      <div class="card dim"><span class="good">{'✓'}</span> {q.name}</div>
    {/each}
  {/if}
{/if}

<style>
  .intro {
    margin: 0;
  }
  .obj.done {
    opacity: 0.65;
  }
  .reward {
    margin-top: 2px;
  }
  .switch {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .dim {
    opacity: 0.8;
  }
</style>

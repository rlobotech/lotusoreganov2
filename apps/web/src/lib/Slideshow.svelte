<script lang="ts">
  import type { SummaryPage } from './awaySummary.ts';
  import type { FeedItem } from './feedItems.ts';
  import ReplayLoader from './ReplayLoader.svelte';
  import DungeonCrawl from './DungeonCrawl.svelte';
  import { heroSprites } from './heroId.ts';
  import { session } from './session.svelte.ts';

  let {
    pages = [],
    items,
    endId = 0,
    onseen,
    onfinish,
  }: {
    /** The summary pages shown before the fights (overview, class skill level-ups, new skills). */
    pages?: SummaryPage[];
    items: FeedItem[];
    /** The id of the last feed entry of the time away: finishing the pages marks it as seen. */
    endId?: number;
    /** Called with the id of the last feed entry the player has now watched or skipped. */
    onseen?: (lastId: number) => void;
    onfinish: () => void;
  } = $props();

  type Slide = { type: 'page'; page: SummaryPage } | { type: 'item'; item: FeedItem };
  const slides = $derived<Slide[]>([
    ...pages.map((page): Slide => ({ type: 'page', page })),
    ...items.map((item): Slide => ({ type: 'item', item })),
  ]);

  let index = $state(0);
  let finished = $state(false);
  let paused = $state(false);
  /** Summary pages and cards turn by themselves, slowly, so there is time to read them. */
  const AUTO_MS = 8000;

  const current = $derived(index < slides.length ? slides[index]! : null);

  function finishAll() {
    const last = items[items.length - 1];
    onseen?.(Math.max(endId, last?.lastId ?? 0));
    onfinish();
  }

  function next() {
    const slide = slides[index];
    if (slide?.type === 'item') onseen?.(slide.item.lastId);
    finished = false;
    paused = false;
    if (index + 1 >= slides.length) {
      if (items.length === 0) onseen?.(endId);
      return onfinish();
    }
    index += 1;
  }

  $effect(() => {
    if (slides.length === 0) onfinish();
  });

  const heroes = $derived(heroSprites(session.party?.members));

  /** A dungeon stretch moves on by itself a moment after it has played (unless paused). */
  function crawlDone() {
    finished = true;
    const at = index;
    setTimeout(() => {
      if (index === at && !paused) next();
    }, 1500);
  }

  const autoAdvances = $derived(
    current?.type === 'page' || (current?.type === 'item' && current.item.kind === 'card'),
  );
</script>

{#if current}
  <section class="screen">
    <header>
      <h2>While you were away</h2>
      <div class="muted">{index + 1} of {slides.length}</div>
    </header>

    {#if current.type === 'item' && current.item.kind === 'crawl'}
      {#key index}
        <div class="body">
          <div class="fight-title">{current.item.name}</div>
          <DungeonCrawl
            rooms={current.item.rooms}
            {heroes}
            crawl={current.item}
            height={320}
            onfinished={crawlDone}
          />
        </div>
      {/key}
    {:else if current.type === 'item' && current.item.kind === 'fight'}
      {#key index}
        <div class="body">
          <div class="fight-title">
            {current.item.title} <span class="muted">{current.item.subtitle}</span>
          </div>
          <ReplayLoader
            replayId={current.item.replayId}
            events={current.item.events}
            onfinished={() => (finished = true)}
          />
        </div>
      {/key}
    {:else}
      {#key index}
        {#if current.type === 'page'}
          {@const page = current.page}
          <div class="card page">
            {#if page.kind === 'overview'}
              <h3>Overview</h3>
              <dl>
                <dt>Party level</dt>
                <dd>
                  {#if page.levels > 0}
                    <strong>+{page.levels}</strong>
                    {page.levels === 1 ? 'level' : 'levels'}{page.level
                      ? ` (now level ${page.level})`
                      : ''}
                  {:else}
                    no new level
                  {/if}
                </dd>
                <dt>Experience</dt>
                <dd><strong>+{page.xp}</strong> xp</dd>
                <dt>Fights</dt>
                <dd>
                  <span class="win">{page.won} won</span> ·
                  <span class="loss">{page.lost} lost</span>{page.draws > 0
                    ? ` · ${page.draws} drawn`
                    : ''}
                </dd>
                <dt>Quests completed</dt>
                <dd>
                  {#if page.quests.length > 0}
                    <strong>{page.quests.length}</strong>
                    <ul>
                      {#each page.quests as quest}
                        <li>{quest}</li>
                      {/each}
                    </ul>
                  {:else}
                    none
                  {/if}
                </dd>
                {#if page.finished.length > 0}
                  <dt>Quests finished</dt>
                  <dd>
                    {page.finished.join(', ')}
                    <span class="muted">· waiting to be handed in at a city</span>
                  </dd>
                {/if}
                {#if page.waiting.length > 0}
                  <dt>No room for the reward</dt>
                  <dd>{page.waiting.join(', ')}</dd>
                {/if}
              </dl>
              {#if page.bagFull}
                <p class="warn">Bag is full</p>
              {/if}
            {:else if page.kind === 'classes'}
              <h3>Class skills that grew</h3>
              {#each page.members as m}
                <div class="member">
                  <div class="who">{m.member}</div>
                  {#each m.classes as s}
                    <div class="row">
                      <span>{s.name}</span>
                      <span
                        ><strong>+{s.gained}</strong>{s.level !== null
                          ? ` · level ${s.level}`
                          : ''}</span
                      >
                    </div>
                  {/each}
                </div>
              {/each}
            {:else}
              <h3>New skills</h3>
              {#each page.members as m}
                <div class="member">
                  <div class="who">{m.member}</div>
                  {#each m.skills as skill}
                    <div class="row"><span>{skill}</span></div>
                  {/each}
                </div>
              {/each}
            {/if}
            <div class="timer">
              <div
                class="timer-fill"
                class:paused
                style="animation-duration:{AUTO_MS}ms"
                onanimationend={next}
              ></div>
            </div>
          </div>
        {:else if current.type === 'item' && current.item.kind === 'card'}
          <div class="card {current.item.tone}">
            <h3>{current.item.title}</h3>
            {#each current.item.lines as line}
              <p>{line}</p>
            {/each}
            <div class="timer">
              <div
                class="timer-fill"
                class:paused
                style="animation-duration:{AUTO_MS}ms"
                onanimationend={next}
              ></div>
            </div>
          </div>
        {/if}
      {/key}
    {/if}

    <footer>
      {#if autoAdvances}
        <button onclick={() => (paused = !paused)}>{paused ? 'Resume' : 'Pause'}</button>
      {/if}
      <button class="next" class:primary={autoAdvances || finished} onclick={next}>Next</button>
      <button class="small" onclick={finishAll}>Skip all</button>
    </footer>
  </section>
{/if}

<style>
  .screen {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    gap: 10px;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 10px;
  }
  header h2 {
    margin: 0;
  }
  .body {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .body :global(.replay) {
    flex: 1;
  }
  .fight-title {
    font-size: 16px;
  }
  footer {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  footer .next {
    flex: 1;
  }
  footer .small {
    font-size: 12px;
    padding: 4px 10px;
    margin-left: auto;
    color: var(--muted);
  }
  .muted {
    color: var(--muted);
    font-size: 13px;
  }
  .card {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 18px;
    margin: auto 0;
  }
  .card.page {
    border-color: var(--gold);
  }
  .card.good {
    border-color: var(--gold);
  }
  .card.bad {
    border-color: var(--red);
  }
  .card h3 {
    margin: 0;
  }
  .card p {
    margin: 10px 0 0;
    line-height: 1.5;
  }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 10px 18px;
    margin: 14px 0 0;
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
  }
  dd ul {
    margin: 4px 0 0;
    padding-left: 18px;
  }
  .win {
    color: var(--green, #6fcf7f);
  }
  .loss {
    color: var(--red);
  }
  .warn {
    color: var(--red);
    font-weight: bold;
  }
  .member {
    margin-top: 14px;
  }
  .who {
    color: var(--gold);
    margin-bottom: 4px;
  }
  .row {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 3px 0;
    border-bottom: 1px solid var(--line);
  }
  .timer {
    height: 3px;
    margin-top: 16px;
    background: var(--panel-2);
    border-radius: 2px;
    overflow: hidden;
  }
  .timer-fill {
    height: 100%;
    background: var(--gold);
    transform-origin: left;
    animation: fill linear forwards;
  }
  .timer-fill.paused {
    animation-play-state: paused;
  }
  @keyframes fill {
    from {
      transform: scaleX(0);
    }
    to {
      transform: scaleX(1);
    }
  }
</style>

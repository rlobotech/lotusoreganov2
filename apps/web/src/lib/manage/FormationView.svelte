<script lang="ts">
  import type { MemberInfo, PartySummary } from '@game/shared';
  import { api } from '../api.ts';
  import CharacterFigure from '../inventory/CharacterFigure.svelte';
  import { cap } from '../labels.ts';
  import { manage } from '../session.svelte.ts';
  import {
    FORMATION_COLS,
    FORMATION_ROWS,
    moveSpots,
    sideName,
    standing,
  } from './formationView.ts';

  /**
   * Where the heroes start a fight: 2 columns by 5 rows at the party's edge of the battlefield, the
   * back column on the left and the front on the right, facing the enemies. Drag a hero to another
   * tile (onto a hero: they swap), or click a hero and then a tile. Saved at once.
   */
  let { party, members }: { party: PartySummary; members: MemberInfo[] } = $props();

  const byId = $derived(new Map(members.map((m) => [m.id, m])));
  // Shown left to right: back column, then front.
  const cols = Array.from({ length: FORMATION_COLS }, (_, i) => FORMATION_COLS - 1 - i);
  const rows = Array.from({ length: FORMATION_ROWS }, (_, i) => i);

  let picked = $state<string | null>(null);
  let dragging = $state<string | null>(null);
  let over = $state<string | null>(null);
  let error = $state('');
  let busy = $state(false);

  async function moveTo(memberId: string, col: number, row: number) {
    const spots = moveSpots(party.formation, memberId, col, row);
    picked = null;
    if (!spots.length) return;
    busy = true;
    error = await manage(() => api.setFormation(party.id, spots));
    busy = false;
  }

  async function reset() {
    picked = null;
    busy = true;
    error = await manage(() => api.resetFormation(party.id));
    busy = false;
  }

  function clickTile(col: number, row: number) {
    const who = standing(party.formation, col, row);
    if (picked && picked !== who) void moveTo(picked, col, row);
    else picked = who && who !== picked ? who : null;
  }

  const tileKey = (c: number, r: number) => `${c},${r}`;
</script>

<section class="formation" aria-label="Formation">
  <div class="head">
    <span class="title">Formation</span>
    <span class="muted small">
      Where the heroes start a fight. Drag a hero to another tile, or click a hero and then a tile.
      Dropping on a hero swaps them.
    </span>
    <button
      type="button"
      class="small"
      disabled={busy || party.formationDefault}
      title="Everyone back in the front column, in party order"
      onclick={() => void reset()}>Reset</button
    >
  </div>
  {#if error}<p class="bad">{error}</p>{/if}

  <div class="field">
    <div class="labels">
      {#each cols as c (c)}<span>{sideName(c)}</span>{/each}
    </div>
    <div class="board">
      <div class="grid" style:--cols={FORMATION_COLS} role="grid">
        {#each rows as r (r)}
          {#each cols as c (c)}
            {@const id = standing(party.formation, c, r)}
            {@const m = id ? byId.get(id) : undefined}
            <button
              type="button"
              class="tile"
              class:front={c === 0}
              class:picked={!!id && id === picked}
              class:target={(!!picked || !!dragging) && id !== (picked ?? dragging)}
              class:hot={over === tileKey(c, r)}
              disabled={busy}
              aria-label={m ? `${m.name}, ${sideName(c)}` : `${sideName(c)} row ${r + 1}, empty`}
              title={m ? `${m.name} · ${cap(m.race)} ${cap(m.cls)} · ${sideName(c)}` : ''}
              onclick={() => clickTile(c, r)}
              ondragover={(e) => {
                if (!dragging) return;
                e.preventDefault();
                over = tileKey(c, r);
              }}
              ondragleave={() => {
                if (over === tileKey(c, r)) over = null;
              }}
              ondrop={(e) => {
                e.preventDefault();
                const who = dragging;
                dragging = null;
                over = null;
                if (who) void moveTo(who, c, r);
              }}
            >
              {#if m}
                <span
                  class="hero"
                  draggable="true"
                  role="img"
                  aria-label={m.name}
                  ondragstart={(e) => {
                    dragging = m.id;
                    picked = null;
                    e.dataTransfer?.setData('text/plain', m.id);
                  }}
                  ondragend={() => {
                    dragging = null;
                    over = null;
                  }}
                >
                  <CharacterFigure race={m.race} cls={m.cls} size={56} alive={m.alive} />
                  <span class="name">{m.name}</span>
                </span>
              {/if}
            </button>
          {/each}
        {/each}
      </div>
      <div class="enemy" aria-hidden="true">
        <span>Enemies</span>
        <svg viewBox="0 0 24 24"><path d="M4 12h15m-5-6 6 6-6 6" /></svg>
      </div>
    </div>
  </div>
</section>

<style>
  .formation {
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
  .head button {
    margin-left: auto;
  }
  .title {
    color: var(--gold);
  }
  .small {
    font-size: 11px;
  }
  .field {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }
  .labels {
    display: grid;
    grid-template-columns: repeat(2, 84px);
    gap: 6px;
    margin-right: 96px;
    text-align: center;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--muted);
  }
  .board {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(var(--cols), 84px);
    gap: 6px;
  }
  .tile {
    width: 84px;
    height: 84px;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #15201a;
    border: 1px solid #2c3a30;
    border-radius: 6px;
  }
  .tile.front {
    background: #1d2418;
  }
  .tile.target {
    border-color: #6a5a2a;
  }
  .tile.hot,
  .tile.picked {
    border-color: var(--gold);
    box-shadow: 0 0 0 1px var(--gold);
  }
  .hero {
    display: flex;
    flex-direction: column;
    align-items: center;
    cursor: grab;
  }
  .name {
    max-width: 78px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 10px;
    color: var(--text);
  }
  .enemy {
    width: 80px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    color: #c06060;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  .enemy svg {
    width: 32px;
    height: 32px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
  }
  p {
    margin: 0;
  }
</style>

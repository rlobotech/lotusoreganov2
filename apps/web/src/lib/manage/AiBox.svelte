<script lang="ts">
  import {
    MAX_AI_ROWS,
    WAIT_ID,
    WEAPON_ATTACK_ID,
    type AiRuleInfo,
    type MemberInfo,
    type SkillInfo,
  } from '@game/shared';
  import { DAMAGE_COLORS } from '../inventory/itemUi.ts';
  import AiRowEditor from './AiRowEditor.svelte';
  import {
    actionName,
    conditionsTip,
    copyRow,
    dropDraft,
    effectiveTarget,
    shownConditions,
    swapDrafts,
    swapped,
    TARGET_LABELS,
    toggled,
  } from './aiView.ts';
  import { cardAttr } from './skillTips.ts';
  import { initials } from './skillTree.ts';

  let {
    member: m,
    catalog,
    selected,
    editing,
    save,
    onedit,
    reset,
  }: {
    member: MemberInfo;
    catalog: SkillInfo[];
    selected: boolean;
    editing: boolean;
    /** Saves the whole list; returns an error message or ''. */
    save: (rows: AiRuleInfo[]) => Promise<string>;
    onedit: () => void;
    reset: () => Promise<string>;
  } = $props();

  // Rows being edited, by row index (the new row sits one past the saved ones). Each is saved alone.
  let drafts = $state<Record<number, AiRuleInfo>>({});
  let error = $state('');
  let sure = $state(false);
  let busy = $state(false);

  $effect(() => {
    if (!editing) {
      drafts = {};
      error = '';
      sure = false;
    }
  });

  const rows = $derived<AiRuleInfo[]>([
    ...m.ai,
    ...(m.ai.length in drafts ? [drafts[m.ai.length]!] : []),
  ]);

  const skillOf = (id: string) => catalog.find((s) => s.id === id);
  const color = (id: string) => {
    const t = skillOf(id)?.damageType;
    return t ? (DAMAGE_COLORS[t as keyof typeof DAMAGE_COLORS] ?? '') : '';
  };
  const glyph = (id: string) =>
    id === WEAPON_ATTACK_ID ? '⚔' : id === WAIT_ID ? '…' : initials(actionName(id, catalog));
  const iconTip = (id: string) =>
    id === WEAPON_ATTACK_ID
      ? 'Weapon attack\nThe basic attack of the weapon in hand.'
      : id === WAIT_ID
        ? 'Wait\nDoes nothing this turn. Nothing below it is tried.'
        : '';

  async function run(rowsToSave: AiRuleInfo[]): Promise<boolean> {
    busy = true;
    error = await save(rowsToSave);
    busy = false;
    return !error;
  }

  const open = (i: number) => (drafts[i] = copyRow(rows[i]!));
  const cancel = (i: number) => {
    const next = { ...drafts };
    delete next[i];
    drafts = next;
  };

  async function confirm(i: number) {
    const draft = drafts[i];
    if (!draft) return;
    const list = m.ai.map(copyRow);
    list[i] = copyRow(draft);
    if (await run(list)) cancel(i);
  }

  function add() {
    if (m.ai.length >= MAX_AI_ROWS || m.ai.length in drafts) return;
    drafts[m.ai.length] = { skill: WEAPON_ATTACK_ID, target: 'enemy' };
  }

  async function shift(i: number, by: number) {
    const j = i + by;
    if (j < 0 || j >= m.ai.length) return;
    if (await run(swapped(m.ai, i, j).map(copyRow))) drafts = swapDrafts(drafts, i, j);
  }

  async function remove(i: number) {
    if (await run(m.ai.filter((_, k) => k !== i).map(copyRow))) drafts = dropDraft(drafts, i);
  }

  async function setDefault() {
    if (!sure) {
      sure = true;
      return;
    }
    sure = false;
    busy = true;
    error = await reset();
    busy = false;
    if (!error) drafts = {};
  }
</script>

<section class="card box" class:sel={selected} class:wide={editing}>
  <h4>
    <span>AI <span class="count">{rows.length} rows</span></span>
    {#if m.mine}
      <span class="head">
        {#if editing}
          <button type="button" class="small" disabled={busy} onclick={add}>+ Row</button>
          <button
            type="button"
            class="small"
            class:warn={sure}
            disabled={busy}
            onclick={() => void setDefault()}
            onblur={() => (sure = false)}
          >
            {sure ? 'Replace all rows?' : 'Set default AI'}
          </button>
        {/if}
        <button type="button" class="small edit" class:on={editing} onclick={onedit}>
          {editing ? 'Done' : 'Edit'}
        </button>
      </span>
    {/if}
  </h4>
  {#if error}<p class="bad">{error}</p>{/if}
  <ol class="rows">
    {#each rows as row, i (i)}
      {@const s = skillOf(row.skill)}
      {@const target = effectiveTarget(row, catalog)}
      {@const { chips, more } = shownConditions(row)}
      {@const isOpen = i in drafts}
      <li class="item" class:open={isOpen}>
        <div class="row" class:off={row.on === false} class:ed={editing}>
          <span class="num">{i + 1}</span>
          <button
            type="button"
            class="sw"
            class:on={row.on !== false}
            disabled={!m.mine || i >= m.ai.length || isOpen}
            data-tip={row.on === false
              ? 'Off\nThis row is skipped.'
              : 'On\nClick to switch it off.'}
            onclick={() => void run(toggled(m.ai, i))}
          >
            {row.on === false ? 'Off' : 'On'}
          </button>
          <span
            class="icon"
            class:special={!s}
            style:--c={color(row.skill) || 'var(--gold)'}
            data-tip={s ? undefined : iconTip(row.skill) || actionName(row.skill, catalog)}
            data-card={s ? cardAttr(s, m) : undefined}
          >
            {glyph(row.skill)}
          </span>
          <span class="target" class:none={!target}>
            {target ? TARGET_LABELS[target] : '–'}
          </span>
          <span class="conds" data-tip={conditionsTip(row)}>
            {#each chips as c, k (k)}
              <span class="chip" class:optional={c.optional}>{c.text}</span>
            {/each}
            {#if more > 0}<span class="chip more">+{more}</span>{/if}
          </span>
          {#if editing}
            <span class="end">
              {#if isOpen}
                <button
                  type="button"
                  class="ok"
                  title="Save this row"
                  disabled={busy}
                  onclick={() => void confirm(i)}>V</button
                >
                <button type="button" class="no" title="Cancel" onclick={() => cancel(i)}>X</button>
              {:else}
                <button type="button" onclick={() => open(i)}>Edit</button>
                <button
                  type="button"
                  title="Up"
                  disabled={busy || i === 0}
                  onclick={() => void shift(i, -1)}>▲</button
                >
                <button
                  type="button"
                  title="Down"
                  disabled={busy || i === m.ai.length - 1}
                  onclick={() => void shift(i, 1)}>▼</button
                >
                <button
                  type="button"
                  title="Delete row"
                  disabled={busy}
                  onclick={() => void remove(i)}>×</button
                >
              {/if}
            </span>
          {/if}
        </div>
        {#if isOpen}
          <AiRowEditor bind:row={drafts[i]!} member={m} {catalog} />
        {/if}
      </li>
    {:else}
      <li class="muted small empty">No rows: this hero does nothing in a fight.</li>
    {/each}
  </ol>
</section>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 10px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  .card.sel {
    border-color: #6a5a2a;
  }
  .box {
    height: 520px;
    min-height: 0;
  }
  /* Edit mode: the box takes every column and is as tall as its rows. */
  .box.wide {
    grid-column: 1 / -1;
    height: auto;
    min-height: 520px;
  }
  h4 {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin: 0;
    font-size: 11px;
    font-weight: normal;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--gold);
  }
  .count {
    letter-spacing: 0;
    color: var(--muted);
  }
  .head {
    display: flex;
    gap: 4px;
  }
  .small {
    padding: 1px 8px;
    font-size: 11px;
  }
  .edit.on,
  .warn {
    color: var(--gold);
    border-color: #6a5a2a;
  }
  .rows {
    flex: 1 1 0;
    min-height: 0;
    margin: 0;
    padding: 0 2px 0 0;
    list-style: none;
    overflow-y: auto;
    scrollbar-width: thin;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .wide .rows {
    flex: 1 1 auto;
    overflow: visible;
  }
  .item {
    display: flex;
    flex-direction: column;
    background: #14111a;
    border: 1px solid var(--line);
    border-left: 3px solid #4a6aa8;
    border-radius: 6px;
  }
  .item.open {
    border-left-color: var(--gold);
  }
  /* One line per row, like a gambit: number, On/Off, skill, target, conditions. */
  .row {
    display: grid;
    grid-template-columns: 14px 32px 32px 44px 1fr;
    align-items: center;
    gap: 5px;
    min-height: 40px;
    padding: 3px 5px;
  }
  .row.ed {
    grid-template-columns: 14px 32px 32px 44px 1fr auto;
  }
  .row.off {
    opacity: 0.5;
  }
  .num {
    font-size: 10px;
    color: var(--muted);
    text-align: right;
  }
  .sw {
    padding: 1px 0;
    font-size: 10px;
    letter-spacing: 0.04em;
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
  .icon {
    width: 32px;
    height: 32px;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    color: #fff;
    border: 2px solid var(--c);
    border-radius: 50%;
    background: color-mix(in srgb, var(--c) 28%, #14111a);
    cursor: help;
    user-select: none;
  }
  .icon.special {
    border-radius: 7px;
  }
  .target {
    font-size: 11px;
    color: var(--text);
    text-align: center;
  }
  .target.none {
    color: var(--muted);
  }
  .conds {
    display: flex;
    flex-wrap: wrap;
    gap: 3px;
    min-width: 0;
    cursor: help;
  }
  .chip {
    padding: 0 5px;
    font-size: 10px;
    line-height: 1.5;
    color: var(--text);
    background: #1f1b27;
    border: 1px solid #3a3446;
    border-radius: 8px;
  }
  .chip.optional {
    font-style: italic;
    border-style: dashed;
    color: var(--muted);
  }
  .chip.more {
    color: var(--gold);
  }
  .end {
    display: flex;
    gap: 3px;
  }
  .end button {
    padding: 1px 6px;
    font-size: 11px;
  }
  .ok {
    color: #9fe39f;
    border-color: #3f8a3f;
  }
  .no {
    color: #e39f9f;
    border-color: #8a3f3f;
  }
  .empty {
    padding: 8px 2px;
  }
  p {
    margin: 0;
  }
</style>

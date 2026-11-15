<script lang="ts">
  import {
    CONDITION_CATALOG,
    MAX_AI_CONDITIONS,
    GROUND_CHOICES,
    MAX_ROW_ROUNDS,
    MOVE_CATALOG,
    WAIT_ID,
    WEAPON_ATTACK_ID,
    type AiMoveInfo,
    type AiRuleInfo,
    type AiTargetName,
    type MemberInfo,
    type MoveModeName,
    type SkillInfo,
  } from '@game/shared';
  import AiIcon from './AiIcon.svelte';
  import {
    actionName,
    aimOf,
    blankCondition,
    carriedSkills,
    conditionsFor,
    SCOPE_LABELS,
    STATUS_CHOICES,
    swapped,
    TARGET_LABELS,
    targetsOf,
    withSkill,
    withTarget,
  } from './aiView.ts';

  let {
    row = $bindable(),
    member,
    catalog,
  }: { row: AiRuleInfo; member: MemberInfo; catalog: SkillInfo[] } = $props();

  const CONDITION = new Map(CONDITION_CATALOG.map((c) => [c.kind, c]));

  const isWait = $derived(row.skill === WAIT_ID);
  const targets = $derived(targetsOf(row.skill, catalog));
  const aim = $derived(aimOf(row, catalog));
  const conditions = $derived(row.conditions ?? []);

  /** The actions to pick from: the weapon attack, wait, and the skills the hero carries. */
  const choices = $derived([
    { id: WEAPON_ATTACK_ID, name: 'Weapon attack' },
    { id: WAIT_ID, name: 'Wait' },
    ...carriedSkills(member, catalog).map((s) => ({ id: s.id, name: s.name })),
  ]);

  let pickingSkill = $state(false);
  let addingCondition = $state(false);
  let search = $state('');

  const available = $derived(
    conditionsFor(aim).filter((c) => c.label.toLowerCase().includes(search.trim().toLowerCase())),
  );
  const groups = $derived(
    (['self', 'filter', 'rank'] as const)
      .map((scope) => ({ scope, items: available.filter((c) => c.scope === scope) }))
      .filter((g) => g.items.length > 0),
  );

  function pickSkill(id: string) {
    row = withSkill(row, id, catalog);
    pickingSkill = false;
    addingCondition = false;
  }

  function pickTarget(t: AiTargetName) {
    row = withTarget(row, t);
  }

  function addCondition(kind: string) {
    if (conditions.length >= MAX_AI_CONDITIONS) return;
    row = { ...row, conditions: [...conditions, blankCondition(kind)] };
    addingCondition = false;
    search = '';
  }

  function setCondition(i: number, patch: Partial<(typeof conditions)[number]>) {
    row = { ...row, conditions: conditions.map((c, k) => (k === i ? { ...c, ...patch } : c)) };
  }

  function dropCondition(i: number) {
    const rest = conditions.filter((_, k) => k !== i);
    const next = { ...row };
    if (rest.length) next.conditions = rest;
    else delete next.conditions;
    row = next;
  }

  function moveCondition(i: number, by: number) {
    row = { ...row, conditions: swapped(conditions, i, i + by) };
  }

  function setMove(key: 'before' | 'after', mode: string) {
    const next = { ...row };
    if (!mode) {
      delete next[key];
    } else {
      const mv: AiMoveInfo = { mode: mode as MoveModeName };
      if (mode === 'keep_range') mv.value = row[key]?.value ?? 3;
      if (row[key]?.ignoreFreeHits) mv.ignoreFreeHits = true;
      next[key] = mv;
    }
    row = next;
  }

  function patchMove(key: 'before' | 'after', patch: Partial<AiMoveInfo>) {
    const mv = row[key];
    if (mv) row = { ...row, [key]: { ...mv, ...patch } };
  }

  const whole = (e: Event) => Math.round(Number((e.currentTarget as HTMLInputElement).value) || 0);

  /** Sets the row's wait or gap (0 removes it). */
  function setTiming(key: 'wait' | 'every', value: number) {
    const next = { ...row };
    const v = Math.max(0, Math.min(MAX_ROW_ROUNDS, value));
    if (v > 0) next[key] = v;
    else delete next[key];
    row = next;
  }
</script>

<div class="editor">
  <section>
    <div class="skillrow">
      <h5>Skill</h5>
      <h5>{isWait ? '' : 'Target'}</h5>
      <button
        type="button"
        class="pick"
        title="Change the skill"
        onclick={() => (pickingSkill = !pickingSkill)}
      >
        <AiIcon id={row.skill} {member} {catalog} size={32} />
        <span>{actionName(row.skill, catalog)}</span>
        <span class="muted">▾</span>
      </button>
      {#if !isWait}
        <label class="target">
          <select
            value={aim}
            disabled={targets.length < 2}
            onchange={(e) => pickTarget(e.currentTarget.value as AiTargetName)}
          >
            {#each targets as t (t)}<option value={t}>{TARGET_LABELS[t]}</option>{/each}
          </select>
        </label>
      {/if}
    </div>
    {#if pickingSkill}
      <div class="grid" role="listbox">
        {#each choices as c (c.id)}
          <button
            type="button"
            class="cell"
            class:cur={c.id === row.skill}
            aria-label={c.name}
            onclick={() => pickSkill(c.id)}
          >
            <AiIcon id={c.id} {member} {catalog} size={40} />
          </button>
        {/each}
      </div>
    {/if}
  </section>

  <section>
    <h5>Conditions <span class="muted">{conditions.length}/{MAX_AI_CONDITIONS}</span></h5>
    {#each conditions as c, i (i)}
      {@const def = CONDITION.get(c.kind)}
      <div class="cond">
        <button
          type="button"
          class="req"
          class:opt={c.required === false}
          title="Required: the skill is used only if this is true. Otherwise it only picks between targets and is ignored when nothing matches."
          onclick={() => setCondition(i, { required: c.required === false ? undefined : false })}
        >
          {c.required === false ? 'If possible' : 'Required'}
        </button>
        <span class="ctext">
          {#if def?.value}
            {def.label.replace(/ ?\bX\b ?/, ' ').trim()}
            {#if def.value === 'status' || def.value === 'ground'}
              <select
                value={String(c.value)}
                onchange={(e) => setCondition(i, { value: e.currentTarget.value })}
              >
                {#each def.value === 'ground' ? GROUND_CHOICES : STATUS_CHOICES as s (s.id)}<option
                    value={s.id}>{s.name}</option
                  >{/each}
              </select>
            {:else}
              <input
                type="number"
                min={def.value === 'count' ? 1 : 0}
                max={def.max}
                value={Number(c.value)}
                onchange={(e) => setCondition(i, { value: whole(e) })}
              />
              {def.value === 'percent' ? '%' : def.value === 'distance' ? 'tiles' : ''}
            {/if}
          {:else}
            {def?.label ?? c.kind}
          {/if}
        </span>
        <span class="tools">
          <button
            type="button"
            disabled={i === 0}
            title="Earlier"
            onclick={() => moveCondition(i, -1)}>▲</button
          >
          <button
            type="button"
            disabled={i === conditions.length - 1}
            title="Later"
            onclick={() => moveCondition(i, 1)}>▼</button
          >
          <button type="button" title="Remove" onclick={() => dropCondition(i)}>×</button>
        </span>
      </div>
    {/each}
    {#if conditions.length < MAX_AI_CONDITIONS}
      <button type="button" class="add" onclick={() => (addingCondition = !addingCondition)}>
        + Add condition
      </button>
    {/if}
    {#if addingCondition}
      <div class="finder">
        <input type="search" placeholder="Search conditions" bind:value={search} />
        <div class="found">
          {#each groups as g (g.scope)}
            <div class="group">{SCOPE_LABELS[g.scope]}</div>
            {#each g.items as c (c.kind)}
              <button type="button" onclick={() => addCondition(c.kind)}>{c.label}</button>
            {/each}
          {:else}
            <p class="muted small">Nothing fits.</p>
          {/each}
        </div>
      </div>
    {/if}
  </section>

  {#if !isWait}
    <section>
      <h5>Movement <span class="muted">optional</span></h5>
      {#each ['before', 'after'] as const as key (key)}
        {@const mv = row[key]}
        <div class="move">
          <span class="when">{key === 'before' ? 'Before' : 'After'}</span>
          <select value={mv?.mode ?? ''} onchange={(e) => setMove(key, e.currentTarget.value)}>
            <option value="">No move</option>
            {#each MOVE_CATALOG as m (m.mode)}
              <option value={m.mode}>{m.label.replace(' X ', ' ')}</option>
            {/each}
          </select>
          {#if mv?.mode === 'keep_range'}
            <input
              type="number"
              min="1"
              max="12"
              value={mv.value ?? 3}
              onchange={(e) => patchMove(key, { value: whole(e) })}
            />
            tiles
          {/if}
          {#if mv}
            <label class="free" title="Walk even when enemies get a free hit on the way.">
              <input
                type="checkbox"
                checked={!!mv.ignoreFreeHits}
                onchange={(e) =>
                  patchMove(key, { ignoreFreeHits: e.currentTarget.checked || undefined })}
              />
              Ignore free hits
            </label>
          {/if}
        </div>
      {/each}
    </section>
    <section>
      <h5>Timing <span class="muted">optional</span></h5>
      <label class="move">
        <span class="when wide">Wait first</span>
        <input
          type="number"
          min="0"
          max={MAX_ROW_ROUNDS}
          value={row.wait ?? 0}
          onchange={(e) => setTiming('wait', whole(e))}
        />
        rounds
      </label>
      <label class="move">
        <span class="when wide">Then every</span>
        <input
          type="number"
          min="0"
          max={MAX_ROW_ROUNDS}
          value={row.every ?? 0}
          onchange={(e) => setTiming('every', whole(e))}
        />
        rounds at most
      </label>
    </section>
  {/if}
</div>

<style>
  .editor {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 10px;
    padding: 6px 4px 4px;
    font-size: 11px;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  h5 {
    margin: 0;
    font-size: 10px;
    font-weight: normal;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--gold);
  }
  button,
  select,
  input {
    font-size: 11px;
  }
  .skillrow {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px 8px;
  }
  .pick,
  .target select {
    height: 44px;
    box-sizing: border-box;
  }
  .pick {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 3px 8px;
    text-align: left;
  }
  .pick .muted {
    margin-left: auto;
  }
  .target {
    display: flex;
  }
  .target select {
    flex: 1;
    min-width: 0;
  }
  .grid {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    max-height: 220px;
    overflow-y: auto;
    padding: 6px;
    border: 1px solid var(--line);
    border-radius: 6px;
    scrollbar-width: thin;
  }
  .cell {
    padding: 2px;
    background: transparent;
    border: 2px solid transparent;
    border-radius: 50%;
  }
  .cell:hover {
    background: #2a2630;
  }
  .cell.cur {
    border-color: #6a5a2a;
  }
  .cur {
    color: var(--gold);
  }
  .cond {
    display: grid;
    grid-template-columns: 70px 1fr auto;
    align-items: center;
    gap: 4px;
    padding: 2px 4px;
    background: #14111a;
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  .req {
    padding: 1px 2px;
    font-size: 10px;
    color: #9fe39f;
    background: #1d3a1d;
    border-color: #3f8a3f;
  }
  .req.opt {
    color: var(--muted);
    background: #1f1b27;
    border: 1px dashed #3a3446;
    font-style: italic;
  }
  .ctext input[type='number'] {
    width: 68px;
  }
  .tools {
    display: flex;
    gap: 2px;
  }
  .tools button {
    padding: 0 4px;
  }
  .add {
    align-self: flex-start;
  }
  .finder {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .finder input {
    height: 36px;
    padding: 0 10px;
    font-size: 13px;
    box-sizing: border-box;
  }
  .found {
    display: flex;
    flex-direction: column;
    max-height: 200px;
    overflow-y: auto;
    border: 1px solid var(--line);
    border-radius: 6px;
    scrollbar-width: thin;
  }
  .found button {
    text-align: left;
    border: 0;
    border-radius: 0;
    background: transparent;
  }
  .group {
    padding: 2px 6px;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    background: #1a1620;
  }
  .move {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
  }
  .when {
    width: 44px;
    color: var(--muted);
  }
  .when.wide {
    width: 70px;
  }
  .move input[type='number'] {
    width: 56px;
  }
  .move select {
    max-width: 190px;
  }
  .move input[type='number'] {
    width: 56px;
  }
  .free {
    display: flex;
    align-items: center;
    gap: 3px;
    color: var(--muted);
  }
  p {
    margin: 0;
  }
</style>

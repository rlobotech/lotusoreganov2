<script lang="ts">
  import type { MemberInfo, SkillInfo } from '@game/shared';
  import { CLASS_COLORS, classLabel, orderedClassTabs, stepTab } from './classTabs.ts';
  import { SPELLBOOK_TIPS, skillTip } from './skillTips.ts';
  import { iconState, initials, rowLevels, treeLayout } from './skillTree.ts';

  let {
    member,
    catalog,
    cls,
    onselect,
  }: {
    member: MemberInfo;
    catalog: readonly SkillInfo[];
    /** The class tree shown (the first tab when it is not one of the hero's). */
    cls: string;
    onselect: (cls: string) => void;
  } = $props();

  // Every cell is this big; the icons sit in the middle of theirs and the arrows join the middles.
  const CELL_W = 70;
  const CELL_H = 62;
  const ICON = 42;
  const LABEL = 26;

  const tabs = $derived(orderedClassTabs(member.classSkills, member.cls));
  const current = $derived(tabs.find((t) => t.id === cls) ?? tabs[0]);
  const layout = $derived(treeLayout(catalog, current?.id ?? ''));
  const color = $derived(CLASS_COLORS[current?.id ?? ''] ?? 'var(--gold)');
  const place = (row: number, col: number) => ({
    x: col * CELL_W + CELL_W / 2,
    y: row * CELL_H + CELL_H / 2,
  });
  const cellOf = (id: string) => layout.cells.find((c) => c.skill.id === id);

  /** An arrow between two icons, shortened so it starts and ends at their edges. */
  function arrowPath(from: string, to: string) {
    const a = cellOf(from);
    const b = cellOf(to);
    if (!a || !b) return null;
    const p = place(a.row, a.col);
    const q = place(b.row, b.col);
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const ux = (q.x - p.x) / len;
    const uy = (q.y - p.y) / len;
    const pad = ICON / 2 + 2;
    return {
      x1: p.x + ux * pad,
      y1: p.y + uy * pad,
      x2: q.x - ux * (pad + 3),
      y2: q.y - uy * (pad + 3),
    };
  }

  const learnedFrom = (id: string) => member.skills.includes(id);
  const reached = (s: SkillInfo) => (member.skillLevels[s.id]?.level ?? 0) > 0;
  const hint = (s: SkillInfo) =>
    learnedFrom(s.id)
      ? undefined
      : 'It is learned on its own once the class level of its row and its other requirements are met.';
</script>

<div class="tree" style:--c={color}>
  {#if current}
    <div class="head">
      {#if tabs.length > 1}
        <button
          class="step"
          aria-label="Previous class tree"
          onclick={() =>
            onselect(
              stepTab(
                tabs.map((t) => t.id),
                current.id,
                -1,
              ),
            )}>◀</button
        >
      {:else}
        <span class="step off"></span>
      {/if}
      <div class="title" data-tip={SPELLBOOK_TIPS.tree}>
        <strong>{classLabel(current.id)}</strong>
        <span class="muted">class skill level {current.level} / {current.max}</span>
      </div>
      {#if tabs.length > 1}
        <button
          class="step"
          aria-label="Next class tree"
          onclick={() =>
            onselect(
              stepTab(
                tabs.map((t) => t.id),
                current.id,
                1,
              ),
            )}>▶</button
        >
      {:else}
        <span class="step off"></span>
      {/if}
    </div>

    {#if tabs.length > 1}
      <div class="tabs">
        {#each tabs as t (t.id)}
          <button
            class="chip"
            class:on={t.id === current.id}
            style:--tc={CLASS_COLORS[t.id] ?? 'var(--gold)'}
            data-tip="{classLabel(t.id)} tree
Class skill level {t.level} of {t.max}. Click to show it."
            onclick={() => onselect(t.id)}
          >
            {classLabel(t.id)} <span class="muted">{t.level}</span>
          </button>
        {/each}
      </div>
    {/if}

    <div class="scroll">
      <div class="canvas" style:height="{layout.rows * CELL_H}px">
        {#each rowLevels(layout.rows) as lv, i (i)}
          <div
            class="rowlabel"
            style:top="{i * CELL_H}px"
            style:height="{CELL_H}px"
            data-tip="Row {i + 1}
Opens at {classLabel(current.id)} class skill level {lv}."
          >
            {lv}
          </div>
        {/each}
        <div class="field" style:left="{LABEL}px" style:width="{3 * CELL_W}px">
          <svg width={3 * CELL_W} height={layout.rows * CELL_H} aria-hidden="true">
            <defs>
              <marker
                id="head-{member.id}"
                viewBox="0 0 8 8"
                refX="6"
                refY="4"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M0 0 L8 4 L0 8 Z" fill="context-stroke" />
              </marker>
            </defs>
            {#each layout.arrows as a (a.from + a.to)}
              {@const p = arrowPath(a.from, a.to)}
              {#if p}
                {@const done =
                  reached(cellOf(a.from)!.skill) &&
                  (member.skillLevels[a.from]?.level ?? 0) >= a.level}
                <line {...p} class="arrow" class:done marker-end="url(#head-{member.id})" />
                {#if a.level > 1}
                  <text x={p.x2} y={p.y2 - 5} class="need" text-anchor="middle">{a.level}</text>
                {/if}
              {/if}
            {/each}
          </svg>
          {#each layout.cells as c (c.skill.id)}
            {@const st = iconState(c.skill, member)}
            {@const lv = member.skillLevels[c.skill.id]?.level}
            <div
              class="icon {st}"
              class:passive={c.skill.passive}
              style:left="{c.col * CELL_W + (CELL_W - ICON) / 2}px"
              style:top="{c.row * CELL_H + (CELL_H - ICON) / 2}px"
              style:width="{ICON}px"
              style:height="{ICON}px"
              data-tip={skillTip(c.skill, member, hint(c.skill))}
            >
              <span class="face"
                >{#if lv}<b>{lv}</b>{:else}{initials(c.skill.name)}{/if}</span
              >
            </div>
          {/each}
        </div>
      </div>
    </div>
  {:else}
    <p class="muted small">No skill tree yet. Read a class book in the Inventory.</p>
  {/if}
</div>

<style>
  .tree {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-height: 0;
    flex: 1;
  }
  .head {
    display: grid;
    grid-template-columns: 26px 1fr 26px;
    align-items: center;
    gap: 6px;
  }
  .step {
    min-height: 26px;
    min-width: 26px;
    padding: 0;
    font-size: 11px;
  }
  .step.off {
    display: block;
  }
  .title {
    display: flex;
    flex-direction: column;
    align-items: center;
    line-height: 1.15;
    text-align: center;
  }
  .title strong {
    color: var(--c);
    font-size: 15px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .title .muted {
    font-size: 10px;
  }
  .tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .chip {
    min-height: 22px;
    padding: 1px 7px;
    font-size: 10px;
    border-color: var(--tc);
    border-radius: 11px;
  }
  .chip.on {
    background: #2a2330;
    box-shadow: inset 0 0 0 1px var(--tc);
  }
  .scroll {
    flex: 1 1 0;
    min-height: 0;
    overflow-x: hidden;
    overflow-y: auto;
    scrollbar-width: thin;
    background: radial-gradient(ellipse at 50% 0%, #1b1722, #0d0b10);
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  .canvas {
    position: relative;
    width: 100%;
  }
  .rowlabel {
    position: absolute;
    left: 0;
    width: 26px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    color: var(--muted);
    border-top: 1px dashed #ffffff10;
  }
  .field {
    position: absolute;
    top: 0;
    height: 100%;
  }
  svg {
    position: absolute;
    inset: 0;
    overflow: visible;
  }
  .arrow {
    stroke: #5a5266;
    stroke-width: 2;
  }
  .arrow.done {
    stroke: var(--c);
  }
  .need {
    font-size: 9px;
    fill: var(--muted);
  }
  .icon {
    position: absolute;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #14111a;
    border: 2px solid #3a3444;
    border-radius: 50%;
    color: var(--muted);
    user-select: none;
  }
  .icon .face {
    font-size: 12px;
    letter-spacing: 0.03em;
  }
  .icon .face b {
    font-size: 14px;
  }
  .icon.passive {
    border-radius: 7px;
    transform: rotate(45deg) scale(0.82);
  }
  .icon.passive .face {
    transform: rotate(-45deg);
  }
  .icon.locked {
    opacity: 0.45;
    border-style: dashed;
  }
  .icon.reachable {
    border-color: #6a6074;
    border-style: dashed;
    color: #c9c3b6;
  }
  .icon.learned {
    background: color-mix(in srgb, var(--c) 35%, #14111a);
    border-color: var(--c);
    color: #fff;
  }
  .icon.carried {
    background: color-mix(in srgb, var(--c) 45%, #14111a);
    border-color: #fff;
    box-shadow: 0 0 0 2px var(--c);
    color: #fff;
  }
  [data-tip] {
    cursor: help;
  }
  p {
    margin: 0;
  }
</style>

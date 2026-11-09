<script lang="ts">
  import type { MemberInfo, SkillInfo } from '@game/shared';
  import {
    CLASS_COLORS,
    classLabel,
    classTreeView,
    missingFor,
    orderedClassTabs,
    stepTab,
  } from './classTabs.ts';

  let {
    skills,
    member,
    level,
    onCarry,
    onPutDown,
    error = '',
  }: {
    skills: SkillInfo[];
    member: MemberInfo;
    /** The party's level (some skills ask for a character level). */
    level: number;
    onCarry: (id: string) => void;
    onPutDown: (id: string) => void;
    error?: string;
  } = $props();

  const byId = $derived(new Map(skills.map((s) => [s.id, s])));
  const nameOf = (id: string) => byId.get(id)?.name ?? id;
  const classLevel = (cls: string) => member.classSkills.find((c) => c.id === cls)?.level ?? 0;

  // The tabs of this character: the trees it has levels in, the highest first.
  const tabs = $derived(orderedClassTabs(member.classSkills, member.cls));
  let chosen = $state<string | null>(null);
  let selected = $state<string | null>(null);
  // Another character brings its own tabs, starting on the tree with the most levels.
  $effect(() => {
    void member.id;
    chosen = null;
    selected = null;
  });
  const current = $derived(
    chosen && tabs.some((t) => t.id === chosen) ? chosen : (tabs[0]?.id ?? ''),
  );
  const color = $derived(CLASS_COLORS[current] ?? '#c9a85a');
  const view = $derived(classTreeView(skills, current));
  const ids = $derived(tabs.map((t) => t.id));

  function go(dir: 1 | -1) {
    chosen = stepTab(ids, current, dir);
    selected = null;
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'ArrowLeft') go(-1);
  }

  const info = $derived(selected ? byId.get(selected) : undefined);
  const known = (id: string) => member.skills.includes(id);
  const missing = (s: SkillInfo) =>
    missingFor(s, nameOf, {
      level,
      skillLevels: member.skillLevels,
      classLevel,
      homeOf: (id) => byId.get(id)?.home,
    });

  type Status = 'known' | 'ready' | 'book' | 'locked';
  /** Learned, ready to learn by itself (own tree, requirements met), a book skill, or locked. */
  function statusOf(s: SkillInfo): Status {
    if (known(s.id)) return 'known';
    const hasReq =
      !!s.requires.charLevel ||
      Object.keys(s.requires.classes ?? {}).length > 0 ||
      Object.keys(s.requires.skills ?? {}).length > 0;
    // A skill of another class, a starting skill and a book-only skill all come from a book.
    if (!hasReq || s.bookOnly || s.home !== member.cls) return 'book';
    return missing(s).length === 0 ? 'ready' : 'locked';
  }

  // Drawing: a row for each tier, nodes spread across the row.
  const COL_W = 104;
  const ROW_H = 104;
  const PAD = 40;
  const width = $derived(Math.max(view.width, 3) * COL_W);
  const height = $derived(Math.max(view.tiers, 1) * ROW_H + PAD);
  const pos = $derived(
    new Map(
      view.nodes.map((n) => [
        n.id,
        { x: ((n.col + 0.5) / n.cols) * width, y: n.tier * ROW_H + PAD },
      ]),
    ),
  );

  const MEASURE: Record<string, string> = {
    damage: 'the damage it causes',
    healing: 'the health it restores',
    uses: 'how often it is used',
  };
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div class="tree" role="group" aria-label="Class skills" tabindex="0" onkeydown={onKey}>
  <div class="head" style="border-color:{color}">
    <button class="arrow" aria-label="Previous class" onclick={() => go(-1)}>&#9664;</button>
    <div class="title">
      <div class="cls" style="color:{color}">{classLabel(current)}</div>
      <div class="muted small">class skill level {classLevel(current)} / 100</div>
    </div>
    <button class="arrow" aria-label="Next class" onclick={() => go(1)}>&#9654;</button>
  </div>
  {#if tabs.length > 1}
    <div class="dots" role="tablist" aria-label="Class trees">
      {#each tabs as t (t.id)}
        <button
          role="tab"
          aria-selected={t.id === current}
          class="dot"
          class:on={t.id === current}
          style="--c:{CLASS_COLORS[t.id] ?? '#c9a85a'}"
          onclick={() => {
            chosen = t.id;
            selected = null;
          }}
        >
          {classLabel(t.id)} <span class="lv">{t.level}</span>
        </button>
      {/each}
    </div>
  {/if}

  <div class="scroll">
    <svg
      viewBox="0 0 {width} {height}"
      role="group"
      aria-label="{classLabel(current)} skills"
      style="width:{width}px;max-width:100%"
    >
      {#each view.edges as e (e.from + e.to)}
        {@const a = pos.get(e.from)}
        {@const b = pos.get(e.to)}
        {#if a && b}
          <line
            x1={a.x}
            y1={a.y + 18}
            x2={b.x}
            y2={b.y - 18}
            stroke={color}
            stroke-width={known(e.to) ? 3 : 1.6}
            stroke-opacity={known(e.to) ? 0.9 : 0.4}
          />
        {/if}
      {/each}
      {#each view.nodes as n (n.id)}
        {@const s = byId.get(n.id)}
        {@const p = pos.get(n.id)}
        {#if s && p}
          {@const st = statusOf(s)}
          {@const lv = member.skillLevels[n.id]?.level}
          <g
            class="node"
            class:locked={st === 'locked'}
            transform="translate({p.x} {p.y})"
            role="button"
            tabindex="0"
            aria-label="{s.name}, {st === 'known' ? `level ${lv}` : st}"
            onclick={() => (selected = selected === n.id ? null : n.id)}
            onkeydown={(e) =>
              (e.key === 'Enter' || e.key === ' ') && (selected = selected === n.id ? null : n.id)}
          >
            {#if member.equipped.includes(n.id)}
              <circle r="22" fill="none" stroke="#fff" stroke-width="2.5" />
            {/if}
            {#if selected === n.id}
              <circle r="26" fill="none" stroke="#f2d04a" stroke-width="3" />
            {/if}
            {#if s.passive}
              <rect
                x="-13"
                y="-13"
                width="26"
                height="26"
                rx="5"
                transform="rotate(45)"
                fill={st === 'known' ? color : '#16131c'}
                stroke={color}
                stroke-width="2.5"
                stroke-dasharray={st === 'book' ? '4 3' : undefined}
              />
            {:else}
              <circle
                r="17"
                fill={st === 'known' ? color : '#16131c'}
                stroke={color}
                stroke-width="2.5"
                stroke-dasharray={st === 'book' ? '4 3' : undefined}
              />
            {/if}
            {#if st === 'known'}
              <text class="num" y="5">{lv}</text>
            {:else if st === 'ready'}
              <text class="num ready" y="5">+</text>
            {/if}
            {#if member.skillIssues[n.id]}
              <circle cx="15" cy="-15" r="5" fill="#e05050" />
            {/if}
            <text class="name" y="36">{s.name}</text>
          </g>
        {/if}
      {/each}
    </svg>
  </div>
</div>

<div class="legend muted small">
  <span><i class="mark full"></i> learned (level)</span>
  <span><i class="mark ring"></i> carried</span>
  <span><i class="mark plus"></i> ready to learn (+)</span>
  <span><i class="mark dash"></i> needs a book</span>
  <span>&#9670; passive</span>
</div>

<div class="detail card">
  {#if info}
    {@const st = statusOf(info)}
    {@const lv = member.skillLevels[info.id]}
    <div class="row">
      <h4>{info.name}</h4>
      <span class="muted small">{classLabel(info.home)}</span>
    </div>
    {#if st === 'known' && lv}
      <div class="small">
        Level {lv.level}{lv.next === null ? ' (max)' : ` · ${lv.xp}/${lv.next} to the next`}
      </div>
    {/if}
    <div class="muted small">
      {info.passive ? 'Passive: always on, takes no slot. ' : ''}Levels up with {MEASURE[
        info.measure
      ] ?? info.measure}.
      {#if !info.usable && !info.passive}Not usable yet: it needs a feature the game does not have.{/if}
    </div>
    {#if st !== 'known'}
      {#if st === 'book'}
        <div class="small">
          {info.home !== member.cls
            ? `A skill of the ${classLabel(info.home)}: only a skill book teaches it.`
            : 'A starting skill: it comes with a class or from a skill book.'}
        </div>
      {/if}
      {#each missing(info) as need (need)}
        <div class="small bad">✗ Needs {need}</div>
      {:else}
        {#if st === 'ready'}<div class="small good">
            ✓ Requirements met: it is learned on its own.
          </div>{/if}
      {/each}
    {:else if info.needs.length}
      <div class="muted small">Requirements met: {info.needs.join(', ')}.</div>
    {/if}
    {#if member.skillIssues[info.id]}
      <div class="small bad">Cannot be used now: {member.skillIssues[info.id]}</div>
    {/if}
    {#if member.mine && st === 'known' && info.usable && !info.passive}
      {#if member.equipped.includes(info.id)}
        <button onclick={() => onPutDown(info.id)}>Put down</button>
      {:else}
        <button
          disabled={member.equipped.length >= member.equipLimit}
          onclick={() => onCarry(info.id)}>Carry</button
        >
        {#if member.equipped.length >= member.equipLimit}
          <span class="muted small">Only {member.equipLimit} can be carried at this level.</span>
        {/if}
      {/if}
    {/if}
  {:else}
    <div class="muted small">
      Tap a skill for details. Use the arrows (or the left and right keys) to change class tree.
    </div>
  {/if}
  {#if error}<p class="bad small">{error}</p>{/if}
</div>

<style>
  .tree {
    display: flex;
    flex-direction: column;
    gap: 8px;
    outline: none;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 10px;
    background: var(--panel);
    border: 1px solid;
    border-radius: 8px;
  }
  .title {
    text-align: center;
  }
  .cls {
    font-size: 20px;
    font-weight: bold;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  .arrow {
    min-width: 48px;
    min-height: 44px;
  }
  .dots {
    display: flex;
    gap: 6px;
    overflow-x: auto;
    padding-bottom: 2px;
  }
  .dot {
    flex: none;
    font-size: 12px;
    padding: 4px 10px;
    border-color: var(--c);
    border-radius: 14px;
    opacity: 0.7;
  }
  .dot.on {
    opacity: 1;
    background: var(--panel-2);
    border-width: 2px;
  }
  .dot .lv {
    color: var(--muted);
    margin-left: 4px;
  }
  .scroll {
    overflow: auto;
    max-height: 56vh;
    background: radial-gradient(circle at top, #1b1824 0%, #0d0b10 80%);
    border: 1px solid var(--line);
    border-radius: 8px;
    display: flex;
    justify-content: center;
  }
  svg {
    display: block;
    height: auto;
  }
  .node {
    cursor: pointer;
  }
  .node.locked {
    opacity: 0.55;
  }
  .node:focus-visible circle,
  .node:focus-visible rect {
    stroke: #fff;
  }
  .num {
    fill: #0d0b10;
    font-size: 15px;
    font-weight: bold;
    text-anchor: middle;
    pointer-events: none;
  }
  .num.ready {
    fill: #f2d04a;
    font-size: 20px;
  }
  .name {
    fill: #f4ecd8;
    font-size: 12px;
    text-anchor: middle;
    paint-order: stroke;
    stroke: #0d0b10;
    stroke-width: 3px;
    pointer-events: none;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    margin: 8px 0;
  }
  .mark {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    border: 2px solid #c9a85a;
    margin-right: 4px;
    vertical-align: -1px;
  }
  .mark.full {
    background: #c9a85a;
  }
  .mark.ring {
    border-color: #fff;
  }
  .mark.plus {
    border-color: #f2d04a;
  }
  .mark.dash {
    border-style: dashed;
  }
  .detail {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
  }
  h4 {
    margin: 0;
  }
  .detail button {
    align-self: flex-start;
  }
</style>

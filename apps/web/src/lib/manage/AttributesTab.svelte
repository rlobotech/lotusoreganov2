<script lang="ts">
  import {
    BASE_ATTRIBUTE,
    MAX_ATTRIBUTE,
    type DamageTypeName,
    type MemberInfo,
  } from '@game/shared';
  import { api } from '../api.ts';
  import { InventoryDnd, provideDnd } from '../inventory/dnd.svelte.ts';
  import CharacterPanel from '../inventory/CharacterPanel.svelte';
  import { placeTooltip } from '../inventory/gesture.ts';
  import { DAMAGE_LABELS } from '../inventory/itemUi.ts';
  import ItemPopover from '../inventory/ItemPopover.svelte';
  import TeamStrip from '../inventory/TeamStrip.svelte';
  import { ATTR_LABELS, ATTRS } from '../labels.ts';
  import { mineFirst } from '../members.ts';
  import { manage, session } from '../session.svelte.ts';
  import {
    attributeTip,
    classSkillTip,
    combatTip,
    extraTip,
    healthTip,
    manaTip,
    plusTip,
    pointsTip,
    resistTip,
    SECTION_TIPS,
    weaponTip,
  } from './attrTips.ts';

  let { memberId = $bindable() }: { memberId: string | null } = $props();

  const party = $derived(session.party!);
  const members = $derived(mineFirst(party.members));
  let error = $state('');
  let scroller = $state<HTMLElement | null>(null);

  async function run(call: Parameters<typeof manage>[0]) {
    error = await manage(call);
  }

  // The worn gear is only looked at here: items open their card but cannot be moved.
  provideDnd(
    new InventoryDnd({ move: () => undefined, quick: () => undefined, owns: () => false }),
  );

  /** Selects a hero (its column is highlighted and scrolled into view), or unselects it. */
  function pick(id: string) {
    if (memberId === id) {
      memberId = null;
      return;
    }
    memberId = id;
    scroller
      ?.querySelector(`[data-member="${id}"]`)
      ?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
  }

  // ---- hover cards: anything with a data-tip attribute explains itself ----
  let tipText = $state('');
  let tipEl = $state<HTMLElement | null>(null);
  let tipHost: HTMLElement | null = null;
  let tipRect = $state<{ left: number; top: number; right: number; bottom: number } | null>(null);
  let tipPos = $state({ x: 0, y: 0 });

  function showTip(host: HTMLElement) {
    tipHost = host;
    tipText = host.dataset.tip ?? '';
    tipRect = host.getBoundingClientRect();
  }
  function hideTip() {
    tipHost = null;
    tipRect = null;
    tipText = '';
  }
  const hostOf = (target: EventTarget | null) =>
    (target as HTMLElement | null)?.closest?.<HTMLElement>('[data-tip]') ?? null;

  function over(e: PointerEvent) {
    if (e.pointerType === 'touch') return;
    const host = hostOf(e.target);
    if (host && host !== tipHost) showTip(host);
    else if (!host) hideTip();
  }
  function out(e: PointerEvent) {
    if (e.pointerType === 'touch') return;
    const to = e.relatedTarget as Node | null;
    if (tipHost && !(to && tipHost.contains(to))) hideTip();
  }
  // A finger has no hover: touching something shows its card, touching it again or elsewhere hides it.
  function down(e: PointerEvent) {
    if (e.pointerType !== 'touch') return;
    const host = hostOf(e.target);
    if (host && host !== tipHost) showTip(host);
    else hideTip();
  }

  // Place the card next to its element once it has a size.
  $effect(() => {
    if (!tipRect || !tipEl) return;
    const r = tipEl.getBoundingClientRect();
    tipPos = placeTooltip(tipRect, { w: r.width, h: r.height }, { w: innerWidth, h: innerHeight });
  });

  const PHYSICAL: DamageTypeName[] = ['piercing', 'smash', 'cut', 'blood'];
  const MAGICAL: DamageTypeName[] = [
    'fire',
    'water',
    'electric',
    'air',
    'earth',
    'poison',
    'dark',
    'light',
  ];

  const pct = (a: number, b: number) => (b > 0 ? Math.max(0, Math.min(100, (a / b) * 100)) : 0);
  const sorted = (m: MemberInfo) => [...m.classSkills].sort((a, b) => a.name.localeCompare(b.name));
  const atCap = (m: MemberInfo, k: (typeof ATTRS)[number]) =>
    BASE_ATTRIBUTE + m.attributes.alloc[k] >= MAX_ATTRIBUTE;
  const lower = (t: DamageTypeName) => DAMAGE_LABELS[t].toLowerCase();
  const label = (t: DamageTypeName) => DAMAGE_LABELS[t];
</script>

<svelte:window onscroll={hideTip} />

<div class="attrs">
  <TeamStrip {members} selected={memberId} onselect={pick} />
  {#if error}<p class="bad">{error}</p>{/if}

  <div class="scroller" bind:this={scroller} onscroll={hideTip}>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="grid"
      style:--n={members.length}
      onpointerover={over}
      onpointerout={out}
      onpointerdown={down}
    >
      <!-- One row per square; every hero is a column, so the squares line up across the party. -->
      {#each members as m (m.id)}
        <div class="cell" class:sel={m.id === memberId} data-member={m.id}>
          <CharacterPanel
            member={m}
            personalSize={party.personalBagSize}
            level={party.level}
            active={m.id === memberId}
            compact
            onpick={(who) => pick(who.id)}
          />
        </div>
      {/each}

      {#each members as m (m.id)}
        <section class="card" class:sel={m.id === memberId}>
          <h4 data-tip={SECTION_TIPS.main}>Main</h4>
          <div class="bar-row" data-tip={healthTip(m)}>
            <span class="k">HP</span>
            <div class="bar">
              <div class="fill hp" style:width="{pct(m.alive ? m.hp : 0, m.maxHp)}%"></div>
            </div>
            <span class="num">{m.alive ? m.hp : 0}/{m.maxHp}</span>
          </div>
          <div class="bar-row" data-tip={manaTip(m)}>
            <span class="k">MP</span>
            <div class="bar">
              <div class="fill mp" style:width="{pct(m.mana, m.maxMana)}%"></div>
            </div>
            <span class="num">{m.mana}/{m.maxMana}</span>
          </div>
          <div class="row" data-tip={weaponTip(m, 'weapon', label)}>
            <span>Weapon</span>
            <strong>
              {#if m.combat.weapon}
                {m.combat.weapon.min + m.combat.gains.physical}-{m.combat.weapon.max +
                  m.combat.gains.physical}
                {lower(m.combat.weapon.type)}
              {:else}
                <span class="muted">Bare hands</span>
              {/if}
            </strong>
          </div>
          {#if m.combat.offWeapon}
            <div class="row" data-tip={weaponTip(m, 'offhand', label)}>
              <span>Off hand</span>
              <strong>
                {m.combat.offWeapon.min + m.combat.gains.physical}-{m.combat.offWeapon.max +
                  m.combat.gains.physical}
                {lower(m.combat.offWeapon.type)}
              </strong>
            </div>
          {/if}
          {#each m.combat.extra as e (e.type)}
            <div class="row muted" data-tip={extraTip(e, label)}>
              <span>Extra</span><span>+{e.min}-{e.max} {lower(e.type)}</span>
            </div>
          {/each}
        </section>
      {/each}

      {#each members as m (m.id)}
        <section class="card" class:sel={m.id === memberId}>
          <h4 data-tip={SECTION_TIPS.attributes}>
            Attributes
            <span class="pts" class:has={m.points > 0} data-tip={pointsTip(m)}>
              {#if m.mine}{m.points} to spend{:else}look only{/if}
            </span>
          </h4>
          {#each ATTRS as k (k)}
            <div class="attr" data-tip={attributeTip(m, k)}>
              <span class="aname">{ATTR_LABELS[k]}</span>
              <strong class="aval">{m.attributes.total[k]}</strong>
              <span class="plusbox" data-tip={plusTip(m, k)}>
                <button
                  class="plus"
                  disabled={!m.mine || m.points < 1 || atCap(m, k)}
                  onclick={() => run(() => api.allocate(party.id, m.id, { [k]: 1 }))}
                  aria-label="Add a point to {ATTR_LABELS[k]} for {m.name}">+</button
                >
              </span>
            </div>
          {/each}
          <label class="check" data-tip={SECTION_TIPS.auto}>
            <input
              type="checkbox"
              checked={m.autoAlloc}
              disabled={!m.mine}
              onchange={(e) => run(() => api.autoAlloc(party.id, m.id, e.currentTarget.checked))}
            />
            Spend new points automatically
          </label>
          <button
            class="small-btn"
            data-tip={SECTION_TIPS.reset}
            disabled={!m.mine}
            onclick={() => run(() => api.resetPoints(party.id, m.id))}
          >
            Reset spent points
          </button>
        </section>
      {/each}

      {#each members as m (m.id)}
        <section class="card" class:sel={m.id === memberId}>
          <h4 data-tip={SECTION_TIPS.combat}>Combat</h4>
          <div class="row" data-tip={combatTip(m, 'evasion')}>
            <span>Evasion</span><strong>{m.derived.evasion}%</strong>
          </div>
          <div class="row" data-tip={combatTip(m, 'crit')}>
            <span>Critical chance</span><strong>{m.derived.crit}%</strong>
          </div>
          <div class="row" data-tip={combatTip(m, 'initiative')}>
            <span>Initiative</span><strong>{m.derived.speed}</strong>
          </div>
          <div class="row" data-tip={combatTip(m, 'move')}>
            <span>Move</span><strong>{m.derived.move}</strong>
          </div>
          <div class="row" data-tip={combatTip(m, 'accuracy')}>
            <span>Accuracy bonus</span><strong
              >{m.derived.accuracy > 0 ? '+' : ''}{m.derived.accuracy}%</strong
            >
          </div>
          <div class="row" data-tip={combatTip(m, 'regen')}>
            <span>Mana per round</span><strong>{m.derived.manaRegen}</strong>
          </div>
        </section>
      {/each}

      {#each members as m (m.id)}
        <section class="card" class:sel={m.id === memberId}>
          <h4 data-tip={SECTION_TIPS.classSkills}>Class skills</h4>
          {#each sorted(m) as s (s.id)}
            <div class="row" class:muted={s.level === 0} data-tip={classSkillTip(s)}>
              <span>{s.name}</span>
              <span>
                {#if s.level > 0}<strong>{s.level}</strong>{:else}0{/if}
                <span class="muted tiny">/ {s.max}</span>
              </span>
            </div>
          {/each}
        </section>
      {/each}

      {#each members as m (m.id)}
        <section class="card" class:sel={m.id === memberId}>
          <h4 data-tip={SECTION_TIPS.resistances}>Resistances</h4>
          {#each [{ name: 'Physical', tip: SECTION_TIPS.physical, types: PHYSICAL }, { name: 'Magic', tip: SECTION_TIPS.magical, types: MAGICAL }] as g (g.name)}
            <div class="group">
              <span class="gname" data-tip={g.tip}>{g.name}</span>
              <div class="glist">
                {#each g.types as t (t)}
                  {@const r = m.combat.resist[t]}
                  <div class="row" data-tip={resistTip(label(t), r)}>
                    <span>{label(t)}</span>
                    <span>
                      {#if r}<strong>{r.pct}%</strong>{:else}<span class="muted">0%</span>{/if}
                    </span>
                  </div>
                {/each}
              </div>
            </div>
          {/each}
        </section>
      {/each}
    </div>
  </div>
</div>

{#if tipText && tipRect}
  <div class="tipcard" bind:this={tipEl} style="left:{tipPos.x}px;top:{tipPos.y}px" role="tooltip">
    {#each tipText.split('\n') as line, i}
      {#if i === 0}<strong>{line}</strong>{:else}<span>{line}</span>{/if}
    {/each}
  </div>
{/if}

<ItemPopover worn={() => []} />

<style>
  .attrs {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
  }
  .scroller {
    overflow-x: auto;
    padding-bottom: 6px;
    scrollbar-width: thin;
  }
  /* One column per hero, as wide as an inventory panel, so five fit in 1920 px. */
  .grid {
    display: grid;
    grid-template-columns: repeat(var(--n), 264px);
    gap: 10px;
    justify-content: center;
    width: max-content;
    min-width: 100%;
    font-size: 12px;
  }
  .cell {
    display: flex;
  }
  .cell :global(.panel) {
    width: 100%;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 8px 10px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  .card.sel {
    border-color: #6a5a2a;
  }
  h4 {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin: 0 0 2px;
    font-size: 11px;
    font-weight: normal;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--gold);
  }
  .pts {
    font-size: 11px;
    letter-spacing: 0;
    text-transform: none;
    color: var(--muted);
  }
  .pts.has {
    color: #8affb0;
  }
  .row {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    padding: 2px 0;
    border-top: 1px solid var(--line);
  }
  .row:first-of-type {
    border-top: 0;
  }
  .bar-row {
    display: grid;
    grid-template-columns: 22px 1fr auto;
    align-items: center;
    gap: 6px;
    padding: 2px 0;
  }
  .bar {
    height: 8px;
    background: #2a2a30;
    border-radius: 4px;
    overflow: hidden;
  }
  .fill {
    height: 100%;
  }
  .fill.hp {
    background: var(--green);
  }
  .fill.mp {
    background: #4a8ae0;
  }
  .num {
    font-size: 11px;
    min-width: 56px;
    text-align: right;
  }
  /* The attributes are the numbers a player reads most, so they are set bigger. */
  .attr {
    display: grid;
    grid-template-columns: 1fr auto 26px;
    align-items: center;
    gap: 10px;
    padding: 5px 0;
    border-top: 1px solid var(--line);
  }
  .attr:first-of-type {
    border-top: 0;
  }
  .aname {
    font-size: 15px;
  }
  .aval {
    font-size: 17px;
    color: var(--gold);
  }
  .plusbox {
    display: flex;
    justify-content: flex-end;
  }
  .plus {
    min-height: 24px;
    min-width: 24px;
    width: 24px;
    height: 24px;
    padding: 0;
    line-height: 1;
    font-size: 15px;
  }
  .tiny {
    font-size: 10px;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 4px;
    font-size: 11px;
  }
  input[type='checkbox'] {
    width: 16px;
    height: 16px;
  }
  .small-btn {
    min-height: 26px;
    padding: 2px 8px;
    font-size: 11px;
    align-self: flex-start;
  }
  /* Resistances: one list, with Physical and Magic written down the side of their rows. */
  .group {
    display: flex;
    gap: 8px;
  }
  .group + .group {
    margin-top: 4px;
    padding-top: 4px;
    border-top: 1px solid var(--line);
  }
  .gname {
    writing-mode: vertical-rl;
    transform: rotate(180deg);
    text-align: center;
    font-size: 10px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--gold);
    border-right: 1px solid var(--line);
    padding-left: 6px;
    flex: none;
  }
  .glist {
    flex: 1;
    min-width: 0;
  }
  .glist .row:first-child {
    border-top: 0;
  }
  [data-tip] {
    cursor: help;
  }
  .tipcard {
    position: fixed;
    z-index: 80;
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: max-content;
    max-width: 280px;
    padding: 8px 10px;
    background: rgba(13, 11, 16, 0.97);
    border: 1px solid var(--gold);
    border-radius: 8px;
    font-size: 12px;
    line-height: 1.35;
    pointer-events: none;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5);
  }
  .tipcard strong {
    color: var(--gold);
  }
  .tipcard span {
    color: var(--text);
  }
</style>

<script lang="ts">
  import type { SkillCardData } from './skillTips.ts';

  let { card }: { card: SkillCardData } = $props();
</script>

<div class="skill-card" style:--c={card.color}>
  <div class="head">
    <span class="icon" class:passive={card.passive}><span>{card.initials}</span></span>
    <div class="titles">
      <div class="name">{card.name}</div>
      <div class="kind">{card.sub}</div>
    </div>
  </div>

  {#if card.progress !== null}
    <div class="level">
      <div class="row">
        <span>{card.levelText}</span>
        <span class="muted">{card.progressText}</span>
      </div>
      <div class="bar"><div class="fill" style:width="{card.progress * 100}%"></div></div>
    </div>
  {:else}
    <div class="tag">{card.levelText}</div>
  {/if}

  {#if card.description.length}
    <section class="desc">
      {#each card.description as d (d)}
        <div>{d}</div>
      {/each}
    </section>
  {/if}

  {#if card.output}
    <section>
      <div class="damage">
        <span class="big" style:color={card.output.color}>
          {card.output.min}-{card.output.max}
        </span>
        <span class="muted">{card.output.label}</span>
      </div>
    </section>
  {/if}

  {#if card.stats.length}
    <section>
      {#each card.stats as s (s.label)}
        <div class="row">
          <span class="muted">{s.label}</span>
          <span class="val">{s.value}</span>
        </div>
      {/each}
    </section>
  {/if}

  {#if card.power}
    <section>
      <div class="sub">Power</div>
      <div class="power">
        <span class="big">+{card.power.total}%</span>
        <span class="muted">damage and effects</span>
      </div>
      <div class="row small">
        <span class="muted">Skill level</span><span class="up">+{card.power.fromLevel}%</span>
      </div>
      <div class="row small">
        <span class="muted">{card.power.cls} level {card.power.classLevel}</span>
        <span class="up">+{card.power.fromClass}%</span>
      </div>
      {#if card.next}<div class="next">{card.next}</div>{/if}
    </section>
  {/if}

  {#if card.needs.length}
    <section>
      <div class="sub">Requires</div>
      {#each card.needs as n (n)}
        <div class="need">{n}</div>
      {/each}
      <div class="muted small">Learned on its own once everything is met.</div>
    </section>
  {/if}

  {#if card.warn}<div class="warn">{card.warn}</div>{/if}
  {#if card.note}<div class="note">{card.note}</div>{/if}
</div>

<style>
  .skill-card {
    display: flex;
    flex-direction: column;
    gap: 9px;
    width: 250px;
    box-sizing: border-box;
    padding: 12px 14px 10px;
    background: linear-gradient(180deg, #221d2b, #15121b);
    border: 1px solid #4a3f2a;
    border-top: 3px solid var(--c);
    border-radius: 6px;
    box-shadow: 0 8px 28px #000b;
    font-size: 13px;
    line-height: 1.3;
    text-align: left;
  }
  .head {
    display: flex;
    gap: 12px;
    align-items: center;
  }
  .icon {
    flex: none;
    width: 40px;
    height: 40px;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 2px solid var(--c);
    border-radius: 50%;
    background: color-mix(in srgb, var(--c) 28%, #14111a);
    color: #fff;
    font-size: 13px;
  }
  .icon.passive {
    border-radius: 7px;
    transform: rotate(45deg) scale(0.82);
  }
  .icon.passive span {
    transform: rotate(-45deg);
  }
  .titles {
    min-width: 0;
  }
  .name {
    font-weight: bold;
    font-size: 1.1em;
    color: var(--c);
    line-height: 1.2;
  }
  .kind {
    margin-top: 2px;
    font-size: 0.8em;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .tag {
    align-self: flex-start;
    font-size: 0.78em;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--gold);
    border: 1px solid #4a3f2a;
    border-radius: 3px;
    padding: 1px 6px;
  }
  .level {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .bar {
    height: 6px;
    background: #2a2630;
    border-radius: 3px;
    overflow: hidden;
  }
  .fill {
    height: 100%;
    background: var(--c);
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding-top: 9px;
    border-top: 1px solid #ffffff14;
  }
  .sub {
    font-size: 0.72em;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--gold);
  }
  .row {
    display: flex;
    justify-content: space-between;
    gap: 14px;
  }
  .row.small {
    font-size: 0.9em;
  }
  .val {
    text-align: right;
  }
  .desc {
    gap: 4px;
    font-size: 0.95em;
  }
  .damage {
    display: flex;
    align-items: baseline;
    gap: 6px;
  }
  .power {
    display: flex;
    align-items: baseline;
    gap: 6px;
  }
  .big {
    font-size: 1.5em;
    font-weight: bold;
    color: var(--green);
  }
  .up {
    color: var(--green);
  }
  .next {
    margin-top: 2px;
    font-size: 0.92em;
    color: var(--text);
  }
  .need {
    color: #e0a860;
  }
  .small {
    font-size: 0.85em;
  }
  .warn {
    padding: 4px 8px;
    border-left: 3px solid #d05a5a;
    background: #d05a5a18;
    color: #f0a0a0;
  }
  .note {
    font-size: 0.88em;
    color: var(--muted);
    font-style: italic;
  }
</style>

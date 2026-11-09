<script lang="ts">
  import { CONTROLS, loadSettings, saveSettings } from './settings.ts';

  let { onclose, onexit }: { onclose: () => void; onexit: () => void } = $props();

  let page = $state<'main' | 'sound' | 'controls'>('main');
  let settings = $state(loadSettings());

  function change() {
    saveSettings({ music: settings.music, effects: settings.effects });
  }
</script>

<div class="backdrop" role="presentation" onclick={onclose}>
  <div
    class="dialog"
    role="dialog"
    aria-label="Options"
    tabindex="-1"
    onclick={(e) => e.stopPropagation()}
    onkeydown={(e) => e.key === 'Escape' && onclose()}
  >
    <h2>Options</h2>
    {#if page === 'main'}
      <button onclick={() => (page = 'sound')}>Sound</button>
      <button onclick={() => (page = 'controls')}>Controls</button>
      <button onclick={onexit}>Exit to Main Menu</button>
      <button class="small" onclick={onclose}>Close</button>
    {:else if page === 'sound'}
      <label>
        <span>Music <strong>{settings.music}</strong></span>
        <input type="range" min="0" max="100" bind:value={settings.music} onchange={change} />
      </label>
      <label>
        <span>Effects <strong>{settings.effects}</strong></span>
        <input type="range" min="0" max="100" bind:value={settings.effects} onchange={change} />
      </label>
      <p class="muted">The game has no sound yet; your choice is saved for when it does.</p>
      <button onclick={() => (page = 'main')}>Back</button>
    {:else}
      <dl>
        {#each CONTROLS as [key, what]}
          <dt>{key}</dt>
          <dd>{what}</dd>
        {/each}
      </dl>
      <button onclick={() => (page = 'main')}>Back</button>
    {/if}
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.6);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 50;
    padding: 16px;
  }
  .dialog {
    background: var(--panel);
    border: 1px solid var(--gold);
    border-radius: 10px;
    padding: 18px;
    width: min(360px, 100%);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  h2 {
    margin: 0 0 4px;
    color: var(--gold);
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  label span {
    display: flex;
    justify-content: space-between;
  }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 8px 14px;
    margin: 0;
  }
  dt {
    color: var(--gold);
  }
  dd {
    margin: 0;
  }
  .muted {
    color: var(--muted);
    font-size: 13px;
    margin: 0;
  }
  .small {
    font-size: 12px;
    color: var(--muted);
  }
</style>

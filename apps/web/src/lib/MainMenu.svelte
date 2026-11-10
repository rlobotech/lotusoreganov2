<script lang="ts">
  import { logout, session } from './session.svelte.ts';

  let { onsolo, onoptions }: { onsolo: () => void; onoptions: () => void } = $props();
</script>

<section class="menu">
  <h2>Main menu</h2>
  <p class="muted">Welcome, {session.user?.username}</p>
  <button class="primary" onclick={onsolo}>Play Solo</button>
  <button disabled title="Coming soon">Play in Group <span class="soon">Coming soon</span></button>
  <button disabled title="Coming soon">Shop <span class="soon">Coming soon</span></button>
  <button onclick={onoptions}>Options</button>
  <button onclick={logout}>Log Out</button>
</section>

<style>
  .menu {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: min(320px, 100%);
    margin: 10vh auto 0;
  }
  h2 {
    margin: 0;
    text-align: center;
    color: var(--gold);
  }
  .muted {
    text-align: center;
    color: var(--muted);
    margin: 0 0 8px;
  }
  .soon {
    font-size: 11px;
    color: var(--muted);
    margin-left: 6px;
  }
</style>

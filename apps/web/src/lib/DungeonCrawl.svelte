<script lang="ts">
  import type { DungeonRoomInfo } from '@game/shared';
  import { onMount } from 'svelte';
  import { CrawlScene, ROOM_MARK } from '../viewer/crawlScene.ts';
  import type { CrawlItem } from './feedItems.ts';

  /**
   * A stretch of a dungeon run, seen from the side: the party walks from room to room, what each
   * room did shows over it, and the strip on top marks the rooms done. Without `crawl` it is a still
   * view of the party standing at room `at` (the party screen while the party is inside).
   */
  let {
    rooms,
    heroes = [],
    crawl = null,
    at = 0,
    height = 220,
    onfinished,
  }: {
    rooms: DungeonRoomInfo[];
    /** Sprite ids of the heroes (race_class), leader first. */
    heroes?: string[];
    crawl?: CrawlItem | null;
    at?: number;
    height?: number;
    onfinished?: () => void;
  } = $props();

  let host: HTMLDivElement;
  let scene: CrawlScene | null = null;
  /** The room the party is at, for the strip. */
  let here = $state(0);
  let doneUpTo = $state(0);
  let caption = $state('');
  let tone = $state<'info' | 'hurt' | 'heal' | 'loot' | 'bad'>('info');
  let fast = $state(false);

  const markOf = (r: DungeonRoomInfo) => ROOM_MARK[r.boss ? 'boss' : r.kind] ?? '?';

  onMount(() => {
    let alive = true;
    CrawlScene.create(host).then(async (s) => {
      if (!alive) return s.destroy();
      scene = s;
      if (!crawl) {
        here = at;
        doneUpTo = at;
        await s.setup(rooms, heroes, at - 0.35, at);
        return;
      }
      await play(s, crawl, () => alive);
    });
    return () => {
      alive = false;
      scene?.destroy();
      scene = null;
    };
  });

  async function play(s: CrawlScene, c: CrawlItem, alive: () => boolean) {
    // After a won fight the party stands in that room; at the start it stands at the entrance.
    const startDone = c.from < 0 ? 0 : c.from + 1;
    here = Math.max(0, c.from);
    doneUpTo = startDone;
    await s.setup(rooms, heroes, c.from, startDone);
    caption = c.text && c.from < 0 ? c.text : '';
    tone = 'info';
    for (const step of c.steps) {
      if (!alive()) return;
      // A rest happens in the corridor just before the room.
      await s.walkTo(step.kind === 'rest' ? step.room - 0.5 : step.room);
      here = step.room;
      caption = step.text;
      tone = step.effect === 'none' ? 'info' : step.effect;
      const words = [
        ...(step.gold ? [`+${step.gold} gold`] : []),
        ...(step.items ?? []),
        ...(step.effect === 'hurt' ? ['Ouch!'] : step.effect === 'heal' ? ['Healed'] : []),
      ];
      await s.show(step.effect, words, step.kind === 'rest' ? -1 : step.room);
      if (step.kind !== 'rest') {
        s.markDone(step.room);
        doneUpTo = Math.max(doneUpTo, step.room + 1);
      }
    }
    if (!alive()) return;
    if (c.end === 'fight') {
      await s.walkTo(c.to);
      here = c.to;
      caption = c.fight ?? 'A fight!';
      tone = 'bad';
      await s.fightAt(c.to);
    } else if (c.end === 'chest') {
      await s.walkTo(c.to);
      here = c.to;
      doneUpTo = rooms.length;
      caption = c.text ?? 'The dungeon is cleared!';
      tone = 'loot';
      await s.openChest(c.chest ?? []);
    } else {
      caption = 'The party falls in the dark...';
      tone = 'bad';
    }
    if (alive()) onfinished?.();
  }

  $effect(() => {
    scene?.setSpeed(fast ? 3 : 1);
  });
</script>

<div class="crawl">
  <div class="strip" aria-label="Rooms">
    {#each rooms as r, i (i)}
      <div
        class="room {r.boss ? 'boss' : r.kind}"
        class:done={i < doneUpTo}
        class:here={i === here}
        title="{r.name}{r.boss ? ' (boss)' : ''}"
      >
        {markOf(r)}
      </div>
      <div class="link" class:done={i < doneUpTo}></div>
    {/each}
    <div class="room chest" class:here={here >= rooms.length} title="The chest">
      {ROOM_MARK.chest}
    </div>
    {#if crawl}
      <button class="speed" class:on={fast} onclick={() => (fast = !fast)}
        >{fast ? '3x' : '1x'}</button
      >
    {/if}
  </div>
  <div class="stage" style="height:{height}px" bind:this={host}></div>
  {#if caption}
    <div class="caption {tone}">{caption}</div>
  {/if}
</div>

<style>
  .crawl {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }
  .strip {
    display: flex;
    align-items: center;
    gap: 0;
    overflow-x: auto;
    padding: 2px 0;
  }
  .room {
    flex: none;
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    border: 1px solid var(--line);
    border-radius: 50%;
    background: #0d0b10;
    font-family: serif;
    font-size: 13px;
    color: #b0a890;
  }
  .room.boss {
    color: #ff6a5a;
  }
  .room.treasure,
  .room.chest {
    color: #f2d04a;
  }
  .room.trap {
    color: #ff9a4a;
  }
  .room.shrine {
    color: #8ad0ff;
  }
  .room.curio {
    color: #c08aff;
  }
  .room.done {
    opacity: 0.45;
  }
  .room.here {
    opacity: 1;
    border-color: var(--gold);
    box-shadow: 0 0 6px var(--gold);
  }
  .link {
    flex: none;
    width: 10px;
    height: 2px;
    background: var(--line);
  }
  .link.done {
    background: var(--gold);
    opacity: 0.6;
  }
  .speed {
    margin-left: auto;
    min-height: 0;
    padding: 2px 8px;
    font-size: 12px;
  }
  .speed.on {
    border-color: var(--gold);
  }
  .stage {
    position: relative;
    border: 1px solid var(--line);
    border-radius: 8px;
    overflow: hidden;
    background: #0d0b10;
  }
  .caption {
    padding: 8px 10px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--panel);
    font-size: 14px;
  }
  .caption.hurt,
  .caption.bad {
    border-color: var(--red);
  }
  .caption.heal {
    border-color: #4a8a6a;
  }
  .caption.loot {
    border-color: var(--gold);
  }
</style>

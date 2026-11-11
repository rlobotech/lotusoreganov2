import {
  dragDecision,
  LONG_PRESS_MS,
  pointerKind,
  type PointerKind,
} from '../inventory/gesture.ts';
import type { Zone } from './skillBox.ts';

export interface HeldSkill {
  memberId: string;
  id: string;
  from: Zone;
}

interface Options extends HeldSkill {
  /** Can this be picked up? (Another player's hero cannot.) */
  movable: boolean;
  /** A plain click or tap. */
  onclick: () => void;
}

/**
 * Drag and drop of skills between the active boxes and the available list of one hero: a mouse drags
 * as soon as it moves, a finger after a short hold. The lists are marked with `data-zone` and
 * `data-member`; a skill can only be dropped on a list of its own hero.
 */
export class SkillDnd {
  dragging = $state.raw<HeldSkill | null>(null);
  over = $state<Zone | null>(null);
  #ghost: HTMLElement | null = null;
  #onDrop: (held: HeldSkill, to: Zone) => void;

  constructor(onDrop: (held: HeldSkill, to: Zone) => void) {
    this.#onDrop = onDrop;
  }

  /** Is `zone` of this hero a place the skill being dragged can go? */
  accepts(memberId: string, zone: Zone): boolean {
    const d = this.dragging;
    return !!d && d.memberId === memberId && d.from !== zone;
  }

  draggable = (node: HTMLElement, initial: Options) => {
    let opts = initial;
    let start: { x: number; y: number; t: number; id: number; kind: PointerKind } | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = false;
    let blockClick = false;

    const preventScroll = (e: TouchEvent) => {
      if (active) e.preventDefault();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish(false);
    };
    const place = (x: number, y: number) => {
      if (this.#ghost) {
        this.#ghost.style.transform = `translate(${x - node.offsetWidth / 2}px, ${y - node.offsetHeight / 2}px) scale(1.05)`;
      }
    };

    const begin = (x: number, y: number) => {
      active = true;
      this.dragging = { memberId: opts.memberId, id: opts.id, from: opts.from };
      node.setPointerCapture?.(start!.id);
      const ghost = node.cloneNode(true) as HTMLElement;
      Object.assign(ghost.style, {
        position: 'fixed',
        left: '0',
        top: '0',
        width: `${node.offsetWidth}px`,
        height: `${node.offsetHeight}px`,
        margin: '0',
        pointerEvents: 'none',
        zIndex: '1000',
        opacity: '0.9',
      });
      document.body.appendChild(ghost);
      this.#ghost = ghost;
      place(x, y);
      window.addEventListener('touchmove', preventScroll, { passive: false });
      window.addEventListener('keydown', onKey);
    };

    const zoneAt = (x: number, y: number): Zone | null => {
      const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-zone]');
      if (!el || el.dataset.member !== opts.memberId) return null;
      const zone = el.dataset.zone as Zone;
      return zone !== opts.from ? zone : null;
    };

    const finish = (drop: boolean) => {
      clearTimeout(timer);
      timer = undefined;
      const to = this.over;
      if (active) {
        window.removeEventListener('touchmove', preventScroll);
        window.removeEventListener('keydown', onKey);
        this.#ghost?.remove();
        this.#ghost = null;
        const held = this.dragging;
        this.dragging = null;
        this.over = null;
        blockClick = true;
        if (drop && to && held) this.#onDrop(held, to);
      }
      if (start && node.hasPointerCapture?.(start.id)) node.releasePointerCapture(start.id);
      active = false;
      start = null;
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const kind = pointerKind(e.pointerType);
      start = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, kind };
      blockClick = false;
      if (kind === 'touch' && opts.movable) {
        timer = setTimeout(() => start && !active && begin(e.clientX, e.clientY), LONG_PRESS_MS);
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      if (!active) {
        const d = dragDecision(
          start.kind,
          e.clientX - start.x,
          e.clientY - start.y,
          performance.now() - start.t,
        );
        if (d === 'cancel') {
          clearTimeout(timer);
          start = null;
          return;
        }
        if (d === 'wait' || !opts.movable) return;
        begin(e.clientX, e.clientY);
      }
      place(e.clientX, e.clientY);
      this.over = zoneAt(e.clientX, e.clientY);
    };
    const onUp = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const wasDrag = active;
      finish(true);
      if (!wasDrag) {
        blockClick = true;
        opts.onclick();
      }
    };
    const onCancel = () => finish(false);
    const onClick = (e: MouseEvent) => {
      if (blockClick) e.stopPropagation();
    };

    node.addEventListener('pointerdown', onDown);
    node.addEventListener('pointermove', onMove);
    node.addEventListener('pointerup', onUp);
    node.addEventListener('pointercancel', onCancel);
    node.addEventListener('click', onClick, true);

    return {
      update: (next: Options) => {
        opts = next;
      },
      destroy: () => {
        finish(false);
        node.removeEventListener('pointerdown', onDown);
        node.removeEventListener('pointermove', onMove);
        node.removeEventListener('pointerup', onUp);
        node.removeEventListener('pointercancel', onCancel);
        node.removeEventListener('click', onClick, true);
      },
    };
  };
}

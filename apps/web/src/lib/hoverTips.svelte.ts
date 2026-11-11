import { placeTooltip } from './inventory/gesture.ts';
import type { SkillCardData } from './manage/skillTips.ts';

type Rect = { left: number; top: number; right: number; bottom: number };

/**
 * Hover cards driven by `data-tip` attributes: put the handlers on one container and anything inside it
 * with a `data-tip` explains itself (the first line of the text is the title). A finger has no hover:
 * touching something shows its card, touching it again or elsewhere hides it. `TipCard` draws the card.
 */
export class HoverTips {
  text = $state('');
  /** A structured card (skills): when an element has `data-card` it is shown instead of the text. */
  card = $state.raw<SkillCardData | null>(null);
  rect = $state.raw<Rect | null>(null);
  pos = $state({ x: 0, y: 0 });
  #host: HTMLElement | null = null;

  #show(host: HTMLElement) {
    this.#host = host;
    this.text = host.dataset.tip ?? '';
    try {
      this.card = host.dataset.card ? (JSON.parse(host.dataset.card) as SkillCardData) : null;
    } catch {
      this.card = null;
    }
    this.rect = host.getBoundingClientRect();
  }

  hide = () => {
    this.#host = null;
    this.rect = null;
    this.text = '';
    this.card = null;
  };

  #hostOf = (target: EventTarget | null) =>
    (target as HTMLElement | null)?.closest?.<HTMLElement>('[data-tip], [data-card]') ?? null;

  over = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const host = this.#hostOf(e.target);
    if (host && host !== this.#host) this.#show(host);
    else if (!host) this.hide();
  };

  out = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const to = e.relatedTarget as Node | null;
    if (this.#host && !(to && this.#host.contains(to))) this.hide();
  };

  down = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    const host = this.#hostOf(e.target);
    if (host && host !== this.#host) this.#show(host);
    else this.hide();
  };

  /** Places the card next to its element once it has a size. */
  place(card: HTMLElement) {
    if (!this.rect) return;
    const r = card.getBoundingClientRect();
    this.pos = placeTooltip(
      this.rect,
      { w: r.width, h: r.height },
      { w: innerWidth, h: innerHeight },
    );
  }
}

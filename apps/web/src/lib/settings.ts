/** Player settings kept in the browser. There is no audio yet; the volumes are ready for it. */

export interface Settings {
  /** 0 to 100. */
  music: number;
  effects: number;
}

export const DEFAULT_SETTINGS: Settings = { music: 70, effects: 70 };
const KEY = 'lotus.settings';

const clamp = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.min(100, Math.max(0, Math.round(v)))
    : fallback;

/** Reads what was stored (a bad or missing value falls back to the default). */
export function parseSettings(raw: string | null): Settings {
  try {
    const o = raw ? (JSON.parse(raw) as Partial<Settings>) : {};
    return {
      music: clamp(o.music, DEFAULT_SETTINGS.music),
      effects: clamp(o.effects, DEFAULT_SETTINGS.effects),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function loadSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(KEY));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // storage may be blocked; the settings then last until the page closes
  }
}

/** The keys and taps the game uses, for the Controls page of the options. */
export const CONTROLS: Array<[string, string]> = [
  ['Tap / click', 'Choose a button, a hex on the world map or a hero'],
  ['Tap a hex', 'Show the area and its Go there button'],
  ['Drag', 'Move around the world map'],
  ['Scroll wheel / pinch', 'Zoom the world map'],
  ['H / eye button', 'Hide or show everything over a battle replay'],
  ['Next', 'Go to the next page of the news from the road'],
  ['Skip all', 'Leave the news from the road'],
];

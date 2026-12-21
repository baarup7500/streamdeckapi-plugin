import streamDeck from "@elgato/streamdeck";

/** How long a key must be held, and how long to wait for a second tap. Home Assistant can change both. */
export type Timing = {
  longPressMs: number;
  doubleTapMs: number;
};

/** Same timings as the old @stream-deck-for-node SDK. */
export const DEFAULT_TIMING: Timing = { longPressMs: 700, doubleTapMs: 300 };

export const LONG_PRESS_RANGE = { min: 200, max: 3000 };
/** 0 turns double tap off, so single taps are sent at once. */
export const DOUBLE_TAP_RANGE = { min: 0, max: 1000 };

let current: Timing = { ...DEFAULT_TIMING };

export function timing(): Timing {
  return current;
}

function inRange(value: unknown, range: { min: number; max: number }): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= range.min && value <= range.max;
}

/** Checks a timing sent by Home Assistant. Returns an error message, or the new timing. */
export function parseTiming(input: unknown): Timing | string {
  if (typeof input !== "object" || input === null) {
    return "Body must be a JSON object";
  }
  const { longPressMs = current.longPressMs, doubleTapMs = current.doubleTapMs } = input as Partial<Timing>;
  if (!inRange(longPressMs, LONG_PRESS_RANGE)) {
    return `longPressMs must be a whole number from ${LONG_PRESS_RANGE.min} to ${LONG_PRESS_RANGE.max}`;
  }
  if (!inRange(doubleTapMs, DOUBLE_TAP_RANGE)) {
    return `doubleTapMs must be a whole number from ${DOUBLE_TAP_RANGE.min} to ${DOUBLE_TAP_RANGE.max}`;
  }
  return { longPressMs, doubleTapMs };
}

/** Uses a new timing and keeps it in the plugin's global settings. */
export async function setTiming(value: Timing): Promise<void> {
  current = value;
  await streamDeck.settings.setGlobalSettings({ timing: value });
}

/** Loads the saved timing. Call once Stream Deck is connected. */
export async function loadTiming(): Promise<void> {
  try {
    const settings = await streamDeck.settings.getGlobalSettings<{ timing?: Timing }>();
    const parsed = parseTiming(settings.timing ?? {});
    if (typeof parsed !== "string") {
      current = parsed;
    }
  } catch (err) {
    streamDeck.logger.warn("Could not load saved timing, using defaults", err);
  }
}

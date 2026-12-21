import type { KeyAction } from "@elgato/streamdeck";

/** Settings stored on every HA button. The shape is part of the API that Home Assistant reads. */
export type ButtonSettings = {
  uuid?: string;
  device?: string;
  position?: { x: number; y: number };
  svg?: string;
};

/** A visible HA button: its Stream Deck action and its latest settings. */
export type ButtonEntry = {
  action: KeyAction<ButtonSettings>;
  settings: ButtonSettings;
};

/** Visible HA buttons, keyed by Stream Deck action id (context). */
export const buttons = new Map<string, ButtonEntry>();

/** Finds a visible button by the uuid Home Assistant knows it by. */
export function findByUuid(uuid: string): ButtonEntry | undefined {
  for (const entry of buttons.values()) {
    if (entry.settings.uuid === uuid) {
      return entry;
    }
  }
  return undefined;
}

/** Finds a visible button by its Stream Deck action id (context). */
export function findByContext(context: string): ButtonEntry | undefined {
  return buttons.get(context);
}

/** Settings of all visible buttons, keyed by context, as Home Assistant expects them. */
export function buttonsSnapshot(): Record<string, ButtonSettings> {
  const result: Record<string, ButtonSettings> = {};
  for (const [context, entry] of buttons) {
    result[context] = entry.settings;
  }
  return result;
}

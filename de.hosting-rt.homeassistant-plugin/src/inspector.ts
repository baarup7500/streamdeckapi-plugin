import streamDeck from "@elgato/streamdeck";
import { findByContext } from "./state";

/** An entity Home Assistant offers for a key, with the name to show. */
export type EntityOption = { id: string; name: string };

/** The entities Home Assistant offers, and what each key (by button ID) is linked to. */
let options: EntityOption[] = [];
let current: Record<string, string> = {};
let haClients = 0;

/** Checks and stores the list Home Assistant sent. Returns an error message, or undefined. */
export function setEntities(input: unknown): string | undefined {
  if (typeof input !== "object" || input === null) {
    return "Body must be a JSON object";
  }
  const body = input as { options?: unknown; current?: unknown };
  if (!Array.isArray(body.options)) {
    return "options must be a list";
  }
  const parsed: EntityOption[] = [];
  for (const item of body.options) {
    if (typeof item !== "object" || item === null || typeof (item as EntityOption).id !== "string") {
      return "Each option needs an id";
    }
    const { id, name } = item as EntityOption;
    parsed.push({ id, name: typeof name === "string" && name ? name : id });
  }
  const links: Record<string, string> = {};
  if (typeof body.current === "object" && body.current !== null) {
    for (const [uuid, id] of Object.entries(body.current)) {
      if (typeof id === "string") {
        links[uuid] = id;
      }
    }
  }
  options = parsed;
  current = links;
  void refreshInspector();
  return undefined;
}

/** Remembers a key's new link right away, before Home Assistant confirms it. */
export function setLink(uuid: string, entity: string) {
  current = { ...current, [uuid]: entity };
}

/** Called by the server when Home Assistant connects or disconnects. */
export function setConnectedClients(count: number) {
  haClients = count;
  void refreshInspector();
}

/** Sends the current state to the open property inspector, if it shows an HA Button. */
export async function refreshInspector(): Promise<void> {
  const action = streamDeck.ui.action;
  if (!action) {
    return;
  }
  const uuid = findByContext(action.id)?.settings.uuid;
  await streamDeck.ui.sendToPropertyInspector({
    event: "state",
    connected: haClients > 0,
    pluginVersion: streamDeck.info.plugin.version,
    hasEntities: options.length > 0,
    options,
    current: uuid ? (current[uuid] ?? "") : "",
  });
}

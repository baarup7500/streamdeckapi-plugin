import {
  action,
  KeyDownEvent,
  KeyUpEvent,
  PropertyInspectorDidAppearEvent,
  SendToPluginEvent,
  SingletonAction,
  WillAppearEvent,
  WillDisappearEvent,
} from "@elgato/streamdeck";
import humanReadableIds from "human-readable-ids";
import { defaultIcon } from "../icons";
import { refreshInspector, setLink } from "../inspector";
import { broadcast } from "../server";
import { ButtonSettings, buttons } from "../state";
import { timing } from "../timing";
import { svgToBase64 } from "../tools";

/** Messages the property inspector sends to the plugin. */
type InspectorMessage = { event?: string; entity?: string };

type PressState = {
  pressed: boolean;
  longPressed: boolean;
  taps: number;
  longPressTimer?: NodeJS.Timeout;
  tapTimer?: NodeJS.Timeout;
};

@action({ UUID: "de.hosting-rt.homeassistant-plugin.ha-button" })
export class HAButton extends SingletonAction<ButtonSettings> {
  private presses = new Map<string, PressState>();

  override async onWillAppear(ev: WillAppearEvent<ButtonSettings>): Promise<void> {
    if (!ev.action.isKey()) {
      return;
    }

    const current = ev.payload.settings;
    const coordinates = ev.action.coordinates;
    const settings: ButtonSettings = {
      uuid: current.uuid || humanReadableIds.hri.random(),
      device: current.device || ev.action.device.id,
      position: coordinates ? { x: coordinates.column, y: coordinates.row } : current.position,
      svg: current.svg || defaultIcon,
    };

    buttons.set(ev.action.id, { action: ev.action, settings });
    await ev.action.setSettings(settings);
    await ev.action.setImage(svgToBase64(settings.svg as string));

    broadcast("appear", settings.uuid);
  }

  override onWillDisappear(ev: WillDisappearEvent<ButtonSettings>): void {
    const state = this.presses.get(ev.action.id);
    if (state) {
      clearTimeout(state.longPressTimer);
      clearTimeout(state.tapTimer);
    }
    this.presses.delete(ev.action.id);
    buttons.delete(ev.action.id);
  }

  override async onPropertyInspectorDidAppear(_ev: PropertyInspectorDidAppearEvent<ButtonSettings>): Promise<void> {
    await refreshInspector();
  }

  /** The property inspector picked an entity for this key: ask Home Assistant to link it. */
  override async onSendToPlugin(ev: SendToPluginEvent<InspectorMessage, ButtonSettings>): Promise<void> {
    const payload = ev.payload;
    if (payload?.event === "refresh") {
      await refreshInspector();
      return;
    }
    if (payload?.event !== "selectEntity" || typeof payload.entity !== "string") {
      return;
    }
    const uuid = this.uuidOf(ev.action.id, (await ev.action.getSettings()) as ButtonSettings);
    if (!uuid) {
      return;
    }
    setLink(uuid, payload.entity);
    broadcast("selectEntity", { uuid, entity: payload.entity });
  }

  override onKeyDown(ev: KeyDownEvent<ButtonSettings>): void {
    const uuid = this.uuidOf(ev.action.id, ev.payload.settings);
    broadcast("keyDown", uuid);

    const state = this.pressState(ev.action.id);
    state.pressed = true;
    state.longPressed = false;
    clearTimeout(state.longPressTimer);
    state.longPressTimer = setTimeout(() => {
      if (state.pressed) {
        state.longPressed = true;
        state.pressed = false;
        broadcast("longPress", uuid);
      }
    }, timing().longPressMs);
  }

  override onKeyUp(ev: KeyUpEvent<ButtonSettings>): void {
    const uuid = this.uuidOf(ev.action.id, ev.payload.settings);
    broadcast("keyUp", uuid);

    const state = this.pressState(ev.action.id);
    state.pressed = false;
    clearTimeout(state.longPressTimer);

    const { doubleTapMs } = timing();
    if (doubleTapMs === 0) {
      // Double tap is off: no need to wait for a second tap.
      if (!state.longPressed) {
        broadcast("singleTap", uuid);
      }
      state.longPressed = false;
      state.taps = 0;
      return;
    }

    const taps = ++state.taps;
    clearTimeout(state.tapTimer);
    state.tapTimer = setTimeout(() => {
      if (!state.longPressed) {
        broadcast(taps === 1 ? "singleTap" : "doubleTap", uuid);
      }
      state.longPressed = false;
      state.taps = 0;
    }, doubleTapMs);
  }

  private uuidOf(context: string, settings: ButtonSettings): string | undefined {
    return buttons.get(context)?.settings.uuid ?? settings.uuid;
  }

  private pressState(context: string): PressState {
    let state = this.presses.get(context);
    if (!state) {
      state = { pressed: false, longPressed: false, taps: 0 };
      this.presses.set(context, state);
    }
    return state;
  }
}

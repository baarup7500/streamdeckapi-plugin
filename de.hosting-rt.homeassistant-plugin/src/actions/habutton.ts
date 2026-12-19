import {
  action,
  KeyDownEvent,
  KeyUpEvent,
  SingletonAction,
  WillAppearEvent,
  WillDisappearEvent,
} from "@elgato/streamdeck";
import humanReadableIds from "human-readable-ids";
import { defaultIcon } from "../icons";
import { broadcast } from "../server";
import { ButtonSettings, buttons } from "../state";
import { svgToBase64 } from "../tools";

/** Same timings as the old @stream-deck-for-node SDK, so Home Assistant sees the same events. */
const DOUBLE_TAP_MS = 300;
const LONG_PRESS_MS = 700;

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
    }, LONG_PRESS_MS);
  }

  override onKeyUp(ev: KeyUpEvent<ButtonSettings>): void {
    const uuid = this.uuidOf(ev.action.id, ev.payload.settings);
    broadcast("keyUp", uuid);

    const state = this.pressState(ev.action.id);
    state.pressed = false;
    const taps = ++state.taps;
    clearTimeout(state.tapTimer);
    state.tapTimer = setTimeout(() => {
      if (!state.longPressed) {
        broadcast(taps === 1 ? "singleTap" : "doubleTap", uuid);
      }
      state.longPressed = false;
      state.taps = 0;
    }, DOUBLE_TAP_MS);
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

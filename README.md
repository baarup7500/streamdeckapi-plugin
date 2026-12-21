[![](https://img.shields.io/badge/Stream%20Deck%20SDK-%40elgato%2Fstreamdeck-green)](https://github.com/elgatosf/streamdeck)

# streamdeckapi-plugin
Stream Deck Plugin to remotely configure Buttons

[API Client](https://github.com/Patrick762/streamdeckapi)

## Compatibility
Windows 10+ and macOS 12+ with Stream Deck 7.1 or newer.

The plugin is built on Elgato's official [Stream Deck SDK](https://github.com/elgatosf/streamdeck) (`@elgato/streamdeck`). Stream Deck runs it with its own bundled Node.js, so there is no separate `.exe` any more.

## Installation
Download `de.hosting-rt.homeassistant-plugin.streamDeckPlugin` from the latest release at [Releases](https://github.com/baarup7500/streamdeckapi-plugin/releases) and double-click it. Stream Deck installs the plugin.

Existing HA Buttons keep their Button ID, so Home Assistant keeps working after the upgrade.

## API
The plugin listens on port `6153` and announces itself over SSDP as `urn:home-assistant-device:stream-deck`.

- `GET /sd/info` returns devices, application info and all visible buttons.
- `GET /sd/icon/<button id>` returns the SVG shown on a button.
- `POST /sd/icon/<button id>` with an SVG body (`Content-Type: image/svg+xml`) changes it.
- `POST /sd/feedback/<button id>` with the body `ok` or `alert` flashes Stream Deck's check mark or warning triangle on the key (2.1.0+).
- `GET /sd/config` returns the press timing, `POST /sd/config` with JSON such as `{"longPressMs": 700, "doubleTapMs": 300}` changes it (2.1.0+). `longPressMs` is 200 to 3000. `doubleTapMs` is 0 to 1000, and 0 turns double tap off so single taps are sent at once. The timing is saved and survives restarts.
- `POST /sd/entities` with JSON `{"options": [{"id": "light.kitchen", "name": "Kitchen"}], "current": {"<button id>": "light.kitchen"}}` gives the key settings in the Stream Deck app a list of entities to pick from (2.2.0+). Picking one sends a `selectEntity` websocket event with `{"uuid": "<button id>", "entity": "<entity id>"}`.
- The websocket on the same port sends `connected`, `status` (every 10 seconds), `appear`, `keyDown`, `keyUp`, `singleTap`, `doubleTap`, `longPress` and `selectEntity`.

## Development
```
cd de.hosting-rt.homeassistant-plugin
npm ci
npm run build     # bundles src/ into de.hosting-rt.homeassistant-plugin.sdPlugin/bin/plugin.js
npm run pack      # creates dist/de.hosting-rt.homeassistant-plugin.streamDeckPlugin
```
Use `npx streamdeck link de.hosting-rt.homeassistant-plugin.sdPlugin` and `npm run watch` to develop against a local Stream Deck.

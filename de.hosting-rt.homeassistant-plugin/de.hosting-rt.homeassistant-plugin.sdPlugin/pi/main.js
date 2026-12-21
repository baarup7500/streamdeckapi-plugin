// Property inspector for the HA Button. Shows the button ID that Home Assistant uses,
// whether Home Assistant is connected, and lets you pick the entity the key controls.
// The entity list comes from Home Assistant (integration 0.0.16 or newer) through the plugin.
// Stream Deck calls connectElgatoStreamDeckSocket when the inspector opens.

const LABELS = { "": "(nothing)", ">>PLUS<<": "+ (raise the last used entity)", ">>MINUS<<": "− (lower the last used entity)" };

let socket;
let context;
let actionUuid;
let state = { options: [], current: "" };

function showSettings(settings) {
  document.getElementById("uuid").value = (settings && settings.uuid) || "";
}

function label(option) {
  if (option.id in LABELS) {
    return LABELS[option.id];
  }
  return option.name && option.name !== option.id ? option.name + " (" + option.id + ")" : option.id;
}

function renderOptions() {
  const select = document.getElementById("entity");
  const query = document.getElementById("search").value.trim().toLowerCase();
  select.replaceChildren();
  for (const option of state.options) {
    const text = label(option);
    const isCurrent = option.id === state.current;
    if (query && !isCurrent && !text.toLowerCase().includes(query)) {
      continue;
    }
    const el = document.createElement("option");
    el.value = option.id;
    el.textContent = text;
    el.selected = isCurrent;
    select.appendChild(el);
  }
}

function showState(payload) {
  state = { options: payload.options || [], current: payload.current || "" };
  const status = document.getElementById("status");
  status.textContent = payload.connected ? "Connected" : "Not connected";
  status.className = "sdpi-item-value " + (payload.connected ? "ok" : "off");

  const ready = payload.connected && payload.hasEntities;
  document.getElementById("search").disabled = !ready;
  document.getElementById("entity").disabled = !ready;
  document.getElementById("hint").textContent = !payload.connected
    ? "Start Home Assistant and check the Stream Deck integration."
    : payload.hasEntities
      ? "Plugin " + payload.pluginVersion + ". Enable more entity types under Configure on the integration in Home Assistant."
      : "Update the Stream Deck integration in Home Assistant to 0.0.16 or newer to pick entities here.";
  renderOptions();
}

function sendToPlugin(payload) {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ event: "sendToPlugin", action: actionUuid, context, payload }));
  }
}

// eslint-disable-next-line no-unused-vars
function connectElgatoStreamDeckSocket(port, uuid, registerEvent, info, actionInfo) {
  const action = JSON.parse(actionInfo);
  context = uuid;
  actionUuid = action.action;
  showSettings(action.payload && action.payload.settings);

  document.getElementById("search").addEventListener("input", renderOptions);
  document.getElementById("entity").addEventListener("change", (ev) => {
    state.current = ev.target.value;
    sendToPlugin({ event: "selectEntity", entity: ev.target.value });
  });

  socket = new WebSocket("ws://127.0.0.1:" + port);
  socket.onopen = () => {
    socket.send(JSON.stringify({ event: registerEvent, uuid }));
    socket.send(JSON.stringify({ event: "getSettings", context: uuid }));
    sendToPlugin({ event: "refresh" });
  };
  socket.onmessage = (msg) => {
    const data = JSON.parse(msg.data);
    if (data.event === "didReceiveSettings") {
      showSettings(data.payload.settings);
    } else if (data.event === "sendToPropertyInspector" && data.payload && data.payload.event === "state") {
      showState(data.payload);
    }
  };
}

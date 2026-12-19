// Property inspector for the HA Button: shows the button ID that Home Assistant uses.
// Stream Deck calls connectElgatoStreamDeckSocket when the inspector opens.
function showSettings(settings) {
  document.getElementById("uuid").value = (settings && settings.uuid) || "";
}

// eslint-disable-next-line no-unused-vars
function connectElgatoStreamDeckSocket(port, uuid, registerEvent, info, actionInfo) {
  const action = JSON.parse(actionInfo);
  showSettings(action.payload && action.payload.settings);

  const ws = new WebSocket("ws://127.0.0.1:" + port);
  ws.onopen = () => {
    ws.send(JSON.stringify({ event: registerEvent, uuid }));
    ws.send(JSON.stringify({ event: "getSettings", context: uuid }));
  };
  ws.onmessage = (msg) => {
    const data = JSON.parse(msg.data);
    if (data.event === "didReceiveSettings") {
      showSettings(data.payload.settings);
    }
  };
}

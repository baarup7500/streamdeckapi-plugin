import streamDeck from "@elgato/streamdeck";
import * as http from "node:http";
import { Server as SsdpServer } from "node-ssdp";
import { WebSocket, WebSocketServer } from "ws";
import { buttons, buttonsSnapshot, findByUuid } from "./state";
import { setConnectedClients, setEntities } from "./inspector";
import { parseTiming, setTiming, timing } from "./timing";
import { svgToBase64 } from "./tools";

export const PORT = 6153;
export const SD_SSDP = "urn:home-assistant-device:stream-deck";
const MAX_BODY_BYTES = 1024 * 1024;

/** The payload of GET /sd/info and of the "status" event. */
function info() {
  return {
    devices: [...streamDeck.devices].map((device) => ({
      id: device.id,
      name: device.name,
      type: device.type,
      size: device.size,
    })),
    application: streamDeck.info.application,
    plugin: { version: streamDeck.info.plugin.version },
    timing: timing(),
    buttons: buttonsSnapshot(),
  };
}

function readBody(req: http.IncomingMessage): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        resolve(undefined);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function send(res: http.ServerResponse, status: number, body: string, type = "text/html; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type });
  res.end(body);
}

async function handle(req: http.IncomingMessage, res: http.ServerResponse) {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (req.method === "GET" && url.pathname === "/sd/info") {
    send(res, 200, JSON.stringify(info()), "application/json; charset=utf-8");
    return;
  }

  if (url.pathname === "/sd/config") {
    if (req.method === "GET") {
      send(res, 200, JSON.stringify(timing()), "application/json; charset=utf-8");
      return;
    }
    if (req.method === "POST") {
      const body = await readBody(req);
      let input: unknown;
      try {
        input = JSON.parse(body ?? "");
      } catch {
        send(res, 422, "Body must be JSON");
        return;
      }
      const parsed = parseTiming(input);
      if (typeof parsed === "string") {
        send(res, 422, parsed);
        return;
      }
      await setTiming(parsed);
      send(res, 200, JSON.stringify(parsed), "application/json; charset=utf-8");
      return;
    }
  }

  if (url.pathname === "/sd/entities" && req.method === "POST") {
    const body = await readBody(req);
    let input: unknown;
    try {
      input = JSON.parse(body ?? "");
    } catch {
      send(res, 422, "Body must be JSON");
      return;
    }
    const error = setEntities(input);
    if (error) {
      send(res, 422, error);
      return;
    }
    send(res, 200, "Entities received");
    return;
  }

  const feedbackMatch = /^\/sd\/feedback\/([^/]+)$/.exec(url.pathname);
  if (feedbackMatch && req.method === "POST") {
    const entry = findByUuid(decodeURIComponent(feedbackMatch[1]));
    if (!entry) {
      send(res, 404, "Not Found");
      return;
    }
    const kind = (await readBody(req))?.trim();
    if (kind === "ok") {
      await entry.action.showOk();
    } else if (kind === "alert") {
      await entry.action.showAlert();
    } else {
      send(res, 422, 'Body must be "ok" or "alert"');
      return;
    }
    send(res, 200, "Feedback shown");
    return;
  }

  const iconMatch = /^\/sd\/icon\/([^/]+)$/.exec(url.pathname);
  if (iconMatch) {
    const entry = findByUuid(decodeURIComponent(iconMatch[1]));
    if (!entry) {
      send(res, 404, "Not Found");
      return;
    }

    if (req.method === "GET") {
      send(res, 200, entry.settings.svg ?? "", "image/svg+xml");
      return;
    }

    if (req.method === "POST") {
      const body = await readBody(req);
      if (!body) {
        send(res, 422, "No data in request");
        return;
      }
      if (!body.startsWith("<svg")) {
        send(res, 422, "Only svgs are supported");
        return;
      }

      entry.settings = { ...entry.settings, svg: body };
      await entry.action.setImage(svgToBase64(body));
      await entry.action.setSettings(entry.settings);
      send(res, 200, "Icon changed");
      return;
    }
  }

  send(res, 404, "Not Found");
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    streamDeck.logger.error("Request failed", err);
    if (!res.headersSent) {
      send(res, 500, "Internal Server Error");
    }
  });
});

const wss = new WebSocketServer({ server });

/** Sends an event to every connected Home Assistant client. */
export function broadcast(event: string, args: unknown) {
  const data = JSON.stringify({ event, args });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  }
}

/** Starts SSDP discovery, the HTTP API and the websocket server. */
export function startServer() {
  const ssdp = new SsdpServer();
  ssdp.addUSN(SD_SSDP);
  Promise.resolve(ssdp.start()).catch((err: unknown) => streamDeck.logger.error("SSDP failed to start", err));

  wss.on("connection", (ws) => {
    setConnectedClients(wss.clients.size);
    ws.on("close", () => setConnectedClients(wss.clients.size));
    ws.send(JSON.stringify({ event: "connected", args: {} }));
    for (const entry of buttons.values()) {
      entry.action.showOk();
    }
  });

  server.on("error", (err) => streamDeck.logger.error(`HTTP server error on port ${PORT}`, err));
  server.listen(PORT);

  // Status update for Home Assistant every 10 seconds.
  setInterval(() => broadcast("status", info()), 10_000);

  // Show a warning on the buttons while Home Assistant is not connected.
  setInterval(() => {
    if (wss.clients.size < 1) {
      for (const entry of buttons.values()) {
        entry.action.showAlert();
      }
    }
  }, 3_000);
}

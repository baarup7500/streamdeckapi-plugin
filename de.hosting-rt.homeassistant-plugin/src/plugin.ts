import streamDeck from "@elgato/streamdeck";
import { HAButton } from "./actions/habutton";
import { startServer } from "./server";
import { loadTiming } from "./timing";

streamDeck.logger.setLevel("info");

streamDeck.actions.registerAction(new HAButton());
startServer();
streamDeck.connect().then(loadTiming);

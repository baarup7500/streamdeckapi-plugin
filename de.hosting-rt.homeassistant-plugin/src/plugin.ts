import streamDeck from "@elgato/streamdeck";
import { HAButton } from "./actions/habutton";
import { startServer } from "./server";

streamDeck.logger.setLevel("info");

streamDeck.actions.registerAction(new HAButton());
startServer();
streamDeck.connect();

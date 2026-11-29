import { ConnectionTransientError } from "@t3tools/client-runtime/connection";
import { makeRelayRouteKeys, makeRelaySessionTransport } from "@t3tools/client-runtime/relay";
import { browserDeviceSocketFactory } from "@t3tools/relay-session/device";
import { msg } from "gt-react";

import { m } from "../../../i18n/messages";
import { makeBrowserRelayRouteStore } from "./browserRelayRouteStore";

const randomBytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));

/** The web and desktop renderer's relay transport; see makeRelaySessionTransport. */
export const browserRelayTransport = makeRelaySessionTransport({
  store: makeBrowserRelayRouteStore(),
  connect: browserDeviceSocketFactory(),
  randomBytes,
});

export const browserRelayRouteKeys = makeRelayRouteKeys({
  transport: browserRelayTransport,
  newSecretKey: () => randomBytes(32),
  saveFailed: () =>
    new ConnectionTransientError({
      reason: "remote-unavailable",
      detail: m(msg("Could not save the relay keys in this browser.")),
    }),
});

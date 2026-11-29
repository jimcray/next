import { ConnectionTransientError } from "@t3tools/client-runtime/connection";
import { makeRelayRouteKeys } from "@t3tools/client-runtime/relay";
import * as ExpoCrypto from "expo-crypto";
import { msg } from "gt-react-native";

import { m } from "../../../i18n/messages";
import { clearRelayRefusal, relayTransport } from "./relayTransport";

export const relayRouteKeys = makeRelayRouteKeys({
  transport: relayTransport,
  newSecretKey: () => ExpoCrypto.getRandomBytes(32),
  saveFailed: () =>
    new ConnectionTransientError({
      reason: "remote-unavailable",
      detail: m(msg("Could not save the relay keys to the keychain.")),
    }),
  onChanged: clearRelayRefusal,
});

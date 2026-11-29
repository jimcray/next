import { expect, it } from "vite-plus/test";

import { makeBrowserRelayRouteStore } from "./browserRelayRouteStore";

const LABEL = "0123456789abcdef0123456789abcdef";
const STORED = {
  route: {
    relayUrl: "https://relay.example.test",
    hostId: LABEL,
    hostKey: "A".repeat(43),
    deviceToken: "cgrd-browser-device-token",
  },
  deviceSecretKey: new Uint8Array(32).fill(7),
  pairingCode: "one-time",
};

const rawEntries = () =>
  new Promise<{ routes: Array<unknown>; keys: Array<unknown> }>((resolve, reject) => {
    const opening = indexedDB.open("libraos-relay-routes");
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const tx = db.transaction(["routes", "keys"], "readonly");
      const routes = tx.objectStore("routes").getAll();
      const keys = tx.objectStore("keys").getAll();
      tx.oncomplete = () => {
        db.close();
        resolve({ routes: routes.result, keys: keys.result });
      };
    };
  });

it("keeps a host's relay route sealed in IndexedDB with a key script cannot read", async () => {
  const store = makeBrowserRelayRouteStore();
  await store.save(LABEL, STORED);
  expect(await store.load(LABEL)).toEqual(STORED);

  const { routes, keys } = await rawEntries();
  const sealed = new Uint8Array((routes[0] as { sealed: ArrayBuffer }).sealed);
  const text = new TextDecoder().decode(sealed);
  expect(text).not.toContain(STORED.route.deviceToken);
  expect(text).not.toContain(STORED.route.hostKey);
  const sealKey = keys[0] as CryptoKey;
  expect(sealKey.extractable).toBe(false);
  await expect(crypto.subtle.exportKey("raw", sealKey)).rejects.toThrow();

  // Another store over the same profile, as after a reload, reads it back.
  expect(await makeBrowserRelayRouteStore().load(LABEL)).toEqual(STORED);
});

it("drops the spent pairing code, keeps the key, and forgets on remove", async () => {
  const store = makeBrowserRelayRouteStore();
  await store.save(LABEL, STORED);
  await store.markPaired(LABEL);
  const { pairingCode: _spent, ...paired } = STORED;
  expect(await store.load(LABEL)).toEqual(paired);
  await store.remove(LABEL);
  expect(await store.load(LABEL)).toBeNull();
  expect(await store.load("unknown")).toBeNull();
});

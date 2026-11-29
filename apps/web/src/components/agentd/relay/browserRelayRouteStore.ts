import type { StoredRelayRoute } from "@t3tools/relay-session/deviceRouter";
import type { RelayRoute } from "@t3tools/relay-session/route";
import type { RelayRouteStore } from "@t3tools/client-runtime/relay";

// One database per browser profile. The routes are sealed with an AES-GCM key that WebCrypto
// creates non-extractable, so script can use it but never read it, and a copy of the database
// files alone does not give the device key or the relay token away.
const DB_NAME = "libraos-relay-routes";
const ROUTES = "routes";
const KEYS = "keys";
const SEAL_KEY_ID = "seal";

interface SealedRoute {
  readonly iv: Uint8Array<ArrayBuffer>;
  readonly sealed: ArrayBuffer;
}

interface StoredJson {
  readonly route: RelayRoute;
  readonly deviceSecretKey: ReadonlyArray<number>;
  readonly pairingCode?: string;
}

const request = <T>(run: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    run.onsuccess = () => resolve(run.result);
    run.onerror = () => reject(run.error);
  });

const openDatabase = (): Promise<IDBDatabase> => {
  const opening = indexedDB.open(DB_NAME, 1);
  opening.onupgradeneeded = () => {
    opening.result.createObjectStore(ROUTES);
    opening.result.createObjectStore(KEYS);
  };
  return request(opening);
};

const isRoute = (value: unknown): value is RelayRoute => {
  if (typeof value !== "object" || value === null) return false;
  const route = value as Record<string, unknown>;
  return ["relayUrl", "hostId", "hostKey", "deviceToken"].every(
    (field) => typeof route[field] === "string",
  );
};

const decode = (bytes: ArrayBuffer): StoredRelayRoute | null => {
  try {
    const value = JSON.parse(new TextDecoder().decode(bytes)) as Partial<StoredJson>;
    if (!isRoute(value.route) || !Array.isArray(value.deviceSecretKey)) return null;
    const deviceSecretKey = Uint8Array.from(value.deviceSecretKey);
    if (deviceSecretKey.length !== 32) return null;
    return {
      route: value.route,
      deviceSecretKey,
      ...(typeof value.pairingCode === "string" ? { pairingCode: value.pairingCode } : {}),
    };
  } catch {
    return null;
  }
};

const encode = (stored: StoredRelayRoute): Uint8Array<ArrayBuffer> =>
  new TextEncoder().encode(
    JSON.stringify({
      route: stored.route,
      deviceSecretKey: [...stored.deviceSecretKey],
      ...(stored.pairingCode === undefined ? {} : { pairingCode: stored.pairingCode }),
    } satisfies StoredJson),
  );

/** The relay routes of this browser profile, in IndexedDB, sealed with a non-extractable key. */
export const makeBrowserRelayRouteStore = (): RelayRouteStore => {
  let database: Promise<IDBDatabase> | undefined;
  const db = () => (database ??= openDatabase());

  const sealKey = async (): Promise<CryptoKey> => {
    const keys = (await db()).transaction(KEYS, "readonly").objectStore(KEYS);
    const existing = (await request(keys.get(SEAL_KEY_ID))) as CryptoKey | undefined;
    if (existing !== undefined) return existing;
    const created = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
      "encrypt",
      "decrypt",
    ]);
    // `add` fails if another tab stored one first; that one is used then.
    const writing = (await db()).transaction(KEYS, "readwrite").objectStore(KEYS);
    try {
      await request(writing.add(created, SEAL_KEY_ID));
      return created;
    } catch {
      const keysAgain = (await db()).transaction(KEYS, "readonly").objectStore(KEYS);
      return (await request(keysAgain.get(SEAL_KEY_ID))) as CryptoKey;
    }
  };

  const load = async (label: string): Promise<StoredRelayRoute | null> => {
    const routes = (await db()).transaction(ROUTES, "readonly").objectStore(ROUTES);
    const entry = (await request(routes.get(label))) as SealedRoute | undefined;
    if (entry === undefined) return null;
    try {
      const opened = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: entry.iv },
        await sealKey(),
        entry.sealed,
      );
      return decode(opened);
    } catch {
      return null;
    }
  };

  const save = async (label: string, stored: StoredRelayRoute): Promise<void> => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      await sealKey(),
      encode(stored),
    );
    const routes = (await db()).transaction(ROUTES, "readwrite").objectStore(ROUTES);
    await request(routes.put({ iv, sealed } satisfies SealedRoute, label));
  };

  return {
    load,
    save,
    markPaired: async (label) => {
      const stored = await load(label);
      if (stored === null || stored.pairingCode === undefined) return;
      await save(label, { route: stored.route, deviceSecretKey: stored.deviceSecretKey });
    },
    remove: async (label) => {
      const routes = (await db()).transaction(ROUTES, "readwrite").objectStore(ROUTES);
      await request(routes.delete(label));
    },
  };
};

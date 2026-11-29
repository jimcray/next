import { describe, expect, it } from "vite-plus/test";

import { isBlockedAsMixedContent, relayPairingUrl } from "./relayPairingLink";

const ROUTE =
  "relay=https%3A%2F%2Frelay.example.test&host=0123456789abcdef0123456789abcdef&hk=" +
  "A".repeat(43) +
  "&dt=cgrd-device";

describe("relayPairingUrl", () => {
  it("keeps a link whose fragment carries a relay route", () => {
    const link = `https://next.example.test/pair?host=http%3A%2F%2F10.0.0.2%3A3773#token=abc&${ROUTE}`;
    expect(relayPairingUrl(` ${link} `)).toBe(link);
  });

  it("ignores a link or address without one", () => {
    expect(relayPairingUrl("http://10.0.0.2:3773/pair#token=abc")).toBeNull();
    expect(relayPairingUrl("10.0.0.2:3773")).toBeNull();
  });
});

describe("isBlockedAsMixedContent", () => {
  it("is true for a plain http host seen from an https page", () => {
    expect(isBlockedAsMixedContent("https://next.example.test/pair", "http://10.0.0.2:3773")).toBe(
      true,
    );
  });

  it("is false for loopback, https hosts and http pages", () => {
    expect(isBlockedAsMixedContent("https://next.example.test/", "http://127.0.0.1:3773")).toBe(
      false,
    );
    expect(isBlockedAsMixedContent("https://next.example.test/", "http://localhost:3773")).toBe(
      false,
    );
    expect(isBlockedAsMixedContent("https://next.example.test/", "https://10.0.0.2:3773")).toBe(
      false,
    );
    expect(isBlockedAsMixedContent("http://next.example.test/", "http://10.0.0.2:3773")).toBe(
      false,
    );
  });
});

# Relay from a browser: evidence, 2026-11-29

This note covers making the session relay (`libraos-relay.1`) work from a browser. A hosted web
build reaches a local Next host only through a local Computing Gateway relay. This was tested over
plain HTTP and over HTTPS, on this machine only. It used throwaway state under the job's temp
directory, never `~/.t3`, and no hosted or production service.

- Next: branch `feat/relay-web`. What changed and why: [`agentd/patches/relay-web.md`](../../../agentd/patches/relay-web.md).
- Computing Gateway: branch `feat/relay-browser-auth`, commit `5ea34e5` ("relay: accept a browser's
  token as a subprotocol"). The protocol is documented in its `docs/api.md` under Tokens.
- The same tests against a deployed gateway on another machine, with latency samples:
  [`remote-gateway.md`](remote-gateway.md).
- Scripts: [`scripts/`](scripts). `$W` below is a throwaway directory. Tokens, codes and keys are
  shown as `…`.

## 1. Baseline: a phone-style device through the gateway relay

This was run before any change, against the gateway at `c1c555e`.

```bash
scripts/start-gateway.sh <gateway-checkout> $W/gw 47410            # tokenhub on 127.0.0.1:47410, SQLite in $W/gw
scripts/gateway-add-computer.sh $W/gw http://127.0.0.1:47410 "Baseline host"   # POST /api/me/relay/hosts
scripts/start-host.sh $W/hostA 47420                                # Next server from source, HOME and base dir in $W/hostA
scripts/host-cli.sh $W/hostA relay connect http://127.0.0.1:47410 --token cgrh-…
scripts/host-cli.sh $W/hostA pair                                   # link carries relay, host, hk, dt
node scripts/relay-device.ts '<that link>'
```

```text
Connected to the relay at http://127.0.0.1:47410 as host 735bdc3eac21eec86e669f414a0ef050.
route { relayUrl: 'http://127.0.0.1:47410', hostId: '735bdc3eac21eec86e669f414a0ef050',
        base: 'https://735bdc3eac21eec86e669f414a0ef050.relay.invalid/' }
tunnel open: true
GET /.well-known/t3/environment -> 200 {"environmentId":"6fad26ce-…","label":"Sealing13",…}
```

**My devices** on the gateway listed the host as online. Next and the gateway agreed on the
protocol: hello, host id, close codes, and the `libraos-relay.1` subprotocol.

## 2. Browser auth: token as a subprotocol

A browser's `WebSocket` cannot send an `Authorization` header. Its only client-controlled field on
the handshake, besides the URL, is the list of subprotocols. The design:

- The device offers `["libraos-relay.1", "libraos-relay.token.<token>"]`. Gateway tokens (`cgrd-…`,
  base64url) are valid subprotocol tokens.
- The relay takes the token from `Authorization: Bearer` when present. Otherwise it takes it from the
  single `libraos-relay.token.` subprotocol. Two token subprotocols are refused, so the token is never
  ambiguous. A token in the query string is never read.
- The relay selects only `libraos-relay.1`. `Sec-WebSocket-Protocol` in the response never carries
  the token, and an offer with only the token protocol gets 400.
- The token never enters a URL, so it does not reach access logs, proxies or browser history. The
  gateway logs only "token check failed" with the store's error, never the token. A TLS front that
  logs request headers would see it, as it would see an `Authorization` header; `docs/api.md` says
  so.
- **Origin policy:** the relay accepts any Origin. The token is held by the client and sent by it;
  it is never a cookie that a browser attaches on its own. So a cross-site page cannot ride on a
  user's session, and a check on Origin would only stop legitimate hosted builds. The HTTP routes
  that manage devices (`/api/me/relay/...`) still take the header or the session cookie, as before.
- The end-to-end Noise XK tunnel is unchanged. The relay still sees only ciphertext between the
  device and the host, and the host still checks the device's static key or one-time code.

Tests (all pass):

- Gateway `internal/relay/browser_test.go`: a good token in the subprotocol, with only
  `libraos-relay.1` selected. Refused: unknown, empty, a host token on the device endpoint, two
  tokens, a token in the query, a device token on control, a revoked token, and the token protocol
  alone. Also: the header wins over the subprotocol, and the token is never in the log.
- Gateway `internal/server/routes_relay_test.go` `TestRelayBrowserDeviceThroughGateway`: a real
  `cgrd-` token over the full router with `Origin: https://next.example`, data both ways; a bad
  token and a host token get 4401.
- Next `apps/server/src/agentd/relay/relayDevice.test.ts` "from a browser, which cannot send
  headers": a headerless WebSocket with the browser socket factory reaches the host. The socket's
  protocol is `libraos-relay.1`, the upgrade URL is `/relay/v1/device?host=…` with no token, and
  console output never has the token. A bad token is refused with no host requests.
- Next `packages/relay-session/src/device.test.ts`: the URL carries no token, and the browser factory
  offers the token protocol after `libraos-relay.1`.

```text
$ go build ./... && go vet ./internal/relay/... ./internal/server/... && \
  go test ./internal/relay/... ./internal/relayhosts/... ./internal/server/... -count=1
ok  github.com/libraos/computing-gateway/internal/relay       3.313s
ok  github.com/libraos/computing-gateway/internal/relayhosts  3.898s
ok  github.com/libraos/computing-gateway/internal/server      103.245s
```

## 3. Web client transport

- The fetch and WebSocket shim for `https://<host id>.relay.invalid/` moved from mobile into
  `packages/client-runtime/src/relay/relaySessionTransport.ts`, together with `RelayRouteKeys` over it.
  Mobile now uses it with its keychain store and native header socket; its relay tests and the
  client-runtime onboarding tests pass.
- Web provides `RelayRouteKeys` with an IndexedDB store
  (`apps/web/src/components/agentd/relay/browserRelayRouteStore.ts`). Each route, holding the device's
  X25519 secret key, the relay token and the host key, is sealed with AES-GCM. The AES key is created
  by WebCrypto with `extractable: false` and stored as a `CryptoKey`. A browser test checks that the
  sealed bytes do not contain the token or host key, that `exportKey` rejects, and that the route
  reads back after a reload.

## 4. Hosted build through the relay only

The build was made with `VITE_HOSTED_APP_URL` set to the local origin (no `VITE_HTTP_URL` or
`VITE_WS_URL`) and served by `scripts/serve-static.mjs`. The `/pair` link was made by
`scripts/hosted-relay-link.sh`: its `host=` names a direct address the browser cannot use, and its
fragment carries the host's one-time code and relay route. Chromium was driven by `scripts/e2e.mjs`
with `--host-resolver-rules`.

### HTTP origin (`http://127.0.0.1:47430`)

The direct host `http://next-host.test:47420` is mapped to `~NOTFOUND`, so it fails with
`ERR_NAME_NOT_RESOLVED`. Pairing then goes through `ws://127.0.0.1:47410/relay/v1/device`.

|                                      |                                         |
| ------------------------------------ | --------------------------------------- |
| ![confirm](01-http-pair-confirm.png) | ![paired](02-http-paired-via-relay.png) |
| ![reply](03-http-thread-reply.png)   | ![diff](04-http-diff.png)               |

`05-http-file-view.png` shows the changed file opened through the relay.

The thread ran on the host, using the free Replay agent, and the reply was shown. After `math.ts`
was changed in the host's project, **Changes** showed `+2 -0` and the diff listed `math.ts`. The page
requested only the hosted origin. The only other request was to the unresolvable direct address,
which failed. Its only WebSocket went to the relay.

### HTTPS origin (`https://hosted.test:47431`)

A throwaway self-signed certificate was made with `openssl` in `$W`. `scripts/tls-proxy.mjs` served
HTTPS and WSS for the gateway at `https://relay.test:47411`. The resolver rules mapped `hosted.test`,
`relay.test` and `next-host.test` to 127.0.0.1, and the browser ignored certificate errors for the
throwaway certificate. The host stayed connected to the gateway over loopback HTTP. The link's
`relay` was set to the TLS front, so the browser used `wss://`. Both paths reach the same gateway
process.

The direct host `http://next-host.test:47420` does resolve here, and every request to it was
blocked as **mixed content**. This is the case the relay is for. Pairing, the thread and the diff all
went through `wss://relay.test:47411/relay/v1/device`.

|                                                   |                                          |
| ------------------------------------------------- | ---------------------------------------- |
| ![confirm](06-https-pair-confirm.png)             | ![paired](07-https-paired-via-relay.png) |
| ![reply and diff](08-https-thread-reply-diff.png) |                                          |

## 5. Pairing failures say why

The hosted `/pair` page used to fail silently. It strips the one-time token from the address before
pairing, the router re-read the address, and it redirected home. The page showed "No computer
connected" with no error. Now it stays up and shows the error, with a hint for the case:

| HTTPS page, plain-HTTP host, no relay                | relay route, host not on the relay           |
| ---------------------------------------------------- | -------------------------------------------- |
| ![mixed content](09-https-mixed-content-failure.png) | ![relay failure](10-https-relay-failure.png) |

The new strings are translated in all web locales.

## Checks

- Next: `effect-tsgo tsrs --noEmit` passes in `apps/web`, `apps/mobile`, `packages/client-runtime`
  and `packages/relay-session`. These tests pass: relay-session (21), the server relay folder
  (`apps/server/src/agentd/relay`), mobile relay, client-runtime onboarding and relay (including the
  new `relaySessionTransport.test.ts`), web `hostedPairing`, `relayPairingLink`, and the browser
  store test. `node scripts/i18n-check.ts` passes, and `vp run check:changed` is clean.
- Gateway: build, vet and tests as above.
- No secret in any log: `gw.log`, `tls-proxy.log`, the static servers' logs and the host log have no
  `cgrd-`, `cgrh-` or `libraos-relay.token` (grep count 0 each).
- Branding: `scripts/branding-scan.mjs` read every Settings page of the paired HTTPS build. It found
  only `0.2.2-t3.4`, a dependency version on the licenses page, and `t3.json`, the project config
  file name. Both were there before this change. Every request went to the hosted origin or to the
  direct host's address, which was blocked.

## What is left

- **Production relay hosting.** Run the gateway relay behind real TLS on a public name, and make
  sure its front does not log `Sec-WebSocket-Protocol`. Decide how a hosted Next web app is served
  and which relay it trusts. None of that was deployed here.
- **Desktop main process.** The desktop renderer gets the browser transport, but the Electron main
  process (its own fetches, SSH/desktop-managed environments) does not go through the relay. A
  desktop app paired only through the relay has not been tried.
- **Console device sign-in for host tokens.** `relay connect` still takes a host token copied from
  the gateway's web app. Signing a computer in through Console (a device-code flow) is not built.
- **WebCrypto X25519 static key.** The device's Noise static key is a 32-byte secret sealed at rest
  by a non-extractable AES key. In memory it is still a JavaScript byte array, as Noise in
  relay-session needs. Holding it as a non-extractable WebCrypto X25519 key would need the Noise
  code to do DH through WebCrypto.
- **Requests outside the transport.** Plain `fetch(url)` calls and `<img>`/`<iframe>` sources
  pointing at a `.relay.invalid` address (some attachments and visual replies) do not go through the
  relay. Those views do not load for a relay-only environment yet.
- **Add environment dialog.** A pasted link with a relay route now pairs as a whole link. This is
  covered by type checks and the shared onboarding tests, not by a run in a real browser.
- **Mobile on a device.** The mobile relay path passes its unit tests on the shared code. It was not
  run on a phone or simulator in this pass.

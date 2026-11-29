# Relay from a browser against a remote Computing Gateway, 2026-11-29

The [first run](README.md) used a gateway on this machine. This run repeats it against a deployed
scratch Computing Gateway on another machine, `https://40.49.6.2:18643`. That gateway runs
computing-gateway PR #157 merged with #156, with self-signed TLS in front through socat. Its
`/relay/v1/device` route takes the token as a WebSocket subprotocol. Next is this branch,
`feat/relay-web` (libraos/next PR #357), at `74a36b4d75`.

The Next host ran from source on 127.0.0.1 (`40.49.10.13`). It used a throwaway HOME and base
dir under the job's temp directory, a scrubbed environment (`start-host.sh`), and the free Replay
agent. It did not touch `~/.t3`, and no other remote service was used. On the gateway, the only
thing used was the computer `relay-web-test-40.49.10.13`, through its host token and the relay
connections below. Nothing was administered or configured there.

`$W` is the throwaway directory and `scripts/` is [`scripts/`](scripts). Tokens and pairing codes
never appear on a printed command line. The scripts read the host token from its file and pass
pairing links, which carry a relay device token (`dt`), on stdin.

## Trusting the self-signed certificate, and only in the test

The gateway presents only its leaf certificate (`CN=40.49.6.2`, SAN `IP:40.49.6.2, IP:127.0.0.1`,
issuer `cw-e2e scratch CA`, valid to 2026-12-05). It does not send its CA. So
`NODE_EXTRA_CA_CERTS` with the leaf is not enough: Node still fails with
`UNABLE_TO_VERIFY_LEAF_SIGNATURE`.

```bash
openssl s_client -connect 40.49.6.2:18643 </dev/null | openssl x509 -outform PEM > $W/gw-cert.pem
```

- **Node (host, CLI, device script):** [`scripts/trust-cert.mjs`](scripts/trust-cert.mjs) is loaded
  with `NODE_OPTIONS=--import=…/trust-cert.mjs` and `SPIKE_TRUST_CERT=$W/gw-cert.pem`, only in the
  test processes. It adds that one certificate to Node's root list as a trust anchor
  (`allowPartialTrustChain`) for secure contexts that set no `ca` of their own. Verification stays
  on: hostname checks still apply, and every other certificate is still checked. In a check against
  two throwaway self-signed servers, the trusted one was accepted and the other was refused with
  `DEPTH_ZERO_SELF_SIGNED_CERT`. `NODE_TLS_REJECT_UNAUTHORIZED` was never set. (A first
  version of that check fetched `self-signed.badssl.com`; the connection was reset, and it was
  replaced by the local check.)
- **Chromium:** the throwaway profile was launched with
  `--ignore-certificate-errors-spki-list=<sha256 of the gateway's public key>` (and of the hosted
  page's own throwaway key in the HTTPS case). Playwright's `ignoreHTTPSErrors` was off.
  [`scripts/e2e.mjs`](scripts/e2e.mjs) and [`scripts/remote-thread.mjs`](scripts/remote-thread.mjs)
  do this when `SPIKE_SPKI` is set. The local run, by contrast, ignored all certificate errors in
  its profile.

```bash
spki() { openssl x509 -in "$1" -pubkey -noout | openssl pkey -pubin -outform der |
         openssl dgst -sha256 -binary | base64; }
export SPIKE_SPKI=$(spki $W/gw-cert.pem)
export EXTRA_ENV="SPIKE_TRUST_CERT=$W/gw-cert.pem NODE_OPTIONS=--import=$PWD/scripts/trust-cert.mjs"
```

## 1. Host on the remote relay: online

```bash
scripts/start-host.sh $W/hostR 47520            # with EXTRA_ENV above
scripts/remote-connect.sh $W/hostR https://40.49.6.2:18643 <token file> $W/gw-cert.pem
scripts/host-cli.sh $W/hostR relay status
```

```text
Connected to the relay at https://40.49.6.2:18643 as host 4ac105b0c7d0d04e282ce73fea181e30.
Host key: …
real 0m1.809s

Relay: https://40.49.6.2:18643
Host id: 4ac105b0c7d0d04e282ce73fea181e30
Connection: open
```

The running server logged `Connected to the relay { relay: 'https://40.49.6.2:18643' }` once and
held that connection for the whole run (about 15 minutes) with no reconnect. The gateway's
**My devices** page needs a signed-in user, and none was used here. So "online" is shown by the
host's open control connection and by devices reaching it, not by a gateway screenshot.

## 2. Phone-style Node device through the remote relay

[`scripts/remote-device.sh`](scripts/remote-device.sh) mints a link with `lnext pair` and pipes it
to [`scripts/relay-latency.ts`](scripts/relay-latency.ts). That script opens the Noise tunnel with
the link's one-time code, the way `relay-device.ts` does, then times requests.

```bash
scripts/remote-device.sh $W/hostR http://127.0.0.1:47520 $W/gw-cert.pem 20
```

```text
route { relayUrl: 'https://40.49.6.2:18643', hostId: '4ac105b0c7d0d04e282ce73fea181e30',
        base: 'https://4ac105b0c7d0d04e282ce73fea181e30.relay.invalid/' }
tunnel open: true in 172.6 ms
GET /.well-known/t3/environment -> 200 {"environmentId":"ba67db0e-…","label":"Sealing13",…}
```

## 3. Hosted web build through the remote relay only

Two builds were made with `VITE_HOSTED_APP_URL` set to their own local origin, and no
`VITE_HTTP_URL` or `VITE_WS_URL`. They were served by `scripts/serve-static.mjs`. The link came
from [`scripts/hosted-relay-link.sh`](scripts/hosted-relay-link.sh). Its `host=` is
`http://next-host.test:47520`, and its fragment carries the one-time code and the remote relay
route. [`scripts/remote-thread.mjs`](scripts/remote-thread.mjs) then added the host's project and
started a thread. It sent a message, waited for the Replay agent's reply, appended a line to
`math.ts` in the host's project, and opened the diff, all in one browser session.

```bash
scripts/hosted-relay-link.sh $W/hostR <hosted origin> http://next-host.test:47520 |
  node scripts/e2e.mjs $W/prof pairurl -
node scripts/remote-thread.mjs $W/prof $W/shots <hosted origin> $W/hostR/project <http|https>
```

### HTTP origin (`http://127.0.0.1:47530`)

`SPIKE_RESOLVE="MAP next-host.test ~NOTFOUND"`: every direct request failed with
`ERR_NAME_NOT_RESOLVED`. The page's only WebSocket was `wss://40.49.6.2:18643/relay/v1/device`.
The page requested only `http://127.0.0.1:47530`, apart from the direct address, which failed.

|                                             |                                                |
| ------------------------------------------- | ---------------------------------------------- |
| ![confirm](remote-01-http-pair-confirm.png) | ![paired](remote-02-http-paired-via-relay.png) |
| ![reply](remote-03-http-thread-reply.png)   | ![diff](remote-04-http-diff.png)               |

### HTTPS origin (`https://hosted.test:47531`)

`SPIKE_RESOLVE="MAP hosted.test 127.0.0.1, MAP next-host.test 127.0.0.1"`. The direct host
resolves, and Chromium blocked every request to it as **mixed content**. Pairing, the thread and
the diff all went through `wss://40.49.6.2:18643/relay/v1/device`. The page loaded only from
`https://hosted.test:47531`.

|                                                 |                                            |
| ----------------------------------------------- | ------------------------------------------ |
| ![paired](remote-06-https-paired-via-relay.png) | ![reply](remote-07-https-thread-reply.png) |
| ![diff](remote-08-https-diff.png)               |                                            |

Each thread showed the reply ("Done", the Replay tour, with Read/Edit/Test rows). After `math.ts`
changed on the host, **Changes** went to `+2 -0`. The diff showed `export const sub …` added below
`add`.

## 4. Latency: relay vs direct

The relay is on another machine on the same network. ICMP round trip 40.49.10.13 → 40.49.6.2 is
0.09–0.39 ms (5 pings). A plain HTTPS `GET /healthz` to the gateway from Node, on a kept-alive
connection, takes about 3 ms.

`GET /.well-known/t3/environment` (about 0.4 kB), timed from Node, sequential requests:

| run (samples) | through the remote relay, median (min–max) | direct on loopback, median (min–max) |
| ------------- | ------------------------------------------ | ------------------------------------ |
| 1 (10)        | 93.9 ms (86.9–95.8)                        | 5.0 ms (4.2–22.5)                    |
| 2 (20)        | 91.1 ms (86.8–95.3)                        | 4.4 ms (3.4–24.4)                    |

Opening the tunnel (relay WebSocket, Noise XK with the one-time code) took 194.7 ms and 172.6 ms.

Browser pairing, from **Add backend** to "Backend paired", in a fresh profile each time:

| link                                              | samples          | websockets the page opened         |
| ------------------------------------------------- | ---------------- | ---------------------------------- |
| relay route, direct address unresolvable          | 897, 894, 904 ms | relay only                         |
| relay route, direct address reachable on loopback | 900, 906, 901 ms | relay, then `ws://127.0.0.1:47520` |
| no relay route (`NO_RELAY=1`), direct only        | 207, 205, 215 ms | `ws://127.0.0.1:47520` only        |

A link with a relay route contacts the relay during pairing even when the direct address answers.
`preparePairingWithRelay` pairs the device key with the host through the relay while the one-time
code is still valid, then checks the relay route. So both relay-route rows pay the relay's round
trips. About 700 ms of extra pairing time is consistent with several sequential ~90 ms relay round
trips.

**About 90 ms per relay request is high** for a 0.2 ms network and a 3 ms HTTPS round trip. Its
flatness (87–96 ms) looks like a fixed delay, such as Nagle's algorithm meeting delayed ACKs on a
hop (socat, the gateway, or the WebSocket clients), rather than distance. This run did not find
the cause. The local run did not measure latency, so there is no local figure to compare with. It
is the first thing to look at before production, since it multiplies on every UI action that makes
several requests in a row.

### Cause found: Nagle on the TLS forwarder

Rerun after the test, on the same gateway through a second port, 18644, whose socat front sets
`TCP_NODELAY` on both sides (18643 unchanged). Same throwaway host, 20 sequential requests each,
the host's control connection and the device both on the port under test:

| port                 | through the relay, median (min–max)  | direct on loopback, median |
| -------------------- | ------------------------------------ | -------------------------- |
| 18644, `TCP_NODELAY` | 3.6 ms (2.7–29.0, the first request) | 4.2 ms                     |
| 18643, unchanged     | 91.3 ms (86.1–93.8)                  | 4.2 ms                     |

The relay forwards each message at once and Go sets `TCP_NODELAY` by default; socat does not, so
Nagle's algorithm meets delayed ACKs on the many small WebSocket writes of a tunnelled request.
**Any proxy in front of a relay must set `TCP_NODELAY`** (and must not log
`Sec-WebSocket-Protocol`).

## 5. No token in logs, captures or this report

Counted with `grep -caE 'cgrh-|cgrd-|libraos-relay\.token\.'` (counts only, never the matches):

- 0 in the host log, both static servers' logs, both build logs, every e2e and thread log (which
  hold the browser console capture), the device and timing outputs, and the background tasks'
  outputs.
- 0 in every screenshot (44 files with the logs above), including the ones committed here, and in
  this folder.
- 0 in the eleven browser profiles. The relay route, including the device token, is sealed in
  IndexedDB.
- The only file with a token is the throwaway host's own `relay.json` under `$W/hostR/base`, where
  `relay connect` keeps it. It was deleted with `$W` at the end. The token file was only read, by
  `remote-connect.sh`; it was not copied anywhere.

## What differed from the local run

- **Real TLS to the relay:** the browser and Node reached the gateway over `wss://` directly, with
  no local TLS proxy (`tls-proxy.mjs` was not needed). The host's control connection also used
  `wss://` rather than loopback `ws://`.
- **Certificate trust was narrower.** The gateway serves no chain, so Node needed the leaf as a
  partial-chain anchor (`trust-cert.mjs`), not `NODE_EXTRA_CA_CERTS`. Chromium trusted only the
  listed keys instead of ignoring all certificate errors.
- **The project had to be added from the browser.** The host started with no project, so the
  hosted app showed "No projects yet". **Add project → Local folder** through the relay registered
  it. In the local run it was already there.
- **Latency was measured**, with the ~90 ms per relay request noted above.
- **The pairing link's fragment now goes on stdin.** `hosted-relay-link.sh` used to pass it on
  argv to `node -e`, where any local user could read it in `ps`. `e2e.mjs pairurl -` reads the
  link from stdin.
- **Devices left on the gateway:** the run minted 10 relay devices under
  `relay-web-test-40.49.10.13` (Node runs, browser pairings, timing samples). They were not revoked,
  because the brief allows no gateway changes beyond the test's connections. `lnext relay`
  can revoke them from a host that holds the token, if wanted.

## Not covered

- The gateway's own view of the computer as online (needs a signed-in user).
- Everything in the first run's [What is left](README.md#what-is-left) still applies.

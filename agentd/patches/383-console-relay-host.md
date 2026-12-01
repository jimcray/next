# Console relay: a computer signed in to LibraOS becomes a relay host

Until now a computer became a relay host only with a host token from a Computing Gateway
(`relay-host.md`). **Settings → Relay → Turn on remote access** now runs a LibraOS device sign-in
with the purpose `relay`. Its access token is used once, for `POST {console}/v1/relay/hosts`
(libraos/cloud#642). The host token in the answer goes to the server's secret store
(`libraos-relay-host-token`). `relay.json` keeps the Console's address and the host id, marked
`source: "libraos"`, and no token. The relay host then connects to `{console}/relay/v1` as it does to
a Computing Gateway's relay. The Noise tunnel and the device's credentials are unchanged.

A 403 `relay_not_allowed` keeps nothing on the computer and fails with `reason: "relay_not_allowed"`.
Settings then shows the plan message with a link to the Console's Plans page. A browser that the
relay refuses for the same reason (close 4405) shows that message on the hosted `/pair` page,
because the browser relay transport now records refusals as mobile's does. Turning remote access on
never replaces a relay connected with `lnext relay connect`. `relayHost.disconnect` turns either
relay off from the app, and the paired devices stay.

The server cannot know the build's hosted app, so a pairing credential's relay route says
`libraos: true`. The web app then shares a hosted `/pair` link (`VITE_HOSTED_APP_URL`) with the code
and the route only in the fragment. A build with no hosted app keeps the links it made before. Our
code is `apps/server/src/agentd/relay/libraosRelay.ts`, `apps/web/src/components/agentd/relay`, and
`RelaySettings.tsx`. The page requests that bypass the transport are covered in
`383-relay-page-requests.md`.

## Upstream files changed

- `packages/contracts/src/rpc.ts`: the `relayHost.disconnect` method.
- `packages/contracts/src/clientRpcPermissions.ts`: `relayHost.disconnect` needs the access-write scope.
- `packages/contracts/src/auth.ts`: `AuthPairingRelayRoute.libraos`, so the client can link a route to the hosted app.
- `apps/server/src/ws.ts`: the `relayHost.disconnect` handler.
- `apps/server/src/observability/RpcInstrumentation.ts`: the new method's metrics group.
- `apps/web/src/components/settings/AuthorizedClientsSettings.tsx`: shares the hosted `/pair` link for a LibraOS relay route.
- `apps/web/src/components/auth/PairingRouteSurface.tsx`: the plan message when the relay refused the link's computer as not allowed.
- `apps/web/src/components/auth/PairingRouteSurface.browser.test.tsx`: a test of that message, and partial mocks.
- `apps/web/src/i18n/translations/*.json`: the new strings, in every locale.

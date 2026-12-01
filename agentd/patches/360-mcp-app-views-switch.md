# 360: a switch for MCP app views, per environment

Issue #360 asks Next to render read-only MCP Apps views from tool results. Upstream already
renders them (Claude and Codex threads, web, desktop and mobile; `McpAppFrame`, `McpAppWebView`).
This step adds what #360 asks of Next beyond that: a per-environment switch to turn views off,
separate from each plugin's and connector's own switch.

Setting: `enableMcpAppViews` in server `settings.json`, default `true`. Off:

- The server does not serve a view's HTML (`renderIntent: "mcp-app"` assets answer 404), also
  from a signed URL a client got earlier, so no client can load the frame
  (`apps/server/src/agentd/mcpAppViews.ts`).
- The web timeline shows one line instead of the frame; the tool's text result stays in the work
  log (`apps/web/src/components/agentd/McpAppViews.tsx`). Mobile does the same in the thread feed
  and the full-screen view (`apps/mobile/src/features/agentd/McpAppViewGate.tsx`).
- The switch is at the top of Customize, Connectors (needs maintain access, as the pane does).

## Upstream files changed

- `packages/contracts/src/settings.ts`: one `ServerSettings` field, default on, and the same key
  in `ServerSettingsPatch` so the switch can write it (settings scope, as other settings).
- `apps/server/src/http.ts`: the asset route refuses an MCP app asset while views are off (one
  import, one condition).
- `apps/web/src/components/chat/TimelineAssistantRows.tsx`: `McpAppTimelineRow` wraps the frame
  in `McpAppViewGate`.
- `apps/web/src/i18n/translations/*.json`: the new strings.
- `apps/mobile/src/features/threads/ThreadFeed.tsx`, `McpAppFullscreenScreen.tsx`: `ThreadMcpApp`
  wrapped in `McpAppViewGate`.
- `apps/mobile/vite.config.ts`: the gate's test in the react test list.
- `apps/mobile/src/i18n/translations/*.json`: the line, same key and text as web.

## Open

- No row in Settings search, and no mobile settings toggle.
- The rest of #360: a panel beside the chat instead of inline, labelling a view with its plugin
  and source, removing a plugin's views when it is turned off, opencode threads (no MCP app
  capture in its adapter), and the outreach pilot views (other repositories).

import type { EnvironmentId } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import type { ReactNode } from "react";

import { useEnvironmentSettings, useUpdateEnvironmentSettings } from "~/hooks/useSettings";
import { Switch } from "../ui/switch";

/**
 * An MCP app view from a tool result, unless views are off in its environment: then a line says
 * so and the tool's text result, shown above in the work log, is all there is.
 */
export function McpAppViewGate(props: {
  readonly environmentId: EnvironmentId;
  readonly children: ReactNode;
}) {
  const enabled = useEnvironmentSettings(props.environmentId, (s) => s.enableMcpAppViews);
  if (enabled) return props.children;
  return (
    <p className="px-1 text-xs text-muted-foreground">
      <T>App views are off in this environment. The tool's text result is shown instead.</T>
    </p>
  );
}

/** The environment's switch for MCP app views, separate from each plugin's and connector's own. */
export function McpAppViewsSwitch({ environmentId }: { readonly environmentId: EnvironmentId }) {
  const gt = useGT();
  const enabled = useEnvironmentSettings(environmentId, (s) => s.enableMcpAppViews);
  const updateSettings = useUpdateEnvironmentSettings(environmentId);
  return (
    <label className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
      <span className="grid gap-0.5">
        <span className="text-sm font-medium">
          <T>Show app views from tools</T>
        </span>
        <span className="text-xs text-muted-foreground">
          <T>
            A connector's tool can return a view, such as an email preview, shown in the chat in a
            sandboxed frame. Off, only the tool's text result is shown.
          </T>
        </span>
      </span>
      <Switch
        aria-label={gt("Show app views from tools")}
        checked={enabled}
        onCheckedChange={(next) => updateSettings({ enableMcpAppViews: next })}
      />
    </label>
  );
}

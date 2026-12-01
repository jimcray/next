import { LIBRAOS_CLOUD_ORIGIN } from "@t3tools/contracts";
import { T } from "gt-react";

import { ExternalLinkButton } from "../GitHubAppInstall";

const LIBRAOS_PLANS_URL = `${LIBRAOS_CLOUD_ORIGIN}/plans`;

/** The account's plans have no remote access: what to do about it, with the Plans page. */
export function RelayPlanNotice() {
  return (
    <span role="alert" className="block space-y-2">
      <span className="block text-destructive">
        <T>
          Remote access isn&apos;t included in your LibraOS plan. Choose a plan that includes it on
          Plans.
        </T>
      </span>
      <ExternalLinkButton href={LIBRAOS_PLANS_URL}>
        <T>Open Plans</T>
      </ExternalLinkButton>
    </span>
  );
}

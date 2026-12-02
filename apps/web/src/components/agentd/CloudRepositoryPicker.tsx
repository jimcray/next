import type { EnvironmentId } from "@t3tools/contracts";
import { useDebouncedValue } from "@tanstack/react-pacer";
import { T, useGT } from "gt-react";
import { ChevronDownIcon, LockIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { useAgentdCloudRepos } from "../../lib/agentdState";
import { subscribeDocumentReturn } from "../../lib/documentActivity";
import { Button } from "../ui/button";
import {
  Combobox,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
  ComboboxSearchInput,
  ComboboxStatus,
  ComboboxTrigger,
} from "../ui/combobox";
import { Label } from "../ui/label";
import { ConnectCloudGitHub } from "./CloudGitHubAccess";
import { ExternalLinkButton, InstallGitHubAppButton } from "./GitHubAppInstall";
import { cloudRepositoryMatches, type CloudRepositoryList } from "./startTask.logic";

const SHOWN = 100;

/** The repositories Cloud Workers can use, re-read when the person returns from GitHub or Console. */
export function useCloudRepos(environmentId: EnvironmentId | null) {
  const query = useAgentdCloudRepos(environmentId === null ? null : "", environmentId);
  const { refresh } = query;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- re-read the list after connecting GitHub or installing the App in another tab or browser
  useEffect(() => {
    if (environmentId !== null) return subscribeDocumentReturn(refresh);
  }, [environmentId, refresh]);
  return query;
}

function DontSeeRepository({ settingsUrl }: { readonly settingsUrl: string | null }) {
  if (settingsUrl === null) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span>
        <T>Don’t see your repository?</T>
      </span>
      <ExternalLinkButton href={settingsUrl}>
        <T>Install or configure the LibraOS GitHub App</T>
      </ExternalLinkButton>
    </div>
  );
}

/** Why the list has nothing to choose from, with the step that fixes it. */
function CloudReposEmpty({
  list,
  environmentId,
  onConnected,
}: {
  readonly list: CloudRepositoryList;
  readonly environmentId: EnvironmentId;
  readonly onConnected: () => void;
}) {
  switch (list.reason) {
    case "not_connected":
    case "token_revoked":
      return (
        <div role="status" className="space-y-1.5 text-xs">
          <p>
            {list.reason === "token_revoked" ? (
              <T>
                Your GitHub connection has expired or been revoked. Reconnect GitHub to choose a
                repository.
              </T>
            ) : (
              <T>Connect GitHub to choose a repository for Cloud Workers.</T>
            )}
          </p>
          <ConnectCloudGitHub
            environmentId={environmentId}
            reconnect={list.reason === "token_revoked"}
            onConnected={onConnected}
          />
        </div>
      );
    case "app_not_installed":
      return (
        <div role="status" className="space-y-1.5 text-xs">
          <p>
            <T>Install the LibraOS GitHub App on the repositories Cloud Workers may use.</T>
          </p>
          {list.installUrl === null ? null : <InstallGitHubAppButton url={list.installUrl} />}
        </div>
      );
    case null:
      return (
        <div role="status" className="space-y-1.5 text-xs">
          <p>
            <T>
              None of the repositories your GitHub account can push to has the LibraOS GitHub App.
            </T>
          </p>
          <DontSeeRepository settingsUrl={list.settingsUrl} />
        </div>
      );
  }
}

/** Shown instead of the picker when the list didn't come: the task runs on the checkout's origin. */
export function CloudReposUnavailable({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <p role="status">
        <T>Couldn’t list your GitHub repositories.</T>
      </p>
      <Button type="button" size="xs" variant="outline" onClick={onRetry}>
        <T>Retry</T>
      </Button>
    </div>
  );
}

export function CloudRepositoryPicker({
  environmentId,
  list,
  value,
  origin,
  disabled,
  onValueChange,
  onConnected,
  id: emptyId,
}: {
  readonly environmentId: EnvironmentId;
  readonly list: CloudRepositoryList;
  /** The repository the task runs on: the chosen one, else the checkout's origin. */
  readonly value: string;
  readonly origin: string;
  readonly disabled: boolean;
  readonly onValueChange: (repository: string) => void;
  readonly onConnected: () => void;
  /** For the empty state, which then stands in for the GitHub access line. */
  readonly id?: string | undefined;
}) {
  const gt = useGT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const query = search
    .trim()
    .replace(/[^\w./-]/g, "")
    .slice(0, 140);
  // Engine left repositories out: a search asks it again rather than filtering what was sent.
  const [searched] = useDebouncedValue(list.truncated && query !== "" ? query : null, {
    wait: 300,
  });
  const remote = useAgentdCloudRepos(open ? searched : null, environmentId);
  const remoteList =
    searched !== null && searched === query && remote.data?.state === "listed" ? remote.data : null;

  if (list.reason !== null || list.repos.length === 0)
    return (
      <div id={emptyId}>
        <CloudReposEmpty list={list} environmentId={environmentId} onConnected={onConnected} />
      </div>
    );

  const matches = cloudRepositoryMatches(remoteList ?? list, query);
  const items = matches.slice(0, SHOWN).map((repo) => repo.fullName);
  const privateRepos = new Set(matches.filter((repo) => repo.private).map((repo) => repo.fullName));
  const status =
    searched !== null && remoteList === null && remote.error === null
      ? gt("Searching GitHub repositories…")
      : remote.error !== null && searched !== null
        ? gt("Couldn’t search your GitHub repositories.")
        : matches.length > SHOWN || (list.truncated && query === "")
          ? gt("Showing the first {shown}. Type to search for more.", { shown: SHOWN })
          : null;
  const selected =
    items.find((name) => name.toLowerCase() === value.toLowerCase()) ?? (value || null);

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        <T>Repository</T>
      </Label>
      <Combobox
        items={items}
        filteredItems={items}
        autoHighlight
        open={open && !disabled}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setSearch("");
        }}
        value={selected}
        onValueChange={(next) => {
          if (typeof next === "string" && next !== "") {
            onValueChange(next);
            setOpen(false);
            setSearch("");
          }
        }}
      >
        <ComboboxTrigger
          id={id}
          disabled={disabled}
          render={<Button variant="outline" size="sm" />}
          className="w-full justify-between"
        >
          <span className="min-w-0 truncate">{value}</span>
          <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
        </ComboboxTrigger>
        <ComboboxPopup className="flex w-80 flex-col">
          <ComboboxSearchInput
            placeholder={gt("Search repositories…")}
            aria-label={gt("Search repositories")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <ComboboxEmpty>
            <T>No repositories match.</T>
          </ComboboxEmpty>
          <ComboboxList>
            {items.map((name, index) => (
              <ComboboxItem key={name} index={index} value={name}>
                <span className="min-w-0 flex-1 truncate">{name}</span>
                {name.toLowerCase() === origin.toLowerCase() ? (
                  <span className="shrink-0 text-3xs text-muted-foreground">
                    <T>this checkout</T>
                  </span>
                ) : null}
                {privateRepos.has(name) ? (
                  <LockIcon aria-label={gt("Private")} className="size-3.5" />
                ) : null}
              </ComboboxItem>
            ))}
          </ComboboxList>
          {status === null ? null : <ComboboxStatus>{status}</ComboboxStatus>}
        </ComboboxPopup>
      </Combobox>
      <DontSeeRepository settingsUrl={list.settingsUrl} />
    </div>
  );
}

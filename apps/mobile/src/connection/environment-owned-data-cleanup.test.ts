import { Persistence } from "@t3tools/client-runtime/platform";
import { EnvironmentId } from "@t3tools/contracts";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import * as Logger from "effect/Logger";
import { TestClock } from "effect/testing";
import { vi } from "vite-plus/test";

const harness = vi.hoisted(() => ({
  clearOutbox: vi.fn<(environmentId: string) => Promise<void>>(),
  clearDrafts: vi.fn<(environmentId: string) => Promise<void>>(),
  clearComposerErrors: vi.fn(),
}));

vi.mock("../state/thread-outbox-removal", () => ({
  clearThreadOutboxEnvironment: harness.clearOutbox,
}));
vi.mock("../state/use-composer-drafts", () => ({
  clearComposerDraftsEnvironment: harness.clearDrafts,
}));
vi.mock("../state/thread-composer-error", () => ({
  clearThreadComposerErrorsForEnvironment: harness.clearComposerErrors,
}));

import * as EnvironmentOwnedDataCleanup from "./environment-owned-data-cleanup";

const ENVIRONMENT_ID = EnvironmentId.make("environment-1");

describe("EnvironmentOwnedDataCleanup", () => {
  it.effect("waits for the other clears and logs a bounded warning when one rejects", () => {
    const log = vi.fn();
    const logger = Logger.make(({ logLevel, message }) => log(logLevel, message));
    return Effect.gen(function* () {
      const drafts = Promise.withResolvers<void>();
      let draftsCleared = false;
      const stack = "    at clearOutbox (outbox.ts:1:1)";
      const error = new Error("Some queued messages could not be read.");
      error.stack = `${error}\n${stack}`;
      harness.clearOutbox.mockRejectedValue(error);
      harness.clearDrafts.mockImplementation(() =>
        drafts.promise.then(() => {
          draftsCleared = true;
        }),
      );

      const cleanup = yield* Persistence.EnvironmentOwnedDataCleanup;
      const clearing = yield* Effect.forkChild(cleanup.clear(ENVIRONMENT_ID), {
        startImmediately: true,
      });
      yield* Effect.sleep("2 seconds").pipe(
        Effect.andThen(Effect.sync(drafts.resolve)),
        Effect.forkChild({ startImmediately: true }),
      );

      yield* TestClock.adjust("1 second");
      expect(log).toHaveBeenCalledTimes(1);
      expect(draftsCleared).toBe(false);
      expect(clearing.pollUnsafe()).toBeUndefined();

      yield* TestClock.adjust("1 second");
      expect(draftsCleared).toBe(true);
      expect(clearing.pollUnsafe()).toEqual(Exit.void);
      expect(harness.clearComposerErrors).toHaveBeenCalledExactlyOnceWith(ENVIRONMENT_ID);
      expect(log).toHaveBeenCalledExactlyOnceWith("Warn", [
        "Could not clear mobile environment-owned data.",
        {
          environmentId: ENVIRONMENT_ID,
          operation: "outbox",
          errorType: "error",
          errorName: "Error",
          stack,
        },
      ]);
    }).pipe(
      Effect.provide(
        Layer.merge(
          EnvironmentOwnedDataCleanup.layer,
          Logger.layer([logger], { mergeWithExisting: false }),
        ),
      ),
    );
  });
});

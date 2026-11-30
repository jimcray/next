# Deterministic mobile cleanup test

- `apps/mobile/src/connection/environment-owned-data-cleanup.test.ts`: drives draft completion with the Effect test clock, stubs native triage storage, and awaits all clears before asserting completion.

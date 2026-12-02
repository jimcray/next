# 1448 Repository picker follow-ups

Review follow-ups to #1440 (next#394). The Cloud Workers task form keeps a repository the person
chose when the list later changes or can't be read, and sends it; Start waits while the list
reports GitHub not connected, revoked or without the App. A Replace question and a GitHub refusal
apply only to the repository they were about. The checkout's suggested check isn't used for
another repository. A checkout without a GitHub origin can run in the cloud on a chosen
repository, and `OWNER/REPO` can always be typed: in the picker's search, or in a text field when
Engine can't list repositories. The Next server refuses a Replace for a project with no
unconfirmed submission, and treats `repos_unsupported` like an Engine without `cloud repos`.

- `apps/web/src/i18n/translations/*.json` — the picker's new text in every language.
- `docs/user/workers.md` — typing a repository, checkouts without a GitHub origin, the check.

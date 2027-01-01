# Agent rules — cedwyn-projects (Projects SOP)

These rules apply to every agent that works on this repository. Only the owner can bypass them, by express instruction.

## Change rules

1. Make every change by pull request (PR). Do not merge, deploy or publish without owner approval.
2. If a pending PR covers the same repository and scope, update that PR. Never open a parallel PR. Never run a parallel preview deployment.
3. Present the Cloudflare preview link to the owner before any deploy. Do not merge or deploy without a preview shown to the owner first.
4. Update `CHANGELOG.md`, `README.md` and `agent.md` in the same PR. Create `agent.md` if it is missing.
5. After merge, make a proper re-release and raise the semantic version by +0.0.1 (update `.version` and `CHANGELOG.md`).
6. Auto-merge is allowed only after 4 hours with no activity. Any new activity resets the timer.
7. State the rollback path in each PR.

## Ownership

- The Project Office maintains this repository. Do not assign work to Tab.
- Muse is the messenger. The Muse Chats API is unpublished and has no endpoint. When it is published, adopt it and add a WebMCP manifest in the Muse Chats API space.

## Build and checks

- Production output is `projects/public/`. Do not edit `projects/public/` by hand unless the change is the content itself.
- Run `node projects/check.mjs` to check the Project Office site. The check writes generated files under `projects/public/`; stage only the files of the change.
- Cloudflare Pages project: `bucklerfamily-projects` (repo `unclehowell/cedwyn-projects`).

## Current state (draft PRs, unmerged)

- Draft PR #51: release metadata alignment (`.version` 0.1.3 -> 0.3.0, CHANGELOG `[0.3.0] - 2026-12-28`).
- Draft PR #52: `sync-central` owner change (Project Office, not Tab), `LICENSE`/`NOTICE` attribution, and this SOP.
- Preview blocker: Cloudflare Pages preview deployments are disabled for `bucklerfamily-projects` (`preview_deployments_disabled`). No preview URL exists until the owner enables preview deployments and rebuilds. There is no workaround.

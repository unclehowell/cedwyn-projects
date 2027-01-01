# Great House Farm · Project Office

The Project Office webapp for the Williams–Buckler family’s research into Great House Farm / Tŷ Mawr, Llandough-juxta-Penarth, its records, land and title history, and related family and public history.

This repository contains the Project Office interface, workstream plans, milestones, dependencies, risks and public-safe progress views.

**Systems of record:** HubSpot holds private tasks and correspondence follow-ups; Gmail holds original correspondence; the central evidence catalogue holds source-linked records; Hive coordinates agents and reviews; this app presents the programme. The Project Office is not a second task database or an evidence source.

The programme and its automation plan are set out in [MASTERPLAN.md](MASTERPLAN.md). All conclusions remain subject to the evidence and source references; disputed propositions are not presented as findings of a court.

## Change rules (Projects SOP)

- Make every change by pull request (PR). Do not merge, deploy or publish without owner approval.
- If a pending PR covers the same repository and scope, update that PR. Do not open a parallel PR. Do not run a parallel preview deployment.
- Present the Cloudflare preview link to the owner before any deploy.
- Update `CHANGELOG.md`, `README.md` and `agent.md` in the same PR.
- After merge, make a proper re-release and raise the semantic version by +0.0.1.
- Auto-merge is allowed only after 4 hours with no activity. Any activity resets the timer.
- State the rollback path in each PR.
- Do not assign work to Tab. The Project Office maintains this repository.

The owner can bypass these rules only by express instruction. See [agent.md](agent.md) for the agent rules.

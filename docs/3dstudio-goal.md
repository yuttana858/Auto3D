# Active goal: complete the 3Dstudio modeling program

Activated by the user on 2026-12-02: proceed through the approved milestones, report each milestone, preserve Auto3D guidelines and module isolation.

## Goal

Deliver the [advanced modeling plan](3dstudio-advanced-modeling-plan.md) through independently reviewed M0–M6 increments: profiles, patterns and assemblies, exact finishing, controlled curves/deformation, editable intro recipes and the approved freeform mesh scope. Keep UI and agents on the same bounded services, retain editable history/materials/labels, and validate each milestone before marking it complete.

Current preparation branch: `feat/3dstudio-profile-contracts`, [draft PR #182](https://github.com/yuttana858/Auto3D/pull/182), stacked on the timeline test-fixture repair in [draft PR #180](https://github.com/yuttana858/Auto3D/pull/180). PRs #178 and #179 are merged; main is `42b31587c8381a469f63901280c8f7977caae70e`. Current code versions: Auto3D 1.0.1 / 3Dstudio 0.1.0 / Primary Products 0.19.0 / Packaging 1.18.0 / Molded Pulp 0.4.0. The original planned runtime baseline was `4d99dd972dc49d52d325a5a132f13310b1761cff`; no measurements ran, so record the actual tested candidate when execution becomes available.

This repository record is the execution goal and handoff. It does not create a scheduled background process.

## Execution rules

- Continue authorized implementation in dependency order; use parallel work for independent tasks and kernel spikes.
- Keep geometry, graph validation, neutral UI and kernel execution inside `modules/3dstudio`. The host owns scene/account/selection/history/archive/remote transport; modules must not import one another's internals.
- Preserve other workstreams and existing edits. Stack related increments in the integration draft; inspect remote changes before updating it.
- Assign separate build/interface and performance reviewers at each milestone's design and implementation gates, following the [review protocol](3dstudio-milestone-reviews.md).
- Report each accepted milestone with its concrete user/agent outcome, versions, commit/PR, tests, measured performance, limitations and next milestone. Report blockers when found; never label missing evidence as passing.
- Use bounded synthetic fixtures and the owner's requested Modal CI workflow for validation. Keep draft PRs and do not dispatch or retry hosted GitHub Actions jobs. Focused local development checks may supplement the final runner evidence when execution is available. Do not increase spending limits or bypass required checks.
- Treat optional backend/tool choices as decisions within the approved plan. Record their evidence and chosen scope before implementation; do not silently drop milestone requirements.
- Maintain milestone records, the program status and release notes as work progresses.

## Milestone tracker

| Milestone | Status | Current evidence / next action |
| --- | --- | --- |
| M0 — preparation/baseline | Blocked: design reviews passed, runtime unavailable | [Resolved contracts](validation/3dstudio/m0-contracts.md) and [review record](validation/3dstudio/m0-review.md). Node/browser harnesses are prepared and source-approved for execution. Cloud startup failed with managed environment readiness timeout; no runtime baseline has run. A working execution environment is required. |
| M1 — profiles | Preparation source-reviewed; runtime pending | Internal source/frame schema and complexity helpers are prepared in draft PR #182, with 15 tests not yet run and no production integration. Full M1 still depends on M0 runtime baseline, topology validation, typed graph outputs, preview transactions, UI/MCP parity and measured acceptance. |
| M2 — patterns/reuse | Planned | Follows M1. |
| M3a — exact-kernel spike | Planned; can run in parallel | Compare explicit capabilities and measured prototypes. |
| M3b — exact finishing | Planned | Requires selected validated backend and M1 foundation. |
| M4a — bounded mesh deformers | Planned | Can follow M1 independently of exact CAD. |
| M4b — sweep/loft/constraints | Planned | Requires M3. |
| M5 — editable intro | Planned | Follows M2; enrich with M3/M4. |
| M6a — cage/freeform editing | Planned | Requires history/reference foundation and cage design review. |
| M6b — advanced freeform scope | Planned | Separate sculpt/remesh/SDF/backend decision and review; retain recoverable source geometry. |

## Current review assignments

- Build/interface review: `/root/studio_interface_review`.
- Performance review: `/root/studio_performance_review`.
- Implementation/integration: primary agent; assign additional bounded implementation tasks as the workspace becomes available.

These names identify current tasks. Resume or reassign the roles at later milestones; completed agents are not permanent monitors.

## Handoff

Read this goal, the plan, review protocol and current repository instructions before continuing. Verify PR/main heads and workspace changes. Start with the earliest incomplete dependency; do not repeat completed work or treat documentation review as a runtime acceptance. Update this record after each milestone or material blocker.

## Current blocker

The selected Cloud environment failed to start: `exec-server connection attempt failed: environment unavailable: managed environment readiness timed out`. The client also reported failure to query executor configuration capabilities. The startup wait completed with failure; this is not a test failure. Available environment tools can change configuration but do not expose a restart action. Resume execution after the user restarts or selects a working environment; verify its identity, inspect/preserve workspace edits and check out the current draft head before running the prepared harnesses. No hosted Actions retry or configuration/credential change was attempted as a substitute.

## Continuation: Modal CI and independent profile preparation

The owner requested Modal CI for continued validation on 2026-12-02. At the reviewed remote state (`main` `42b31587`, PR #180 `27d10ae1`, PR #181 `82ef6544`), `docs/actions-cost-control.md` still has blob `b9e0969371e31798bab7cf7cd813632ae8ac1a40`, last changed on November 30, and no Modal instructions. Its current hosted `ubuntu-latest` workflow is not a Modal runner. The related CAD conversion/deployment workers are not a substitute. The updated workflow location is pending; do not claim a Modal run or green validation until the exact runner and candidate results are available.

The prior environment startup failure remains recorded above. The latest environment status still reports `starting`; readiness has not been established and no local command or benchmark has executed. The fixture repair in PR #180 addresses the separately confirmed GitHub test failure (`this.Status is not a function`) without changing production code or visibility assertions.

While execution is pending, the independent reviewers approved a bounded M1 preparation slice: an internal source/frame schema reader and complexity estimates, with no production graph, kernel, module entry point, UI, commands or archive integration. Schema-valid source data is not topology-certified or eligible for modeling on that basis alone. This preparation does not complete M0 or M1, replace the required geometry/interaction tests, or authorize claiming unmeasured performance.

The internal profile preparation in PR #182 passed independent interface and performance source reviews at `1bf37374525e574796a18fd2b4c8cca0f1ffb339`, after correcting rejected-array descriptor allocation. See [its scope and evidence](validation/3dstudio/m1-profile-contracts.md). All 15 focused tests and runtime/performance acceptance remain unexecuted; the next action is to locate the published Modal runner instructions and validate the exact draft head.

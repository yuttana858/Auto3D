# M0 review: preparation and baseline

Status: **design reviewed; runtime execution blocked by environment startup failure** (2026-12-02).
Goal: [3Dstudio execution program](../../3dstudio-goal.md).
Runtime comparison baseline: `4d99dd972dc49d52d325a5a132f13310b1761cff`.
Versions: Auto3D 1.0.0 / 3Dstudio 0.1.0 / Primary Products 0.19.0 / Packaging 1.18.0 / Molded Pulp 0.4.0.

## Scope and assignments

Implementation/integration: primary agent; Node harness: `/root/studio_m0_harness`; browser harness: `/root/studio_m0_browser_harness`.
Independent build/interface reviewer: `/root/studio_interface_review`.
Independent performance reviewer: `/root/studio_performance_review`.

M0 prepares versioned contracts, deterministic fixtures and reproducible current-behavior measurements. No profile modeling capability is claimed by the harnesses.

## Design review findings and resolution

| Finding | Resolution / evidence |
| --- | --- |
| Current live fields commit after a 250 ms debounce; this is not provisional preview. | [M1 contract](m0-contracts.md) defines a separate revision-bound transaction, no preview history mutation, one completion/Undo and explicit cancellation. |
| Graph/root/tip/adapter assume solids. | Typed v2 profile/solid edges, exhaustive remapping, separate editing cursor and explicit standalone line-profile source. |
| Palette preservation recognizes primitive nodes only. | Shared material-owner descriptor will cover primitives and solid profile features, including archive/remap/inactive roles. |
| Current selection context is not a revision/idempotency contract. | Monotonic document mutation epoch, captured revision, operation-scoped cancel, bounded completion ledger and inspect-before-retry rules. |
| Generic face selection is not durable. | M1 limits selection to authored objects/features/profiles/entities; no triangle-index face references. |
| Profile export and copied placement were ambiguous. | Object-local frame composed once, source-aligned derived solid, atomic source visibility/Undo, explicit vector output and unsupported mixed/triangle export rejection. |

Build/interface design verdict: **pass**, reviewed at `5362fc64954468398281d9c1484abf7fa734bcbb`. This is source/design evidence, not an exercised UI, archive or export test.

Performance design verdict: **approved with required execution checks**, based on the reviewed plan/current source. Node harness source at `5456e19c9ce7cdb0267fde6df70f8c7f29aba394` was approved for execution; `e9e1e7ce6b312bb2aa738d09ff6c4e4d47362ff0` incorporates the process-lifetime timing explanation and preserves failure reports. Source/helper checks used tool JavaScript, not Node/WASM benchmarks.

Browser harness source at `ee63a113f38f5b21983517fd39f761da6b5d71dc` passed both independent reviews for execution. Corrections include actual loaded bundle/worker/WASM identity, separate initialization and warm timing, correct median, Enter-flushed versus natural-debounce input samples, rendered bounds/object identity after edits/reopen, actual camera movement, and viewport CPU submissions distinct from RAF cadence. No browser run is claimed.

## Current-source performance facts

- WASM initialization is cached within a JS realm; the evaluated graph cache is per evaluation, not persistent across edits.
- Idle workers can be reused. Replacing/cancelling active work terminates the worker, so the next evaluation can incur initialization again.
- Existing fake-worker tests do not prove real WASM interruption or immediate memory reclamation.
- Existing browser regression uses SwiftShader and 80 ms polling; those durations cannot establish 50–150 ms interaction targets.
- Current live-edit queue bounds geometry execution but retains a waiter per queued update; burst bookkeeping needs measurement.
- Schema limits and post-construction native triangle-budget checks are different failure classes.

## Planned execution and evidence

1. Verify checkout/commit, preserve unrelated edits, install locked dependencies only when needed, and record environment/runtime versions.
2. Run focused existing Studio tests, then Node harness smoke:
   `node tools/bench/3dstudio-node.mjs --smoke --fixtures box-small,box-boolean-subtract --out work/3dstudio/m0-node-smoke.json`.
3. Run the declared Node standard baseline; run extended candidates separately and retain failures/raw samples. Inspect geometry correctness and source/fixture hashes before interpreting timings.
4. Build production assets and run the existing Studio functional browser flow plus the separate M0 browser harness on a free configured local port. Preserve its explicit rendering/backend limitations.
5. Compare real worker idle/warm versus cancel/reinitialize paths, full-app commit/render observations, lazy-loading, bounded pressure, history/archive and resource windows.
6. Have both reviewers inspect executed evidence against the exact candidate. Device-specific performance budgets remain unadopted until supported by measurements.

Main `c666c701241051cb5ce4bff517fe340097e9afa0` was synchronized into the stack after its documentation-only local-first CI update. The production runtime sources remain equivalent to the stated `4d99dd9` comparison baseline.

Suggested reduced browser smoke after the production build and local server are ready:

```sh
STUDIO_BENCH_SAMPLES=3 STUDIO_BENCH_COLD=1 STUDIO_BENCH_WARMUPS=1 STUDIO_BENCH_STRESS=2 STUDIO_BENCH_FRAME_WINDOW_MS=1000 AUTO3D_TEST_URL=http://127.0.0.1:3000/website/index.html node test/browser/3dstudio-performance.mjs
```

Use the actual free local port chosen for the server. Reduced counts verify the harness but do not establish a benchmark. Default browser counts are five cold runs, five warmups, thirty measured samples and fifty stress cycles.

Required raw records and summaries are pending. The Cloud environment startup wait failed with `exec-server connection attempt failed: environment unavailable: managed environment readiness timed out`; no runtime result, baseline percentile, cancellation/memory verdict or physical-device performance has been produced. Do not mark M0 complete or M1 accepted from this record.

PR #178 was merged externally on 2026-12-02 at `43544598a6edb3e8c36d0095b838a2ecdd9c05a6`, before the final browser harness commit. The remaining harness and evidence updates continue on `feat/3dstudio-m0-baseline`. This repository merge is not a runtime acceptance or measured M0 pass.

Recovery requirement: restart or select a working Cloud environment through the client, then inspect the workspace and run the prepared smoke/baseline sequence. The toolset has no environment restart action. No source-code defect, benchmark result or dependency/network cause can be inferred from the executor readiness failure.

# 3Dstudio milestone review protocol

Status: planning and review procedure, added 2026-12-02. This file defines future implementation gates; it does not certify a runtime build or measured performance. See [the build plan](3dstudio-advanced-modeling-plan.md#milestones-goals-and-exit-evidence) for goals, milestone IDs, dependencies and user outcomes.

## Roles and review cadence

For each M0–M6 milestone, assign an implementation owner, a separate **Build and Interface Review Agent**, and a separate **Performance Review Agent**. Record the actual agents/reviewers in the milestone evidence. Reinvoke these roles at future milestones; today's completed agent tasks do not run unattended later.

| Gate | Build and interface reviewer | Performance reviewer | Required result |
| --- | --- | --- | --- |
| **Design, before implementation** | Review the task, module ownership, UI states, layouts, input semantics, accessible alternatives, history/source/material transitions, command discovery/schemas and acceptance cases. | Review fixture complexity, instrumentation, loading/execution strategy, main-thread work, cancellation, limits and proposed budgets. | Findings resolved or explicitly scoped out; design verdict recorded. An implementation verdict remains pending. |
| **Vertical slice, during development** | Exercise one complete user task and its command equivalent, including failure recovery and save/reopen, before multiplying controls. | Measure the riskiest interaction/prototype early and flag architecture or resource problems before they spread. | Focused feedback and fixes. This is not a substitute for the final gate. |
| **Implementation, candidate commit** | Inspect and exercise supported workflows, geometry/history/persistence and generated command contracts on the exact candidate. Review boundary tests and user-visible changes. | Review raw evidence, reproduce material regressions, check correctness-preserving performance, resource cleanup, cancellation and cost. | Independent verdicts: `pass`, `changes required`, or `pending evidence`, with scope and commit. |
| **Fix verification and milestone exit** | Rerun affected task/parity/accessibility cases and verify blocking findings are closed. | Rerun affected measurements; retain valid evidence for demonstrably unchanged paths. | Milestone complete only when both required reviews pass and acceptance evidence is complete. Release/merge/deployment remain separate statuses. |

These are internal engineering gates, not repeated permission requests to the user. For separately delivered M3a/M3b, M4a/M4b and M6a/M6b work, apply the same process to each slice. Record the parent milestone as incomplete until its agreed scope passes, or explicitly revise the scope before claiming completion.

An unavailable environment, unexecuted test or unsupported measurement is **pending evidence**, never a pass. Do not substitute a source review, static screenshot or author assertion for an exercised interaction or benchmark. Record human usability sessions separately from agent walkthroughs.

## Build and interface acceptance

The reviewer uses the per-milestone task matrix in the plan and checks the following shared contract:

1. A task can be discovered from the appropriate Studio context. Visible selection mode, compatible targets, units, provisional geometry and retained history are understandable.
2. New actions have stable registry commands with strict bounded inputs, examples, units, mutation declarations and structured outputs. Generated website/MCP catalogs agree. A command that opens a dialog reports interaction required rather than import/generation success.
3. UI and agent use shared services. Compare canonical parameters, semantic references, graph meaning, measured geometry and materials/labels; normalize generated IDs/timestamps and do not require incidental triangle ordering to match.
4. Agents discover returned IDs and semantic targets; they do not need DOM selectors, screenshot coordinates, guessed face indices or arbitrary code.
5. Async results distinguish pending, complete, failed, cancelled and stale states. Preview/commit use captured revisions; duplicate idempotent commits cannot add duplicate features. A lost response leads to status inspection, not a blind second write.
6. Invalid/intermediate text stays editable. Enter or gesture completion changes the same selected object once; Escape cancels its active preview. Typing must not invoke Delete or scene shortcuts. Blur, close and selection changes have documented, tested behavior.
7. Invalid fields/units/representations, excessive requests and read-only mutations leave the committed scene intact. Account/document/selection changes invalidate captured work.
8. Essential numeric/history/selection workflows have a keyboard path; focus is visible and restored appropriately. Touch interactions have reachable alternatives to precise dragging. Check dark/light backgrounds, non-color cues, zoom/narrow layouts and reduced-motion settings.
9. Earlier edits, Undo/Redo, suppression, rollback/resume, duplicates and save/reopen preserve the promised authoring intent. Unresolved references trigger explicit recovery; materials and labels are not silently dropped.
10. Copies, linked sources, exact bodies, meshes, cage output, presentation effects and explicit bakes are distinguished where the user must make a decision. Unsupported combinations have actionable explanations.

Use annotated screenshots or short captures to document states, alongside command transcripts and geometry/persistence tests. Visual similarity alone does not prove the operation worked.

## Performance baseline and measurement

### M0 calibration

Record exact application/module/kernel commits and versions; device model, CPU/GPU/RAM, OS/browser, viewport/DPR, rendering quality and network conditions. Select a typical integrated-GPU laptop and a lower-powered touch-device cohort; identify which browsers/devices the milestone will support. Emulation supplements physical-device evidence and must be labeled as such.

Create versioned, bounded synthetic fixtures with IDs and hashes. Include small, standard, near-limit and deliberately over-limit cases; record graph nodes/bytes, contours/samples, objects, triangles, textures and input/output bytes. Keep fixture generation deterministic. Reject known input-limit violations before dispatch or expensive allocation. Estimate output growth early where possible; enforce hard resource/output caps during bounded evaluation and discard oversized results before scene commit. Boolean, loft and similar output complexity may not be knowable before kernel execution. Existing Studio limits remain in force unless an explicit reviewed change replaces them.

Measure the current primitive/Boolean, selection, cancellation and save/reopen paths. For new operations with no historical baseline, measure a representative prototype in its design/spike stage and adopt an absolute budget before its final implementation gate. Never invent a comparison result for an operation that did not exist.

The performance reviewer and implementation owner adopt budgets from measured evidence and the required product experience. Keep the original target, any changed value, rationale, mitigation and supported scope in the record; do not loosen a gate after a failure without documenting the decision.

### Proposed initial targets

All values below are **unmeasured starting targets**. M0 or the relevant operation spike must calibrate them on named fixtures/devices before they become acceptance thresholds.

| Metric | Proposed target and scope |
| --- | --- |
| Local input, busy and cancellation acknowledgement | p95 at or below 100 ms on the standard fixture. Cancellation acknowledgement is distinct from worker/job termination and resource release; measure and budget those separately. |
| Simple warmed geometry preview | p95 at or below 150 ms from the latest accepted edit request to its visible valid preview. Include coalescing/debounce delay. |
| Ordinary bounded local commit | p95 at or below 2 seconds from commit request to the visible completed result. |
| Standard desktop scene interaction | p95 frame interval at or below 33.3 ms while navigating/editing the fixed scene. Record long stalls separately. |
| Standard-fixture selection/picking | p95 at or below 50 ms from selection input to visible feedback. |
| Long or near-limit operations | Responsive status/cancel, bounded queues and explicit time/resource limits; separate budgets for exact/remote work and export. |
| Resource stability | No unexplained sustained growth after equivalent cleanup cycles; declared ceilings for history, caches, geometry and concurrent workers. |

Lower-powered devices need explicit supported complexity/quality and their own budgets; do not mix them with desktop results or silently reduce authored/exported geometry. Display LOD can differ only when declared and verified. Operation timeout limits are safety bounds, not acceptable everyday interaction latency.

### Reproducible local protocol

- **Cold:** five fresh browser/worker runs; record each sample, median and maximum. Distinguish an empty HTTP cache, cached download with fresh WASM initialization, and server cold start.
- **Warm:** five warm-up operations, then at least 30 measured standard-workload operations across three batches. Record median, nearest-rank p95, maximum and failures, preserving raw samples. Expensive/near-limit cases may use a smaller predeclared count with rationale; show individual samples and do not present a small sample as a reliable tail-latency estimate.
- **Timing boundaries:** instrument input acknowledgement, latest-edit-to-preview, commit-to-visible-completion, worker/kernel compute, topology mapping, tessellation, scene/GPU upload, save/reopen and export separately. Include debounce and queue delay in user-facing timings. Kernel speed alone is insufficient.
- **Interaction:** record frame intervals and main-thread long tasks while geometry work is running. Confirm navigation, focus, progress and cancellation remain responsive.
- **Stress:** use a bounded, repeatable edit/Undo/cancel/reopen sequence at milestone exit, with enough cycles to compare several stabilized windows. Declare its length and live Undo/history retention. Repeat export when changed. Track workers, geometry/material/texture resources and cache entries.
- **Memory:** distinguish JS heap, WASM capacity/live allocations and GPU resource counts; use byte estimates only when identified as estimates. A retained WASM high-water mark alone is not a leak. Record unavailable instrumentation as unavailable, never zero.
- **Agent pressure:** exercise rapid updates, duplicate commits, cancellation and stale/lost-response retries. Check bounded coalescing/queues, idempotent mutation and shared resource limits. Measure direct shared-service and full bridge round trips separately when both are available.
- **Remote work:** separately record upload, queue/cold start, native execution, result transfer, host insertion, cancellation acknowledgement and actual job termination. Do not subtract network or queue delay from the end-to-end experience.
- **Comparison:** use the same device, fixture, settings and measurement method for baseline/candidate. Investigate confirmed changes outside the observed noise envelope; preserve paired samples. Never average cold/warm runs or different hardware into one result.
- **Correctness:** verify dimensions, topology, materials/labels, history and export fidelity alongside speed. A faster approximation or unfinished result does not pass the original task.

### Milestone workloads and evidence

| Milestone | Required workloads | Measurements that decide readiness |
| --- | --- | --- |
| **M0** | Current primitives/Booleans, selection, cancellation, save/reopen; unloaded versus opened Studio | Baseline, fixture/harness versions, lazy-loading and initial memory; adopted device/complexity budgets. |
| **M1** | Profile with holes, bottle/shaft revolve, bounded SVG, downstream Boolean; repeated edits | First worker load, input/preview/commit latency, parsing/contour growth, latest-preview cancellation, draft persistence and reopen resources. |
| **M2** | Motor with 8, 32 and near-limit repetitions; supported closed product copy with materials/labels; duplicate/edit/Undo | Graph/mesh/archive growth, incremental rebuild/cache behavior, picking/navigation, output limits and source isolation. Adapt counts to declared limits rather than raising limits to fit a fixture. |
| **M3** | Hollow bottle, rounded housing, thin cap and imported STEP; thin wall/invalid radius/failed offset | Cold/warm kernel behavior, topology mapping/tessellation, native/queue/transfer splits, failure cleanup, cancellation, memory ceilings and exact STEP round trips. |
| **M4a** | Coarse-box bend and bounded refined bend/twist/taper | Sampling/refinement growth, warp cost, CPU/GPU/export agreement and interactive input/limit behavior. |
| **M4b** | Swept handle, multi-section loft, constrained sketch dragging | Path/section/sample limits, solver/meshing latency, invalid/self-intersecting cases and responsive navigation. |
| **M5** | Fixed motor/pulp/carton recipe; 44-second timeline; arbitrary seek order; fixed 1080p/30 fps export | Frame pacing, seek and precompute cost, export throughput/peak memory/cancel, deterministic sampled results. Export may be slower than real time; report the actual rate. |
| **M6a** | Low/medium/near-limit cages, face edits, soft selection, symmetry and subdivision levels | Picking/edit latency, subdivision growth, cache/worker/CPU/GPU stability and preview-versus-export fidelity. |
| **M6b** | Bounded remesh/SDF/sculpt candidates and optional Blender recipe | Separate topology/memory/voxel limits, explicit bake recoverability, end-to-end remote timing and actual compute/transfer cost if used. |

At every stage, measure module closed/open costs so new lazy features do not burden ordinary viewer startup. Verify cancelled results cannot enter the scene or history and repeated failures recover without stale state.

## Exit decisions, findings and cost

**Blocking findings:** incorrect geometry or units; wrong-object/stale mutation; data loss; broken history/persistence; missing essential user/agent access; crashes/hangs; unbounded resource growth; exceeded declared limits; missing mandatory evidence; or a reproducible breach of an adopted budget without a validated, explicitly bounded alternative. Repair these before acceptance.

Smaller usability polish or optional instrumentation gaps may be deferred with an owner, milestone/issue reference, impact and acceptance condition. Required paths cannot be relabeled optional just to pass review. Each reviewer returns its own verdict; the implementation owner records the combined milestone status and evidence.

Record any accepted bounded fallback, such as a documented device-specific preview limit, and test its error/quality behavior. Reviewer decisions are scoped to exact commits. After fixes, rerun affected cases and inspect the delta; reuse prior evidence only when its code, fixtures and environment remain applicable.

Keep development in draft PRs and run focused checks/benchmarks locally. Run the full local/release checks required by repository policy when the integration batch is ready. Do not dispatch repeated Actions jobs for planning or review, treat skipped/quota-failed checks as passing, or duplicate the isolated MCP workflow unnecessarily. Establish exact-CAD correctness locally before any bounded hosted canary; record actual compute/transfer/storage use when remote measurement is authorized and needed.

## Evidence record template

Create records under `docs/validation/3dstudio/` when implementation starts, for example `m1-review.md` and `m1-performance.md`. These are future record paths, not completed reports.

```text
Milestone / sub-milestone / scope / linked goals:
Status: planned | design reviewed | implementing | in review | blocked | complete
Candidate commit / comparison baseline / PR:
Implementation owner:
Build and interface reviewer:
Performance reviewer:
App / module / backend versions:

Design review:
  Task/state/layout and command-contract artifacts:
  Architecture and module-boundary findings:
  Fixture/harness/budget version:
  Reviewer verdicts / dates / open findings:

Implementation review:
  User task and command transcript:
  Canonical outcome / geometry / UI-MCP parity comparison:
  Keyboard / touch / accessibility / viewport evidence:
  Invalid / busy / cancel / stale / read-only evidence:
  History / persistence / materials / labels / export results:
  Executed commands / raw results / screenshots or captures:
  Source-only review versus exercised checks:
  Human usability feedback versus agent walkthrough:

Performance:
  Device / OS / browser / viewport / DPR / quality:
  Fixture IDs / hashes / complexity:
  Cold / warm / cache / network conditions:
  Sample counts / raw sample artifact:
  Median / p95 where meaningful / maximum / failures:
  Input / preview / commit / scene upload / save / reopen / export:
  Remote upload / queue / native / transfer / insertion, if applicable:
  Cancellation acknowledgement / termination / resource cleanup:
  Memory/resource windows / history retention / limits:
  Budget comparison / regressions / costs if measured:
  Unavailable metrics / unexecuted cases / limitations:

Findings:
  ID / severity / affected task / evidence / owner / fix or deferral
  Retest commit / affected checks / result

Independent final verdicts:
  Build and interface: pass | changes required | pending evidence
  Performance: pass | changes required | pending evidence
Milestone decision / remaining scope:
Release status separately: not released | candidate | released
```

## Initial planning review — 2026-12-02

Input: PR #178 at `d94ee9d4ed1ce9033021751a6d6c0e4afd23e598`.

- **Build/interface reviewer:** `/root/studio_interface_review`. Reviewed source/document architecture and proposed user/agent flow. No architecture blocker found; requested stable M0–M6 goals, independent design/candidate gates, full state/keyboard behavior, canonical outcome parity and honest evidence labels.
- **Performance reviewer:** `/root/studio_performance_review`. Reviewed the plan and measurement design. Requested M0 fixture/device calibration, per-milestone workloads, separate end-to-end timing, cancellation/resource stress and reproducible evidence instead of unsupported latency claims.
- **Resolution:** incorporated those requirements in the build plan and this protocol. Persisted the two-role requirement in repository guidance so future milestone work invokes reviewers.
- **Limits:** no new UI build was exercised, no benchmark ran, no human usability session occurred, and no runtime milestone is accepted by this record. The reviewers' completed tasks are planning reviews only; implementation verdicts remain pending.

Follow-up planning review used commit `fc5c28dbb355f095ad8cc7d1537732d224411222`. The build/interface reviewer approved the goals, UI/UX process and gates with no further findings. The performance reviewer approved the measurement design subject to distinguishing input-limit preflight from output-growth enforcement; that clarification is incorporated above. These verdicts cover documentation only and leave runtime acceptance pending.

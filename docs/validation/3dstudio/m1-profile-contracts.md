# M1 preparation: bounded profile source contracts

Status: **source-reviewed preparation; runtime unexecuted** (2026-12-02).
This internal preparation does not complete M0 or M1 and does not enable a user or agent modeling action.

## Scope and ownership

`modules/3dstudio/src/profile.js` is a pure, self-contained source/frame reader and complexity estimator. It is deliberately not imported by the module's public `index.js`, the current definition reader, kernel, panel, host adapters or command catalogs. Application/module versions and the public API/graph schema remain unchanged. The separate internal profile DTO has `schemaVersion: 1`; that is not the planned public graph v2 migration.

The source DTO has canonical `units: 'mm'`, `samplingToleranceMm` (default 0.01, range 0.001–0.1) and an ordered `contours` array. Each contour keeps its authored ID and a nullable `parentId`:

- Rectangle: `kind: 'rectangle'`, `centerMm` (default [0, 0]), `widthMm`, `heightMm`.
- Circle: `kind: 'circle'`, `centerMm` (default [0, 0]), `diameterMm`.
- Polygon: `kind: 'polygon'`, ordered `vertices: [{ id, pointMm: [u, v] }]`.

Contour IDs are unique among contours. Polygon vertex IDs are unique across every polygon contour in a source. These are separate typed namespaces, so a vertex ID may equal a contour ID. Collection source IDs are a third namespace. IDs are 1–64 ASCII characters, starting with a letter and otherwise containing letters, digits, underscore or hyphen. No edge IDs are promised.

Explicit frames contain `originMm`, `uAxis` and `vAxis`. Top uses U +X and V −Z; Front uses U +X and V +Y. The right-handed normal is U × V. Validation preserves accepted axes without renormalizing them. Origins are bounded by the existing 1,000,000 mm position extent; unit length and orthogonality use dimensionless 1e-8 tolerance, separate from profile sampling tolerance.

## Internal functions

| Function | Result and limits of the claim |
| --- | --- |
| `ValidateStudioProfileSourceSchema(input)` | Detached canonical source with strict fields, bounded finite values, preserved IDs/order and valid parent references. This proves schema validity only. |
| `ValidateStudioProfileFrame(input)` | Detached explicit frame with bounded origin and orthonormal U/V axes; no silent scale/shear repair. |
| `EstimateStudioProfileComplexity(input)` | Authored vertex/contour counts, conservative estimated sample count, analytic local 2D bounds and validated canonical UTF-8 JSON bytes. It allocates no sampled contours. |
| `EstimateStudioProfileCollectionComplexity(entries)` | Aggregate counts/bytes for unique `{ id, source }` entries, including retained/inactive sources when a future graph caller supplies them. Duplicate IDs reject; equal contents under different IDs count separately. |

Unknown fields, accessors, symbols, sparse/decorated arrays, unsupported object prototypes, nonfinite values, missing required fields and invalid IDs reject. Readers use data descriptors so they do not invoke ordinary input getters. Outputs own their data and do not mutate inputs. As with other JavaScript validators, this is a data contract, not an isolation boundary for executing arbitrary Proxy traps; future external transport must bound serialized input before parsing it.

Parent existence/cycle checks express hierarchy intent only. A bowtie, repeated/coincident vertices, a touching contour or a child outside its parent can be schema-valid. There is no topology/solid-eligibility result, no winding correction, no point reordering/deletion and no geometric containment/intersection check. **Future modeling evaluation and commit must pass a separate topology gate.** This preparatory reader must not be substituted for that gate.

## Proposed resource guardrails

These are conservative design limits, not measured performance thresholds.

| Scope | Bound |
| --- | --- |
| One source | 1–16 contours; at most 4,096 authored polygon vertices and 4,096 estimated sampled points |
| Source coordinates/bounds | Absolute local U/V coordinates at most 10,000 mm; total local U/V span at most 10,000 mm |
| Parametric dimensions | 0.1–10,000 mm; analytic extrema must fit the source bounds |
| Source bytes | At most 256 KiB of canonical validated UTF-8 JSON |
| Source collection | At most 64 unique sources, 16,384 estimated samples and 256 KiB summed source bytes |

A rectangle estimates four samples; a polygon counts its authored vertices. Circle counts invert the sagitta tolerance, round upward to multiples of four with a minimum of eight, and account for cardinal extrema. Counts are rejected before any sampled-point array is generated; this slice performs no sampling. Tolerance greater than or equal to a small circle's radius is handled explicitly.

Traversal is linear in bounded authored data and serialized bytes; parent traversal is linear in contours. There are no pairwise segment tests, kernel/renderer imports or new dependencies. The later graph integration must still enforce its full serialized-definition byte limit and provide every unique retained profile to aggregate accounting; these estimates do not enforce future solid output/triangle budgets.

## Review and validation

Design reviews: `/root/studio_interface_review` and `/root/studio_performance_review` approved this internal preparation scope before implementation, including separate schema/topology contracts and aggregate expansion limits. Both independent source reviews passed at `1bf37374525e574796a18fd2b4c8cca0f1ffb339` in [draft PR #182](https://github.com/yuttana858/Auto3D/pull/182), stacked on repair PR #180. The performance review found an avoidable descriptor allocation for decorated arrays; the candidate now rejects invalid keys before reading only expected index descriptors. The interface reviewer verified the correction and adversarial fixtures. These verdicts approve execution preparation only; implementation acceptance still requires runtime evidence.

Meaningful tests are prepared in `modules/3dstudio/test/profile.test.js` for:

- The 80 × 60 mm rectangle and diameter-20 hole intent, canonical defaults, stable IDs/order, detached data and deterministic bytes.
- Exact and one-over limits for contours, authored/estimated points, source bytes, collection size and summed bytes.
- Compact diameter-6,000 circles at 0.001 mm tolerance: four sources estimate 15,392 points; a fifth exceeds the aggregate cap.
- Sparse/accessor/unknown/nonfinite data, parent errors, separate ID namespaces and frame rejection without normalization.
- Schema-valid invalid topology that remains explicitly unapproved for modeling.

Planned targeted command once the authorized execution environment is available:

```sh
npx mocha modules/3dstudio/test/profile.test.js
```

Then run affected module/application checks through the owner's Modal CI workflow at the exact candidate commit. No test, lint, browser interaction, timing measurement or Modal job has executed for this candidate. The current published Actions cost-control document still lacks the reported Modal invocation; no GitHub Actions dispatch/retry substitutes for it.

Later measured evidence must cover small, near-limit and over-limit source/collection validation times, the existing M0 baseline, full topology normalization, graph v2 migration, kernel extrusion/revolution, host preview/history/persistence and UI/MCP parity. The first public profile release remains gated by those integration requirements and both independent final reviews.

# 3Dstudio advanced modeling: research and implementation plan

Research date: 2026-12-02. Status: proposed work; this document adds no runtime capability or dependency.

Baseline inspected: Auto3D main `4d99dd972dc49d52d325a5a132f13310b1761cff` (merged #174): Auto3D 1.0.0 / 3Dstudio 0.1.0 / Primary Products 0.19.0 / Packaging 1.18.0 / Molded Pulp 0.4.0. Upstream documentation and source were reviewed; comparative performance, browser compatibility and new kernel operations were not benchmarked.

## Recommendation

Extend the existing 3Dstudio module in three coordinated tracks:

1. **Dimensioned modeling:** editable profiles, extrude/revolve, patterns, then exact CAD shell, fillet/chamfer, sweep and loft.
2. **Freeform modeling:** controlled bend/twist/taper, then an editable polygon cage with subdivision; sculpting and implicit shapes follow only after reliable history and surface mapping.
3. **Presentation:** reusable assemblies plus deterministic exploded views, cutaways, material reveals and selected parameter animation through Auto3D's existing Animation module.

Keep Three.js for display and Manifold for committed mesh solids. Introduce a narrow exact-CAD backend contract rather than replacing the current modeler. Evaluate an OCCT worker against the existing native companion platform before choosing where each exact operation runs. Every user operation must use the same typed service and persistent feature definition as its agent command.

**First build batch:** semantic selection and preview transactions, a versioned profile node, rectangle/circle/polyline profiles, bounded SVG contour import, extrusion and revolution, editable dimensions, and full UI/MCP/save/Undo coverage. It can use the already pinned Manifold engine. Run the exact-CAD feasibility spike alongside this work without making initial profile tools depend on it.

This supersedes the unimplemented architecture in [the November primitive research](primitive-solid-editing-research.md), especially its proposed separate `modules/solid-modeling`. The delivered solid module is `modules/3dstudio`; keep it compartmentalized.

## What is already available

| Area | Verified current behavior | Implication |
| --- | --- | --- |
| 3Dstudio | Seven primitives; local dimensions/transforms/materials; union/subtract/intersect; primitive/transform/Boolean DAG; edit earlier steps; rollback/resume and suppression | Extend the graph and worker. Do not rebuild the primitive foundation. |
| History | Boolean results embed copies of operand graphs; separate original objects are retained, hidden by default | Later edits to an original object do not propagate into a previous result. Linked sources would be a new explicit feature. |
| Geometry | Manifold 3.5.5 in a lazy bounded worker; neutral mesh buffers and per-triangle source-primitive/material provenance | Extrude/revolve and several deformation helpers exist upstream but are not authored tools in the app. |
| Scope | Only 3Dstudio-authored objects are accepted as Boolean operands | Primary Products, Packaging and imported objects need a deliberate source adapter. |
| Persistence | Strict schema v1; 64 nodes / 256 KiB; 200k input, 500k result, 1M evaluated triangle budgets; 15-second browser evaluation deadline | Add migrations and operation-specific limits before admitting new node kinds. Do not relax limits indiscriminately. |
| CAD | Local OCCT importer produces meshes. Primary Products has exact can STEP with named label regions. Molded Pulp has specialized B-spline/loft/surface/STEP code | Existing exact work is useful, but it is not a general Studio CAD editor. |
| Animation | Shared timeline, camera/transforms, clips, visibility, arrays, packaging presentation and frame-accurate export | Add presentation tracks here; avoid another clock inside Studio. |

Source entry points: [module README](../modules/3dstudio/README.md), [definition](../modules/3dstudio/src/definition.js), [kernel](../modules/3dstudio/src/kernel.js), [workspace](../source/website/studioworkspace.js), [archive](../source/website/sessionarchive.js), [can STEP](../modules/primary-products/src/productstep.js), [pulp NURBS](molded-pulp-nurbs.md), [timeline](../source/website/sessiontimeline.js).

The companion [Cloud-3D-Studio](https://github.com/yuttana858/Cloud-3D-Studio) main `4b42ae8f70da7268cc85f886243f1c3bd448b66c` / 0.6.0 includes [local exact shell thickening](https://github.com/yuttana858/Cloud-3D-Studio/blob/4b42ae8f70da7268cc85f886243f1c3bd448b66c/docs/pulp-thicken.md). Its hosted gateway currently dispatches CAD conversion/diagnostic work, not a general sketch/extrude/fillet/thicken API. Reusing its OCCT installation and job infrastructure still requires a separately versioned modeling protocol, capability reporting, authorization and cancellation. Repository inspection does not establish which companion revision is deployed.

## Tools users and agents should gain

| Tool group | Concrete controls | Example in Auto3D | Priority |
| --- | --- | --- | --- |
| Selection and construction | Object/face/edge/vertex/sketch modes; hover highlight; construction planes; grid/axis/point snapping; dimension handles | Pick a shaft end, set a plane and position a mounting hole numerically | Foundation; expose modes only when their representation supports them |
| Profile modeling | Lines, arcs, circles, rounded rectangles, editable polylines; closed contours with holes; extrude, revolve, taper | Custom bottle silhouette, motor shaft, flange, cap, embossed logo | First |
| Repeated features | Mirror, linear/radial patterns; count, spacing, axis and source feature | Cooling fins, mounting holes, cap grip ribs | Early |
| Solid finishing | Fillet, chamfer, shell, wall thickness, face offset, split/trim; later face push/pull | Rounded motor housing, hollow cap, tray wall, recessed control panel | After exact-kernel and reference gates |
| Curves and surfaces | Path sweep, section loft, guide curves, continuity controls; then surface patch/sew/thicken | Curved handle, hose, tapered shoulder, ergonomic housing | After basic exact solids |
| Deformation | Bend, twist, taper, stretch and lattice; bounds, falloff, local frame | Flexible sleeve, twisted display stand, curved product grip | Bounded mesh modifiers first |
| Polygon editing | Face extrude/inset, edge loops, bevel, bridge, dissolve, merge; soft selection | Custom enclosure or irregular product concept | After editable cage and topology model |
| Smooth forms | Subdivision level, creases, symmetry; later sculpt brushes and remesh | Organic bottle grip, cosmetic package, soft protective form | Later |
| Surface detail | Text/SVG relief, engraving, geometry pattern or normal/bump detail with physical depth | Raised brand mark, cap knurling, molded ribs | After profile and surface mapping |
| Presentation | Assembly recipes, explode/reassemble, section reveal, material wipe, parameter tracks | Editable version of the motor/pulp/carton intro | Parallel after model identities stabilize |

A rounded 2D profile extruded into a solid is a useful early tool. It is not equivalent to filleting arbitrary solid edges. Similarly, a thin surface with transparency is not a hollow body with a defined wall thickness.

Retain editable text and font references when generating outlines. SVG must preserve units, transforms, contour orientation and holes; reject unsupported/self-intersecting input with a repair explanation. Raster artwork remains an image unless the user explicitly requests tracing. Emboss/engrave changes geometry; print artwork and bump maps remain material/label operations.

## Technology evaluation

These are implementation recommendations inferred from upstream capabilities and Auto3D's source, not measured rankings.

| Candidate | Verified fit and constraints | Recommendation |
| --- | --- | --- |
| **Manifold 3.5.5** | Existing Apache-2.0 solid mesh engine. Its pinned WASM API includes cross-sections, extrude/revolve, slice/project, profile offsets, warp, refinement and level sets. General path sweep and arbitrary CAD edge fillet are not provided merely by exposing those functions. | Keep as the default mesh-solid backend. Build profiles and bounded deformers on it first. |
| **Native OCCT** | Exact curves/surfaces, solid Booleans, sweeps/lofts, shell/offset and fillet/chamfer. Existing companion infrastructure is a useful starting point; hosted modeling endpoints are new work. LGPL with OCCT exception. | Preferred exact-geometry reference and validation backend. Evaluate local browser execution versus explicit remote jobs. |
| **OpenCascade.js + Replicad** | OCCT WASM plus a higher-level modeling wrapper. Replicad is MIT; the kernel retains its own license obligations. Replicad recommends a Web Worker. OpenCascade.js documentation still identifies its described API as beta. | Shortlist for a browser exact-CAD adapter; measure custom-build size, operation coverage, disposal and errors. Pin artifacts. |
| **andymai/occt-wasm** | Typed handles, worker interface, modeling/STEP/BREP and operation evolution history. Current documentation has modern WASM/browser requirements and known error-handling limitations. Tooling MIT/Apache; kernel license remains separate. | Include in a bounded spike. Do not infer production maturity from API breadth or maintainer size claims. |
| **CadQuery / build123d** | Apache-2.0 Python modeling interfaces over OCCT; useful recipes and selectors. build123d has operation lineage, but application history and durable semantic references still need design. | Optional trusted implementation behind native jobs when it reduces code. Keep agents on typed recipes, not arbitrary Python. |
| **OCP.wasm** | Browser OCCT/Python tooling with Pyodide; browser execution of Python CAD is possible. | Lower priority unless sharing Python recipes becomes a requirement; measure runtime cost. |
| **PlaneGCS** | Browser/Node constraint solver derived from FreeCAD. Supports geometric constraints and drag scenarios. Upstream repository and package license metadata differ. | Evaluate for a later fully constrained sketch system; reconcile the exact pinned distribution first. Simple profile tools need not wait for it. |
| **three-mesh-bvh** | MIT spatial acceleration for picking/queries; no modeling history or mesh editor. | Add only if measured selection/brush latency requires it. |
| **OpenSubdiv** | Subdivision evaluation, requiring a control cage and topology tools. Current 3.8 uses TOST 1.0, not plain Apache-2.0. | Optional later smooth-surface backend after cage editing works. |
| **Blender headless** | Mature mesh editing, modifiers, Geometry Nodes, sculpt/remesh and rendering; GPL distribution. Needs a worker service and interchange/version management. | Optional advanced/offline backend. Retain its source recipe or .blend artifact; do not make ordinary edits depend on server round trips. |
| **three-bvh-csg** | MIT, but upstream describes it as experimental and notes nonmanifold corner cases. | Do not replace committed Manifold solids. A second preview engine is justified only by measured benefit and preview/final agreement. |

Other references: SolveSpace's library is GPLv3 and its browser version is experimental. JSketcher uses a custom license with contribution/assignment conditions and a commercial alternative; it is not MIT. Treat them as technical references, not default dependencies.

Primary sources:

- [Manifold pinned 3.5.5 WASM types](https://github.com/elalish/manifold/blob/v3.5.5/bindings/wasm/manifold-encapsulated-types.d.ts), [license/project](https://github.com/elalish/manifold), [warp caveat](https://manifoldcad.org/docs/jsapi/classes/manifold.Manifold.html#warp).
- [OCCT modeling algorithms](https://occt3d.com/dev/doc/overview/html/occt_user_guides__modeling_algos.html), [license](https://github.com/Open-Cascade-SAS/OCCT/blob/master/README.md).
- [OpenCascade.js status](https://ocjs.org/docs/about), [custom builds](https://ocjs.org/docs/app-dev-workflow/custom-builds), [size examples](https://ocjs.org/docs/getting-started/file-size), [threading requirements](https://ocjs.org/docs/advanced/multi-threading/intro).
- [Replicad integration](https://replicad.pages.dev/docs/use-as-a-library/), [operations](https://replicad.pages.dev/docs/advanced-topics/shape-functions/), [license](https://github.com/sgenoud/replicad).
- [occt-wasm capabilities and limits](https://github.com/andymai/occt-wasm), [CadQuery](https://github.com/CadQuery/cadquery), [build123d selection/lineage](https://build123d.readthedocs.io/en/stable/topology_selection.html), [OCP.wasm](https://github.com/Yeicor/OCP.wasm).
- [PlaneGCS](https://github.com/tektyra-labs/planegcs), [repository license](https://github.com/tektyra-labs/planegcs/blob/main/LICENSE), [SolveSpace library](https://solvespace.com/library.pl), [browser limitations](https://solvespace.com/webver.pl), [JSketcher license](https://github.com/xibyte/jsketcher/blob/main/LICENSE).
- [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh), [three-bvh-csg](https://github.com/gkjohnson/three-bvh-csg), [OpenSubdiv overview](https://opensubdiv.org/docs/intro.html), [current license](https://github.com/PixarAnimationStudios/OpenSubdiv/blob/dev/LICENSE.txt).
- [Blender modifier stack](https://docs.blender.org/manual/en/latest/modeling/modifiers/introduction.html), [headless command line](https://docs.blender.org/manual/en/4.4/advanced/command_line/arguments.html), [license background](https://code.blender.org/2021/05/blender-oss-and-licenses/).

Upstream download-size or speed claims are not Auto3D benchmarks. Before adoption, record the exact release/commit, transitive notices, browser requirements and measured results.

## Architecture and reversible history

```mermaid
flowchart TD
    UI[3Dstudio UI] --> HOST[Host workspace transactions]
    MCP[Typed agent commands] --> HOST
    HOST --> GRAPH[Independent Studio feature graph]
    GRAPH --> MESH[Local Manifold worker]
    GRAPH --> EXACT[Exact CAD adapter]
    EXACT --> WASM[Optional OCCT browser worker]
    HOST --> JOB[Optional owned remote modeling job]
    JOB --> NATIVE[Native OCCT service]
    HOST --> SOURCE[Versioned source snapshots from other modules]
    MESH --> RESULT[Neutral results and provenance]
    WASM --> RESULT
    NATIVE --> RESULT
    RESULT --> HOST
    HOST --> SCENE[Scene, selection, history and archives]
    HOST --> ANIM[Existing Animation timeline]
```

**Module ownership.** Graph operations, geometry validation, neutral UI and kernel adapters stay in `modules/3dstudio`. The host owns engine conversion, account/document guards, selection, scene transactions, source-module bridges, storage and remote-job transport. No Studio import from Packaging, Primary Products, Molded Pulp or `source/website`. If more than one module needs the existing B-spline/STEP utilities, extract a neutral geometry package with parity tests; do not import Pulp internals directly.

**Feature schema.** Introduce a migrated version with explicit profile, extrusion, revolution and pattern nodes, then add exact and mesh-modifier nodes by capability. Save bounded parameters, units, local frame, inputs, suppression, representation/backend version and tessellation settings. Preserve `rootId`/retained-tip behavior and all inactive branches. Keep a portable display mesh alongside the authoring recipe. Rebuild downstream dependencies only; cache by input/parameter/backend hash with bounded eviction.

**Profile versus solid outputs.** Add typed graph edges: profiles feed extrude/revolve; Booleans accept solids only. Keep the solid-valued output root separate from the feature being edited. Selecting a profile history step shows its construction overlay with the last valid solid ghosted, rather than committing an open profile as a scene body. Persist standalone sketch drafts as separately typed authoring data until they feed a solid. Batch A must cover this behavior, invalid edge types and reopen/Undo before enabling profile nodes.

**Representations.** An exact CAD body, an authored mesh solid and an editable polygon cage are different source types. Keep exact surfaces for exact STEP export and tessellate for display. STEP import becomes an imported base feature; it does not recover the original CAD history. Mesh-to-solid conversion or remeshing is an explicit retained bake boundary, with the original available. An export may contain multiple representations, but must identify their limitations. For a mixed exact/mesh Boolean or a mesh deformation of an exact body, either reject the unsupported combination or require an explicit retained exact-to-mesh bake. Update downstream exact-finishing/STEP capabilities accordingly. Wrapping triangles in a faceted B-rep does not recover analytic surfaces or original CAD features.

**References.** Do not save render triangle indices as long-lived selections. Use stable feature/component IDs, semantic roles (e.g. `shaft.end`, `housing.outer`), operation provenance and geometric descriptors, scoped to a document revision. OCCT evolution history and OCAF naming can assist; neither removes the need for application rules. If a rebuild deletes or ambiguously matches a face, mark the dependent feature unresolved and request re-selection. Never silently move a fillet, dimension or label to a nearby face.

**Transactions.** Dragging updates a provisional preview; Enter or gesture completion commits one Undo step. Escape discards it. Preserve current object identity, transforms, materials, groups, animation and unaffected labels. Keep the existing account/document/selection/source-fingerprint guards. Stale or failed jobs cannot replace a newer object. Remote operations add idempotency, ownership, explicit upload behavior, bounded inputs, progress, cancellation and expiry; local operations remain local.

**Cross-module editing.** Initially offer “Create Studio copy” for an explicitly selected closed component, preserving a versioned source snapshot and original object. Exclude open label patches from solid operands. A later linked-source mode must define refresh/detach, parameter propagation and stale dependencies. Do not silently bake a Primary bottle or override its native wall/cap/label editor. Preserve geometry material regions; give new cut surfaces a deliberate finish and UV mapping. Block operations crossing label zones until clipping/reprojection is implemented and verified.

**Mesh editing.** Store a control cage and ordered modifiers, not only the subdivided output. Each face/edge edit has stable source topology and a reversible operation. Remesh/sculpt bakes preserve the previous source but invalidate references they cannot map. GPU-only deformation is insufficient for Boolean/export: use matching CPU evaluation for final geometry and bounds. Before bending/twisting coarse geometry, refine large triangles within saved resolution/error and triangle budgets. This is tessellation refinement, distinct from control-cage subdivision; Manifold refinement alone leaves triangles coplanar unless smoothing tangents are supplied. Include a coarse-box bend fixture so apparently successful deformation cannot hide insufficient sampling.

**Useful workflow precedents.** Fusion distinguishes parametric history and direct edits; Onshape FeatureScript defines regenerating features rather than click sequences; Blender's ordered modifier stack keeps procedural edits adjustable. Adopt those principles in Auto3D's own schema and services. Sources: [Fusion modeling modes](https://help.autodesk.com/cloudhelp/ENU/Fusion-Designs/files/ASM-DESIGN-MODELING-MODES.htm), [FeatureScript feature types](https://cad.onshape.com/FsDoc/feature-types.html), [OCCT persistent naming](https://occt3d.com/dev/doc/overview/html/occt_user_guides__ocaf.html).

## User interface

Keep the existing Studio module icon and shared minimal/extended/closed shell. Add contextual tool groups as their capabilities ship:

- **Create:** primitive, profile, extrude, revolve, sweep, loft.
- **Modify:** Boolean, shell, fillet/chamfer, pattern, deformation.
- **Selection:** object/face/edge/vertex/sketch with visible active mode, hover highlight and explicit selection sets.
- **History:** named features with parameters, suppression, rollback/resume and dependency errors.
- **Inspect:** dimensions, body/component count, open/closed state and operation diagnostics.

The expanded view pairs profile/sketch editing with the normal perspective viewer and its existing navigation. Use editable dimension callouts, axis handles, snapping and a compact parameter panel. Retain selection and camera while live changes rebuild. Invalid input remains visible with an explanation while the last valid model remains intact.

Start simple profiles with direct dimensions and construction helpers. A full constraint solver adds coincident/tangent/parallel/perpendicular/equal/distance/angle relations, degrees of freedom, conflicting constraints and drag behavior in a later increment. Reuse the host CAD layer system through a neutral contour adapter; a printable label layer is not automatically a solid-modeling sketch.

## Agent interface

Extend the existing `studio.*` registry. The names below are proposals, not commands available today:

| Proposed command family | Purpose |
| --- | --- |
| `studio.capabilities` | Supported node kinds, representations, backend availability, limits and command versions |
| `studio.selection.query` / `studio.selection.set` | Discover/select semantic components, faces, edges and sketch entities |
| `studio.sketch.create` / `studio.sketch.update` | Bounded entities, plane and dimensions; later constraints |
| `studio.feature.preview` / `studio.feature.commit` | Typed extrude/revolve/pattern/fillet/shell/etc. operations |
| `studio.operation.inspect` / existing cancel service | Pending/completed/failed state, progress and bounded diagnostics |
| `studio.validate` | Topology, units, tolerances, selected reference and representation checks |
| `studio.recipe.create` / `studio.recipe.update` | Reusable bounded assemblies with named parameters and outputs |

Keep current command aliases working. Use the existing `studio.node.update` and history services when their meaning fits rather than duplicating them. Command names and schemas must be generated into both catalogs with `tools/generate_command_catalog.mjs`.

A proposed request includes an object ID, expected revision, feature type, semantic inputs and canonical-mm parameters. A preview returns an operation ID, captured revision, validity, bounds/volume/component deltas and diagnostics; commit is tied to that preview and an idempotency key. Long jobs report pending state, never success before completion. Reject unknown fields, arbitrary expressions/code, nonfinite values and excessive arrays/geometry. Reuse existing grant/read-only checks.

Example agent workflow: inspect capabilities → create a dimensioned profile → extrude a housing → subtract a shaft bore → pattern mounting holes → round supported edges → validate → save. The agent subsequently changes the bore diameter by editing that feature, not by deleting and recreating the assembly. UI and MCP must produce equivalent saved graphs for the same inputs.

## Recreate the intro as real editable work

The current landing scene is a 44-second procedural visual sequence. It builds real display meshes, but its prompted modeling stages are scripted; it does not create editable Studio objects.

| Intro element | Current implementation | Authoring work required |
| --- | --- | --- |
| Motor | Rounded housing/end cap, shaft/key, eight fins, four hex bolts and two feet assembled from display primitives | Parameterized multi-part recipe, exact/profile finishing, patterns, named materials and assembly IDs |
| Protective pulp | Hardcoded cradle lattice with a flat-sheet morph | Invoke actual Molded Pulp sensing/forming; add deterministic presentation sampling where missing |
| Carton | Decorative fixed panels, openings and prescribed hinge rotations | Use the real Packaging generator/Auto Pack route and collision/clearance checks |
| Explode/reassemble | Scripted part transforms | Assembly offsets and shared timeline tracks |
| Outline/material reveal | Display styling and shader wipe | Reusable deterministic presentation effects |
| Cutaway | Render clipping planes | Reusable section presentation; separate real split/Boolean when exported geometry is desired |

Source: [engineering landing design](engineering-landing.md), [hero](../source/website/engineeringhero.js), [sequence](../source/website/engineeringsequence.js), [pulp](../source/website/engineeringpulp.js), [pack](../source/website/engineeringpack.js), [artwork](../source/website/engineeringartwork.js).

Add presentation tracks to the existing Animation module, sampled at arbitrary time by `SessionTimeline.Seek`. Video export already seeks each frame. Geometry-changing animation must use bounded precomputation/cache or an export bake; do not recompute expensive exact CAD at every interactive frame. Shader/material effects must match export rendering. Topology-changing features cannot be assumed to interpolate as morph targets.

The current animation macro recorder excludes creation/deletion/material/procedural actions; it cannot capture this intro merely by replaying its text prompts.

**Flagship acceptance scene:** a human and an agent each build the same motor assembly, change shaft diameter and fin count, reopen the saved session, generate protective pulp and an Auto Pack carton, then export an exploded/reassembled/cutaway video. All authored source dimensions remain editable. Packaging/Pulp retain their module-owned geometry and engineering checks.

## Delivery sequence

| Batch | Deliverable | Dependencies and acceptance |
| --- | --- | --- |
| **A — profiles and trustworthy editing** | Schema migration; selection references for authored components/profiles; preview/commit transactions; rectangle/circle/polyline and bounded SVG contours; extrude/revolve; dimension handles; UI/MCP parity | Existing v1 sessions reopen unchanged. mm/in and Y-up handling agree. Edit source profile after a Boolean, rollback/resume, Undo/Redo, cancel, save/reopen and stale-selection tests pass. |
| **B — patterns and module bridges** | Mirror/linear/radial feature patterns; reusable simple assemblies; explicit Studio copy of supported closed Primary/import components; face material regions and label protection | No accidental source-object mutation; duplicate/array isolation; known unit/transform conversion; nonmanifold/open bodies rejected; label collision guard works. |
| **C — exact finishing** | Chosen OCCT adapter; exact primitive/profile base features; fillet/chamfer, shell and face offset on a bounded set; exact STEP output | Backend spike passes; persistent references and diagnostics are reliable; wall thickness/radii verified on fixtures; STEP reimport validates surfaces, volume and units. Existing mesh models are not silently promoted to exact CAD. |
| **D — curved and controlled shapes** | Sweep/loft with section correspondence and path frames; richer sketch constraints; bend/twist/taper; later general surface sew/thicken | Mesh deformers can start after A and do not depend on C. Exact surface tools use C. Require bounded refinement, no inverted/folded sections or silent repairs, self-intersection diagnostics, CPU/GPU/export agreement and declared material/label mapping. |
| **E — editable intro recipes** | Motor assembly recipe, real module handoffs, explode/reassemble/cutaway/material tracks, deterministic video | Can start after B using available finishes, then improve after C/D. Seek order does not change results; save/reopen and exported frames match playback. |
| **F — freeform mesh studio** | Face/edge editing, editable cage, symmetry, soft selection and subdivision; then bounded sculpt/remesh or SDF | Stable cage IDs and modifier history; explicit topology-change boundary; import/UV/material behavior tested; performance justifies selected dependencies. Optional Blender jobs only if required. |

These are implementation batches, not calendar commitments. Batch C has a kernel-selection spike; F contains substantial editor/topology work beyond adding a library. Complete A first, run the C spike in parallel, and begin E once assembly identity is available. Add targeted surfaces and deformation tools before committing to a full sculpting suite.

### Exact-CAD spike exit criteria

Compare the native companion, OpenCascade.js/Replicad and occt-wasm using the same fixtures: hollow bottle with neck, rounded enclosure with mounting holes, thin cap with radial ribs, lofted shoulder, swept handle and imported STEP part. Record pinned versions and exact supported operations.

Measure cold load, warm preview/commit latency, memory high-water mark, repeated edits/cancellation, browser support, error serialization, topology reference evolution, material region mapping and STEP round trips. Include near-tangent cuts, tiny/large radii, thin walls and failed offsets. Verify worker disposal and recovery.

Proposed responsiveness targets for agreed reference hardware: simple drag previews around 100–150 ms, ordinary bounded local commits below 1–2 seconds; larger exact jobs remain asynchronous with progress/cancel. These are targets to measure, not promises. Set realistic operation limits after results. Browser threading/cross-origin isolation must be tested against existing authentication, asset and embed behavior before enabling it.

### Quality gates across all batches

- Geometric correctness: closed/oriented topology where a solid is required, predictable volume/bounds, component count, degenerate/coplanar/tangent cases and operation tolerances. A successful mesh warp does not prove freedom from self-overlap or manufacturability.
- History/persistence: all inactive branches migrate; source edits replay; unavailable backends still permit viewing cached geometry; incompatible kernel upgrades do not silently regenerate different results.
- References/materials: re-selection on ambiguity, no silent dimension relocation, UV seams/hard normals retained, deliberate new cut-face mapping, labels never float across removed surfaces.
- Transactions: one Undo per gesture/operation, no stale async commit across document/account/selection changes, cancellation frees resources, exact same UI/agent behavior.
- Export: GLB visible geometry/materials, STL geometry-only, STEP only the supported exact representation, portable session carries the recipe. Native object/camera/effect timeline tracks are not currently exported as glTF animation; this plan's motion acceptance uses the existing video path. GPU preview effects have an explicit export treatment.
- Interaction: desktop/touch selection, numeric editing, navigation, keyboard focus, fit/framing, read-only sessions and module minimize/close remain usable.
- Cost/release: batch related implementation in draft PRs, validate locally and record exact commits, run required release gates before merge. Do not count quota failures/skipped jobs as passes or run repeated full CI during research.

Likely implementation files: `modules/3dstudio/src/{definition,kernel,workerclient,panel}.js` plus new neutral profile/reference/backend files; host `studioworkspace.js`, `studioadapter.js`, `studiopanel.js`, `sessionarchive.js`, `agentcommands.js`; Animation integration in `sessiontimeline.js` and `videoexport.js`. Use existing module and browser tests as the base; keep new coverage focused on geometry invariants and real user/agent transactions.

## Decisions retained for the next build

- The next product increment is **profile-based modeling in the existing 3Dstudio module**.
- Manifold remains the mesh-solid engine. Exact CAD is an additional capability selected after the spike.
- Direct mesh manipulation, exact CAD and presentation effects share object identity/history contracts but keep their representations explicit.
- No arbitrary agent code execution, silent source baking, duplicate CAD editor, duplicate animation clock or separate solid-modeling module.
- The intro becomes a real saved assembly recipe and timeline only when its required modeling and module handoffs exist.

# M0: resolved contracts for M1 profile modeling

Status: design candidate, 2026-12-02. Runtime implementation and baseline measurements remain pending. This resolves the seams identified in the independent source review of `7a3d0f0`; it does not describe features already shipped. See [active goal](../../3dstudio-goal.md) and [milestone plan](../../3dstudio-advanced-modeling-plan.md).

## Ownership and versioning

Keep profile definitions, contour validation, sampling, graph traversal, material-role descriptors and neutral panel/worker interfaces in `modules/3dstudio`. The module imports neither the engine/website nor another product module. The host owns scene objects, profile/solid rendering, selection, units, revision guards, preview transactions, history and archives. New module capabilities remain lazy; opening Studio does not load the kernel.

Use definition schema v2 and module API v2 for the first profile release. The pure reader first validates v1, then migrates it to v2 without dropping inactive branches or changing values. All returned definitions are canonical v2. Update the host's API compatibility check in the same increment; retain existing command aliases. Keep module API version, definition version and app/module release version distinct.

## Typed graph and source profiles

A profile is a two-dimensional source, not a degenerate solid. Add profile nodes and extrude/revolve nodes alongside primitive, transform and Boolean nodes:

| Kind | Inputs | Output | Material owner |
| --- | --- | --- | --- |
| primitive | none | solid | its own feature ID |
| profile | bounded parametric/contour source | profile | none |
| extrude / revolve | one profile ID | solid | its own feature ID |
| transform | one solid ID | solid | retained input roles |
| boolean | two solid IDs | solid | retained operand roles |

A single exhaustive reference traversal/remapping function covers all kinds, including retained/inactive branches. Ordinary parameter updates cannot change IDs, kind or arbitrary references. A separate validated feature construction operation creates links. Boolean input, `rootId` and `tipId` must resolve to solid outputs; cycles, missing references, profiles used as Boolean operands and unknown fields fail before evaluation.

Profile source variants initially include rectangle, circle and closed polygon contours. Preserve parametric rectangle/circle dimensions; do not flatten them irreversibly. Give contours/entities IDs scoped to their profile. Allow multiple disjoint outer contours and contained holes with explicit nesting/orientation validation. Reject self-intersection, touching/ambiguous contour boundaries, degenerate edges and nonfinite coordinates. Validate geometric separation using the declared modeling tolerance; do not silently repair shapes.

Proposed limits, to confirm against M0/prototype evidence: at most 16 contours and 4,096 sampled points per profile, at most 256 KiB serialized definition including source data, existing 64-node limit, finite local coordinates within the existing 10,000 mm modeling extent. Curves and SVG sampling share the point budget. The existing solid input/output/evaluated-triangle limits remain in force. Limit changes require recorded performance evidence.

## Planes, extrusion and revolution

Profile coordinates are canonical millimeters, named `u` and `v`. A solid feature supplies a right-handed orthonormal construction frame: origin, U axis, V axis and N = U × V. Validate finite unit axes, orthogonality and bounded origin; do not accept a shearing frame.

Default extrusion construction frame for a new direct creation: U = object-local +X, V = object-local -Z, N = object-local +Y, origin at zero. Positive depth starts on that plane and extends along N, giving Y-up/base-at-zero behavior. M1 supports positive finite depth; arbitrary taper and partial/negative operations are not silently accepted. The feature frame, not an implicit scene-unit conversion, determines placement.

Default revolution construction frame for a new direct creation: U = object-local +X (radius), V = object-local +Y (height), N = object-local +Z. Revolve around V at u = 0. M1 supports a full 360-degree revolution with bounded angular detail; partial revolution is a later explicit capability. Require u ≥ 0 within tolerance, valid on-axis closure and no axis-crossing/self-intersecting contour. A horizontal/vertical off-axis profile remains editable in its own frame.

All construction-frame axes above are object-local canonical-mm axes, not world coordinates. A standalone profile envelope stores its frame explicitly: default Top (U +X, V -Z) for ordinary profile creation, with Front (U +X, V +Y) and explicit validated frames available. The revolve creation workflow starts a new profile on Front; choosing Revolve for an existing profile uses its saved V axis and does not silently rotate it. Display a frame/axis preview before completion.

Displayed profile lines map (u, v) to origin + u U + v V, convert canonical mm to scene model units, then apply the scene object's transform exactly once. Creating a solid from a selected profile copies its contour source into the retained graph, captures that saved frame on the solid feature, and inherits the source object's placement/rotation/scale and unit context. The derived solid stays aligned with the source; disable automatic spacing/floor relocation on this route. Fresh unrelated creation retains normal automatic spacing. On successful completion retain and hide the standalone source by default; one Undo removes the derived object and restores the source's captured visibility. Preview/cancellation never changes that visibility. Test transformed and grouped sources; preserve intended group placement with an explicit atomic group update, never reused object IDs.

Keep scene position/rotation/scale separate from authored millimeters and feature frames. Existing negative/nonuniform scene transforms must be captured consistently for copies/Booleans, with nonsingular matrices and normal/winding tests. Display inches converts through 25.4 mm; never change the stored source units.

## Standalone profile persistence and history cursor

Use an explicit standalone profile scene object with a neutral profile definition stored under a new validated `_auto3dStudioProfile` metadata key. The host renders an engine line mesh; the engine already stores/clones line primitives. This object is a profile source and is never passed to `StudioModel` or treated as a closed Boolean operand.

A committed standalone profile can be saved, recovered, duplicated, grouped, hidden, deleted and undone through existing scene infrastructure. Its archive reader validates the profile metadata and bounds rather than trusting generic userData. Pack/read, recovery, append ID handling and duplication must be tested with line-only profiles.

Profile export policy is explicit: portable .auto3d/recovery preserves profile source and line geometry; a dedicated profile.export SVG action emits local 2D canonical-mm contours with frame metadata. DXF is not an M1 capability unless a validated neutral adapter is added deliberately. OBJ line export is supported only after its round-trip fixture passes. Current triangle-oriented GLB/STL and exact STEP requests reject profile-only and mixed profile/solid selections with an actionable unsupported-representation result (select solids or export profile SVG). Do not silently omit profiles, create fake thickness or report empty/invalid output as success. Existing explicit visibility/selection filtering may exclude a construction source, but report the actual export scope. Add guards to shared export paths so the UI and commands cannot bypass this rule. A blank creation gesture is transient until it produces a valid source.

“Saved draft profile” means a committed editable source not yet consumed by a solid. Uncommitted pointer/partial-text previews are not serialized as finished geometry. Creating a solid initially copies the profile into that solid's retained graph; retain the original source, and explain copy semantics. Later edits to the separate profile do not silently change the copied solid. Linked source refresh is M2/later work.

The history editing cursor is distinct from the solid output root. Clicking a profile step shows its construction overlay and ghosts the last valid solid; root/tip remain solid-valued. Selecting an earlier solid output uses the existing rollback/resume semantics. Save/reopen preserves all source nodes, including unused retained branches; the transient UI cursor need not become geometry.

## Material roles and semantic selection

Introduce a pure material-role descriptor that enumerates primitive/extrude/revolve material owners. Use it everywhere: kernel results, adapter preservation, Boolean ID remapping, inactive palette validation and archive read/write. Each solid feature owns its finish; one profile can feed two solids with distinct materials. Preserve existing primitive role IDs when migrating.

M1 provides object, feature, profile, contour and authored-entity selection. It does not expose generic face/edge selectors backed by triangle indices. The whole-feature role is stable. Named cap/wall regions become selectable only when the kernel returns validated persistent provenance; until then do not claim those references exist. Material/label behavior follows the build plan's explicit source/copy boundaries.

## Preview transactions, revision and retry behavior

Current live edits are commits after a debounce; do not reuse that behavior as a provisional preview. Add a host-owned transaction with captured document/account/object identity, source fingerprint, opaque revision, selected feature, latest sequence and bounded preview result.

The revision token combines a document epoch with a monotonic mutation epoch; never use only a content hash or Undo stack index. Existing `SessionEditor.recoveryRevision` increments through `SceneHistory` changes and is a candidate source after tests verify all relevant paths. Add a dedicated host epoch only where needed. Undo/Redo, transforms, material/source changes and document/account replacement must invalidate old tokens even if the object later looks identical. Previews themselves do not increment committed revisions.

Allow one active preview and one latest pending replacement for the editing transaction. Bound subscriber/waiter bookkeeping; the existing merged queue can retain a waiter per input event and needs explicit pressure handling. Replace/dispose preview geometry and cancel obsolete worker computation without pushing history, marking committed state dirty or changing archive source. Keep the last valid solid visible while work is pending/invalid.

Commit the latest validated preview under its captured revision. Preserve object identity, placement, groups, tracks, material roles and camera. One Enter/gesture completion produces one history entry. Recheck the source and current revision immediately before mutation; any mismatch produces a conflict with no scene change. Atomic failure restores the committed object.

Use operation IDs for inspect/cancel/commit so a delayed cancel cannot cancel a newer request. Maintain a bounded completion ledger scoped to the live document/session for idempotency. Proposed starting bound: 128 retained records, five-minute terminal-record retention, no eviction of active records; reject excess instead of unbounded growth. Include request fingerprint, captured revision and stable result IDs. Repeating the same commit/key within retention returns its existing result; reusing a key with different content fails. After expiry/reload, return an inspect/reconcile requirement rather than blindly replaying a mutation. Publish the retention scope in capabilities.

Existing immediate command aliases remain compatible and use the shared transaction internally. New explicit preview/commit commands require a revision. Add an optional revision to legacy mutation schemas where useful; do not pretend an old caller supplied one.

## UI state and layout decisions

Minimal panel: selected source/object and representation; Create/Profile/Modify choices; essential dimensions; explicit feature list; compact status and Cancel. A selected object's numeric edits never require Generate or Apply.

Expanded shared module shell: profile canvas and labeled dimension controls on the left; host-rendered current result/perspective controls on the right; retained history alongside the parameters. Rendering remains host-owned; no engine dependency enters the module. Narrow layout uses an accessible Profile/3D switch with shared selection and editing state; fields do not disappear under the software keyboard.

Partial text stays editable. Valid typing can request a coalesced preview. Enter commits; pointer-up commits a handle gesture; Escape cancels and restores the last committed values. Blur validates or previews only; it never commits. Enter or pointer completion commits the transaction. Clicking another field in the same transaction retains the provisional edits; explicit completion applies them together. Selection change, minimize/close, document/account change and beginning an incompatible tool cancel unfinished previews. Prevent event ordering from committing on blur immediately before those cancellations.

New standalone profile creation uses a distinct Create profile action; new solid creation uses Create solid. Opening or resizing a panel never creates geometry. Explain profile/source/preview/solid states with labels and shape/line cues, not cyan alone. Keyboard parameter/entity/history alternatives, focus restoration and scene-shortcut suppression are required.

## Command contracts to implement

Names are proposed until registry implementation; all share host services with the UI and return typed/coded errors from the existing agent error system.

| Action | Required inputs | Result |
| --- | --- | --- |
| capabilities / inspect | optional object/source ID | supported kinds/selection modes, limits, representation, revision, current preview and retry retention |
| profile.create | strict source variant, name, placement | committed profile object/source/entity IDs and revision |
| profile.update | source/object ID, expected revision, bounded changes | updated source and revision; one Undo |
| feature.preview | target or creation context, expected revision, strict operation variant | operation ID/sequence, captured revision, pending or valid preview, bounds/measurements/diagnostics |
| feature.commit | operation ID, sequence, expected revision, idempotency key | completed object/feature IDs, revision and resulting measurements |
| operation.inspect / cancel | operation ID | pending/completed/failed/cancelled/stale status; no cancellation of unrelated work |
| profile.export | source/object ID, supported format SVG | bounded vector output with units/frame metadata and actual completion/interaction status |

Direct profile.update is a committed command for agents; interactive fields use the same profile preparation/validation through the preview transaction. Unknown fields, nonfinite values, illegal reference edits, unsupported geometry and excessive arrays fail without mutation. Command catalogs and examples update together. A dialog-opening import command reports interaction required, not a completed import.

## SVG scope and acceptance fixtures

Use a bounded neutral contour importer. Parse XML as data only; no executable content, remote fetch, arbitrary DOM insertion or external resources. Support explicit physical units (mm/cm/in/pt/pc/px at 96 px/in), viewBox mapping and affine transforms with bounded coordinates. Require a declared physical size when only a unitless/viewBox source is provided; do not infer manufacturing dimensions.

M1 imports supported closed path/polygon/rectangle/circle contours. Bounded curve approximation uses an explicit saved tolerance (initial target 0.01 mm, validated range 0.001–0.1 mm); exceeding the point budget fails visibly. Unsupported open paths, text, raster images, clipping/effects or unsafe references get an actionable error. Preserve normalized editable contours, IDs and import scale/tolerance metadata; label artwork remains separate.

Fixtures before UI implementation:
- Extruded flange: 80 × 60 mm rectangle with centered diameter-20 hole, depth 10 mm; expected envelope and analytic volume within declared circle tessellation error.
- Revolved shaft: radial/height polygon, full revolution; expected radii/heights and closed topology. Bottle profile adds an on-axis closure case.
- SVG: transformed outer contour and a hole with explicit mm/viewBox sizing; equivalent manually authored contours agree within 0.01 mm sampling tolerance. Include default preserveAspectRatio versus explicit nonuniform mapping, reflected transforms, nested holes, absent physical size and sampling-budget overflow. Unsupported mapping/fill behavior rejects visibly rather than guessing.
- Invalid: self-crossing contour, touching hole boundary, axis-crossing revolve, zero/over-limit depth, excessive points/source bytes, unknown fields and profile used as Boolean operand.
- History/materials: edit the source after a Boolean; rollback/resume, different finishes on two solids sharing a profile, copy/remap, save/reopen and Undo/Redo retain correct roles.
- Profile placement/export: translated, rotated, negative/nonuniform scale in mm/in scenes; source and derived model align with correct winding/normals. Save/reopen, append and duplicate profile-only sessions; verify SVG/eligible OBJ, rejection of triangle-only/mixed exports, and source visibility on Undo.
- Transactions: blur followed by selection change, panel close or save creates no hidden commit; ten rapid field changes coalesce; one completion creates one Undo; Escape leaves no committed edit; stale revision after Undo/Redo rejects; duplicate commit returns the original result.

Compare UI/MCP canonical parameters and frame values exactly where representable; compare analytic bounds within 0.001 mm plus the declared approximation tolerance, and sampled curves/volumes against fixture-specific tessellation tolerances. Document the actual error budget per fixture; do not relax it to hide incorrect units or framing.

## Review status

Performance harness design: independently reviewed and accepted for execution preparation; measurements and hardware calibration pending. Interface design: passed independent follow-up review at contract commit 5362fc64954468398281d9c1484abf7fa734bcbb after the placement/export corrections. M0 runtime acceptance and M1 implementation are not passed by this document.

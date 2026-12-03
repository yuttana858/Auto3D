# Auto3D development log and handoff

## Universal 12 oz collar, white top, board artwork, fast collars with progress, import unit fix — Auto3D 1.1.0 / Packaging 1.19.0 / Primary Products 0.19.0 / Molded Pulp 0.4.0 / 3Dstudio 0.1.0 (2026-12-03)

Candidate on `claude/dazzling-faraday-rhti3h`, not deployed.
- Collars for 12 oz cans use one universal design (`12oz-202`: crease ring Ø 56.7 just outside the Ø 56.4 seam, 16 tabs with tips Ø 50, 1 mm slits), chosen automatically when the rims fit. The tabs fold up along the crease and hook under the seam lips, locking the cans.
- Paperboard collars have a white top.
- Flat boards take artwork in the CAD Print section, and it updates the 3D board in one Undo step.
- Adding a collar is about 20× faster (45.7 s → 2.0 s on the sandbox software renderer). Board appearance uses an edge grid with identical output, and board presentation data is cached across renders. A progress popup shows each step with its measured time, a percentage and a bar.
- Fix: a GLB added to a scene in another unit keeps its real size (it used to look invisible in millimetre product scenes).

Based on main after 1.0.2. See docs/release-1100.md.

## Smooth molded pulp, real-world cans, label dielines and product CAD — Auto3D 1.0.0 candidate

3Dstudio 0.1.0 / Packaging 1.18.0 / Primary Products 0.19.0 / Molded Pulp 0.4.0, based on main `37ad94f` (0.99.0, merged #173). Draft [PR #174](https://github.com/yuttana858/Auto3D/pull/174) with #175 merged in; first prepared as 0.98.0 / 0.99.0, renumbered because #173 used those. Formed trays are displayed and exported from a smooth NURBS product surface (lofted walls, rounded skirt, fitted domed/recessed floors, tangent fillets) with live edge/corner radius settings (default 0.25 in) and knowledge-base radius checks; flat sheets have rounded corners and an exact STEP solid. Cans follow real construction (`CanProfile`). Label dielines (SVG/DXF), artwork bleed, and exact can STEP solids with label zones as named, coloured faces (`primary.export.step`). Round bottles are the next product family for exact CAD. See [release-1000.md](release-1000.md).

## 3Dstudio primitive modeling — Auto3D 0.99.0 candidate

New 3Dstudio 0.1.0 / Primary Products 0.17.0 / Packaging 1.18.0 / Molded Pulp 0.3.0. Stacked into draft [PR #173](https://github.com/yuttana858/Auto3D/pull/173), preserving its selection/grouping increment. Adds seven editable primitives, live dimensions/local transforms/PBR, union/subtract/intersect, retained editable history with rollback/resume, ordinary Undo/Redo, portable recipe persistence and nine shared agent commands. Geometry stays in an independently built module and lazy local WASM worker. Existing product/CAD/packaging models keep their editing systems. See [release-0990.md](release-0990.md). Final validation on runtime `d54e61b`: **1,290 app/module tests and 73 MCP tests passed**, plus app/MCP lint, license checks, production dependency audit (0 findings), both app builds and Pages. The full 3Dstudio browser flow, shared workspace commands and selection/grouping regression passed; the independent strict-CSP module preview also passed. See [validation](validation/3dstudio-0990.md). Full browser release gate remains pending; kept in draft and not deployed.

## Rectangle selection and grouping tools — Auto3D 0.98.0 candidate

Primary Products 0.17.0 / Packaging 1.18.0 / Molded Pulp 0.3.0 unchanged. Draft [PR #173](https://github.com/yuttana858/Auto3D/pull/173), based on main `42be7df` (merged #172). Adds rectangular selection (B, Shift/Ctrl add, Alt subtract), Group/Ungroup toolbar actions and shortcuts, and explicit Ungroup Array. Shared grouping transactions preserve objects, placement, materials, labels, animation and Undo; whole-group operations avoid partial membership. New shared selection and array-ungroup commands are exposed to agents. See [release-0980.md](release-0980.md). One development batch; not deployed. Validation on `edf33a2`: 1,205 app/module tests, 73 MCP tests, app/MCP lint, license checks, both builds and all three focused browser checks passed. Full browser release gate remains pending; see [validation](validation/selection-tools-0980.md).

## Live manual scaling and separated product generation — Auto3D 0.97.0 candidate

Packaging 1.18.0 / Primary Products 0.17.0 / Molded Pulp 0.3.0. Draft [PR #172](https://github.com/yuttana858/Auto3D/pull/172), based on main `5c74f93` (merged #168). Primary Products manual fields update the matching selected object; uniform scale now follows the same live interaction with a stable percentage baseline, coalesced edits and no Apply scale button. Pending inputs are tied to the selection, account and document. Newly generated products are placed beyond existing world bounds with unit-correct spacing, while updates and anchored assemblies keep their placement. See [release-0970.md](release-0970.md). One development batch; not deployed. Validation on `ea53dd4`: 1,179 app/module tests, 73 MCP tests, app/MCP lint, license checks, both builds and two focused browser checks passed. Full browser release gate remains pending; see [validation](validation/primary-live-placement-0970.md).

## Live primary products and CAD labels — Auto3D 0.96.0 candidate

Packaging 1.18.0 / Primary Products 0.16.0 / Molded Pulp 0.3.0. Draft PR #168, based on deployed main 6632010; the separate animation PR #167 reserves 0.95.0. Selected products update from the right panel without generating another object. New bottles default to glass with hollow wall/base presets, independent cap geometry/material/color controls and front/back/wrap/cap-top labels in the shared CAD editor. Viewer fit uses projected selected bounds and live updates preserve navigation. See [release-0960.md](release-0960.md) for behavior, limits and agent commands. One draft batch; not deployed. Final validation: 1,158 app/module tests, 73 MCP tests and 13 focused browser checks passed, including a pixel comparison proving clear glass refracts the grid while opaque material blocks it. The full 100-check browser release gate remains pending; see [validation](validation/primary-live-0960.md).

## Integrated animation and can-collar release — Auto3D 0.94.0 candidate

Packaging 1.17.0 / Primary Products 0.15.0 / Molded Pulp 0.3.0. Consolidates #158 visibility/lifetime tracks, #159 embedded clip scheduling, #160 array timeline reveals, #162 macro step timing, and #166 can collars/CAD shape tools into #162, preserving main through #164 (`cfd03f6`) and its shared account macro library. Resolves code, version and release-note conflicts without dropping either workstream. See [release-0940.md](release-0940.md). Combined validation and merge status are recorded in PR #162.

## Can collar and CAD shape tools — Auto3D 0.93.0 / Packaging 1.17.0 / Primary Products 0.15.0 / Molded Pulp 0.3.0 (2026-11-19)

Candidate on `claude/dazzling-faraday-rhti3h`, not deployed. The Accessories tab adds a Can collar for a selected group or array of upright cans (for example a 3 × 2 six-pack). The rim is sensed from the geometry, each can gets a tabbed relief hole tucked under its rim, the corners are rounded, and the collar is a grouped CAD board profile added in one Undo step. The CAD designer adds Shape tools (round corners, circle, relief hole). New commands: `packaging.accessories.collar(.inspect)` and `packaging.path.round_corners/circle/relief_hole`. See docs/release-0930.md.

## Macro step timing — Auto3D 0.93.0 candidate

Stacked on PR #160. Recorded macros support per-step durations and pauses; timing is editable in the macro builder and available to agents. Lighting remains under the app’s existing lighting settings. Overlapping steps, automatic creation/deletion, and procedural recording remain open; see release-macro-timing.md. Not deployed.

## Array reveal on the shared timeline — Auto3D 0.92.0 candidate

Stacked on PR #159. Existing selected objects can receive staggered reveal motion and visibility tracks; standard macros can create an array and pass copy IDs to the scheduler. The active object can remain in place. UX review clarified selection, timing and hidden-before-reveal behavior. Existing tracks are protected. See release-animation-array.md. Not deployed.

## Embedded clips on the shared timeline — Auto3D 0.91.0 candidate

Stacked on PR #158. Schedules paused embedded clips on the shared timeline with start, duration, speed and looping; seeking, playback and video export sample the same timeline. Adds an Animation panel control, object-track clip spans, agent commands and archive persistence. Unmanaged clips retain their existing independent behavior. Array recording and macro-generated procedural actions remain future work. See release-animation-clips.md. Not deployed.

## Object visibility and lifetime timeline — Auto3D 0.90.0 candidate

Stacked on PR #157. Adds discrete, undoable visibility keyframes and lifetime ranges for existing scene objects, a compact Animation panel editor, macro visibility capture, session persistence and agent controls. UI/UX review was performed independently; selected-object context, local feedback, reset on selection change, and marker legends are included. This does not record object creation or permanent deletion. See release-animation-visibility.md. Not deployed.

## Shared macro library — Auto3D 0.92.0 (2026-11-19)

Packaging 1.16.1 / Primary Products 0.15.0 / Molded Pulp 0.3.0 unchanged. Based on main after #163 (0.91.1). Macros are saved to one shared library in the account database: every signed-in account sees and runs every macro; only the account that saved it or an administrator can replace or delete it. Browser-only macros stay listed until moved with `macro.library.upload_browser`; saves never fall back to browser storage. Requires migration `20261119120000_shared_macro_library` before deploy. See [release-0920.md](release-0920.md).

## Private alternative-reader proof transport — Auto3D 0.91.1 live (2026-11-18)

Packaging 1.16.1 / Primary Products 0.15.0 / Molded Pulp 0.3.0 unchanged. PR #163; runtime `4a769df484ad7b2b74bbc97057b1a8b00aacd0f6`. CI 44427952565 and deployment 44429356940 passed, including source-capability workerd tests, normal validation and browser smoke, served version/bundle and authentication boundaries. The read-only bridge lets an operator evaluate a retained failed Parasolid directly inside Modal without changing retries, expiry or publication.

The private CadConvert proof passed the public reference and source-transfer integrity, but failed individual face tessellation on the retained private source. Production fallback remains disabled; no annual SDK was added. The experimental proof is manual-only after its two bounded server evaluations. See [release-0911.md](release-0911.md), [validation](validation/cadconvert-proof-0911.md) and the [native proof record](https://github.com/yuttana858/Cloud-3D-Studio/blob/main/docs/cadconvert-proof.md).

## Integration release in #155 — Auto3D 0.91.0 / Packaging 1.16.1 (2026-11-18)

Primary Products 0.15.0 / Molded Pulp 0.3.0 are preserved; Packaging 1.16.1 is #156's Auto Pack change on top of #161's 1.16.0. Based on main after #161 (0.90.0); renumbered from 0.89.0 and 0.90.0. #156 (Auto Pack compact controls and fold timeline, prepared as 0.88.1) and #157 (macro animation recording and collapsible tracks) are stacked here; a macro recording is one Undo step. Based on main after #154 (0.89.0). Not deployed. Agent pairings last 24 hours, follow the window's active tab and survive reloads (these commits missed the #148 merge). Read-only Supabase tools are auto-approved in `.claude/settings.json`. Macro steps wait for playback, one Undo reverses a run, tab changes are allowed only as the last step, saved macros can be deleted and exported, and saving warns about account-specific IDs. The Advance animation controls are one minimal toolbar line. See [release-0910.md](release-0910.md). Next: store macros in the account.

## Auto Pack assembly sequence, motion easing, Assign facing — Auto3D 0.90.0 / Packaging 1.16.0 / Primary Products 0.15.0 / Molded Pulp 0.3.0 (2026-11-18)

Candidate on `claude/dazzling-faraday-rhti3h`, not deployed. Auto Pack plays the real packing order (lift, erect with lid open 90°, pads, partitions, products one at a time with acceleration for large counts, top pad, close) as one Undo step; Accessories pads and partitions drop in; automatic modelling motion ramps in and out with the new Motion easing preference (Smooth default, Strong, Linear); Assign facing joins the Model spec preview buttons. New commands: `packaging.auto.sequence.inspect`, `preferences.motion_easing`, `object.facing.*` (394 commands). See docs/release-0900.md.

## Automatic CAD import — Auto3D 0.89.0 live (2026-11-18)

Packaging 1.15.0 / Primary Products 0.15.0 / Molded Pulp 0.3.0 remain unchanged. Integrates main `12dea98` / 0.88.0 and its Molded Pulp NURBS output release (#153). Parasolid open/drop detects the format and opens conversion; choosing a source (plus actual Parasolid units) starts conversion and automatically adds its GLB to the originating scene with Undo. STEP opens locally as before. The bounded watcher continues with the dialog closed and pauses on account/document/tab/read-only changes. Native Cloud 3D Studio remains 0.5.0 with the existing private processing/retention contract. PR #154; local 1,049 app/module tests, 73 MCP tests, workerd/build/audit checks and all 91 distinct browser checks passed across the full run and four unchanged isolated reruns. Initial failures remain recorded in [validation/cad-auto-0890.md](validation/cad-auto-0890.md). CI 44380198211 and production deployment 44381827086 (attempt 1) passed. Runtime commit `6bdb3c321cfcf9f97bf29739fdd521969e44cba6`; the served version/bundle, landing/login, credential boundary and live MCP checks all passed. See [release-0890.md](release-0890.md) for final validation/publication evidence and [commercial SDK research](cad-commercial-sdk.md) for future reader choices.

## Molded Pulp output: STEP and GLB on a NURBS B-rep — Auto3D 0.88.0 / Molded Pulp 0.3.0 (2026-11-18)

Packaging 1.15.0 / Primary Products 0.15.0 are preserved. Based on main after #152 (0.87.1). Not deployed.

- **Review vs output.** The formed field stays the internal review model; output is a NURBS B-rep built on it.
- **Exports.** **Export STEP** (closed solid per shell, AP214, mm) and **Export GLB** (pulp material, m), in the panel and through `pulp.export`.
- **NURBS core.** The B-spline core, B-rep topology and STEP writer live in `modules/molded-pulp/src/nurbs/`.
- **Validation.** OpenCASCADE reads the STEP as valid solids (6-can tray: 0 open edges, volume within 0.1%).
- **Next step.** Phase 2 (smooth cubic lofts), with its test cases and pass criteria, in docs/molded-pulp-nurbs.md.

See docs/release-0880.md.

## Appearance capability bridge — Auto3D 0.87.1 live (2026-11-18)

Passes the exact supported appearance API flag through the sanitized Modal bridge so the public conversion API can advertise it. Live 0.87.0 conversion/diagnostic checks found 16 source colors in the retained STEP; the stricter appearance-aware public gate caught this metadata omission. See [release-0871.md](release-0871.md). PR #152 / deployed commit `b6865eb67b971b358a798506c733817891c36279`; CI 44347073226 and deployment 44348738348 (attempt 2) passed. The appearance-aware private pipeline 44345807731 (attempt 2) passed actual public GLB color/alpha, hashes/units, account isolation and diagnostic checks. No customer CAD was downloaded to the agent workspace.

## CAD appearance — Auto3D 0.87.0 candidate (2026-11-18)

Packaging 1.15.0 / Primary Products 0.15.0 / Molded Pulp 0.2.0 are preserved. Based on main 94918fe / 0.86.0. Adds a strict appearance report and read-only `conversion.appearance`, plus the service-only source inventory companion for Cloud 3D Studio 0.5.0. STEP colors/alpha are retained; bitmap images/UVs are reported unavailable to the current reader. See [release-0870.md](release-0870.md). Local tests/builds and all 90 distinct browser checks passed across the 89/90 full run and unchanged dimensions rerun; see release notes for exact evidence. Hosted migration, native 0.5.0 deployment and Auto3D 0.87.0 deployment passed (PR #151 / run 44345035739). The appearance-aware gate prompted the 0.87.1 bridge correction.

## Animation panel and video export — Auto3D 0.86.0 (2026-11-18)

Packaging 1.15.0 / Primary Products 0.15.0 / Molded Pulp 0.2.0 are preserved. Stacked on 0.85.0. Not deployed.

- **Animation panel.** A new module panel with playback, sequence settings and keyframes.
- **Video export.** Frame-accurate export of the timeline range to MP4 (H.264), or WebM when H.264 isn't available, using WebCodecs. It offers Viewport, 720p, 1080p and 4K sizes and 24–60 fps.
- **Commands.** `animation.video.export`, `animation.video.inspect`, `animation.video.cancel` and `animation.video.download`.

See docs/release-0860.md.

## Auto Pack generator styles, Open top, Refresh bounds units — Auto3D 0.85.0 / Packaging 1.15.0 (2026-11-18)

Primary Products 0.15.0 / Molded Pulp 0.2.0 are preserved. Based on main after #148 (0.84.1). Not deployed.

- **Styles.** Auto Pack fits every Packaging generator style (0200, 0201, 0202, 0203, and any style added later) on the shared flap layering, with the 0.84.1 presentation.
- **Open top.** Swings a packed carton's top flaps 120° open on an audited route.
- **Refresh bounds.** Assigns units to unitless models in one Undo step.
- **Commands.** `packaging.auto.styles`, `packaging.auto.style`, `packaging.auto.refresh_bounds` and `packaging.auto.top`.

See docs/release-0850.md.

## Auto Pack edges match generated RSC boxes — Auto3D 0.84.1 / Packaging 1.14.1 / Primary Products 0.15.0 / Molded Pulp 0.1.0 (2026-11-18)

Based on main after #147 (0.84.0). Not deployed.

- **Auto Pack presentation.** Auto Pack cartons drew raw collision panels: square edges, exposed flute, no crease bends. They now use the standard presentation through the shared `FoldDisplayPose`, guarded by a display clearance check. Panel bow is turned off in the saved appearance if it would bulge into the product, and exact panels remain the fallback for score-fit cartons. See [release-0841.md](release-0841.md).

## Server CAD diagnostics — Auto3D 0.84.0 live (2026-11-17)

Integrates main through #146 / 0.83.0; Packaging 1.14.0 / Primary Products 0.15.0 / Molded Pulp 0.2.0 are preserved. Adds automatic geometry-free failure reports, a bounded **Diagnose on server** pass using the original private upload, and `conversion.diagnose` / `conversion.diagnostics`. The same worker and account/queue/retention controls apply; diagnostic attempts are separate from conversion attempts. Reports cannot publish a model. Native companion is Cloud 3D Studio 0.4.0. See [release-0840.md](release-0840.md).

Local: 1,009 app/module tests, 26 final focused CAD checks, 73 MCP tests, real workerd and isolated SQL checks pass. The full 88-check browser scope plus retries has 87 distinct passing checks, including desktop/mobile diagnostics. The Molded Pulp software-renderer refinement benchmark remains failing after a synchronization fix; its runtime is identical to 0.83.0. Keep the FPS assertion and profile that separate follow-up; later subcases are not verified. Native has 77 passing tests. PR #147, hosted CI 44212580363 and production deployment 44213677044 passed for app commit `d5d222f`. Cloud 3D Studio #19 / `ed68d5a` passed deployment 44214197321, actual controller startup, full calibration and automatic/manual diagnostic privacy gates. Temporary accounts/jobs were independently confirmed removed. The original private upload was diagnosed successfully through the scheduled worker: reading passed; construction failed at the reader's parametric face validity check (`occt.construction_failed`, `ValueError`); later checks did not run. Conversion attempts remain two and one separate diagnostic completed. No customer CAD entered the agent workspace and no model was published. Source conversion acceptance and the face-construction compatibility repair remain open; see the safe report evidence in release-0840.md.

## Durable CAD retry dispatch — Auto3D 0.82.1 (2026-11-17)

Repairs the outbox gap found when retrying the original private X_T: queued retries now reset the old sent flag and attempt identity, and reject late acknowledgements. The corrective migration repairs only affected unclaimed queued rows, preserving two attempts, ownership, quotas and retention. Isolated PostgreSQL reproducer/recovery checks pass. PR #145 and production run 44187702251 (attempt 2) passed; Auto3D 0.82.1 is live. The retry reached OCCT topology construction and failed with `invalid_geometry`; source-file acceptance remains open. Cloud 3D Studio 0.3.5 also passed its native proof, actual scheduled-controller startup and full private user-API calibration with measured progress (44191600669); the separate controller check passed (44191600844). Its 71 tests pass, and temporary calibration accounts/jobs are removed. App/module versions and validation are in [release-0821.md](release-0821.md).

## CAD progress and failure diagnosis — Auto3D 0.82.0 live (2026-11-17)

Packaging 1.14.0 / Primary Products 0.15.0 / Molded Pulp 0.1.0 are preserved. Adds animated current-stage progress, measured percentages where work counts exist, elapsed time, stable polling and reduced motion. Cloud 3D Studio 0.3.3 reports native phases and actionable failures without exposing private CAD or exception text. Older generic failures gain one quota-checked retry, still capped at two total attempts and the original retention. PR #144, hosted CI and deployment passed. All 991 application tests and 72 MCP tests passed; the preceding full browser run completed 87/87, and final integrated CAD/Accessories/Auto Pack flows passed separately. Native progress was verified through the real private user API. The actual source failed during OCCT construction; see [release-0820.md](release-0820.md).

## Packaging Accessories: pads and partitions — Auto3D 0.81.0 / Packaging 1.14.0 / Primary Products 0.15.0 / Molded Pulp 0.1.0 (2026-11-17)

Based on main after #141 (0.80.0). Not deployed.

- **Accessories tab.** Pads and partitions for the selected carton, sized from its engineering inside dimensions:
  - **Pads:** top, bottom, front and back, with flute and grade from the board catalog. By default the carton inside grows by the pad thicknesses so the product space stays the same; **Do not affect box ID** keeps the carton size instead.
  - **Partitions:** interlocking slotted cells.
  - Every piece is a CAD board profile grouped with the carton. See [release-0810.md](release-0810.md).
- **Auto Pack with nested partitions and pads.** The algorithm reads the product layout (columns × rows × layers), opens gaps that are too narrow for the board, nests one interlocking slotted set per layer between the products, wraps the pads around them, and fits the carton around everything. The contents stay in place while the carton folds.

## Auto Pack on the packaging engineering system — Auto3D 0.80.0 / Packaging 1.13.0 / Primary Products 0.15.0 / Molded Pulp 0.1.0 (2026-11-17)

Based on main after #142 (0.79.0). Not deployed.

- **Auto Pack follows the generator.** It now sizes the RSC like Generate with the inside basis: inside targets (product + clearance + glue-tab reserve) go through `ScoreForTarget` with the generation board's allowance factors. The carton's CAD profile carries the standard measurement layer, built by the shared `GenerationProfile`. Before, Auto Pack used its own score formula and attached no engineering record, so the dimension tools reported an inside size smaller than the product. Older cartons keep their fit. See [release-0800.md](release-0800.md).

## Private CAD conversion — Auto3D 0.79.0 live (2026-11-17)

PR #142 merged after main #138/#139/#140; Packaging 1.12.0, Primary Products 0.15.0 and Molded Pulp 0.1.0 are preserved. Adds private owned Parasolid/STEP conversion, streamed/checksummed R2 files, leases/cancellation/cleanup, strict `conversion.*` commands and explicit unit-safe session import. Hosted CI 44145555167 and production rollout 44147440033 passed for app commit `1bdd6a9`. Cloud 3D Studio 0.3.2 is live: run 44150179064 passed native calibration, protected gateway verification, direct Vault runtime provisioning and the actual user-API private conversion with two-account isolation and all artifact hashes/units. Background reconciliation is enabled and canary cleanup independently confirmed. The production Pages profile and existing bindings are verified. Supplier Parasolid acceptance remains pending the private reference file. See [release-0790.md](release-0790.md), [cad-conversion.md](cad-conversion.md) and [exact credential/profile steps](modal-credentials.md).

## Image to 3D drop zone and Auto Pack for arrays — Auto3D 0.78.0 / Packaging 1.12.0 / Primary Products 0.15.0 / Molded Pulp 0.1.0 (2026-11-17)

Based on main after #138 (0.77.0). Not deployed.

- **Auto Pack for arrays.** A selected group or array is packed as one product: the RSC fits the combined bounds and the carton records every member (`productIds`) for the replay guards. Before, Auto Pack required exactly one selected object, so selecting an array disabled it.
- **Image to 3D drop zone.** The AI viewer becomes a drop zone (click, drag and drop, Ctrl+V paste) in Image to 3D and Multi-image to 3D until a reference is chosen. Finished generations from this window open in the viewer automatically. New command: `ai.reference.add_image`. See [release-0780.md](release-0780.md).

## Modal bridge integration — Auto3D 0.77.0 candidate (2026-11-17)

PR #138 incorporates current main and the Auto pallet work from #139, preserving the connected prompt, branding and Auto Pack release. Packaging 1.12.0, Primary Products 0.15.0 and Molded Pulp 0.1.0 remain intact. The credential bridge has its own [0.77.0 release notes](release-0770.md); the existing 0.75.0 and 0.76.0 release histories are retained. The hosted CAD service and conversion connector continue in this integration candidate. No production app deployment is claimed.

## Auto pallet — Auto3D 0.76.0 / Packaging 1.12.0 / Primary Products 0.15.0 / Molded Pulp 0.1.0 (2026-11-17)

Based on main after #136 (0.75.0). Not deployed.

- **Auto pallet.** The Packaging Auto tab gains an Auto pallet section and button. It column-stacks the selected box on a 40 × 48 × 5 in pallet (blue, brown or black) under a maximum overall height (default 55 in), using a guillotine dynamic-programming layer search that mixes orientations when that fits more. The demo 0201 box gives 20 × 8 = 160 boxes, 54.13 in overall. New commands: `packaging.pallet.plan`, `packaging.pallet.inspect` and `packaging.pallet.generate`. See [release-0760.md](release-0760.md).

## Connected AI prompt, SWIS branding and Auto Pack — Auto3D 0.75.0 / Packaging 1.11.0 / Primary Products 0.15.0 / Molded Pulp 0.1.0 (2026-11-16)

PR #136, based on main after #134 (0.74.0). Stacks #135 (Auto Pack) and #137 (Parasolid converter docs) so they share one CI run and one merge. Not deployed.

- **Connected AI prompt.** The Messenger AI tab and the command bar are one prompt: commands run from either box, other text goes to a connected agent, and Messenger saves commands (✓/✗), messages and agent replies as AI history. `messenger.ai.inspect`, `messenger.ai.respond` and `messenger.ai.history` are direct MCP tools for write grants. See [release-0750.md](release-0750.md).
- **Branding.** The visible name is Auto3D (no "SW"). The SWIS mark with "SW Innovation Systems" is under sign-in on the landing page and in a new grey strip at the bottom right of the main app. Saved-session and Library identifiers are unchanged. See [release-0750.md](release-0750.md).

## Integrated release: level orbit, AI/Library usability, Messenger daily history — Auto3D 0.74.0 / Primary Products 0.15.0 / Packaging 1.10.7 / Molded Pulp 0.1.0 (2026-11-16)

PR #134 stacks the three open drafts so they share one CI run and one merge (#128 and #132 were folded in). Merged 2026-11-16.

- **Level right-drag orbit.** Main-viewer right-drag is a level turntable orbit: left/right turns around the scene up axis, up/down raises or lowers the view (stopping 1° short of the poles), and the camera never rolls or tilts. With a model selected, it still orbits the model's center while keeping the framing. Held X/Y/Z axis rotation, pan, zoom and touch are unchanged; Free orbit now affects touch only. See [release-0740.md](release-0740.md).
- **AI import and Library usability (from #128, prepared as 0.73.0).** Shared hover cue for enabled buttons, an accessible busy indicator through AI model import (in the shared Add path), and visible error feedback for personal/device Library deletion. The duplicate AI project save button is removed; the standard Save dialog offers AI project when completed models are available. Published shared Library remains read-only. See [release-0730.md](release-0730.md).
- **Messenger daily history (from #132, prepared as 0.71.1).** A History button for AI and direct/group messages, grouped by the viewer's local date with paginated older messages (`ui.messenger.history`). It uses the existing membership-protected message store; nothing is moved, deleted or duplicated, and leaving a conversation still removes access. See [release-0711.md](release-0711.md).
- **Auto Pack (from #135).** Packaging Auto tab fits a finite-caliper RSC to the selected static model world bounds with 0.001 inch per-face clearance and an explicit glue-tab reserve. A bottom-flap anchored route folds around the stationary product, with collision auditing, playback controls, Undo and persisted fold metadata. See [release-0750.md](release-0750.md). Candidate, not deployed.
  Implementation `6f9686c`: 910 full-suite tests passed before the final account/session completion guard; 35 focused integration tests passed after that guard and its regression. Also passed 72 MCP tests, lint, website/Pages/standalone Packaging builds, and the production-bundle Auto Pack browser flow (desktop/mobile, transformed bounds, units, creation, cancel, replay, saved summary and Undo). Hosted CI pending; retain draft to conserve Actions quota. Based on main through #133; versions 0.73.0 and 0.74.0 are reserved by separate open workstreams.
- **Lighter CI gate.** Ready PRs run validation plus a 10-test browser smoke suite in one job. The full browser suite runs only with the `full-ci` label or a manual run. `tools/run_browser_suite.mjs` is the shared CI/local runner and writes a commit-tied report. See [actions-cost-control.md](actions-cost-control.md).
- **Local Parasolid converter (from #137).** Docs and an offline converter download; see [parasolid-local-converter.md](parasolid-local-converter.md).

## Add several AI models at once, Mesh dropdown in Details — Auto3D 0.72.0 / Primary Products 0.15.0 / Packaging 1.10.7 / Molded Pulp 0.1.0 (2026-11-16)

Checked creations can be added together (**Add selected**, or **New session** for one new tab). Images are skipped, and one viewer message tracks the batch. In Details, Format, Vertices, Lines and Triangles collapse into a **Mesh** dropdown with a triangle-count summary. See [release-0720.md](release-0720.md).

## AI creations: delete, multi-select, Add/New, thumbnail size — Auto3D 0.71.0 / Primary Products 0.15.0 / Packaging 1.10.7 / Molded Pulp 0.1.0 (2026-11-14)

Latest creations gains per-card delete (confirmed; removed at Meshy, own tasks only with the shared key), multi-select with Delete selected, hover **Add** / **New** on 3D models, an animated download and add message over the main viewer, and a thumbnail size slider in the extended view. The header is about half its previous height. Generate reference views was verified against live Meshy. See [release-0710.md](release-0710.md).

## Messenger multi-user and durable AI history — Auto3D 0.70.3 candidate

Adds server-only membership-scoped direct/group conversations, exact-email lookup with throttling, paginated agent-readable AI history, and browser STT/TTS capability reporting. The production schema and this follow-up have not been deployed. Members may leave; adding or removing others is not yet implemented. Agent origin is client-reported, and prompt-injection detection is not guaranteed. See [messenger-plan.md](messenger-plan.md).

## Messenger recovery — local development

Recovers the floating Messenger UI from #119 onto current main and connects its AI tab to the existing session-only command-bar agent channel. Agent replies appear in Messenger and can be read aloud; the command-bar log is cleared on account change. Direct/group messaging, persistent history, agent conversation permissions and prompt-injection defenses are not complete. Do not describe the implementation as a completed Messenger or deploy it as such. See [messenger-plan.md](messenger-plan.md).

## Model spec default right panel — Auto3D 0.70.0 / Primary Products 0.15.0 / Packaging 1.10.7 (2026-11-13)

Phase 1 of the Model spec redesign: Model data is renamed Model spec and is the default right panel (modules open only from their icons; closing one returns to Model spec). The preview gets Rotate/Update/× actions, generated boxes show a Packaging section with Open in CAD Studio, Fold/Unfold and Packaging Gen tools, and agents use `ui.model_spec.inspect` / `ui.model_spec.preview`. Next: Assign facing placement visual, other module sections, live preview. See [release-0700.md](release-0700.md).

## Movable Object transform panel — Auto3D 0.69.2 / Primary Products 0.15.0 / Packaging 1.10.7 (2026-11-13)

The floating Object transform panel moves by its title (drag or arrow keys), stays inside the viewer, is remembered per device and resets on double-click/Home; agents use `ui.transform_panel.position`. See [release-0692.md](release-0692.md).

## Decimal size entry and AI progress — Auto3D 0.69.1 / Primary Products 0.15.0 / Packaging 1.10.7 (2026-11-13)

Transform Size/Position/Rotation fields keep a typed decimal point (the live update no longer rewrites the focused field). AI Generative shows Sending request → Request processing · NN% → Complete or failed under Generate, scrolls once to the new creation and highlights it while it runs; `ai.workspace.inspect` reports the progress. See [release-0691.md](release-0691.md).

## Mode-first AI Create panel — Auto3D 0.69.0 / Primary Products 0.15.0 / Packaging 1.10.7 / Molded Pulp 0.1.0 (2026-11-13)

The AI Create panel starts with the generation type (Text to 3D, Image to 3D, Multi-image to 3D, Text to image, Texture) and shows only that type's inputs. The "4-view image" checkbox is removed. Meshy multi-view returns usually 3 views, so reference views are now always multi-view inside Multi-image to 3D, with up to 4 reference slots shared with uploads. See [release-0690.md](release-0690.md).

## Unified agent tool and screenshot approval — Auto3D 0.68.0 / Packaging 1.10.7 / Primary Products 0.15.0 / Molded Pulp 0.1.0

Combines read, write and screenshot permissions into one agent connection approval, advertises the complete scope set, and removes the Agent preferences screenshot toggle. Adds effective grant inspection and actionable reconnection guidance for restricted credentials. Old consent forms require a restart; existing tokens are not silently elevated. See [release-0680.md](release-0680.md).

PR #123 also restores a visible window code in the app header, Preferences and MCP connections. The account's connection server issues the single-use ten-minute code and stores its digest; Copy code and New code share the underlying stable commands. Renewal preserves existing pairings. Code state/expiry are inspectable without exposing the credential; code controls are omitted from workspace captures. Before integrating newer main, the follow-up passed 861 application/module tests, 72 MCP tests, application/MCP lint, production/Pages/pilot builds, command-bar checks and live-mode/pilot browser checks of code display, clipboard copy, renewal, used state, mobile fit, RSC generation/dimensions and PNG capture.

Integrates main through #121 (`117d1f2`), preserving the Molded Pulp module from #120 and compact material drawer. Resolves the release/version conflicts at Auto3D 0.68.0, keeps the Molded Pulp 0.67.0 release notes, and maps its commands into the Modules discovery family. Integration validation passed: 876 application/module tests, 72 MCP tests, application/MCP lint and website/Pages builds. Integrated browser verification and hosted CI remain pending.

Integrated live-mode/pilot browser checks subsequently passed for window codes, copying/renewal/used states, mobile fit, RSC generation, dimensions and capture. CI run 43471892517 passed validation but failed the auth browser test's initial alignment assertion. The test sampled panel/button rectangles across different frames of the landing entrance scale; it now reads them together with unchanged tolerances. The new test is being verified before the next complete CI run.

The revised auth browser regression passed locally at 1440px and 390px. CI run 43473762090 passed validation and browser group 3/3, including window-code controls, clipboard/renewal/used states, RSC generation/capture and the Molded Pulp flow; artwork/outro checks also passed in group 2/3 before cancellation. Group 1/3 failed at the Primary Products rectangular-bottle live resize because the Enter action exhausted its default 30-second timeout. Those rebuild-triggering key actions now share the existing 120-second result-check limit; dimension, identity, Undo and validation checks are retained. The full Primary Products desktop/mobile flow passed locally with the original 30-second action limit, including bottle/pouch Enter resizing, exact callouts, identity, Undo/Redo, artwork and invalid-input rejection. Syntax and diff checks passed for the timeout-only adjustment. The next complete CI run is pending.

Local validation: 861 application/module tests, 70 MCP tests and 11 backend tests passed; application/MCP lint, production license checks and audit (zero vulnerabilities) passed. Engine, engine-module, website, Pages and isolated MCP builds passed, including 99-package MCP license verification. Browser checks passed for OAuth consent/callback/token exchange; live-mode and isolated-pilot assets with actual 304.8 mm inside-dimension RSC generation, dimension verification and PNG capture through the browser bridge; workspace capture privacy/logout; command bar/registration UI; and desktop/mobile artwork/outro playback. An initial new UI assertion used exact text on a row containing its Revoke button; its selector was corrected and both access flows passed. The preceding release's CI artwork test could overshoot the brief kraft-only hold while waiting for a protocol round trip; it now pauses in the browser, and desktop/mobile checks passed. Hosted CI, production rollout and real-client reconnection remain pending.

## Compact material drawer — Auto3D 0.67.1 / Primary Products 0.15.0 / Packaging 1.10.7 / Molded Pulp 0.1.0

Shortens the advanced material drawer and labels the refraction setting IRO. The drawer content remains scrollable. After merging main through #120 at code commit 9845f03, lint, 876 unit/integration tests and production website/Pages builds pass. Earlier desktop/mobile material browser coverage passed for the unchanged drawer. Candidate, not deployed.

## Landing fade and loop pause — Auto3D 0.66.1 / Packaging 1.10.7 / Primary Products 0.15.0

Adds a one-second fade after the complete material study, followed by a two-second empty hold before the introduction restarts. The full loop is 44 seconds. Reduced motion and stage selection retain a visible completed pack. See [release-0661.md](release-0661.md).

## Bottle contents, optical walls and editable labels — Auto3D 0.66.0 / Primary Products 0.15.0 / Packaging 1.10.7

Stacked in draft #116, following #110 (merged through #109). Adds wall callouts, synchronized glass refraction/absorption, cavity-conforming static contents, and live image/SVG/text label authoring in Edit model. CAD layers remain untouched. Includes main through #118 (`d3d1a47`), preserving the printed-packaging landing, folding closeup, Meshy Workers fix and agent command bar. Latest conflict-resolution checks: 860 unit/integration tests, lint and production/Pages builds passed. Earlier validation includes 66 MCP tests, engine/module builds and profile/contents plus command-bar browser regressions; see [release-0660.md](release-0660.md) for commit scope. Hosted full-suite results remain outstanding while Actions quota is exhausted. Not deployed.

## Printed packaging and material review — Auto3D 0.65.4 / Packaging 1.10.7 / Primary Products 0.14.0

After folding, the hero applies black technical artwork to kraft, wipes into a white multicolor liner, turns the carton to the right and draws material leaders for the liner, fluted core and visible molded pulp. The large centered fit and compact banner remain; the shared loop is now 41 seconds. See [release-0654.md](release-0654.md).

## Meshy calls work on Cloudflare — Auto3D 0.65.3 / Primary Products 0.14.0 / Packaging 1.10.7 (2026-11-12)

Fixes the long-standing production Meshy failure. Cloudflare Workers reject `fetch(..., { redirect: 'error' })`, so every proxied Meshy call and key test threw before reaching Meshy. That surfaced as "Could not reach Meshy" and "Submission response was lost". Calls now use `redirect: 'manual'` and refuse redirects. Reproduced and verified in `workerd`. See [release-0653.md](release-0653.md).

## Folding box closeup — Auto3D 0.65.2 / Packaging 1.10.7 / Primary Products 0.14.0

Keeps the close motor, half-size pulp and 35% dieline shots, then eases inward during folding to a centered closed pack filling 96% of the window. The finished fit follows the pack's gentle rotation through cutaway. Open flaps may crop without triggering another pullback. See [release-0652.md](release-0652.md).

## Agent messages in the command bar — Auto3D 0.65.1 / Primary Products 0.14.0 / Packaging 1.10.7 (2026-11-12)

Command bar text for agents (`@agent …`, or any non-command text while Live Control is connected) is logged for `ui.command_bar.inspect`, and agents reply in the status line above the box with `ui.command_bar.respond`. Adds `selection.clear`, and the Agent access screenshot checkbox now applies immediately and shows the current setting. See [release-0651.md](release-0651.md).

## Live product profile editor — Auto3D 0.65.0 / Packaging 1.10.7 / Primary Products 0.14.0

Edit model opens a split profile/3D workspace. Dimension callouts commit on Enter, preserving labels, custom materials, placement and Undo. Existing 3D controls stay on the original canvas. Includes main through #112 (horizontal orbit and fixed-scale landing fixes); CAD integration remains paused. See [release-0650.md](release-0650.md). Candidate, not deployed. PR #110 also consolidates Actions validation and documents draft batching; see [Actions cost control](actions-cost-control.md).

## Staged hero pullbacks — Auto3D 0.64.3 / Packaging 1.10.7 / Primary Products 0.13.0

Preserves the close motor opening, eases back to half its apparent size as molded pulp appears, then to 35% when the carton appears. Both moves use the presentation clock and the motor as the framing reference; the box view holds through folding and cutaway. See [release-0643.md](release-0643.md).

## Fixed motor-scale hero — Auto3D 0.64.2 / Packaging 1.10.7 / Primary Products 0.13.0

Holds the landing camera at the completed motor's opening framing for the entire sequence. Pulp and carton geometry may crop outside the window without shrinking or recentering the motor. Stage jumps, replay and reduced motion retain the same view; viewport resizing refits only the original motor. This supersedes the automatic packaging fit from 0.63.1. See [release-0642.md](release-0642.md).

## Horizontal orbit — Auto3D 0.64.1 / Packaging 1.10.7 / Primary Products 0.13.0

Prevents camera roll during horizontal orbit while preserving selected-object focus, pan and axis constraints. See [release-0641.md](release-0641.md).

## Meshy workflows, revisions and AI viewer — Auto3D 0.64.0 / Primary Products 0.13.0 / Packaging 1.10.7 (2026-11-12)

Adds Multi-image to 3D, current Text to image models and options (multi-view, background removal), texture prompts, revisions for every completed creation type, a 2D image viewer, studio lighting with pan in the 3D preview, and resilient thumbnails. Meshy has no API for assisted prompts. Verified live against Meshy through the real Pages Function in a local browser. Administrators can save an encrypted shared Meshy key in Auto3D that every account without a personal key uses (20 generations per account per hour). See [release-0640.md](release-0640.md). Merged in PR #105 and deployed to production on 2026-11-12 (deploy run 114, post-deploy checks passed). An administrator still needs to save the shared Meshy key in Auto3D.

## Larger centered landing animation — Auto3D 0.63.1 / Packaging 1.10.7 / Primary Products 0.13.0

Fits the actual visible surfaces more closely and centers their projected silhouette in the animation window. Damped camera motion follows the growing pulp sheets, expanding carton blank and closing folds. Pause freezes the camera; stage selection, resize and reduced-motion stills fit immediately. See [release-0631.md](release-0631.md).

## Agentic landing and existing sign-in — Auto3D 0.63.0 / Packaging 1.10.7 / Primary Products 0.13.0

Replaces the welcome scene with the approved compact floating banner: frame flash, descending content and sign-in, typed headline, engineering-sketch logo and a 35-second product-to-packaging sequence. Exactly two reinforced formed-pulp cradles protect the motor; the camera fits current geometry around the centered product. The glass prompt is presentation only. The existing AuthService, approved-account routes, saved-session Continue, recovery and logout flows remain in use. Ported onto current main after #106 to preserve all module updates. See [release-0630.md](release-0630.md) and [entry implementation](engineering-landing.md).

## Primary Products realism — Auto3D 0.62.0 / Primary Products 0.13.0 / Packaging 1.10.7 (2026-11-12)

Stacked on #103. Adds detailed construction across the 43-design catalog, material grain/bump/roughness, translucent presets, clearcoat, label finishes/offsets and proportional resizing. CAD integration is paused at user request; the local preparation checkpoint remains separate. See [release-0620.md](release-0620.md) and [reference research](primary-product-realism-research.md). Not deployed.

## Flat-bottom pouches, zippers and spouts — Auto3D 0.61.0 / Primary Products 0.12.0 / Packaging 1.10.7 (2026-11-12)

Pouch construction adds **Flat-bottom (box)** pouches that stand on a W × L base with full-depth side gussets. Any pouch can have a **reclosable zipper**, and stand-up or flat-bottom pouches can have a **center or corner spout** with a cap; H includes the spout. Five designs join the Pouches drawer. See [release-0610.md](release-0610.md).

## Stand-up pouches — Auto3D 0.60.0 / Primary Products 0.11.0 / Packaging 1.10.7 (2026-11-12)

Pouches gain a **Pouch style** of Pillow or Stand-up. A stand-up pouch opens into a flat elliptical bottom gusset as deep as the filled depth (L), so it stands, and tapers to the top seal. Five stand-up designs are in the **Pouches** drawer. Generated products are named by their construction. `primary.configure` accepts `pouchShape { style, gussetMm }`. See [release-0600.md](release-0600.md).

## Full access on the consent page — Auto3D 0.59.1 / Primary Products 0.10.0 / Packaging 1.10.7 (2026-11-11)

The OAuth consent page now offers **Full access** (`auto3d.write`) and **Screenshots** (`auto3d.capture`), both ticked by default whatever the client requested, so a client asking only for `auto3d.read` can still be granted every tool. Unticking narrows the grant. Existing read-only grants must be revoked and reconnected. See [release-0591.md](release-0591.md).

## Clamshell catalog, advanced labels and clear surfaces — Auto3D 0.59.0 / Primary Products 0.10.0 / Packaging 1.10.7

Adds the fourth Clamshell product card, combined food/retail drawer, cyan drawings and artwork in the advanced material editor. Clear glass/PET adds a physical-material pipeline and closed bottle cavities. See [release-0590.md](release-0590.md) for rendering and geometry limits. Not deployed.

## Compact design drawer header — Auto3D 0.58.2 / Primary Products 0.9.1 / Packaging 1.10.7 (2026-11-10)

W/L/H inputs move to the left of a one-row drawer header with an inline status (no generic completion text); thumbnails drop their bracket callouts. See [release-0582.md](release-0582.md).

## MCP write scope advertised — Auto3D 0.58.1 / Primary Products 0.9.0 / Packaging 1.10.7 (2026-11-10)

MCP clients (including Claude) received read-only grants because `/mcp` advertised only `auto3d.read` in its resource metadata and 401 challenge, so the 284-command catalog could be browsed but not run. The resource now advertises `auto3d.read auto3d.write`, and write-gated calls from a read-only grant return an MCP step-up `insufficient_scope` challenge. Existing read-only grants must re-authorize. The viewer command bar now has a × and a Command bar button at the bottom of the tool strip (`ui.command_bar`); MCP connections lists only active registrations and "Connect this window" is renamed Live Control. See [release-0581.md](release-0581.md).

## Non-round bottles, fit on generate, framing-preserving orbit — Auto3D 0.58.0 / Primary Products 0.9.0 / Packaging 1.10.7 (2026-11-10)

Oval and rounded-rectangle bottle sections (lofted body, arc-length labels, independent W/L), three new designs (33), new products framed to fit the window, and right-drag orbiting around the selected object without re-aiming the camera. See [release-0580.md](release-0580.md).

## Right-drag orbit, live new-box dimensions and 3D product callouts — Auto3D 0.57.1 / Packaging 1.10.7 / Primary Products 0.8.1 (2026-11-10)

Main-viewer right-drag rotates around the selected model again (the 0.53.1 sideways pan is reverted; vertical still tilts). Enter on the Packaging Box Dimensions W/L/H fields resizes the selected generated box live in the chosen ID/OD/score basis (one Undo step), or generates the current style when no box is selected. Generated products carry W × L × H callout brackets in 3D (definition-exact, editable by double-click, toggle `primary.callouts.set`). See [release-0571.md](release-0571.md).

## Parametric product design drawer — Auto3D 0.57.0 / Primary Products 0.8.0 / Packaging 1.10.6 (2026-11-10)

Design cards are equal-size generate buttons (at most ten per row) in a 30% shorter drawer, with W × L × H bracket callouts on thumbnails and the profile drawing. W × L × H fields accept manual input; Enter rebuilds the selected generated product live (one Undo step). New `primary.designs.generate` and `primary.dimensions.set`; catalog grows to 30 designs. `ai-extended` joins CI (65 browser tests) after replacing no-op async `waitForFunction` waits in it and eight other tests. See [release-0570.md](release-0570.md).

## Browser regression suite repaired — Auto3D 0.56.1 / Packaging 1.10.6 / Primary Products 0.7.0 (2026-11-10)

The 23 stale browser tests now pass against current behavior and joined the CI `browser` job (64 tests). Fixes the standalone Packaging preview's fold/unfold completion error, rejects an explicitly requested 0202 overlap that does not fit instead of replacing it, and reports successful engineering-linked dimension edits. `ai-extended` and `mcp-access` remain outside the job. See [release-0561.md](release-0561.md).

## Product design catalog — Auto3D 0.56.0 / Primary Products 0.7.0 / Packaging 1.10.5

Adds six categories, 24 sourced illustrative presets, the animated bottom design drawer, rounded/tapered closed clamshell cavities and top/bottom artwork. Expands category finish materials and shared agent/MCP commands. See [release-0560.md](release-0560.md) and [research and remaining gates](primary-product-catalog-research.md). PR #93 is merged into #91. PR #91 incorporates main after merged Packaging #92, retaining both command sets and Packaging 1.10.5. Not deployed.

## Bottle profile controls — Auto3D 0.55.0 / Primary Products 0.6.0 / Packaging 1.10.4

Adds editable shoulder, neck and cap dimensions with real geometry, preserved optional authoring data and safe artwork fit. See [release-0550.md](release-0550.md). [Primitive/Boolean research](primitive-solid-editing-research.md) defines the proposed next solid-editing track. Based on main after merged #90; not deployed.

## CAD designer updates — Auto3D 0.54.1 / Packaging 1.10.5 / Primary Products 0.5.0

Inside/outside face and measurement views, movable 3D scene preview, flute direction control, multi-line process assignment and 1:1 EPS export. Artwork import and automatic fold-rig reconstruction remain pending. See [release-0541.md](release-0541.md).

## Planar dimension brackets — Auto3D 0.54.0 / Packaging 1.10.4 / Primary Products 0.5.0

Replaces camera-dependent pixel placement with adjoining-plane 3D placement. Adds editable generated-box OD (folded) and ID (CAD), semantic rebuild/unfold links, Undo and shared MCP commands. See [release-0540.md](release-0540.md). PR #90, updated with merged #89; not deployed.

## Landing sign-in, right-drag sideways pan, closer fold framing — Auto3D 0.53.1 / Packaging 1.10.4 / Primary Products 0.5.0 (2026-11-09)

The welcome scene and sign-in are one landing page that waits for the user to sign in or continue with a saved sign-in (`auth.continue`). Main-viewer right-drag left/right now pans the camera sideways instead of orbiting; vertical right-drag still tilts and the mini viewer keeps full orbit. Fold/unfold auto-fit frames the current pose's visible meshes with a projected crop and re-frames the finished box (closed 0201 box: 18% × 24% of the view → about 53% × 64%). Seven browser tests now wait for sign-in after the welcome screen; `selected-orbit` and `fold-camera-fit` join CI. See [release-0531.md](release-0531.md).

## Source-linked model dimensions — Auto3D 0.53.0 / Primary Products 0.5.0 / Packaging 1.10.4

Adds the edge-drag dimension tool, live canonical source references and high-contrast brackets. Renames Meshes to Layers and adds a Dimensions visibility/list row, history and file/recovery persistence. See [release-0530.md](release-0530.md). Based on merged #86; not deployed.


## Browser CI and settled view commands — Auto3D 0.52.1 / Packaging 1.10.4 / Primary Products 0.5.0 (2026-11-09)

Fixes the first CI run of the browser job (missing production/Pages/MCP builds, a disabled sign-in wait in two tests) and makes `view.focus`, `view.fit` and `camera.activate` return after the camera settles. Packaging 1.10.4 keeps board-surface controls in step with the editor's busy state. Hosts all four format libraries with the site (Draco, rhino3dm, occt-import-js, web-ifc) and removes cdn.jsdelivr.net from the CSP. The 36-test CI browser list passes locally from a clean build. See [release-0521.md](release-0521.md).
## Primary Products materials and artwork — Auto3D 0.52.0 / Primary Products 0.5.0 / Packaging 1.10.3

Adds the shared H × W × D row, adjacent native color swatch, category PBR presets and local PNG/JPEG/WebP label import with actual surface application. Original embedded pixels and physical label descriptors survive file/recovery and portable image/material export. See [release-0520.md](release-0520.md). Not deployed.

## Repair release — Auto3D 0.51.0 / Packaging 1.10.3 / Primary Products 0.4.0 (2026-11-09)

Fixes the 2026-11-06 review findings: MCP account lockout after ~1000 commands, window disconnect on any failed command, generic MCP errors, grant loss during identity outages, stored XSS through model/material names, missing CSP, wrong `mutates` flags, unbounded schemas, shared-key Meshy task visibility, and browser tests stalled at the welcome screen. Adds `macro.cancel`, `session.rename`, `session.recovery.discard` and `object.user_data.delete` (261 commands). Draco and rhino3dm import libraries are now hosted with the site; STEP/IGES and IFC libraries remain on the CDN pending a license decision. See [release-0510.md](release-0510.md) and the [repair plan](repair-plan.md). Real-client MCP production verification remains pending.
## MCP connection display — Auto3D 0.50.2 candidate

Connection and administrator lists show client labels and status without harness labels. Existing grants remain revocable.

## Standard MCP consent — Auto3D 0.50.1 / Packaging 1.10.3 / Primary Products 0.4.0

PR #82 removes Agent connection instructions, registration/harness inputs and window-code controls from the dialog. OAuth consent derives connection labels from client metadata and asks only for Allow/Deny. Browser sharing, screenshot opt-in and revocation remain available. See [release-0501.md](release-0501.md).

## Generate readiness and pillow pouches — Auto3D 0.50.0 / Primary Products 0.4.0 / Packaging 1.10.3

Renames Add to session to Generate and refreshes module availability when editor operations finish, with visible blocked-state feedback. Adds opaque pillow-pouch geometry, dimensions, front/back zone descriptors and the shared generate/edit/history/archive workflow. See [release-0500.md](release-0500.md). Not deployed.

## Meshy reliability — local candidate

Transient polling failures retry, creation history loads concurrently with partial results, and uncertain submissions warn against duplicate paid tasks. The production connection failure remains undiagnosed and live verification is pending. See [Meshy reliability review](meshy-reliability-review.md).

## MCP connection before window pairing — Auto3D 0.49.2 / Packaging 1.10.3 / Primary Products 0.3.0

OAuth approval no longer requires an app-window code. Live control still requires a separately selected or paired window. Real-client production verification remains pending. See [release-0492.md](release-0492.md).

## Branded agent consent — Auto3D 0.49.1 / Packaging 1.10.3 / Primary Products 0.3.0

The agent authorization page uses Auto3D branding and requires a current app-window code for approval. See [release-0491.md](release-0491.md).

## Opaque Primary Products scene workflow — Auto3D 0.49.0 / Primary Products 0.3.0 / Packaging 1.10.3

Adds opaque bottle/can generation, selected-definition loading and atomic rebuild with Undo/Redo. Shared strict commands drive UI actions; scene units, account/read-only guards, versioned archive definitions and recovery are covered. Glass generation remains blocked; profile/label-zone UI is illustrative and artwork is pending. See [release-0490.md](release-0490.md).

## Primary Products geometry — module 0.2.0 / Auto3D 0.48.0 / Packaging 1.10.3

Independent bottle/can presentation meshes and physical label-zone descriptors extend the panel stack. No scene insertion or actual artwork/glass rendering is enabled. Draft PRs skip costly CI/MCP jobs until ready for review; production checks remain. See [primary-products-geometry.md](primary-products-geometry.md).

## Primary Products UI shell — Auto3D 0.48.0 / Packaging 1.10.3 / Primary Products 0.1.0 (2026-11-04)

Adds Primary Products directly below Packaging within the same outlined module rail group. Independent module-owned compact/extended UI supplies bottle/can cards, canonical-mm draft dimensions, surface controls and front/wrap label zones with an explicitly illustrative SVG profile. Add to session is disabled until generator work lands. Drafts survive panel changes, reset on account changes and respect account/read-only/busy guards. No scene or camera changes, artwork uploads or paid calls occur.

The shared shell offers opt-in animated entry/exit with latest-action cancellation and reduced-motion fallback; Primary Products uses it while existing modules retain their behavior. Separate JS/CSS assets load on demand and are included in release hash verification. Stable commands are `ui.primary_products`, `primary.inspect/configure/reset` and existing `ui.module.mode`. Website/dev builds include independent module assets. See [primary-products-ui.md](primary-products-ui.md) and [release-0480.md](release-0480.md).

Validation: 718 app/module tests, 26 MCP tests, 11 backend tests, lint, independent/module/website/Pages builds and production audit (zero vulnerabilities) pass; desktop/mobile Chromium verifies rail order/outline, lazy loading, draft edits, compact/extended/close motion, rapid transitions, reduced motion, unit conversion and unchanged imported-model/camera state. The initial browser fixture captured the baseline before asynchronous model import finished; a bounded import-completion poll corrected the fixture without changing application behavior or increasing timeouts.


## MCP reconnect and grant lifecycle — proposed

New agent registrations use renewable refresh credentials; the window bridge retries transient disconnects and idle pairings expire after one hour. See [MCP pilot](mcp-pilot.md) for reauthorization, timing, browser and harness limitations. Deployment updates the private broker before the Pages app. Live client verification is still required. The headless tier stores isolated FEFCO score-to-score CAD drafts and account-owned revision-checked CAD projects; full headless scene, rendering, import/export and Library support remain pending; see [headless build list](mcp-headless-roadmap.md).

## Build list: Library sharing optimization

Pending: implement reviewed mobile/desktop share variants and an explicit optimization choice; preserve saved presentation, quota accounting and revocation. See [share optimization review](share-optimization-review.md). Current size warning shares the original only.

## Selected-object focus — Auto3D 0.47.6 / Packaging 1.10.3

Focus frames the combined visible selection and right-drag targets that selection’s center, including groups. See `docs/release-0476.md`.

## Welcome screen — draft Auto3D 0.47.5 / Packaging 1.10.3

Restore the animated startup welcome and wait for an explicit click or keyboard activation before beginning the authentication flow. A remembered login can restore after continuing. The temporary 3D renderer is disposed when the splash closes. See `docs/release-0475.md`.

## Meshy connection diagnostics — draft Auto3D 0.47.4 / Packaging 1.10.3

The live connection test reported a generic failure, which does not identify whether the key is missing or rejected, encrypted storage is unavailable, or the provider request failed. This draft adds a key test that does not use storage, plus separate sanitized error states for the saved-key path. It does not remove encryption or claim the production failure is resolved. See `docs/release-0474.md`; live verification with the account holder remains required after review and deployment.

## Personal Meshy keys — Auto3D 0.47.3 / Packaging 1.10.3 (2026-11-03)

Release candidate based on deployed 0.47.2 (`075f74d`), preserving current OAuth/MCP integrations. Adds masked interactive personal key save/replace/test/remove, account-bound AES-256-GCM storage in dedicated private R2 buckets, credential-free status commands and explicit proxy preference/failure behavior. Production/preview bindings and separate encryption secrets are configured; no database migration is needed. Validation: 710 app/module tests, 23 OAuth/MCP tests, 11 backend tests, lint, production dependency audit (zero vulnerabilities), dependency licenses, website/Pages build and desktop/mobile credential UI checks pass. Deployment now also checks the served Meshy UI/commands and unauthenticated credential-route denial. See [release-0473.md](release-0473.md) and [meshy-api-keys.md](meshy-api-keys.md).


## Preview WebGL context cleanup: Auto3D 0.45.0 / Packaging 1.10.2 (2026-10-28)

The reported white viewer console showed repeated `Too many active WebGL
contexts` warnings in `UpdateModelPreview`, followed by main renderer context
loss. Temporary preview cleanup now releases browser contexts explicitly, and
diagnostics distinguish intentional preview cleanup from unexpected losses.
Model-preview setup failures also clean up the partial preview. A Chromium
regression creates 25 successive model previews, keeps only three contexts live,
then folds and zooms without losing the main context or producing a white frame;
intentional releases do not create false errors. The full suite passes 687
tests. See release-0450.md. Local work; not deployed.

## Fold camera and Packaging cleanup: Auto3D 0.44.0 / Packaging 1.10.2 (2026-10-28)

Fold framing uses the current object pose with tighter fit instead of framing
the entire unfolded sweep throughout playback. Manual scrubbing leaves camera
position and zoom intact; Focus uses the selected object's visible bounds.
Exposed flute paper has stronger contrast. Packaging Gen removes the repeated
selected-box heading, description, dimension summary, measurement shortcut and
helper text while retaining dimensional and board controls. See release-0440.md.
Validation: 686 unit/module tests pass, including selected-object visible
bounds, tighter camera framing, manual scrub without camera changes and edge
contrast. Chromium verifies the slider, command scrubbing and manual timeline
seeking, CAD invariance, and the requested panel text removal. Local work; not deployed.

## Multiwall appearance and glued score: Auto3D 0.43.0 / Packaging 1.10.1 (2026-10-28)

The edge texture now depicts continuous fluted media and intermediate liners
for EB, BC, ACA and BCB, with approximate individual wave periods. The glued
tab uses a smaller display crease and a presentation-only hinge adjustment,
while collision geometry and CAD remain unchanged. See release-0430.md.
Browser verification renders BC and BCB boxes through multiple fold poses and
checks that CAD measurements stay unchanged; captures are in
`work/multiwall-review/`. The full suite passes 682 tests. Local work; not yet deployed.

## Board-driven dimensions: Auto3D 0.42.0 / Packaging 1.10.0 (2026-10-27)

The new-box panel now offers inside (default), outside and score dimension
bases. For ID/OD presets it resolves score distances using the same material
factors used by the CAD Measurement layer, and generates both model and CAD
from that result. Generated measurement defaults are inside; saved bases are
retained. Board changes on a selected generated box hold the selected basis,
rebuild its CAD and 3D model, and support Undo. OD and non-0201 ID targets
require explicit converter allowances; uncalibrated zero factors are rejected.
Score mode remains available for generating designs before those allowances are
entered. Multiwall textures illustrate EB, BC, ACA and BCB layers, and the board
catalog accepts ACA and BCB nominal starting records. See board-database.md for
limitations. This is local work, not a production release.

Validation: 681 unit/module tests pass. Desktop/mobile browser board-database
regression passes using the new ID selector, ID/score round trip and actual RSC generation, board
catalog save/reopen, linked model update, measurement edits and Undo/Redo.
Software-rendered scene operations were slow but completed without changing
the test assertions. The first full run found the newly added command absent
from the generated catalog, and the version-bump run found one old version
assertion; both were corrected before the passing run. See release-0420.md.

## Packaging control cleanup: Auto3D 0.41.0 / Packaging 1.9.1 (2026-10-27)

[PR #46](https://github.com/yuttana858/Auto3D/pull/46), branch `feat/packaging-panel-cleanup`, starts from merged PR #45 (`d05e9e7`); not deployed. AI/Packaging occupy a separately colored rail group; Undo/Redo move to the toolbar below the logo. Removes repeated preset categories, unit/helper paragraphs, Top flaps text (retaining the accessible selector), Equal-depth description, idle playback space and CAD profile heading/summary. SVG/DXF downloads share a row. A single fold button starts the selected route, pauses and resumes while busy, then switches Fold/Unfold when committed. `packaging.fefco.toggle` exposes the same guarded service; legacy explicit commands remain. Board-grade documentation distinguishes tested ECT from paper basis weights without inventing certified database entries. See [release-0410.md](release-0410.md) and [board-database.md](board-database.md). Validation: 673 unit/module tests pass, including a deterministic mid-fold toggle/pause/resume/history check. Focused cleanup browser checks pass for desktop/mobile, toolbar history, text removal, grouped rail controls, side-by-side downloads, CAD-exact folding, pause/resume and cancel. The full preset browser regression also passes all four styles, exact saved CAD, folding/assembly, pause/resume, cancel, Undo and mobile. Browser fixtures await asynchronous read completion and isolate folding after the preset/history assertions; no timeouts were increased. The first GitHub validation hit the existing cold board-appearance test timeout. Its initial board/texture construction is now a separate setup hook, retaining the default timeout and every persistence/Undo assertion; the focused cold-fixture check passes. Lint, website, independent Packaging and Pages builds pass. Actual UI preview: `work/packaging-cleanup-empty.png`.


## Full-width modules and AI projects: Auto3D 0.40.0 / Packaging 1.9.0 (2026-10-27)

Candidate on `feat/full-width-ai-workspace`, based on merged PR #44 (`b37f4e6`); not deployed. All extended modules use one full-viewport modal shell with a left slide, reduced-motion support and background pointer/focus/scene-shortcut isolation. AI has an independent center viewer, bottom creation history, right generation controls and top Add to session / Library project actions. Meshy Image to 3D, Text to Image, Retexture, humanoid Rigging and Animation join existing Text to 3D preview/refine. Real textured/animated GLB fixtures verify viewer, archive and session handoff, with mocked provider/account APIs and no paid tasks. Projects download completed models, retain original GLBs/materials/scales, and reopen from file or owned Library without expired links. Shared archive boolean-map parsing and embedded animation blob textures are fixed. Account identity is checked again after thumbnail preparation. Commands/catalog and docs are updated. See [release-0400.md](release-0400.md) and [ai-generative.md](ai-generative.md). Validation: 673 unit/module tests passing; final AI and independent-module browser regressions pass on desktop/mobile; lint, website, standalone Packaging and Pages builds pass. Agent schemas/catalog checks and account-switch tests pass. Actual UI capture: `work/ai-review/ai-extended.png`; the displayed model is a local textured GLB test fixture. No live Meshy credits were used. An initial concurrent run hit an existing cold board-texture timeout; the final serial suite passed without increasing limits.


## Board catalog, selected-object orbit and popup readability (0.39.0 / Packaging 1.9.0, 2026-10-27)

Candidate: W/L/H on one row, grouped Board selector instead of right-panel caliper inputs, module-owned CSV editor and account-scoped revision-checked catalog saves. Existing boxes retain material snapshots; selected-board application and engineering-linked dimension edits preserve identity/CAD and Undo. Also adds selected-object right-drag pivot without a framing snap, removes redundant actions from the vertical rail, and increases popup text by exactly 3px. See [release-0390.md](release-0390.md) and [board-database.md](board-database.md). Validation: 667 unit/module tests pass. Desktop/mobile board browser checks pass for W/L/H layout, flute groups, precise caliper, CSV save/revision/reload, unchanged existing material snapshots, selected-board Undo and engineering dimension edits. Selected-orbit/tool-strip/array-font browser checks pass, including dynamic text and mobile. Separate legacy/render-window typography checks pass without compounding fonts or changing SVG annotations. Lint, website, independent Packaging and Pages builds pass. Database metadata and unchanged security advisors verified. An initial full run found an out-of-date command catalog; regeneration and the final full run pass. UI/API not deployed.

The backward-compatible database prerequisite `20261027185638_account_board_catalog` is applied. Metadata verification: nullable JSONB column and shape constraint present, RLS enabled, zero browser table grants, security advisor findings unchanged. No account catalogs were written during development. Supabase changelog fetch was blocked by the network (403); current provider documentation was retrieved through its docs connector before implementation.

PR #43 merged as `aa3263cb73f0f37bcf2c36409f45346af138ef9b` (Auto3D 0.38.0 / Packaging 1.8.0). Deployment status is separate from merge status.

## CAD Apply, independent module panels and authoring tools (0.38.0 / Packaging 1.8.0, 2026-10-27)

Development candidate in [PR #43](https://github.com/yuttana858/Auto3D/pull/43): AI/Packaging split into independently owned panels, AI above Packaging in the rail, shared minimal/extended/closed chrome for top-level docks, and matching left/right menu typography. Packaging extended mode places generation and selected-box controls side by side. See [module-panels.md](module-panels.md). Also includes default arrow, pen, Ctrl/Cmd multi-selection, line type selector, crease/perforation process settings and explicit Apply to 3D. Supported generated folds preserve their state; arbitrary edited dielines require explicit Flat board Apply because custom hinge inference is not implemented. Identity/materials/placement/Undo and manufacturing metadata persistence are covered by integration checks. Removed the requested upload and embedded-animation help text; fixed password-eye contrast. The user chose existing admin password resets instead of SMTP because no owned domain is available. Login now points Forgot Password to the administrator, removes pending-email and startup service-unavailable notices, and keeps explicit sign-in failures actionable. Existing recovery endpoints remain for future use. See [release-0380.md](release-0380.md). Validation: full suite 656 passing, including independent module-state/command tests and CAD Apply/session-change checks; independent module panel browser checks pass for toolbar order, lazy loading, modes, typography, model preservation and mobile. CAD browser flow and desktop/mobile login checks passed in the first candidate commit. Lint, website, standalone Packaging and Pages builds pass. Earlier concurrent browser/unit runs hit existing 2-second cold texture timeouts; the serial full run passed without changing those limits. Panel follow-up: the existing preset browser regression passes all four styles, uniform card layout, generation Undo/Redo, closed RSC unfold to the exact CAD, pause/resume, assembly, cancellation, busy guards and mobile. The first attempt timed out during concurrent builds; the serial browser rerun passed without increasing timeouts. Final panel checks also preserve the camera and object metadata and show no mobile overflow in Packaging or Model data. Not deployed.

Production is Auto3D 0.37.4 / Packaging 1.7.3: PR #42 merged as `f4cc2949b5c4e8c914bd71f24df19757be874517`. Deployment workflow 40391392591 attempt 2 passed tests, upload and served-version/hash checks; Cloudflare canonical deployment `f4bd8dd1-008b-4abd-85c4-eb7a402ab39c` succeeded on 2026-10-26. The previous attempt failed a cold texture test timeout; the job retry passed without bypassing checks.

## Saved RSC joint compatibility (0.37.4 / Packaging 1.7.3, 2026-10-26)

PR #41 is merged and Cloudflare reports successful canonical deployment of its exact merge commit. The user's screenshot shows a dark rounded bridge and a corner gap on 0.37.3. A reproduced host-side compatibility defect maps a new outer-liner bridge to the old saved joint's exposed-edge GPU slot. Missing facing slots now resolve to the same object's actual panel materials; no canonical data, artwork or saved Library file is rewritten. A separate closed-RSC archive browser regression covers reopening and appearance Undo. See [release-0374.md](release-0374.md). A closed-RSC browser capture also exposed reversed top-fold winding, which inverted lighting with two-sided materials. Winding now agrees with outward normals across all folds; playback updates corresponding UVs. The prior open-box review missed the closed top-fold case. Validation: 648 unit/module tests, lint, website, independent Packaging and Pages builds pass. Legacy and fresh closed-RSC archive/browser cases both pass appearance editing/Undo with unchanged CAD dimensions and no context loss. The initial parallel unit/browser run hit timing limits; the final serial run passed without increasing timeouts. The fix is in [PR #42](https://github.com/yuttana858/Auto3D/pull/42) and is now live (deployment evidence above).

## Corrugate texture continuity: Auto3D 0.37.3 / Packaging 1.7.2 (2026-10-23)

Added finite display score bands, adjoining liner material continuity, a shared edge/specimen flute phase, measured paper proportions in edge maps, finer tileable paper defaults and textured cut faces on the actual medium specimen. Erected FEFCO outer/inner facing assignments are corrected. Default edge maps refresh on material rebuilds while preserving UV edits and custom maps. CAD coordinates, collision solids, dimensions and exports remain canonical. See [board-surface-appearance.md](board-surface-appearance.md) and [release-0373.md](release-0373.md). PR #40 is merged; these texture changes are in [PR #41](https://github.com/yuttana858/Auto3D/pull/41) and are included in current production.

An actual four-view Chromium render is saved at `work/texture-review/rendered-review.png` and was displayed in chat. The main viewer control regression passes Enable off/on, maximum bow/softness/compression, grain regeneration and intermediate-fold toggles without page/console errors or context loss. Validation: 644 unit/module tests, lint, website, independent Packaging and Pages builds pass. The 20-box array regression retains 63 geometries and 25 textures through repeated edits, with no context loss. Recognized default edge refresh retains manual UV transforms; custom-named edge maps are covered by preservation tests.

## Mini viewer saved presentation (0.37.2 / Packaging 1.7.1)

Implemented saved-camera restoration with legacy fallback, Reset view, explicit portable background capture, default dome/gradient/grid and packaged HDRI/scene-effects restoration. See [release-0372.md](release-0372.md). No production deployment of this change yet. Fit all additionally uses actual visible world-space geometry and 1.2× tighter framing with a no-crop bound, shared by main and mini viewers. Space + left-drag now pans without selecting or transforming models; text/control input is excluded and focus loss clears the gesture. Trackpad pinch and two-finger touch zoom use half sensitivity; normal wheel/pan remain unchanged. Validation: 637 unit/module tests pass; the mobile Chromium saved-camera/reset check passes for default and HDRI scenes with shadows/reflections and resizing. Lint, website and Pages builds pass.

## External viewing production activation (2026-10-21)

PR #38 is merged and Auto3D 0.37.1 / Packaging 1.7.1 is deployed at commit `c8b26ed3d91b101db95ac774efa95146d9f60395`. Cloudflare and Supabase connector access is restored. Applied the reviewed `audience_library_sharing` migration (production history version `20261021205006`, corresponding to source migration `20261020223655`), configured a securely generated server-only secret and enabled the production audience flag while preserving existing Supabase settings and the private R2 binding. Legacy PIN sharing remains disabled.

Live database checks confirm RLS, service-role-only tables and invoker RPCs without anonymous/authenticated execution grants. A rolled-back synthetic reservation verifies wrong-code rejection, correct-code access with downloads disabled, and revocation. No saved user model was shared or modified. Deployment run [39593084553](https://github.com/yuttana858/Auto3D/actions/runs/39593084553), attempt 2, successfully deployed and verified matching production bundles. Canonical deployment `c8a5932c-c950-44e1-9f14-08075d62e530` confirms both audience environment bindings and readiness=true. Direct production HTTP/mobile testing from this workspace remains blocked by its destination network policy; local anonymous mini-viewer/code/QR tests and isolated database throttle/expiry checks passed previously. A real owner-created link and physical mobile-device check remain outstanding. Supabase advisors report expected no-policy INFO notices for these service-only tables; the pre-existing [leaked-password protection warning](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) is unrelated to this activation.

## White-viewer follow-up to PR #38 (2026-10-21)

The user clarified that surface-panel interaction turns the main viewer white and hides the box. This exact failure has not reproduced locally on the patch: actual-checkbox and slider tests check rendered pixels after off/on, maximum bow/softness/compression, grain regeneration and intermediate-fold toggles. Both ordinary lighting and enabled shadows/ambient/model+floor reflections remain rendered with zero white-canvas frames, no console errors, no shader failures and no context loss. The user's affected scene/version and newest error log remain needed to establish the production cause.

A separate resource issue was found and corrected: identical static array boxes now share immutable GPU display geometry, instead of duplicating it per instance. Editing one box detaches its buffers without modifying the others. Existing lighting/shadow diagnostics now include geometry, texture, program and draw-call counts to help investigate the white-screen report. These are additional hardening changes to the open PR #38, not a confirmed diagnosis of the user's white-screen event. Validation: 626 unit/module tests, lint, both engine builds, website/independent Packaging/Pages builds pass. The 20-box Chromium resource test holds at 63 geometries and 32 textures through repeated edits, with no context loss.


## Board surface stability patch: Auto3D 0.37.1 / Packaging 1.7.1 (2026-10-21)

Opened as [PR #38](https://github.com/yuttana858/Auto3D/pull/38), based on merged PR #37, commit `176b5f8`. The Enable board surface and geometry-control path previously rebuilt the full scene, reloaded textures and recreated/audited saved fold previews. It now replaces only the selected object's GPU buffers, preserving other objects, material instances, camera and current preview pose. Disabled surfaces restore rigid panel buffers. Full-operation edit/history locks prevent overlapping mutations; failures restore the prior display/profile. Paper grain stays an independent material setting and retains the material refresh path.

Fold preview material lookup now uses original document material indices, and crease triangles use the same stable material-sorted order as the converter, limiting each crease to three draw groups. Canonical CAD, measurements and array placement remain unchanged. Tests cover repeated toggles, resource disposal, history, error rollback, saved previews and lock behavior. Local gates: 625 unit/module tests, 11 backend tests, lint, both engine builds and website/independent Packaging/Pages builds pass. A real viewer probe passes six toggles on a four-box array at fold pose 0.23, retaining camera, CAD, placements, Undo/Redo and WebGL context; the repeated Chromium check also passes after the draw-group refinement. No merge or deployment of this patch has occurred.


## Release candidate: Auto3D 0.37.0 / Packaging 1.7.0 (2026-10-21)

Opened as [PR #37](https://github.com/yuttana858/Auto3D/pull/37) on `feat/packaging-surfaces-sharing-037`, based on deployed PR #36 (`e356db1`). Includes the accumulated board surfaces/material tools, fold slider and timeline Actions, fold/array cameras, render workspace, Library Add/groups and protected audience-link implementation. See [release-037.md](release-037.md). API v1 is retained.

Fresh release gates pass: 620 unit/module tests, 11 backend tests, lint, license checks, zero reported production dependency vulnerabilities, engine and engine-module builds, website, independent Packaging and Pages builds. Earlier isolated PostgreSQL and Chromium evidence is detailed below; PR CI now repeats effective database permission/throttling tests. The PR is for review only: no merge, production deployment, database migration or sharing-secret/flag activation has occurred. Cloudflare connector access remains unavailable. Prior entries describe their development-time version labels.


## Realistic board surface (local, 2026-10-20 America/Chicago)

Automatic restrained panel bowing, score-filleting strength and compressed cut shoulders now live in optional `presentationMeshes`, separate from canonical mesh coordinates and collision solids. The viewer, fold preview, audience mini viewer and independent Packaging preview share the kernel. Original engine coordinates still drive CAD, object-size fields, quantities, archives/mesh exports and exact array spacing. Supported generated boxes and custom extruded contours (including holes) receive display treatment; unsupported edited generator paths and arbitrary imports retain their canonical display.

Packaging → Realistic board surface supplies Enable, Panel bow, Fold softness, Cut compression and Paper grain controls, with shared strict `packaging.appearance.inspect/update` commands. Validated settings persist in the profile; updates and generated-map changes have Undo/Redo and rollback/account/read-only guards. Default outer/inner/exposed/wrapped materials are independently editable. Seamless periodic fibre noise replaces the regular grain pattern; exposed flute UV phase remains tied to global sheet direction and pitch. Authored print/normal/impression/varnish maps and UV transforms are retained. See [board-surface-appearance.md](board-surface-appearance.md).

Validation: 620 unit/module tests pass, plus focused surface validation after strict-key hardening. Lint, website, independent Packaging and Pages builds pass. Real Chromium checks cover generated surface on/off, exact CAD comparison, Undo/Redo and intermediate/open fold poses; a separate actual-control check passes after expanding the surface section and waiting for its asynchronous update. The first combined UI probe waited on a collapsed section and the first control probe polled while the viewer was busy; their test waits were corrected. The final checks distinguish those harness failures from implementation behavior. No release/PR/deployment is prepared, and labels remain Auto3D 0.36.0 / Packaging 1.6.0. Cloudflare reconnection is still pending.


## Array animation review (local, 2026-10-20 America/Chicago)

Reviewed row/layer order, accelerating drop timing, current-view camera continuity, full-array framing, exact canonical placements, group navigation, manual camera takeover, pause/resume, Undo/Redo and cancellation. Twelve focused tests pass, including two new integration checks of the actual reveal routine: its first frame retains the current camera, display drops do not alter canonical transforms, and completion/cancellation restore matrices and camera listeners. The complete real-viewer scene-presentation regression passes after the fold Action integration. No animation implementation changes were necessary in this review. The animation remains unreleased. Cloudflare connector read access still returns an internal error; production access is not restored.


## Local follow-up: sharing, Library Add, groups and fold Actions (2026-10-20)

Not deployed. Audience sharing now gives every saved Library card a Share entry, mandatory four-digit code, generated link and automatic QR. Account/device/published items use independent private snapshots; owners can list/revoke links. The anonymous mini viewer challenges for the code. Production remains disabled until the new migration, server secret and feature flag are configured; no live model was published. Local handler, browser and isolated PostgreSQL permission/throttling/quota checks pass. See [audience-sharing.md](audience-sharing.md); AR is an assessed follow-up, not implemented.

Library Add now appends atomically with selection, fresh group/action IDs and Undo/Redo, reports download/conversion errors and times out stalled requests. Asynchronous Three.js conversion exceptions now reject instead of leaving loading unresolved. Local fixture import passes; the actual REDCON archive could not be retrieved because the available network policy blocks its R2 endpoint, so the bottle itself remains unverified. Array and ordinary groups collapse in both model lists. Splash “Model viewer” text is removed; the deprecated HDR loader alias is replaced.

Rounded score connections use separate inner/outer curves, board-aware visual radii and exposed caps, with exact CAD kept separate. The Packaging panel now has a manual fold slider in place of the large generation button; preset cards remain. Advance animation has an Action button and a saved deterministic Fold/unfold track with reversible seeking, validation and Undo. See [scene-presentation.md](scene-presentation.md). A local Chromium check confirms manual and timeline poses while CAD dimensions remain unchanged; a separate close-up isolates actual procedural crease geometry.

Latest validation: 609 unit/module tests, 11 backend tests, lint, website/independent Packaging/Pages builds pass. The Library-sharing Chromium workflow passes again after Action integration, covering Add/Undo, groups, codes/QR and the anonymous mobile viewer. The scene-presentation workflow passed before Action additions; the new fold-Action browser check also passes. App/module labels remain 0.36.0/1.6.0. No new release or deployment is prepared. The earlier production Library-save report remains unresolved.


Updated 2026-10-20. This is the starting point for project status, completed work, open issues and the next release. Architecture: [agent-project-overview.md](agent-project-overview.md).

## Unreleased: surface finishes, scene presentation and rendering

The current working tree adds corrugated grain/flute bump composition, emboss/deboss image masks, spot-varnish masks over roughness/specular maps, and shared UV/effect controls inside texture-thumbnail preview dialogs. Height/displacement cards and controls are hidden while legacy archive data remains readable. Mask placement, alpha/polarity, settings and original/generated textures persist with Undo/Redo. Stable `material.surface.*`, `material.texture.inspect/mapping` commands and the generated catalog expose the same services. See [surface-relief.md](surface-relief.md).

Fold seams now use smooth circular reference arcs with tangent-preserving corrections for deliberate rail shifts, compressed inner fillets and corrugated exposed strip caps. Pitch, caliper, score width and score/flute alignment influence the reference radius. Generated default liner relief and all exposed-edge texture phases use engineering material flute pitch/direction in global dieline coordinates. Custom relief/placement preserves authored UVs rather than automatically rotating artwork. CAD points, rigid collision prisms and Measurement-layer calculations remain separate. See [corrugated-dimensions-and-creases.md](corrugated-dimensions-and-creases.md).

Fold/unfold displays its start pose before swapping renderers, eases into sweep framing, follows the selected box and settles at the endpoint without a final fit jump. Advance Animation auto-fit Off preserves manual framing; authored camera keys override auto-fit and play across the configured range. Viewport interaction relinquishes camera control. Arrays optionally reveal copies by sequential accelerating drops, with full-array camera easing, playback controls and atomic cancellation. Original mesh coordinates define exact array placement; decorative crease skins are excluded from bounds. Both paths block transient saves. See [scene-presentation.md](scene-presentation.md).

The Render workspace now opens on render/queue actions, showing tile previews, progress and session thumbnails. Foreground Render uses the main scene; cooperative background jobs permit viewport navigation while blocking scene edits. Completed images open in a separate pan/zoom window; selected deletion/Clear release images and windows. Queue data clears on account/session replacement. Strict shared render commands and catalog entries cover the same actions. See [rendering.md](rendering.md).

Validation: 590 unit/module tests, 11 backend tests and lint pass. Website and independent Packaging builds pass. Chromium passes the combined texture-window UV, emboss/deboss and varnish upload workflow, Undo/Redo, exact CAD/measurement comparison, worker archive restoration, hidden Height card and mobile layout. The full material browser regression also passes, including inactive-bump GLB metadata. Render browser checks pass for real Screen/4K PNGs, previews/progress, background navigation, popout pan/zoom and Agent view controls, selection/delete/Clear, responsive queue layout, pixel agreement and renderer-state restoration after success/cancellation/failure. The expanded fold/array browser workflow passes after the final framing refinements: automatic/manual cameras, exact CAD and array placement, accelerating drops, full-array framing above the command bar, pause/resume, grouping, Undo/Redo and cancellation. App/module version labels remain 0.36.0/1.6.0; no new release, PR or deployment has been prepared. Prior Library-save diagnostics and Bump activation-button edits remain in this working tree; the reported production Library failure has not been reproduced or resolved.

## Follow-up: Library saving and relief controls (in progress)

PR #36 is merged and deployed at commit `e356db1512824eaf8aa92864e5348655003233c5` (Auto3D 0.36.0 / Packaging 1.6.0). A reported User Library save failure remains under investigation: local Chromium tests using the actual personal Library handlers accept generated packaging archives with Measurement-layer data through both the command and Save dialog. Production R2 binding and database permissions have been checked; these checks do not establish that the reported production save works. Capture the user's exact save status/error before assigning a root cause.

The user reports console errors without a visible save error. Local diagnostics changes now include HTTP status in account Library errors, identify the failed save stage in the dialog, and write sanitized error/stack details to the console (also captured by the existing Error logs service). Preview creation has its own progress message rather than appearing as an upload. Lint and 16 account-storage/diagnostic tests pass. These changes are not deployed; the actual console messages are still needed to diagnose the production failure.

The material card now offers **Use Bump relief** or **Use Normal relief** beside an inactive relief slider, through the existing `material.relief` implementation with Undo/Redo and edit guards. A normal map takes precedence over bump in the renderer, so only the selected relief technique's strength is editable. This is a UI clarification; CAD dimensions and material defaults are unchanged. The change is local and has not been deployed.

Validation: lint and 23 focused material/account-storage tests pass. The full suite passed 562 tests with one existing folding-route audit exceeding its 15-second timeout during concurrent browser work; that audit passed separately in 11 seconds. Chromium confirms the new activation button enables Bump and preserves slider Undo/Redo and portable archive data. The broader surface browser script initially failed its GLB inactive-bump metadata assertion (`extras.swAuto3D.bumpTexture`). The export path now retains the inactive bump map; the full desktop/mobile material browser regression passes as recorded above. The production Library-save report remains unresolved.

## Release candidate: Auto3D v0.36.0 / Packaging v1.6.0

Baseline is merged PR #35, commit `c4629c9`. The release is prepared in [PR #36](https://github.com/yuttana858/Auto3D/pull/36), branch `feat/packaging-measurements-036`. Production deployment was requested on 2026-10-20; merge and live asset verification follow the existing GitHub Actions workflow. App/package/version labels are aligned at 0.36.0 and Packaging 1.6.0, with API v1 retained.

Packaging Designer adds a dedicated **Measurement layer** tab and a selected-box shortcut. Per-dimension Auto, Manual and Parametric modes operate on canonical CAD point distances, independently selecting score/inside/outside basis, target and score-tolerance override. Formula labels, purple CAD leaders and worst-case tolerance bands remain independent of renderer meshes, camera and display smoothing. Generated box edits rebuild CAD and matching scene geometry atomically; custom segments move endpoints and coincident vertices. Parametric conflicts, scaling, malformed references and invalid material records are rejected. Undo/Redo and portable archives retain records and targets.

The per-design material database supports duplication/activation, measured caliper/variation, liner and medium paper calipers, grade/fibre/grammage, flute pitch/direction, tooling/conditioning, inside/outside allowance factors, score/process tolerances, provenance and calibration status. It is portable profile data, not a remotely synchronized organization-wide material catalog. 0201 inside factors start from scoped FEFCO Recommendation 101 guidance; outside gains and other styles require explicit converter values. Zero default tolerances are unspecified reference inputs, not promises of zero manufacturing variation. Existing legacy fit-reserve controls remain for older profiles; engineering-linked objects direct editing to the Measurement layer.

The rendering module adds separate rounded crease surfaces between known shared score rails, following both panels during animation. They bridge display clearances while leaving canonical paths and rigid collision prisms unchanged. Cut slots remain open. Optional `visualMeshes` preserve API-v1 compatibility; Auto3D and standalone hosts display/update them. Standalone preview adds a CAD/formula view beside the 3D model. Individual paper mechanics, arbitrary imported folding, a general constraint solver and manufacturing certification remain outside scope.

Documentation: [corrugated-dimensions-and-creases.md](corrugated-dimensions-and-creases.md). The searchable knowledge API adds `dimensionalEngineering`, source links and scoped tolerance guidance. Shared strict commands cover opening/toggling the layer, dimension inspection/edits, and material updates/activation/duplication; the generated command catalog is synchronized.

Validation: 563 unit/module tests, 11 backend tests, lint, production licenses and moderate-threshold dependency audit pass (zero reported production vulnerabilities). Website, independent module and Pages builds pass. Chromium verifies CAD-derived dimensions, independent Manual/Parametric material changes, continuous rendered folds, and material/target preservation through fold/unfold playback. Chromium also verifies a 390 px mobile Measurement layout without horizontal overflow and repeated standalone material/target edits with an independent CAD view. Local Pages asset hashes and app/module versions are verified. Local release gates were repeated successfully on 2026-10-20. Production rollout and verification are tracked in PR #36.

## Previous release: Auto3D v0.35.0 / Packaging v1.5.0

Main baseline is PR #34, commit `5ecde44`, Auto3D v0.34.0. This candidate is prepared in an isolated checkout as [PR #35](https://github.com/yuttana858/Auto3D/pull/35); application deployment remains pending PR review/merge.

The reviewed share-service permission migration was staged on PostgreSQL 17, applied to Supabase on 2026-10-11, and verified. Browser roles cannot call legacy share RPCs or access share-link/code metadata; the Pages service role retains access. Account-gated sharing remains in place. PIN/public sharing is not enabled: the throttle migration and server readiness configuration still need a separate verified rollout. The candidate rejects creation of unavailable PIN links, bounds share JSON requests to 4 KB, validates fields and excludes query tokens from upstream error logs. fflate is patched to 0.8.3 and production audits now gate moderate advisories.

Preferences adds account-saved Auto/Fast/Quality viewport resolution. Auto uses at most DPR 2 while idle and at most DPR 1 during camera movement/object dragging, restoring idle resolution after 250 ms without new movement. Fast uses at most DPR 1; Quality uses native DPR. Camera events coalesce into one requested display frame. All geometry, textures, saved files and final PNG render dimensions stay authoritative. Stable commands: `preferences.viewport.quality` and `preferences.viewport.quality.inspect`.

Single-pass shadow caster/floor materials remove redundant draws: the 80,000-triangle probe drops from 240,004 to 160,002 submitted triangles with shadows and 480,010 to 320,006 with shadows plus floor reflection. These are draw-work reductions, not an FPS guarantee. Browser checks confirm 200 camera updates use one display frame, Auto restores idle resolution, and Fast/Quality produce identical final PNG pixels. No automatic destructive decimation was introduced. Static mask caching and non-destructive preview LOD remain follow-up work.

The top bar adds Save immediately before Library, opening the existing save dialog with Account Library selected. `ui.save` accepts optional `destination: "account"` for the same flow; its existing file-default behavior is retained.

Deployment now runs lint, license, moderate production audit, unit and backend gates before publishing. The mini-viewer bundle joins the asset digest/version manifest and its HTML/bundle identity is verified. The intentionally heavy FEFCO generation test has a 15-second timeout; default timeouts remain unchanged. Packaging geometry/API/version are unchanged. Array adds W/L/H edge spacing in account display units (model units for unknown source units), shared by preview, alternating layers and `object.array`. OSC/FOL thumbnails now distinguish partial and full flap overlap. Box generation reports progress and errors in the catalog, prevents duplicate clicks, and texture notifications request a coalesced frame. The exact rounded inch defaults generate successfully; the reported production thumbnail failure has not been reproduced in a clean scene.

Validation: 553 unit/module tests, 11 backend tests, lint, production audit/licenses and website/Pages/both engine builds pass. Desktop/mobile preferences/auth and original-geometry/final-PNG browser checks pass. Limitations: see [stability-security-release.md](stability-security-release.md). The live schema fix is complete; the viewer/UI/dependency/deployment changes take effect only after this candidate is merged and deployed.

## Previous release: Auto3D v0.34.0 / Packaging v1.5.0

Merged through PR #34; baseline main is `5ecde44`. The following describes the v0.34.0 implementation and its original validation.

HSC (0200), RSC (0201), OSC (0202) and FOL (0203) share CAD-derived finite-caliper panel geometry for both generation and fold/unfold playback. HSC keeps its open top. Outside-face wall hinges preserve cavity dimensions without cutting through adjacent walls. The glue tab receives a caliper clearance before sleeve wrapping. Inner and outer flap pairs fold sequentially; overlapping flaps reserve their separate stack layer before rotating. Open roof flaps lift, stand upright and shift hinge faces before closing, avoiding center-seam overlap. Panel volume, UVs, materials and the original cut/score profile remain intact.

The independent module uses convex-prism solid intersection detection (including the trapezoidal glue tab), permitting surface contact but rejecting positive-volume intersections above 0.00001 mm. Both hosts audit 3,601 route poses before replacing the original (hinges move at most one degree between audit samples), yield for Processing feedback, and check every displayed pose. A detected collision blocks playback or restores the original. Preparation also blocks transient saving/editing and rechecks the account/scene. A nonmutating shared command, `packaging.fefco.folding.check`, returns the route audit and offending panel pairs. The catalog reports CAD/fold support for the four implemented styles; other families remain unavailable.

This is a controlled rigid-panel route with score-compression/stack-clearance approximations. It is a sampled route audit plus per-frame checks, not continuous deformable-board physics or a manufacturing certificate. It checks panels within the generated box, not other scene objects; custom edited paths and generic scaling remain refused. Saved older generated boxes use their original parameters/profile to enter the updated route.

Validation: 529 unit/module tests pass, including all four styles across six dimension/caliper/overlap cases, reverse-route frames, exact fractional-mm prism/mesh coordinates, endpoint equality, volume and cavity/envelope checks, intentional collision detection/blocking, command/schema/macro/read-only behavior, and preflight account-change rollback. Chromium verifies each preset’s solid audit, rendered fold/unfold, exact CAD profile, correct open/closed top and Undo/Redo with healthy WebGL contexts. Standalone HSC generation, dimension edits, folding and pause/cancel also pass. Auto3D deferred loading, current-material/guides archive saves, typed commands, mobile layout and failed-module fetch/retry pass against the built Pages artifact. Lint, 11 backend tests, production licenses, both engine builds, website/Pages and independent module builds pass; local release verification confirms app/module asset hashes and versions. Production audit passes its high-severity threshold, with the existing moderate fflate 0.8.2 advisory unchanged.

## Previous release: Auto3D v0.33.0 / Packaging v1.4.0

Merged as PR #30 (ebf183d), Auto3D v0.33.0 / Packaging v1.4.0.

AI and Packaging tabs display their respective versions. New board objects receive embedded base-color, roughness, metalness, specular-color, normal, bump, AO and height PNGs automatically, including flat sheets and the independent preview. Matte/nonmetallic defaults and zero displacement retain the board shape; sliders can change their effect. Surface and Texture are combined into one compact editor with property cards arranged across the drawer, each pairing an image thumbnail and its controls. Thumbnail dialogs provide a larger preview, original-byte Save, Replace, Remove and collapsed UV mapping controls. A single UV summary opens the detailed layout; normal/bump/off relief selection keeps both source maps.

**Auto texture generator** derives missing maps locally from a base image, or procedural grain when none is present. Regenerate maps rebuilds auxiliary maps while preserving the base image; authored maps and UV placement are preserved by default. AI-generated GLB imports use the same service. Generated maps are adjustable starter approximations, not measurements of a material's physical properties. Existing GLB packed metal/rough maps remain supported; independently generated roughness maps render separately. Reflection images use the physical shader's specular-color slot, avoiding a renderer exception from the older Phong slot. Model rebuilds release shared/inactive surface images without disposing viewer environment maps.

Generation, relief selection, replacement, removal and missing-UV generation support Undo/Redo. Portable archives/recovery retain all source maps, their transforms and relief mode; GLB export packs independent metal/rough maps and includes active normal, AO, specular-color plus existing bump/height extras. New stable material commands share these services with the UI, with strict inputs, mutation/read-only/account guards, examples and structured results. The command validator supports integer material indices.

Validation: 521 unit/module tests, 17 independent module tests, 11 backend tests and lint pass. Website/Pages, standalone and both engine distribution builds pass; production license checks and the audit high-severity threshold pass (the existing moderate fflate advisory remains; dependency versions are unchanged). Chromium verifies version labels, all automatic box maps, live relief/sliders, combined cards, large preview/save/replace, original-byte downloads, independent roughness/metalness, UV placement, Undo/Redo, portable archives, GLB texture export and dark/mobile layouts. The Packaging browser suite verifies deferred module loading, unfolding, archives/typed commands, mobile, fetch retry and independent standalone HSC dimension edits and folding. Local release verification checks served app/module JS/CSS identity. Production has not been deployed.

## Previous release: Auto3D v0.32.0 / Packaging v1.3.0

Remote main includes PR #28 (01ee6d2), Auto3D v0.31.0 / Packaging v1.2.0. This update is on feat/packaging-cad-unfold; report both versions and the PR number. Production is unchanged until the PR is merged and Pages deploys it.

The left upload/model panel is open on startup; the right begins collapsed. Mobile AI/Packaging opening closes the left panel to preserve usable viewer space. The RSC thumbnail shows a closed shipping box and the initial generator draft is closed.

New-box L/W/H/caliper inputs are enabled before generation and appear before the two-column preset grid. Values stage until a preset or Generate is clicked, validating the full dimension set together. Typed drafts survive refreshes and display-unit changes. All four cards generate using those entered dimensions; strict packaging.fefco.preset accepts the same optional canonical-mm overrides. The selected-object inside/outside/tolerance editor appears when a box is selected and retains live regeneration.

**Animate** now alternates all four selected styles between assembled and the exact saved CAD blank. It reverses top flaps, base and walls, then assembles on the next click. HSC remains open at the top. The camera frames the full sequence so the sheet stays visible. **View dieline in CAD** and selected-profile Open packaging designer use the shared packaging.open_selected action; loading a different drawing is undoable, and opening an already matching drawing adds no history step. Playback synchronizes the active CAD drawing with the selected saved profile; cancellation/failure/Undo restore the previous drawing. Current board materials, physical caliper, tolerance, placement and portable metadata are retained. Geometry stays in the independent module and API v1 remains supported. The existing original-path, unscaled-object and concept-manufacturing limits apply.

Validation: 509 unit/module tests and lint pass; all 13 independent module tests pass. Website/Pages and standalone builds pass. Chromium against the generated Pages artifact verifies all four dimension-first presets, closed RSC defaults/thumbnail, equal desktop/mobile card layouts, left-open startup, exact saved CAD paths in the unfolded endpoint and CAD dialog, reassembly, Pause/Resume, cancellation, busy guards and Undo/Redo. A second browser suite verifies deferred module loading, flat-board textures/guides in portable archives, typed unfolding, mobile layout, module-fetch failure/retry, and standalone HSC unfolding/editing/assembly without Auto3D/account requests. Local release verification confirms v0.32.0 / module v1.3.0 and served app/module JS/CSS hashes (asset digest 2701eaabb025). Production identity was not rechecked and no deployment was performed.

## Previous release: Auto3D v0.31.0 / Packaging v1.2.0

This release merged as PR #28 (01ee6d2), Auto3D v0.31.0 / Packaging v1.2.0. Production identity has not been rechecked during the v0.32.0 task.

All four preset cards share a uniform two-column grid, with style categories shown on each card. Clicking RSC, HSC, OSC or FOL immediately adds and selects a box using the current draft dimensions/caliper. OSC overlap is normalized when necessary. The shared packaging.fefco.preset command uses the same service and records one Undo step per generated box.

The panel replaces the separate unfold/folding buttons with **Animate**. It reads the selected object metadata: a closed box opens its top flaps; an open box closes them; a flat dieline folds into a box. HSC has no top flaps, so its action alternates between the assembled open-top box and flat sheet. Pause/Resume/Cancel and one-step completion Undo remain available. Explicit unfolding is still supported by the shared command and `unfold box` phrase. State and material metadata survive archives; no backend or engine change is needed.

The independent module exports pure FefcoPreset and FefcoAnimationPlan helpers. API v1 is retained; optional preset/animation host capabilities support the new controls with legacy-host generation fallback. Folding begins at the current pose, rather than resetting every assembled box to flat. Manufacturing and caliper corrections retain the prior concept limits.

Validation: 507 unit/module tests and lint pass; 13 independent module tests also pass. Website/Pages and standalone builds pass. Chromium against the generated Pages artifact verifies all four preset cards generate immediately, equal-size desktop/mobile two-column layouts, automatic RSC opening/closing, pause/resume, edit busy guards, cancel restoration and Undo/Redo. Release verification confirms app/module versions and served JS/CSS hashes locally. Chromium also verifies deferred module requests, explicit unfolding, texture/guide archive round trips, typed commands, fetch failure/retry, and standalone HSC generation/unfolding/dimension edits/pausable folding without Auto3D or account APIs.

## Previous release: Auto3D v0.30.0 / Packaging v1.1.0

The v0.30.0 release was prepared against PR #26 (c33b202), the independent Packaging/unfold release v0.29.0 / module v1.0.0, on feat/packaging-fold-dimensions-dark-viewer. It merged as PR #27. Production identity has not been rechecked during the v0.31.0 task.

Dark startup and account preference restoration align a conflicting built-in Light viewer preset with Dark appearance. Explicit custom colors, scenic presets and HDRI remain selected. Browser verification checks actual viewer pixels on startup and reload.

The Packaging panel places editable selected-box dimensions above the FEFCO catalog. Inside minimum usable dimensions and outside maximum envelope are reversible inputs, accounting for caliper, actual flap layer counts and an explicit tolerance reserve. Edits regenerate the selected box or flat sheet after a short debounce, preserving ID, placement, board materials and Undo/Redo; tolerance survives archives. Dimensions are canonical millimeters, displayed using account units. Generic object scaling must be reset first.

The independent module adds rigid score-hinge folding from flat sheet through open box to closed box, with progress, Pause/Resume and Cancel controls. HSC remains open at the top. Ordinary editing and saving are blocked during transient playback. Completion commits a dimensionally generated box as one Undo step; cancellation or failure restores the original with no history entry. The hinge preview is a concept sequence, without collision detection, bend radii or converter-specific tooling allowances; custom edited paths and scaled objects are rejected.

Validation for v0.30.0: 502 unit/module tests and lint pass; website/Pages and independent module builds pass. Chromium verifies dark startup/reload, custom color retention, editable dimensions, folding stages and controls, Undo/Redo, cancellation, HSC and mobile layout. Preference/recovery browser coverage also passes. The generated Pages artifact passes the new browser workflow and release verification for app/module versions and served JS/CSS hashes. The standalone preview passes generation, unfolding, editable dimensions, folding pause/cancel/completion without Auto3D/account API requests; lazy-loading and fetch failure/retry also pass. Engine and backend code are unchanged.

## Previous release: Auto3D v0.29.0 / Packaging v1.0.0

The generator, extrusion, material textures, catalog UI and styles now live in the independent modules/packaging package. Its neutral mesh/profile/material API has no Auto3D imports, and it has its own build, tests and standalone preview (localhost:8082). Auto3D retains a scene/history/auth adapter and lightweight archive validation, loading module geometry/UI on demand. Saved scenes use ordinary engine geometry/materials. Build cache identity and release verification include the separate module JS/CSS.

**Unfold selected box** / `unfold box` replaces a generated folded box with its saved flat concept dieline, preserving the current dominant board/edge materials and textures. Red cuts, dashed blue scores and physical caliper are visible. Undo/Redo restores object/order/selection and the previous drawing; archives/recovery preserve flat state, textures and guides. The action uses generator dimensions, refuses generic object scaling and arbitrary imported meshes, and does not claim manufacturing allowances or general hinge animation.

Validation: 484 unit/module tests pass, including compilation checks for both dependency boundaries, material preservation, watertight flat-board volume, units, commands/macros, failure rollback and archive/recovery. Lint, website/Pages and standalone module builds pass; local Chromium verifies deferred module requests, RSC unfolding, textures/guides in file saves, Undo/Redo, typed commands, mobile layout, the standalone module without Auto3D/account APIs, and module-fetch failure/retry. The module browser suite also passes against the generated Pages artifact; deployment verification confirms app/module versions and served JS/CSS hashes locally. Backend tests (11) and production-license checks also pass. Production audit passes its high-severity threshold, with the existing moderate fflate 0.8.2 advisory still reported; dependency versions are unchanged. See packaging-module.md and modules/packaging/README.md.

## Application overview and earlier production evidence

Auto3D is an authenticated browser 3D workspace with private user Library storage, account preferences, administration, modeling/layout tools, packaging profiles, cameras and PNG rendering. The frontend uses plain JavaScript/DOM and Three.js. Production runs on Cloudflare Pages Functions with Supabase Auth/PostgreSQL and private Cloudflare R2 objects. Microsoft Entra ID remains the intended replacement for temporary email/password authentication.

| State | Version / identity | Evidence |
| --- | --- | --- |
| Confirmed production | App label **0.27.0**; main commit `c46bbf465ecf555f291431dc4a9bd07a71d281cc` | PR #21 merged; GitHub deployment and Cloudflare canonical deployment both successful |
| Current production deployment | `0d73523a-cff9-4b17-a84e-e09156748715`, 2026-10-09 13:56 UTC | Pages project `auto3d`, production branch `main`, host `auto3d-5av.pages.dev` |
| Historical 0.27.1 release | Preference/recovery fixes, merged in PR #22 | Release verification described below; subsequent production identity has not been rechecked in this task |

A successful merge and a visible app version are different checks. Earlier feature PRs retained 0.27.0, so the old label does not prove deployment failed. PR #21 did not contain the later recovery/preference work. The six most recent Cloudflare production deployments were successful and not skipped; there is no evidence that many small PRs broke those deployments. The user's unchanged fill appearance remains a production-browser issue until the loaded release and diagnostics are confirmed.

## Completed implementation work

These features are present in the codebase with regression coverage. This inventory does not assert that every historical user request was individually retested against production.

| Area | Work completed | Reference |
| --- | --- | --- |
| Login and access | Mandatory approved-account login; persistent secure cookie sessions; explicit logout returns to the gate and prevents automatic re-entry; password eye; request-account flow | [temporary-auth.md](temporary-auth.md) |
| Administration | Approved admin account; requests/approval, revoke and reset controls; restricted obscured console route; obsolete admin route retired | [temporary-auth.md](temporary-auth.md) |
| Personal storage | Per-user R2 archives/thumbnails; Supabase owner metadata; account Library save/list/open/rename/move/delete; account preference synchronization and device isolation | [account-storage.md](account-storage.md) |
| Legacy Library | PR #16 reconciliation uses current authentication and preserves published R2/legacy Storage reads and verified shares; historical SQL archived | [pr16-reconciliation.md](pr16-reconciliation.md) |
| Model editing | Editable upper W/L/H, proportional scaling, live percentage/dimension updates; global mm/inches; compact context menu; Ctrl/Command additive selection | [polygon-optimization.md](polygon-optimization.md) |
| Layout and optimization | Compact arrays, alternate-layer 45/90/180 rotation, auto grouping, shared geometry, worker-based polygon preview/apply/cancel and Undo | [polygon-optimization.md](polygon-optimization.md), [rendering.md](rendering.md) |
| Workflow feedback | Import/upload/unsupported-format messages; array progress; bounded per-account tab error logs in Preferences | [error-logs.md](error-logs.md) |
| Commands and macros | Search/category organization, collapsible advanced tools, visual macro design; strict shared UI/agent commands and generated catalog | [agent-interface.md](agent-interface.md) |
| Agent screenshots | Agent-accessible viewport/workspace capture with bounded output; sensitive dialogs/input fields omitted; no automatic chat transmission/upload | [agent-screen-capture.md](agent-screen-capture.md) |
| Packaging foundation | Point-to-point cut/score profiles, exact units/snapping, SVG/DXF exports, board caliper and solid extrusion, profile persistence/history | [packaging-module.md](packaging-module.md) |
| Cameras/rendering | FOV and saved cameras, session persistence, timeline camera entry; screen/HD/4K/16K tiled PNG, model-only alpha and queue/cancel | [session-cameras.md](session-cameras.md), [rendering.md](rendering.md) |
| PR #21 rendering fixes | Metallic/clearcoat specular fill; independent floor-shadow projection, renderer state restoration; symmetric account-dialog buttons | [PR #21](https://github.com/yuttana858/Auto3D/pull/21) |

## Historical 0.27.1 changes

- Account preferences share one in-flight load per identity and apply the complete saved viewport before rendering. Cookie/previous-account defaults do not win a race against account settings. Logout invalidates stale reads and queued writes.
- Appearance changes preserve an explicit custom background. Viewport updates render as a batch. Saved RGB/alpha components use integers accepted by the server.
- Preferences has **Recover unsaved session**. UI and agent restoration share validation, account ownership and empty/editable-workspace checks. A restored checkpoint remains on the device until an explicit full-session save.
- Invalid checkpoints show their precise validation error and record it in error logs. Existing invalid archives are not silently deleted or claimed repaired. The user's earlier message, “Unable to restore last close session,” is insufficient to identify that checkpoint's underlying error.
- Forgot Password is re-enabled after a failed sign-in. This is separate from the user's reported unsaved-session recovery issue.
- App header/Preferences identify **v0.27.1**; Preferences also identifies the build. `app.version.inspect`, `preferences.viewport.inspect` and `session.recovery.inspect/open/restore` expose bounded agent diagnostics and shared actions.
- `version.json` and HTML build metadata identify the deployed commit. Asset invalidation includes the recovery worker. HTML and un-fingerprinted bundles revalidate, and the version manifest is no-store.
- After upload, deployment verification checks the expected commit, HTML references and actual application bundle hash before reporting release success.

## Validation log

Local verification for this consolidated work:

- 454 unit tests passed, including preference-load deduplication, stale-account rejection, valid/invalid recovery, read-only/occupied-workspace checks, strict commands/macros and deployment identity/hash failures.
- Lint and production website/Pages build passed.
- Local production artifact passed the same manifest/HTML/bundle verification used after deployment.
- Browser recovery, repeated against the generated production artifact, created a real worker/IndexedDB checkpoint, restored the model and edited position after two consecutive reloads and preserved an explicit light viewport with dark UI appearance.
- Browser textured-metallic helmet check: sampled brightness increased from approximately 132 to 249 with fill; enabling floor shadows kept model brightness approximately 249. This is local Chromium evidence, not confirmation of the user's production browser.
- Prior account-storage and login browser checks passed account isolation/persistence and desktop/mobile account-button behavior. Rerun targeted checks when those paths change.

Tests and sandbox assets belong in `work/`; they are not user Library data. Development URL: `http://127.0.0.1:8080/website/index.html`. The generated production artifact is `build/pages`; the local production test server uses port 8081. The sandbox mocks account APIs for browser tests; it does not modify live users, send recovery mail or apply database migrations.

## Lighting visibility investigation — development branch

The user reports that Reflect models and Shadows remove the model and disabling the toggles does not bring it back. A textured helmet remains visible in local Chromium during ordinary toggles; the user's browser/GPU failure is not yet reproduced directly.

A verified reflection-capture failure path can leave the renderer targeting a cubemap face because Three.js CubeCamera restores its render target and XR/mipmap state only on success. The development fix restores these in a finally block, retains baseline materials after a failed capture, and exposes the capture error through existing lighting diagnostics. This prevents that failure from redirecting subsequent viewport draws. It is not yet proof that both reported toggles are resolved on the user's device.

Regression coverage includes a failed cubemap pass while floor shadows are enabled, restored display output, successful retry, original model/material state, and actual UI toggles under Default and HDRI lighting. Validation: 456 unit tests, lint and website build pass; local Chromium passes UI combinations in Default and packaged HDRI lighting plus injected capture failure and tiled render checks. Captured offscreen errors are included in the Error logs error filter. Work remains on a review branch; no production deployment is authorized by this investigation.

## Workspace controls update — review branch

The workspace now starts with both side panels, all left sections and Details collapsed. Right-click model tools share the tool strip's underlying actions and disabled states, including array, floor placement, replacement, undo/redo, save/export and panel access.

Busy model operations show a modal **Processing..** spinner and the current operation message. Arrays display completed copy counts and continue yielding between copies. The modal closes on completion or failure; this adds visual feedback, not a higher model-size/object limit or a cancellation promise.

The AI panel has **AI** and **Packaging** tabs, reserves space for the tool strip and wraps text on narrow screens. Packaging moves off the top header into its tab, which opens the existing full designer and provides SVG/DXF downloads. AI generation still requires an explicitly configured provider/request.

The bottom command bar supports `array model 4x4x6` (W=X, L=Z, H=Y), `move model`, `rotate model`, `scale model`, `select model`, `duplicate model`, `hide model`, `show model`, `delete model`, `drop model to floor`, `fit`, `focus`, `undo`, `redo`, `add model`, `update model`, `export`, `library`, `save`, `ai`, `packaging`, `commands` and `macros`. Semicolons sequence supported phrases; `run macro Name` runs a saved local macro. Up/Down recalls successful commands. This is a bounded phrase parser, not arbitrary code or an unrestricted natural-language agent. All actions pass through the existing strict registry, with authentication/read-only/busy checks and macro prevalidation. Nested macros are rejected. Dialog actions still require user interaction.

New registry commands are documented in the generated catalog: commands.text, object.tool, ui.commands, ui.ai, ui.ai.packaging, ui.add_model, ui.update_model and ui.export.

Validation: 464 unit tests, lint and website/Pages build; Chromium covers clean startup, context/strip parity, a real 96-object array with processing feedback and undo, saved macro execution, validation failures, and desktop/mobile AI/Packaging panels. Large real-world model performance still depends on geometry, textures and the user's GPU. These changes are prepared for review and are not deployed by this branch.

## Historical 0.27.1 release checklist

- [x] Confirm PR #21 merge and production deployment identity directly in GitHub/Cloudflare.
- [x] Consolidate preference, recovery, diagnostics and version/build fixes locally.
- [x] Pass unit/lint/build and local recovery/metallic rendering checks.
- [x] Complete the final browser check against the generated production artifact, including restored object transforms.
- [x] Prepare one combined 0.27.1 release change set. The GitHub release PR records the head commit and current CI status; passing CI is required before release.
- [ ] Merge/release once approved, then verify production `version.json`, HTML and served bundle through the workflow.
- [ ] Confirm the user's tab displays v0.27.1 and the new build before assessing any remaining fill/shadow behavior.
- [ ] Inspect the user's existing recovery validation error in the new diagnostics if it remains disabled. Preserve its checkpoint before any destructive troubleshooting.

## Open decisions and follow-up work

1. **Recovery email delivery:** custom SMTP is not configured/verified. The requested corporate sender needs an approved mail service/domain setup. Do not assume an unapproved personal/corporate mailbox can provide SMTP. Production email/reset delivery needs an end-to-end test after configuration.
2. **Identity migration:** design and implement Microsoft Entra sign-in behind the existing account/auth boundary, including approved-user mapping, admin roles, logout/revocation and Library ownership migration. Avoid a parallel login/admin system.
3. **Packaging:** 0200–0203 generators and unfolding are implemented in the separate module. Curves/vector import, additional FEFCO families, measured board grades, folding/bend allowances and manufacturing validation remain future work. Score guides do not animate hinges, and individual flute geometry is not modeled.
4. **Packaging database readiness:** confirm the profile-only session metadata constraint from `database/packaging-profile-sessions.sql` is applied before relying on account saves of zero-object designs. This local release does not apply SQL.
5. **Polygon quality:** validate real dense textured assets and representative devices; simplification is lossy and seam/topology dependent. Animated rigs/morphs are excluded. Keep preview and Undo; do not promise unchanged appearance or unlimited array performance.
6. **Rendering limits:** 16K output is memory intensive; floor shadows are projected silhouettes, not physically accurate self-shadow/ray tracing. Test representative opaque, transparent and animated models in supported production browsers when rendering code changes.
7. **Storage/share evolution:** keep personal files separate from legacy published/shared paths. Organization lifecycle, owner-authorized publication/revocable sharing and quota/concurrency policy need a deliberate design before broader collaboration features.

## Working rules for the next agent

Read `AGENTS.md`, this log and the architecture overview first. Treat the live deployment commit and tests as evidence; do not infer release success from a merged PR or the old version label. Keep the current batch in one release PR. Preserve unrelated local files and development screenshots under work/. Publish only reviewed changes on the current main tree.

Use shared application services and strict registry commands for new user actions; synchronize the catalog. Respect login, account isolation and read-only sessions. Never put credentials in documents, browser code, screenshots or logs. Do not replay SQL from `database/history/pr16/`. Update this log after each release with version, commit, deployment result, meaningful tests and remaining issues.

# Messenger voice foundation (local work in progress)

The floating Messenger foundation includes a user-initiated browser dictation button, privacy disclosure, opt-in browser speech playback hook and `ui.messenger.voice` command. Dictation adds editable draft text only. The local AI tab reads connected-agent replies from the command-bar channel; persistent conversation storage is not implemented. Browser speech support and audio processing vary; see [Messenger plan](messenger-plan.md).


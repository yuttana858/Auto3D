# Auto3D 1.1.0 — Universal 12 oz collar with locking tabs, white top, board artwork and fast collars with progress

Packaging **1.19.0**, Primary Products 0.19.0, Molded Pulp 0.4.0, 3Dstudio 0.1.0. Based on main after Auto3D 1.0.3. Not deployed.

## Universal 12 oz can collar with a crease ring and locking tabs

Collars for 12 oz cans now use one universal design. Every collar uses the same hole (tab count, tab width and length, tip diameter and crease diameter), whatever the pack layout. The design, `12oz-202`, is fitted to the library's real-world 12 oz can: a 211 body (Ø 66 mm) with a 202 end whose double seam is Ø 56.4 mm. Each opening is tight to the can:

| Feature | Value |
| --- | --- |
| Crease ring (tab hinge) | Ø 56.7 mm, 0.13 mm outside the seam; the relief slits end on it |
| Tabs | 16, about 8.8 mm wide at the tip |
| Tab length | 2.8 mm at the centre, 3.2 mm at the corners |
| Tab tips | Ø 50.0 mm |
| Slit width at the tip | 1.0 mm |
| Web between touching cans | 9.3 mm (66 mm pitch) |

- **Crease ring in the dieline.** Each opening has a closed crease (score) path: straight hinge lines between the slit ends (`crease-N`). It exports with the score layer and shows in CAD as blue dashed lines. The measurement layer adds the crease diameter.
- **Tabs fold up and lock.** On the model, the tabs fold upward along the crease, each about its own hinge line. They tuck into the recess under the seam, with their tips hooked under the seam lip, which locks every can in the collar. The fold is stored in the profile (`tabFold: { version: 1, angleDeg }`, `FoldTabs` in `modules/packaging/src/tabfold.js`), so reopening, Apply CAD and saved sessions all show the same folded board.
- **Placement solver.** `SolveTabFold` in `cancollar.js` places the collar and picks the fold from the cans' real outline (`CanRadialProfile`). It requires:
  - the sheet's crease chords clear the can through the board thickness
  - each tab's inner face clears the can along its centre line and its slit edge, with tab corners included
  - the tab corners stay under the seam underside
  - the tips hook at least 0.5 mm under the seam lip
  - the tabs fold at least 25°

  It prefers the sheet closest to the seam, then the tightest tip. On the library 12 oz can, the sheet sits at 116.1 mm on the neck and the tabs fold up 72°. The tabs stand against the neck (0.04 mm clear), and their tips reach 119.16 mm, just under the seam underside at 119.2 mm, hooking 1.94 mm under the lip.
- **Fallback.** If no fold fits a can model, the collar lies flat under the rims as before. Custom-fit collars also stay flat. They get the crease ring in the dieline, but their tabs are not folded in 3D.
- **Choosing the design.** A new **Collar design** setting has three choices:
  - **Automatic** (default): the universal design when the rims fit it (rim Ø 55.8–56.62 mm, so the crease stays outside the seam; cans at least 58.2 mm apart), otherwise a custom fit, with the reason shown. Giving tuck, relief, tab or slit values asks Automatic for a custom fit.
  - **12 oz universal**: always the universal design. Cans that do not fit are refused with the reason.
  - **Custom fit**: the earlier rim-fitted flat design.

  With the universal design, the tuck, relief and tab fields are fixed. Board, edge margin and corners still apply.
- **Naming.** The collar is named "12 oz can collar · N cans". Its saved data records `design: '12oz-202'` and `tabFoldDeg`.
- **Tied to a CAD design.** `StandardReliefHole` is the hole every 12 oz collar uses. The CAD Shape tools have **Add 12 oz collar hole** (`packaging.path.standard_hole`) to draw it anywhere.

## White top

Paperboard collars (SBS 24 pt, and CUK and kraft white top) have a **white top**. The top face is a coated white liner; the back and edges stay kraft. Molded fiber stays natural.

The board top is part of the CAD profile, as the new validated `print` (`{ version: 1, ground: 'white' | 'natural', artwork? }`). It works for any flat board: collars, pads and custom dielines.

## Board artwork (CAD and model)

The CAD designer has a **Print: board top and artwork** section:

- **Board top:** natural kraft or white top.
- **Load artwork…:** PNG, JPEG or WebP up to 4 MiB. **Demo artwork** draws a sparkling-water design sized to the dieline, locally.
- **Fit to dieline** (cover), **Remove artwork**, and Artwork X / Y / width / height in display units.
- **In the drawing:** the artwork shows under the dieline, cropped by the cut lines (holes included).
- **On the model:** a change updates the linked flat board in 3D at once. The CAD change and the model rebuild are **one Undo step**.

How it works:

- **Geometry.** `CreateBoard` (via `ApplyBoardPrint` in `modules/packaging/src/print.js`) gives the top face a white-top material and clips it at the artwork rectangle. The part inside gets a print material whose UVs run across the rectangle. Edges and the back are unchanged. Artwork beyond the cut edge is cropped.
- **Image.** The profile stores only the image SHA-256 and its placement. The bytes travel in the model's print material (its diffuse map), so saved sessions keep them. Reopening a board in CAD registers them again (`source/website/boardprint.js`).
- **Collar shortcut.** In the Can collar section, **Edit collar artwork in CAD** (`packaging.accessories.collar.artwork`) selects the pack's collar and opens it in CAD.
- **Guide lines.** Applying CAD to an accessory no longer adds red and blue guide lines to its model.
- **Not yet printed.** Folded generator boxes keep the print in their profile but do not show it yet.

## Fast can collars with a progress popup

Adding a six-can collar took about 10 s on a desktop and 45.7 s on the sandbox software renderer. The planning itself (rim sensing and the collar plan) takes about 0.1 s. Almost all the time was the board appearance pass (panel bow and cut-edge compression), and it ran twice:

- **Every edge for every sample.** It measured the distance to every dieline edge (about 700 on a six-can collar) from each of about 500,000 sample points, five times per point. It now keeps the edges in a uniform grid and checks only nearby cells. The output is identical: the edge effects are flat beyond about 6 calipers, and a module test compares every vertex and normal against the old implementation.
- **Rebuilt on every render.** Board presentation data was rebuilt each time the scene rendered. It is now cached across renders (`CachedPackagingData`, the last 8 boards), and adding an accessory seeds the cache, so the first render reuses it.

Result: the six-can collar board builds in about 0.45 s instead of 28.8 s in Node. The whole Add takes about 2.0 s in the sandbox (45.7 s before).

**Progress popup.** While the collar is added, a popup over the viewer shows each step with its real detail and measured time, plus the overall percentage and a progress bar:

1. Sensing can rims (per can, with the rim diameter)
2. Planning collar and tabs
3. Building board geometry
4. Placing in the scene
5. Lowering onto the cans (frame by frame)

The percentage is the weighted share of completed work; the weights follow the measured step times. The popup closes itself shortly after it finishes. Agents get the same record as `progress` in the `packaging.accessories.collar` result. The popup is a shared component (`source/website/progresspopup.js`) for other multi-step operations.

## Fix: imported models keep their real size

A model in another known unit now keeps its real size when added to a scene. For example, a GLB (metres) opened or dropped into a millimetre scene made by Primary Products used to appear 1000× too small, as a dot, so it looked as if it had not been added. It is now scaled to the scene unit (Undo and Update model included). Models with unknown units (STL, OBJ) are unchanged.

## Agent commands

- `packaging.accessories.collar` / `.collar.inspect` take `design` (`auto` | `12oz-202` | `custom`). Inspect lists `designs` and returns `collar.standard`.
- New: `packaging.accessories.collar.artwork`, `packaging.path.standard_hole`, `packaging.print.inspect`, `packaging.print.ground`, `packaging.print.demo`, `packaging.print.artwork` (data URL), `packaging.print.open_file` (interactive file picker), `packaging.print.place` and `packaging.print.clear`.

## Validation

- Packaging module: new `tabfold.test.js` covers the fold validation, rigid tabs folded about their crease lines with the sheet left flat, and the solver hooking tabs under the rim of a revolved can (and refusing tabs too long for the recess).
- Packaging module: new `print.test.js` (7 tests) covers:
  - print validation and artwork fit modes
  - the white top only on the top face
  - the artwork split, its area and UVs, and cropping at the cut edge
  - the 12 oz design: the identical hole in 6- and 4-packs, refusals, and the white top in the profile
- Browser `can-collar` (extended) covers:
  - automatic 12 oz design, and the universal design ignoring tab and relief options
  - custom fit
  - white top material
  - demo artwork reaching the model's print material and the CAD drawing
  - moving the artwork, one Undo step, board top switch and Undo
  - the 12 oz CAD hole
- New browser test `import-units`: a metre GLB in a millimetre scene keeps its size.
- `boardappearance-speed.test.js`: the edge grid matches the reference exactly, and a six-can collar board builds in seconds. `test/progresspopup.test.js` covers the progress percentages and failure.
- `can-collar` also checks that the popup reaches 100% with all five steps done and timed.
- Both browser tests are in the CI suite.
- Local results after merging main (0.96.0), commit `ae04fdd`:
  - Unit tests: 1169 passing. Packaging module: 116 passing. MCP: 73 passing. Lint is clean.
  - 23 of 25 packaging, board, CAD and Primary Products browser tests pass.
  - `packaging-auto-pack` and `packaging-auto-styles` fail the same way on unchanged main (the Auto pane no longer has the elements they wait for after the compact Auto Pack controls), so those failures come from main, not this release.
- After the crease ring and locking tabs: unit 1172, Packaging module 119 and MCP 73 passing; lint clean. Browser `can-collar`, `import-units`, `packaging-accessories`, `autopack-sequence`, `board-appearance`, `cad-apply`, `packaging-module` and `primary-label-cad` pass.
- After merging main (Auto3D 1.0.2) and re-fitting the 12 oz design to the real-world library can, run locally on the merged tree:
  - Unit tests: 1315 passing and 11 failing. Main alone gives 1301 passing with the same 11 failures (selection, shortcut and array-feedback tests from main's selection rework), so none are new.
  - Packaging module: 119 passing. MCP: 73 passing. Lint is clean.
  - Browser `can-collar`, `import-units`, `packaging-accessories`, `autopack-sequence`, `board-appearance`, `cad-apply`, `packaging-module`, `primary-label-cad` and `primary-products` pass.

## Repairs to main's failing tests (main deploys were blocked)

Main's Cloudflare deploy runs the unit tests, and 11 of them were failing after the selection and shortcut rework (#181), so main had not deployed since #180. This release fixes them:

- **Undo retry (a real bug).** `SceneHistory.Replay` re-adds a failed Undo/Redo step only if the step has not already put itself back. 3Dstudio's restore does that itself, so a failed Undo used to appear twice in the history.
- **Shortcut handling.** `KeyDown` looks up open dialogs only when a document exists, and treats the event target itself, or an ancestor, as text entry. In the browser the behaviour is the same.
- **Array cleanup.** `CreateArray` asks the viewer to render only when a viewer exists.
- **Stale tests updated for #181:**
  - the selection outline replaced the selection box
  - the rectangle selection fixture now has `navigation.enabled`
  - the toolbar buttons are now named "Undo last edit" / "Redo last edit"

Results:

- **Unit:** 1326 passing, 0 failing.
- **Browser smoke suite:** `auth`, `landing-signin`, `workspace-commands`, `workspace-editing`, `module-panels`, `command-bar`, `messenger-ai-history`, `ai-creations`, `packaging-module`, `mcp-consent` and `cad-conversion` pass. So do `selection-groups`, `selected-orbit`, `can-collar` and `import-units`.
- **MCP:** after merging main 1.0.3 (#183), the MCP tool-list test caps the compact list below 40 instead of 30, because 1.0.3 deliberately adds direct 3Dstudio tools. It also checks that `studio.create` and `studio.node.update` are listed. MCP: 74 passing.
- **Still failing:** browser `3dstudio` times out at "coalesced width and depth" on unchanged main as well. It is not in the smoke suite and is left for a separate fix.

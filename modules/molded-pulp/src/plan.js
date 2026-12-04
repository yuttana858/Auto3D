import { PulpTypes, DefaultRadiusMm, PulpRadiusRules, SheetExtraMm } from './state.js';
import { SenseBounds, SheetRect, BottomHeightfield } from './surface.js';
import { FormTop, SheetSurfaces, PocketMetrics, ShellVolume, FootprintIslands } from './tray.js';
import { DetailGrid, OffsetDown, RoundEdges, SlopeLimit } from './field.js';
import { ShellMesh } from './mesh.js';
import { AdaptiveShellMesh } from './rtin.js';
import { PlanFeatures, PocketLandMm } from './rules.js';
import { ApplyRibs, ApplyLugs } from './features.js';
import { ClamshellShells, ToLocal, ComponentToWorld } from './orient.js';
import { NurbsShell } from './nurbs/shell.js';
import { LoftPocketWalls } from './nurbs/loft.js';
import { ProductSurface, ProductSurfaceProblem, PlateauLand } from './nurbs/surface.js';
import { SmoothShellMesh } from './nurbs/display.js';
import { RoundedSheetSurface, RoundedSheetMesh } from './nurbs/sheet.js';

const kb = 'MP knowledge base · mp-des-dfm-rules-by-process-type';
const KB_RIBS = 'MP knowledge base · mp-des-structural-features (ribs and gussets)';
const r1 = v => Math.round (v * 10) / 10;

// Design-for-manufacture review of a planned tray. Rules and their basis come from the MP knowledge base; values marked
// there as typical industry values are advisory, so every finding is a warning or note, never a hard block.
export function PulpChecks (draft, bounds, rect, metrics = null)
{
    const type = PulpTypes[draft.pulpType], out = [], add = (id, severity, message, basis = kb) => out.push ({ id, severity, message, basis });
    const depth = metrics?.formDepthMm ?? draft.formDepthMm;
    if (draft.thicknessMm < type.rangeMm[0] || draft.thicknessMm > type.rangeMm[1]) { add ('MP-T1', 'warning', `${draft.thicknessMm} mm is outside the ${type.rangeMm[0]}–${type.rangeMm[1]} mm range reported for ${type.short}.`); }
    if (draft.draftDeg === 0) { add ('MP-D0', 'warning', 'No draft: a straight-pull pulp tool needs draft to release the part.'); }
    else if (draft.draftDeg < type.minDraftDeg) { add ('MP-D1', 'warning', `Draft ${draft.draftDeg}° is below the ${type.minDraftDeg}° minimum suggested for ${type.short}.`); }
    if (draft.draftDeg > 7) { add ('MP-D2', 'note', 'Draft above 7° exceeds common published guidance (1–7°); pockets will open wide.'); }
    if (depth > 90) { add ('MP-H1', 'warning', 'Form depth above 90 mm exceeds a published single-cavity depth limit.'); }
    const narrow = metrics?.narrowestProductMm ?? Math.min (bounds.size[0], bounds.size[2]);
    if (depth > narrow) { add ('MP-H2', 'warning', `Form depth ${r1 (depth)} mm exceeds the narrowest product footprint (${r1 (narrow)} mm); height-to-width above about 1:1 is hard to form.`); }
    if (depth > bounds.size[1]) { add ('MP-H3', 'note', `Form depth is taller than the products (${r1 (bounds.size[1])} mm); the tray rim will stand above them.`); }
    const run = draft.draftDeg > 0 ? depth * Math.tan (draft.draftDeg * Math.PI / 180) : 0, needed = run + draft.thicknessMm + draft.clearanceMm;
    const sheetExtra = SheetExtraMm (draft), margin = Math.min (sheetExtra.lengthMm, sheetExtra.widthMm) / 2;
    if (margin < needed) { add ('MP-M1', 'warning', `Add material: ${r1 (margin)} mm per side is less than the ${r1 (needed)} mm the drafted outer wall needs to reach full depth. Increase additional length/width to at least ${r1 (needed * 2)} mm.`); }
    if (draft.clearanceMm === 0) { add ('MP-C1', 'note', 'Zero clearance: products may bind in their pockets after drying shrinkage.'); }
    // Radii (KB G-04, G-05; tool side from the NURBS output).
    const edge = draft.edgeRadiusMm ?? DefaultRadiusMm, corner = draft.cornerRadiusMm ?? DefaultRadiusMm, rules = 'MP knowledge base · mp-des-dfm-checklist-and-rule-tables (G-04, G-05)';
    const edgeMin = draft.pulpType === 'type1' ? Math.max (PulpRadiusRules.edgeMinMm, draft.thicknessMm) : PulpRadiusRules.edgeMinMm;
    if (edge < edgeMin) { add ('MP-RD1', 'warning', `Edge radius ${r1 (edge)} mm is below the ${r1 (edgeMin)} mm minimum${draft.pulpType === 'type1' ? ' (at least the wall thickness for Type 1)' : ''}: sharp edges thin and tear the fibre mat.`, rules); }
    if (corner < PulpRadiusRules.cornerMinMm && depth > PulpRadiusRules.cornerDepthMm) { add ('MP-RD2', 'warning', `Corner radius ${r1 (corner)} mm is below the 6 mm suggested for corners deeper than 30 mm (6–12 mm preferred).`, rules); }
    if (edge <= draft.thicknessMm) { add ('MP-RD3', 'note', `Edge radius ${r1 (edge)} mm is not above the ${r1 (draft.thicknessMm)} mm wall: convex edges come out sharp on the tool side.`, 'Molded Pulp NURBS output (tool side = product side offset by the thickness)'); }
    if (metrics) {
        if (metrics.minRibMm !== null && metrics.minRibMm < 8) { add ('MP-R1', 'warning', `Pockets are ${r1 (metrics.minRibMm)} mm apart at the plateau; keep cavities at least 8 mm apart.`); }
        if (metrics.combinedPockets > 0) { add ('MP-R2', 'note', `${metrics.productIslands} products sit in ${metrics.pocketCount} pocket${metrics.pocketCount === 1 ? '' : 's'}: products closer than ${PocketLandMm} mm of land at the rim share one combined cavity${metrics.combinedPockets === 1 ? '' : ' each'} (too-thin land is lowered to a rounded divider), and ribs and checks treat each combined cavity as one pocket. Space products for at least ${PocketLandMm} mm of land for separate pockets.`); }
        else if (metrics.productIslands > metrics.pocketCount) { add ('MP-R2', 'warning', `${metrics.productIslands} separate product footprints share ${metrics.pocketCount || 'no'} enclosed pocket${metrics.pocketCount === 1 ? '' : 's'}: products are too close for a full-depth rib between them. Spread them apart or reduce depth, draft or clearance.`); }
        if (metrics.achievedDepthMm < depth - 0.01) { add ('MP-H4', 'note', `Achieved depth is ${r1 (metrics.achievedDepthMm)} mm; the sheet or draft limits the requested ${r1 (depth)} mm.`); }
    }
    return out;
}

// Display mesh density is capped at 1025 nodes per side (~0.3 mm on a 300 mm tray): finer computation (ultra) keeps its
// accuracy in the formed shape, but meshing every 0.15 mm node would add millions of triangles that the viewer has to
// build on the main thread, with no visible gain. Every other node of a 2^k + 1 grid is again a 2^(k-1) + 1 grid.
export const MaxDisplaySide = 1025;
function DisplaySurfaces (grid, surfaces)
{
    if (grid.n <= MaxDisplaySide) { return { grid, surfaces }; }
    const stride = (grid.n - 1) / (MaxDisplaySide - 1), n = MaxDisplaySide, top = new Float32Array (n * n), bottom = new Float32Array (n * n);
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) { const k = j * stride * grid.n + i * stride; top[j * n + i] = surfaces.top[k]; bottom[j * n + i] = surfaces.bottom[k]; } }
    return { grid : { ...grid, nx : n, nz : n, n, dx : grid.dx * stride, dz : grid.dz * stride }, surfaces : { top, bottom } };
}

function Origin (rect) { return [(rect.x0 + rect.x1) / 2, rect.baseY, (rect.z0 + rect.z1) / 2]; }

// Groups sheet points (x, z mm) into clusters of neighbouring cells (cellMm bins joined across edges and corners) and
// returns each cluster's point nearest its centroid, largest clusters first.
function Clusters (points, cellMm = 25, limit = 6)
{
    const bins = new Map ();
    for (const p of points) { const key = Math.floor (p[0] / cellMm) + ',' + Math.floor (p[1] / cellMm); if (!bins.has (key)) { bins.set (key, []); } bins.get (key).push (p); }
    const seen = new Set (), groups = [];
    for (const key of bins.keys ()) {
        if (seen.has (key)) { continue; }
        const members = [], stack = [key]; seen.add (key);
        while (stack.length) {
            const k = stack.pop (); members.push (...bins.get (k)); const [a, b] = k.split (',').map (Number);
            for (let da = -1; da <= 1; da++) { for (let db = -1; db <= 1; db++) { const n = (a + da) + ',' + (b + db); if (bins.has (n) && !seen.has (n)) { seen.add (n); stack.push (n); } } }
        }
        const cx = members.reduce ((t, p) => t + p[0], 0) / members.length, cz = members.reduce ((t, p) => t + p[1], 0) / members.length;
        let best = members[0], d = Infinity; for (const p of members) { const e = (p[0] - cx) ** 2 + (p[1] - cz) ** 2; if (e < d) { d = e; best = p; } }
        groups.push ({ at : best, count : members.length });
    }
    return groups.sort ((a, b) => b.count - a.count).slice (0, limit).map (g => g.at);
}

// Adds `at` (component-frame points [x, y, z] in mm on the review surface) to the checks that have a place on the part.
function LocateChecks (checks, { grid, top, origin, pockets, reviewPockets, places, islands, combined = [] })
{
    const point = ([x, z]) => {
        const i = Math.max (0, Math.min (grid.nx - 1, Math.round ((x - grid.x0) / grid.dx))), j = Math.max (0, Math.min (grid.nz - 1, Math.round ((z - grid.z0) / grid.dz)));
        return [Math.round ((x - origin[0]) * 10) / 10, Math.round (top[j * grid.nx + i] * 10) / 10, Math.round ((z - origin[2]) * 10) / 10];
    };
    for (const check of checks) {
        let at = [];
        if (check.id === 'MP-R1' && pockets.minRibAt) { at = [pockets.minRibAt]; }
        // Products sharing a pocket: midway between each product and its nearest neighbours in the same pocket.
        // Combined cavities: one arrow each, at the divider (or the point between two products) nearest the cavity centre.
        if (check.id === 'MP-R2' && combined.length) {
            for (const c of combined.slice (0, 8)) {
                const box = ([x, z]) => x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1, mid = [(c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2];
                const products = (islands?.centres || []).filter (box), between = products.flatMap ((a, i) => products.slice (i + 1).map (b => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]));
                const dividers = (pockets.joins || []).map (j => j.at).filter (box), options = dividers.length ? dividers : between;
                if (options.length) { at.push (options.reduce ((best, p) => Math.hypot (p[0] - mid[0], p[1] - mid[1]) < Math.hypot (best[0] - mid[0], best[1] - mid[1]) ? p : best)); }
            }
        }
        else if (check.id === 'MP-R2' && islands?.centres) {
            for (const r of reviewPockets.pockets) {
                const inside = islands.centres.filter (([x, z]) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);
                for (const a of inside) {
                    const d = Math.min (...inside.filter (b => b !== a).map (b => Math.hypot (a[0] - b[0], a[1] - b[1])));
                    for (const b of inside) {
                        if (b === a || Math.hypot (a[0] - b[0], a[1] - b[1]) > d * 1.05) { continue; }
                        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (!at.some (p => Math.hypot (p[0] - mid[0], p[1] - mid[1]) < 1)) { at.push (mid); }
                    }
                }
            }
            at = at.slice (0, 8);
        }
        if (check.id === 'MP-R3' && check.bare) { at = Clusters (check.bare, 10, 8); delete check.bare; }
        if (check.id === 'MP-RD6' && places) { at = Clusters (places.sharp); }
        if (check.id === 'MP-RD5' && places) { at = Clusters (places.small); }
        if (at.length) { check.at = at.map (point); }
    }
}

// One shell formed in its own frame (+Y = pull direction): sense → form → rules → ribs → offset → lugs → adaptive mesh.
export function FormShell (triangles, draft, options = {})
{
    const detail = options.detail || draft.detail || 'standard', bounds = SenseBounds (triangles), rect = SheetRect (bounds, draft), origin = Origin (rect);
    const depth = options.depthMm ?? draft.formDepthMm, grid = DetailGrid (rect, draft, detail), progress = options.onProgress || (() => {});
    progress ('sensing', 0.1); const field = BottomHeightfield (triangles, grid, rect.baseY);
    progress ('forming', 0.3); const { top, slope, cleared } = FormTop (field, grid, draft, depth);
    let achieved = 0; for (const v of top) { if (v > achieved) { achieved = v; } }
    progress ('features', 0.55);
    const edgeMin = draft.pulpType === 'type1' ? Math.max (PulpRadiusRules.edgeMinMm, draft.thicknessMm) : PulpRadiusRules.edgeMinMm;
    // Pockets closer than the minimum land act as one cavity when edges are rounded (the rounding then lowers that land).
    const edgeOn = (draft.edgeRadiusMm ?? 0) > 0, pockets = PocketMetrics (top, grid, achieved, { joinMm : edgeOn ? PocketLandMm : 0 }), islands = FootprintIslands (field, grid);
    // Products in each cavity (by footprint centre): a cavity holding several products is one combined pocket, whether
    // forming already merged them or their land was too narrow to keep.
    const inside = (c, [x, z]) => x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1;
    for (const c of pockets.cavities) { c.products = islands.centres.filter (p => inside (c, p)).length; }
    const features = PlanFeatures ({ draft, depthMm : achieved, slope : Number.isFinite (slope) ? slope : 1e6, rect, pockets : pockets.cavities, minRadiusMm : edgeMin, skirtRunMm : Number.isFinite (slope) ? achieved / slope : 0, clamshell : options.clamshell || 'none' });
    if (features.ribs.length) { ApplyRibs (top, grid, features.ribs, achieved, Number.isFinite (slope) ? slope : 1e6); }
    // Rolling-ball edge rounding (KB G-04: molded fibre always forms with rounded edges): the review surface, the tool
    // side, the faceted STEP and the checks use the rounded shape; the smooth NURBS path keeps the formed one and adds its
    // own fillets. Narrow land takes the largest radius it holds, down to the knowledge-base minimum.
    progress ('rounding', 0.62);
    const edge = draft.edgeRadiusMm ?? 0;
    // Land next to the sheet edge (strips between the outer pockets and the skirt) keeps its height at any radius, so the
    // requested overall size holds; between pockets the minimum applies and too-thin ridges are lowered (MP-RD5 warns).
    const sheetExtra = SheetExtraMm (draft), outerMm = Math.max (sheetExtra.lengthMm, sheetExtra.widthMm) / 2 + draft.clearanceMm + edge;
    const rounding = edge > 0 ? RoundEdges (top, grid, edge, { ceiling : cleared, depthMm : achieved, minMm : Math.min (edge, edgeMin), outerMm, thinMm : PocketLandMm / 2, ribMm : features.cavityRib?.heightMm ?? 0 }) : null;
    // Balls rest only at grid nodes, so a few rounded steps can come out steeper than the draft: limit the slope again
    // (this only lowers, opening walls away from the product) so the part still releases from a straight-pull tool.
    const review = rounding ? SlopeLimit (rounding.top, grid, Number.isFinite (slope) ? slope : Infinity) : top;
    if (rounding) { for (let k = 0; k < review.length; k++) { review[k] = Math.min (achieved, Math.max (0, review[k])); } }
    progress ('thickness', 0.7); const bottom = OffsetDown (review, grid, draft.thicknessMm);
    if (features.lugs.length && Number.isFinite (slope)) { const lugFit = { rimMm : edge + 2, minRadiusMm : edgeMin }; features.lugs = ApplyLugs (top, grid, features.lugs, achieved, slope, lugFit); if (rounding) { ApplyLugs (review, grid, features.lugs, achieved, slope, lugFit); } }
    // Pockets that open into one another once rounded count as one pocket (the rules then apply to the combined cavity).
    // Counted below the rounded rims and below the rib floors (a rib groove is not a pocket).
    const ribFloorMm = Math.max (0, ...features.ribs.map (r => r.depthMm + 0.5));
    const reviewPockets = rounding ? PocketMetrics (review, grid, achieved - Math.max (0.5, rounding.maxUsedMm, ribFloorMm)) : pockets;
    progress ('meshing', 0.85); const surfaces = { top : review, bottom }, display = DisplaySurfaces (grid, surfaces), meshId = options.id || 'pulp-tray';
    // NURBS output (STEP and future solid modeling) from the same surfaces the review mesh shows, in world mm.
    const nurbs = NurbsShell (grid, surfaces, { baseY : rect.baseY, direction : options.direction || '+y', id : options.shellName || 'Tray' });
    // Phase 2 check (on request): smooth lofted walls built from this shell's review field, reported without geometry.
    const loft = options.loftCheck ? LoftSummary (LoftPocketWalls (grid, top, { depthMm : achieved, wallToleranceMm : WallTolerance (draft, grid), skirtWall : draft.skirtWall === true }), options.shellName || 'Tray') : null;
    const smooth = options.smoothSurface ? SmoothShell (grid, top, achieved, rect.baseY, draft, options) : null;
    // Smooth display (Standard detail or finer): the tray shown from its smooth product surface instead of the review
    // mesh, whose walls saw-tooth between grid cells. Rims fall back to sharp when the plateau is too narrow for them, and
    // the review mesh stays when no smooth surface can be built (merged pockets, for example).
    // Rounding that joins pockets (land too narrow for two rims) changes the shape the smooth path would loft from the
    // formed field: show the rounded review mesh instead of separate sharp-edged pockets whose walls nearly touch.
    // A combined cavity counts as one pocket even where a lowered divider still stands above the counting level.
    const combined = pockets.cavities.filter (c => c.members.length > 1 || c.products > 1), pocketCount = Math.min (reviewPockets.pocketCount, pockets.cavities.length);
    const joined = rounding && pocketCount < pockets.pocketCount;
    const smoothMesh = options.smoothDisplay && detail !== 'draft' ? (joined ? { reason : `Rounding joins ${pockets.pocketCount} pockets into ${pocketCount}: the land between them is too narrow for two rims, so the rounded review surface is shown.` } : SmoothDisplay (grid, top, achieved, draft, origin, options, meshId)) : null;
    // The review mesh is built only when it is shown (the smooth display replaces it when one can be built).
    const component = smoothMesh?.component || AdaptiveShellMesh (display.grid, display.surfaces, origin, meshId, grid.toleranceMm, Math.max (1.5, draft.thicknessMm));
    const volume = ShellVolume (surfaces, grid);
    const metrics = { lengthMm : r1 (rect.lengthMm), widthMm : r1 (rect.widthMm), thicknessMm : draft.thicknessMm, formDepthMm : r1 (depth), achievedDepthMm : r1 (achieved), overallHeightMm : r1 (achieved + draft.thicknessMm), footprintLengthMm : r1 (bounds.size[0]), footprintWidthMm : r1 (bounds.size[2]), productHeightMm : r1 (bounds.size[1]), pocketCount, combinedPockets : combined.length, productIslands : islands.count, narrowestProductMm : islands.narrowestMm === null ? null : r1 (islands.narrowestMm), minRibMm : pockets.minRibMm === null ? null : r1 (pockets.minRibMm), edgeRadiusUsedMm : rounding ? { min : r1 (rounding.minUsedMm), max : r1 (rounding.maxUsedMm) } : null, detail, cellMm : Math.round (grid.cell * 1000) / 1000, gridNodes : grid.nx * grid.nz, triangles : component.triangleCount, fullGridTriangles : (display.grid.n - 1) ** 2 * 4, volumeCm3 : r1 (volume / 1000), estimatedMassG : r1 (volume / 1000 * PulpTypes[draft.pulpType].densityGcm3), ribCount : features.ribs.length, lugCount : features.lugs.length, nestingPitchMm : features.nesting?.pitchMm ?? null, nestingRatio : features.nesting?.ratio ?? null };
    const checks = [...PulpChecks (draft, bounds, rect, metrics), ...features.warnings.map (w => ({ id : w.id, severity : w.severity || 'warning', message : w.message, basis : 'MP knowledge base · mp-des-structural-features' }))];
    if (rounding?.sharpOuter) {
        checks.push ({ id : 'MP-RD6', severity : 'warning', message : `The plateau strip between the outer pockets and the skirt is too narrow for rounded rims, so those edges stay sharp to keep the requested ${r1 (rect.lengthMm)} × ${r1 (rect.widthMm)} mm size. Turn on Auto-adjust length × width (or add material) for rounded rims.`, basis : 'MP knowledge base · mp-des-dfm-checklist-and-rule-tables (G-04)' });
    }
    if (rounding && rounding.minUsedMm > 0 && rounding.minUsedMm < edge - 0.05) {
        checks.push ({ id : 'MP-RD5', severity : 'warning', message : `Narrow land holds only ${r1 (rounding.minUsedMm)} mm edges, not ${r1 (edge)} mm: posts, ridges or strips narrower than two radii are rounded smaller${rounding.minUsedMm <= edgeMin + 0.05 ? ', and where even the ' + r1 (edgeMin) + ' mm minimum does not fit they are lowered (pockets may open into one another)' : ''}. Widen the spacing or add material for full radii.`, basis : 'MP knowledge base · mp-des-dfm-checklist-and-rule-tables (G-04, G-10)' });
    }
    // Divider ribs: between neighbouring products of a combined cavity, a rib needs a crest of two minimum radii. Where the
    // gap is too small, the products stand side by side with nothing between them (MP-R3).
    const bare = [];
    if (features.cavityRib && rounding) {
        const height = ([x, z]) => { const i = Math.round ((x - grid.x0) / grid.dx), j = Math.round ((z - grid.z0) / grid.dz); return i >= 0 && j >= 0 && i < grid.nx && j < grid.nz ? review[j * grid.nx + i] : Infinity; };
        for (const c of combined) {
            const products = islands.centres.filter (p => inside (c, p));
            for (const a of products) {
                const d = Math.min (...products.filter (b => b !== a).map (b => Math.hypot (a[0] - b[0], a[1] - b[1])));
                for (const b of products) {
                    if (b === a || a[0] + a[1] * 1e-6 > b[0] + b[1] * 1e-6 || Math.hypot (a[0] - b[0], a[1] - b[1]) > d * 1.05) { continue; }
                    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (height (mid) < 3) { bare.push (mid); }
                }
            }
        }
        if (bare.length) {
            checks.push ({ id : 'MP-R3', severity : 'warning', message : `No room for a divider rib between ${bare.length} pair${bare.length === 1 ? '' : 's'} of neighbouring products in a combined cavity: a rib needs about ${r1 (features.cavityRib.crestMm + 2 * draft.clearanceMm)} mm between products at the base (a ${r1 (features.cavityRib.crestMm)} mm crest plus clearance). They sit side by side with nothing between them; space them further apart if they must not touch.`, basis : KB_RIBS, bare });
        }
    }
    // Where each located check points on the part (the review callouts): component-frame mm, on the review surface.
    LocateChecks (checks, { grid, top : review, origin, pockets, reviewPockets, places : rounding?.places, islands, combined });
    progress ('done', 1);
    if (smoothMesh?.component) {
        metrics.display = 'smooth'; metrics.triangles = smoothMesh.component.triangleCount; metrics.radii = { ...smoothMesh.radii };
        if (smoothMesh.limited) {
            const want = smoothMesh.radii.floorFilletMm, add = Math.ceil (2 * want + 0.5 - smoothMesh.land.narrowestMm) * 2;
            checks.push ({ id : 'MP-RD4', severity : 'warning', message : `Rims are rounded to ${r1 (smoothMesh.radii.rimFilletMm)} mm, not ${r1 (want)} mm: the plateau is ${r1 (smoothMesh.land.narrowestMm)} mm wide between ${smoothMesh.land.between}. Add about ${add} mm of extra material (length and width) for the full radius; the smooth STEP export does this automatically.`, basis : 'Molded Pulp NURBS output (rim fillets need two radii of plateau)' });
        }
    } else if (options.smoothDisplay) { metrics.display = 'review'; metrics.smoothDisplayReason = smoothMesh?.reason || 'Draft detail shows the review mesh.'; }
    return { bounds, rect, origin, grid, metrics, checks, nurbs, loft, smooth, features : { ribs : features.ribs, lugs : features.lugs, rib : features.rib, cavityRib : features.cavityRib, nesting : features.nesting, hinge : features.hinge, trace : features.trace }, component, ...(options.keepSurfaces ? { surfaces, field, formed : top } : {}) };
}

// Living hinge bead: a solid half-cylinder of radius ~ wall thickness along the longer flange edge (KB: hinge axis in the
// parting plane), centred on the parting plane, in the first shell's local frame (positions relative to its origin).
function HingeComponent (shell, draft)
{
    const rect = shell.rect, r = Math.max (1, draft.thicknessMm), y = shell.metrics.achievedDepthMm + rect.baseY, segments = 12, origin = shell.origin;
    // Edge frame: start point P, along-edge direction A (length L) and outward direction O.
    const alongX = rect.lengthMm >= rect.widthMm, L = alongX ? rect.lengthMm : rect.widthMm;
    const P = alongX ? [rect.x0, rect.z0] : [rect.x0, rect.z0], A = alongX ? [1, 0] : [0, 1], O = alongX ? [0, -1] : [-1, 0];
    const at = (a, o) => [P[0] + A[0] * a + O[0] * o, P[1] + A[1] * a + O[1] * o];
    const positions = [], normals = [], uvs = [], indices = [];
    const add = (a, o, yy, n) => { const [x, z] = at (a, o); positions.push (x - origin[0], yy - origin[1], z - origin[2]); normals.push (O[0] * n[0] + A[0] * n[2], n[1], O[1] * n[0] + A[1] * n[2]); uvs.push (0, 0); return positions.length / 3 - 1; };
    // n = [outward, up, along] components.
    const ring = a => { const ids = []; for (let s = 0; s <= segments; s++) { const g = -Math.PI / 2 + Math.PI * s / segments; ids.push (add (a, r * Math.cos (g), y + r * Math.sin (g), [Math.cos (g), Math.sin (g), 0])); } return ids; };
    const first = ring (0), last = ring (L);
    for (let s = 0; s < segments; s++) { indices.push (first[s], first[s + 1], last[s + 1], first[s], last[s + 1], last[s]); }
    for (const [a, along, flip] of [[0, -1, false], [L, 1, true]]) {
        const rim = []; for (let s = 0; s <= segments; s++) { const g = -Math.PI / 2 + Math.PI * s / segments; rim.push (add (a, r * Math.cos (g), y + r * Math.sin (g), [0, 0, along])); }
        for (let s = 1; s < segments; s++) { if (flip) { indices.push (rim[0], rim[s], rim[s + 1]); } else { indices.push (rim[0], rim[s + 1], rim[s]); } }
    }
    const t0 = add (0, 0, y + r, [-1, 0, 0]), b0 = add (0, 0, y - r, [-1, 0, 0]), t1 = add (L, 0, y + r, [-1, 0, 0]), b1 = add (L, 0, y - r, [-1, 0, 0]);
    indices.push (t0, b1, t1, t0, b0, b1);
    // The frame (A, up, O) is right-handed for an X-min edge and left-handed for a Z-min edge; wind outward in both.
    const handed = A[1] * O[0] - A[0] * O[1];
    if (handed < 0) { for (let i = 0; i < indices.length; i += 3) { const s = indices[i + 1]; indices[i + 1] = indices[i + 2]; indices[i + 2] = s; } }
    const p = Float32Array.from (positions);
    return { id : 'pulp-hinge', materialRole : 'pulp', positions : p, normals : Float32Array.from (normals), uvs : Float32Array.from (uvs), indices : Uint16Array.from (indices), triangleCount : indices.length / 3, edge : alongX ? 'length' : 'width' };
}

// Formed tray, or a clamshell of two shells meeting at a parting plane. All components come back in world mm relative to
// the plan origin (centre of the base sheet on the lowest product point).
export function PlanTray (triangles, draft, options = {})
{
    const mode = draft.clamshell || 'none', directions = ClamshellShells[mode], world = SenseBounds (triangles);
    const worldRect = SheetRect (world, draft), origin = Origin (worldRect);
    if (mode === 'none') {
        const shell = FormShell (triangles, draft, options);
        return { apiVersion : 1, units : 'mm', kind : 'tray', clamshell : 'none', draft : { ...draft }, bounds : shell.bounds, rect : shell.rect, origin : shell.origin, metrics : shell.metrics, checks : shell.checks, features : shell.features, components : [shell.component], nurbs : PlanNurbs ([shell.nurbs]), ...(shell.loft ? { loft : [shell.loft] } : {}), ...(shell.smooth ? { smooth : [shell.smooth] } : {}) };
    }
    const axis = { 'top-bottom' : 1, 'side-x' : 0, 'side-z' : 2 }[mode], parting = world.min[axis] + world.size[axis] * draft.partingFraction;
    const shells = [], components = [];
    directions.forEach ((direction, index) => {
        const local = ToLocal (triangles, direction), localBounds = SenseBounds (local), depth = index === 0 ? parting - world.min[axis] : world.max[axis] - parting;
        const report = (phase, value) => options.onProgress?.(phase, (index + value) / directions.length);
        const shell = FormShell (local, draft, { ...options, depthMm : Math.max (1, depth), clamshell : mode, id : index === 0 ? 'pulp-shell-a' : 'pulp-shell-b', onProgress : report, direction, shellName : index === 0 ? 'Shell A' : 'Shell B' });
        shells.push ({ direction, shell, localBounds });
        components.push (ComponentToWorld (shell.component, direction, shell.origin, origin));
        if (index === 0 && shell.features.hinge) { components.push (ComponentToWorld (HingeComponent (shell, draft), direction, shell.origin, origin)); }
    });
    const metrics = { ...shells[0].shell.metrics, shells : shells.map (({ direction, shell }) => ({ direction, ...shell.metrics })), partingMm : r1 (parting - world.min[axis]), hinge : Boolean (shells[0].shell.features.hinge), triangles : components.reduce ((sum, c) => sum + c.triangleCount, 0), volumeCm3 : r1 (shells.reduce ((s, x) => s + x.shell.metrics.volumeCm3, 0)), estimatedMassG : r1 (shells.reduce ((s, x) => s + x.shell.metrics.estimatedMassG, 0)), pocketCount : shells.reduce ((s, x) => s + x.shell.metrics.pocketCount, 0) };
    const checks = shells.flatMap (({ direction, shell }) => shell.checks.map (c => ({ ...c, message : `Shell ${direction}: ${c.message}` })));
    checks.push ({ id : 'MP-CL1', severity : 'note', message : 'Clamshell flanges meet at the parting plane; a friction fit typically needs 0.2–0.5 mm interference (typical industry value), set in tooling.', basis : 'MP knowledge base · mp-des-structural-features (snap, lock and click features)' });
    return { apiVersion : 1, units : 'mm', kind : 'tray', clamshell : mode, draft : { ...draft }, bounds : world, rect : worldRect, origin, metrics, checks, features : { shells : shells.map (({ direction, shell }) => ({ direction, ...shell.features })), trace : shells[0].shell.features.trace }, components, nurbs : PlanNurbs (shells.map (({ shell }) => shell.nurbs)), ...(options.loftCheck ? { loft : shells.map (({ shell }) => shell.loft) } : {}), ...(options.smoothSurface ? { smooth : shells.map (({ shell }) => shell.smooth) } : {}) };
}

// Flat sheet(s) under the grouped products (one per shell for a clamshell), sized to the exact footprint plus the
// additional material and placed on the products' extreme point along each pull direction.
export function PlanSheet (triangles, draft)
{
    const mode = draft.clamshell || 'none', bounds = SenseBounds (triangles), worldRect = SheetRect (bounds, draft), origin = Origin (worldRect), components = [], shells = [], solids = [];
    // Plan-view corners rounded by the corner radius (at most just under half the shorter side).
    const radius = Math.min (draft.cornerRadiusMm ?? DefaultRadiusMm, 0.49 * Math.min (worldRect.lengthMm, worldRect.widthMm));
    ClamshellShells[mode].forEach ((direction, index) => {
        const local = ToLocal (triangles, direction), rect = SheetRect (SenseBounds (local), draft), localOrigin = Origin (rect), id = index ? 'pulp-sheet-b' : 'pulp-sheet', name = index ? 'Sheet B' : 'Sheet';
        const grid = { x0 : rect.x0, z0 : rect.z0, dx : rect.lengthMm, dz : rect.widthMm, nx : 2, nz : 2, cell : Math.max (rect.lengthMm, rect.widthMm) };
        const surfaces = SheetSurfaces (grid, draft);
        if (radius > 0.05) {
            components.push (ComponentToWorld (RoundedSheetMesh (rect, radius, { y0 : -draft.thicknessMm, y1 : 0, origin : localOrigin, id }), direction, localOrigin, origin));
            solids.push (RoundedSheetSurface (rect, radius, { y0 : -draft.thicknessMm, y1 : 0, baseY : rect.baseY, direction, id : name }));
        } else { components.push (ComponentToWorld (ShellMesh (grid, surfaces, localOrigin, id), direction, localOrigin, origin)); }
        shells.push (NurbsShell (grid, surfaces, { baseY : rect.baseY, direction, id : name }));
    });
    const volume = (worldRect.lengthMm * worldRect.widthMm - (radius > 0.05 ? (4 - Math.PI) * radius * radius : 0)) * draft.thicknessMm * components.length;
    const metrics = { lengthMm : r1 (worldRect.lengthMm), widthMm : r1 (worldRect.widthMm), thicknessMm : draft.thicknessMm, sheets : components.length, footprintLengthMm : r1 (bounds.size[0]), footprintWidthMm : r1 (bounds.size[2]), productHeightMm : r1 (bounds.size[1]), volumeCm3 : r1 (volume / 1000), estimatedMassG : r1 (volume / 1000 * PulpTypes[draft.pulpType].densityGcm3) };
    return { apiVersion : 1, units : 'mm', kind : 'sheet', clamshell : mode, draft : { ...draft }, bounds, rect : worldRect, origin, metrics : { ...metrics, cornerRadiusMm : radius > 0.05 ? Math.round (radius * 100) / 100 : 0 }, checks : PulpChecks (draft, bounds, worldRect), components, nurbs : { ...PlanNurbs (shells), ...(solids.length ? { solids } : {}) } };
}

// NURBS output of a plan: one closed B-rep shell per formed shell or sheet (the clamshell hinge bead is display only for
// now), in world millimetres (absolute, matching the sensed products).
function LoftSummary (result, shell)
{
    return { shell, ok : result.ok, reason : result.reason, controls : result.controls ?? 0, maxDistanceMm : result.maxDistanceMm ?? null, toleranceMm : result.wallToleranceMm ?? null, merges : result.merges?.length || 0, faces : (result.faces || []).map (f => ({ id : f.id, kind : f.kind, holes : f.holes.length, ...(f.raisedMm !== undefined ? { raisedMm : f.raisedMm } : {}) })), walls : result.walls.map (w => ({ id : w.id, kind : w.kind, outlineControls : w.outlineControls, heightControls : w.heightControls, maxDistanceMm : w.maxDistanceMm, withinTolerance : w.withinTolerance })) };
}
// Smooth walls must stay within a quarter of the process tolerance of the review surface, but the review surface itself is
// only good to about half a grid cell (its iso-contours carry that noise): a coarser grid gets a proportionate limit.
export function WallTolerance (draft, grid) { return Math.max (0.25 * PulpTypes[draft.pulpType].toleranceMm, 0.55 * Math.max (grid.dx, grid.dz)); }

// Smooth product-side surface (Phase 2 output) radii from the draft: the edge radius on floors, rims and the skirt top,
// the corner radius on the skirt's plan corners (state.js: defaults and knowledge-base minima).
export function SmoothSurfaceRadii (draft)
{
    const edge = draft.edgeRadiusMm ?? DefaultRadiusMm, corner = draft.cornerRadiusMm ?? DefaultRadiusMm;
    return { floorFilletMm : edge, rimFilletMm : edge, skirtCornerMm : corner };
}

// One shell's smooth product surface: { surface } or { problem }, with the plateau strips it was checked against.
function SmoothShell (grid, top, depthMm, baseY, draft, options)
{
    const radii = options.radii || SmoothSurfaceRadii (draft);
    const loft = LoftPocketWalls (grid, top, { depthMm, wallToleranceMm : WallTolerance (draft, grid), skirtWall : true, skirtCornerMm : radii.skirtCornerMm });
    const id = options.shellName || 'Tray', land = loft.ok && loft.walls.length ? PlateauLand (loft) : null;
    const problem = ProductSurfaceProblem (loft, radii);
    if (problem) { return { id, problem, land, radii }; }
    const surface = ProductSurface (loft, { baseY, direction : options.direction || '+y', id, ...radii });
    return { id, surface, land, radii, faces : surface.faces.length, maxDistanceMm : loft.maxDistanceMm };
}

function SmoothDisplay (grid, top, depthMm, draft, origin, options, meshId)
{
    const radii = SmoothSurfaceRadii (draft), tolerance = WallTolerance (draft, grid);
    const loft = LoftPocketWalls (grid, top, { depthMm, wallToleranceMm : tolerance, skirtWall : true, skirtCornerMm : radii.skirtCornerMm });
    // Rims as large as the plateau holds (up to the edge radius): a narrower strip rounds less, and the check reports it.
    const land = loft.ok && loft.walls.some (w => w.kind === 'skirt') ? PlateauLand (loft) : null, fits = land ? Math.floor (Math.max (0, (land.narrowestMm - 0.5) / 2) * 10) / 10 : 0;
    const rim = Math.min (radii.rimFilletMm, fits);
    for (const attempt of [{ ...radii, rimFilletMm : rim }, { ...radii, rimFilletMm : 0 }]) {
        if (ProductSurfaceProblem (loft, attempt)) { continue; }
        const surface = ProductSurface (loft, { baseY : 0, direction : '+y', id : options.shellName || 'Tray', ...attempt });
        return { component : SmoothShellMesh (surface, { thicknessMm : draft.thicknessMm, origin : [origin[0], 0, origin[2]], id : meshId }), radii : attempt, land, limited : attempt.rimFilletMm < radii.rimFilletMm };
    }
    return { reason : ProductSurfaceProblem (loft, radii) };
}

// Plan a tray and its smooth product surface for STEP output. When a plateau strip between a pocket and the skirt is too
// narrow for two rim fillets, the extra material is raised by what that strip lacks (on each side) and the tray formed
// again, up to three times. Strips between two pockets do not change with extra material: they are reported.
export function PlanSmoothSurface (triangles, draft, options = {})
{
    // Strips between two pockets do not widen with extra material: rims shrink to fit them (reported as limitedRimMm).
    // Strips between a pocket and the skirt widen with extra material: it is raised by what they lack.
    let current = { ...draft }, radii = SmoothSurfaceRadii (draft); const start = { length : draft.extraLengthMm, width : draft.extraWidthMm };
    for (let attempt = 0; attempt < 5; attempt++) {
        const plan = PlanTray (triangles, current, { ...options, smoothSurface : true, radii });
        const failing = plan.smooth.filter (s => s.problem);
        if (!failing.length) { return { ...plan, smoothDraft : current, raisedExtraMm : current.extraLengthMm - start.length, ...(radii.rimFilletMm < SmoothSurfaceRadii (draft).rimFilletMm ? { limitedRimMm : radii.rimFilletMm } : {}) }; }
        const need = 2 * radii.rimFilletMm + 0.5, lands = failing.map (s => s.land);
        if (attempt === 4 || lands.some (l => !l)) { throw new Error (failing.map (s => (plan.smooth.length > 1 ? s.id + ': ' : '') + s.problem).join (' ')); }
        const pocket = Math.min (...lands.map (l => l.pocketMm));
        if (pocket < need) {
            const fits = Math.floor (Math.max (0, (pocket - 0.5) / 2) * 10) / 10;
            if (fits <= 0 || fits >= radii.rimFilletMm) { throw new Error (failing.map (s => (plan.smooth.length > 1 ? s.id + ': ' : '') + s.problem).join (' ')); }
            radii = { ...radii, rimFilletMm : fits }; continue;
        }
        const short = Math.max (...lands.map (l => need - l.skirtMm));
        if (!(short > 0)) { throw new Error (failing.map (s => (plan.smooth.length > 1 ? s.id + ': ' : '') + s.problem).join (' ')); }
        const raise = 2 * Math.ceil (short + 0.5);
        current = { ...current, extraLengthMm : Math.min (1000, current.extraLengthMm + raise), extraWidthMm : Math.min (1000, current.extraWidthMm + raise) };
    }
    throw new Error ('The smooth surface could not be built.');
}

function PlanNurbs (shells) { return { apiVersion : 1, units : 'mm', representation : 'brep', degree : 1, shells }; }

export function PlanPulp (stage, triangles, draft, options = {}) { return stage === 'tray' ? PlanTray (triangles, draft, options) : PlanSheet (triangles, draft); }

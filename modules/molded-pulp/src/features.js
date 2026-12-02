// Applies rule-base features to the formed heightfields (heights relative to the sheet top, plateau at depth).
// Ribs: hollow U corrugations cut down from the plateau, with drafted walls, applied to the inner surface before the
// thickness offset so the outer surface follows them (molded pulp ribs are wall folds, not solid ribs).
// Denest lugs: the drafted outer wall pushed out by the stand-off over a short length, ending in a ledge below the rim,
// applied after the offset (the product-side surface moves, the tool side stays put), so a nested part rests on the
// ledge instead of wedging along the whole wall.
function SegmentDistance (x, z, r)
{
    const ux = r.x1 - r.x0, uz = r.z1 - r.z0, len2 = ux * ux + uz * uz;
    const s = len2 > 0 ? Math.max (0, Math.min (1, ((x - r.x0) * ux + (z - r.z0) * uz) / len2)) : 0;
    return Math.hypot (x - r.x0 - ux * s, z - r.z0 - uz * s);
}

export function ApplyRibs (top, grid, ribs, depth, slope)
{
    const { nx, nz, dx, dz, x0, z0 } = grid; let touched = 0;
    for (const rib of ribs) {
        const half = rib.floorWidthMm / 2, reach = half + rib.depthMm / slope, floor = depth - rib.depthMm;
        const i0 = Math.max (0, Math.floor ((Math.min (rib.x0, rib.x1) - reach - x0) / dx)), i1 = Math.min (nx - 1, Math.ceil ((Math.max (rib.x0, rib.x1) + reach - x0) / dx));
        const j0 = Math.max (0, Math.floor ((Math.min (rib.z0, rib.z1) - reach - z0) / dz)), j1 = Math.min (nz - 1, Math.ceil ((Math.max (rib.z0, rib.z1) + reach - z0) / dz));
        for (let j = j0; j <= j1; j++) {
            for (let i = i0; i <= i1; i++) {
                const k = j * nx + i, groove = floor + slope * Math.max (0, SegmentDistance (x0 + i * dx, z0 + j * dz, rib) - half);
                if (groove < top[k]) { top[k] = groove; touched++; }
            }
        }
    }
    return touched;
}

export function ApplyLugs (top, grid, lugs, depth, slope, { rimMm = 0, minRadiusMm = 3 } = {})
{
    const { nx, nz, dx, dz, x0, z0 } = grid, applied = [], original = Float32Array.from (top);
    // A lug is the drafted wall pushed out by the stand-off over the lug length (rounded cosine run-outs at its ends), up
    // to a ledge: the nested part's skirt lands on that ledge instead of wedging. The ledge sits rimMm below the plateau so
    // the rim's edge radius stays clean. A cosine run-out of length L and depth A bends at radius 2L²/(π²A), so
    // L = π·√(A·r/2) keeps the ends at or above the minimum edge radius (KB G-04); the ledge's edges are blended (smooth
    // min / max over the same length on the wall) instead of left as grid steps. A wall too shallow for a ledge gets none.
    const standoff = Math.max (0, ...lugs.map (l => l.standoffMm)), rampMm = Math.max (2, Math.PI * Math.sqrt (standoff * minRadiusMm / 2));
    const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : 0.5 - 0.5 * Math.cos (Math.PI * t);
    const smin = (a, b, k) => { const t = Math.max (k - Math.abs (a - b), 0) / k; return Math.min (a, b) - t * t * k / 4; };
    const ledge = depth - rimMm;
    for (const lug of lugs) {
        const lift = lug.standoffMm * slope, half = lug.lengthMm / 2, reach = half + rampMm, alongX = lug.side === '−Z' || lug.side === '+Z';
        const inward = { '−Z' : [0, 1], '+Z' : [0, -1], '−X' : [1, 0], '+X' : [-1, 0] }[lug.side];
        // Blend length in height: the ledge rolls over through the pad's full lift (the smooth skirt wall follows a rounded
        // shoulder without ringing; a grid-sharp ledge does not fit within tolerance).
        const k = Math.max (1e-3, lift);
        let count = 0;
        if (ledge < 2 * rampMm) { applied.push ({ ...lug, nodes : 0, ledgeMm : null }); continue; }
        // Walk inward from the border across the tangential span; push out nodes on the drafted wall (0 < H < plateau).
        for (let s = -reach; s <= reach; s += Math.min (dx, dz) / 2) {
            const along = smooth ((reach - Math.abs (s)) / rampMm);
            const bx = alongX ? lug.x + s : lug.x, bz = alongX ? lug.z : lug.z + s;
            for (let step = 0; step < Math.max (nx, nz); step++) {
                const x = bx + inward[0] * step * dx, z = bz + inward[1] * step * dz, i = Math.round ((x - x0) / dx), j = Math.round ((z - z0) / dz);
                if (i < 0 || j < 0 || i >= nx || j >= nz) { break; }
                const k2 = j * nx + i, h = original[k2];
                if (h >= ledge) { break; }
                if (h <= 1e-4 || along <= 0) { continue; }
                const pad = smin (h + lift * along, ledge, k), raised = -smin (-h, -pad, Math.min (k, 0.5 * lift * along + 1e-3)); /* relative to the unlugged wall, never compounded */
                if (raised > top[k2]) { top[k2] = Math.min (depth, raised); count++; }
            }
        }
        applied.push ({ ...lug, nodes : count, ledgeMm : Math.round (ledge * 10) / 10 });
    }
    return applied;
}

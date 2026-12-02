// True 3D distance from points to the review surface (a heightfield drawn as two triangles per cell), searching cells
// within a radius. Used to judge NURBS output against the review model: on steep pulp walls a vertical difference
// overstates the error (1 mm sideways is ~14 mm vertically at 4°), so only the 3D distance is meaningful.

// Closest-point distance from p to triangle abc (Ericson, Real-Time Collision Detection 5.1.5), allocation-free.
function PointTriangle (px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz)
{
    const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = px - ax, apy = py - ay, apz = pz - az;
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; if (d1 <= 0 && d2 <= 0) { return Math.hypot (apx, apy, apz); }
    const bpx = px - bx, bpy = py - by, bpz = pz - bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) { return Math.hypot (bpx, bpy, bpz); }
    const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return Math.hypot (apx - v * abx, apy - v * aby, apz - v * abz); }
    const cpx = px - cx, cpy = py - cy, cpz = pz - cz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) { return Math.hypot (cpx, cpy, cpz); }
    const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return Math.hypot (apx - w * acx, apy - w * acy, apz - w * acz); }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return Math.hypot (px - (bx + w * (cx - bx)), py - (by + w * (cy - by)), pz - (bz + w * (cz - bz))); }
    const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
    return Math.hypot (px - (ax + abx * v + acx * w), py - (ay + aby * v + acy * w), pz - (az + abz * v + acz * w));
}

// Returns (x, y, z) => distance (mm) for heights H (relative, same frame as y) on grid { nx, nz, dx, dz, x0, z0 }.
export function SurfaceDistance (grid, H, radiusMm = 2.5)
{
    const { nx, nz, dx, dz, x0, z0 } = grid, ri = Math.max (1, Math.ceil (radiusMm / dx)), rj = Math.max (1, Math.ceil (radiusMm / dz));
    return (x, y, z) => {
        const ci = Math.round ((x - x0) / dx), cj = Math.round ((z - z0) / dz); let best = Infinity;
        for (let j = Math.max (0, cj - rj); j < Math.min (nz - 1, cj + rj); j++) {
            const za = z0 + j * dz, zb = za + dz, gz = z < za ? za - z : z > zb ? z - zb : 0;
            if (gz >= best) { continue; }
            for (let i = Math.max (0, ci - ri); i < Math.min (nx - 1, ci + ri); i++) {
                const xa = x0 + i * dx, xb = xa + dx, gx = x < xa ? xa - x : x > xb ? x - xb : 0;
                // The cell's two triangles lie inside its box: skip it when the box is already farther than the best.
                const ha = H[j * nx + i], hb = H[j * nx + i + 1], hc = H[(j + 1) * nx + i + 1], hd = H[(j + 1) * nx + i];
                const lo = Math.min (ha, hb, hc, hd), hi = Math.max (ha, hb, hc, hd), gy = y < lo ? lo - y : y > hi ? y - hi : 0;
                if (gx * gx + gy * gy + gz * gz >= best * best) { continue; }
                best = Math.min (best, PointTriangle (x, y, z, xa, ha, za, xb, hb, za, xb, hc, zb), PointTriangle (x, y, z, xa, ha, za, xb, hc, zb, xa, hd, zb));
            }
        }
        return best;
    };
}

// Heightfield operators for forming, written to stay fast at multi-million-node grids (they run in a worker for the
// fine and ultra detail tiers). All fields are Float32Array, row-major, index j * n + i, X along i and Z along j.
import { PulpDetail } from './state.js';

// Square node grid of 2^k + 1 per side over the sheet (required by the adaptive mesher). Spacing may differ in X and Z.
export function DetailGrid (rect, draft, detailName = draft.detail || 'standard')
{
    const tier = PulpDetail[detailName] || PulpDetail.standard;
    const cell = draft.resolutionMm ?? (detailName === 'standard' ? Math.max (0.5, Math.min (tier.cellMm, draft.thicknessMm)) : tier.cellMm);
    const wanted = Math.ceil (Math.max (rect.lengthMm, rect.widthMm) / cell);
    let side = 3; while (side - 1 < wanted && side < tier.maxSide) { side = (side - 1) * 2 + 1; }
    const dx = rect.lengthMm / (side - 1), dz = rect.widthMm / (side - 1);
    return { x0 : rect.x0, z0 : rect.z0, dx, dz, nx : side, nz : side, n : side, cell : Math.max (dx, dz), detail : detailName, toleranceMm : tier.toleranceMm };
}

// Indexed binary min-heap over node ids keyed by a Float32Array (decrease-key in place).
class NodeHeap
{
    constructor (keys) { this.keys = keys; this.heap = new Int32Array (keys.length); this.pos = new Int32Array (keys.length).fill (-1); this.size = 0; }
    Less (a, b) { return this.keys[this.heap[a]] < this.keys[this.heap[b]]; }
    Swap (a, b) { const h = this.heap, t = h[a]; h[a] = h[b]; h[b] = t; this.pos[h[a]] = a; this.pos[h[b]] = b; }
    Up (i) { while (i > 0) { const p = (i - 1) >> 1; if (!this.Less (i, p)) { break; } this.Swap (i, p); i = p; } }
    Down (i)
    {
        for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < this.size && this.Less (l, m)) { m = l; } if (r < this.size && this.Less (r, m)) { m = r; } if (m === i) { return; } this.Swap (i, m); i = m; }
    }
    Push (id) { this.heap[this.size] = id; this.pos[id] = this.size; this.size++; this.Up (this.size - 1); }
    Pop () { const top = this.heap[0]; this.size--; if (this.size > 0) { this.heap[0] = this.heap[this.size]; this.pos[this.heap[0]] = 0; this.Down (0); } this.pos[top] = -2; return top; }
    Decrease (id) { this.Up (this.pos[id]); }
}

// Slope limit |∇H| <= slope as the viscosity solution of the eikonal equation: H(p) = min_q H0(q) + slope · |p − q|,
// solved by fast marching with every node seeded at its own value. First-order upwind updates keep the result close to
// Euclidean in all directions, so drafted pocket walls stay round instead of becoming octagons.
export function SlopeLimit (values, grid, slope)
{
    if (!Number.isFinite (slope)) { return values; }
    const { nx, nz, dx, dz } = grid, n = nx * nz, out = Float32Array.from (values), heap = new NodeHeap (out), done = new Uint8Array (n);
    for (let k = 0; k < n; k++) { heap.Push (k); }
    const sx = slope * dx, sz = slope * dz, ax = 1 / (dx * dx), az = 1 / (dz * dz), s2 = slope * slope;
    const along = (i, j, di, dj) => {
        let best = Infinity;
        for (const s of [-1, 1]) { const a = i + di * s, b = j + dj * s; if (a >= 0 && b >= 0 && a < nx && b < nz) { const q = b * nx + a; if (done[q] && out[q] < best) { best = out[q]; } } }
        return best;
    };
    while (heap.size) {
        const k = heap.Pop (); done[k] = 1; const i = k % nx, j = (k - i) / nx;
        for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) {
            if (a < 0 || b < 0 || a >= nx || b >= nz) { continue; }
            const q = b * nx + a; if (done[q]) { continue; }
            const tx = along (a, b, 1, 0), tz = along (a, b, 0, 1); let t;
            if (Number.isFinite (tx) && Number.isFinite (tz)) {
                // Solve ((t − tx)/dx)² + ((t − tz)/dz)² = slope² for the larger root; fall back to one-sided updates.
                const A = ax + az, B = -2 * (tx * ax + tz * az), C = tx * tx * ax + tz * tz * az - s2, disc = B * B - 4 * A * C;
                t = disc >= 0 ? (-B + Math.sqrt (disc)) / (2 * A) : Math.min (tx + sx, tz + sz);
                if (t < Math.max (tx, tz)) { t = Math.min (tx + sx, tz + sz); }
            } else { t = Number.isFinite (tx) ? tx + sx : tz + sz; }
            if (t < out[q]) { out[q] = t; heap.Decrease (q); }
        }
    }
    return out;
}

// Running minimum over a window of ±h along one line (van Herk / Gil-Werman, O(1) per sample).
function LineMin (line, length, h, scratch)
{
    if (h <= 0) { return; }
    const w = 2 * h + 1, g = scratch.g, f = scratch.f;
    for (let s = 0; s < length; s++) { g[s] = s % w === 0 ? line[s] : Math.min (g[s - 1], line[s]); }
    for (let s = length - 1; s >= 0; s--) { f[s] = s === length - 1 || (s + 1) % w === 0 ? line[s] : Math.min (f[s + 1], line[s]); }
    for (let s = 0; s < length; s++) { const lo = Math.max (0, s - h), hi = Math.min (length - 1, s + h); line[s] = Math.min (f[lo], g[hi]); }
}

// Exact disc erosion for radii of a few cells (where an octagon of whole-cell segments would be too coarse).
function DiscMin (values, grid, radius)
{
    const { nx, nz, dx, dz } = grid, offsets = [], ri = Math.floor (radius / dx), rj = Math.floor (radius / dz), out = new Float32Array (values.length);
    for (let b = -rj; b <= rj; b++) { for (let a = -ri; a <= ri; a++) { if (Math.hypot (a * dx, b * dz) <= radius + 1e-9) { offsets.push (a, b); } } }
    for (let j = 0; j < nz; j++) {
        for (let i = 0; i < nx; i++) {
            let m = values[j * nx + i];
            for (let o = 0; o < offsets.length; o += 2) { const a = i + offsets[o], b = j + offsets[o + 1]; if (a >= 0 && b >= 0 && a < nx && b < nz) { const v = values[b * nx + a]; if (v < m) { m = v; } } }
            out[j * nx + i] = m;
        }
    }
    return out;
}

// Erosion by a regular octagon of across-flats width 2·radius: the Minkowski sum of four line segments (0°, 90°, 45°,
// 135°), each a 1-D running minimum. Within ~8% of a disc and linear in the node count.
export function MinFilterOctagon (values, grid, radius)
{
    if (radius <= 0) { return values; }
    if (radius / Math.min (grid.dx, grid.dz) <= 4) { return DiscMin (values, grid, radius); }
    const { nx, nz, dx, dz } = grid, out = Float32Array.from (values), segment = 2 * radius / (1 + Math.SQRT2);
    const longest = Math.max (nx, nz), line = new Float32Array (longest), ids = new Int32Array (longest), scratch = { g : new Float32Array (longest), f : new Float32Array (longest) };
    const pass = (di, dj, step) => {
        const h = Math.round (segment / 2 / step); if (h < 1) { return; }
        const starts = [];
        if (dj === 0) { for (let j = 0; j < nz; j++) { starts.push ([0, j]); } }
        else if (di === 0) { for (let i = 0; i < nx; i++) { starts.push ([i, 0]); } }
        else { for (let i = 0; i < nx; i++) { starts.push ([di > 0 ? i : i, 0]); } for (let j = 1; j < nz; j++) { starts.push ([di > 0 ? 0 : nx - 1, j]); } }
        for (const [si, sj] of starts) {
            let length = 0;
            for (let i = si, j = sj; i >= 0 && j >= 0 && i < nx && j < nz; i += di, j += dj) { ids[length] = j * nx + i; line[length] = out[ids[length]]; length++; }
            LineMin (line, length, h, scratch);
            for (let s = 0; s < length; s++) { out[ids[s]] = line[s]; }
        }
    };
    pass (1, 0, dx); pass (0, 1, dz); pass (1, 1, Math.hypot (dx, dz)); pass (-1, 1, Math.hypot (dx, dz));
    return out;
}

// Window min (sign −1) or max (sign +1) over a (2ri+1) × (2rj+1) box, clamped to the grid (separable).
function WindowExtreme (values, nx, nz, ri, rj, sign)
{
    const a = new Float32Array (values.length), b = new Float32Array (values.length);
    for (let j = 0; j < nz; j++) { const row = j * nx; for (let i = 0; i < nx; i++) { let m = values[row + i] * sign; const lo = Math.max (0, i - ri), hi = Math.min (nx - 1, i + ri); for (let x = lo; x <= hi; x++) { const v = values[row + x] * sign; if (v > m) { m = v; } } a[row + i] = m; } }
    for (let i = 0; i < nx; i++) { for (let j = 0; j < nz; j++) { let m = a[j * nx + i]; const lo = Math.max (0, j - rj), hi = Math.min (nz - 1, j + rj); for (let y = lo; y <= hi; y++) { const v = a[y * nx + i]; if (v > m) { m = v; } } b[j * nx + i] = m * sign; } }
    return b;
}
// Ball offsets sorted by cap height, tallest (the centre) first, so the scan can stop once the window bound rules out the rest.
function BallOffsets (grid, r)
{
    const { nx, dx, dz } = grid, ri = Math.floor (r / dx), rj = Math.floor (r / dz), list = [];
    for (let b = -rj; b <= rj; b++) { for (let a = -ri; a <= ri; a++) { const d = Math.hypot (a * dx, b * dz); if (d <= r) { list.push ([a, b, Math.sqrt (r * r - d * d)]); } } }
    list.sort ((p, q) => q[2] - p[2]);
    return { ri, rj, n : list.length, da : Int32Array.from (list, p => p[0]), db : Int32Array.from (list, p => p[1]), dk : Int32Array.from (list, p => p[1] * nx + p[0]), dc : Float64Array.from (list, p => p[2]) };
}
// sign −1: erosion L(p) = min (H(q) − c); sign +1: dilation U(p) = max (L(q) + c). Exact; offsets that cannot beat the current
// value given the window bound are skipped.
function BallMorph (f, grid, r, sign)
{
    const { nx, nz } = grid, { ri, rj, n, da, db, dk, dc } = BallOffsets (grid, r), bound = WindowExtreme (f, nx, nz, ri, rj, sign), out = new Float32Array (f.length);
    for (let j = 0; j < nz; j++) {
        const inner = j >= rj && j < nz - rj;
        for (let i = 0; i < nx; i++) {
            const k = j * nx + i, w = bound[k] * sign; let m = -Infinity;
            if (inner && i >= ri && i < nx - ri) {
                for (let o = 0; o < n; o++) { const c = dc[o]; if (w + c <= m) { break; } const v = f[k + dk[o]] * sign + c; if (v > m) { m = v; } }
            } else {
                for (let o = 0; o < n; o++) { const c = dc[o]; if (w + c <= m) { break; } const a = i + da[o], b = j + db[o]; if (a >= 0 && b >= 0 && a < nx && b < nz) { const v = f[k + dk[o]] * sign + c; if (v > m) { m = v; } } }
            }
            out[k] = m * sign;
        }
    }
    return out;
}
// Exact ball erosion on a (possibly coarser) grid: L(p) = min over |q − p| <= t of H(q) − sqrt(t² − |q − p|²).
export function BallErosion (top, grid, thickness) { return BallMorph (top, grid, thickness, -1); }

// Exact ball dilation, the counterpart of BallErosion: U(p) = max over |q − p| <= r of L(q) + sqrt(r² − |q − p|²).
function BallDilation (low, grid, r) { return BallMorph (low, grid, r, 1); }

// Exact ball opening (sign +1: rounds convex edges) or closing (sign −1: concave edges) of a heightfield. One ball, not a
// chain of small ones: a chain's side profile is only as steep as its small grid balls, which chamfers drafted walls.
function BallOpenClose (f, grid, r, sign)
{
    if (sign > 0) { return BallDilation (BallErosion (f, grid, r), grid, r); }
    const neg = f.map (v => -v), closed = BallDilation (BallErosion (neg, grid, r), grid, r);
    return closed.map (v => -v);
}

function Slopes (H, grid)
{
    const { nx, nz, dx, dz } = grid, cosine = new Float32Array (H.length);
    for (let j = 0; j < nz; j++) { for (let i = 0; i < nx; i++) { const gx = (H[j * nx + Math.min (nx - 1, i + 1)] - H[j * nx + Math.max (0, i - 1)]) / (2 * dx), gz = (H[Math.min (nz - 1, j + 1) * nx + i] - H[Math.max (0, j - 1) * nx + i]) / (2 * dz); cosine[j * nx + i] = 1 / Math.sqrt (1 + gx * gx + gz * gz); } }
    return cosine;
}

// Chamfer distance (3-4 weights, mm) from the nodes where mask is set; 0 on the mask.
function MaskDistance (mask, grid)
{
    const { nx, nz, dx, dz } = grid, d = new Float32Array (nx * nz), a = dx, b = dz, c = Math.hypot (dx, dz);
    for (let k = 0; k < d.length; k++) { d[k] = mask[k] ? 0 : Infinity; }
    for (let j = 0; j < nz; j++) { for (let i = 0; i < nx; i++) { const k = j * nx + i; let v = d[k]; if (i > 0) { v = Math.min (v, d[k - 1] + a); } if (j > 0) { v = Math.min (v, d[k - nx] + b); if (i > 0) { v = Math.min (v, d[k - nx - 1] + c); } if (i < nx - 1) { v = Math.min (v, d[k - nx + 1] + c); } } d[k] = v; } }
    for (let j = nz - 1; j >= 0; j--) { for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; let v = d[k]; if (i < nx - 1) { v = Math.min (v, d[k + 1] + a); } if (j < nz - 1) { v = Math.min (v, d[k + nx] + b); if (i < nx - 1) { v = Math.min (v, d[k + nx + 1] + c); } if (i > 0) { v = Math.min (v, d[k + nx - 1] + c); } } d[k] = v; } }
    return d;
}

// Rolling-ball edge rounding of a product-side heightfield (molded fibre always forms with rounded edges). An opening
// rounds convex edges (pocket rims, the skirt top, island tops, ridges between pockets) and a closing rounds concave ones
// (pocket floors). Each edge gets the largest radius in [minMm, radiusMm] that its land holds: a radius holds where the
// rounding moves the surface (along its normal) by less than the radius; where it does not (a post or strip narrower
// than two radii) that feature and its surroundings within the radius take the next smaller radius (steps of 1.4×).
// At minMm (the knowledge-base minimum) the feature is rounded anyway, so a ridge too thin for any formable radius is
// lowered or opens up, as it would in forming.
// Work runs on a grid of about radius/8 per cell (exact balls cost (r/cell)² per node); the result replaces the input
// only where the rounding changed it, so straight walls keep their full-resolution position.
// ceiling (optional): heights the surface may not exceed (the product itself), so floor fillets never push into it.
// Returns { top, minUsedMm, maxUsedMm, sharpOuter }; the sheet perimeter stays at 0 and the skirt foot stays unrounded.
// Max filter (square window of ±r nodes, separable) and a three-pass box blur, both clamped at the border.
function MaxFilter (values, nx, nz, r)
{
    const a = new Float32Array (values.length), b = new Float32Array (values.length);
    for (let j = 0; j < nz; j++) { for (let i = 0; i < nx; i++) { let m = -Infinity; for (let d = -r; d <= r; d++) { const x = Math.min (nx - 1, Math.max (0, i + d)); if (values[j * nx + x] > m) { m = values[j * nx + x]; } } a[j * nx + i] = m; } }
    for (let i = 0; i < nx; i++) { for (let j = 0; j < nz; j++) { let m = -Infinity; for (let d = -r; d <= r; d++) { const y = Math.min (nz - 1, Math.max (0, j + d)); if (a[y * nx + i] > m) { m = a[y * nx + i]; } } b[j * nx + i] = m; } }
    return b;
}
const Bspline = t => { const u = 1 - t; return [u * u * u / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, t * t * t / 6]; };
function Blur3 (values, nx, nz, r)
{
    let a = Float32Array.from (values), b = new Float32Array (values.length);
    const pass = (src, dst, count, lines, step, stride) => {
        for (let l = 0; l < lines; l++) {
            const base = l * stride, at = i => src[base + Math.min (count - 1, Math.max (0, i)) * step];
            let sum = 0; for (let i = -r; i <= r; i++) { sum += at (i); }
            for (let i = 0; i < count; i++) { dst[base + i * step] = sum / (2 * r + 1); sum += at (i + r + 1) - at (i - r); }
        }
    };
    for (let k = 0; k < 3; k++) { pass (a, b, nx, nz, 1, nx); pass (b, a, nz, nx, nx, 1); }
    return a;
}

// Ridges and posts too thin for the minimum radius (knife edges between close pockets, two or three nodes wide) are
// opened at full resolution with that ball before the working-grid rounding: the working grid samples every few nodes
// and misses their crests, which would survive as spikes. Outer land (within outerMm of the sheet edge) keeps its height.
// Land narrower than 2 × thinMm (between pockets, away from the sheet edge) is lowered until that width fits. Where a
// ball of the smaller radius r still fits, the land keeps up to capMm of height above the base plane: a divider rib
// between the products of a combined cavity. Wide land (load posts) keeps its full height.
function ThinRidges (top, grid, r, outerMm, thinMm = r, capMm = 0)
{
    const { nx, nz, dx, dz } = grid;
    if (!(Math.max (r, thinMm) > 1.5 * Math.max (dx, dz))) { return top; }
    const wide = BallOpenClose (top, grid, Math.max (r, thinMm), 1), narrow = thinMm > r && capMm > 0 && r > 1.5 * Math.max (dx, dz) ? BallOpenClose (top, grid, r, 1) : null, out = Float32Array.from (top);
    for (let j = 0; j < nz; j++) {
        for (let i = 0; i < nx; i++) {
            const e = Math.min (i * dx, j * dz, (nx - 1 - i) * dx, (nz - 1 - j) * dz), k = j * nx + i;
            if (e >= outerMm) { out[k] = Math.min (top[k], narrow ? Math.max (wide[k], Math.min (narrow[k], capMm)) : wide[k]); }
        }
    }
    // Lowered land (dividers of a combined cavity) comes out of the ball opening in grid steps: smooth it where it changed
    // (and a ball radius around), never above the formed surface, so the divider is an even rounded saddle.
    const changed = new Float32Array (out.length); let any = false;
    for (let k = 0; k < out.length; k++) { if (top[k] - out[k] > 0.05) { changed[k] = 1; any = true; } }
    if (!any) { return out; }
    const cells = Math.max (1, Math.round (Math.max (r, thinMm) / Math.max (dx, dz))), near = MaxFilter (changed, nx, nz, cells), smooth = Blur3 (out, nx, nz, Math.max (1, Math.round (cells / 2)));
    for (let k = 0; k < out.length; k++) { if (near[k] > 0) { out[k] = Math.min (top[k], smooth[k]); } }
    return out;
}

// thinMm: land between pockets narrower than 2 × thinMm is lowered until that width fits (pockets then act as one cavity);
// ribMm: such land keeps a divider rib up to this height where it holds the minimum radius.
export function RoundEdges (top, grid, radiusMm, { ceiling = null, depthMm = Infinity, minMm = radiusMm, outerMm = 0, thinMm = 0, ribMm = 0 } = {})
{
    if (!(radiusMm > 0)) { return { top : Float32Array.from (top), minUsedMm : 0, maxUsedMm : 0 }; }
    const formed = top;
    top = ThinRidges (formed, grid, Math.min (radiusMm, minMm), outerMm, Math.max (Math.min (radiusMm, minMm), thinMm), ribMm);
    const { nx, nz, dx, dz } = grid, stride = Math.max (1, Math.round (radiusMm / 8 / Math.max (dx, dz)));
    // Levels from the full radius down: to minMm for inner land, and on to two working cells for outer land (within
    // outerMm of the sheet edge), which keeps its height at whatever radius it holds.
    const cell = Math.max (dx, dz) * stride, floorMm = Math.min (radiusMm, 2 * cell), low = Math.min (radiusMm, Math.max (minMm, floorMm)), levels = [];
    for (let r = radiusMm; r > floorMm * 1.0001; r /= 1.4) { if (Math.abs (r - low) > 0.05 * low) { levels.push (r); } }
    levels.push (low, floorMm); levels.sort ((a, b) => b - a);
    for (let l = levels.length - 1; l > 0; l--) { if (levels[l] >= levels[l - 1] * 0.999) { levels.splice (l, 1); } }
    // Working grid: every stride-th node, padded by the largest radius with the base plane (height 0) that continues
    // around the sheet, so the sheet edge reads as neither a groove nor a cliff top.
    const cx = Math.floor ((nx - 1) / stride) + 1, cz = Math.floor ((nz - 1) / stride) + 1, w = { dx : dx * stride, dz : dz * stride };
    const m = Math.ceil (radiusMm / Math.min (w.dx, w.dz)) + 2, px = cx + 2 * m, pz = cz + 2 * m, wgrid = { nx : px, nz : pz, ...w };
    const H = new Float32Array (px * pz);
    for (let j = 0; j < cz; j++) { for (let i = 0; i < cx; i++) { H[(j + m) * px + i + m] = top[j * stride * nx + i * stride]; } }
    const cosine = Slopes (H, wgrid), outer = new Uint8Array (px * pz);
    for (let j = 0; j < pz; j++) { for (let i = 0; i < px; i++) { const e = Math.min (i - m, j - m, cx - 1 - (i - m), cz - 1 - (j - m)) * cell; if (e < outerMm) { outer[j * px + i] = 1; } } }
    let minUsedMm = Infinity, maxUsedMm = 0, sharp = false;
    // Largest radius first; only land that cannot hold it (and its surroundings within that radius) tries the next one.
    const L = levels.length, D = Math.max (1, Math.ceil (radiusMm / cell));
    const round = (f, sign) => {
        let out = null, pending = null, kept = false; const ops = [], index = new Float32Array (f.length);
        for (let l = 0; l < levels.length; l++) {
            const rho = levels[l], last = l === levels.length - 1, o = BallOpenClose (f, wgrid, rho, sign), final = rho <= low * 1.0001; ops.push (o);
            let near = null, near0 = null;
            if (last) {
                const bad = new Uint8Array (f.length); let any = false;
                for (let q = 0; q < f.length; q++) { if ((!pending || pending[q]) && outer[q] && sign * (f[q] - o[q]) * cosine[q] > rho) { bad[q] = 1; any = true; } }
                near0 = any ? MaskDistance (bad, wgrid) : null;
            } else {
                const bad = new Uint8Array (f.length); let any = false;
                for (let q = 0; q < f.length; q++) { if ((!pending || pending[q]) && !(final && !outer[q]) && sign * (f[q] - o[q]) * cosine[q] > rho) { bad[q] = 1; any = true; } }
                near = any ? MaskDistance (bad, wgrid) : null;
            }
            if (!out) { out = Float32Array.from (o); }
            const next = near ? new Uint8Array (f.length) : null;
            for (let q = 0; q < f.length; q++) {
                if (pending && !pending[q]) { continue; }
                if (near && near[q] <= rho && !(final && !outer[q])) { next[q] = 1; continue; }
                // Outer land that cannot hold even the smallest radius keeps its formed edge (the overall size and the skirt
                // height win; the check reports it) instead of being lowered.
                if (last && outer[q] && near0 && near0[q] <= rho) { out[q] = f[q]; index[q] = L; sharp = kept = true; continue; }
                out[q] = o[q]; index[q] = l;
                if (sign * (f[q] - o[q]) * cosine[q] > 0.01) { minUsedMm = Math.min (minUsedMm, rho); maxUsedMm = Math.max (maxUsedMm, rho); }
            }
            if (!next) { break; }
            pending = next;
        }
        // Every node takes its radius consistently with its surroundings: the smallest radius (or, on outer land, the formed
        // edge) that any node within one full radius needs spreads to it (a max filter on the level index), then the index
        // is blurred over half that reach and the height blends between neighbouring levels. Rims, ridges and skirt crests
        // then change radius gradually instead of stepping between levels node by node (terraces where a ridge climbs
        // into a post) or alternating between a full round and a sharp edge from post to strip (a ragged rim).
        if (ops.length > 1 || kept) {
            const t = Blur3 (MaxFilter (index, px, pz, D), px, pz, Math.max (1, D >> 1));
            for (let q = 0; q < f.length; q++) {
                const v = Math.min (t[q], kept ? L : ops.length - 1), a = Math.floor (v), b = Math.min (a + 1, L), w = v - a;
                const at = l => l >= L || l >= ops.length ? f[q] : ops[l][q];
                out[q] = at (a) * (1 - w) + at (b) * w;
            }
        }
        // Where the review should point (sheet mm): nodes kept sharp, and nodes rounded smaller than the requested radius.
        for (let q = 0; q < f.length; q++) {
            if (Math.abs (out[q] - f[q]) * cosine[q] <= 0.01 && index[q] < L) { continue; }
            const wi = (q % px) - m, wj = Math.floor (q / px) - m; if (wi < 0 || wj < 0 || wi >= cx || wj >= cz) { continue; }
            const at = [grid.x0 + wi * stride * dx, grid.z0 + wj * stride * dz];
            if (index[q] >= L) { places.sharp.push (at); } else if (levels[Math.floor (index[q])] < radiusMm - 0.05) { places.small.push (at); }
        }
        return out;
    };
    const places = { sharp : [], small : [] };
    const opened = round (H, 1), closed = round (opened, -1);
    // Back on the full grid: a node takes the rounded value (bilinear between working nodes) only where a surrounding
    // working node changed; elsewhere it keeps its own height. Openings only lower and closings only raise.
    const changedO = new Uint8Array (px * pz), changedC = new Uint8Array (px * pz);
    for (let q = 0; q < H.length; q++) { if ((H[q] - opened[q]) * cosine[q] > 0.01) { changedO[q] = 1; } if ((closed[q] - opened[q]) * cosine[q] > 0.01) { changedC[q] = 1; } }
    const dropO = new Float32Array (px * pz), riseC = new Float32Array (px * pz);
    for (let q = 0; q < H.length; q++) { dropO[q] = opened[q] - H[q]; riseC[q] = closed[q] - opened[q]; }
    const keep = Math.ceil (radiusMm / Math.min (dx, dz)) + 2, f = new Float32Array (nx * nz);
    for (let j = 0; j < nz; j++) {
        const fj = j / stride, j0 = Math.min (cz - 2, Math.floor (fj)), tj = fj - j0;
        for (let i = 0; i < nx; i++) {
            const fi = i / stride, i0 = Math.min (cx - 2, Math.floor (fi)), ti = fi - i0, k = (j0 + m) * px + i0 + m, ks = [k, k + 1, k + px, k + px + 1];
            // Cubic B-spline over the 4 × 4 working nodes around (smooth across working cells; bilinear creases at
            // every cell boundary and a rounded post top reads as facets).
            const bi = Bspline (ti), bj = Bspline (tj);
            const lerp = a => { let sum = 0; for (let b = 0; b < 4; b++) { const row = k + (b - 1) * px - 1; sum += bj[b] * (bi[0] * a[row] + bi[1] * a[row + 1] + bi[2] * a[row + 2] + bi[3] * a[row + 3]); } return sum; };
            // The fine node moves by the working grid's change in height, interpolated (not to the interpolated coarse
            // surface: on a curved wall foot or rim that surface is a chamfer that starts and stops cell by cell, a
            // saw-tooth along the edge). Openings only lower and closings only raise.
            let v = top[j * nx + i];
            if (ks.some (q => changedO[q])) { v += Math.min (0, lerp (dropO)); }
            // The only concave edge within a radius of the sheet edge is the skirt foot against the base plane beyond the
            // sheet: a fillet there would flare the outer wall, so it stays as formed.
            if (Math.min (i, j, nx - 1 - i, nz - 1 - j) >= keep && ks.some (q => changedC[q])) { v += Math.max (0, lerp (riseC)); }
            v = Math.min (depthMm, Math.max (0, v)); if (ceiling && v > ceiling[j * nx + i]) { v = Math.max (Math.min (v, ceiling[j * nx + i]), Math.min (top[j * nx + i], v)); }
            f[j * nx + i] = v;
        }
    }
    // The working grid leaves terraces one working cell apart where a ridge climbs into a post: blur the change (not the
    // surface) over about half a working cell, so untouched land and walls stay exactly as formed.
    if (stride > 1) {
        const change = new Float32Array (nx * nz); for (let k = 0; k < change.length; k++) { change[k] = f[k] - top[k]; }
        const soft = Blur3 (change, nx, nz, Math.max (1, stride >> 1));
        for (let k = 0; k < f.length; k++) {
            if (soft[k] === 0 && change[k] === 0) { continue; }
            let v = Math.min (depthMm, Math.max (0, top[k] + soft[k]));
            if (ceiling && v > ceiling[k]) { v = Math.max (Math.min (v, ceiling[k]), Math.min (top[k], v)); }
            f[k] = v;
        }
    }
    for (let i = 0; i < nx; i++) { f[i] = 0; f[(nz - 1) * nx + i] = 0; }
    for (let j = 0; j < nz; j++) { f[j * nx] = 0; f[j * nx + nx - 1] = 0; }
    return { top : f, minUsedMm : Number.isFinite (minUsedMm) ? minUsedMm : 0, maxUsedMm, sharpOuter : sharp, places };
}

// Outer (tool-side) surface: the inner surface offset by the wall thickness along its normal. On fine grids the exact
// ball erosion runs on a grid about thickness/3 per cell (min-pooled, so it is conservative) and is upsampled
// bilinearly; the result is never closer than the full thickness vertically.
export function OffsetDown (top, grid, thickness)
{
    const { nx, nz, dx, dz } = grid, factor = Math.max (1, Math.floor (thickness / 3 / Math.max (dx, dz)));
    if (factor === 1) { return BallErosion (top, grid, thickness); }
    const cx = Math.ceil ((nx - 1) / factor) + 1, cz = Math.ceil ((nz - 1) / factor) + 1, coarse = new Float32Array (cx * cz).fill (Infinity);
    for (let j = 0; j < nz; j++) { const cj = Math.round (j / factor); for (let i = 0; i < nx; i++) { const ci = Math.round (i / factor), k = cj * cx + ci; if (top[j * nx + i] < coarse[k]) { coarse[k] = top[j * nx + i]; } } }
    const low = BallErosion (coarse, { nx : cx, nz : cz, dx : dx * factor, dz : dz * factor }, thickness), out = new Float32Array (nx * nz);
    for (let j = 0; j < nz; j++) {
        const fj = Math.min (cz - 1.000001, j / factor), j0 = Math.floor (fj), tj = fj - j0;
        for (let i = 0; i < nx; i++) {
            const fi = Math.min (cx - 1.000001, i / factor), i0 = Math.floor (fi), ti = fi - i0, k = j0 * cx + i0;
            const v = (low[k] * (1 - ti) + low[k + 1] * ti) * (1 - tj) + (low[k + cx] * (1 - ti) + low[k + cx + 1] * ti) * tj;
            out[j * nx + i] = Math.min (v, top[j * nx + i] - thickness);
        }
    }
    return out;
}

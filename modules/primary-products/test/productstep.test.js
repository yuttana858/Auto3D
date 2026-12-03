import assert from 'node:assert/strict';
import { ProductStep, ProductMesh, CanOutline, LabelRegions, ProductDesign, GetArtworkZones, DefaultProductDraft } from '../src/index.js';

const closed = solid => { const uses = solid.edges.map (() => [0, 0]); for (const f of solid.faces) { for (const b of f.bounds) { for (const [e, forward] of b.loop) { uses[e][forward ? 0 : 1]++; } } } return uses.every (([a, b]) => a === 1 && b === 1); };

describe ('Primary Products exact CAD with label regions', () => {
    it ('writes real cans as closed solids of revolution with label zones as named, coloured faces', () => {
        for (const [id, zones] of [['standard-beverage', ['wrap']], ['food-can', ['front', 'back']], ['low-tin', []]]) {
            const { solid, labels, text } = ProductStep (ProductDesign (id), { zones, name : id });
            assert.ok (closed (solid), id + ' is closed'); assert.deepEqual (labels, zones);
            assert.match (text, /MANIFOLD_SOLID_BREP/); assert.match (text, /SI_UNIT\(\.MILLI\.,\.METRE\.\)/);
            for (const zone of zones) { assert.match (text, new RegExp ("STYLED_ITEM\\('Label " + zone + "'")); assert.match (text, new RegExp ("ADVANCED_FACE\\('Label " + zone + "'")); }
            const outline = CanOutline (ProductDesign (id)); assert.equal (outline[0][0], 0); assert.equal (outline.at (-1)[0], 0);
            assert.ok (Math.max (...outline.map (p => p[0])) <= ProductDesign (id).diameterMm / 2 + 1e-9);
        }
    });
    it ('splits the label band exactly at the zone heights and angles', () => {
        const draft = ProductDesign ('food-can'), zone = GetArtworkZones (draft).find (z => z.id === 'front'), { solid } = ProductStep (draft, { zones : ['front'] });
        const faces = solid.faces.filter (f => f.label === 'front');
        assert.ok (faces.length >= 1 && faces.every (f => f.kind === 'cylinder' && Math.abs (f.radius - zone.radiusMm) < 1e-9));
        // Label face area = arc length × height of the zone.
        const vertex = i => solid.vertices[i].point, area = faces.reduce ((sum, f) => {
            const arcs = f.bounds[0].loop.map (([e]) => solid.edges[e]).filter (e => e.kind === 'circle'), ys = arcs.map (e => e.centre[1]);
            const span = arcs[0].t1 - arcs[0].t0; void vertex; return sum + f.radius * span * (Math.max (...ys) - Math.min (...ys));
        }, 0);
        assert.ok (Math.abs (area - zone.widthMm * zone.heightMm) < 1e-6 * area, area + ' vs ' + zone.widthMm * zone.heightMm);
        const [region] = LabelRegions (draft, ['front']); assert.ok (Math.abs (region.ranges[0][1] - region.ranges[0][0] - zone.widthMm / zone.radiusMm) < 1e-12);
    });
    it ('covers cans only for now', () => {
        assert.throws (() => ProductStep (DefaultProductDraft ('bottle')), /currently covers cans/);
    });
    it ('meshes the same solid for GLB: watertight, outward, with each label zone its own group cut at the zone edges', () => {
        for (const [id, zones] of [['standard-beverage', ['wrap']], ['food-can', ['front', 'back']], ['low-tin', []]]) {
            const draft = ProductDesign (id), mesh = ProductMesh (draft, { zones }), key = (g, v) => g.positions.slice (v * 3, v * 3 + 3).map (x => (Math.abs (x) < 5e-5 ? 0 : x).toFixed (4)).join (',');
            assert.deepEqual (mesh.labels, zones); assert.deepEqual (mesh.groups.map (g => g.name), ['Body', ...zones.map (z => 'Label ' + z)]);
            const edges = new Map (); let volume = 0;
            for (const g of mesh.groups) {
                for (let i = 0; i < g.indices.length; i += 3) {
                    const v = [0, 1, 2].map (k => g.indices[i + k]), [a, b, c] = v.map (x => g.positions.slice (x * 3, x * 3 + 3));
                    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
                    for (let k = 0; k < 3; k++) { const p = key (g, v[k]), q = key (g, v[(k + 1) % 3]); if (p !== q) { edges.set (p + '|' + q, (edges.get (p + '|' + q) || 0) + 1); } }
                }
            }
            for (const [e, n] of edges) { const [p, q] = e.split ('|'); assert.equal (edges.get (q + '|' + p) || 0, n, id + ': every edge is shared by an opposite edge (closed, consistently wound)'); }
            const outline = CanOutline (draft); let exact = 0; for (let i = 1; i < outline.length; i++) { const [r0, y0] = outline[i - 1], [r1, y1] = outline[i]; exact += Math.PI * (y1 - y0) * (r0 * r0 + r0 * r1 + r1 * r1) / 3; }
            assert.ok (volume > 0 && Math.abs (volume - Math.abs (exact)) / Math.abs (exact) < 0.01, id + ' encloses the solid outward: ' + volume + ' vs ' + exact);
            for (const g of mesh.groups.filter (g => g.label)) {
                const zone = GetArtworkZones (draft).find (z => z.id === g.label);
                for (let i = 1; i < g.positions.length; i += 3) { assert.ok (g.positions[i] >= zone.bottomMm - 1e-6 && g.positions[i] <= zone.bottomMm + zone.heightMm + 1e-6); }
            }
        }
        assert.throws (() => ProductMesh (DefaultProductDraft ('bottle')), /currently covers cans/);
    });
});

import assert from 'node:assert/strict';
import {
    StudioProfileSourceVersion, StudioProfileLimits, StudioProfileFrames,
    ValidateStudioProfileSourceSchema, ValidateStudioProfileFrame,
    EstimateStudioProfileComplexity, EstimateStudioProfileCollectionComplexity
} from '../src/profile.js';

const Copy = value => structuredClone (value);
const Source = contours => ({ schemaVersion : 1, units : 'mm', contours });
const Rectangle = (id = 'outer', extras = {}) => ({ id, kind : 'rectangle', widthMm : 80, heightMm : 60, ...extras });
const Circle = (id = 'hole', extras = {}) => ({ id, kind : 'circle', diameterMm : 20, ...extras });
const Polygon = (id = 'outline', count = 3) => ({
    id, kind : 'polygon',
    vertices : Array.from ({ length : count }, (_, index) => ({ id : 'v' + index + '_', pointMm : [0, 0] }))
});

function ExactBytesSource (target, count = 4096)
{
    const source = Source ([Polygon ('outline', count)]);
    let remaining = target - EstimateStudioProfileComplexity (source).sourceBytes;
    assert.ok (remaining >= 0);
    for (const vertex of source.contours[0].vertices) {
        const added = Math.min (remaining, 64 - vertex.id.length);
        vertex.id += 'x'.repeat (added); remaining -= added;
    }
    assert.equal (remaining, 0, 'fixture IDs can reach the requested exact byte count');
    assert.equal (EstimateStudioProfileComplexity (source).sourceBytes, target);
    return source;
}
function AddOneByte (source)
{
    const result = Copy (source), vertex = result.contours[0].vertices.find (value => value.id.length < 64);
    assert.ok (vertex); vertex.id += 'x'; return result;
}

describe ('3Dstudio internal profile source contracts', () => {
    it ('preserves parametric sources, hierarchy intent and authored order with deterministic defaults', () => {
        const input = Source ([Rectangle (), Circle ('hole', { parentId : 'outer' })]);
        const result = ValidateStudioProfileSourceSchema (input);
        assert.equal (StudioProfileSourceVersion, 1);
        assert.deepEqual (result, {
            schemaVersion : 1, units : 'mm', samplingToleranceMm : .01,
            contours : [
                { id : 'outer', kind : 'rectangle', parentId : null, centerMm : [0, 0], widthMm : 80, heightMm : 60 },
                { id : 'hole', kind : 'circle', parentId : 'outer', centerMm : [0, 0], diameterMm : 20 }
            ]
        });
        const estimate = EstimateStudioProfileComplexity (input);
        assert.deepEqual (estimate.boundsMm, { min : [-40, -30], max : [40, 30] });
        assert.equal (estimate.contours, 2); assert.equal (estimate.authoredVertices, 0);
        assert.equal (estimate.estimatedSampledPoints, 76);
        assert.equal (estimate.sourceBytes, Buffer.byteLength (JSON.stringify (result), 'utf8'));
        assert.deepEqual (input, Source ([Rectangle (), Circle ('hole', { parentId : 'outer' })]));
    });

    it ('detaches every returned array and preserves polygon identities instead of repairing geometry', () => {
        const polygon = Polygon (); polygon.vertices[0].pointMm = [2, 3];
        const input = Source ([polygon]), original = Copy (input), result = ValidateStudioProfileSourceSchema (input);
        assert.deepEqual (result.contours[0].vertices, input.contours[0].vertices);
        result.contours[0].vertices[0].pointMm[0] = 50; result.contours[0].vertices[0].id = 'changed';
        assert.deepEqual (input, original);
        const normalized = ValidateStudioProfileSourceSchema (input), second = ValidateStudioProfileSourceSchema (normalized);
        assert.deepEqual (second, normalized); assert.notEqual (second.contours, normalized.contours);
    });

    it ('uses distinct contour and vertex ID namespaces, but rejects duplicate vertices across polygons', () => {
        const first = Polygon ('shared'); first.vertices[0].id = 'shared';
        assert.doesNotThrow (() => ValidateStudioProfileSourceSchema (Source ([first])));
        const second = Polygon ('other');
        assert.throws (() => ValidateStudioProfileSourceSchema (Source ([first, second])), /vertex IDs must be unique/);
    });

    it ('checks all parent references and rejects missing, self and cyclic links', () => {
        const nested = Source ([Rectangle ('a'), Circle ('b', { parentId : 'a' }), Circle ('c', { parentId : 'b', diameterMm : 5 })]);
        assert.equal (ValidateStudioProfileSourceSchema (nested).contours[2].parentId, 'b');
        for (const contours of [
            [Rectangle ('a', { parentId : 'missing' })],
            [Rectangle ('a', { parentId : 'a' })],
            [Rectangle ('a', { parentId : 'b' }), Circle ('b', { parentId : 'a' })],
            [Rectangle ('same'), Circle ('same')]
        ]) { assert.throws (() => ValidateStudioProfileSourceSchema (Source (contours))); }
    });

    it ('does not confuse schema validity with topology or solid eligibility', () => {
        const bowtie = Polygon ('crossing', 4);
        [[-10, -10], [10, 10], [-10, 10], [10, -10]].forEach ((point, index) => { bowtie.vertices[index].pointMm = point; });
        const input = Source ([bowtie, Circle ('outside', { parentId : 'crossing', centerMm : [100, 100] })]);
        const result = ValidateStudioProfileSourceSchema (input);
        assert.deepEqual (result.contours[0].vertices, bowtie.vertices, 'no winding repair, reordering or point deletion');
        assert.equal (result.contours[1].parentId, 'crossing', 'a parent expresses intent, not proven containment');
        assert.deepEqual (Object.keys (EstimateStudioProfileComplexity (input)).sort (), ['authoredVertices', 'boundsMm', 'contours', 'estimatedSampledPoints', 'sourceBytes']);
        assert.ok (!Object.hasOwn (result, 'topologyValid')); assert.ok (!Object.hasOwn (result, 'solid'));
    });

    it ('rejects unsupported versions, non-JSON types and unknown or misplaced fields', () => {
        const mutations = [
            value => { value.schemaVersion = 2; }, value => { value.units = 'in'; },
            value => { value.extra = true; }, value => { value.samplingToleranceMm = undefined; },
            value => { value.samplingToleranceMm = NaN; }, value => { value.samplingToleranceMm = .0009; },
            value => { value.samplingToleranceMm = .1001; }, value => { value.contours[0].widthMm = Infinity; },
            value => { value.contours[0].widthMm = '80'; }, value => { value.contours[0].widthMm = .09; },
            value => { value.contours[0].heightMm = 10000.01; }, value => { value.contours[0].diameterMm = 20; },
            value => { value.contours[0].parentId = undefined; }, value => { value.contours[0].centerMm = null; },
            value => { value.contours[0].id = 'x'.repeat (65); }, value => { value.contours[0].id = '1bad'; },
            value => { value.contours[0].id = 'bad space'; }, value => { value.contours[0].kind = 'svg'; },
            value => { value.contours[0] = new Date (); }, value => { value.contours = null; }
        ];
        for (const mutate of mutations) {
            const input = Source ([Rectangle ()]); mutate (input);
            assert.throws (() => ValidateStudioProfileSourceSchema (input));
        }
        for (const input of [null, [], 1, 'source', Object.create ({ schemaVersion : 1 })]) {
            assert.throws (() => ValidateStudioProfileSourceSchema (input));
        }
        const inherited = Object.assign (Object.create (null), Source ([Rectangle ()]));
        assert.deepEqual (ValidateStudioProfileSourceSchema (inherited), ValidateStudioProfileSourceSchema (Source ([Rectangle ()])));
    });

    it ('rejects getters, symbols, hidden fields and sparse or decorated arrays without invoking accessors', () => {
        let reads = 0;
        const accessor = Source ([Rectangle ()]);
        Object.defineProperty (accessor.contours[0], 'widthMm', { enumerable : true, get : () => { reads++; return 80; } });
        assert.throws (() => ValidateStudioProfileSourceSchema (accessor)); assert.equal (reads, 0);
        const symbol = Source ([Rectangle ()]); symbol[Symbol ('unknown')] = true;
        const hidden = Source ([Rectangle ()]); Object.defineProperty (hidden, 'hidden', { value : true });
        const sparse = Source (new Array (1));
        const decorated = Source ([Rectangle ()]); decorated.contours.extra = true;
        const heavilyDecorated = Source ([Rectangle ()]);
        for (let index = 0; index < 1000; index++) {
            Object.defineProperty (heavilyDecorated.contours, 'extra' + index, { enumerable : true, get : () => { reads++; return null; } });
        }
        const filledHole = Source (new Array (1)); filledHole.contours.extra = Rectangle ();
        const sparsePoint = Source ([Rectangle ()]); sparsePoint.contours[0].centerMm = [0, , ];
        for (const input of [symbol, hidden, sparse, decorated, heavilyDecorated, filledHole, sparsePoint]) {
            assert.throws (() => ValidateStudioProfileSourceSchema (input));
        }
        const arrayGetter = Source ([Rectangle ()]);
        Object.defineProperty (arrayGetter.contours, '0', { enumerable : true, get : () => { reads++; return Rectangle (); } });
        assert.throws (() => ValidateStudioProfileSourceSchema (arrayGetter)); assert.equal (reads, 0);
        const tooLong = Polygon ('large', 4097);
        Object.defineProperty (tooLong.vertices, '0', { enumerable : true, get : () => { reads++; throw new Error ('Must not read'); } });
        assert.throws (() => ValidateStudioProfileSourceSchema (Source ([tooLong])), /Polygon vertices/); assert.equal (reads, 0);
    });

    it ('bounds coordinates and the combined local extent, including parametric extrema', () => {
        assert.doesNotThrow (() => ValidateStudioProfileSourceSchema (Source ([Rectangle ('edge', { widthMm : 2, heightMm : 2, centerMm : [9999, 9999] })])));
        assert.doesNotThrow (() => ValidateStudioProfileSourceSchema (Source ([Rectangle ('maximum', { widthMm : 10000, heightMm : 10000 })])));
        assert.throws (() => ValidateStudioProfileSourceSchema (Source ([Circle ('over', { centerMm : [10000, 0] })])), /Profile bound/);
        assert.throws (() => ValidateStudioProfileSourceSchema (Source ([Rectangle ('left', { centerMm : [-6000, 0] }), Rectangle ('right', { centerMm : [6000, 0] })])), /span at most/);
        const polygon = Polygon (); polygon.vertices[0].pointMm = [10000.001, 0];
        assert.throws (() => ValidateStudioProfileSourceSchema (Source ([polygon])), /Profile point/);
    });

    it ('estimates conservative circle sampling without producing sampled arrays', () => {
        for (const [diameterMm, tolerance] of [[.1, .1], [.1, .05], [.1, .001], [20, .01], [6000, .001]]) {
            const input = { ...Source ([Circle ('circle', { diameterMm })]), samplingToleranceMm : tolerance };
            const count = EstimateStudioProfileComplexity (input).estimatedSampledPoints;
            assert.ok (count >= 8 && count % 4 === 0);
            assert.ok (2 * diameterMm / 2 * Math.sin (Math.PI / (2 * count)) ** 2 <= tolerance);
            const result = ValidateStudioProfileSourceSchema (input);
            assert.equal (result.contours[0].diameterMm, diameterMm);
            assert.ok (!Object.hasOwn (result.contours[0], 'vertices'));
        }
        assert.throws (() => EstimateStudioProfileComplexity ({ ...Source ([Circle ('over', { diameterMm : 10000 })]), samplingToleranceMm : .001 }), /4096-point/);
    });

    it ('enforces exact contour and authored/estimated point boundaries', () => {
        assert.equal (EstimateStudioProfileComplexity (Source (Array.from ({ length : 16 }, (_, index) => Rectangle ('c' + index)))).contours, 16);
        assert.throws (() => EstimateStudioProfileComplexity (Source (Array.from ({ length : 17 }, (_, index) => Rectangle ('c' + index)))), /Profile contours/);
        assert.equal (EstimateStudioProfileComplexity (Source ([Polygon ('limit', 4096)])).authoredVertices, 4096);
        assert.throws (() => EstimateStudioProfileComplexity (Source ([Polygon ('over', 4097)])), /Polygon vertices/);
        assert.equal (EstimateStudioProfileComplexity (Source ([Rectangle (), Polygon ('limit', 4092)])).estimatedSampledPoints, 4096);
        assert.throws (() => EstimateStudioProfileComplexity (Source ([Rectangle (), Polygon ('over', 4093)])), /Polygon vertices/);
        assert.throws (() => EstimateStudioProfileComplexity (Source ([Polygon ('under', 2)])), /Polygon vertices/);
    });

    it ('measures canonical UTF-8 bytes deterministically and rejects one byte above the source cap', () => {
        const atLimit = ExactBytesSource (StudioProfileLimits.sourceBytes);
        assert.equal (EstimateStudioProfileComplexity (atLimit).sourceBytes, 262144);
        assert.throws (() => EstimateStudioProfileComplexity (AddOneByte (atLimit)), /256 KiB/);
        const first = Source ([Rectangle ()]);
        const reordered = { contours : [{ heightMm : 60, widthMm : 80, kind : 'rectangle', id : 'outer' }], units : 'mm', schemaVersion : 1 };
        assert.equal (JSON.stringify (ValidateStudioProfileSourceSchema (first)), JSON.stringify (ValidateStudioProfileSourceSchema (reordered)));
        assert.equal (EstimateStudioProfileComplexity (first).sourceBytes, EstimateStudioProfileComplexity (reordered).sourceBytes);
    });

    it ('counts each distinct retained source once and bounds compact parametric expansion', () => {
        const source = { ...Source ([Circle ('large', { diameterMm : 6000 })]), samplingToleranceMm : .001 };
        assert.equal (EstimateStudioProfileComplexity (source).estimatedSampledPoints, 3848);
        const entries = Array.from ({ length : 4 }, (_, index) => ({ id : 'source' + index, source }));
        const total = EstimateStudioProfileCollectionComplexity (entries);
        assert.equal (total.sources, 4); assert.equal (total.estimatedSampledPoints, 15392);
        assert.throws (() => EstimateStudioProfileCollectionComplexity ([...entries, { id : 'fifth', source }]), /16384/);
        assert.throws (() => EstimateStudioProfileCollectionComplexity ([entries[0], entries[0]]), /IDs must be unique/);
        const twice = EstimateStudioProfileCollectionComplexity ([{ id : 'a', source }, { id : 'b', source : Copy (source) }]);
        assert.equal (twice.sourceBytes, 2 * EstimateStudioProfileComplexity (source).sourceBytes);
        assert.equal (twice.estimatedSampledPoints, 7696, 'identical contents under different source IDs are not silently deduplicated');
    });

    it ('bounds aggregate source count and bytes independently of sampled-point totals', () => {
        assert.deepEqual (EstimateStudioProfileCollectionComplexity ([]), { sources : 0, contours : 0, authoredVertices : 0, estimatedSampledPoints : 0, sourceBytes : 0 });
        const entries = Array.from ({ length : 64 }, (_, index) => ({ id : 's' + index, source : Source ([Rectangle ()]) }));
        assert.equal (EstimateStudioProfileCollectionComplexity (entries).sources, 64);
        assert.throws (() => EstimateStudioProfileCollectionComplexity ([...entries, { id : 'extra', source : entries[0].source }]), /Profile source collection/);
        const half = ExactBytesSource (131072, 2048);
        assert.equal (EstimateStudioProfileCollectionComplexity ([{ id : 'a', source : half }, { id : 'b', source : half }]).sourceBytes, 262144);
        assert.throws (() => EstimateStudioProfileCollectionComplexity ([{ id : 'a', source : half }, { id : 'b', source : AddOneByte (half) }]), /256 KiB/);
        assert.throws (() => EstimateStudioProfileCollectionComplexity ([{ id : 'a', source : half, ignored : true }]), /fields/);
    });

    it ('validates Top, Front and rotated construction frames without silent normalization', () => {
        assert.deepEqual (ValidateStudioProfileFrame (StudioProfileFrames.Top), { originMm : [0, 0, 0], uAxis : [1, 0, 0], vAxis : [0, 0, -1] });
        assert.deepEqual (ValidateStudioProfileFrame (StudioProfileFrames.Front), { originMm : [0, 0, 0], uAxis : [1, 0, 0], vAxis : [0, 1, 0] });
        const axis = Math.SQRT1_2, input = { originMm : [1000000, -1000000, 5], uAxis : [axis, axis, 0], vAxis : [-axis, axis, 0] };
        const result = ValidateStudioProfileFrame (input); assert.deepEqual (result, input);
        result.originMm[0] = 0; result.uAxis[0] = 0; assert.equal (input.originMm[0], 1000000); assert.equal (input.uAxis[0], axis);
        const nearUnit = Copy (StudioProfileFrames.Front); nearUnit.uAxis[0] = 1 + 1e-9;
        assert.equal (ValidateStudioProfileFrame (nearUnit).uAxis[0], nearUnit.uAxis[0], 'accepted roundoff is retained, not normalized');
        assert.ok (Object.isFrozen (StudioProfileFrames.Top.uAxis));
    });

    it ('rejects invalid frame dimensions, axes, origin, unknown fields and sampling-tolerance overrides', () => {
        const mutations = [
            frame => { frame.originMm[0] = 1000000.1; }, frame => { frame.uAxis = [0, 0, 0]; },
            frame => { frame.uAxis = [2, 0, 0]; }, frame => { frame.uAxis = [1e-12, 0, 0]; },
            frame => { frame.vAxis = [1, 0, 0]; }, frame => { frame.vAxis = [.01, 1, 0]; },
            frame => { frame.uAxis[1] = NaN; }, frame => { frame.uAxis = [1, 0]; },
            frame => { delete frame.originMm; }, frame => { frame.samplingToleranceMm = .1; }
        ];
        for (const mutate of mutations) {
            const input = Copy (StudioProfileFrames.Front); mutate (input);
            assert.throws (() => ValidateStudioProfileFrame (input));
        }
    });
});

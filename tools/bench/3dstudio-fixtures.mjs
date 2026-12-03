// Development-only, deterministic fixtures. No Node-only imports so the same
// definitions/invariants can be reused by a browser harness.
import {
    CreatePrimitiveDefinition, CombineStudioDefinitions, StudioIdentityMatrix
} from '../../modules/3dstudio/src/definition.js';

export const StudioFixtureVersion = 1;

function Translation (x, y = 0, z = 0)
{
    const matrix = [...StudioIdentityMatrix];
    matrix[12] = x; matrix[13] = y; matrix[14] = z;
    return matrix;
}

function Box (size = 10, color = '#63c9df')
{
    return CreatePrimitiveDefinition ('box', { widthMm: size, heightMm: size, depthMm: size }, { material: { color } });
}

function Torus (segments = 64, tubeSegments = 32)
{
    return CreatePrimitiveDefinition ('torus', { majorDiameterMm: 40, tubeDiameterMm: 10, segments, tubeSegments });
}

function Tori (count, segments = 64, tubeSegments = 32)
{
    let definition = Torus (segments, tubeSegments);
    for (let index = 1; index < count; index++) {
        definition = CombineStudioDefinitions (definition, Torus (segments, tubeSegments), Translation (index * 200), 'union');
    }
    return definition;
}

function TransformChain (count)
{
    const definition = Box ();
    for (let index = 1; index < count; index++) {
        const id = 'step-' + index;
        definition.nodes.push ({ id, kind: 'transform', name: 'Translate ' + index, input: definition.rootId, matrix: Translation (1) });
        definition.rootId = id; definition.tipId = id;
    }
    return definition;
}

function Solid (volumeMm3, min, max, options = {})
{
    return {
        outcome: 'solid', volumeMm3, volumeRelativeTolerance: 0, volumeAbsoluteTolerance: 1e-5,
        bounds: { min, max }, coordinateToleranceMm: 1e-5,
        components: 1, materialsUsed: 1, eulerCharacteristic: 2, ...options
    };
}

function TorusExpectation (count)
{
    return Solid (count * 2 * Math.PI ** 2 * 20 * 25, [-25, 0, -25], [(count - 1) * 200 + 25, 10, 25], {
        volumeRelativeTolerance: .015, components: count, materialsUsed: count, eulerCharacteristic: 0
    });
}

const definitions = {
    'box-small': {
        group: 'standard', create: () => Box (),
        expected: Solid (1000, [-5, 0, -5], [5, 10, 5])
    },
    'box-boolean-union': {
        group: 'standard', create: () => CombineStudioDefinitions (Box (), Box (10, '#e06457'), Translation (5), 'union'),
        expected: Solid (1500, [-5, 0, -5], [10, 10, 5], { materialsUsed: 2 })
    },
    'box-boolean-subtract': {
        group: 'standard', create: () => CombineStudioDefinitions (Box (), Box (10, '#e06457'), Translation (5), 'subtract'),
        expected: Solid (500, [-5, 0, -5], [0, 10, 5], { materialsUsed: 2 })
    },
    'box-boolean-intersect': {
        group: 'standard', create: () => CombineStudioDefinitions (Box (), Box (10, '#e06457'), Translation (5), 'intersect'),
        expected: Solid (500, [0, 0, -5], [5, 10, 5], { materialsUsed: 2 })
    },
    'tube-standard': {
        group: 'standard',
        create: () => CreatePrimitiveDefinition ('tube', { outerDiameterMm: 20, innerDiameterMm: 10, heightMm: 40, segments: 64 }),
        expected: Solid (Math.PI * 75 * 40, [-10, 0, -10], [10, 40, 10], {
            volumeRelativeTolerance: .003, eulerCharacteristic: 0, checkBoreNormals: true
        })
    },
    'torus-standard': { group: 'standard', create: () => Torus (), expected: TorusExpectation (1) },
    'assembly-standard': { group: 'standard', create: () => Tori (6), expected: TorusExpectation (6) },
    'graph-near-limit': {
        group: 'standard', create: () => TransformChain (64),
        expected: Solid (1000, [58, 0, -5], [68, 10, 5])
    },
    'schema-over-limit': {
        group: 'failure', create: () => TransformChain (65),
        expected: { outcome: 'error', stage: 'schema', messageIncludes: 'modeling nodes' }
    },
    'schema-dimension-limit': {
        group: 'failure', create: () => {
            const definition = Box (); definition.nodes[0].parameters.widthMm = 10001; return definition;
        },
        expected: { outcome: 'error', stage: 'schema', messageIncludes: 'Width must be a finite number' }
    },
    'schema-unknown-field': {
        group: 'failure', create: () => {
            const definition = Box (); definition.unrecognized = true; return definition;
        },
        expected: { outcome: 'error', stage: 'schema', messageIncludes: 'Invalid 3Dstudio definition fields' }
    },
    'precision-failure': {
        group: 'failure', create: () => {
            const definition = Box (1);
            definition.nodes.push ({ id: 'far', kind: 'transform', name: 'Precision failure', input: definition.rootId, matrix: Translation (1e9) });
            definition.rootId = 'far'; definition.tipId = 'far';
            return definition;
        },
        expected: { outcome: 'error', stage: 'evaluate', messageIncludes: 'coordinate precision' }
    },
    // This is a candidate near-limit fixture until evaluated with the pinned
    // kernel. A failure is recorded; the harness never quietly reduces detail.
    'geometry-near-limit': { group: 'extended', create: () => Tori (5, 128, 128), expected: TorusExpectation (5) },
    'kernel-over-limit': {
        group: 'extended', create: () => Tori (8, 128, 128),
        expected: {
            outcome: 'error', stage: 'evaluate', messageIncludes: 'triangle budget',
            note: 'The current kernel error does not identify which triangle budget failed.'
        }
    }
};

export const StudioFixtureIds = Object.freeze (Object.keys (definitions));

export function CreateStudioBenchmarkFixture (id)
{
    if (!Object.hasOwn (definitions, id)) { throw new Error ('Unknown Studio benchmark fixture: ' + id); }
    const entry = definitions[id];
    return {
        fixtureVersion: StudioFixtureVersion, id, group: entry.group,
        definition: entry.create (), expected: JSON.parse (JSON.stringify (entry.expected))
    };
}

export function CanonicalFixtureJSON (fixture)
{
    const normalize = value => {
        if (Array.isArray (value)) { return value.map (normalize); }
        if (value && typeof value === 'object') {
            return Object.fromEntries (Object.keys (value).sort ().map (key => [key, normalize (value[key])]));
        }
        return value;
    };
    return JSON.stringify (normalize (fixture));
}

function Check (condition, message)
{
    if (!condition) { throw new Error ('Fixture invariant failed: ' + message); }
}

function Near (actual, expected, tolerance, label)
{
    Check (Number.isFinite (actual) && Math.abs (actual - expected) <= tolerance, label + ': ' + actual + ' versus ' + expected);
}

// Keep invariant checking outside measured kernel timing. It intentionally
// inspects the output instead of trusting only the kernel's closed flag.
export function CheckStudioBenchmarkResult (fixture, result)
{
    const expected = fixture.expected;
    Check (expected.outcome === 'solid', 'an error fixture unexpectedly produced geometry');
    Check (result && result.statistics && result.statistics.closed === true && result.statistics.empty === false, 'nonempty closed solid');
    Check (result.statistics.components === expected.components, 'component count');
    Check (result.indices.length > 0 && result.indices.length % 3 === 0, 'triangle array');
    Check (result.positions.length > 0 && result.positions.length % 3 === 0, 'position array');
    Check (result.normals.length === result.positions.length, 'normal array');
    Check (result.materialIndices.length === result.indices.length / 3, 'material index array');
    Check (Array.isArray (result.materials), 'material definitions');
    Near (result.statistics.volumeMm3, expected.volumeMm3,
        Math.max (expected.volumeAbsoluteTolerance, expected.volumeMm3 * expected.volumeRelativeTolerance), 'volume (mm3)');
    for (const edge of ['min', 'max']) {
        for (let axis = 0; axis < 3; axis++) {
            Near (result.statistics.bounds[edge][axis], expected.bounds[edge][axis], expected.coordinateToleranceMm, 'bounds ' + edge + '/' + axis);
        }
    }

    const welded = new Uint32Array (result.positions.length / 3);
    const points = new Map ();
    let bore = 0, exterior = 0;
    for (let index = 0; index < result.positions.length; index += 3) {
        const point = [result.positions[index], result.positions[index + 1], result.positions[index + 2]];
        const normal = [result.normals[index], result.normals[index + 1], result.normals[index + 2]];
        Check (point.every (Number.isFinite) && normal.every (Number.isFinite), 'finite position/normal');
        Near (Math.hypot (...normal), 1, 1e-4, 'unit normal');
        const key = point.map (value => Math.round (value * 100000)).join (',');
        if (!points.has (key)) { points.set (key, points.size); }
        welded[index / 3] = points.get (key);
        if (expected.checkBoreNormals && Math.abs (normal[1]) < .1) {
            const dot = point[0] * normal[0] + point[2] * normal[2];
            if (Math.hypot (point[0], point[2]) < 7.5) { Check (dot < 0, 'bore normals point into cavity'); bore++; }
            else { Check (dot > 0, 'outer wall normals point outward'); exterior++; }
        }
    }
    if (expected.checkBoreNormals) { Check (bore > 0 && exterior > 0, 'both tube wall classes exist'); }

    const edges = new Map ();
    for (let index = 0; index < result.indices.length; index += 3) {
        const face = [];
        for (let corner = 0; corner < 3; corner++) {
            const vertex = result.indices[index + corner];
            Check (Number.isInteger (vertex) && vertex >= 0 && vertex < welded.length, 'index in range');
            face.push (welded[vertex]);
        }
        Check (new Set (face).size === 3, 'nondegenerate welded triangle');
        for (let corner = 0; corner < 3; corner++) {
            const a = face[corner], b = face[(corner + 1) % 3];
            const key = Math.min (a, b) + ':' + Math.max (a, b);
            const entry = edges.get (key) || { count: 0, orientation: 0 };
            entry.count++; entry.orientation += a < b ? 1 : -1;
            edges.set (key, entry);
        }
    }
    for (const edge of edges.values ()) { Check (edge.count === 2 && edge.orientation === 0, 'closed consistently oriented edge'); }
    Check (points.size - edges.size + result.indices.length / 3 === expected.eulerCharacteristic, 'Euler characteristic');
    const materialsUsed = new Set (result.materialIndices);
    Check (materialsUsed.size === expected.materialsUsed, 'expected surface material roles');
    for (const index of materialsUsed) {
        Check (Number.isInteger (index) && index >= 0 && index < result.materials.length, 'material index in range');
        Check (typeof result.materials[index].sourcePrimitiveId === 'string', 'source-primitive material provenance');
    }
    return {
        statistics: result.statistics,
        buffers: {
            vertices: result.positions.length / 3,
            triangles: result.indices.length / 3,
            bytes: result.positions.byteLength + result.normals.byteLength + result.indices.byteLength + result.materialIndices.byteLength
        },
        weldedVertices: points.size, weldedEdges: edges.size, materialsUsed: materialsUsed.size
    };
}

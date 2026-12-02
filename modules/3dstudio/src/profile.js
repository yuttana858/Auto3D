// Internal M1 preparation only: schema checks and resource estimates are not
// topology validation. Do not evaluate or commit these sources until the later
// profile topology gate passes. This file is deliberately absent from index.js.
export const StudioProfileSourceVersion = 1;
export const StudioProfileLimits = Object.freeze ({
    contours : 16, authoredVertices : 4096, sampledPoints : 4096,
    sourceBytes : 256 * 1024, coordinateMm : 10000, spanMm : 10000,
    dimensionMm : 10000, originMm : 1000000, sources : 64,
    collectionSampledPoints : 16384, collectionSourceBytes : 256 * 1024,
    minimumSamplingToleranceMm : .001, maximumSamplingToleranceMm : .1,
    defaultSamplingToleranceMm : .01, frameEpsilon : 1e-8
});

const Frame = (uAxis, vAxis) => Object.freeze ({
    originMm : Object.freeze ([0, 0, 0]),
    uAxis : Object.freeze (uAxis), vAxis : Object.freeze (vAxis)
});
export const StudioProfileFrames = Object.freeze ({
    Top : Frame ([1, 0, 0], [0, 0, -1]),
    Front : Frame ([1, 0, 0], [0, 1, 0])
});

function Record (value, required, optional, title)
{
    if (!value || typeof value !== 'object' || Array.isArray (value) ||
        ![Object.prototype, null].includes (Object.getPrototypeOf (value))) {
        throw new Error ('Invalid ' + title + ' record.');
    }
    const keys = Reflect.ownKeys (value), allowed = [...required, ...optional];
    if (keys.length > allowed.length || keys.some (key => !allowed.includes (key)) ||
        required.some (key => !keys.includes (key))) {
        throw new Error ('Invalid ' + title + ' fields.');
    }
    const entries = keys.map (key => {
        const descriptor = Object.getOwnPropertyDescriptor (value, key);
        if (!descriptor || !Object.hasOwn (descriptor, 'value') || !descriptor.enumerable) {
            throw new Error ('Invalid ' + title + ' fields.');
        }
        return [key, descriptor.value];
    });
    // Read data descriptors, never invoke accessors supplied as input.
    return Object.fromEntries (entries);
}

function ArrayItems (value, minimum, maximum, title)
{
    if (!Array.isArray (value) || Object.getPrototypeOf (value) !== Array.prototype ||
        value.length < minimum || value.length > maximum) {
        throw new Error (title + ' must contain ' + minimum + '–' + maximum + ' items.');
    }
    const keys = Reflect.ownKeys (value), indexLength = String (value.length - 1).length;
    if (keys.length !== value.length + 1 || keys.some (key => {
        if (key === 'length') { return false; }
        if (typeof key !== 'string' || key.length > indexLength) { return true; }
        const index = Number (key);
        return !Number.isInteger (index) || index < 0 || index >= value.length || String (index) !== key;
    })) {
        throw new Error (title + ' must be a plain dense array.');
    }
    const items = [];
    for (let index = 0; index < value.length; index++) {
        const descriptor = Object.getOwnPropertyDescriptor (value, String (index));
        if (!descriptor || !Object.hasOwn (descriptor, 'value') || !descriptor.enumerable) {
            throw new Error (title + ' must be a plain dense array.');
        }
        items.push (descriptor.value);
    }
    return items;
}

function NumberIn (value, minimum, maximum, title)
{
    if (typeof value !== 'number' || !Number.isFinite (value) || value < minimum || value > maximum) {
        throw new Error (title + ' must be a finite number from ' + minimum + ' to ' + maximum + '.');
    }
    return value === 0 ? 0 : value;
}

function Identifier (value, title)
{
    if (typeof value !== 'string' || value.length < 1 || value.length > 64 || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test (value)) {
        throw new Error (title + ' must be an ID of 1–64 ASCII characters starting with a letter.');
    }
    return value;
}

function Vector (value, length, bound, title)
{
    return ArrayItems (value, length, length, title).map (component => NumberIn (component, -bound, bound, title));
}

function CircleSamples (diameterMm, toleranceMm)
{
    const radius = diameterMm / 2;
    if (toleranceMm >= radius) { return 8; }
    // Stable sagitta inversion, with no sampled-point allocation. Rounding to
    // multiples of four includes the circle's cardinal extrema.
    const angle = 2 * Math.asin (Math.sqrt (toleranceMm / (2 * radius)));
    let count = Math.max (8, 4 * Math.ceil (Math.PI / angle / 4));
    if (2 * radius * Math.sin (Math.PI / (2 * count)) ** 2 > toleranceMm) { count += 4; }
    return count;
}

function CheckParents (contours)
{
    const parents = new Map (contours.map (contour => [contour.id, contour.parentId]));
    const state = new Map ();
    const visit = id => {
        if (!parents.has (id)) { throw new Error ('A profile contour parent must exist.'); }
        if (state.get (id) === 1) { throw new Error ('Profile contour parents cannot contain a cycle.'); }
        if (state.get (id) === 2) { return; }
        state.set (id, 1);
        if (parents.get (id) !== null) { visit (parents.get (id)); }
        state.set (id, 2);
    };
    for (const contour of contours) { visit (contour.id); }
}

function ReadSource (input)
{
    const record = Record (input, ['schemaVersion', 'units', 'contours'], ['samplingToleranceMm'], 'profile source');
    if (record.schemaVersion !== StudioProfileSourceVersion || record.units !== 'mm') {
        throw new Error ('Unsupported profile source version or units.');
    }
    const tolerance = NumberIn (
        Object.hasOwn (record, 'samplingToleranceMm') ? record.samplingToleranceMm : StudioProfileLimits.defaultSamplingToleranceMm,
        StudioProfileLimits.minimumSamplingToleranceMm, StudioProfileLimits.maximumSamplingToleranceMm, 'Profile sampling tolerance (mm)'
    );
    const items = ArrayItems (record.contours, 1, StudioProfileLimits.contours, 'Profile contours');
    const contourIds = new Set (), vertexIds = new Set (), contours = [];
    let authoredVertices = 0, estimatedSampledPoints = 0;
    const min = [Infinity, Infinity], max = [-Infinity, -Infinity];
    const include = point => {
        for (let axis = 0; axis < 2; axis++) {
            NumberIn (point[axis], -StudioProfileLimits.coordinateMm, StudioProfileLimits.coordinateMm, 'Profile bound (mm)');
            min[axis] = Math.min (min[axis], point[axis]); max[axis] = Math.max (max[axis], point[axis]);
        }
    };
    for (const item of items) {
        // Inspect the discriminant without reading a user-provided getter.
        const header = Record (item, ['id', 'kind'], ['parentId', 'centerMm', 'widthMm', 'heightMm', 'diameterMm', 'vertices'], 'profile contour');
        const fields = header.kind === 'rectangle' ? ['widthMm', 'heightMm'] : header.kind === 'circle' ? ['diameterMm'] : header.kind === 'polygon' ? ['vertices'] : null;
        if (!fields) { throw new Error ('Choose a rectangle, circle or polygon profile contour.'); }
        const contour = Record (item, ['id', 'kind', ...fields], header.kind === 'polygon' ? ['parentId'] : ['parentId', 'centerMm'], 'profile contour');
        const id = Identifier (contour.id, 'Contour ID');
        if (contourIds.has (id)) { throw new Error ('Profile contour IDs must be unique.'); }
        contourIds.add (id);
        const parentId = Object.hasOwn (contour, 'parentId') && contour.parentId !== null ? Identifier (contour.parentId, 'Parent contour ID') : null;
        let normalized = { id, kind : contour.kind, parentId }, count;
        if (contour.kind === 'polygon') {
            const remaining = Math.min (StudioProfileLimits.authoredVertices - authoredVertices, StudioProfileLimits.sampledPoints - estimatedSampledPoints);
            const values = ArrayItems (contour.vertices, 3, remaining, 'Polygon vertices');
            const vertices = values.map (value => {
                const vertex = Record (value, ['id', 'pointMm'], [], 'profile vertex');
                const vertexId = Identifier (vertex.id, 'Vertex ID');
                if (vertexIds.has (vertexId)) { throw new Error ('Profile vertex IDs must be unique across polygon contours.'); }
                vertexIds.add (vertexId);
                const pointMm = Vector (vertex.pointMm, 2, StudioProfileLimits.coordinateMm, 'Profile point (mm)');
                include (pointMm);
                return { id : vertexId, pointMm };
            });
            count = vertices.length; authoredVertices += count;
            normalized = { ...normalized, vertices };
        } else {
            const centerMm = Object.hasOwn (contour, 'centerMm') ? Vector (contour.centerMm, 2, StudioProfileLimits.coordinateMm, 'Profile center (mm)') : [0, 0];
            const width = NumberIn (contour.kind === 'circle' ? contour.diameterMm : contour.widthMm, .1, StudioProfileLimits.dimensionMm, 'Profile width or diameter (mm)');
            const height = contour.kind === 'circle' ? width : NumberIn (contour.heightMm, .1, StudioProfileLimits.dimensionMm, 'Profile height (mm)');
            include ([centerMm[0] - width / 2, centerMm[1] - height / 2]);
            include ([centerMm[0] + width / 2, centerMm[1] + height / 2]);
            count = contour.kind === 'circle' ? CircleSamples (width, tolerance) : 4;
            normalized = contour.kind === 'circle' ? { ...normalized, centerMm, diameterMm : width } : { ...normalized, centerMm, widthMm : width, heightMm : height };
        }
        estimatedSampledPoints += count;
        if (estimatedSampledPoints > StudioProfileLimits.sampledPoints) { throw new Error ('Profile estimated sampled points exceed the 4096-point limit.'); }
        contours.push (normalized);
    }
    if (max.some ((value, axis) => value - min[axis] > StudioProfileLimits.spanMm)) {
        throw new Error ('Profile bounds must span at most 10000 mm on each local axis.');
    }
    CheckParents (contours);
    const source = { schemaVersion : StudioProfileSourceVersion, units : 'mm', samplingToleranceMm : tolerance, contours };
    const sourceBytes = new TextEncoder ().encode (JSON.stringify (source)).byteLength;
    if (sourceBytes > StudioProfileLimits.sourceBytes) { throw new Error ('The profile source exceeds the 256 KiB limit.'); }
    return { source, complexity : { contours : contours.length, authoredVertices, estimatedSampledPoints, sourceBytes, boundsMm : { min, max } } };
}

// Success proves the bounded source schema only. Crossings, degeneracy, winding,
// touching and geometric parent containment require a separate topology gate.
export function ValidateStudioProfileSourceSchema (input) { return ReadSource (input).source; }
export function EstimateStudioProfileComplexity (input) { return ReadSource (input).complexity; }

export function ValidateStudioProfileFrame (input)
{
    const frame = Record (input, ['originMm', 'uAxis', 'vAxis'], [], 'profile frame');
    const originMm = Vector (frame.originMm, 3, StudioProfileLimits.originMm, 'Profile frame origin (mm)');
    const epsilon = StudioProfileLimits.frameEpsilon;
    const uAxis = Vector (frame.uAxis, 3, 1 + epsilon, 'Profile U axis'), vAxis = Vector (frame.vAxis, 3, 1 + epsilon, 'Profile V axis');
    if (Math.abs (Math.hypot (...uAxis) - 1) > epsilon || Math.abs (Math.hypot (...vAxis) - 1) > epsilon ||
        Math.abs (uAxis.reduce ((sum, value, axis) => sum + value * vAxis[axis], 0)) > epsilon) {
        throw new Error ('Profile frame axes must be unit length and orthogonal.');
    }
    return { originMm, uAxis, vAxis };
}

export function EstimateStudioProfileCollectionComplexity (input)
{
    const entries = ArrayItems (input, 0, StudioProfileLimits.sources, 'Profile source collection');
    const ids = new Set ();
    const total = { sources : entries.length, contours : 0, authoredVertices : 0, estimatedSampledPoints : 0, sourceBytes : 0 };
    for (const entry of entries) {
        const record = Record (entry, ['id', 'source'], [], 'profile source entry'), id = Identifier (record.id, 'Source ID');
        if (ids.has (id)) { throw new Error ('Profile source collection IDs must be unique.'); }
        ids.add (id);
        const estimate = ReadSource (record.source).complexity;
        for (const key of ['contours', 'authoredVertices', 'estimatedSampledPoints', 'sourceBytes']) { total[key] += estimate[key]; }
        if (total.estimatedSampledPoints > StudioProfileLimits.collectionSampledPoints) { throw new Error ('The profile source collection exceeds 16384 estimated sampled points.'); }
        if (total.sourceBytes > StudioProfileLimits.collectionSourceBytes) { throw new Error ('The profile source collection exceeds 256 KiB of source data.'); }
    }
    return total;
}

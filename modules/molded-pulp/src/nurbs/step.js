// STEP AP214 (ISO 10303-21) writer for pulp shells: one MANIFOLD_SOLID_BREP per shell, B-spline faces and edges, in
// millimetres. Plain text, no CAD kernel; shared control points are written once and referenced by faces and edges.
import { ShellBrep, BrepEdgeUses } from './brep.js';

export function StepReal (value)
{
    if (!Number.isFinite (value)) { throw new Error ('STEP output needs finite coordinates.'); }
    if (Object.is (value, -0) || value === 0) { return '0.'; }
    let text = Number (value.toPrecision (12)).toString ().toUpperCase ();
    if (!text.includes ('.')) { text = text.includes ('E') ? text.replace ('E', '.E') : text + '.'; }
    return text;
}
const Text = value => '\'' + String (value).replace (/[^\x20-\x7e]/g, '?').replace (/'/g, '\'\'') + '\'';

// Distinct knots and multiplicities, as STEP stores them.
function KnotList (knots)
{
    const values = [], mults = [];
    for (const k of knots) { if (values.length && Math.abs (k - values[values.length - 1]) < 1e-12) { mults[mults.length - 1]++; } else { values.push (k); mults.push (1); } }
    return { values, mults };
}

class Writer
{
    constructor () { this.lines = []; this.next = 1; }
    Add (body) { const id = this.next++; this.lines.push ('#' + id + '=' + body + ';'); return '#' + id; }
    Point (p) { return this.Add ('CARTESIAN_POINT(\'\',(' + StepReal (p[0]) + ',' + StepReal (p[1]) + ',' + StepReal (p[2]) + '))'); }
}

function WriteShell (w, shell)
{
    const brep = ShellBrep (shell), uses = BrepEdgeUses (brep);
    for (const [name, use] of Object.entries (uses)) { if (use.forward !== 1 || use.reversed !== 1) { throw new Error ('Pulp shell topology is not closed at edge ' + name + '.'); } }
    const nets = { t : shell.top, b : shell.bottom }, ids = { t : new Array (shell.top.countU * shell.top.countV), b : new Array (shell.bottom.countU * shell.bottom.countV) };
    const point = (face, index) => {
        if (!ids[face][index]) { const p = nets[face].points; ids[face][index] = w.Point ([p[index * 3], p[index * 3 + 1], p[index * 3 + 2]]); }
        return ids[face][index];
    };
    const curve = (degree, refs, knots) => { const k = KnotList (knots); return w.Add ('B_SPLINE_CURVE_WITH_KNOTS(\'\','+ degree + ',(' + refs.join (',') + '),.UNSPECIFIED.,.F.,.F.,(' + k.mults.join (',') + '),(' + k.values.map (StepReal).join (',') + '),.UNSPECIFIED.)'); };
    const surface = (degreeU, degreeV, rows, knotsU, knotsV) => {
        const u = KnotList (knotsU), v = KnotList (knotsV);
        return w.Add ('B_SPLINE_SURFACE_WITH_KNOTS(\'\',' + degreeU + ',' + degreeV + ',(' + rows.map (row => '(' + row.join (',') + ')').join (',') + '),.UNSPECIFIED.,.F.,.F.,.F.,(' + u.mults.join (',') + '),(' + v.mults.join (',') + '),(' + u.values.map (StepReal).join (',') + '),(' + v.values.map (StepReal).join (',') + '),.UNSPECIFIED.)');
    };
    const vertex = {}; for (const [name, v] of Object.entries (brep.vertices)) { vertex[name] = w.Add ('VERTEX_POINT(\'\',' + point (v.face, v.index) + ')'); }
    const edge = {};
    for (const [name, e] of Object.entries (brep.edges)) {
        const geometry = e.curve.kind === 'line'
            ? curve (1, [point (brep.vertices[e.from].face, brep.vertices[e.from].index), point (brep.vertices[e.to].face, brep.vertices[e.to].index)], [0, 0, 1, 1])
            : curve (e.curve.degree, e.curve.indices.map (i => point (e.curve.face, i)), e.curve.knots);
        edge[name] = w.Add ('EDGE_CURVE(\'\',' + vertex[e.from] + ',' + vertex[e.to] + ',' + geometry + ',.T.)');
    }
    const faces = brep.faces.map (face => {
        let geometry;
        if (face.kind === 'surface') {
            const net = nets[face.face], rows = [];
            // STEP lists control points [u][v]: one inner list per u index.
            for (let a = 0; a < net.countU; a++) { const row = []; for (let b = 0; b < net.countV; b++) { row.push (point (face.face, b * net.countU + a)); } rows.push (row); }
            geometry = surface (net.degreeU, net.degreeV, rows, net.knotsU, net.knotsV);
        } else {
            const rows = face.perimeter.top.map ((ti, k) => [point ('t', ti), point ('b', face.perimeter.bottom[k])]);
            geometry = surface (1, 1, rows, face.knots, [0, 0, 1, 1]);
        }
        const oriented = face.loop.map (([e, forward]) => w.Add ('ORIENTED_EDGE(\'\',*,*,' + edge[e] + ',' + (forward ? '.T.' : '.F.') + ')'));
        const loop = w.Add ('EDGE_LOOP(\'\',(' + oriented.join (',') + '))'), bound = w.Add ('FACE_OUTER_BOUND(\'\',' + loop + ',.T.)');
        return w.Add ('ADVANCED_FACE(' + Text (face.name) + ',(' + bound + '),' + geometry + ',' + (face.sameSense ? '.T.' : '.F.') + ')');
    });
    return w.Add ('MANIFOLD_SOLID_BREP(' + Text (shell.id) + ',' + w.Add ('CLOSED_SHELL(\'\',' + '(' + faces.join (',') + '))') + ')');
}

// Surface colour of each item (AP214 presentation): a STYLED_ITEM per solid or shell model with a fill colour, collected in
// one MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION. color is '#rrggbb'.
function WriteColours (w, refs, color, context)
{
    const hex = /^#[0-9a-f]{6}$/i.test (color || '') ? color : null; if (!hex || !refs.length) { return; }
    const rgb = [1, 3, 5].map (i => StepReal (parseInt (hex.slice (i, i + 2), 16) / 255));
    const colour = w.Add ('COLOUR_RGB(\'\',' + rgb.join (',') + ')');
    const fill = w.Add ('FILL_AREA_STYLE(\'\',(' + w.Add ('FILL_AREA_STYLE_COLOUR(\'\',' + colour + ')') + '))');
    const side = w.Add ('SURFACE_SIDE_STYLE(\'\',(' + w.Add ('SURFACE_STYLE_FILL_AREA(' + fill + ')') + '))');
    const assignment = w.Add ('PRESENTATION_STYLE_ASSIGNMENT((' + w.Add ('SURFACE_STYLE_USAGE(.BOTH.,' + side + ')') + '))');
    const styled = refs.map (ref => w.Add ('STYLED_ITEM(\'pulp\',(' + assignment + '),' + ref + ')'));
    w.Add ('MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION(\'\',(' + styled.join (',') + '),' + context + ')');
}

// AP214 file around one shape representation: product structure, mm/radian/steradian units, 0.0001 mm uncertainty.
// items (w, context) writes the geometry and returns the representation entity's type and item references; color
// (optional '#rrggbb') styles every item in that colour.
function StepFile (name, timestamp, items, description, color = null)
{
    const w = new Writer ();
    const context = w.Add ('APPLICATION_CONTEXT(\'core data for automotive mechanical design processes\')');
    w.Add ('APPLICATION_PROTOCOL_DEFINITION(\'international standard\',\'automotive_design\',2000,' + context + ')');
    const productContext = w.Add ('PRODUCT_CONTEXT(\'\',' + context + ',\'mechanical\')');
    const product = w.Add ('PRODUCT(' + Text (name) + ',' + Text (name) + ',\'\',(' + productContext + '))');
    w.Add ('PRODUCT_RELATED_PRODUCT_CATEGORY(\'part\',$,(' + product + '))');
    const formation = w.Add ('PRODUCT_DEFINITION_FORMATION(\'\',\'\',' + product + ')');
    const definition = w.Add ('PRODUCT_DEFINITION(\'design\',\'\',' + formation + ',' + w.Add ('PRODUCT_DEFINITION_CONTEXT(\'part definition\',' + context + ',\'design\')') + ')');
    const shape = w.Add ('PRODUCT_DEFINITION_SHAPE(\'\',' + '\'\',' + definition + ')');
    const mm = w.Add ('( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) )'), rad = w.Add ('( NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.) )'), sr = w.Add ('( NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT() )');
    const uncertainty = w.Add ('UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-04),' + mm + ',\'distance_accuracy_value\',\'confusion accuracy\')');
    const representationContext = w.Add ('( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((' + uncertainty + ')) GLOBAL_UNIT_ASSIGNED_CONTEXT((' + mm + ',' + rad + ',' + sr + ')) REPRESENTATION_CONTEXT(\'Context #1\',\'3D Context with UNIT and UNCERTAINTY\') )');
    const placement = w.Add ('AXIS2_PLACEMENT_3D(\'\',' + w.Point ([0, 0, 0]) + ',' + w.Add ('DIRECTION(\'\',(0.,0.,1.))') + ',' + w.Add ('DIRECTION(\'\',(1.,0.,0.))') + ')');
    const { type, refs } = items (w);
    const representation = w.Add (type + '(' + Text (name) + ',(' + [placement, ...refs].join (',') + '),' + representationContext + ')');
    w.Add ('SHAPE_DEFINITION_REPRESENTATION(' + shape + ',' + representation + ')');
    WriteColours (w, refs, color, representationContext);
    const file = Text (name.replace (/[^\w .-]+/g, '').trim () || 'molded-pulp') ;
    return ['ISO-10303-21;', 'HEADER;', 'FILE_DESCRIPTION((' + Text (description) + '),\'2;1\');', 'FILE_NAME(' + file + ',' + Text (timestamp) + ',(\'\'),(\'\'),\'Auto3D\',\'Auto3D Molded Pulp\',\'\');', 'FILE_SCHEMA((\'AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }\'));', 'ENDSEC;', 'DATA;', ...w.lines, 'ENDSEC;', 'END-ISO-10303-21;', ''].join ('\n');
}

// shells: NurbsShell results (world mm). Returns the STEP file text.
export function WriteStep (shells, { name = 'Molded pulp', timestamp = new Date ().toISOString ().slice (0, 19), color = null } = {})
{
    if (!shells.length) { throw new Error ('Form a sheet or tray before exporting STEP.'); }
    return StepFile (name, timestamp, w => ({ type : 'ADVANCED_BREP_SHAPE_REPRESENTATION', refs : shells.map (shell => WriteShell (w, shell)) }), 'Auto3D molded pulp B-rep', color);
}

const Direction = (w, v) => { const l = Math.hypot (...v); return w.Add ('DIRECTION(\'\',(' + v.map (x => StepReal (x / l)).join (',') + '))'); };

function WriteSurface (w, surface, closed = false)
{
    const flat = points => points.map (p => w.Point (p));
    const vertex = surface.vertices.map (v => w.Add ('VERTEX_POINT(\'\',' + w.Point (v.point) + ')'));
    const edge = surface.edges.map (e => {
        const k = KnotList (e.knots);
        const curve = w.Add ('B_SPLINE_CURVE_WITH_KNOTS(\'\',' + e.degree + ',(' + flat (e.points).join (',') + '),.UNSPECIFIED.,' + (e.from === e.to ? '.T.' : '.F.') + ',.F.,(' + k.mults.join (',') + '),(' + k.values.map (StepReal).join (',') + '),.UNSPECIFIED.)');
        return w.Add ('EDGE_CURVE(\'\',' + vertex[e.from] + ',' + vertex[e.to] + ',' + curve + ',.T.)');
    });
    const faces = surface.faces.map (face => {
        let geometry;
        if (face.kind === 'plane') {
            geometry = w.Add ('PLANE(\'\',' + w.Add ('AXIS2_PLACEMENT_3D(\'\',' + w.Point (face.origin) + ',' + Direction (w, face.normal) + ',' + Direction (w, face.xAxis) + ')') + ')');
        } else {
            const sf = face.surface, u = KnotList (sf.knotsU), v = KnotList (sf.knotsV), rows = [];
            for (let a = 0; a < sf.countU; a++) { const r = []; for (let b = 0; b < sf.countV; b++) { const k = (b * sf.countU + a) * 3; r.push (w.Point ([sf.points[k], sf.points[k + 1], sf.points[k + 2]])); } rows.push ('(' + r.join (',') + ')'); }
            geometry = w.Add ('B_SPLINE_SURFACE_WITH_KNOTS(\'\',' + sf.degreeU + ',' + sf.degreeV + ',(' + rows.join (',') + '),.UNSPECIFIED.,.F.,.F.,.F.,(' + u.mults.join (',') + '),(' + v.mults.join (',') + '),(' + u.values.map (StepReal).join (',') + '),(' + v.values.map (StepReal).join (',') + '),.UNSPECIFIED.)');
        }
        const bounds = face.bounds.map (b => {
            const oriented = b.loop.map (([e, forward]) => w.Add ('ORIENTED_EDGE(\'\',*,*,' + edge[e] + ',' + (forward ? '.T.' : '.F.') + ')'));
            const loop = w.Add ('EDGE_LOOP(\'\',(' + oriented.join (',') + '))');
            return w.Add ((b.outer ? 'FACE_OUTER_BOUND' : 'FACE_BOUND') + '(\'\',' + loop + ',.T.)');
        });
        return w.Add ('ADVANCED_FACE(' + Text (face.name) + ',(' + bounds.join (',') + '),' + geometry + ',' + (face.sameSense ? '.T.' : '.F.') + ')');
    });
    return w.Add ((closed ? 'CLOSED_SHELL(' : 'OPEN_SHELL(') + Text (surface.id) + ',(' + faces.join (',') + '))');
}

// surfaces: ProductSurface results (world mm): the smooth product side of each shell as an open shell, for thickening
// into the tool side. Returns the STEP file text.
export function WriteSurfaceStep (surfaces, { name = 'Molded pulp product side', timestamp = new Date ().toISOString ().slice (0, 19), color = null } = {})
{
    if (!surfaces.length) { throw new Error ('Form a tray before exporting its smooth surface.'); }
    return StepFile (name, timestamp, w => ({ type : 'MANIFOLD_SURFACE_SHAPE_REPRESENTATION', refs : [w.Add ('SHELL_BASED_SURFACE_MODEL(\'\',(' + surfaces.map (s => WriteSurface (w, s)).join (',') + '))')] }), 'Auto3D molded pulp product-side surface', color);
}

// solids: closed B-rep data in the same neutral form (RoundedSheetSurface): each a MANIFOLD_SOLID_BREP, AP214 in mm.
export function WriteSolidStep (solids, { name = 'Molded pulp', timestamp = new Date ().toISOString ().slice (0, 19), color = null } = {})
{
    if (!solids.length) { throw new Error ('Form a sheet or tray before exporting STEP.'); }
    return StepFile (name, timestamp, w => ({ type : 'ADVANCED_BREP_SHAPE_REPRESENTATION', refs : solids.map (s => w.Add ('MANIFOLD_SOLID_BREP(' + Text (s.id) + ',' + WriteSurface (w, s, true) + ')')) }), 'Auto3D molded pulp B-rep', color);
}

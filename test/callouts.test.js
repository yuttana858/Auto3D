import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ValidateCallouts, CalloutLabel, ReviewCallouts, ReplaceReviewCallouts } from '../source/website/calloutcore.js';
import { CalloutTool } from '../source/website/callouttool.js';
import { Model } from '../source/engine/model/model.js';
import { Mesh } from '../source/engine/model/mesh.js';
import { Triangle } from '../source/engine/model/triangle.js';
import { Coord3D } from '../source/engine/geometry/coord3d.js';
import { PhysicalMaterial } from '../source/engine/model/material.js';
import { Unit } from '../source/engine/model/unit.js';
import { SceneDocument, SceneHistory } from '../source/website/scenedocument.js';
import { PackSession, ReadSession, CreateSessionArchive, OpenSessionArchive } from '../source/website/sessionarchive.js';
import { RecoverySnapshot } from '../source/website/sessionrecovery.js';
import { PackRecoverySnapshot } from '../source/website/sessionrecoverypack.js';
import { CreateAgentCommands } from '../source/website/agentcommands.js';

function Fixture ()
{
    const model = new Model (); model.SetUnit (Unit.Millimeter); model.AddMaterial (new PhysicalMaterial ()); const mesh = new Mesh ();
    for (const p of [[0,0,0],[100,0,0],[100,50,0],[0,50,0]]) { mesh.AddVertex (new Coord3D (...p)); }
    mesh.AddNormal (new Coord3D (0,0,1)); mesh.AddTriangle (new Triangle (0,1,2).SetMaterial (0).SetNormals (0,0,0).SetCurve (0));
    model.AddMeshToRootNode (mesh); const document = new SceneDocument (), object = document.AddImported (model, 'Part');
    const editor = { document, history : new SceneHistory (), readOnly : false, busy : false, buttons : new Map (), RefreshButtons () {}, Status () {}, SetMode () {}, controls : { detach () {} } };
    const camera = new THREE.PerspectiveCamera (45, 800 / 600, 0.1, 10000); camera.position.set (50, 25, 300); camera.lookAt (50, 25, 0); camera.updateMatrixWorld (); camera.updateProjectionMatrix ();
    const website = { sessionEditor : editor, auth : { user : { id : 'owner' } }, accountReady : true, viewer : { camera, navigation : { clickDetector : { Cancel () {} } } }, measureTool : { SetActive () {} }, preferences : { units : 'metric' } };
    const tool = Object.assign (Object.create (CalloutTool.prototype), { website, active : false, drag : null, Draw () {}, canvas : { style : {} } });
    website.callouts = tool;
    return { tool, editor, document, object, website, camera };
}

const base = { id : 'c1', objectId : 'o1', point : [1, 2, 3], text : 'Check this edge', severity : 'note', source : 'user', visible : true, offset : [36, -48] };

describe ('Callouts', () => {
    it ('validates records and rejects unknown or bad fields', () => {
        assert.deepEqual (ValidateCallouts ([base]), [base]);
        assert.throws (() => ValidateCallouts ([{ ...base, extra : 1 }]), /fields/);
        assert.throws (() => ValidateCallouts ([base, base]), /duplicate/);
        assert.throws (() => ValidateCallouts ([{ ...base, text : '  ' }]), /text/);
        assert.throws (() => ValidateCallouts ([{ ...base, text : 'x'.repeat (201) }]), /text/);
        assert.throws (() => ValidateCallouts ([{ ...base, severity : 'error' }]), /severity/);
        assert.throws (() => ValidateCallouts ([{ ...base, point : [0, NaN, 0] }]), /point/);
        assert.throws (() => ValidateCallouts ([{ ...base, offset : [0] }]), /offset/);
        assert.throws (() => ValidateCallouts (new Array (501).fill (base)), /500/);
    });
    it ('shortens labels at a word boundary', () => {
        assert.equal (CalloutLabel ({ text : 'Short' }), 'Short');
        const label = CalloutLabel ({ text : 'MP-RD6 · The plateau strip between the outer pockets and the skirt is too narrow' }, 40);
        assert.ok (label.length <= 40 && label.endsWith ('…'), label);
    });
    it ('turns located checks into review warning arrows in model units', () => {
        let n = 0; const id = () => 'r' + (n++);
        const checks = [
            { id : 'MP-RD6', severity : 'warning', message : 'Rims stay sharp. Add material.', at : [[10, 5, -20], [0, 5, 30]] },
            { id : 'MP-CL1', severity : 'note', message : 'Clamshell note.' },
            { id : 'MP-R1', severity : 'warning', message : 'Rib too narrow.', at : [] },
            { id : 'MP-R2', severity : 'note', message : '6 products sit in 1 pocket: the rules apply to it as one.', at : [[0, 0, 0]] }
        ];
        const review = ReviewCallouts ('o1', checks, 10, id);
        assert.equal (review.length, 3); assert.equal (review[2].text, 'MP-R2 · 6 products sit in 1 pocket', 'a clause ending in a colon is shown without it');
        assert.deepEqual (review[0].point, [1, 0.5, -2]);
        assert.equal (review[0].text, 'MP-RD6 · Rims stay sharp.');
        assert.equal (review[0].source, 'review'); assert.equal (review[0].checkId, 'MP-RD6');
        assert.notDeepEqual (review[0].offset, review[1].offset);
    });
    it ('replaces only the review callouts of the rebuilt object', () => {
        const user = base, otherReview = { ...base, id : 'c2', objectId : 'o2', source : 'review' }, oldReview = { ...base, id : 'c3', source : 'review' }, fresh = { ...base, id : 'c4', source : 'review' };
        assert.deepEqual (ReplaceReviewCallouts ([user, otherReview, oldReview], 'o1', [fresh]).map (c => c.id), ['c1', 'c2', 'c4']);
    });
    it ('adds, edits and deletes through commands with Undo, and blocks read-only edits', async () => {
        const { tool, document, object, editor, website } = Fixture (), commands = CreateAgentCommands (website);
        const added = await commands.Execute ('callout.add', { objectId : object.id, point : [50, 25, 0], text : 'Check this corner', severity : 'warning' });
        assert.equal (added.ok, true, JSON.stringify (added)); assert.equal (document.callouts.length, 1); const id = document.callouts[0].id;
        assert.equal ((await commands.Execute ('callout.update', { id, text : 'Corner too sharp' })).ok, true); assert.equal (document.callouts[0].text, 'Corner too sharp');
        await editor.history.Undo (); assert.equal (document.callouts[0].text, 'Check this corner');
        assert.equal ((await commands.Execute ('callout.add', { objectId : object.id, point : [0, 0, 0], text : '' })).ok, false);
        assert.equal ((await commands.Execute ('callout.layer.visible', { visible : false })).ok, true); assert.equal (document.calloutsVisible, false);
        assert.equal ((await commands.Execute ('callout.delete', { id })).ok, true); assert.equal (document.callouts.length, 0);
        await editor.history.Undo (); assert.equal (document.callouts.length, 1);
        editor.readOnly = true; assert.throws (() => tool.Remove (id), /editable/); assert.equal (document.callouts.length, 1);
        const listed = (await commands.Execute ('callout.inspect', {})).result; assert.equal (listed.callouts[0].attached, true); assert.equal (listed.layerVisible, false);
    });
    it ('projects the anchor through the object transform', () => {
        const { tool, object, camera } = Fixture (), rect = { width : 800, height : 600 };
        const c = { objectId : object.id, point : [50, 25, 0] }, centre = tool.Screen (c, camera, rect);
        assert.ok (Math.abs (centre.x - 400) < 1e-6 && Math.abs (centre.y - 300) < 1e-6);
        object.visible = false; assert.equal (tool.Screen (c, camera, rect), null);
    });
    it ('persists callouts across file and recovery and drops those of missing objects', () => {
        const { tool, document, object } = Fixture (); tool.Add ({ objectId : object.id, point : [1, 2, 3], text : 'Saved note' }); tool.LayerVisible (false);
        document.callouts.push ({ ...document.callouts[0], id : 'orphan', objectId : 'missing' });
        const saved = OpenSessionArchive (CreateSessionArchive (PackSession (document))).document;
        assert.equal (saved.callouts.length, 1); assert.equal (saved.callouts[0].text, 'Saved note'); assert.equal (saved.calloutsVisible, false);
        const recovery = ReadSession (PackRecoverySnapshot (structuredClone (RecoverySnapshot (document, {})))).document; assert.deepEqual (recovery.callouts, saved.callouts);
        const invalid = PackSession (document); invalid.callouts[0].severity = 'loud'; assert.throws (() => ReadSession (invalid));
    });
});

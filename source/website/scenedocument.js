import * as THREE from 'three';
import { Model } from '../engine/model/model.js';
import { Node } from '../engine/model/node.js';
import { PhysicalMaterial, MaterialType, TextureMap } from '../engine/model/material.js';
import { Matrix } from '../engine/geometry/matrix.js';
import { Transformation } from '../engine/geometry/transformation.js';
import { Direction } from '../engine/geometry/geometry.js';

export function CloneMaterialPalette (palette)
{
    return palette ? Object.fromEntries (Object.entries (palette).map (([id, material]) => [id, CloneSurface (material)])) : undefined;
}

export function CloneSurface (material)
{
    const copy = new material.constructor ();
    for (const key of Object.keys (material)) {
        const value = material[key];
        if (value instanceof TextureMap) {
            copy[key] = Object.assign (new TextureMap (), value, { offset : value.offset.Clone (), scale : value.scale.Clone () });
        } else if (['surfaceRelief', 'varnishSettings'].includes (key) && value) { copy[key] = { ...value }; }
        else { copy[key] = value && value.Clone ? value.Clone () : value; }
    }
    return copy;
}

function EditableSurface (material)
{
    if (material.type !== MaterialType.Phong) { return CloneSurface (material); }
    // A common PBR workflow keeps imported CAD/mesh surfaces editable alongside GLBs.
    const result = new PhysicalMaterial ();
    const original = CloneSurface (material);
    for (const key of Object.keys (result)) {
        if (key !== 'type' && material[key] !== undefined) { result[key] = original[key]; }
    }
    result.roughness = material.shininess > 0 ? Math.min (1, Math.sqrt (2 / (material.shininess * 100 + 2))) : 1;
    return result;
}

export function CopyNodeTree (source, parent, meshMap)
{
    const node = new Node ();
    parent.AddChildNode (node);
    node.SetName (source.GetName ());
    if (source.gltfNodeIndex !== undefined) { node.gltfNodeIndex = source.gltfNodeIndex; }
    node.SetTransformation (source.GetTransformation ().Clone ());
    source.GetMeshIndices ().forEach ((index) => node.AddMeshIndex (meshMap.get (index)));
    source.GetChildNodes ().forEach ((child) => CopyNodeTree (child, node, meshMap));
    return node;
}

export class SceneDocument
{
    constructor ()
    {
        this.model = new Model ();
        this.objects = []; this.packaging = null; this.dimensions = []; this.dimensionsVisible = true;
        this.name = 'Untitled session';
    }

    // adopt: take ownership of a freshly built source model's meshes instead of cloning them (large generated geometry).
    AddImported (source, name, upVector = Direction.Y, promote = true, adopt = false)
    {
        if (!this.objects.length) { this.model.SetUnit (source.GetUnit ()); }
        const materialOffset = this.model.MaterialCount ();
        source.materials.forEach ((material) => this.model.AddMaterial (promote ? EditableSurface (material) : CloneSurface (material)));
        const meshes = new Map ();
        source.meshes.forEach ((mesh, index) => {
            const copy = adopt ? mesh : mesh.Clone ();
            for (const item of [...copy.triangles, ...copy.lines]) {
                if (item.mat !== null) { item.mat += materialOffset; }
            }
            meshes.set (index, this.model.AddMesh (copy));
        });
        const node = new Node ();
        this.model.root.AddChildNode (node);
        node.SetName (name);
        const asset = CopyNodeTree (source.root, node, meshes);
        const orientation = new THREE.Matrix4 ();
        if (upVector === Direction.X) { orientation.makeRotationZ (Math.PI / 2); }
        else if (upVector === Direction.Z) { orientation.makeRotationX (-Math.PI / 2); }
        orientation.multiply (new THREE.Matrix4 ().fromArray (asset.GetTransformation ().GetMatrix ().Get ()));
        asset.SetTransformation (new Transformation (new Matrix (orientation.toArray ())));
        const object = { id : typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID () : 'object-' + Date.now () + '-' + Math.random (), name, source : name, visible : true, node, position : [0, 0, 0], rotation : [0, 0, 0], scale : [1, 1, 1], userData : {}, castShadow : true, receiveShadow : true };
        object.unit = source.GetUnit ();
        this.objects.push (object);
        this.ApplyTransform (object);
        return object;
    }

    ApplyTransform (object)
    {
        const matrix = new THREE.Matrix4 ().compose (
            new THREE.Vector3 (...object.position),
            new THREE.Quaternion ().setFromEuler (new THREE.Euler (...object.rotation.map (THREE.MathUtils.degToRad))),
            new THREE.Vector3 (...object.scale)
        );
        object.node.SetTransformation (new Transformation (new Matrix (matrix.toArray ())));
        object.node.SetName (object.name);
    }

    Owner (instance)
    {
        if (!instance) { return null; }
        let node = instance.node;
        while (node) {
            const object = this.objects.find ((item) => item.node === node);
            if (object) { return object; }
            node = node.GetParent ();
        }
        return null;
    }

    Remove (object)
    {
        const index = this.objects.indexOf (object);
        if (index < 0) { return; }
        this.model.root.RemoveChildNode (object.node);
        this.objects.splice (index, 1);
    }

    Restore (object, index)
    {
        this.model.root.AddChildNode (object.node);
        // AddChildNode gives the object a fresh id; descendants keep their unique ids.
        this.model.root.childNodes.splice (this.model.root.childNodes.indexOf (object.node), 1);
        this.model.root.childNodes.splice (index, 0, object.node);
        this.objects.splice (index, 0, object);
    }

    CompactModel (objects = this.objects, local = false)
    {
        const result = new Model ();
        result.SetName (this.name);
        result.SetUnit (this.model.GetUnit ());
        this.model.CloneProperties (result);
        const meshMap = new Map ();
        const materialMap = new Map ();
        for (const object of objects) {
            object.node.EnumerateMeshIndices ((index) => {
                if (meshMap.has (index)) { return; }
                const copy = this.model.GetMesh (index).Clone ();
                for (const item of [...copy.triangles, ...copy.lines]) {
                    if (item.mat === null) { continue; }
                    if (!materialMap.has (item.mat)) { materialMap.set (item.mat, result.AddMaterial (CloneSurface (this.model.GetMaterial (item.mat)))); }
                    item.mat = materialMap.get (item.mat);
                }
                meshMap.set (index, result.AddMesh (copy));
            });
            const node = CopyNodeTree (object.node, result.root, meshMap);
            if (local) { node.SetTransformation (new Transformation ()); }
        }
        return result;
    }

    Instance (object)
    {
        const meshMap = new Map (); object.node.EnumerateMeshIndices ((index) => meshMap.set (index, index));
        const node = CopyNodeTree (object.node, this.model.root, meshMap);
        const copy = { ...object, id : crypto.randomUUID (), node, name : object.name + ' copy', threeObject : null, position : [...object.position], rotation : [...object.rotation], scale : [...object.scale], userData : { ...(object.userData || {}) }, hiddenParts : [...(object.hiddenParts || [])], keyframes : [], visibilityKeys : [] };
        if (object.studioMaterials) { copy.studioMaterials = CloneMaterialPalette (object.studioMaterials); } delete copy.player; this.objects.push (copy); this.ApplyTransform (copy); return copy;
    }

    Duplicate (object)
    {
        const asset = this.CompactModel ([object], true);
        // Drop the session wrapper so the copy has one editable object origin.
        asset.root = asset.root.GetChildNode (0);
        const copy = this.AddImported (asset, object.name + ' copy', Direction.Y, false);
        copy.packagingProfile = object.packagingProfile ? JSON.parse (JSON.stringify (object.packagingProfile)) : undefined; copy.unit = object.unit; copy.hiddenParts = [...(object.hiddenParts || [])]; copy.userData = { ...(object.userData || {}) }; copy.castShadow = object.castShadow !== false; copy.receiveShadow = object.receiveShadow !== false;
        if (object.studioMaterials) { copy.studioMaterials = CloneMaterialPalette (object.studioMaterials); }
        if (object.animationAsset) { copy.animationAsset = object.animationAsset; copy.playback = { ...object.playback, playing : false }; }
        copy.position = [...object.position]; copy.rotation = [...object.rotation]; copy.scale = [...object.scale];
        let minX = Infinity; let maxX = -Infinity;
        asset.EnumerateVertices ((vertex) => { minX = Math.min (minX, vertex.x); maxX = Math.max (maxX, vertex.x); });
        copy.position[0] += Math.max ((maxX - minX) * Math.abs (copy.scale[0]) * 1.1, 0.01);
        this.ApplyTransform (copy);
        return copy;
    }
}

export class SceneHistory
{
    constructor (onChange = null) { this.undo = []; this.redo = []; this.onChange = onChange; this.replaying = false; }
    Changed () { if (this.onChange) { this.onChange (); } }
    Push (command) { this.undo.push (command); if (this.undo.length > 50) { this.undo.shift (); } this.redo = []; this.Changed (); }
    async Undo () { return this.Replay ('undo', this.undo, this.redo); }
    // Merge every step pushed since `start` (an earlier undo.length) into one Undo step.
    Group (start)
    {
        if (!Number.isInteger (start) || start < 0 || start >= this.undo.length) { return false; }
        const steps = this.undo.splice (start); if (steps.length === 1) { this.undo.push (steps[0]); return true; }
        this.undo.push ({ undo : async () => { for (const step of [...steps].reverse ()) { await step.undo (); } }, redo : async () => { for (const step of steps) { await step.redo (); } } });
        this.Changed (); return true;
    }
    async Redo () { return this.Replay ('redo', this.redo, this.undo); }
    async Replay (action, source, destination)
    {
        if (this.replaying || !source.length) { return; }
        this.replaying = true;
        const command = source.pop ();
        try {
            await command[action] ();
            destination.push (command);
        } catch (error) {
            // Keep a failed step retryable, once: a command may already have put itself back.
            if (!source.includes (command) && !destination.includes (command)) { source.push (command); }
            throw error;
        } finally {
            this.replaying = false;
        }
        this.Changed ();
    }
}


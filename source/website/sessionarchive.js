import { ValidateTimelineClips } from './timelineclips.js';
import { ValidateVisibilityKeys } from './visibilitytrack.js';
import { MotionEasings } from '../../modules/packaging/src/easing.js';
import { ValidateDimensions } from './dimensioncore.js';
import { ValidateCallouts } from './calloutcore.js';
import { ValidateProductDefinition } from '../../modules/primary-products/src/definition.js';
import { ValidateStudioDefinition } from '../../modules/3dstudio/src/definition.js';
import { ValidatePulpDefinition } from '../../modules/molded-pulp/src/definition.js';
import { ValidateTimelineActions } from './timelineactions.js';
import { ValidateCameraViews } from './sessioncameras.js';
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { Model } from '../engine/model/model.js';
import { Mesh } from '../engine/model/mesh.js';
import { Triangle } from '../engine/model/triangle.js';
import { Line } from '../engine/model/line.js';
import { PhongMaterial, PhysicalMaterial, TextureMap, MaterialType } from '../engine/model/material.js';
import { ValidateSurfaceRelief, ValidateSpotVarnish } from '../../modules/packaging/src/reliefsettings.js';
import { Property, PropertyGroup, PropertyType } from '../engine/model/property.js';
import { RGBColor } from '../engine/model/color.js';
import { Coord2D } from '../engine/geometry/coord2d.js';
import { Coord3D } from '../engine/geometry/coord3d.js';
import { Node } from '../engine/model/node.js';
import { Matrix } from '../engine/geometry/matrix.js';
import { Transformation } from '../engine/geometry/transformation.js';
import { CheckModel } from '../engine/model/modelfinalization.js';
import { ValidatePackaging } from './packagingcore.js';
import { SceneDocument } from './scenedocument.js';

const TriangleKeys = ['v0', 'v1', 'v2', 'c0', 'c1', 'c2', 'n0', 'n1', 'n2', 'u0', 'u1', 'u2', 'mat', 'curve'];
const MaxArchiveBytes = 256 * 1024 * 1024;
export const SessionVersion = 5;
export const LibraryCategories = ['Primary products', 'Retail shelf', 'Pallets', 'Accessories'];

export function EncodeBuffer (buffer)
{
    const bytes = new Uint8Array (buffer);
    let text = '';
    for (let i = 0; i < bytes.length; i += 16384) { text += String.fromCharCode (...bytes.subarray (i, i + 16384)); }
    return btoa (text);
}

export function DecodeBuffer (text)
{
    const value = atob (text);
    return Uint8Array.from (value, (character) => character.charCodeAt (0)).buffer;
}

function PackMaterial (material)
{
    const result = {};
    for (const key of Object.keys (material)) {
        const value = material[key];
        result[key] = value instanceof TextureMap || key.endsWith ('Map') && value && typeof value === 'object' ? { ...value, buffer : value.buffer ? EncodeBuffer (value.buffer) : null } : value;
    }
    return result;
}

function StudioPaletteEntries (palette, authoring)
{
    if (!palette || typeof palette !== 'object' || Array.isArray (palette) || ![Object.prototype, null].includes (Object.getPrototypeOf (palette)) || Object.keys (palette).length > 64 || typeof authoring !== 'string') { throw new Error ('Invalid 3Dstudio material palette.'); }
    const definition = ValidateStudioDefinition (JSON.parse (authoring));
    const leaves = new Set (definition.nodes.filter (node => node.kind === 'primitive').map (node => node.id));
    const entries = Object.entries (palette);
    if (entries.some (([id, material]) => !leaves.has (id) || !material || typeof material !== 'object' || Array.isArray (material))) { throw new Error ('Invalid 3Dstudio material palette role.'); }
    return entries;
}

// Hidden history roles reuse the same bounded engine material and texture
// format as visible surfaces, including structured-cloned recovery snapshots.
export function PackStudioMaterials (palette, authoring)
{
    if (palette === undefined) { return undefined; }
    return Object.fromEntries (StudioPaletteEntries (palette, authoring).map (([id, material]) => [id, PackMaterial (material)]));
}

function ReadMaterial (data)
{
    const material = data.type === MaterialType.Phong ? new PhongMaterial () : new PhysicalMaterial ();
    if (Number.isInteger (data.gltfMaterialIndex)) { material.gltfMaterialIndex = data.gltfMaterialIndex; }
    for (const key of Object.keys (material)) {
        const value = data[key];
        if (value === undefined) { continue; }
        // Older asynchronous saves mistakenly serialized this boolean as a
        // texture map, turning true into { buffer: null }.
        if (key === 'multiplyDiffuseMap' && value && typeof value === 'object' && !Array.isArray (value) && Object.keys (value).length === 1 && value.buffer === null) {
            material[key] = true;
            continue;
        }
        if (key.endsWith ('Map') && value && typeof value === 'object') {
            const map = new TextureMap ();
            map.name = String (value.name || 'texture.png'); map.mimeType = value.mimeType || null;
            map.buffer = value.buffer ? DecodeBuffer (value.buffer) : null;
            if (!value.offset || !value.scale) { throw new Error ('Invalid texture transform.'); }
            map.offset = new Coord2D (value.offset.x, value.offset.y); map.scale = new Coord2D (value.scale.x, value.scale.y);
            map.rotation = value.rotation;
            if (![map.offset.x, map.offset.y, map.scale.x, map.scale.y, map.rotation].every (Number.isFinite)) { throw new Error ('Invalid texture transform.'); }
            material[key] = map;
        } else if (key === 'surfaceRelief' && value !== null) { material[key] = ValidateSurfaceRelief (value); }
        else if (key === 'varnishSettings' && value !== null) { material[key] = ValidateSpotVarnish (value); }
        else if (material[key] instanceof RGBColor) {
            if (!value || ![value.r, value.g, value.b].every ((component) => Number.isFinite (component) && component >= 0 && component <= 255)) { throw new Error ('Invalid material color.'); }
            material[key] = new RGBColor (value.r, value.g, value.b);
        }
        else if (key === 'transmissionBackground' && typeof value !== 'boolean') { throw new Error ('Invalid transmission background setting.'); }
        else if (key === 'attenuationDistance' && (!Number.isFinite (value) || value < 0 || value > 1e6)) { throw new Error ('Invalid attenuation distance.'); }
        else if (['clearcoat', 'clearcoatRoughness'].includes (key) && (!Number.isFinite (value) || value < 0 || value > 1)) { throw new Error ('Invalid clearcoat value.'); }
        else if (['transmission', 'ior', 'thickness'].includes (key) && (!Number.isFinite (value) || value < (key === 'ior' ? 1 : 0) || value > (key === 'transmission' ? 1 : key === 'ior' ? 3 : 1e6))) { throw new Error ('Invalid optical material value.'); }
        else if (typeof material[key] === 'number' && !Number.isFinite (value)) { throw new Error ('Invalid material value.'); }
        else if (typeof material[key] !== 'object' || value === null) { material[key] = value; }
    }
    if (!['normal', 'bump', 'off'].includes (material.reliefMode)) { throw new Error ('Invalid material relief mode.'); }
    if (!['', 'liner', 'edge', 'inner', 'closed', 'cut', 'score'].includes (material.boardSurfaceRole)) { throw new Error ('Invalid board surface role.'); }
    if (typeof material.boardFluteLinked !== 'boolean') { throw new Error ('Invalid board flute link.'); }
    return material;
}

function PackMesh (mesh)
{
    return {
        name : mesh.name, properties : mesh.propertyGroups,
        vertices : mesh.vertices.map ((point) => [point.x, point.y, point.z]),
        normals : mesh.normals.map ((point) => [point.x, point.y, point.z]),
        colors : mesh.vertexColors.map ((color) => [color.r, color.g, color.b]),
        uvs : mesh.uvs.map ((point) => [point.x, point.y]),
        triangles : mesh.triangles.map ((triangle) => TriangleKeys.map ((key) => triangle[key])),
        lines : mesh.lines.map ((line) => [line.vertices, line.mat])
    };
}

function ReadProperties (object, groups)
{
    for (const data of groups || []) {
        const group = new PropertyGroup (String (data.name));
        for (const property of data.properties || []) {
            const value = property.type === PropertyType.Color ? new RGBColor (property.value.r, property.value.g, property.value.b) : property.value;
            group.AddProperty (new Property (property.type, String (property.name), value));
        }
        object.AddPropertyGroup (group);
    }
}

function ReadVector (value, size)
{
    if (!Array.isArray (value) || value.length !== size || !value.every (Number.isFinite)) { throw new Error ('Invalid coordinates in session.'); }
    return [...value];
}

function PackNode (node)
{
    return { name : node.name, gltfNodeIndex : node.gltfNodeIndex, matrix : node.GetTransformation ().GetMatrix ().Get (), meshes : node.meshIndices, children : node.childNodes.map (PackNode) };
}

function ReadNode (data, parent, meshCount, depth = 0)
{
    if (depth > 128) { throw new Error ('Session hierarchy is too deep.'); }
    const node = new Node ();
    parent.AddChildNode (node); node.SetName (String (data.name));
    if (Number.isInteger (data.gltfNodeIndex)) { node.gltfNodeIndex = data.gltfNodeIndex; }
    node.SetTransformation (new Transformation (new Matrix (ReadVector (data.matrix, 16))));
    for (const index of data.meshes) {
        if (!Number.isInteger (index) || index < 0 || index >= meshCount) { throw new Error ('Invalid mesh reference.'); }
        node.AddMeshIndex (index);
    }
    data.children.forEach ((child) => ReadNode (child, node, meshCount, depth + 1));
    return node;
}

export function MigrateSessionData (data)
{
    if (!data || data.format !== 'SW Auto3D' || !Number.isInteger (data.version)) { throw new Error ('This is not a supported Auto3D session.'); }
    if (data.version > SessionVersion) { throw new Error ('This Auto3D session was created by a newer application version.'); }
    if (data.version < 1) { throw new Error ('This is not a supported Auto3D session.'); }

    let current = data;
    if (current.version === 1) {
        current = { ...current, version : 2, metadata : { savedAt : null, migratedFrom : 1 } };
    }
    if (current.version === 2) {
        current = {
            ...current,
            version : 3,
            objects : current.objects.map ((object) => ({ ...object, userData : object.userData && typeof object.userData === 'object' ? object.userData : {} })),
            metadata : { ...(current.metadata || {}), migratedFrom : current.metadata?.migratedFrom || 2 }
        };
    }
    if (current.version === 3) {
        current = {
            ...current,
            version : 4,
            objects : current.objects.map ((object) => ({ ...object, castShadow : object.castShadow !== false, receiveShadow : object.receiveShadow !== false })),
            metadata : { ...(current.metadata || {}), migratedFrom : current.metadata?.migratedFrom || 3 }
        };
    }
    if (current.version === 4) {
        current = {
            ...current,
            version : 5,
            view : { ...(current.view || {}), timeline : current.view?.timeline || { version : 1, duration : 5, time : 0, loop : false, interpolation : 'smooth', cameraKeyframes : [] } },
            objects : current.objects.map ((object) => ({ ...object, keyframes : Array.isArray (object.keyframes) ? object.keyframes : [] })),
            metadata : { ...(current.metadata || {}), migratedFrom : current.metadata?.migratedFrom || 4 }
        };
    }
    if (current.version !== SessionVersion) { throw new Error ('This Auto3D session version cannot be migrated.'); }
    return current;
}

export function PackSession (document, view = {}, objects = document.objects, kind = 'session')
{
    const model = document.CompactModel (objects);
    if (view.timeline) {
        const timeline = { ...view.timeline };
        for (const [key, validate] of [['actions', ValidateTimelineActions], ['embeddedClips', ValidateTimelineClips]]) {
            if (timeline[key] !== undefined) { timeline[key] = validate (timeline[key] || []).filter (action => objects.some (object => object.id === action.objectId)); }
        }
        view = { ...view, timeline };
    }
    return {
        dimensions : ValidateDimensions (document.dimensions || []).filter (d => objects.some (o => o.id === d.objectId)), dimensionsVisible : document.dimensionsVisible !== false,
        callouts : ValidateCallouts (document.callouts || []).filter (c => objects.some (o => o.id === c.objectId)), calloutsVisible : document.calloutsVisible !== false,
        format : 'SW Auto3D', version : SessionVersion, metadata : { savedAt : new Date ().toISOString () }, kind, name : document.name, view, packaging : kind === 'session' && document.packaging ? ValidatePackaging (document.packaging) : null,
        objects : objects.map ((object) => ({ id : object.id, packagingProfile : object.packagingProfile ? ValidatePackaging (object.packagingProfile) : null, name : object.name, source : object.source, unit : object.unit, visible : object.visible, hiddenParts : object.hiddenParts || [], position : object.position, rotation : object.rotation, scale : object.scale, userData : object.userData || {}, studioMaterials : PackStudioMaterials (object.studioMaterials, object.userData?._auto3dStudio), castShadow : object.castShadow !== false, receiveShadow : object.receiveShadow !== false, keyframes : Array.isArray (object.keyframes) ? object.keyframes : [], visibilityKeys : ValidateVisibilityKeys (object.visibilityKeys || []), playback : object.playback, animationAsset : object.animationAsset ? { main : object.animationAsset.main, files : object.animationAsset.files.map ((file) => ({ name : file.name, buffer : EncodeBuffer (file.buffer) })) } : null })),
        model : { unit : model.unit, properties : model.propertyGroups, materials : model.materials.map (PackMaterial), meshes : model.meshes.map (PackMesh), nodes : model.root.childNodes.map (PackNode) }
    };
}

export function ReadSession (data)
{
    data = MigrateSessionData (data);
    if (data.view?.cameraViews !== undefined) { data.view.cameraViews = ValidateCameraViews (data.view.cameraViews); }
    if (!data.model || !Array.isArray (data.model.nodes) || !Array.isArray (data.model.materials) || !Array.isArray (data.model.meshes)) { throw new Error ('Invalid model data.'); }
    if (!Array.isArray (data.objects) || data.objects.length > 1000 || data.objects.length !== data.model.nodes.length) { throw new Error ('Invalid object list.'); }
    const document = new SceneDocument (); document.dimensions = ValidateDimensions (data.dimensions); if (data.dimensionsVisible !== undefined && typeof data.dimensionsVisible !== 'boolean') { throw new Error ('Invalid Dimensions layer visibility.'); } document.dimensionsVisible = data.dimensionsVisible !== false; document.callouts = ValidateCallouts (data.callouts || []); if (data.calloutsVisible !== undefined && typeof data.calloutsVisible !== 'boolean') { throw new Error ('Invalid Callouts layer visibility.'); } document.calloutsVisible = data.calloutsVisible !== false; document.packaging = data.packaging ? ValidatePackaging (data.packaging) : null;
    const model = new Model ();
    model.unit = data.model.unit;
    ReadProperties (model, data.model.properties);
    data.model.materials.forEach ((material) => model.AddMaterial (ReadMaterial (material)));
    for (const item of data.model.meshes) {
        const mesh = new Mesh (); mesh.SetName (String (item.name)); ReadProperties (mesh, item.properties);
        item.vertices.forEach ((point) => mesh.AddVertex (new Coord3D (...ReadVector (point, 3))));
        item.normals.forEach ((point) => mesh.AddNormal (new Coord3D (...ReadVector (point, 3))));
        item.colors.forEach ((color) => mesh.AddVertexColor (new RGBColor (...ReadVector (color, 3))));
        item.uvs.forEach ((point) => mesh.AddTextureUV (new Coord2D (...ReadVector (point, 2))));
        item.triangles.forEach ((values) => {
            if (!Array.isArray (values) || values.length !== TriangleKeys.length) { throw new Error ('Invalid triangle.'); }
            if (values.some ((value) => value !== null && (!Number.isInteger (value) || value < 0))) { throw new Error ('Invalid triangle index.'); }
            const triangle = new Triangle (values[0], values[1], values[2]);
            TriangleKeys.forEach ((key, index) => { triangle[key] = values[index]; });
            mesh.AddTriangle (triangle);
        });
        item.lines.forEach ((line) => {
            if (!Array.isArray (line[0]) || line[0].length < 2 || line[0].some ((index) => !Number.isInteger (index) || index < 0 || index >= mesh.VertexCount ()) || !Number.isInteger (line[1]) || line[1] < 0 || line[1] >= model.MaterialCount ()) { throw new Error ('Invalid line reference.'); }
            mesh.AddLine (new Line (line[0]).SetMaterial (line[1]));
        });
        model.AddMesh (mesh);
    }
    const nodes = data.model.nodes.map ((node) => ReadNode (node, model.root, model.MeshCount ()));
    if (!CheckModel (model)) { throw new Error ('Session contains invalid geometry.'); }
    document.name = String (data.name || 'Untitled session'); document.model = model;
    const ids = new Set ();
    document.objects = data.objects.map ((data, index) => {
        const id = String (data.id);
        if (ids.has (id)) { throw new Error ('Repeated object id.'); } ids.add (id);
        const object = { id, name : String (data.name), source : String (data.source), visible : data.visible !== false, node : nodes[index], position : ReadVector (data.position, 3), rotation : ReadVector (data.rotation, 3), scale : ReadVector (data.scale, 3) };
        object.unit = Number.isInteger (data.unit) ? data.unit : model.unit;
        object.hiddenParts = Array.isArray (data.hiddenParts) ? data.hiddenParts.filter ((index) => Number.isInteger (index) && index >= 0) : [];
        object.castShadow = data.castShadow !== false;
        object.receiveShadow = data.receiveShadow !== false;
        object.userData = {}; object.packagingProfile = data.packagingProfile ? ValidatePackaging (data.packagingProfile) : null;
        object.keyframes = Array.isArray (data.keyframes) ? data.keyframes.filter ((item) => item && Number.isFinite (item.time) && item.time >= 0 && [item.position, item.rotation, item.scale].every ((value) => Array.isArray (value) && value.length === 3 && value.every (Number.isFinite))).slice (0, 1000).map ((item) => ({
            id : String (item.id || ''),
            time : item.time,
            interpolation : ['linear', 'smooth', 'step'].includes (item.interpolation) ? item.interpolation : 'smooth',
            ...(MotionEasings.includes (item.motionEasing) ? { motionEasing : item.motionEasing } : {}),
            position : [...item.position],
            rotation : [...item.rotation],
            scale : item.scale.map ((value) => Math.abs (value) < 1e-6 ? 1e-6 : value)
        })).sort ((a, b) => a.time - b.time) : [];
        object.visibilityKeys = ValidateVisibilityKeys (data.visibilityKeys || []);
        if (data.userData && typeof data.userData === 'object' && !Array.isArray (data.userData)) {
            for (const [key, value] of Object.entries (data.userData).slice (0, 100)) {
                const name = String (key).trim ().slice (0, 100);
                const authoring = ['_auto3dPrimaryProduct', '_auto3dStudio'].includes (name);
                const limit = authoring ? 262144 : 2000;
                if (authoring && new TextEncoder ().encode (String (value)).byteLength > limit) { throw new Error ('Model authoring definition is too large.'); }
                const text = String (value).slice (0, limit);
                if (name && !['__proto__', 'prototype', 'constructor'].includes (name)) { object.userData[name] = text; }
            }
        }
        if (object.userData._auto3dStudio !== undefined) { object.userData._auto3dStudio = JSON.stringify (ValidateStudioDefinition (JSON.parse (object.userData._auto3dStudio))); }
        if (data.studioMaterials !== undefined) { object.studioMaterials = Object.fromEntries (StudioPaletteEntries (data.studioMaterials, object.userData._auto3dStudio).map (([id, material]) => [id, ReadMaterial (material)])); }
        if (object.userData._auto3dMoldedPulp !== undefined) { object.userData._auto3dMoldedPulp = JSON.stringify (ValidatePulpDefinition (JSON.parse (object.userData._auto3dMoldedPulp))); }
        if (object.userData._auto3dPrimaryProduct !== undefined) { object.userData._auto3dPrimaryProduct = JSON.stringify (ValidateProductDefinition (JSON.parse (object.userData._auto3dPrimaryProduct))); }
        if (object.userData._auto3dFoldPreview !== undefined && (!object.userData._auto3dFefco || !object.userData._auto3dFoldPreview.trim () || !Number.isFinite (Number (object.userData._auto3dFoldPreview)) || Number (object.userData._auto3dFoldPreview) < 0 || Number (object.userData._auto3dFoldPreview) > 1)) { throw new Error ('Invalid visual fold position.'); }
        if (data.animationAsset) {
            object.animationAsset = { main : String (data.animationAsset.main), files : data.animationAsset.files.map ((file) => ({ name : String (file.name), buffer : DecodeBuffer (file.buffer) })) };
            object.playback = { clip : Number.isInteger (data.playback?.clip) ? data.playback.clip : 0, time : Number.isFinite (data.playback?.time) ? Math.max (0, data.playback.time) : 0, speed : Number.isFinite (data.playback?.speed) ? Math.max (0.1, Math.min (4, data.playback.speed)) : 1, playing : false, loop : data.playback?.loop !== false };
        }
        if (object.scale.some ((value) => Math.abs (value) < 1e-6)) { throw new Error ('An object has zero scale.'); }
        document.ApplyTransform (object);
        return object;
    });
    if (data.view?.timeline?.actions) { const actions = ValidateTimelineActions (data.view.timeline.actions); if (actions.some (action => !document.objects.some (object => object.id === action.objectId && object.userData._auto3dFefco))) { throw new Error ('Invalid action keyframe target.'); } }
    if (data.view?.timeline?.embeddedClips) { const clips = ValidateTimelineClips (data.view.timeline.embeddedClips); if (clips.some (clip => !document.objects.some (object => object.id === clip.objectId && object.animationAsset))) { throw new Error ('Invalid embedded clip target.'); } }
    return { document, view : data.view || {}, kind : data.kind === 'model' ? 'model' : 'session' };
}

export function CreateSessionArchive (data)
{
    return zipSync ({ 'session.json' : strToU8 (JSON.stringify (data)) }, { level : 6 });
}

export function OpenSessionArchive (buffer)
{
    if (buffer.byteLength > MaxArchiveBytes) { throw new Error ('Session is larger than 256 MB.'); }
    const files = unzipSync (new Uint8Array (buffer), { filter : (entry) => {
        if (entry.originalSize > MaxArchiveBytes) { throw new Error ('Expanded session is larger than 256 MB.'); }
        return entry.name === 'session.json';
    } });
    if (!files['session.json']) { throw new Error ('Session file is missing.'); }
    return ReadSession (JSON.parse (strFromU8 (files['session.json'])));
}


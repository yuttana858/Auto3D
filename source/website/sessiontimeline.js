import { ValidateTimelineActions } from './timelineactions.js';
import { ValidateTimelineClips, TimelineClipSample } from './timelineclips.js';
import { ValidateVisibilityKeys, VisibilityAt } from './visibilitytrack.js';
import { EaseMotion, MotionEasings } from '../../modules/packaging/src/easing.js';
import * as THREE from 'three';

function Clamp (value, min, max)
{
    return Math.min (max, Math.max (min, value));
}

function SmoothStep (value)
{
    const t = Clamp (value, 0, 1);
    return t * t * (3 - 2 * t);
}

function LerpArray (a, b, t)
{
    return a.map ((value, index) => THREE.MathUtils.lerp (value, b[index], t));
}

function CameraVector (value)
{
    return [value.x, value.y, value.z];
}

export function CaptureCameraState (viewer)
{
    const camera = viewer.GetCamera ();
    const eye = CameraVector (camera.eye);
    const center = CameraVector (camera.center);
    const up = CameraVector (camera.up);
    const eyeVector = new THREE.Vector3 (...eye);
    const centerVector = new THREE.Vector3 (...center);
    const upVector = new THREE.Vector3 (...up).normalize ();
    const offset = eyeVector.clone ().sub (centerVector);
    const distance = Math.max (offset.length (), 1e-9);
    const azimuth = THREE.MathUtils.radToDeg (Math.atan2 (offset.x, offset.z));
    const elevation = THREE.MathUtils.radToDeg (Math.asin (Clamp (offset.y / distance, -1, 1)));
    const orientation = new THREE.Quaternion ().setFromRotationMatrix (new THREE.Matrix4 ().lookAt (eyeVector, centerVector, upVector));
    const euler = new THREE.Euler ().setFromQuaternion (orientation, 'XYZ');
    return {
        eye,
        center,
        up,
        fov : Number.isFinite (camera.fov) ? camera.fov : 45,
        projectionMode : Number.isInteger (viewer.GetProjectionMode?.()) ? viewer.GetProjectionMode () : null,
        rotation : [euler.x, euler.y, euler.z].map (THREE.MathUtils.radToDeg),
        quaternion : orientation.toArray (),
        distance,
        azimuth,
        elevation
    };
}

export function ApplyCameraState (viewer, state)
{
    if (!state || !['eye', 'center', 'up'].every ((key) => Array.isArray (state[key]) && state[key].length === 3 && state[key].every (Number.isFinite))) { return; }
    if (Number.isInteger (state.projectionMode) && viewer.GetProjectionMode?.() !== state.projectionMode) { viewer.SetProjectionMode (state.projectionMode); }
    const camera = viewer.GetCamera ().Clone ();
    for (const [key, value] of [['eye', state.eye], ['center', state.center], ['up', state.up]]) {
        camera[key].x = value[0]; camera[key].y = value[1]; camera[key].z = value[2];
    }
    if (Number.isFinite (state.fov)) { camera.fov = state.fov; }
    viewer.SetCamera (camera);
}

function NormalizeInterpolation (value)
{
    return ['linear', 'smooth', 'step'].includes (value) ? value : 'smooth';
}

function NormalizeObjectKeyframe (item)
{
    if (!item || !Number.isFinite (item.time) || item.time < 0) { return null; }
    if (![item.position, item.rotation, item.scale].every ((value) => Array.isArray (value) && value.length === 3 && value.every (Number.isFinite))) { return null; }
    if (item.scale.some ((value) => Math.abs (value) < 1e-6)) { return null; }
    return {
        id : String (item.id || crypto.randomUUID ()),
        time : item.time,
        interpolation : NormalizeInterpolation (item.interpolation),
        ...(MotionEasings.includes (item.motionEasing) ? { motionEasing : item.motionEasing } : {}),
        position : [...item.position],
        rotation : [...item.rotation],
        scale : [...item.scale]
    };
}

function NormalizeCameraKeyframe (item)
{
    if (!item || !Number.isFinite (item.time) || item.time < 0) { return null; }
    if (!['eye', 'center', 'up'].every ((key) => Array.isArray (item[key]) && item[key].length === 3 && item[key].every (Number.isFinite))) { return null; }
    const result = {
        id : String (item.id || crypto.randomUUID ()),
        time : item.time,
        interpolation : NormalizeInterpolation (item.interpolation),
        eye : [...item.eye],
        center : [...item.center],
        up : [...item.up],
        fov : Number.isFinite (item.fov) ? item.fov : 45,
        projectionMode : Number.isInteger (item.projectionMode) ? item.projectionMode : null
    };
    const offset = new THREE.Vector3 (...result.eye).sub (new THREE.Vector3 (...result.center));
    result.distance = Math.max (offset.length (), 1e-9);
    result.azimuth = THREE.MathUtils.radToDeg (Math.atan2 (offset.x, offset.z));
    result.elevation = THREE.MathUtils.radToDeg (Math.asin (Clamp (offset.y / result.distance, -1, 1)));
    const orientation = new THREE.Quaternion ().setFromRotationMatrix (new THREE.Matrix4 ().lookAt (new THREE.Vector3 (...result.eye), new THREE.Vector3 (...result.center), new THREE.Vector3 (...result.up).normalize ()));
    const euler = new THREE.Euler ().setFromQuaternion (orientation, 'XYZ');
    result.rotation = [euler.x, euler.y, euler.z].map (THREE.MathUtils.radToDeg);
    result.quaternion = orientation.toArray ();
    return result;
}

function InterpolationFactor (mode, value, motionEasing)
{
    if (mode === 'step') { return 0; }
    if (mode === 'smooth' && MotionEasings.includes (motionEasing)) { return EaseMotion (value, motionEasing); }
    return mode === 'smooth' ? SmoothStep (value) : Clamp (value, 0, 1);
}

function NeighborPair (items, time)
{
    if (!items.length) { return null; }
    if (time <= items[0].time) { return [items[0], items[0], 0]; }
    const last = items[items.length - 1];
    if (time >= last.time) { return [last, last, 0]; }
    for (let index = 0; index < items.length - 1; index++) {
        const a = items[index]; const b = items[index + 1];
        if (time >= a.time && time <= b.time) {
            const span = Math.max (b.time - a.time, 1e-9);
            return [a, b, InterpolationFactor (a.interpolation, (time - a.time) / span, a.motionEasing)];
        }
    }
    return [last, last, 0];
}

export class SessionTimeline
{
    constructor (editor)
    {
        this.editor = editor;
        this.duration = 5;
        this.time = 0;
        this.rangeStart = 0; this.rangeEnd = 5;
        this.loop = false;
        this.foldAutoFit = true;
        this.interpolation = 'smooth';
        this.actions = []; this.embeddedClips = []; this.cameraKeyframes = []; this.objectKeyCache = new WeakMap ();
        this.playing = false;
        this.frame = null;
        this.onTime = null;
        this.onPlaybackChanged = null;
        // Additional views (the Animation panel) follow the playhead without replacing the Advance panel callbacks.
        this.listeners = new Set ();
    }

    Load (data)
    {
        this.Stop ();
        const source = data && typeof data === 'object' ? data : {};
        this.duration = Number.isFinite (source.duration) ? Clamp (source.duration, 0.1, 3600) : 5;
        this.time = Number.isFinite (source.time) ? Clamp (source.time, 0, this.duration) : 0;
        this.loop = source.loop === true;
        this.foldAutoFit = source.foldAutoFit !== false; this.actions = ValidateTimelineActions (source.actions || []); this.embeddedClips = ValidateTimelineClips (source.embeddedClips || []);
        this.interpolation = NormalizeInterpolation (source.interpolation);
        this.cameraKeyframes = Array.isArray (source.cameraKeyframes) ? source.cameraKeyframes.map (NormalizeCameraKeyframe).filter (Boolean).sort ((a, b) => a.time - b.time) : [];
        this.ExtendDurationForKeys ();
        const start = Number.isFinite (source.rangeStart) ? Clamp (source.rangeStart, 0, this.duration - 0.01) : 0;
        const end = Number.isFinite (source.rangeEnd) ? Clamp (source.rangeEnd, start + 0.01, this.duration) : this.duration;
        this.SetRange (start, end);
    }

    Serialize ()
    {
        return {
            version : 3,
            embeddedClips : this.embeddedClips.filter (action => this.editor.document.objects.some (object => object.id === action.objectId)).map (action => ({ ...action })),
            actions : this.actions.filter (action => this.editor.document.objects.some (object => object.id === action.objectId)).map (action => ({ ...action })),
            rangeStart : this.rangeStart, rangeEnd : this.rangeEnd,
            duration : this.duration,
            time : this.time,
            loop : this.loop,
            foldAutoFit : this.foldAutoFit,
            interpolation : this.interpolation,
            cameraKeyframes : this.cameraKeyframes.map ((item) => ({ ...item }))
        };
    }

    ExtendDurationForKeys ()
    {
        let maximum = this.cameraKeyframes.reduce ((value, item) => Math.max (value, item.time), 0);
        for (const object of this.editor.document.objects) {
            for (const keyframe of [...(object.keyframes || []), ...(object.visibilityKeys || [])]) { maximum = Math.max (maximum, keyframe.time || 0); }
        }
        maximum = Math.max (maximum, ...this.actions.filter (action => this.editor.document.objects.some (object => object.id === action.objectId)).map (action => action.time + action.duration));
        maximum = Math.max (maximum, ...this.embeddedClips.filter (action => this.editor.document.objects.some (object => object.id === action.objectId)).map (action => action.time + action.duration));
        this.duration = Math.max (this.duration, maximum, 0.1);
        this.time = Clamp (this.time, 0, this.duration);
    }

    NormalizeObjectKeyframes (object)
    {
        if (this.objectKeyCache.get (object) === object.keyframes && object.keyframes) { return object.keyframes; }
        object.keyframes = Array.isArray (object.keyframes) ? object.keyframes.map (NormalizeObjectKeyframe).filter (Boolean).sort ((a, b) => a.time - b.time) : [];
        this.objectKeyCache.set (object, object.keyframes);
        return object.keyframes;
    }

    VisibilityAt (object, time = this.time) { return VisibilityAt (object, time); }
    ApplyVisibility ()
    {
        let changed = false;
        for (const object of this.editor.document.objects) { if (object.threeObject) { const visible = VisibilityAt (object, this.time); changed ||= object.threeObject.visible !== visible; object.threeObject.visible = visible; } }
        if (changed) { this.editor.UpdateTransformControls?.(); }
    }
    SetVisibilityKeys (object, keys)
    {
        const editor = this.editor; if (editor.readOnly || editor.busy || !editor.website.auth?.user || editor.website.accountReady === false || !editor.document.objects.includes (object)) { throw new Error ('Choose an editable signed-in object.'); }
        const before = structuredClone (object.visibilityKeys || []), next = ValidateVisibilityKeys (keys); const oldDuration = this.duration, oldEnd = this.rangeEnd;
        const apply = (values, forward) => { object.visibilityKeys = structuredClone (values); this.duration = oldDuration; this.rangeEnd = oldEnd; this.ExtendDurationForKeys (); if (forward && oldEnd === oldDuration) { this.rangeEnd = this.duration; } this.Seek (this.time); editor.MarkDirty (); editor.AnimationUI (); };
        apply (next, true); editor.history.Push ({ undo : () => apply (before, false), redo : () => apply (next, true) }); return { objectId : object.id, visibilityKeys : structuredClone (next) };
    }
    SetVisibilityKey (object, time, visible)
    {
        if (!Number.isFinite (time) || time < 0 || time > 3600 || typeof visible !== 'boolean') { throw new Error ('Use a time from 0 to 3600 seconds and a visibility value.'); }
        const keys = (object.visibilityKeys || []).filter (key => key.time !== time); keys.push ({ id : crypto.randomUUID (), time, visible }); return this.SetVisibilityKeys (object, keys);
    }
    SetLifetime (object, start, end)
    {
        if (!Number.isFinite (start) || start < 0 || start > 3600 || (end !== null && (!Number.isFinite (end) || end <= start || end > 3600))) { throw new Error ('Use a start from 0 to 3600 and an end after the start.'); }
        const key = (time, visible) => ({ id : crypto.randomUUID (), time, visible });
        return this.SetVisibilityKeys (object, [...(start > 0 ? [key (0, false)] : []), key (start, true), ...(end === null ? [] : [key (end, false)])]);
    }
    ApplyEmbeddedClips ()
    {
        const groups = new Map (); for (const action of this.embeddedClips) { if (!groups.has (action.objectId)) { groups.set (action.objectId, []); } groups.get (action.objectId).push (action); }
        for (const object of this.editor.document.objects) {
            const player = object.player, actions = groups.get (object.id); if (!player || !actions) { continue; }
            const sample = TimelineClipSample (actions, object.id, this.time, player.clips); if (!sample || !player.clips[sample.clip]) { continue; }
            if (player.state.playing) { player.SetPlaying (false); }
            if (player.state.clip !== sample.clip) { player.Choose (sample.clip, sample.time, false); }
            if (sample.loop !== null) { player.action.setLoop (sample.loop ? THREE.LoopRepeat : THREE.LoopOnce, sample.loop ? Infinity : 1); player.action.clampWhenFinished = !sample.loop; } else { player.ApplyLoopMode (); }
            player.Seek (sample.time, false);
        }
    }
    AddEmbeddedClip ({ objectId = this.editor.selected?.id, clip, time = this.time, duration, speed = 1, loop = false } = {})
    {
        const editor = this.editor; if (editor.readOnly || editor.busy || this.playing || !editor.website.auth?.user || editor.website.accountReady === false) { throw new Error ('Pause playback and choose an editable signed-in timeline.'); }
        const object = editor.document.objects.find (item => item.id === objectId), player = object?.player;
        if (!player || !Number.isInteger (clip) || !player.clips[clip] || player.state.playing) { throw new Error ('Select an object with a paused embedded clip.'); }
        const before = this.embeddedClips, first = before.find (item => item.objectId === objectId), action = { id : crypto.randomUUID (), objectId, clip, time, duration, speed, loop, baseClip : first?.baseClip ?? player.state.clip, baseTime : first?.baseTime ?? player.state.time };
        const next = ValidateTimelineClips ([...before, action]); const oldDuration = this.duration, oldEnd = this.rangeEnd;
        const apply = (items, forward) => { this.embeddedClips = items; this.duration = oldDuration; this.rangeEnd = oldEnd; this.ExtendDurationForKeys (); if (forward && oldEnd === oldDuration) { this.rangeEnd = this.duration; } if (!items.some (item => item.objectId === objectId)) { editor.document.objects.find (item => item.id === objectId)?.player?.Choose (action.baseClip, action.baseTime, false); } this.Seek (this.time); editor.MarkDirty (); editor.AnimationUI (); };
        apply (next, true); editor.history.Push ({ undo : () => apply (before, false), redo : () => apply (next, true) }); return { action : { ...action } };
    }
    DeleteEmbeddedClip (id)
    {
        const editor = this.editor; if (editor.readOnly || editor.busy || this.playing || !editor.website.auth?.user || editor.website.accountReady === false) { throw new Error ('Pause playback before editing the timeline.'); }
        const before = this.embeddedClips, removed = before.find (item => item.id === id); if (!removed) { throw new Error ('Embedded clip action not found.'); } const next = before.filter (item => item.id !== id);
        const apply = items => { this.embeddedClips = items; const player = editor.document.objects.find (item => item.id === removed.objectId)?.player; if (player && !items.some (item => item.objectId === removed.objectId)) { player.Choose (removed.baseClip, removed.baseTime, false); } this.Seek (this.time); editor.MarkDirty (); editor.AnimationUI (); };
        apply (next); editor.history.Push ({ undo : () => apply (before), redo : () => apply (next) }); return { deleted : id };
    }
    async AddAction ({ objectId = this.editor.selected?.id, time = this.time, duration = 6, direction = 'toggle' } = {})
    {
        const editor = this.editor; if (editor.readOnly || editor.busy || !editor.website.auth?.user || editor.website.accountReady === false) { throw new Error ('Choose an editable signed-in timeline.'); }
        const object = editor.document.objects.find (item => item.id === objectId); if (!object?.userData?._auto3dFefco) { throw new Error ('Select a generated box for the action.'); }
        const before = this.actions; const action = { id : crypto.randomUUID (), objectId, type : 'foldUnfold', time, duration, direction }; const next = ValidateTimelineActions ([...before, action]);
        const owner = editor.website.auth.user.id; await editor.packaging.presentation.Prepare (object);
        if (editor.website.auth.user?.id !== owner || !editor.document.objects.includes (object) || editor.readOnly || editor.busy || editor.website.accountReady === false || this.actions !== before) { throw new Error ('The workspace changed while preparing the action.'); }
        const oldDuration = this.duration; const followedEnd = this.rangeEnd === oldDuration;
        const apply = actions => { this.actions = actions; this.ExtendDurationForKeys (); if (followedEnd) { this.rangeEnd = this.duration; } this.Seek (this.time); editor.AnimationUI (); };
        apply (next); editor.history.Push ({ undo : () => apply (before), redo : () => apply (next) }); editor.MarkDirty (); return { action : { ...action }, duration : this.duration };
    }
    DeleteAction (id)
    {
        const editor = this.editor; if (editor.readOnly || editor.busy || !editor.website.auth?.user || editor.website.accountReady === false) { throw new Error ('The timeline cannot be edited right now.'); }
        const before = this.actions; const next = before.filter (action => action.id !== id); if (next.length === before.length) { throw new Error ('Action keyframe not found.'); }
        const apply = actions => { this.actions = actions; editor.packaging?.presentation?.manual.clear (); this.Seek (this.time); editor.AnimationUI (); };
        apply (next); editor.history.Push ({ undo : () => apply (before), redo : () => apply (next) }); editor.MarkDirty (); return { deleted : id };
    }
    CaptureObject (object, record = true)
    {
        if (!object) { return null; }
        const keyframes = this.NormalizeObjectKeyframes (object);
        const before = record ? this.KeyframeState ([object]) : null;
        const keyframe = {
            id : crypto.randomUUID (),
            time : this.time,
            interpolation : this.interpolation,
            position : [...object.position],
            rotation : [...object.rotation],
            scale : [...object.scale]
        };
        const existing = keyframes.findIndex ((item) => Math.abs (item.time - this.time) < 1e-4);
        if (existing >= 0) { keyframe.id = keyframes[existing].id; keyframes[existing] = keyframe; }
        else { keyframes.push (keyframe); }
        keyframes.sort ((a, b) => a.time - b.time);
        this.ExtendDurationForKeys ();
        if (before) { this.RecordKeyframes (before, this.KeyframeState ([object])); }
        return keyframe;
    }

    CaptureScene ()
    {
        const objects = this.editor.document.objects;
        const before = this.KeyframeState (objects);
        const frames = objects.map (object => this.CaptureObject (object, false));
        this.RecordKeyframes (before, this.KeyframeState (objects));
        return frames;
    }

    EditSettings (action, keys)
    {
        const snapshot = () => Object.fromEntries (keys.map (key => [key, this[key]]));
        const before = snapshot ();
        const result = action ();
        this.RecordSettings (before, snapshot ());
        return result;
    }

    RecordSettings (before, after)
    {
        if (JSON.stringify (before) === JSON.stringify (after)) { return; }
        const apply = values => {
            Object.assign (this, values);
            this.Seek (this.time);
            this.editor.AnimationUI?.();
        };
        this.editor.history?.Push ({ undo : () => apply (before), redo : () => apply (after) });
    }

    KeyframeState (objects, camera = false)
    {
        return {
            duration : this.duration, rangeEnd : this.rangeEnd,
            objects : objects.map (object => [object.id, structuredClone (object.keyframes || [])]),
            camera : camera ? structuredClone (this.cameraKeyframes) : null
        };
    }

    RecordKeyframes (before, after)
    {
        if (JSON.stringify (before) === JSON.stringify (after)) { return; }
        const apply = state => {
            this.duration = state.duration;
            this.rangeEnd = state.rangeEnd;
            for (const [id, keys] of state.objects) {
                const object = this.editor.document.objects.find (item => item.id === id);
                if (object) { object.keyframes = structuredClone (keys); }
            }
            if (state.camera) { this.cameraKeyframes = structuredClone (state.camera); }
            this.Seek (this.time);
            this.editor.AnimationUI?.();
        };
        this.editor.history?.Push ({ undo : () => apply (before), redo : () => apply (after) });
    }

    SetRange (start, end)
    {
        if (![start, end].every (Number.isFinite) || start < 0 || end > this.duration || end - start < 0.01 - 1e-9) { throw new Error ('Animation range must fit the duration and end after its beginning.'); }
        this.rangeStart = start; this.rangeEnd = end;
        return { start, end };
    }

    CaptureCamera ()
    {
        const before = this.KeyframeState ([], true);
        const keyframe = { id : crypto.randomUUID (), time : this.time, interpolation : this.interpolation, ...CaptureCameraState (this.editor.website.viewer) };
        const existing = this.cameraKeyframes.findIndex ((item) => Math.abs (item.time - this.time) < 1e-4);
        if (existing >= 0) { keyframe.id = this.cameraKeyframes[existing].id; this.cameraKeyframes[existing] = keyframe; }
        else { this.cameraKeyframes.push (keyframe); }
        this.cameraKeyframes.sort ((a, b) => a.time - b.time);
        this.ExtendDurationForKeys ();
        this.RecordKeyframes (before, this.KeyframeState ([], true));
        return keyframe;
    }

    DeleteKeyframe (type, id, object = null)
    {
        const camera = type === 'camera';
        const objects = !camera && object ? [object] : [];
        const before = this.KeyframeState (objects, camera);
        if (camera) { this.cameraKeyframes = this.cameraKeyframes.filter (item => item.id !== id); }
        else if (object) { object.keyframes = this.NormalizeObjectKeyframes (object).filter (item => item.id !== id); }
        this.RecordKeyframes (before, this.KeyframeState (objects, camera));
    }

    ObjectStateAt (object, time)
    {
        const pair = NeighborPair (this.NormalizeObjectKeyframes (object), time);
        if (!pair) { return null; }
        const [a, b, t] = pair;
        if (a === b) { return { position : [...a.position], rotation : [...a.rotation], scale : [...a.scale] }; }
        const qa = new THREE.Quaternion ().setFromEuler (new THREE.Euler (...a.rotation.map (THREE.MathUtils.degToRad), 'XYZ'));
        const qb = new THREE.Quaternion ().setFromEuler (new THREE.Euler (...b.rotation.map (THREE.MathUtils.degToRad), 'XYZ'));
        qa.slerp (qb, t);
        const euler = new THREE.Euler ().setFromQuaternion (qa, 'XYZ');
        return {
            position : LerpArray (a.position, b.position, t),
            rotation : [euler.x, euler.y, euler.z].map (THREE.MathUtils.radToDeg),
            scale : LerpArray (a.scale, b.scale, t)
        };
    }

    CameraStateAt (time)
    {
        const pair = NeighborPair (this.cameraKeyframes, time);
        if (!pair) { return null; }
        const [a, b, t] = pair;
        if (a === b) { return { ...a, eye : [...a.eye], center : [...a.center], up : [...a.up] }; }
        const up = new THREE.Vector3 (...a.up).lerp (new THREE.Vector3 (...b.up), t).normalize ();
        return {
            eye : LerpArray (a.eye, b.eye, t),
            center : LerpArray (a.center, b.center, t),
            up : up.toArray (),
            fov : THREE.MathUtils.lerp (a.fov, b.fov, t),
            projectionMode : t < 0.5 ? a.projectionMode : b.projectionMode
        };
    }

    // framing: apply automatic fold camera framing (playback does; manual scrubbing does not). Video export steps the
    // timeline forward frame by frame with framing on and render off, so frames match what playback shows.
    Seek (time, render = true, framing = render && this.playing)
    {
        this.time = Clamp (Number.isFinite (time) ? time : 0, 0, this.duration);
        for (const object of this.editor.document.objects) {
            const state = this.ObjectStateAt (object, this.time);
            if (!state) { continue; }
            object.position = state.position; object.rotation = state.rotation; object.scale = state.scale;
            this.editor.document.ApplyTransform (object);
            if (object.threeObject) {
                object.threeObject.position.fromArray (state.position);
                object.threeObject.rotation.set (...state.rotation.map (THREE.MathUtils.degToRad));
                object.threeObject.scale.fromArray (state.scale);
                object.threeObject.updateMatrixWorld (true);
            }
        }
        const camera = this.CameraStateAt (this.time);
        if (camera) { ApplyCameraState (this.editor.website.viewer, camera); }
        this.ApplyEmbeddedClips ();
        this.ApplyVisibility ();
        // Manual timeline seeking is used for close inspection. Automatic
        // fold framing runs only during playback; explicit camera keyframes
        // above remain authoritative for authored camera animation.
        if (!this.playing) { this.editor.website.viewer?.navigation?.StopCameraMovement?.(); }
        this.editor.packaging?.presentation?.Apply (this.time, framing);
        if (render) {
            this.editor.SyncInputs ();
            if (!this.playing) { this.editor.website.viewer.UpdateGroundGrid (); this.editor.website.sceneEffects?.Refresh (); }
            this.editor.website.viewer.Render ();
        }
        this.onTime?.(this.time); this.listeners.forEach (listener => listener ('time', this.time));
    }

    Subscribe (listener) { this.listeners.add (listener); return () => this.listeners.delete (listener); }

    SetDuration (duration)
    {
        const followedEnd = this.rangeEnd === this.duration;
        this.duration = Clamp (Number (duration) || 5, 0.1, 3600);
        this.ExtendDurationForKeys ();
        this.rangeStart = Math.min (this.rangeStart, this.duration - 0.01);
        this.rangeEnd = followedEnd ? this.duration : Clamp (this.rangeEnd, this.rangeStart + 0.01, this.duration);
        this.Seek (Math.min (this.time, this.duration));
    }

    Toggle ()
    {
        if (this.playing) { this.Stop (); return; }
        if (this.time < this.rangeStart || this.time >= this.rangeEnd) { this.Seek (this.rangeStart); }
        this.playing = true;
        this.previous = performance.now ();
        this.onPlaybackChanged?.(true); this.listeners.forEach (listener => listener ('playing', true));
        const tick = (now) => {
            this.frame = null;
            if (!this.playing) { return; }
            const delta = Math.max (0, Math.min ((now - this.previous) / 1000, 0.1)); this.previous = now;
            let next = this.time + delta;
            if (next >= this.rangeEnd) {
                if (this.loop) { next = this.rangeStart + (next - this.rangeStart) % (this.rangeEnd - this.rangeStart); }
                else { this.Seek (this.rangeEnd); this.Stop (); return; }
            }
            this.Seek (next);
            this.frame = requestAnimationFrame (tick);
        };
        this.frame = requestAnimationFrame (tick);
    }

    Stop ()
    {
        if (this.frame) { cancelAnimationFrame (this.frame); }
        this.frame = null;
        const changed = this.playing;
        this.playing = false;
        if (changed) { this.onPlaybackChanged?.(false); this.listeners.forEach (listener => listener ('playing', false)); }
    }

    Reset ()
    {
        this.Stop ();
        this.Seek (this.rangeStart);
    }
}

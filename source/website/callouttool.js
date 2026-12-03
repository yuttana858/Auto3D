import * as THREE from 'three';
import { WorkspaceDialog } from './modellibrary.js';
import { IntersectionMode } from '../engine/viewer/viewermodel.js';
import { ObjectMatrix } from './dimensioncore.js';
import { ValidateCallouts, CalloutLabel, ReviewCallouts, ReplaceReviewCallouts } from './calloutcore.js';

const ns = 'http://www.w3.org/2000/svg';
function Svg (tag, attrs, parent) { const node = document.createElementNS (ns, tag); for (const [key, value] of Object.entries (attrs)) { node.setAttribute (key, String (value)); } parent?.appendChild (node); return node; }
const Colors = { warning : '#e0a100', note : '#3d8fd6', user : '#f4f4f4' };
function Color (c) { return c.source === 'user' && c.severity === 'note' ? Colors.user : Colors[c.severity]; }

// Callout tool and Callouts layer. Click the model to pin a note; review checks place warning arrows automatically.
// Drag a label to move it; delete or hide callouts from the Callouts layer under Layers.
export class CalloutTool
{
    constructor (website)
    {
        this.website = website; this.active = false; this.drag = null;
        this.canvas = website.viewer.GetCanvas (); this.host = this.canvas.parentElement;
        if (getComputedStyle (this.host).position === 'static') { this.host.style.position = 'relative'; }
        this.svg = Svg ('svg', { class : 'dimension_overlay callout_overlay', 'aria-label' : 'Model callouts' }, this.host);
        this.layer = document.createElement ('details'); this.layer.className = 'dimension_layer callout_layer';
        const summary = document.createElement ('summary'); this.layer.appendChild (summary);
        this.layerTitle = document.createElement ('span'); summary.appendChild (this.layerTitle);
        this.eye = document.createElement ('button'); this.eye.type = 'button'; summary.appendChild (this.eye);
        this.eye.addEventListener ('click', event => { event.preventDefault (); event.stopPropagation (); this.Run (() => this.LayerVisible (!this.Visible ())); });
        this.list = document.createElement ('div'); this.list.className = 'dimension_layer_list'; this.layer.appendChild (this.list);
        website.navigator.meshesPanel.calloutsLayerDiv.appendChild (this.layer);
        this.layer.addEventListener ('toggle', () => website.navigator.meshesPanel.Resize ());
        this.host.addEventListener ('pointerdown', event => this.Down (event), true);
        this.host.addEventListener ('pointermove', event => this.Move (event), true);
        this.host.addEventListener ('pointerup', event => this.Up (event), true);
        this.host.addEventListener ('pointercancel', () => this.Cancel (), true);
        this.host.addEventListener ('lostpointercapture', () => this.Cancel (), true);
        document.addEventListener ('keydown', event => { if (event.key === 'Escape' && this.active) { this.SetActive (false); } });
        window.addEventListener ('blur', () => this.Cancel ());
        this.Draw (website.viewer.camera);
    }
    Doc () { return this.website.sessionEditor.document; }
    Visible () { return this.Doc ().calloutsVisible !== false; }
    Editable () { const e = this.website.sessionEditor; if (!this.website.auth?.user || this.website.accountReady === false || e.readOnly || e.busy) { throw new Error ('Sign in to an editable, idle session to edit callouts.'); } }
    Run (action) { try { const result = action (); if (result?.catch) { result.catch (error => this.website.sessionEditor.Status (error.message)); } return result; } catch (error) { this.website.sessionEditor.Status (error.message); } }
    SetActive (active)
    {
        if (typeof active !== 'boolean') { throw new Error ('Set active to true or false.'); }
        if (active) { this.Editable (); this.website.sessionEditor.SetMode ('select'); this.website.sessionEditor.controls.detach (); this.website.measureTool.SetActive (false); }
        const wasActive = this.active; this.Cancel (); this.active = active;
        if (active && !wasActive) { this.previousCursor = this.canvas.style.cursor; this.canvas.style.cursor = 'crosshair'; } else if (!active && wasActive) { this.canvas.style.cursor = this.previousCursor || ''; }
        this.website.sessionEditor.buttons.get ('callout')?.setAttribute ('aria-pressed', String (active));
        this.website.sessionEditor.Status (active ? 'Callouts: click the model to pin a note. Drag a label to move it. Escape closes the tool.' : 'Callout tool closed.');
        this.Draw (this.website.viewer.camera); return { active };
    }
    Inspect ()
    {
        const doc = this.Doc ();
        return { active : this.active, layerVisible : this.Visible (), callouts : (doc.callouts || []).map (c => ({ ...c, attached : doc.objects.some (o => o.id === c.objectId) })) };
    }
    // One undoable change of the whole callout list.
    Change (next, reveal = false)
    {
        this.Editable (); const editor = this.website.sessionEditor, target = this.Doc (), before = target.callouts || [], beforeVisible = target.calloutsVisible !== false, after = ValidateCallouts (next);
        const apply = (data, visible) => { if (this.Doc () !== target) { throw new Error ('Callouts belong to another session.'); } target.calloutsVisible = visible; target.callouts = data.map (c => structuredClone (c)); this.Draw (this.website.viewer.camera); };
        apply (after, reveal || beforeVisible); editor.history.Push ({ undo : () => apply (before, beforeVisible), redo : () => apply (after, reveal || beforeVisible) }); editor.RefreshButtons (); return this.Inspect ();
    }
    Add ({ objectId, point, text, severity = 'note', offset = [36, -48] })
    {
        this.Editable (); const object = this.Doc ().objects.find (o => o.id === objectId); if (!object) { throw new Error ('Object not found.'); }
        const record = ValidateCallouts ([{ id : crypto.randomUUID (), objectId, point, text : String (text ?? '').trim (), severity, source : 'user', visible : true, offset }])[0];
        const result = this.Change ([...(this.Doc ().callouts || []), record], true); this.website.sessionEditor.Status ('Callout added' + (this.active ? ' · click again or press Escape.' : '.')); return { ...result, id : record.id };
    }
    Find (id) { const c = (this.Doc ().callouts || []).find (item => item.id === id); if (!c) { throw new Error ('Callout not found.'); } return c; }
    Update (id, patch) { this.Find (id); return this.Change (this.Doc ().callouts.map (c => c.id === id ? { ...c, ...patch } : c)); }
    Remove (id) { this.Find (id); return this.Change (this.Doc ().callouts.filter (c => c.id !== id)); }
    LayerVisible (visible)
    {
        this.Editable (); if (typeof visible !== 'boolean') { throw new Error ('Set visible to true or false.'); }
        const target = this.Doc (), before = this.Visible (), apply = value => { if (this.Doc () !== target) { throw new Error ('Callouts belong to another session.'); } target.calloutsVisible = value; this.Draw (this.website.viewer.camera); };
        if (visible !== before) { apply (visible); this.website.sessionEditor.history.Push ({ undo : () => apply (before), redo : () => apply (visible) }); this.website.sessionEditor.RefreshButtons (); } return this.Inspect ();
    }
    // Review callouts for one object, computed from located checks; the caller folds the change into its own Undo step.
    ReviewList (objectId, checks, factor) { return ReplaceReviewCallouts (this.Doc ().callouts, objectId, factor ? ReviewCallouts (objectId, checks, factor) : []); }
    TextDialog (title, value, done)
    {
        const dialog = WorkspaceDialog (title), label = document.createElement ('label'), input = document.createElement ('input'), severity = document.createElement ('select'), status = document.createElement ('p'), apply = document.createElement ('button');
        label.textContent = 'Text'; input.type = 'text'; input.maxLength = 200; input.value = value.text || ''; input.setAttribute ('aria-label', 'Callout text'); label.appendChild (input);
        for (const s of ['note', 'warning']) { const option = document.createElement ('option'); option.value = s; option.textContent = s === 'note' ? 'Note' : 'Warning'; severity.appendChild (option); }
        severity.value = value.severity || 'note'; severity.setAttribute ('aria-label', 'Callout severity');
        apply.type = 'button'; apply.textContent = 'Apply'; dialog.append (label, severity, status, apply);
        const submit = () => { try { done ({ text : input.value.trim (), severity : severity.value }); dialog.close (); } catch (error) { status.textContent = error.message; } };
        apply.onclick = submit; input.addEventListener ('keydown', event => { if (event.key === 'Enter') { event.preventDefault (); submit (); } });
        input.focus (); input.select (); return dialog;
    }
    EditDialog (id)
    {
        this.Editable (); const c = this.Find (id), doc = this.Doc ();
        this.TextDialog ('Edit callout', c, ({ text, severity }) => { if (this.Doc () !== doc) { throw new Error ('The session changed.'); } this.Update (id, { text, severity }); }); return { opened : true };
    }
    Pick (x, y)
    {
        const rect = this.canvas.getBoundingClientRect (), viewer = this.website.viewer, size = viewer.GetCanvasSize ();
        const hit = viewer.GetMeshIntersectionUnderMouse (IntersectionMode.MeshOnly, { x : x / rect.width * size.width, y : y / rect.height * size.height });
        const object = hit?.object?.userData?.originalMeshInstance ? this.Doc ().Owner (hit.object.userData.originalMeshInstance) : null;
        if (!object || object.visible === false) { return null; }
        return { objectId : object.id, point : hit.point.clone ().applyMatrix4 (ObjectMatrix (object).invert ()).toArray () };
    }
    Screen (c, camera, rect)
    {
        const object = this.Doc ().objects.find (o => o.id === c.objectId); if (!object || object.visible === false || !object.node) { return null; }
        const p = new THREE.Vector3 (...c.point).applyMatrix4 (ObjectMatrix (object)).project (camera);
        if (p.z > 1 || p.z < -1) { return null; }
        return new THREE.Vector2 ((p.x + 1) / 2 * rect.width, (1 - p.y) / 2 * rect.height);
    }
    Down (event)
    {
        if (event.button !== 0 || this.drag) { return; }
        const id = event.target.closest?.('[data-callout-id]')?.dataset.calloutId;
        if (!id && !this.active) { return; }
        this.Run (() => {
            this.Editable (); const rect = this.canvas.getBoundingClientRect (), x = event.clientX - rect.left, y = event.clientY - rect.top;
            if (id) {
                const c = this.Find (id); event.preventDefault (); event.stopImmediatePropagation (); this.website.viewer.navigation.clickDetector.Cancel ();
                this.drag = { id, start : [x, y], offset : [...c.offset], moved : false, pointer : event.pointerId, document : this.Doc () }; this.host.setPointerCapture (event.pointerId); return;
            }
            const picked = this.Pick (x, y); if (!picked) { this.website.sessionEditor.Status ('Click a visible object to pin a callout.'); return; }
            event.preventDefault (); event.stopImmediatePropagation (); this.website.viewer.navigation.clickDetector.Cancel ();
            const doc = this.Doc ();
            this.TextDialog ('Add callout', { text : '', severity : 'note' }, ({ text, severity }) => { if (this.Doc () !== doc) { throw new Error ('The session changed.'); } this.Add ({ ...picked, text, severity }); });
        });
    }
    Move (event)
    {
        if (!this.drag || event.pointerId !== this.drag.pointer) { return; } event.preventDefault (); event.stopImmediatePropagation ();
        const rect = this.canvas.getBoundingClientRect (), x = event.clientX - rect.left, y = event.clientY - rect.top, c = this.Doc ().callouts?.find (item => item.id === this.drag.id); if (!c) { this.Cancel (); return; }
        const dx = x - this.drag.start[0], dy = y - this.drag.start[1]; if (Math.hypot (dx, dy) > 3) { this.drag.moved = true; }
        this.drag.preview = [c.offset[0] + dx, c.offset[1] + dy].map (v => Math.max (-2000, Math.min (2000, Math.round (v)))); this.Draw (this.website.viewer.camera);
    }
    Up (event)
    {
        if (!this.drag || event.pointerId !== this.drag.pointer) { return; } this.Move (event); const drag = this.drag; this.Cancel ();
        if (!drag?.moved || !drag.preview || drag.document !== this.Doc ()) { return; }
        this.Run (() => this.Update (drag.id, { offset : drag.preview }));
    }
    Cancel () { const drag = this.drag; this.drag = null; if (drag && this.host.hasPointerCapture?.(drag.pointer)) { this.host.releasePointerCapture (drag.pointer); } if (drag) { this.Draw (this.website.viewer.camera); } }
    DrawLayer (doc, records)
    {
        const editor = this.website.sessionEditor, attached = records.filter (c => doc.objects.some (o => o.id === c.objectId));
        const signature = JSON.stringify ([attached, doc.calloutsVisible, editor.readOnly, editor.busy]); if (signature === this.layerSignature) { return; } this.layerSignature = signature;
        this.layer.hidden = attached.length === 0; this.layerTitle.textContent = 'Callouts (' + attached.length + ')';
        this.eye.textContent = this.Visible () ? '◉' : '○'; this.eye.setAttribute ('aria-label', (this.Visible () ? 'Hide' : 'Show') + ' Callouts layer'); this.eye.setAttribute ('aria-pressed', String (this.Visible ())); this.eye.disabled = editor.readOnly || editor.busy; this.list.replaceChildren ();
        for (const c of attached) {
            const row = document.createElement ('div'), show = document.createElement ('button'), label = document.createElement ('button'), remove = document.createElement ('button');
            row.className = 'dimension_layer_item callout_layer_item'; row.dataset.severity = c.severity;
            show.type = 'button'; show.textContent = c.visible ? '◉' : '○'; show.setAttribute ('aria-label', (c.visible ? 'Hide' : 'Show') + ' callout ' + c.id); show.disabled = this.eye.disabled; show.addEventListener ('click', () => this.Run (() => this.Update (c.id, { visible : !c.visible })));
            label.type = 'button'; label.className = 'callout_layer_text'; label.textContent = (c.severity === 'warning' ? '⚠ ' : '') + CalloutLabel (c, 40); label.title = c.text + (c.source === 'review' ? ' · from the design review, replaced when the part is rebuilt' : '') + ' · click to edit'; label.disabled = this.eye.disabled; label.addEventListener ('click', () => this.Run (() => this.EditDialog (c.id)));
            remove.type = 'button'; remove.textContent = '×'; remove.setAttribute ('aria-label', 'Delete callout ' + c.id); remove.disabled = this.eye.disabled; remove.addEventListener ('click', () => this.Run (() => this.Remove (c.id)));
            row.append (show, label, remove); this.list.appendChild (row);
        }
        this.website.navigator.meshesPanel.Resize ();
    }
    Draw (camera)
    {
        if (!this.svg || !camera) { return; }
        const doc = this.Doc (), records = doc.callouts || [], rect = this.canvas.getBoundingClientRect ();
        this.DrawLayer (doc, records);
        this.svg.style.left = this.canvas.offsetLeft + 'px'; this.svg.style.top = this.canvas.offsetTop + 'px'; this.svg.setAttribute ('width', rect.width); this.svg.setAttribute ('height', rect.height);
        const shown = !this.Visible () || this.website.sessionEditor.busy ? [] : records.filter (c => c.visible);
        // Repeated review points of one check show the full label once and the check id on the rest.
        const labelled = new Set ();
        const items = shown.map (c => { const at = this.Screen (c, camera, rect); if (!at) { return null; } const offset = this.drag?.id === c.id && this.drag.preview ? this.drag.preview : c.offset; const key = c.checkId && c.objectId + ' ' + c.checkId, repeat = key && labelled.has (key); if (key) { labelled.add (key); } return { c, at, box : at.clone ().add (new THREE.Vector2 (...offset)), label : repeat ? c.checkId : CalloutLabel (c) }; }).filter (Boolean);
        const signature = JSON.stringify ([this.active, items.map (i => [i.c.id, i.c.severity, i.label, Math.round (i.at.x), Math.round (i.at.y), Math.round (i.box.x), Math.round (i.box.y)])]); if (signature === this.signature) { return; } this.signature = signature; this.svg.replaceChildren ();
        for (const { c, at, box : anchor, label } of items) {
            const g = Svg ('g', { 'data-callout-id' : c.id, class : 'callout_' + c.severity }, this.svg), title = Svg ('title', {}, g); title.textContent = c.text;
            // Measure the label first (rendered width when available), then place the box beside its anchor inside the view.
            const text = Svg ('text', { fill : '#fff', 'font-size' : 12, 'font-family' : 'sans-serif' }), color = Color (c); text.textContent = (c.severity === 'warning' ? '⚠ ' : '') + label; text.style.pointerEvents = 'none';
            this.svg.appendChild (text); const measured = text.getComputedTextLength?.() || 0; text.remove ();
            const width = Math.min (440, Math.ceil (measured || text.textContent.length * 7) + 18), height = 22;
            const left = Math.max (2, Math.min (rect.width - width - 2, anchor.x - (anchor.x < at.x ? width : 0))), top = Math.max (2, Math.min (rect.height - height - 2, anchor.y - height / 2));
            const edge = new THREE.Vector2 (Math.max (left, Math.min (left + width, anchor.x)), top + height / 2), direction = at.clone ().sub (edge), length = direction.length ();
            if (length > 8) {
                direction.divideScalar (length); const normal = new THREE.Vector2 (-direction.y, direction.x), tip = at.clone ().addScaledVector (direction, -2), base = tip.clone ().addScaledVector (direction, -11);
                const line = `M${edge.x},${edge.y} L${base.x},${base.y}`, head = `M${tip.x},${tip.y} L${base.x + normal.x * 5},${base.y + normal.y * 5} L${base.x - normal.x * 5},${base.y - normal.y * 5} Z`;
                Svg ('path', { d : line, stroke : '#111', 'stroke-width' : 4, fill : 'none', 'stroke-linecap' : 'round' }, g); Svg ('path', { d : line, stroke : color, 'stroke-width' : 2, fill : 'none' }, g);
                Svg ('path', { d : head, fill : color, stroke : '#111', 'stroke-width' : 1 }, g);
            } else { Svg ('circle', { cx : at.x, cy : at.y, r : 4, fill : color, stroke : '#111' }, g); }
            const rectNode = Svg ('rect', { x : left, y : top, width, height, rx : 4, fill : '#111', stroke : color, 'stroke-width' : 1.5 }, g);
            text.setAttribute ('x', left + 9); text.setAttribute ('y', top + 15); g.appendChild (text);
            if (!this.website.sessionEditor.readOnly) { rectNode.style.pointerEvents = 'all'; rectNode.style.cursor = 'grab'; rectNode.addEventListener ('dblclick', event => { event.preventDefault (); event.stopPropagation (); this.Run (() => this.EditDialog (c.id)); }); }
        }
    }
}

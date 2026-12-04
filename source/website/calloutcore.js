// Callouts: arrow notes anchored to a point on an object. The point is stored in the object's own coordinates (model
// units), so a callout follows the object when it moves. The label box sits a fixed screen offset from the anchor.
// Review callouts (source 'review') are written by a module's design review and replaced on every rebuild; user
// callouts are only changed by the user.

export const CalloutSeverities = ['note', 'warning'];
export const CalloutSources = ['user', 'review'];
const Keys = ['id', 'objectId', 'point', 'text', 'severity', 'source', 'checkId', 'visible', 'offset'];

export function ValidateCallouts (input = [])
{
    if (!Array.isArray (input) || input.length > 500) { throw new Error ('A session supports up to 500 callouts.'); }
    const ids = new Set ();
    return input.map (c => {
        if (!c || typeof c !== 'object' || Object.keys (c).some (k => !Keys.includes (k))) { throw new Error ('Invalid callout fields.'); }
        if (typeof c.id !== 'string' || !c.id || c.id.length > 100 || ids.has (c.id)) { throw new Error ('Invalid or duplicate callout id.'); }
        if (typeof c.objectId !== 'string' || !c.objectId || c.objectId.length > 100) { throw new Error ('Invalid callout object.'); }
        if (!Array.isArray (c.point) || c.point.length !== 3 || c.point.some (v => !Number.isFinite (v) || Math.abs (v) > 1e9)) { throw new Error ('Invalid callout point.'); }
        if (typeof c.text !== 'string' || !c.text.trim () || c.text.length > 200) { throw new Error ('Callout text must be 1 to 200 characters.'); }
        if (!CalloutSeverities.includes (c.severity)) { throw new Error ('Callout severity must be note or warning.'); }
        if (!CalloutSources.includes (c.source)) { throw new Error ('Callout source must be user or review.'); }
        if (c.checkId !== undefined && (typeof c.checkId !== 'string' || !c.checkId || c.checkId.length > 40)) { throw new Error ('Invalid callout check id.'); }
        if (typeof c.visible !== 'boolean') { throw new Error ('Callout visible must be true or false.'); }
        if (!Array.isArray (c.offset) || c.offset.length !== 2 || c.offset.some (v => !Number.isFinite (v) || Math.abs (v) > 2000)) { throw new Error ('Invalid callout offset.'); }
        ids.add (c.id);
        return { id : c.id, objectId : c.objectId, point : c.point.map (v => v || 0), text : c.text, severity : c.severity, source : c.source, ...(c.checkId ? { checkId : c.checkId } : {}), visible : c.visible, offset : [...c.offset] };
    });
}

// Short label for the arrow box: the check id and the first clause of the message.
export function CalloutLabel (callout, max = 56)
{
    const text = callout.text.replace (/\s+/g, ' ').trim ();
    return text.length > max ? text.slice (0, max - 1).replace (/[\s,;:·-]+\S*$/, '') + '…' : text;
}

// Review callouts for one object from located design checks. `at` points are in mm in the object's frame; factor is
// mm per model unit. Offsets fan out so neighbouring arrows do not overlap.
export function ReviewCallouts (objectId, checks, factor, makeId = () => crypto.randomUUID ())
{
    const out = [];
    for (const check of checks || []) {
        if (!Array.isArray (check.at) || !check.at.length || !CalloutSeverities.includes (check.severity)) { continue; }
        const first = String (check.message || '').split (/(?<=[.:])\s/)[0].replace (/:$/, '');
        const text = (check.id + ' · ' + first).slice (0, 200);
        for (const at of check.at) {
            if (out.length >= 100) { return out; }
            const n = out.length, side = n % 2 ? -1 : 1;
            out.push ({ id : makeId (), objectId, point : at.map (v => v / factor), text, severity : check.severity, source : 'review', checkId : check.id, visible : true, offset : [side * (40 + (n % 3) * 14), -52 - (n % 4) * 16] });
        }
    }
    return ValidateCallouts (out);
}

// Replaces the review callouts of one object, keeping user callouts and other objects' callouts.
export function ReplaceReviewCallouts (callouts, objectId, review)
{
    return [...(callouts || []).filter (c => !(c.source === 'review' && c.objectId === objectId)), ...review].slice (0, 500);
}

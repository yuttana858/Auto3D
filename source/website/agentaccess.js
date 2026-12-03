import { WorkspaceDialog } from './modellibrary.js';
import { ConnectionPolicy, ConnectionScopes, ReadTools } from '../../mcp/common.js';

const WindowCodePattern = /^(?:[A-HJ-NP-Z2-9]{4}-){3}[A-HJ-NP-Z2-9]{4}$/;

const TabCommands = /^session\.tabs\.(?:new|switch|close)$/;
const ResultLimit = 65536, CaptureLimit = 2050000;
function Coded (code, message) { return Object.assign (new Error (message), { agentCode : code }); }
// Map a failure to the bridge's structured result without disclosing stack traces.
export function AgentFailure (error)
{
    const message = String (error?.message || 'The command failed.').slice (0, 300);
    if (error?.agentCode) { return { code : error.agentCode, message }; }
    if (/^(?:arguments\b|Unknown argument)/.test (message)) { return { code : 'invalid_arguments', message }; }
    if (/^Unknown command/.test (message)) { return { code : 'unknown_command', message }; }
    if (/read-only/i.test (message)) { return { code : 'permission_required', message }; }
    return { code : 'command_failed', message };
}
// Large inspect results are shortened by trimming their largest list, never silently dropped.
export function FitResult (payload, limit)
{
    if (JSON.stringify (payload).length <= limit) { return payload; }
    const copy = structuredClone (payload);
    const arrays = [];
    const visit = (value, path, depth) => {
        if (!value || typeof value !== 'object' || depth > 4) { return; }
        if (Array.isArray (value)) { arrays.push ({ value, path }); value.forEach ((item, index) => visit (item, path + '[' + index + ']', depth + 1)); return; }
        for (const [key, item] of Object.entries (value)) { visit (item, path ? path + '.' + key : key, depth + 1); }
    };
    visit (copy.result, '', 0);
    arrays.sort ((left, right) => JSON.stringify (right.value).length - JSON.stringify (left.value).length);
    const largest = arrays[0];
    if (!largest) { throw Coded ('result_too_large', 'The result exceeds the transfer limit and cannot be shortened.'); }
    const total = largest.value.length;
    let keep = total;
    while (keep > 0) {
        keep = Math.floor (keep / 2); largest.value.length = keep;
        copy.truncated = { path : largest.path || '(root)', returned : keep, total, note : 'Result shortened to fit the transfer limit. Use a narrower inspect command or an ID filter for the remaining items.' };
        if (JSON.stringify (copy).length <= limit) { return copy; }
    }
    throw Coded ('result_too_large', 'The result exceeds the transfer limit even after shortening.');
}

export function AgentAccessFor (website)
{
    if (!website.agentAccess) { website.agentAccess = new AgentAccess (website); }
    return website.agentAccess;
}
const LiveControlKey = 'auto3d-live-control', LiveControlMs = 24 * 60 * 60 * 1000;
// Per browser tab (sessionStorage): the account, window identity and expiry of Live Control.
function Remembered ()
{
    try {
        const value = JSON.parse (window.sessionStorage.getItem (LiveControlKey) || 'null');
        if (!value || typeof value.accountId !== 'string' || typeof value.instanceId !== 'string' || !Number.isFinite (value.until)) { return null; }
        if (value.until <= Date.now ()) { Forget (); return null; }
        return value;
    } catch { return null; }
}
function Remember (value) { try { window.sessionStorage.setItem (LiveControlKey, JSON.stringify (value)); } catch { /* Live Control then lasts for this page only. */ } }
function Forget () { try { window.sessionStorage.removeItem (LiveControlKey); } catch { /* Nothing stored. */ } }

export class AgentAccess
{
    constructor (website)
    {
        this.website = website; this.socket = null; this.instanceId = Remembered ()?.instanceId || crypto.randomUUID (); this.generation = 0; this.status = 'Disconnected'; this.statusElement = null; this.reconnectEnabled = false; this.reconnectAttempts = 0; this.allowSelect = false; this.running = new Map (); this.codeViews = new Set ();
        website.auth.Subscribe (user => {
            if (!user || this.accountId && user.id !== this.accountId) { this.Stop (); return; }
            this.Resume (user.id);
        });
    }
    // Live Control stays on in this browser tab for 24 hours: the window keeps its identity across reloads and
    // reconnects by itself, so agent pairings resume without a new code. Disconnect or sign-out ends it.
    Resume (owner)
    {
        const remembered = Remembered ();
        if (!remembered || remembered.accountId !== owner || this.socket || this.reconnectTimer) { return; }
        this.instanceId = remembered.instanceId; this.accountId = owner; this.reconnectEnabled = true; this.reconnectAttempts = 0; this.ScheduleReconnect (owner, remembered.allowSelect);
    }
    Stop ()
    {
        this.Disconnect (); Forget (); this.instanceId = crypto.randomUUID ();
    }
    LiveControlUntil () { const remembered = Remembered (); return remembered && remembered.instanceId === this.instanceId ? remembered.until : null; }
    Account ()
    {
        const user = this.website.auth?.user;
        if (!user || this.website.accountReady === false || this.website.sessionEditor.readOnly) { throw new Error ('Sign in to an editable workspace.'); }
        return user.id;
    }
    async Request (path, body = null)
    {
        const owner = this.Account (), response = await fetch ('/api/agent/' + path, { method : body ? 'POST' : 'GET', credentials : 'same-origin', headers : { 'X-Auto3D-Account' : owner, ...(body ? { 'Content-Type' : 'application/json' } : {}) }, ...(body ? { body : JSON.stringify (body) } : {}) });
        if (!response.ok) { throw new Error ('Agent access unavailable. Check staging setup and permissions.'); }
        const result = await response.json (); if (this.Account () !== owner) { throw new Error ('Account changed.'); } return result;
    }
    Inspect () { const connected = this.socket?.readyState === 1; return { status : this.status, connected, liveControlUntil : this.LiveControlUntil (), screenshots : connected, permissionPolicy : ConnectionPolicy, allowSelect : this.allowSelect === true, connectionId : this.connectionId || null, windowCodeState : this.CodeState (), windowCodeExpiresAt : this.windowCodeExpiresAt || null }; }
    CodeState ()
    {
        if (this.socket?.readyState !== 1) { return 'disconnected'; }
        if (this.codeRequest) { return 'pending'; }
        if (!this.windowCode) { return 'unavailable'; }
        if (this.codeUsed) { return 'used'; }
        return this.windowCodeExpiresAt > Date.now () ? 'available' : 'expired';
    }
    ReceiveCode (message)
    {
        if (!WindowCodePattern.test (message.windowCode) || !Number.isSafeInteger (message.windowCodeExpiresAt) || message.windowCodeExpiresAt <= 0 || typeof message.windowCodeId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test (message.windowCodeId)) { throw new Error ('Invalid window code.'); }
        this.windowCode = message.windowCode; this.windowCodeExpiresAt = message.windowCodeExpiresAt; this.windowCodeId = message.windowCodeId; this.codeUsed = false;
        clearTimeout (this.codeExpiryTimer); this.codeExpiryTimer = setTimeout (() => this.UpdateCodeViews (), Math.min (600000, Math.max (0, this.windowCodeExpiresAt - Date.now ())));
        this.UpdateCodeViews ();
    }
    async RefreshCode ()
    {
        this.Account ();
        if (this.socket?.readyState !== 1 || !this.connectionId) { throw Coded ('session_unavailable', 'Choose Live Control before requesting a window code.'); }
        if (this.codeRequest) { return this.codeRequest.promise; }
        const request = { id : crypto.randomUUID () };
        request.promise = new Promise ((resolve, reject) => { request.resolve = resolve; request.reject = reject; });
        request.timer = setTimeout (() => { if (this.codeRequest === request) { this.codeRequest = null; this.UpdateCodeViews (); request.reject (Coded ('timeout', 'The connection server did not return a new code. Try again.')); } }, 15000);
        this.codeRequest = request; this.windowCode = null; this.windowCodeExpiresAt = null; this.windowCodeId = null; clearTimeout (this.codeExpiryTimer); this.UpdateCodeViews ();
        try { this.socket.send (JSON.stringify ({ type : 'window_code', requestId : request.id, instanceId : this.instanceId })); }
        catch { clearTimeout (request.timer); this.codeRequest = null; this.UpdateCodeViews (); request.reject (Coded ('session_unavailable', 'The window disconnected. Choose Live Control again.')); }
        return request.promise;
    }
    async CopyCode ()
    {
        this.Account ();
        if (this.CodeState () !== 'available') { throw Coded ('invalid_code', 'Generate a new window code before copying.'); }
        try { if (!globalThis.navigator?.clipboard?.writeText) { return { copied : false, requiresUserGesture : true }; } await navigator.clipboard.writeText (this.windowCode); return { copied : true }; }
        catch { return { copied : false, requiresUserGesture : true }; }
    }
    CodeControls ()
    {
        for (const view of this.codeViews) { if (!view.root.isConnected) { this.codeViews.delete (view); } }
        const root = document.createElement ('div'); root.className = 'agent_window_code'; root.dataset.capturePrivate = '';
        const label = document.createElement ('label'); label.textContent = 'App window code';
        const input = document.createElement ('input'); input.type = 'text'; input.readOnly = true; input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute ('aria-label', 'App window code'); label.appendChild (input);
        const actions = document.createElement ('div'); actions.className = 'agent_code_actions';
        const copy = document.createElement ('button'); copy.type = 'button'; copy.textContent = 'Copy code';
        const renew = document.createElement ('button'); renew.type = 'button'; renew.textContent = 'New code';
        const note = document.createElement ('p'); note.className = 'section_hint'; note.setAttribute ('aria-live', 'polite');
        copy.onclick = () => { this.CopyCode ().then (result => { note.textContent = result.copied ? 'Window code copied. Share it with your agent.' : 'Select the window code and copy it.'; if (!result.copied) { input.focus (); input.select (); } }).catch (error => { note.textContent = error.message; }); };
        renew.onclick = () => { this.RefreshCode ().catch (error => { note.textContent = error.message; }); };
        actions.append (copy, renew); root.append (label, actions, note);
        const view = { root, input, copy, renew, note }; this.codeViews.add (view); this.RenderCodeView (view); return root;
    }
    RenderCodeView (view)
    {
        const state = this.CodeState ();
        view.input.value = state === 'available' ? this.windowCode : '';
        view.input.placeholder = state === 'used' ? 'Code used' : state === 'expired' ? 'Code expired' : state === 'pending' ? 'Generating code…' : state === 'unavailable' ? 'Choose New code' : 'Connect with Live Control';
        view.copy.disabled = state !== 'available'; view.renew.disabled = this.socket?.readyState !== 1 || Boolean (this.codeRequest);
        view.note.textContent = state === 'available' ? 'Give this code to your agent to select this window. Valid for 10 minutes and one use.' : state === 'used' ? 'This code has been used. Choose New code to connect another agent.' : state === 'expired' ? 'This code expired. Choose New code to connect an agent.' : state === 'pending' ? 'Requesting a new window code…' : state === 'unavailable' ? 'Choose New code to request a window code.' : 'Choose Live Control to receive a window code.';
    }
    UpdateCodeViews ()
    {
        for (const view of this.codeViews) { if (!view.root.isConnected) { this.codeViews.delete (view); } else { this.RenderCodeView (view); } }
        if (this.connectionBadge) {
            this.connectionBadge.hidden = this.socket?.readyState !== 1;
            this.connectionBadge.textContent = this.CodeState () === 'available' ? 'Window · ' + this.windowCode : this.CodeState () === 'expired' ? 'Window code expired' : 'Agent connected';
        }
    }
    MountConnectionBadge (parent)
    {
        const button = document.createElement ('button'); button.type = 'button'; button.className = 'header_library_button agent_connection_badge'; button.setAttribute ('aria-label', 'Agent connection and window code'); button.dataset.capturePrivate = '';
        button.onclick = () => { this.Open ().catch (error => this.website.sessionEditor.Status (error.message)); };
        this.connectionBadge = button; parent.appendChild (button); this.UpdateCodeViews ();
    }
    Sessions () { return this.website.sessionEditor.sessions.Inspect ().tabs.map (tab => ({ id : tab.id, name : tab.name.slice (0, 100), active : tab.active })); }
    Disconnect ({ preserveRetry = false } = {})
    {
        if (!preserveRetry) { this.reconnectEnabled = false; this.reconnectAttempts = 0; }
        clearTimeout (this.reconnectTimer); this.reconnectTimer = null;
        this.generation++; clearInterval (this.poll); clearInterval (this.renew); clearTimeout (this.handshakeTimer); clearTimeout (this.codeExpiryTimer); this.socket?.close (); this.socket = null; this.connectionId = null; this.windowCode = null; this.windowCodeExpiresAt = null; this.windowCodeId = null; this.codeUsed = false;
        if (this.codeRequest) { clearTimeout (this.codeRequest.timer); this.codeRequest.reject (Coded ('session_unavailable', 'The window disconnected before the code was returned.')); this.codeRequest = null; }
        this.UpdateCodeViews ();
        this.status = 'Disconnected'; if (this.statusElement) { this.statusElement.textContent = this.status; } return this.Inspect ();
    }
    ConnectionLost ()
    {
        const retry = this.reconnectEnabled, owner = this.accountId, allowSelect = this.allowSelect, attempts = this.reconnectAttempts;
        this.Disconnect ();
        if (!retry || !owner || this.website.auth?.user?.id !== owner) { return; }
        this.reconnectEnabled = true; this.reconnectAttempts = attempts; this.ScheduleReconnect (owner, allowSelect);
    }
    ScheduleReconnect (owner, allowSelect = true)
    {
        if (!this.reconnectEnabled || this.reconnectTimer) { return; }
        const delay = Math.min (30000, 1000 * 2 ** Math.min (this.reconnectAttempts++, 5));
        this.status = 'Reconnecting'; if (this.statusElement) { this.statusElement.textContent = this.status; }
        this.reconnectTimer = setTimeout (async () => {
            this.reconnectTimer = null;
            if (!this.reconnectEnabled || this.website.auth?.user?.id !== owner) { this.Disconnect (); return; }
            try { await this.Connect ({ allowSelect, retry : true }); }
            catch { if (this.reconnectEnabled && this.website.auth?.user?.id === owner) { this.ScheduleReconnect (owner, allowSelect); } }
        }, delay);
    }
    async Connect ({ screenshots, allowSelect = true, retry = false } = {})
    {
        // Retain the old argument for saved macros; the unified approval always includes capture.
        if (screenshots !== undefined && typeof screenshots !== 'boolean' || typeof allowSelect !== 'boolean') { throw new Error ('Invalid connection preference.'); }
        const initialGeneration = this.generation;
        const owner = this.Account (), config = await this.Request ('config');
        if (retry && (!this.reconnectEnabled || this.generation !== initialGeneration)) { throw new Error ('Reconnect cancelled.'); }
        if (!config.pilot || !['https://auto3d-mcp-pilot.pages.dev', 'https://auto3d-5av.pages.dev'].includes (location.origin) || config.mcpUrl !== location.origin + '/mcp') { throw new Error ('MCP access is unavailable here.'); }
        // A reconnect keeps the window identity so an existing pairing resumes.
        // A reconnect, or a reload within the 24-hour Live Control window, keeps the window identity.
        const remembered = Remembered (); if (!retry && !(remembered?.accountId === owner && remembered.instanceId === this.instanceId)) { this.instanceId = crypto.randomUUID (); }
        this.Disconnect ({ preserveRetry : retry }); this.accountId = owner; this.allowSelect = allowSelect; this.status = 'Connecting'; const generation = this.generation;
        const socket = new WebSocket (location.origin.replace ('https:', 'wss:') + '/api/agent/connect'); this.socket = socket;
        // Only protocol violations end the connection; command failures are returned as results.
        socket.addEventListener ('message', event => { this.Message (event, socket, generation).catch (() => { if (this.socket === socket) { this.ConnectionLost (); } }); });
        socket.addEventListener ('close', () => { if (this.socket === socket) { this.ConnectionLost (); } });
        await new Promise ((resolve, reject) => {
            this.handshakeTimer = setTimeout (() => { this.Disconnect (); reject (new Error ('Connection timed out.')); }, 15000);
            socket.addEventListener ('error', () => { clearTimeout (this.handshakeTimer); reject (new Error ('Connection failed.')); }, { once : true });
            socket.addEventListener ('close', () => { clearTimeout (this.handshakeTimer); reject (new Error ('Connection ended.')); }, { once : true });
            socket.addEventListener ('open', () => {
                if (this.Account () !== owner || generation !== this.generation) { reject (new Error ('Account changed.')); return; }
                socket.send (JSON.stringify ({ type : 'hello', instanceId : this.instanceId, windowLabel : 'Auto3D window ' + this.instanceId.slice (0, 8), allowSelect, sessions : this.Sessions () }));
            }, { once : true });
            this.onReady = () => { clearTimeout (this.handshakeTimer); resolve (); };
        });
        this.poll = setInterval (() => {
            try {
                if (this.Account () !== owner || generation !== this.generation) { this.Disconnect (); return; }
                socket.send (JSON.stringify ({ type : 'sessions', instanceId : this.instanceId, sessions : this.Sessions () }));
            } catch { this.ConnectionLost (); }
        }, 1000);
        this.renew = setInterval (() => { if (!Remembered ()) { this.Stop (); return; } this.Request ('renew', { connectionId : this.connectionId, instanceId : this.instanceId }).catch (() => this.ConnectionLost ()); }, 60000);
        this.reconnectEnabled = true; this.reconnectAttempts = 0; Remember ({ accountId : owner, instanceId : this.instanceId, allowSelect, until : retry && Remembered ()?.instanceId === this.instanceId ? Remembered ().until : Date.now () + LiveControlMs });
        if (this.statusElement) { this.statusElement.textContent = retry ? 'Reconnected. Existing agent pairings resume; a new code is available for new agents.' : 'Connected'; }
        return { ...this.Inspect (), windowCode : this.windowCode };
    }
    async Message (event, socket, generation)
    {
        if (typeof event.data !== 'string' || event.data.length > 65536 || generation !== this.generation || this.Account () !== this.accountId) { throw new Error ('Stale connection.'); }
        const message = JSON.parse (event.data);
        if (message.type === 'hello_ack') { this.ReceiveCode (message); this.connectionId = message.connectionId; this.status = 'Connected'; this.onReady?.(); return; }
        if (message.type === 'window_code') {
            if (this.codeRequest?.id !== message.requestId) { return; }
            this.ReceiveCode (message); const request = this.codeRequest; clearTimeout (request.timer); this.codeRequest = null; this.UpdateCodeViews (); request.resolve ({ windowCode : this.windowCode, expiresAt : this.windowCodeExpiresAt }); return;
        }
        if (message.type === 'access_changed') { if (message.windowCodeUsed && message.windowCodeUsed === this.windowCodeId) { this.codeUsed = true; this.UpdateCodeViews (); } return; }
        if (message.type === 'cancel') { if (this.running.get (message.requestId) === 'commands.text') { this.website.commands.Cancel (); } return; }
        if (message.type !== 'request' || typeof message.requestId !== 'string' || typeof message.sessionId !== 'string') { throw new Error ('Invalid message.'); }
        const reply = payload => {
            if (generation !== this.generation || socket !== this.socket) { return; }
            socket.send (JSON.stringify ({ type : 'result', requestId : message.requestId, sessionId : message.sessionId, ...payload }));
        };
        this.running.set (message.requestId, message.command);
        try {
            const result = await this.Execute (message, socket, generation);
            if (TabCommands.test (message.command)) {
                // Advertise the new tab first so the broker can move this agent's pairing to it.
                socket.send (JSON.stringify ({ type : 'sessions', instanceId : this.instanceId, sessions : this.Sessions () }));
                result.activeSessionId = this.website.sessionEditor.sessions.active;
            }
            reply ({ result : FitResult (result, (message.command === 'capture.image' ? CaptureLimit : ResultLimit) - 512) });
        } catch (error) { reply ({ error : AgentFailure (error) }); }
        finally { this.running.delete (message.requestId); }
    }
    async Execute (message, socket, generation)
    {
        const current = this.website.sessionEditor.sessions.active;
        const revision = this.website.sessionEditor.sessions.revision;
        const tabCommand = TabCommands.test (message.command);
        const connected = () => generation === this.generation && socket === this.socket && this.Account () === this.accountId;
        // Tab commands legitimately change the active tab; everything else must not see a tab change.
        const allowed = () => connected () && (tabCommand || this.website.sessionEditor.sessions.active === current && this.website.sessionEditor.sessions.revision === revision && !this.website.sessionEditor.sessions.switching);
        if (message.sessionId !== current) { throw Coded ('session_changed', 'The paired tab is not active in this window.'); }
        if (!ReadTools.includes (message.command) && message.writeAuthorized !== true) { throw Coded ('permission_required', 'Write permission required.'); }
        const metadata = this.website.commands.Catalog ().find (tool => tool.id === message.command);
        if (!metadata) { throw Coded ('unknown_command', 'Tool unavailable.'); }
        // Cancellation must not wait behind the macro it cancels.
        if (message.command === 'macro.cancel') { return { ok : true, command : message.command, result : await this.website.commands.Invoke (message.command, message.arguments) }; }
        // Guard inside the registry queue, immediately before execution, and after it.
        const execute = async () => {
            if (!allowed ()) { throw Coded ('session_changed', 'Session changed.'); }
            const value = await this.website.commands.Invoke (message.command, message.arguments);
            if (!allowed ()) { throw Coded ('session_changed', 'Session changed while the command ran. Inspect before retrying.'); }
            return { ok : true, command : message.command, result : value };
        };
        // Studio reads and worker cancellation must reach the same guarded
        // handlers while an earlier remote modeling request owns the queue.
        const immediate = ['studio.inspect', 'studio.history.inspect', 'studio.primitives.list', 'studio.cancel'].includes (message.command);
        const result = immediate ? await execute () : await this.website.commands.Queue (execute);
        if (!allowed ()) { throw Coded ('session_changed', 'Session changed while the command ran. Inspect before retrying.'); }
        return result;
    }
    async Open ()
    {
        await this.Request ('config');
        const dialog = WorkspaceDialog ('MCP connections'); dialog.dataset.capturePrivate = '';
        const form = document.createElement ('div'); form.className = 'workspace_save_form';
        const access = document.createElement ('p'); access.textContent = 'Live Control shares this window with your approved agents, including read, write and screenshot access.';
        const status = document.createElement ('p'); status.setAttribute ('role', 'status'); status.textContent = this.status; this.statusElement = status;
        const connect = document.createElement ('button'); connect.textContent = 'Live Control'; connect.onclick = () => { this.Connect ().then (() => { status.textContent = 'Connected'; }).catch (error => { this.Disconnect (); status.textContent = error.message; }); };
        const disconnect = document.createElement ('button'); disconnect.textContent = 'Disconnect'; disconnect.onclick = () => { this.Stop (); status.textContent = this.status; };
        const list = document.createElement ('div');
        const refresh = async () => {
            const result = await this.Request ('registrations');
            const expanded = new Set ([...list.querySelectorAll ('details[open]')].map (entry => entry.dataset.registration));
            list.replaceChildren ();
            // Only active connections are listed; revoked and expired ones cannot be used again.
            const active = result.registrations.filter (record => record.revokedAt === null && record.expiresAt > Date.now ());
            if (!active.length) { const empty = document.createElement ('p'); empty.textContent = 'No active connections.'; list.appendChild (empty); }
            for (const record of active) {
                const full = ConnectionScopes.every (scope => record.scopes?.includes (scope));
                const row = document.createElement ('p'); row.textContent = record.name + (full ? ' · Full access' : ' · Reconnect this agent to enable all tools and screenshots');
                const revoke = document.createElement ('button'); revoke.textContent = 'Revoke'; revoke.onclick = () => { this.Request ('registrations', { action : 'revoke', id : record.id }).then (refresh).catch (error => { status.textContent = error.message; }); };
                row.appendChild (revoke); list.appendChild (row);
                const details = document.createElement ('details'); details.dataset.registration = record.id; details.open = expanded.has (record.id);
                const summary = document.createElement ('summary'); summary.textContent = 'Connection report'; details.appendChild (summary);
                const report = record.discovery;
                const grant = document.createElement ('p'); grant.textContent = 'Saved OAuth scopes · ' + (record.scopes || []).join (', '); details.appendChild (grant);
                if (report) {
                    const observed = document.createElement ('p'); observed.textContent = 'Last advertised by Auto3D ' + report.version + ' · ' + new Date (report.advertisedAt).toLocaleString ();
                    const scopes = document.createElement ('p'); scopes.textContent = 'Effective OAuth scopes · ' + report.scopes.join (', ');
                    const names = document.createElement ('pre'); names.textContent = report.tools.join ('\n');
                    details.append (observed, scopes, names);
                } else {
                    const pending = document.createElement ('p'); pending.textContent = 'No tool discovery recorded for this registration yet.'; details.appendChild (pending);
                }
                list.appendChild (details);
            }
        };
        const refreshReport = document.createElement ('button'); refreshReport.type = 'button'; refreshReport.textContent = 'Refresh connection reports'; refreshReport.onclick = () => refresh ().catch (error => { status.textContent = error.message; });
        form.append (access, connect, disconnect, status, this.CodeControls (), refreshReport, list); dialog.appendChild (form); await refresh (); return { opened : true };
    }
    async OpenAdmin ()
    {
        await this.Request ('config');
        const dialog = WorkspaceDialog ('Agent administration'); dialog.dataset.capturePrivate = '';
        const form = document.createElement ('div'); form.className = 'workspace_save_form';
        const account = document.createElement ('input'); account.placeholder = 'Pilot account ID'; account.setAttribute ('aria-label', 'Pilot account ID');
        const status = document.createElement ('p'); status.setAttribute ('role', 'status');
        const list = document.createElement ('div');
        const refresh = async () => {
            const data = await this.Request ('admin?accountId=' + encodeURIComponent (account.value)); list.replaceChildren (); status.textContent = data.disabled ? 'Agent access disabled' : 'Agent access enabled';
            for (const record of data.registrations) {
                const row = document.createElement ('p'); row.textContent = record.name + ' · ' + (record.revokedAt !== null ? 'Revoked' : 'Expires ' + new Date (record.expiresAt).toLocaleString ());
                if (record.revokedAt === null) { const revoke = document.createElement ('button'); revoke.textContent = 'Revoke'; revoke.onclick = () => run (async () => { await this.Request ('admin', { accountId : account.value, id : record.id, action : 'revoke' }); await refresh (); }); row.appendChild (revoke); } list.appendChild (row);
            }
        };
        const run = action => { Promise.resolve ().then (action).catch (error => { status.textContent = error.message; }); };
        const inspect = document.createElement ('button'); inspect.textContent = 'Inspect account'; inspect.onclick = () => run (refresh);
        form.append (account, inspect);
        for (const [label, disabled] of [['Disable agent access and revoke registrations', true], ['Re-enable agent access', false]]) { const button = document.createElement ('button'); button.textContent = label; button.onclick = () => run (async () => { await this.Request ('admin', { accountId : account.value, action : 'disable', disabled }); await refresh (); }); form.appendChild (button); }
        form.append (status, list); dialog.appendChild (form); return { opened : true };
    }
}

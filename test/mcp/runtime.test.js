import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

// Real workerd/DO/KV and OAuth library; identity is a disposable in-process fixture.
// These tests make no requests to Supabase, Cloudflare or ChatGPT.
const releaseVersion = JSON.parse (readFileSync (new URL ('../../package.json', import.meta.url))).version;
const commandCatalog = JSON.parse (readFileSync (new URL ('../../website/assets/commands.json', import.meta.url)));
const userA = '11111111-1111-4111-8111-111111111111', userB = '22222222-2222-4222-8222-222222222222';
const tokenFor = id => 'e30.' + Buffer.from (JSON.stringify ({ sub : id, session_id : id })).toString ('base64url') + '.fixture';
const cookieFor = id => '__Host-auto3d-access=' + tokenFor (id);
const baseBindings = { AUTO3D_MCP_PILOT : '1', AUTO3D_MCP_ORIGIN : 'https://auto3d-mcp-pilot.pages.dev', AUTO3D_MCP_PILOT_ACCOUNTS : [userA, userB].join (','), AUTO3D_MCP_STAGING_SUPABASE_URL : 'https://stagingtest.supabase.co', AUTO3D_MCP_PRODUCTION_SUPABASE_URL : 'https://productiontest.supabase.co', SUPABASE_URL : 'https://stagingtest.supabase.co', SUPABASE_SECRET_KEY : 'sb_secret_disposable_test_fixture', AUTO3D_MCP_CONSENT_SECRET : 'a'.repeat (43) };

for (const live of [false, true]) {
const origin = live ? 'https://auto3d-5av.pages.dev' : 'https://auto3d-mcp-pilot.pages.dev';
const bindings = live ? { ...baseBindings, AUTO3D_MCP_PILOT : '0', AUTO3D_MCP_LIVE_ADMIN : '1', AUTO3D_MCP_ORIGIN : origin, AUTO3D_MCP_LIVE_ACCOUNTS : [userA, userB].join (','), AUTO3D_MCP_PRODUCTION_SUPABASE_URL : baseBindings.SUPABASE_URL } : baseBindings;
describe ((live ? 'Live administrator MCP' : 'MCP pilot') + ' on the Workers runtime', function () {
    this.timeout (30000);
    let mf, nextId = 0, clientId, socket;
    const inactive = new Set ();
    const fetch = (pathname, options = {}) => mf.dispatchFetch (origin + pathname, options);
    const userHeaders = id => ({ Cookie : cookieFor (id), 'X-Auto3D-Account' : id });
    const post = (pathname, body, id = userA) => fetch (pathname, { method : 'POST', headers : { ...userHeaders (id), Origin : origin, 'Content-Type' : 'application/json' }, body : JSON.stringify (body) });
    const rpc = (token, method, params = {}) => fetch ('/mcp', { method : 'POST', headers : { Authorization : 'Bearer ' + token, Accept : 'application/json, text/event-stream', 'Content-Type' : 'application/json' }, body : JSON.stringify ({ jsonrpc : '2.0', id : ++nextId, method, params }) });
    const message = ws => new Promise ((resolve, reject) => {
        const timer = setTimeout (() => reject (new Error ('Browser fixture timed out.')), 5000);
        ws.addEventListener ('message', event => { clearTimeout (timer); resolve (JSON.parse (event.data)); }, { once : true });
    });
    async function begin (id = userA, scope = 'auto3d.read offline_access', appWindowCode = null)
    {
        let fixtureSocket = null;
        if (appWindowCode === null) {
            const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            appWindowCode = [...crypto.getRandomValues (new Uint8Array (16))].map (n => alphabet[n & 31]).join ('').match (/.{4}/g).join ('-');
            const upgrade = await fetch ('/api/agent/connect', { headers : { Cookie : cookieFor (id), Origin : origin, Upgrade : 'websocket' } }); assert.equal (upgrade.status, 101);
            fixtureSocket = upgrade.webSocket; fixtureSocket.accept (); const ack = message (fixtureSocket);
            fixtureSocket.send (JSON.stringify ({ type : 'hello', instanceId : crypto.randomUUID (), windowLabel : 'Test window', windowCode : appWindowCode, sessions : [{ id : 'fixture-tab', name : 'Fixture', active : true }] })); await ack;
        }
        const verifier = Buffer.from (crypto.getRandomValues (new Uint8Array (32))).toString ('base64url');
        const challenge = Buffer.from (await crypto.subtle.digest ('SHA-256', new TextEncoder ().encode (verifier))).toString ('base64url');
        const params = new URLSearchParams ({ client_id : clientId, response_type : 'code', redirect_uri : 'https://client.example/callback', resource : origin + '/mcp', scope, state : 'test-state', code_challenge : challenge, code_challenge_method : 'S256' });
        const response = await fetch ('/oauth/authorize?' + params, { headers : userHeaders (id) }); assert.equal (response.status, 200);
        assert.equal (response.headers.get ('Referrer-Policy'), 'same-origin');
        assert.match (response.headers.get ('Content-Security-Policy'), /form-action 'self' https:\/\/client\.example;/);
        const html = await response.text ();
        assert.ok (!html.includes ('<script>evil</script>')); assert.ok (html.includes ('&#60;script&#62;evil&#60;/script&#62;'));
        assert.ok (!html.includes ('name="appWindowCode"')); assert.ok (!html.includes ('name="harness"')); assert.ok (!html.includes ('name="name"'));
        assert.match (html, /read and edit your selected workspace, use every Auto3D tool, and capture viewport or workspace screenshots/);
        assert.ok (!html.includes ('type="checkbox"'));
        assert.ok (!html.includes ('approve-manual')); assert.match (html, /<span>Auto3D<\/span>/); assert.doesNotMatch (html, /SW Auto3D/); assert.match (html, /mcp-consent\.css/);
        const form = new URLSearchParams ({ handle : html.match (/name="handle" value="([^"]+)"/)[1], binding : html.match (/name="binding" value="([^"]+)"/)[1], permissions : html.match (/name="permissions" value="([^"]+)"/)[1], name : 'My review agent', harness : 'chatgpt', appWindowCode, decision : 'approve' });
        if (!appWindowCode) { form.delete ('name'); form.delete ('harness'); }
        const cookies = [cookieFor (id), ...response.headers.getSetCookie ().map (value => value.split (';')[0])].join ('; ');
        return { verifier, form, cookies, fixtureSocket };
    }
    const approve = async (flow, id = userA) => { const result = await fetch ('/oauth/authorize', { method : 'POST', headers : { Cookie : flow.cookies, Origin : origin, 'Content-Type' : 'application/x-www-form-urlencoded' }, body : flow.form.toString (), redirect : 'manual' }); if (result.status === 302) { flow.fixtureSocket?.close (); } return result; };
    async function grant (id = userA, scope, appWindowCode = null, choices = null)
    {
        const before = await (await fetch ('/api/agent/registrations', { headers : userHeaders (id) })).json ();
        const flow = await begin (id, scope, appWindowCode);
        if (choices) { for (const [key, value] of Object.entries (choices)) { flow.form.set (key, value); } }
        const approval = await approve (flow, id); assert.equal (approval.status, 302);
        const redirect = new URL (approval.headers.get ('Location')); assert.equal (redirect.searchParams.get ('state'), 'test-state'); assert.equal (redirect.searchParams.get ('iss'), origin + '/oauth');
        const response = await fetch ('/oauth/oauth/token', { method : 'POST', headers : { 'Content-Type' : 'application/x-www-form-urlencoded' }, body : new URLSearchParams ({ grant_type : 'authorization_code', client_id : clientId, code : redirect.searchParams.get ('code'), code_verifier : flow.verifier, redirect_uri : 'https://client.example/callback', resource : origin + '/mcp' }).toString () });
        assert.equal (response.status, 200);
        // Consume the token body before another Miniflare dispatch; do not retain its live response stream across requests.
        const tokens = await response.json ();
        const after = await (await fetch ('/api/agent/registrations', { headers : userHeaders (id) })).json ();
        const registration = after.registrations.find (record => !before.registrations.some (previous => previous.id === record.id));
        assert.ok (registration); return { ...tokens, registrationId : registration.id };
    }
    // Model already issued restricted credentials using the provider's supported downscoping.
    // New approvals themselves always include the complete permission set.
    async function restrictedToken (scope = 'auto3d.read offline_access')
    {
        const token = await grant ();
        const response = await fetch ('/oauth/oauth/token', { method : 'POST', headers : { 'Content-Type' : 'application/x-www-form-urlencoded' }, body : new URLSearchParams ({ grant_type : 'refresh_token', client_id : clientId, refresh_token : token.refresh_token, resource : origin + '/mcp', scope }).toString () });
        assert.equal (response.status, 200); return { ...await response.json (), registrationId : token.registrationId };
    }
    before (async () => {
        const outboundService = async request => {
            const url = new URL (request.url); assert.equal (url.hostname, 'stagingtest.supabase.co');
            if (url.pathname.startsWith ('/auth/v1/admin/users/')) { const id = url.pathname.split ('/').pop (); return Response.json ({ id, email : id + '@example.test', email_confirmed_at : '2026-01-01T00:00:00Z' }); }
            if (url.pathname === '/auth/v1/user') {
                const token = request.headers.get ('Authorization')?.slice (7), id = token ? JSON.parse (Buffer.from (token.split ('.')[1], 'base64url')).sub : null;
                return Response.json ({ id, email : id + '@example.test', email_confirmed_at : '2026-01-01T00:00:00Z' });
            }
            if (url.pathname.endsWith ('/auto3d_session_active')) { const body = await request.json (); return Response.json (!inactive.has (body.p_user_id)); }
            if (url.pathname.endsWith ('/auto3d_account_controls')) { const id = url.searchParams.get ('user_id')?.slice (3); return Response.json (inactive.has (id) ? [{ disabled : true }] : []); }
            if (url.pathname.endsWith ('/auto3d_admin_emails')) { return Response.json (url.searchParams.get ('email')?.includes (userA) ? [{ email : userA + '@example.test' }] : []); }
            return Response.json ({ error : 'Unexpected fixture route.' }, { status : 500 });
        };
        const worker = role => ({ name : role, modules : true, scriptPath : path.resolve ('build/mcp-workers/' + role + '.js'), compatibilityDate : '2026-11-03', compatibilityFlags : ['nodejs_compat', 'global_fetch_strictly_public'], bindings, outboundService });
        const durableObjects = { AUTO3D_AGENT_BROKER : { className : 'Auto3DAgentBroker', scriptName : 'broker', storage : 'sqlite' } };
        mf = new Miniflare (convertV4MiniflareOptions ({ workers : [
            { ...worker (live ? 'live' : 'pages-worker'), durableObjects, kvNamespaces : live ? ['OAUTH_KV'] : undefined, serviceBindings : { AUTO3D_MCP_AUTH : 'auth', AUTO3D_MCP_GATEWAY : 'gateway', AUTO3D_MCP_RESOURCE : 'resource', ASSETS : () => Response.json ({ static : true }) } },
            { ...worker ('broker'), durableObjects },
            { ...worker ('auth'), durableObjects, kvNamespaces : ['OAUTH_KV'] },
            { ...worker ('gateway'), durableObjects },
            { ...worker ('resource'), durableObjects, serviceBindings : { AUTO3D_AUTH_SERVER : 'auth' } }
        ] }));
        await mf.ready;
        const registration = await post ('/oauth/register', { client_name : '<script>evil</script>', redirect_uris : ['https://client.example/callback'], token_endpoint_auth_method : 'none', grant_types : ['authorization_code', 'refresh_token'], response_types : ['code'] });
        assert.equal (registration.status, 201); clientId = (await registration.json ()).client_id;
    });
    after (async () => { socket?.close (); await mf?.dispose (); });

    it ('publishes OAuth/resource discovery and challenges unauthenticated MCP requests', async () => {
        const discovery = await fetch ('/.well-known/oauth-authorization-server/oauth'); assert.equal (discovery.status, 200); assert.equal ((await discovery.json ()).issuer, origin + '/oauth');
        const metadata = await (await fetch ('/.well-known/oauth-protected-resource/mcp')).json (); assert.equal (metadata.resource, origin + '/mcp');
        assert.deepEqual (metadata.scopes_supported, ['auto3d.read', 'auto3d.write', 'auto3d.capture']);
        const response = await fetch ('/mcp'); assert.equal (response.status, 401); assert.match (response.headers.get ('WWW-Authenticate'), /oauth-protected-resource/);
        assert.match (response.headers.get ('WWW-Authenticate'), /scope="auto3d\.read auto3d\.write auto3d\.capture"/);
    });
    it ('binds consent to its original browser and account', async () => {
        const unsigned = await fetch ('/oauth/authorize?client_id=' + encodeURIComponent (clientId));
        assert.equal (unsigned.status, 401); const signInPage = await unsigned.text ();
        assert.match (signInPage, /Continue to permissions/); assert.match (signInPage, /Select an Auto3D window later/);
        const flow = await begin ();
        const wrongAccount = { ...flow, cookies : flow.cookies.replace (cookieFor (userA), cookieFor (userB)) };
        assert.equal ((await approve (wrongAccount, userB)).status, 403);
        const noCookie = { ...flow, cookies : cookieFor (userA) };
        assert.notEqual ((await approve (noCookie)).status, 302);
        const success = await approve (flow); assert.equal (success.status, 302);
        flow.form.set ('decision', 'deny'); const reused = await approve (flow); assert.equal (reused.status, 400); assert.equal ((await reused.json ()).code, 'CONSENT_REQUEST_INVALID');
    });
    it ('enforces PKCE and rejects a different token resource', async () => {
        const flow = await begin (), approved = await approve (flow), code = new URL (approved.headers.get ('Location')).searchParams.get ('code');
        const response = await fetch ('/oauth/oauth/token', { method : 'POST', headers : { 'Content-Type' : 'application/x-www-form-urlencoded' }, body : new URLSearchParams ({ grant_type : 'authorization_code', code, client_id : clientId, code_verifier : 'z'.repeat (43), redirect_uri : 'https://client.example/callback', resource : origin + '/mcp' }).toString () });
        assert.equal (response.status, 400);
        const token = await grant (); const auth = await mf.getWorker ('auth'); assert.equal (await auth.validateToken ('https://other.example/mcp', token.access_token), null);
    });
    it ('keeps accounts, browser windows and selected sessions separate through real MCP calls', async () => {
        const token = await grant (), other = live ? null : await grant (userB);
        const upgrade = await fetch ('/api/agent/connect', { headers : { Cookie : cookieFor (userA), Origin : origin, Upgrade : 'websocket' } }); assert.equal (upgrade.status, 101);
        socket = upgrade.webSocket; socket.accept (); const ack = message (socket);
        socket.send (JSON.stringify ({ type : 'hello', instanceId : 'window-a', windowLabel : 'Review window', allowSelect : true, sessions : [{ id : 'tab-a', name : 'Test box', active : true }] }));
        const hello = await ack;
        const initialized = await rpc (token.access_token, 'initialize', { protocolVersion : '2025-03-26', capabilities : {}, clientInfo : { name : 'test client', version : '1' } }); assert.equal (initialized.status, 200); const serverVersion = (await initialized.json ()).result.serverInfo.version; assert.equal (serverVersion.split ('+')[0], releaseVersion); assert.match (serverVersion.split ('+')[1], /^[a-f0-9]{16}$/);
        const listResponse = await rpc (token.access_token, 'tools/list'); assert.equal (listResponse.headers.get ('Cache-Control'), 'no-store');
        const tools = await listResponse.json (); assert.ok (tools.result.tools.some (tool => tool.name === 'capture.image')); assert.ok (!tools.result.tools.some (tool => tool.name === 'auth.sign_out'));
        if (other) { const otherList = await (await rpc (other.access_token, 'tools/call', { name : 'auto3d.sessions.list', arguments : {} })).json (); assert.deepEqual (JSON.parse (otherList.result.content[0].text), []); }
        const selected = await rpc (token.access_token, 'tools/call', { name : 'auto3d.sessions.select', arguments : { connectionId : hello.connectionId, sessionId : 'tab-a' } }); assert.equal (selected.status, 200);
        const waiting = message (socket); // access_changed from pairing is sent before dispatch
        const inspectPromise = rpc (token.access_token, 'tools/call', { name : 'scene.inspect', arguments : {} });
        let request = await waiting; if (request.type === 'access_changed') { request = await message (socket); }
        assert.equal (request.sessionId, 'tab-a'); socket.send (JSON.stringify ({ type : 'result', requestId : request.requestId, sessionId : request.sessionId, result : { ok : true, command : 'scene.inspect', result : { objects : [{ name : 'Test box' }] } } }));
        const inspected = await (await inspectPromise).json (); assert.equal (JSON.parse (inspected.result.content[0].text).objects[0].name, 'Test box');
        const records = await (await fetch ('/api/agent/registrations', { headers : userHeaders (userA) })).json ();
        const active = records.registrations.find (record => record.id === token.registrationId);
        assert.equal ((await post ('/api/agent/registrations', { action : 'revoke', id : active.id })).status, 200);
        assert.equal ((await rpc (token.access_token, 'tools/list')).status, 401);
        const refreshed = await fetch ('/oauth/oauth/token', { method : 'POST', headers : { 'Content-Type' : 'application/x-www-form-urlencoded' }, body : new URLSearchParams ({ grant_type : 'refresh_token', refresh_token : token.refresh_token, client_id : clientId, resource : origin + '/mcp' }).toString () }); assert.equal (refreshed.status, 400);
    });
    it ('pairs the OAuth harness automatically from the open app window code', async () => {
        const code = 'ABCD-EFGH-JKLM-NPQR', upgrade = await fetch ('/api/agent/connect', { headers : { Cookie : cookieFor (userA), Origin : origin, Upgrade : 'websocket' } });
        assert.equal (upgrade.status, 101); socket = upgrade.webSocket; socket.accept (); const ack = message (socket), pairingNotice = message (socket);
        socket.send (JSON.stringify ({ type : 'hello', instanceId : 'window-auto-pair', windowLabel : 'Auto3D window', windowCode : code, sessions : [{ id : 'tab-a', name : 'Bottle', active : true }] }));
        await ack;
        const token = await grant (userA, 'auto3d.read auto3d.write offline_access', code); await pairingNotice;
        const pending = rpc (token.access_token, 'tools/call', { name : 'scene.inspect', arguments : {} }), request = await message (socket);
        assert.equal (request.type, 'request'); assert.equal (request.sessionId, 'tab-a');
        socket.send (JSON.stringify ({ type : 'result', requestId : request.requestId, sessionId : request.sessionId, result : { ok : true, command : 'scene.inspect', result : { objects : [{ name : 'Bottle' }] } } }));
        const response = await pending, result = await response.json ();
        assert.equal (response.status, 200); assert.equal (JSON.parse (result.result.content[0].text).objects[0].name, 'Bottle');
        const commandPending = rpc (token.access_token, 'tools/call', { name : 'auto3d.commands.invoke', arguments : { command : 'diagnostics.list', arguments : { level : 'error' } } });
        const commandRequest = await message (socket);
        assert.equal (commandRequest.command, 'diagnostics.list'); assert.equal (commandRequest.writeAuthorized, true);
        socket.send (JSON.stringify ({ type : 'result', requestId : commandRequest.requestId, sessionId : commandRequest.sessionId, result : { ok : true, command : commandRequest.command, result : [] } }));
        const commandResponse = await commandPending;
        assert.equal (commandResponse.status, 200); assert.deepEqual (JSON.parse ((await commandResponse.json ()).result.content[0].text), []);
        // Direct AI messaging tool: dispatched to the paired window like any write command.
        const replyArgs = { message : 'Done.', replyTo : 1 }, replyPending = rpc (token.access_token, 'tools/call', { name : 'messenger.ai.respond', arguments : replyArgs });
        const replyRequest = await message (socket); assert.equal (replyRequest.command, 'messenger.ai.respond'); assert.deepEqual (replyRequest.arguments, replyArgs); assert.equal (replyRequest.writeAuthorized, true);
        socket.send (JSON.stringify ({ type : 'result', requestId : replyRequest.requestId, sessionId : replyRequest.sessionId, result : { ok : true, command : 'messenger.ai.respond', result : { id : 2, shown : true } } }));
        assert.deepEqual (JSON.parse ((await (await replyPending).json ()).result.content[0].text), { id : 2, shown : true });
        const badReply = await (await rpc (token.access_token, 'tools/call', { name : 'messenger.ai.respond', arguments : { message : '' } })).json (); assert.equal (badReply.result.isError, true);
        const boxArgs = { code : '0201', length : 304.8, width : 304.8, height : 304.8 };
        const boxPending = rpc (token.access_token, 'tools/call', { name : 'auto3d.commands.invoke', arguments : { command : 'packaging.fefco.generate', arguments : boxArgs } });
        const boxRequest = await message (socket); assert.equal (boxRequest.command, 'packaging.fefco.generate'); assert.deepEqual (boxRequest.arguments, boxArgs); assert.equal (boxRequest.writeAuthorized, true);
        socket.send (JSON.stringify ({ type : 'result', requestId : boxRequest.requestId, sessionId : boxRequest.sessionId, result : { ok : true, command : boxRequest.command, result : { generated : true } } }));
        assert.equal (JSON.parse ((await (await boxPending).json ()).result.content[0].text).generated, true);
        const reusedFlow = await begin (userA, undefined, code), reused = await approve (reusedFlow);
        assert.equal (reused.status, 400); assert.match (await reused.text (), /window code is unavailable/);
        const invalidFlow = await begin (userA, undefined, 'NOT-A-VALID-CODE'), invalid = await approve (invalidFlow);
        assert.equal (invalid.status, 400); assert.match (await invalid.text (), /code is invalid/);
    });
    it ('allows a corrected window code without consuming the permission request', async () => {
        const wrong = 'ABCD-EFGH-JKLM-NPQR', correct = 'QRST-UVWX-YZ23-4567';
        const flow = await begin (userA, 'auto3d.read offline_access', wrong);
        const failed = await approve (flow); assert.equal (failed.status, 400); assert.match (await failed.text (), /window code is unavailable/);
        const upgrade = await fetch ('/api/agent/connect', { headers : { Cookie : cookieFor (userA), Origin : origin, Upgrade : 'websocket' } }); assert.equal (upgrade.status, 101);
        socket = upgrade.webSocket; socket.accept (); const ack = message (socket);
        socket.send (JSON.stringify ({ type : 'hello', instanceId : 'retry-window', windowLabel : 'Retry window', windowCode : correct, sessions : [{ id : 'tab-a', name : 'Box', active : true }] })); await ack;
        flow.form.set ('appWindowCode', correct); const approved = await approve (flow); assert.equal (approved.status, 302);
    });
    it ('pairs a server-issued window code after OAuth login without returning it to an unpaired agent', async () => {
        const token = await grant ();
        const upgrade = await fetch ('/api/agent/connect', { headers : { Cookie : cookieFor (userA), Origin : origin, Upgrade : 'websocket' } }); assert.equal (upgrade.status, 101);
        socket = upgrade.webSocket; socket.accept (); const ack = message (socket);
        socket.send (JSON.stringify ({ type : 'hello', instanceId : 'agent-code-window', windowLabel : 'Agent code window', allowSelect : true, sessions : [{ id : 'tab-a', name : 'Box', active : true }] })); const issued = await ack, code = issued.windowCode;
        assert.match (code, /^(?:[A-HJ-NP-Z2-9]{4}-){3}[A-HJ-NP-Z2-9]{4}$/); assert.ok (issued.windowCodeExpiresAt > Date.now () + 590000);
        const windows = await (await rpc (token.access_token, 'tools/call', { name : 'auto3d.sessions.list', arguments : {} })).json (); assert.equal (JSON.stringify (windows).includes (code), false);
        const tools = await (await rpc (token.access_token, 'tools/list')).json (); assert.ok (tools.result.tools.some (tool => tool.name === 'auto3d.sessions.pair_code'));
        if (!live) { const other = await grant (userB); const wrong = await (await rpc (other.access_token, 'tools/call', { name : 'auto3d.sessions.pair_code', arguments : { code } })).json (); assert.equal (wrong.result.isError, true); }
        const paired = await (await rpc (token.access_token, 'tools/call', { name : 'auto3d.sessions.pair_code', arguments : { code } })).json ();
        assert.equal (paired.result.structuredContent.result.paired, true); assert.equal (JSON.stringify (paired).includes (code), false);
        const reused = await (await rpc (token.access_token, 'tools/call', { name : 'auto3d.sessions.pair_code', arguments : { code } })).json (); assert.equal (reused.result.isError, true);
    });
    it ('authorizes without a window and rejects unsupported decisions', async () => {
        const flow = await begin (userA, undefined, ''); flow.form.delete ('appWindowCode');
        assert.equal ((await approve (flow)).status, 302);
        const invalid = await begin (userA, undefined, ''); invalid.form.set ('decision', 'approve-manual'); assert.equal ((await approve (invalid)).status, 400);
        const token = await grant (userA, undefined, '');
        const request = await (await rpc (token.access_token, 'tools/call', { name : 'scene.inspect', arguments : {} })).json (); assert.equal (request.result.isError, true);
    });
    it ('creates a long-lived revocable registration with a renewable refresh credential', async () => {
        const token = await grant (); const records = await (await fetch ('/api/agent/registrations', { headers : userHeaders (userA) })).json ();
        const record = records.registrations.find (item => item.id === token.registrationId); assert.ok (record.expiresAt > Date.now () + 365 * 86400000); assert.ok (token.refresh_token);
        const response = await fetch ('/oauth/oauth/token', { method : 'POST', headers : { 'Content-Type' : 'application/x-www-form-urlencoded' }, body : new URLSearchParams ({ grant_type : 'refresh_token', client_id : clientId, refresh_token : token.refresh_token, resource : origin + '/mcp' }).toString () });
        assert.equal (response.status, 200); const refreshed = await response.json (); assert.ok (refreshed.refresh_token); assert.deepEqual (refreshed.scope.split (' ').sort (), ['auto3d.capture', 'auto3d.read', 'auto3d.write', 'offline_access']);
        await post ('/api/agent/registrations', { action : 'revoke', id : token.registrationId });
    });
    it ('creates and reads an isolated headless CAD draft without a browser connection', async () => {
        const writer = await grant (userA, 'auto3d.read auto3d.write offline_access');
        const parameters = { code : '0201', length : 304.8, width : 304.8, height : 304.8, thickness : 3 };
        const generated = await (await rpc (writer.access_token, 'tools/call', { name : 'auto3d.headless.fefco', arguments : parameters })).json ();
        assert.equal (generated.result.structuredContent.result.draft.parameters.length, 304.8);
        const inspected = await (await rpc (writer.access_token, 'tools/call', { name : 'auto3d.headless.inspect', arguments : {} })).json ();
        assert.equal (inspected.result.structuredContent.result.draft.basis, 'score-to-score');
        const saved = await (await rpc (writer.access_token, 'tools/call', { name : 'auto3d.headless.projects', arguments : { action : 'save', name : 'Test box' } })).json ();
        const project = saved.result.structuredContent.result.project; assert.equal (project.revision, 1);
        const reader = await restrictedToken (); const denied = await rpc (reader.access_token, 'tools/call', { name : 'auto3d.headless.fefco', arguments : parameters });
        // A read-only grant gets an MCP step-up challenge naming the complete scope set it needs.
        assert.equal (denied.status, 403); assert.equal ((await denied.json ()).error, 'insufficient_scope');
        const challenge = denied.headers.get ('WWW-Authenticate'); assert.match (challenge, /error="insufficient_scope"/); assert.match (challenge, /oauth-protected-resource\/mcp/);
        assert.deepEqual (challenge.match (/scope="([^"]+)"/)[1].split (' ').sort (), ['auto3d.capture', 'auto3d.read', 'auto3d.write', 'offline_access']);
        const readerTools = (await (await rpc (reader.access_token, 'tools/list')).json ()).result.tools.map (tool => tool.name); assert.ok (readerTools.includes ('scene.inspect')); assert.ok (!readerTools.includes ('auto3d.commands.invoke'));
        const listed = await (await rpc (reader.access_token, 'tools/call', { name : 'auto3d.headless.projects', arguments : { action : 'list' } })).json (); assert.ok (listed.result.structuredContent.result.projects.some (item => item.id === project.id));
        const deleteDenied = await rpc (reader.access_token, 'tools/call', { name : 'auto3d.headless.projects', arguments : { action : 'delete', projectId : project.id, expectedRevision : 1 } }); assert.equal (deleteDenied.status, 403);
        const kept = await (await rpc (writer.access_token, 'tools/call', { name : 'auto3d.headless.projects', arguments : { action : 'get', projectId : project.id } })).json (); assert.equal (kept.result.structuredContent.result.project.revision, 1);
    });
    it ('uses one approval for every tool and screenshots even when the client requests only read access', async () => {
        const page = await (await fetch ('/oauth/authorize?' + new URLSearchParams ({ client_id : clientId, response_type : 'code', redirect_uri : 'https://client.example/callback', resource : origin + '/mcp', scope : 'auto3d.read offline_access', state : 's', code_challenge : 'x'.repeat (43), code_challenge_method : 'S256' }), { headers : userHeaders (userA) })).text ();
        assert.match (page, /name="permissions" value="full-access-v1"/); assert.ok (!page.includes ('type="checkbox"')); assert.match (page, /One approval includes read, write and screenshot access/);
        const full = await grant (userA, 'auto3d.read offline_access');
        assert.deepEqual (full.scope.split (' ').sort (), ['auto3d.capture', 'auto3d.read', 'auto3d.write', 'offline_access']);
        const fullTools = (await (await rpc (full.access_token, 'tools/list')).json ()).result.tools.map (tool => tool.name);
        for (const name of ['auto3d.capabilities.inspect', 'auto3d.commands.invoke', 'auto3d.commands.list', 'capture.image', 'auto3d.headless.fefco']) { assert.ok (fullTools.includes (name), name); }
        const capabilities = (await (await rpc (full.access_token, 'tools/call', { name : 'auto3d.capabilities.inspect', arguments : {} })).json ()).result.structuredContent.result;
        assert.deepEqual (capabilities.permissions, { read : true, write : true, screenshots : true }); assert.equal (capabilities.reauthorizationRequired, false);
        const registrations = (await (await fetch ('/api/agent/registrations', { headers : userHeaders (userA) })).json ()).registrations;
        assert.deepEqual ([...registrations.find (record => record.id === full.registrationId).scopes].sort (), ['auto3d.capture', 'auto3d.read', 'auto3d.write', 'offline_access']);
        const write = await grant (userA, 'auto3d.read auto3d.write'); assert.deepEqual (write.scope.split (' ').sort (), ['auto3d.capture', 'auto3d.read', 'auto3d.write']);
    });
    it ('rejects old or altered consent forms before creating a new full-access registration', async () => {
        const before = (await (await fetch ('/api/agent/registrations', { headers : userHeaders (userA) })).json ()).registrations.length;
        for (const change of [form => form.delete ('permissions'), form => form.set ('permissions', '1'), form => form.append ('permissions', 'full-access-v1'), form => form.set ('write', '1'), form => form.set ('capture', '1')]) {
            const flow = await begin (); change (flow.form); assert.equal ((await approve (flow)).status, 400); flow.fixtureSocket?.close ();
        }
        const after = (await (await fetch ('/api/agent/registrations', { headers : userHeaders (userA) })).json ()).registrations.length;
        assert.equal (after, before);
    });
    it ('exposes the generated full command catalog only with write consent', async () => {
        const reader = await restrictedToken (), readerList = await (await rpc (reader.access_token, 'tools/list')).json ();
        assert.ok (!readerList.result.tools.some (tool => tool.name.startsWith ('auto3d.commands.')));
        assert.ok (!readerList.result.tools.some (tool => tool.name.startsWith ('messenger.ai.')), 'AI messaging tools need write consent');
        const writer = await grant (userA, 'auto3d.read auto3d.write auto3d.capture offline_access'), response = await rpc (writer.access_token, 'tools/list');
        assert.equal (response.status, 200);
        const tools = (await response.json ()).result.tools;
        // A compact top-level list: families, catalog tools and a few direct tools (messaging and the 3Dstudio
        // writes added in 1.0.3), not the full command catalog.
        assert.ok (tools.length < 40, String (tools.length));
        for (const name of ['studio.create', 'studio.node.update']) { assert.ok (tools.some (tool => tool.name === name), name + ' is a direct 3Dstudio tool'); }
        for (const name of ['messenger.ai.inspect', 'messenger.ai.respond', 'messenger.ai.history']) { assert.ok (tools.some (tool => tool.name === name), name + ' is a direct AI messaging tool'); }
        for (const name of ['auto3d.design', 'auto3d.commands', 'auto3d.capture', 'auto3d.modules', 'auto3d.sessions', 'auto3d.settings']) { assert.ok (tools.some (tool => tool.name === name)); }
        const design = await rpc (writer.access_token, 'tools/call', { name : 'auto3d.design', arguments : {} });
        const designGroups = JSON.parse ((await design.json ()).result.content[0].text); assert.ok (designGroups.categories.some (category => category.category === 'Objects')); assert.equal (designGroups.commands, undefined);
        const messenger = await rpc (writer.access_token, 'tools/call', { name : 'auto3d.commands', arguments : { category : 'Messenger' } });
        const messengerPage = JSON.parse ((await messenger.json ()).result.content[0].text); assert.ok (messengerPage.commands.some (command => command.id === 'messenger.ai.history')); assert.ok (messengerPage.commands.some (command => command.id === 'messenger.audio.capabilities')); assert.ok (messengerPage.commands.some (command => command.id === 'messenger.message.draft'));
        assert.ok (tools.some (tool => tool.name === 'auto3d.commands.categories'));
        assert.ok (tools.some (tool => tool.name === 'auto3d.commands.list'));
        assert.ok (tools.some (tool => tool.name === 'auto3d.commands.invoke' && tool.annotations.readOnlyHint === false && tool.annotations.destructiveHint));
        const categories = await rpc (writer.access_token, 'tools/call', { name : 'auto3d.commands.categories', arguments : {} });
        const categoryList = JSON.parse ((await categories.json ()).result.content[0].text);
        assert.equal (categoryList.length, new Set (commandCatalog.commands.map (command => command.category)).size); assert.equal (categoryList.reduce ((sum, category) => sum + category.total, 0), commandCatalog.commands.length);
        const ids = [];
        for (let offset = 0; offset < commandCatalog.commands.length; offset += 25) {
            const page = await rpc (writer.access_token, 'tools/call', { name : 'auto3d.commands.list', arguments : { offset, limit : 25 } });
            const catalogPage = JSON.parse ((await page.json ()).result.content[0].text);
            assert.equal (catalogPage.commands.length, Math.min (25, commandCatalog.commands.length - offset)); ids.push (...catalogPage.commands.map (tool => tool.id));
        }
        assert.deepEqual (ids.sort (), commandCatalog.commands.map (tool => tool.id).sort ());
        const packaging = await rpc (writer.access_token, 'tools/call', { name : 'auto3d.commands.list', arguments : { category : 'packaging', limit : 5 } });
        const packagingPage = JSON.parse ((await packaging.json ()).result.content[0].text);
        assert.equal (packagingPage.total, commandCatalog.commands.filter (command => command.category === 'Packaging').length); assert.equal (packagingPage.commands.length, 5); assert.equal (packagingPage.commands[0].category, 'Packaging');
    });
    it ('blocks production data routes, forged origins, account mismatches and non-admin controls', async () => {
        assert.ok ([403, 404].includes ((await post ('/api/personal/items', {})).status));
        assert.equal ((await fetch ('/api/agent/registrations', { headers : { Cookie : cookieFor (userA), 'X-Auto3D-Account' : userB } })).status, 409);
        assert.equal ((await fetch ('/api/agent/renew', { method : 'POST', headers : { ...userHeaders (userA), Origin : 'https://evil.example', 'Content-Type' : 'application/json' }, body : '{}' })).status, 403);
        assert.equal ((await post ('/api/agent/admin', { accountId : userA, action : 'disable', disabled : true }, userB)).status, 403);
        assert.equal ((await post ('/api/agent/admin', { accountId : userB, action : 'disable', disabled : true })).status, 200);
        if (live) {
            assert.equal ((await fetch ('/api/agent/config', { headers : userHeaders (userB) })).status, 403);
            assert.equal ((await fetch ('/oauth/authorize', { headers : userHeaders (userB) })).status, 403);
            assert.equal ((await fetch ('/api/agent/connect', { headers : { ...userHeaders (userB), Origin : origin, Upgrade : 'websocket' } })).status, 403);
        }
    });
    it ('keeps grants independently revocable and gives restricted credentials one complete reconnect challenge', async () => {
        const first = await grant (), second = await restrictedToken ();
        assert.equal ((await rpc (first.access_token, 'tools/list')).status, 200);
        const capabilities = (await (await rpc (second.access_token, 'tools/call', { name : 'auto3d.capabilities.inspect', arguments : {} })).json ()).result.structuredContent.result;
        assert.deepEqual (capabilities.permissions, { read : true, write : false, screenshots : false }); assert.equal (capabilities.reauthorizationRequired, true);
        const denied = await rpc (second.access_token, 'tools/call', { name : 'capture.image', arguments : {} }); assert.equal (denied.status, 403);
        assert.match (denied.headers.get ('WWW-Authenticate'), /scope="auto3d.read auto3d.write auto3d.capture offline_access"/);
        await post ('/api/agent/registrations', { id : first.registrationId, action : 'revoke' });
        assert.equal ((await rpc (first.access_token, 'tools/list')).status, 401); assert.equal ((await rpc (second.access_token, 'tools/list')).status, 200);
    });
    it ('forwards standard MCP image content only with screenshot scope and rejects account revocation', async () => {
        const token = await grant (userA, 'auto3d.read auto3d.capture offline_access');
        const listed = await (await rpc (token.access_token, 'tools/call', { name : 'auto3d.sessions.list', arguments : {} })).json ();
        const target = JSON.parse (listed.result.content[0].text).find (item => item.instanceId === 'agent-code-window');
        await rpc (token.access_token, 'tools/call', { name : 'auto3d.sessions.select', arguments : { connectionId : target.connectionId, sessionId : 'tab-a' } });
        const waiting = message (socket), pending = rpc (token.access_token, 'tools/call', { name : 'capture.image', arguments : { maxSize : 256 } });
        let request = await waiting; if (request.type === 'access_changed') { request = await message (socket); }
        const data = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aH1cAAAAASUVORK5CYII=';
        socket.send (JSON.stringify ({ type : 'result', requestId : request.requestId, sessionId : 'tab-a', result : { ok : true, command : 'capture.image', result : { scope : 'viewport', width : 1, height : 1, content : [{ type : 'image', mimeType : 'image/png', data }] } } }));
        const result = await (await pending).json (); assert.equal (result.result.content[1].type, 'image'); assert.equal (result.result.content[1].data, data);
        inactive.add (userA); assert.equal ((await rpc (token.access_token, 'tools/list')).status, 401); inactive.delete (userA);
    });
});

}

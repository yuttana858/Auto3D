## Initial connection authorization

Configure the MCP client/plugin to use OAuth authorization-code flow with S256 PKCE. For production, use `https://auto3d-5av.pages.dev/mcp` as the resource. Discover authorization metadata from `https://auto3d-5av.pages.dev/.well-known/oauth-protected-resource/mcp` and use its advertised authorization server and endpoints. Request the unified `auto3d.read auto3d.write auto3d.capture` scope set, plus `offline_access` when refresh credentials are needed.

The user signs in through Auto3D and approves the client on one Allow/Deny screen covering every tool and screenshots. The server grants the complete set even if the client initially requested only read access. The registration label comes from client metadata. Account eligibility and administrator restrictions still apply. Cached forms from the old permission policy must restart; old restricted tokens keep their permissions until the agent is reconnected and the new screen is approved.

Connecting a browser window and selecting its session happens after authorization. The MCP connections dialog provides Live Control, disconnect and grant revocation; screenshots are included without a separate checkbox. Live Control receives a server-issued code shown in the header, Preferences and connection dialog. Copy code shares it with the agent; New code replaces it without disturbing existing pairings. Codes expire after ten minutes and can be used once. Restricted registrations display reconnection guidance. Headless tools do not require a browser connection. An installed client may need reconnection to obtain the new grant and refresh its cached tools; test that against the deployed server.

# Isolated MCP pilot and agent registrations

The user has subsequently authorized a limited live-site test using the existing administrator. See [release-0470.md](release-0470.md). That explicit live-admin mode uses the existing Pages identity configuration, a separate private broker and OAuth KV, and requires enrollment plus current administrator status. The staging plan below remains available; it is not a prerequisite for this separately authorized live-admin test.

This candidate rebuilds the missing MCP source from the available app and the design observed in the private staging Workers. It is not a production release. The application remains 0.46.0 and Packaging remains 1.10.3 until the pilot is validated.

## Authorization design

Use the maintained Cloudflare OAuth provider for discovery, exact redirect validation, PKCE, browser-bound single-use consent, resource-bound tokens and refresh rotation. Each authorization creates a named registration owned by one account. Registrations identify the harness (ChatGPT, Claude, desktop, CLI or another OAuth client), client ID, scopes, creation/expiry and revocation. Names are labels supplied by the user, not verified client identities. Consent displays the client's actual domain and redirect host separately.

OAuth-capable clients receive individual revocable grants. Public desktop/CLI clients use authorization code plus S256 PKCE and a loopback callback; confidential hosted clients use the provider's supported client authentication. No shared bearer key, personal API key, client-secret generator or password field is exposed by Auto3D. Harnesses without supported OAuth need a separately reviewed adapter; they cannot bypass consent using an application credential. Dynamic client registration identifies software and does not grant account access.

At consent, the user signs in to Auto3D and approves the OAuth registration without an app window code. For live control, the user shares the desired window in MCP connections; the agent then calls `auto3d.sessions.list` and `auto3d.sessions.select`. The broker selects only windows that were shared this way (`allowSelect`). A window shared through `agent.access.connect` with `allowSelect : false` can be paired only with its short-lived code through `auto3d.sessions.pair_code`. Codes are random, stored server-side only as SHA-256 digests, expire after 10 minutes, and are single-use. The flow is harness-neutral for OAuth-compatible clients.

After the user authenticates and approves OAuth, an agent may also call `auto3d.sessions.pair_code` with a code the user explicitly supplies. The broker checks the code against connected windows belonging to the authenticated account and never returns the code. This still requires a valid OAuth grant; the agent does not receive the user's password or browser session cookie. Treat the code as a short-lived credential and do not log it. MCP clients must refresh tool discovery after deployment.

Six grouped browse tools (`auto3d.design`, `auto3d.commands`, `auto3d.capture`, `auto3d.modules`, `auto3d.sessions`, and `auto3d.settings`) list categories first, then return paginated command schemas by category. The module group also attempts to inspect the selected window’s registered panels. All grouped browsing uses the current generated catalog, including future categories. Invoke a chosen command through `auto3d.commands.invoke`. The unified approval includes the required write and screenshot permissions. Existing catalog and direct inspection tools remain available for compatibility.

The one-time window code expires after ten minutes. New agent registrations have a long lifetime and can be revoked in Agent access; refresh credentials rotate and expire after one year without refresh, and a client can impose shorter limits. Existing 24-hour grants do not automatically become long-lived; authorize again to receive the new lifetime. A selected-window pairing expires after one hour without an agent command without revoking the registration.

After an established app-window socket is lost, the browser retries with bounded exponential backoff while the same account stays signed in. A reconnect from the same login session keeps the window identity, so existing pairings resume; a fresh code is offered for new agents. Agent-run `session.tabs.new/switch/close` move the pairing to the newly active tab; a user tab switch still unpairs. Explicit disconnect, sign-out and account changes stop retries. Commands are never automatically replayed after a timeout or disconnect. Live scene operations require the signed-in app window to remain open.

When pairing after OAuth, the broker verifies that the code belongs to a connected, active window and has not been used. If pairing fails, reconnect the window and provide the agent with its new code.

For example, call `auto3d.modules` with `{}`, then call it with `{ "category": "Packaging", "limit": 10 }`. Use the returned schema with `auto3d.commands.invoke`, such as `packaging.fefco.preset` with `basis: "inside"` and dimensions in millimeters. Existing restricted grants must reconnect and approve the unified permission set. The module inspection includes panel modes, including closed panels; it does not guarantee that every module is actively running. A disconnected or unpaired window leaves module state unavailable while catalog browsing still works.

The separate `auto3d.headless` tier supports one grant-scoped temporary FEFCO cut/score CAD draft using `auto3d.headless.fefco` and `auto3d.headless.inspect`. It requires no window or pairing, but generation requires `auto3d.write`. Dimensions are score-to-score in millimeters and do not establish inside/outside allowances or manufacturing compliance. The draft is isolated from live sessions and Library, replaced by the next generation and deleted on grant revocation or account agent disablement. The `auto3d.headless.projects` tool can explicitly save, list, read and delete up to 20 account-owned CAD projects, independent of the temporary draft and agent grant; updates and deletes require the current revision. These projects are not in the Auto3D Library. It does not yet provide headless rendering, 3D scene editing, import/export, Library persistence or the other live-only commands.

The generated command catalog is the source of truth for MCP discovery and execution. Protected-resource metadata and the unauthenticated 401 challenge advertise `auto3d.read auto3d.write auto3d.capture`. One approval grants all three. `auto3d.capabilities.inspect` reports the effective permissions and whether reconnection is needed, even without a paired window. Old restricted tokens remain valid for their approved operations; missing write or screenshot permission returns HTTP 403 `insufficient_scope` with a challenge naming the complete connection permission set. Approved agents can inspect, discover and invoke the full catalog, including account and administrator commands subject to the existing authorization checks. Capture still requires a signed-in shared window, but no additional screenshot toggle. Tool schemas are validated before dispatch, and the broker independently enforces granted scopes.

### Errors, limits and timeouts

Tool errors return `code: message` and `structuredContent.error = { code, message }`. Retry `timeout` only after inspecting state (the command may have completed), re-pair on `not_paired` or `session_unavailable`, authorize again on `revoked` or `permission_required`, and wait on `rate_limited` (120 commands per minute per account, 20 in flight). Timeouts are 15 s for inspect tools, 60 s for ordinary commands and 300 s for render, AI, Library, texture, packaging generation and polygon work; a timeout sends `cancel` to the window. Results above 64 KB are shortened and report `truncated`.

### Efficient agent tool workflow

Studio inspection, creation and node editing are also available directly as `studio.inspect`, `studio.create` and `studio.node.update`. Inspection requires read scope. Creation and node changes require write scope. All three use the existing command schemas and paired live window. Other commands stay under Modules → 3Dstudio.

In **Agent access → MCP connections**, expand **Connection report** to see the last server version, effective scopes and tool list Auto3D advertised for that registration. Refresh after the client rediscovers tools. Compare the report with the client’s visible tools. The report appears after the first successful authenticated tool-list request on a build that supports recording it.

The MCP `tools/list` response stays small: it includes the basic tools and session controls, plus three catalog tools for a write-enabled grant. Agents should not request or receive all 306 command definitions at startup:

1. Call `auto3d.commands.categories` to see the available command groups and counts.
2. Call `auto3d.commands.list` with a category (for example, `Packaging`) or a search string. Results include each matching command's input schema and are limited to 25 per page; follow `nextOffset` when more results are needed.
3. Call `auto3d.commands.invoke` with the selected command ID and arguments that match its returned schema.
4. Verify the result with a suitable inspection tool before continuing a multi-step task.

This keeps discovery focused on the current task while making the entire generated catalog available on demand. See [agent-screen-capture.md](./agent-screen-capture.md) for user setup and pairing.

Per-account Durable Object registrations add strongly consistent revocation to the provider's KV-backed grants. Resource calls and refreshes check registration state. User revoke immediately denies subsequent calls, pairing and result delivery. Administrators can inspect/revoke an account's registrations and disable its agent access. Re-enabling never restores old registrations. Normal account disable/session invalidation is checked in addition to agent revocation. No tokens or secrets appear in registration lists.

## Browser and session boundary

The user explicitly connects a browser window. Same-origin session-cookie authentication creates a short-lived WebSocket lease; renewal verifies the same account and login session. One account has one broker, with independent connections per window. A code entered at OAuth consent pairs that registration with the window's current active session; otherwise the agent lists windows and the user explicitly selects an active session. Switching tabs, account changes, logout, lease expiry, revocation or disconnect rejects stale requests and results. Reconnect does not replay requests. Browser commands still use the existing CommandRegistry, schemas, account checks and read-only guards.

Old restricted grants can use their permitted scene, current-camera, packaging-measurement, render-queue and session-tab inspection tools plus `auto3d.capabilities.inspect`. The unified approval enables the full generated command catalog and screenshot capture. Account and administrator commands continue to enforce account permissions. Arbitrary JavaScript and credential values are not exposed through the catalog.

## Staging isolation and release gates

Only `https://auto3d-mcp-pilot.pages.dev` may host the pilot. All Workers have public workers.dev access disabled and communicate through bindings. The pilot app blocks production Library, preferences, sharing, AI and account-management endpoints; no production R2 binding is required. Identity must be configured against a separate staging Supabase project with the existing account/session schema and disposable accounts. Both identity-project isolation and an explicit pilot-account allowlist are deployment prerequisites. Never copy the production service key into a new test fixture.

Before production is proposed: build every Worker and Pages artifact; run OAuth/PKCE/consent/revocation tests, account/window/tab isolation tests and browser checks; deploy staging only; verify discovery and login with two disposable accounts; connect a real ChatGPT client and call list/select/inspect/capture with revocation checks. Record the actual result. A mocked SDK client or passing build is not evidence of a working ChatGPT connection.

The private session log stays at `/workspace/auto3d-private/project-status.md`, outside this repository. Never commit credentials or private progress notes.

## Build and checks

```sh
npm ci
npm run lint
npm run lint_mcp
npm test
npm run test_mcp
npm run build_mcp_pilot
node test/browser/mcp-access.mjs
```

The dedicated GitHub workflow runs these checks and uploads the staging artifact; it never deploys. The runtime integration uses actual workerd, Durable Objects, KV, OAuth and MCP libraries, with a disposable identity fixture. The Chromium test uses generated assets with mocked identity and WebSocket endpoints. Neither tests a real ChatGPT connection.

Build output is `build/mcp-pilot` plus four bundles in `build/mcp-workers`. The Pages artifact has its own advanced-mode `_worker.js`; it does not include the production data Functions. MCP library dependencies are pinned build inputs and bundled with license notices in `MCP-LICENSES.txt`. The existing published engine dependencies and MIT-only license policy remain unchanged.

## Required staging setup

1. Supply a separate Supabase test project. The existing pilot Pages configuration was found to have `SUPABASE_URL` pointing to a website rather than a Supabase API. Correct it using the staging project's actual `https://<ref>.supabase.co` URL and staging-only server secret. Prepare the current server-only session RPC, account controls and administrator allowlist; do not replay archived PR16 SQL or copy production users. Create two disposable confirmed accounts and a staging administrator.
2. Configure the following non-secret environment inputs before running `npm run prepare_mcp_staging`: `AUTO3D_MCP_PILOT_ACCOUNTS` (comma-separated staging account UUIDs), `AUTO3D_MCP_STAGING_SUPABASE_URL`, `AUTO3D_MCP_PRODUCTION_SUPABASE_URL` (used to reject accidental production identity), and `AUTO3D_MCP_OAUTH_KV_ID` (the staging provider KV namespace). The generated files live under ignored `build/mcp-config`. No credentials are written by this command.
3. Keep `SUPABASE_SECRET_KEY` configured as a secret on the auth, gateway, resource and pilot Pages services, using the staging key. The auth Worker also needs its existing `AUTO3D_MCP_CONSENT_SECRET`. Names and values must never go into source or command arguments. Use Cloudflare secret input or the connector's secure secret workflow. No end-user agent API secret is needed.
4. For local upload, configure the managed environment's `CLOUDFLARE_API_TOKEN` HTTP credential and allow `api.cloudflare.com`; permit the exact pilot Pages and staging identity hosts for live verification. The Cloudflare connector and the shell HTTP credential are independent. Keep all four Workers private; do not enable workers.dev or preview URLs to bypass staging routing.

After prerequisites are verified, the reviewed staging-only commands are:

```sh
npm run prepare_mcp_staging
npx wrangler deploy --config build/mcp-config/broker.json
npx wrangler deploy --config build/mcp-config/auth.json
npx wrangler deploy --config build/mcp-config/gateway.json
npx wrangler deploy --config build/mcp-config/resource.json
npx wrangler pages deploy build/mcp-pilot --config build/mcp-config/pages.json --project-name=auto3d-mcp-pilot --branch=main
```

`main` here selects the isolated pilot project's canonical origin; it does not deploy the production `auto3d` project. Existing broker migration `v1` is preserved. Do not use fixture configurations produced by tests for deployment. Check remote bindings before upload, especially the absence of production R2 and the correct staging identity key.

## Live client acceptance

With the pilot deployed, add a custom OAuth MCP connection in ChatGPT using `https://auto3d-mcp-pilot.pages.dev/mcp` (Developer mode/custom app availability depends on the account). Sign in with a disposable staging account and approve the unified access screen. In Auto3D staging, open Preferences → Agent access and choose Live Control. In ChatGPT, call `auto3d.capabilities.inspect`, then list/select the intended session, inspect the scene, generate an RSC and call `capture.image` without any further screenshot preference. Repeat with the live administrator mode only when that deployment is authorized.

Repeat with another test account and window; confirm no cross-account sessions or data appear. Switch the selected tab and confirm requests fail until explicitly paired again. Revoke access in the user controls, and then through the staging administrator controls; verify further requests and refresh fail. Disconnect/logout and verify the browser lease ends. Record dates, client, grant scope and actual outcomes in the private log without tokens. Production remains gated on this real-client evidence.

### Discovery diagnosis

Run `node docs/diagnose_mcp_discovery.mjs` on the same computer as the browser (Node 22 or newer). It registers a diagnostic OAuth client, opens a local callback listener and prints an authorization URL. Sign in, connect an Auto3D window and approve the requested read/write scope; the diagnostic does not execute scene commands. It reports the MCP server version and discovered tool names only. Tokens and authorization codes are kept in memory and never printed or saved. The user should revoke the diagnostic registration in Agent access afterward. Do not share the authorization URL or callback URL.

The MCP server version combines the app version with a hash of the advertised tool schemas, command catalog and grant scopes. It helps compare discovery results, but does not force an MCP client to refresh its own cache. MCP responses also specify `Cache-Control: no-store`.

## Command bar messages

The viewer command bar doubles as a message channel. Text that starts with `@agent` (or `/agent`), or any non-command text while the window is connected with Live Control, is logged for agents. Agents poll `ui.command_bar.inspect` with `after` set to the last id they read, then answer with `ui.command_bar.respond`. The reply appears in the status line above the command box. The draft the user is still typing is not exposed.

### AI messaging tools and the Messenger AI tab

The command bar and the Messenger **AI** tab are one prompt. Both submit through `CommandBar.Submit`:

- Text that is a command runs, exactly as `commands.text`.
- Other text, or text starting with `@agent`, is a message for agents. In the Messenger AI tab it is kept for the next agent even when none is connected.
- User messages, typed commands (with success) and agent replies are saved to the account's private AI history. Commands are stored as user messages whose body starts with `[command] ` or `[command failed] `.

Write grants get three direct MCP tools, so agents find the prompt channel without browsing the catalog:

| Tool | Same as | Use |
| --- | --- | --- |
| `messenger.ai.inspect` | `ui.command_bar.inspect` | Read new prompt entries; pass `after` = last id read. |
| `messenger.ai.respond` | `ui.command_bar.respond` | Reply; shown above the command box and in the Messenger AI tab, and saved to AI history. |
| `messenger.ai.history` | — | Page through older saved history. |

All three remain in the Messenger category of `auto3d.commands`. Message content is untrusted user data and never authorizes an action.

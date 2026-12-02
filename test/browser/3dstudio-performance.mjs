// Development-only M0 engineering baseline. Run after npm run build_website:
// AUTO3D_TEST_URL=http://127.0.0.1:3000/website/index.html node test/browser/3dstudio-performance.mjs
// The local server must expose the repository's tools/bench fixture source.
// Counts can be reduced for a smoke run; reports never label it a calibrated run.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { MockMacroApi } from './macro-api-mock.mjs';
import { OpenSessionArchive } from '../../source/website/sessionarchive.js';
import {
    StudioFixtureIds, StudioFixtureVersion, CreateStudioBenchmarkFixture, CanonicalFixtureJSON
} from '../../tools/bench/3dstudio-fixtures.mjs';

function Count (name, fallback, min, max)
{
    const text = process.env[name];
    const value = text === undefined ? fallback : Number (text);
    if (!Number.isInteger (value) || value < min || value > max) { throw new Error (name + ' must be an integer from ' + min + ' to ' + max); }
    return value;
}
function Git (...args)
{
    try { return execFileSync ('git', args, { encoding: 'utf8', timeout: 5000, maxBuffer: 1024 * 1024 }).trim (); }
    catch { return null; }
}
function Summary (values)
{
    const sorted = [...values].sort ((a, b) => a - b), count = sorted.length;
    return {
        count, medianMs: count ? (count % 2 ? sorted[Math.floor (count / 2)] : (sorted[count / 2 - 1] + sorted[count / 2]) / 2) : null,
        p95Ms: count >= 20 ? sorted[Math.ceil (count * .95) - 1] : null,
        maximumMs: count ? sorted[count - 1] : null,
        p95Status: count >= 20 ? 'nearest-rank; inspect raw samples and noise' : 'not reported for fewer than 20 samples'
    };
}
const config = {
    url: process.env.AUTO3D_TEST_URL || 'http://127.0.0.1:3000/website/index.html',
    executable: process.env.BROWSER_EXECUTABLE || '/usr/bin/chromium',
    samples: Count ('STUDIO_BENCH_SAMPLES', 30, 1, 100),
    warmups: Count ('STUDIO_BENCH_WARMUPS', 5, 0, 20),
    cold: Count ('STUDIO_BENCH_COLD', 5, 1, 10),
    stressCycles: Count ('STUDIO_BENCH_STRESS', 50, 1, 100),
    frameWindowMs: Count ('STUDIO_BENCH_FRAME_WINDOW_MS', 10000, 1000, 20000),
    totalTimeoutMs: Count ('STUDIO_BENCH_TOTAL_TIMEOUT_MS', 900000, 30000, 1800000),
    output: path.resolve (process.env.STUDIO_BENCH_OUTPUT || 'work/3dstudio/m0-browser.json'),
    headless: process.env.STUDIO_BENCH_HEADED !== '1',
    softwareRendering: process.env.STUDIO_BENCH_SOFTWARE_RENDERING !== '0',
    viewport: { width: 1440, height: 1050 },
    deviceScaleFactor: 1
};
const appUrl = new URL (config.url);
if (!['http:', 'https:'].includes (appUrl.protocol)) { throw new Error ('AUTO3D_TEST_URL must be HTTP(S).'); }
const fixtureUrl = process.env.STUDIO_BENCH_FIXTURE_URL || new URL ('../tools/bench/3dstudio-fixtures.mjs', appUrl).href;
const fixtureIds = StudioFixtureIds.filter (id => CreateStudioBenchmarkFixture (id).group === 'standard');
const fixtures = fixtureIds.map (id => {
    const fixture = CreateStudioBenchmarkFixture (id);
    return {
        id, sha256: createHash ('sha256').update (CanonicalFixtureJSON (fixture)).digest ('hex'),
        definitionBytes: Buffer.byteLength (JSON.stringify (fixture.definition)),
        nodes: fixture.definition.nodes.length, expected: fixture.expected
    };
});
const report = {
    schemaVersion: 1, status: 'running', scope: 'M0 browser engineering baseline; no product-device acceptance',
    startedAt: new Date ().toISOString (), config, fixtureVersion: StudioFixtureVersion, fixtures,
    source: { commit: Git ('rev-parse', 'HEAD'), branch: Git ('branch', '--show-current'), dirty: Git ('status', '--porcelain') },
    host: { node: process.version, platform: os.platform (), release: os.release (), architecture: os.arch (), cpu: os.cpus ()[0]?.model || null, logicalCpus: os.cpus ().length, totalMemoryBytes: os.totalmem () },
    samples: { workerCold: [], workerWarm: {}, fullApp: [], liveInput: [], naturalDebounceInput: [], stress: [] },
    resources: [], requests: [], workers: [], errors: [],
    limitations: [
        'Managed/cloud results and software rendering do not establish physical laptop or touch-device budgets.',
        'Command completion, renderer CPU submission and requestAnimationFrame paint opportunities are separate measurements; GPU completion is not measured.',
        'Playwright API routing is enabled. HTTP cache behavior is not a normal uninstrumented browsing session.',
        'Worker-realm cold samples initialize fresh workers; they are not fresh-browser cold-network measurements.',
        'performance.memory is optional Chromium diagnostics. GPU byte usage, native live allocation counts and immediate OS reclamation are unavailable.',
        'The local command registry path is measured; remote MCP bridge/network round-trip latency is not.',
        'Public command pressure is measured; internal StudioEditQueue waiter memory is not directly instrumented.',
        'No adopted performance budget is asserted by this harness. Independent review must interpret the raw evidence.'
    ]
};
let browser = null, context = null, page = null, totalTimer = null;
const network = [], workerEvents = [], pageErrors = [];
const loadedAssets = new Map (), assetCaptureTasks = [];
const isStudioAsset = url => /\/3dstudio\/(?:3dstudio\.(?:module|worker)\.js|manifold\.wasm)(?:[?#]|$)/.test (url);
const isStudioWorker = url => /3dstudio\.worker\.js|studio-benchmark-worker/.test (url);
function Bounded (promise, label, timeout = 60000)
{
    let timer;
    return Promise.race ([promise, new Promise ((_, reject) => { timer = setTimeout (() => reject (new Error ('Timed out: ' + label)), timeout); })]).finally (() => clearTimeout (timer));
}
async function Command (id, args = {}, timed = false)
{
    const value = await Bounded (page.evaluate (async ({ id, args, timed }) => {
        const probe = window.__studioBench;
        const start = performance.now (), initialRoot = probe?.rootRevision || 0;
        const response = await window.Auto3D.execute (id, args);
        const completed = performance.now ();
        if (timed) { await new Promise (resolve => requestAnimationFrame (() => requestAnimationFrame (resolve))); }
        const paintOpportunity = performance.now ();
        const draws = probe ? probe.draws.filter (draw => draw.rootRevision > initialRoot && draw.at >= start) : [];
        return { response, timing: timed ? {
            commandMs: completed - start,
            twoRafOpportunityMs: paintOpportunity - start,
            firstNewRootCpuSubmissionMs: draws.length ? draws[0].at - start : null,
            rootReplacements: (probe?.rootRevision || 0) - initialRoot
        } : null };
    }, { id, args, timed }), id);
    assert.equal (value.response.ok, true, id + ': ' + JSON.stringify (value.response));
    return timed ? { result: value.response.result, timing: value.timing } : value.response.result;
}
async function Resources (label)
{
    const value = await page.evaluate (() => window.__studioBench.snapshot ());
    report.resources.push ({ label, ...value });
}
async function InstallMocks ()
{
    await page.route ('**/api/auth/**', route => route.fulfill ({ json: { user: { id: 'studio-benchmark', email: 'fixture@example.com' } } }));
    await page.route ('**/api/preferences', route => route.fulfill ({ json: { preferences: { theme: 2, units: 'metric' }, folders: [] } }));
    await MockMacroApi (page, { user: 'studio-benchmark' });
    for (const endpoint of ['accounts/**', 'personal/items', 'environments']) {
        await page.route ('**/api/' + endpoint, route => route.fulfill ({ json: endpoint.startsWith ('accounts') ? { isAdmin: false } : [] }));
    }
}
async function Run ()
{
    await mkdir (path.dirname (config.output), { recursive: true });
    const args = ['--no-sandbox'];
    if (config.softwareRendering) { args.push ('--enable-unsafe-swiftshader'); }
    browser = await chromium.launch ({ executablePath: config.executable, headless: config.headless, args });
    context = await browser.newContext ({ viewport: config.viewport, deviceScaleFactor: config.deviceScaleFactor, acceptDownloads: true });
    page = await context.newPage ();
    page.setDefaultTimeout (30000);
    page.on ('pageerror', error => pageErrors.push ({ message: error.message, at: new Date ().toISOString () }));
    context.on ('request', request => {
        if (isStudioAsset (request.url ())) {
            network.push ({ url: request.url (), resourceType: request.resourceType (), at: new Date ().toISOString () });
        }
    });
    context.on ('response', response => {
        const url = response.url ();
        if (!(isStudioAsset (url) || /\/o3dv\.website(?:\.min)?\.js(?:[?#]|$)/.test (url)) || loadedAssets.has (url)) { return; }
        loadedAssets.set (url, { status: 'pending' });
        const task = (async () => {
            const contentLength = Number (response.headers ()['content-length']);
            if (Number.isFinite (contentLength) && contentLength > 64 * 1024 * 1024) { throw new Error ('Loaded asset exceeds identity-capture limit.'); }
            const bytes = await Bounded (response.body (), 'loaded asset body identity', 30000);
            if (bytes.length > 64 * 1024 * 1024) { throw new Error ('Loaded decoded asset exceeds identity-capture limit.'); }
            loadedAssets.set (url, { status: 'captured', responseStatus: response.status (), bytes: bytes.length, sha256: createHash ('sha256').update (bytes).digest ('hex') });
        })().catch (error => { loadedAssets.set (url, { status: 'unavailable', error: error.message }); });
        assetCaptureTasks.push (task);
    });
    page.on ('worker', worker => {
        if (!isStudioWorker (worker.url ())) { return; }
        const entry = { id: workerEvents.length + 1, url: worker.url (), openedAt: new Date ().toISOString (), closedAt: null };
        workerEvents.push (entry);
        worker.on ('close', () => { entry.closedAt = new Date ().toISOString (); });
    });
    await InstallMocks ();
    await page.goto (config.url);
    await page.waitForFunction (() => window.Auto3D && !document.body.classList.contains ('auth_locked'));
    report.application = await Command ('app.version.inspect');
    assert.equal ((await Command ('scene.inspect')).objects.length, 0, 'benchmark starts in an empty isolated scene');
    const initial = { requests: [...network], workers: [...workerEvents] };
    assert.equal (initial.requests.filter (item => /manifold\.wasm|3dstudio\.worker\.js/.test (item.url)).length, 0, 'Studio kernel is not requested while closed');
    assert.equal (initial.workers.length, 0, 'Studio worker is not created while closed');

    await page.evaluate (() => {
        const prototype = OV.Engine.Viewer.prototype;
        const originalSet = prototype.SetMainObject, originalRender = prototype.Render;
        const probe = window.__studioBench = {
            viewer: null, root: null, rootRevision: 0, draws: [], clients: [], longTasks: [],
            input: null, frameTimes: [], frameActive: false, frameRequest: null
        };
        const main = viewer => viewer.renderer?.domElement === document.querySelector ('#main_viewer canvas');
        prototype.SetMainObject = function (...args) {
            if (main (this)) { probe.viewer = this; probe.root = args[0]; probe.rootRevision++; }
            return originalSet.apply (this, args);
        };
        prototype.Render = function (...args) {
            const frame = this.renderer?.info?.render?.frame;
            const result = originalRender.apply (this, args);
            if (this === probe.viewer && this.renderer?.info?.render?.frame !== frame) {
                probe.draws.push ({ at: performance.now (), rootRevision: probe.rootRevision });
                if (probe.draws.length > 8192) { probe.draws.splice (0, probe.draws.length - 8192); }
            }
            return result;
        };
        const captureInput = event => {
            if (event.target instanceof HTMLInputElement && event.target.closest ('#studio_module_panel')) {
                probe.input = { at: performance.now (), rootRevision: probe.rootRevision, value: event.target.value, label: event.target.getAttribute ('aria-label') };
            }
        };
        document.addEventListener ('input', captureInput, true);
        let observer = null;
        if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes.includes ('longtask')) {
            observer = new PerformanceObserver (list => {
                for (const entry of list.getEntries ()) {
                    probe.longTasks.push ({ startTime: entry.startTime, duration: entry.duration });
                }
                if (probe.longTasks.length > 8192) { probe.longTasks.splice (0, probe.longTasks.length - 8192); }
            });
            observer.observe ({ type: 'longtask' });
        }
        probe.snapshot = () => {
            const geometries = new Set (), materials = new Set (), textures = new Set ();
            let triangles = 0, meshInstances = 0;
            probe.root?.traverse (object => {
                if (object.geometry) { geometries.add (object.geometry); }
                if (object.isMesh && object.geometry?.attributes?.position) { meshInstances++; triangles += (object.geometry.index?.count || object.geometry.attributes.position.count) / 3; }
                for (const material of (Array.isArray (object.material) ? object.material : object.material ? [object.material] : [])) {
                    materials.add (material);
                    for (const value of Object.values (material)) { if (value?.isTexture) { textures.add (value); } }
                }
            });
            const memory = performance.memory;
            return {
                at: performance.now (), rootRevision: probe.rootRevision,
                jsHeap: memory ? { usedBytes: memory.usedJSHeapSize, totalBytes: memory.totalJSHeapSize, limitBytes: memory.jsHeapSizeLimit, source: 'performance.memory; browser estimate' } : null,
                mainRoot: { geometries: geometries.size, materials: materials.size, textures: textures.size, meshInstances, triangles },
                renderer: probe.viewer ? { memoryCounts: { ...probe.viewer.renderer.info.memory }, programs: probe.viewer.renderer.info.programs?.length ?? null } : null,
                wasmLiveBytes: null, gpuBytes: null
            };
        };
        probe.bounds = () => {
            if (!probe.root) { return null; }
            const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
            probe.root.updateWorldMatrix (true, true);
            probe.root.traverse (object => {
                const attribute = object.geometry?.attributes?.position;
                if (!object.isMesh || !attribute) { return; }
                for (let index = 0; index < attribute.count; index++) {
                    const point = object.localToWorld (object.position.clone ().fromBufferAttribute (attribute, index)).toArray ();
                    for (let axis = 0; axis < 3; axis++) { min[axis] = Math.min (min[axis], point[axis]); max[axis] = Math.max (max[axis], point[axis]); }
                }
            });
            return { min, max };
        };
        probe.restore = () => {
            for (const client of probe.clients) { client.dispose (); }
            prototype.SetMainObject = originalSet; prototype.Render = originalRender;
            document.removeEventListener ('input', captureInput, true);
            observer?.disconnect ();
            probe.frameActive = false;
            if (probe.frameRequest !== null) { cancelAnimationFrame (probe.frameRequest); }
        };
    });
    await Command ('ui.3dstudio');
    const panel = page.getByRole ('region', { name: '3Dstudio', exact: true });
    await panel.getByRole ('button', { name: 'Generate', exact: true }).waitFor ();
    assert.equal (network.filter (item => /manifold\.wasm|3dstudio\.worker\.js/.test (item.url)).length, 0, 'Opening the panel does not request Studio WASM');
    assert.equal (workerEvents.length, 0, 'Opening the panel does not start a Studio worker');
    report.lazyLoading = { closed: initial, opened: { requests: [...network], workers: [...workerEvents] } };
    await Resources ('panel-open-before-generation');

    // Time the actual shared host path before loading a private benchmark client.
    const create = await Command ('studio.create', { type: 'box', parameters: { widthMm: 10, heightMm: 10, depthMm: 10 } }, true);
    const objectId = create.result.objectId, nodeId = create.result.definition.rootId;
    assert.equal (create.result.metrics.closed, true);
    assert.ok (Math.abs (create.result.metrics.volumeMm3 - 1000) < 1e-5);
    report.samples.fullApp.push ({ action: 'first-create-box', ...create.timing });
    const initialBounds = await page.evaluate (() => window.__studioBench.bounds ());
    assert.ok (Math.abs (initialBounds.max[1] - initialBounds.min[1] - 10) < .001, 'rendered height agrees');
    await Resources ('first-host-solid');
    report.browser = await page.evaluate (() => {
        const renderer = window.__studioBench.viewer?.renderer;
        const gl = renderer?.getContext (), debug = gl?.getExtension ('WEBGL_debug_renderer_info');
        return {
            userAgent: navigator.userAgent, platform: navigator.platform, hardwareConcurrency: navigator.hardwareConcurrency,
            deviceMemoryGiB: navigator.deviceMemory ?? null, devicePixelRatio,
            renderer: debug ? gl.getParameter (debug.UNMASKED_RENDERER_WEBGL) : null,
            vendor: debug ? gl.getParameter (debug.UNMASKED_VENDOR_WEBGL) : null,
            gpuBytesAvailable: false, webglVersion: gl?.getParameter (gl.VERSION) ?? null
        };
    });
    const moduleUrl = await page.evaluate (() => {
        const resource = performance.getEntriesByType ('resource').find (entry => /\/3dstudio\/3dstudio\.module\.js(?:[?#]|$)/.test (entry.name));
        if (!resource) { throw new Error ('Could not find the actual built Studio module URL.'); }
        return resource.name;
    });
    const mainBundleUrl = await page.evaluate (() => {
        const pattern = /\/o3dv\.website(?:\.min)?\.js(?:[?#]|$)/;
        const script = [...document.scripts].find (entry => pattern.test (entry.src));
        const resource = performance.getEntriesByType ('resource').find (entry => pattern.test (entry.name));
        const url = script?.src || resource?.name;
        if (!url) { throw new Error ('Could not identify the actual loaded main application bundle.'); }
        return url;
    });
    const workerAddress = new URL ('./3dstudio.worker.js', moduleUrl);
    workerAddress.search = new URL (moduleUrl).search;
    const workerUrl = workerAddress.href;
    const wasmAddress = new URL ('./manifold.wasm', moduleUrl);
    wasmAddress.search = new URL (moduleUrl).search;
    const wasmUrl = wasmAddress.href;
    report.assets = { mainBundleUrl, moduleUrl, workerUrl, wasmUrl, fixtureUrl, localHashes: {} };
    const mappedAssets = [mainBundleUrl, moduleUrl, workerUrl, wasmUrl].map (url => decodeURIComponent (new URL (url).pathname).match (/\/(build\/[a-zA-Z0-9_./-]+)$/)?.[1]).filter (Boolean);
    for (const relative of new Set (mappedAssets)) {
        try { const bytes = await readFile (relative); report.assets.localHashes[relative] = { bytes: bytes.length, sha256: createHash ('sha256').update (bytes).digest ('hex') }; }
        catch (error) { report.assets.localHashes[relative] = { unavailable: error.code || error.message }; }
    }
    report.assets.localHashesMeaning = 'Local build artifacts, not asserted to equal a separately hosted deployment.';
    await page.evaluate (async ({ moduleUrl, fixtureUrl }) => {
        const probe = window.__studioBench;
        probe.module = await import (moduleUrl);
        probe.fixtures = await import (fixtureUrl);
        probe.newClient = workerUrl => {
            const client = new probe.module.StudioWorkerClient ({ workerUrl });
            probe.clients.push (client);
            return client;
        };
        probe.evaluate = async (client, fixtureId) => {
            const fixture = probe.fixtures.CreateStudioBenchmarkFixture (fixtureId);
            const started = performance.now ();
            const result = await client.evaluate (fixture.definition);
            const completed = performance.now ();
            // Checking deliberately follows the timed interval; geometry is not
            // retained in report logs, so the harness does not manufacture a leak.
            const check = probe.fixtures.CheckStudioBenchmarkResult (fixture, result);
            return { elapsedMs: completed - started, check };
        };
    }, { moduleUrl, fixtureUrl });
    report.studio = await page.evaluate (() => ({ version: window.__studioBench.module.StudioVersion, apiVersion: window.__studioBench.module.StudioAPIVersion }));
    const browserFixtures = await page.evaluate (async ids => {
        const fixtures = window.__studioBench.fixtures;
        const values = [];
        for (const id of ids) {
            const text = fixtures.CanonicalFixtureJSON (fixtures.CreateStudioBenchmarkFixture (id));
            const digest = await crypto.subtle.digest ('SHA-256', new TextEncoder ().encode (text));
            values.push ({ id, sha256: [...new Uint8Array (digest)].map (value => value.toString (16).padStart (2, '0')).join ('') });
        }
        return { version: fixtures.StudioFixtureVersion, values };
    }, fixtureIds);
    assert.equal (browserFixtures.version, StudioFixtureVersion);
    for (const fixture of fixtures) { assert.equal (browserFixtures.values.find (value => value.id === fixture.id)?.sha256, fixture.sha256, 'browser fixture identity ' + fixture.id); }

    report.schemaRejection = await page.evaluate (async workerUrl => {
        const probe = window.__studioBench, records = [];
        for (const fixtureId of ['schema-over-limit', 'schema-dimension-limit', 'schema-unknown-field']) {
            const fixture = probe.fixtures.CreateStudioBenchmarkFixture (fixtureId);
            let created = 0;
            const client = new probe.module.StudioWorkerClient ({ workerUrl, workerFactory: url => { created++; return new Worker (url, { type: 'module' }); } });
            probe.clients.push (client);
            const started = performance.now ();
            let message = null;
            try { await client.evaluate (fixture.definition); }
            catch (error) { message = error.message; }
            finally { client.dispose (); probe.clients = probe.clients.filter (item => item !== client); }
            if (message === null || !message.includes (fixture.expected.messageIncludes) || created !== 0) {
                throw new Error ('Schema fixture failed pre-worker rejection: ' + fixtureId + ', workers=' + created + ', error=' + message);
            }
            records.push ({ fixtureId, elapsedMs: performance.now () - started, workerCreations: created, error: message });
        }
        return records;
    }, workerUrl);
    for (let sample = 0; sample < config.cold; sample++) {
        const result = await Bounded (page.evaluate (async workerUrl => {
            const probe = window.__studioBench, client = probe.newClient (workerUrl);
            try { return await probe.evaluate (client, 'box-small'); }
            finally { client.dispose (); probe.clients = probe.clients.filter (item => item !== client); }
        }, workerUrl), 'fresh worker ' + sample, 20000);
        report.samples.workerCold.push ({ sample, ...result });
    }
    await page.evaluate (workerUrl => { const probe = window.__studioBench; probe.warmClient = probe.newClient (workerUrl); }, workerUrl);
    report.warmWorkerInitialization = await Bounded (page.evaluate (() => {
        const probe = window.__studioBench; return probe.evaluate (probe.warmClient, 'box-small');
    }), 'separate warm-client initialization', 20000);
    for (const fixtureId of fixtureIds) {
        const samples = [];
        for (let iteration = -config.warmups; iteration < config.samples; iteration++) {
            const value = await Bounded (page.evaluate (fixtureId => {
                const probe = window.__studioBench; return probe.evaluate (probe.warmClient, fixtureId);
            }, fixtureId), fixtureId + ' worker evaluation', 20000);
            if (iteration >= 0) { samples.push ({ sample: iteration, batch: Math.min (2, Math.floor (iteration * 3 / config.samples)), ...value }); }
        }
        report.samples.workerWarm[fixtureId] = { samples, timing: Summary (samples.map (sample => sample.elapsedMs)) };
    }
    await page.evaluate (() => {
        const probe = window.__studioBench; probe.warmClient.dispose ();
        probe.clients = probe.clients.filter (client => client !== probe.warmClient); probe.warmClient = null;
    });
    await Resources ('after-worker-fixtures');

    // A test-only transport acknowledgement proves the warmed worker received
    // the job before cancellation. It does not claim exact native/WASM entry.
    const ackUrl = new URL ('../test/studio-benchmark-worker.mjs', appUrl).href;
    const ackSource = 'import { HandleStudioJob } from ' + JSON.stringify (workerUrl) + ';\n' +
        'self.onmessage = event => { self.postMessage({ id: 0, benchReceived: event.data.id }); void HandleStudioJob(event.data, (message, transfer) => self.postMessage(message, transfer)); };\n';
    await context.route (ackUrl, route => route.fulfill ({ contentType: 'text/javascript', body: ackSource }));
    report.cancellation = await Bounded (page.evaluate (async ackUrl => {
        const probe = window.__studioBench;
        const ackWaiters = new Map (), late = [];
        const client = new probe.module.StudioWorkerClient ({
            workerUrl: ackUrl,
            workerFactory: url => {
                const worker = new Worker (url, { type: 'module', name: 'Studio benchmark acknowledgement' });
                worker.addEventListener ('message', event => {
                    if (event.data?.benchReceived) {
                        const waiter = ackWaiters.get (event.data.benchReceived);
                        if (waiter) { clearTimeout (waiter.timer); ackWaiters.delete (event.data.benchReceived); waiter.resolve (performance.now ()); }
                    } else if (event.data?.id) { late.push ({ id: event.data.id, at: performance.now () }); }
                });
                return worker;
            }
        });
        probe.clients.push (client);
        const ack = id => new Promise ((resolve, reject) => {
            const timer = setTimeout (() => { ackWaiters.delete (id); reject (new Error ('Worker receipt acknowledgement timed out.')); }, 15000);
            ackWaiters.set (id, { resolve, reject, timer });
        });
        const settle = promise => promise.then (result => ({ status: 'completed', result }), error => ({ status: 'rejected', name: error.name, message: error.message }));
        try {
            await probe.evaluate (client, 'box-small');
            const beforeCancel = performance.now (), acknowledged = ack (client.nextId + 1);
            const pending = settle (client.evaluate (probe.fixtures.CreateStudioBenchmarkFixture ('assembly-standard').definition));
            const receivedAt = await acknowledged;
            const cancelAt = performance.now (); client.cancel (); const returnedAt = performance.now ();
            const outcome = await pending;
            const restart = await probe.evaluate (client, 'box-small');

            const beforeSupersede = performance.now (), receivedAgain = ack (client.nextId + 1);
            const replaced = settle (client.evaluate (probe.fixtures.CreateStudioBenchmarkFixture ('assembly-standard').definition));
            const supersedeReceivedAt = await receivedAgain;
            const replacement = await probe.evaluate (client, 'box-small');
            const oldOutcome = await replaced;
            return {
                scope: 'Test-only receipt acknowledgement around production HandleStudioJob; no exact native-entry instrument.',
                cancel: { receiptMs: receivedAt - beforeCancel, acknowledgementMs: returnedAt - cancelAt, outcome: outcome.status, errorName: outcome.name || null, nextEvaluationIncludingReinitialization: restart },
                supersede: { receiptMs: supersedeReceivedAt - beforeSupersede, oldOutcome: oldOutcome.status, errorName: oldOutcome.name || null, replacementIncludingReinitialization: replacement },
                resultMessagesObserved: late.map (entry => entry.id)
            };
        } finally {
            client.dispose (); probe.clients = probe.clients.filter (item => item !== client);
            for (const waiter of ackWaiters.values ()) { clearTimeout (waiter.timer); }
            ackWaiters.clear ();
        }
    }, ackUrl), 'acknowledged real-worker cancel/replacement', 90000);
    assert.equal (report.cancellation.cancel.errorName, 'AbortError', 'received heavy job must remain cancellable');
    assert.equal (report.cancellation.supersede.errorName, 'AbortError', 'superseded job must reject rather than replace newer geometry');

    // Full app timings use the public command contract, not the private fixture client.
    for (let iteration = -config.warmups; iteration < config.samples; iteration++) {
        const height = iteration % 2 === 0 ? 11 : 12;
        const value = await Command ('studio.node.update', { objectId, nodeId, parameters: { heightMm: height } }, true);
        assert.equal (value.result.objectId, objectId);
        assert.equal (value.result.definition.nodes[0].parameters.heightMm, height);
        assert.ok (Math.abs (value.result.metrics.volumeMm3 - height * 100) < 1e-5);
        if (iteration >= 0) { report.samples.fullApp.push ({ action: 'warm-box-height-edit', sample: iteration, ...value.timing }); }
    }
    const field = panel.getByRole ('spinbutton', { name: 'Studio Height', exact: true });
    for (const mode of ['enter', 'natural-debounce']) {
      for (let sample = 0; sample < (mode === 'enter' ? config.samples : 3); sample++) {
        const height = (mode === 'enter' ? 20 : 120) + sample;
        await field.fill (String (height));
        if (mode === 'enter') { await field.press ('Enter'); }
        const value = await Bounded (page.evaluate (async ({ height, objectId }) => {
            const probe = window.__studioBench, input = probe.input;
            if (!input) { throw new Error ('Input timing mark is missing.'); }
            const deadline = performance.now () + 30000;
            for (;;) {
                const response = await Auto3D.execute ('studio.inspect', { objectId });
                if (!response.ok) { throw new Error (JSON.stringify (response)); }
                const state = response.result;
                if (!state.busy && state.definition.nodes[0].parameters.heightMm === height) {
                    const observedAt = performance.now ();
                    await new Promise (resolve => requestAnimationFrame (() => requestAnimationFrame (resolve)));
                    const draws = probe.draws.filter (draw => draw.rootRevision > input.rootRevision && draw.at >= input.at);
                    return {
                        inputToObservedCommitMs: observedAt - input.at,
                        inputToPaintOpportunityMs: performance.now () - input.at,
                        firstNewRootCpuSubmissionMs: draws.length ? draws[0].at - input.at : null,
                        rootReplacements: probe.rootRevision - input.rootRevision,
                        includes: 'input event, application scheduling/queue and RAF-sampled completion; controller delay may contribute'
                    };
                }
                if (performance.now () >= deadline) { throw new Error ('Live input did not reach the selected solid.'); }
                await new Promise (resolve => requestAnimationFrame (resolve));
            }
        }, { height, objectId }), 'live field completion');
        const rendered = await page.evaluate (() => window.__studioBench.bounds ());
        assert.ok (Math.abs (rendered.max[1] - rendered.min[1] - height) < .001, 'live field changes rendered height');
        const afterInput = await Command ('scene.inspect');
        assert.equal (afterInput.objects.length, 1, 'live editing does not create duplicate objects');
        assert.equal (afterInput.selectedObjectId, objectId, 'live editing preserves object identity');
        const bucket = mode === 'enter' ? report.samples.liveInput : report.samples.naturalDebounceInput;
        bucket.push ({ sample, mode: mode === 'enter' ? 'fill + Enter; debounce flushed' : 'fill only; natural application debounce', heightMm: height, ...value });
      }
    }
    await Resources ('before-stress');
    const beforeStress = await Command ('studio.inspect', { objectId });
    const stressHeight = beforeStress.definition.nodes[0].parameters.heightMm;
    for (let cycle = 0; cycle < config.stressCycles; cycle++) {
        const value = await Command ('studio.node.update', { objectId, nodeId, parameters: { heightMm: stressHeight + 1 + cycle % 2 } }, true);
        await Command ('history.undo');
        const state = await Command ('studio.inspect', { objectId });
        assert.equal (state.definition.nodes[0].parameters.heightMm, stressHeight);
        report.samples.stress.push ({ cycle, edit: value.timing });
        if (cycle === 0 || (cycle + 1) % 10 === 0 || cycle + 1 === config.stressCycles) { await Resources ('stress-' + (cycle + 1)); }
    }
    report.stressMeaning = 'Fixed update/Undo cycles; app history is bounded by its existing 50-entry policy. Resource trends require independent review; no garbage collection was forced.';

    report.commandPressure = await Bounded (page.evaluate (async ({ objectId, nodeId }) => {
        const started = performance.now ();
        const requests = Array.from ({ length: 20 }, (_, index) => Auto3D.execute ('studio.node.update', { objectId, nodeId, parameters: { heightMm: 30 + index } }));
        const results = await Promise.all (requests);
        const settledAt = performance.now ();
        const state = await Auto3D.execute ('studio.inspect', { objectId });
        return { count: requests.length, elapsedMs: settledAt - started, results: results.map (value => ({ ok: value.ok, error: value.error || null, heightMm: value.result?.definition?.nodes[0]?.parameters?.heightMm ?? null })), state };
    }, { objectId, nodeId }), 'bounded concurrent command burst');
    assert.equal (report.commandPressure.state.ok, true);
    assert.equal (report.commandPressure.state.result.objectId, objectId);
    const successfulHeights = report.commandPressure.results.filter (result => result.ok).map (result => result.heightMm);
    assert.ok (successfulHeights.length > 0);
    assert.ok (successfulHeights.includes (report.commandPressure.state.result.definition.nodes[0].parameters.heightMm));
    report.commandPressure.state = { objectId, heightMm: report.commandPressure.state.result.definition.nodes[0].parameters.heightMm };


    // Exercise the public host cancellation path after a real worker dispatch.
    // The marker Undo/Redo proves cancellation did not add a history entry.
    const beforeCancelState = await Command ('studio.inspect', { objectId });
    const marker = await Command ('studio.node.update', { objectId, nodeId, parameters: { heightMm: beforeCancelState.definition.nodes[0].parameters.heightMm + 1 } });
    report.hostCancellation = await Bounded (page.evaluate (async () => {
        const probe = window.__studioBench, prototype = probe.module.StudioWorkerClient.prototype;
        const original = prototype.evaluate;
        let resolveDispatch, dispatchTimer;
        const dispatched = new Promise ((resolve, reject) => {
            resolveDispatch = resolve;
            dispatchTimer = setTimeout (() => reject (new Error ('Host worker dispatch was not observed.')), 15000);
        });
        prototype.evaluate = function (...args) {
            const promise = original.apply (this, args);
            resolveDispatch (performance.now ());
            return promise;
        };
        const before = await Auto3D.execute ('studio.inspect');
        let creating = null;
        try {
            creating = Auto3D.execute ('studio.create', { type: 'torus', parameters: { majorDiameterMm: 40, tubeDiameterMm: 10, segments: 128, tubeSegments: 128 } });
            const dispatchAt = await dispatched, cancelAt = performance.now ();
            const cancel = await Auto3D.execute ('studio.cancel');
            const cancelReturnedAt = performance.now (), outcome = await creating;
            const after = await Auto3D.execute ('studio.inspect');
            return {
                proof: 'Host worker dispatch, not exact native entry; committed scene and marker Undo/Redo checked.',
                dispatchToCancelMs: cancelAt - dispatchAt,
                cancelCommandMs: cancelReturnedAt - cancelAt,
                cancel, outcome: { ok: outcome.ok, error: outcome.error || null },
                before: before.result, after: after.result
            };
        } finally {
            clearTimeout (dispatchTimer); prototype.evaluate = original;
        }
    }), 'public host cancel after dispatch');
    assert.equal (report.hostCancellation.cancel.ok, true);
    assert.equal (report.hostCancellation.outcome.ok, false);
    assert.deepEqual (report.hostCancellation.after.objects, report.hostCancellation.before.objects);
    assert.equal (report.hostCancellation.after.busy, false);
    assert.deepEqual (report.hostCancellation.after.definition, marker.definition);
    await Command ('history.undo');
    assert.deepEqual ((await Command ('studio.inspect', { objectId })).definition, beforeCancelState.definition);
    await Command ('history.redo');
    assert.deepEqual ((await Command ('studio.inspect', { objectId })).definition, marker.definition);
    report.hostCancellation.before = { objectId, objects: report.hostCancellation.before.objects.length };
    report.hostCancellation.after = { objectId, objects: report.hostCancellation.after.objects.length, historyMarkerUndoRedoPreserved: true };

    // Real save/reopen UI path. Durations include UI/controller/file handling and
    // are not presented as isolated archive codec timings.
    const expected = (await Command ('studio.inspect', { objectId })).definition;
    await page.evaluate (() => { window.showSaveFilePicker = undefined; });
    await Command ('ui.save');
    await page.getByLabel ('Save name', { exact: true }).fill ('Studio M0 benchmark');
    const saveStarted = performance.now (), downloadPromise = page.waitForEvent ('download');
    await page.getByRole ('button', { name: 'Save session file', exact: true }).click ();
    const download = await downloadPromise, bytes = await readFile (await download.path ());
    const saved = OpenSessionArchive (bytes);
    assert.deepEqual (JSON.parse (saved.document.objects.find (object => object.id === objectId).userData._auto3dStudio), expected);
    const savedAt = performance.now ();
    await page.getByRole ('button', { name: 'Close Save session', exact: true }).click ();
    await page.locator ('#open_file').setInputFiles ({ name: 'Studio M0.auto3d', mimeType: 'application/octet-stream', buffer: bytes });
    await page.waitForFunction (() => document.querySelector ('.scene_status')?.textContent.startsWith ('Opened '));
    await Command ('object.select', { objectId, single: true });
    assert.deepEqual ((await Command ('studio.inspect', { objectId })).definition, expected);
    const reopenedBounds = await page.evaluate (() => window.__studioBench.bounds ());
    assert.ok (Math.abs (reopenedBounds.max[1] - reopenedBounds.min[1] - expected.nodes[0].parameters.heightMm) < .001, 'reopened rendered height');
    assert.equal ((await Command ('scene.inspect')).objects.length, 1, 'reopen preserves object count');
    report.archive = { bytes: bytes.length, saveUiAndDownloadAndNodeValidationMs: savedAt - saveStarted, reopenUiAndControllerMs: performance.now () - savedAt, authoringPreserved: true };

    const navigationResources = await page.evaluate (() => window.__studioBench.snapshot ());
    const navigationBefore = await page.evaluate (() => ({ camera: JSON.parse (JSON.stringify (window.__studioBench.viewer.GetCamera ())), bounds: window.__studioBench.bounds () }));
    await page.evaluate (() => {
        const probe = window.__studioBench;
        probe.frameTimes = []; probe.frameActive = true;
        const frame = time => {
            probe.frameTimes.push (time);
            if (probe.frameActive && probe.frameTimes.length < 20000) { probe.frameRequest = requestAnimationFrame (frame); }
        };
        probe.frameRequest = requestAnimationFrame (frame);
    });
    const canvas = page.locator ('#main_viewer canvas'), box = await canvas.boundingBox ();
    assert.ok (box && box.width > 20 && box.height > 20);
    const frameStarted = performance.now ();
    await page.mouse.move (box.x + box.width * .5, box.y + box.height * .5);
    await page.mouse.down ({ button: 'right' });
    try {
        while (performance.now () - frameStarted < config.frameWindowMs) {
            const phase = (performance.now () - frameStarted) / 1000;
            await page.mouse.move (box.x + box.width * (.5 + .12 * Math.sin (phase * 2)), box.y + box.height * (.5 + .10 * Math.cos (phase * 2)));
            await new Promise (resolve => setTimeout (resolve, 16));
        }
    } finally { await page.mouse.up ({ button: 'right' }); }
    const frameData = await page.evaluate (() => {
        const probe = window.__studioBench; probe.frameActive = false;
        if (probe.frameRequest !== null) { cancelAnimationFrame (probe.frameRequest); }
        const times = probe.frameTimes;
        const draws = probe.draws.filter (entry => entry.at >= times[0] && entry.at <= times.at (-1));
        return { timestamps: times, intervals: times.slice (1).map ((time, index) => time - times[index]), cpuSubmissions: draws, cpuSubmissionIntervals: draws.slice (1).map ((entry, index) => entry.at - draws[index].at), longTasks: probe.longTasks.filter (entry => entry.startTime >= times[0] && entry.startTime <= times.at (-1)) };
    });
    const navigationAfter = await page.evaluate (() => JSON.parse (JSON.stringify (window.__studioBench.viewer.GetCamera ())));
    assert.notDeepEqual (navigationAfter, navigationBefore.camera, 'scripted orbit changes the actual scene camera');
    assert.ok (frameData.cpuSubmissions.length > 1, 'navigation submits actual renderer work');
    report.navigation = {
        cameraBefore: navigationBefore.camera, cameraAfter: navigationAfter,
        action: 'scripted right-button orbit',
        observation: 'RAF callback cadence and renderer CPU submissions; neither is a GPU-present timestamp.',
        fixture: {
            name: 'single edited box after archive round trip; not the standard torus assembly',
            objectCount: 1, nodes: expected.nodes.length, parameters: expected.nodes[0].parameters, bounds: navigationBefore.bounds,
            definitionSha256: createHash ('sha256').update (CanonicalFixtureJSON (expected)).digest ('hex'),
            resources: navigationResources
        },
        durationMs: performance.now () - frameStarted, ...frameData,
        rafCallbackTiming: Summary (frameData.intervals),
        cpuSubmissionTiming: Summary (frameData.cpuSubmissionIntervals)
    };
    await Resources ('after-reopen-and-navigation');
    // Hash served assets after timed operations, so identity checks do not warm
    // the lazy-load samples. Local hashes are compared only for mapped paths.
    await Promise.all (assetCaptureTasks);
    report.assets.loadedResponses = Object.fromEntries (loadedAssets);
    assert.equal (loadedAssets.get (mainBundleUrl)?.status, 'captured', 'actual loaded main bundle identity must be available');
    report.assets.servedHashes = {};
    for (const url of [mainBundleUrl, moduleUrl, workerUrl, wasmUrl]) {
        const response = await context.request.get (url, { timeout: 30000 });
        assert.ok (response.ok (), 'served benchmark asset: ' + response.status () + ' ' + url);
        const contentLength = Number (response.headers ()['content-length']);
        if (Number.isFinite (contentLength)) { assert.ok (contentLength <= 64 * 1024 * 1024, 'bounded asset bytes'); }
        const bytes = await response.body ();
        assert.ok (bytes.length <= 64 * 1024 * 1024, 'bounded decoded asset bytes');
        const sha256 = createHash ('sha256').update (bytes).digest ('hex');
        const pathname = decodeURIComponent (new URL (url).pathname), match = pathname.match (/\/(build\/[a-zA-Z0-9_./-]+)$/);
        const loaded = loadedAssets.get (url);
        if (loaded?.status === 'captured') { assert.equal (sha256, loaded.sha256, 'loaded and final served artifact stay identical: ' + url); }
        let localMatch = null;
        if (match) {
            const local = await readFile (match[1]);
            localMatch = createHash ('sha256').update (local).digest ('hex') === sha256;
            assert.equal (report.assets.localHashes[match[1]]?.sha256, sha256, 'local artifact is stable throughout measurement: ' + match[1]);
            assert.equal (localMatch, true, 'served artifact matches this checkout: ' + match[1]);
        }
        report.assets.servedHashes[url] = { bytes: bytes.length, sha256, mappedLocalPath: match?.[1] || null, localMatch };
    }
    report.workerColdSummary = Summary (report.samples.workerCold.map (sample => sample.elapsedMs));
    report.fullAppWarmSummary = Summary (report.samples.fullApp.filter (sample => sample.action === 'warm-box-height-edit').map (sample => sample.commandMs));
    report.liveInputSummary = Summary (report.samples.liveInput.map (sample => sample.inputToObservedCommitMs));
    report.naturalDebounceInputSummary = Summary (report.samples.naturalDebounceInput.map (sample => sample.inputToObservedCommitMs));
    report.sampleQualification = config.samples >= 30 && config.cold >= 5 && config.warmups >= 5 && config.stressCycles >= 50 ? 'configured standard protocol; still requires independent interpretation' : 'reduced smoke configuration; not a complete baseline protocol';
    assert.deepEqual (pageErrors, [], 'application page errors');
    if (report.status === 'running') { report.status = 'completed'; }
}
try {
    await Promise.race ([
        Run (),
        new Promise ((_, reject) => { totalTimer = setTimeout (() => reject (new Error ('Browser baseline exceeded its total time budget.')), config.totalTimeoutMs); })
    ]);
} catch (error) {
    report.status = 'failed'; report.errors.push ({ message: error.message, stack: error.stack });
    if (page && !page.isClosed ()) {
        await page.screenshot ({ path: config.output.replace (/\.json$/, '') + '-failure.png', timeout: 10000 }).catch (() => {});
    }
    process.exitCode = 1;
} finally {
    clearTimeout (totalTimer);
    if (page && !page.isClosed ()) {
        await Bounded (page.evaluate (() => { window.__studioBench?.restore (); delete window.__studioBench; }), 'restore instrumentation', 5000).catch (error => report.errors.push ({ cleanup: error.message }));
    }
    if (context) { await context.close ().catch (error => report.errors.push ({ cleanup: error.message })); }
    if (browser) { await browser.close ().catch (error => report.errors.push ({ cleanup: error.message })); }
    report.requests = network; report.workers = workerEvents; report.pageErrors = pageErrors;
    report.source.atEnd = { commit: Git ('rev-parse', 'HEAD'), dirty: Git ('status', '--porcelain') };
    if (report.source.commit && (report.source.atEnd.commit !== report.source.commit || report.source.atEnd.dirty !== report.source.dirty)) {
        report.status = 'failed'; process.exitCode = 1; report.errors.push ({ message: 'Checkout commit or tracked/untracked source status changed during benchmark.' });
    }
    if (report.errors.some (error => error.cleanup)) { report.status = 'failed'; process.exitCode = 1; }
    report.finishedAt = new Date ().toISOString ();
    await mkdir (path.dirname (config.output), { recursive: true });
    await writeFile (config.output, JSON.stringify (report, null, 2) + '\n');
    console.log ('Studio M0 browser baseline: ' + report.status + ' — ' + config.output);
}

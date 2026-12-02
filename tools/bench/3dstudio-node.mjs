#!/usr/bin/env node
// Development-only M0 evidence, never imported by the application.
//
// node tools/bench/3dstudio-node.mjs --out work/3dstudio/m0-node.json
// node tools/bench/3dstudio-node.mjs --extended --out work/3dstudio/m0-node-all.json
// node tools/bench/3dstudio-node.mjs --smoke --fixtures box-small,box-boolean-subtract
//
// Smoke runs verify the harness but are not a performance baseline. A successful
// report proves fixture checks in this process/device, not a milestone gate.

import { fork, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { StudioVersion, StudioLimits, ValidateStudioDefinition } from '../../modules/3dstudio/src/definition.js';
import {
    StudioFixtureIds, CreateStudioBenchmarkFixture, CanonicalFixtureJSON,
    CheckStudioBenchmarkResult
} from './3dstudio-fixtures.mjs';

const script = fileURLToPath (import.meta.url);
const root = fileURLToPath (new URL ('../../', import.meta.url));
const childTag = 'auto3d-studio-m0';
const maxOutputBytes = 256 * 1024;

function Hash (text)
{
    return createHash ('sha256').update (text).digest ('hex');
}

function Message (error)
{
    return String (error?.message || error).slice (0, 2000);
}

function Memory ()
{
    return {
        ...process.memoryUsage (),
        processMaxRSSKiB: process.resourceUsage ().maxRSS
    };
}

function Summary (values, allowP95)
{
    if (!values.length) { return { count: 0, medianMs: null, p95Ms: null, maximumMs: null }; }
    const sorted = [...values].sort ((a, b) => a - b);
    const mid = Math.floor (sorted.length / 2);
    return {
        count: sorted.length,
        medianMs: sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2,
        p95Ms: allowP95 && sorted.length >= 20 ? sorted[Math.ceil (sorted.length * .95) - 1] : null,
        maximumMs: sorted[sorted.length - 1]
    };
}

function Manifest (fixture)
{
    const json = CanonicalFixtureJSON (fixture);
    return {
        id: fixture.id, fixtureVersion: fixture.fixtureVersion, group: fixture.group,
        sha256: Hash (json), expected: fixture.expected,
        definitionBytes: Buffer.byteLength (JSON.stringify (fixture.definition)),
        nodes: fixture.definition.nodes.length,
        primitiveParameters: fixture.definition.nodes.filter (node => node.kind === 'primitive').map (node => ({
            id: node.id, type: node.type, parameters: node.parameters
        }))
    };
}

async function MeasureFixture (id, mode, warmups, samples)
{
    const fixture = CreateStudioBenchmarkFixture (id);
    const original = CanonicalFixtureJSON (fixture);
    const schemaOnly = fixture.expected.stage === 'schema';
    let evaluator = null, kernelVersion = null, kernelLimits = null;
    const importStart = performance.now ();
    if (!schemaOnly) {
        const kernel = await import ('../../modules/3dstudio/src/kernel.js');
        evaluator = kernel.EvaluateStudio;
        kernelVersion = kernel.STUDIO_KERNEL_VERSION;
        kernelLimits = kernel.STUDIO_KERNEL_LIMITS;
    }
    const moduleImportMs = schemaOnly ? null : performance.now () - importStart;
    let evaluationIndex = 0;
    const warmupSamples = [], measuredSamples = [];

    const once = async (phase, batch) => {
        const before = Memory ();
        const started = performance.now ();
        let geometry, failure;
        try {
            if (schemaOnly) { ValidateStudioDefinition (fixture.definition); }
            else { geometry = await evaluator (fixture.definition); }
        } catch (error) { failure = error; }
        const evaluationMs = performance.now () - started;
        const afterEvaluation = Memory ();
        const verificationStarted = performance.now ();
        let verified = false, details = null, invariantError = null;
        try {
            if (fixture.expected.outcome === 'error') {
                if (!failure || !Message (failure).includes (fixture.expected.messageIncludes)) {
                    throw new Error ('Expected ' + fixture.expected.stage + ' failure containing "' +
                        fixture.expected.messageIncludes + '", got ' + (failure ? Message (failure) : 'success'));
                }
                details = { expectedFailure: true, stage: fixture.expected.stage, message: Message (failure) };
            } else {
                if (failure) { throw failure; }
                details = CheckStudioBenchmarkResult (fixture, geometry);
            }
            if (CanonicalFixtureJSON (fixture) !== original) { throw new Error ('Evaluation mutated its source fixture.'); }
            verified = true;
        } catch (error) { invariantError = Message (error); }
        const verificationMs = performance.now () - verificationStarted;
        const index = evaluationIndex++;
        return {
            phase, batch, evaluationIndex: index,
            timingScope: schemaOnly ? 'definition-validation-only' : 'EvaluateStudio-including-definition-validation-and-mesh-export',
            includesFirstWasmInitialization: !schemaOnly && index === 0,
            evaluationMs, verificationMs, verified, details,
            unexpectedError: invariantError,
            memory: { before, afterEvaluation, afterVerification: Memory () }
        };
    };

    for (let index = 0; index < warmups; index++) {
        const sample = await once ('warmup', null); warmupSamples.push (sample);
        if (!sample.verified) { break; }
    }
    if (warmupSamples.every (sample => sample.verified)) {
        for (let index = 0; index < samples; index++) {
            const sample = await once (mode === 'cold' ? 'cold' : 'measured', mode === 'warm' ? Math.floor (index / 10) : null);
            measuredSamples.push (sample);
            if (!sample.verified) { break; }
        }
    }
    const verified = warmupSamples.length === warmups && measuredSamples.length === samples &&
        [...warmupSamples, ...measuredSamples].every (sample => sample.verified);
    return {
        id, mode, requestedWarmups: warmups, requestedSamples: samples, verified,
        moduleImportMs, kernelVersion, kernelLimits, process: { node: process.version, pid: process.pid, execArgv: process.execArgv },
        warmupSamples, measuredSamples,
        summary: Summary (measuredSamples.filter (sample => sample.verified).map (sample => sample.evaluationMs),
            mode === 'warm' && warmups > 0),
        memoryScope: 'Current-process RSS/heap/external/arrayBuffers in bytes; maxRSS in KiB. Not a direct live-WASM or GPU measure.'
    };
}

async function ChildMain (args)
{
    if (args.length !== 5 || !['cold', 'warm'].includes (args[1]) || !StudioFixtureIds.includes (args[2])) {
        throw new Error ('Invalid internal child arguments.');
    }
    const warmups = Number (args[3]), samples = Number (args[4]);
    if (!Number.isInteger (warmups) || warmups < 0 || warmups > 5 ||
        !Number.isInteger (samples) || samples < 1 || samples > 30 ||
        (args[1] === 'cold' && (warmups !== 0 || samples !== 1))) {
        throw new Error ('Invalid internal child sample count.');
    }
    const result = await MeasureFixture (args[2], args[1], warmups, samples);
    if (typeof process.send !== 'function') { throw new Error ('Internal child requires an IPC parent.'); }
    await new Promise ((resolveMessage, rejectMessage) => {
        process.send ({ tag: childTag, result }, error => error ? rejectMessage (error) : resolveMessage ());
    });
    process.disconnect ();
    process.exitCode = result.verified ? 0 : 1;
}

function RunChild (id, mode, warmups, samples, timeoutMs)
{
    return new Promise (resolveChild => {
        const start = performance.now ();
        const child = fork (script, ['--child', mode, id, String (warmups), String (samples)], {
            cwd: root, silent: true, execArgv: [], serialization: 'json'
        });
        let payload = null, error = null, stderr = '', outputBytes = 0, timedOut = false, finished = false;
        const finish = (exitCode, signal) => {
            if (finished) { return; } finished = true; clearTimeout (timer);
            resolveChild ({
                id, mode, processStartToExitMs: performance.now () - start,
                verified: !error && !timedOut && exitCode === 0 && payload?.verified === true,
                exitCode, signal, timedOut, error,
                stderr: stderr.slice (0, 4096), capturedOutputBytes: outputBytes, result: payload
            });
        };
        const timer = setTimeout (() => {
            timedOut = true; error = 'Child exceeded ' + timeoutMs + ' ms wall-clock limit.'; child.kill ('SIGKILL');
        }, timeoutMs);
        const output = (chunk, isError) => {
            outputBytes += chunk.length;
            if (isError && stderr.length < 4096) { stderr += chunk.toString (); }
            if (outputBytes > maxOutputBytes) { error = 'Child exceeded diagnostic output limit.'; child.kill ('SIGKILL'); }
        };
        child.stdout.on ('data', chunk => output (chunk, false));
        child.stderr.on ('data', chunk => output (chunk, true));
        child.on ('message', message => {
            if (payload || message?.tag !== childTag || message.result?.id !== id || message.result?.mode !== mode) {
                error = 'Unexpected child measurement protocol.'; child.kill ('SIGKILL'); return;
            }
            payload = message.result;
        });
        child.on ('error', caught => { error = Message (caught); finish (null, null); });
        child.on ('close', finish);
    });
}

function Git (args)
{
    try { return execFileSync ('git', args, { cwd: root, encoding: 'utf8', timeout: 3000, maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }).trim (); }
    catch { return null; }
}

async function InstalledManifold ()
{
    try {
        const require = createRequire (new URL ('../../modules/3dstudio/src/kernel.js', import.meta.url));
        let directory = dirname (require.resolve ('manifold-3d'));
        while (dirname (directory) !== directory) {
            try {
                const pkg = JSON.parse (await readFile (resolve (directory, 'package.json'), 'utf8'));
                if (pkg.name === 'manifold-3d') { return { version: pkg.version, resolvedEntry: require.resolve ('manifold-3d') }; }
            } catch { /* Search parent package directory; no runtime import. */ }
            directory = dirname (directory);
        }
    } catch { /* Child execution will report missing runtime dependencies. */ }
    return { version: null, resolvedEntry: null };
}

async function Metadata ()
{
    const pkg = JSON.parse (await readFile (resolve (root, 'package.json'), 'utf8'));
    const files = [
        'package-lock.json', 'modules/3dstudio/src/definition.js', 'modules/3dstudio/src/kernel.js',
        'tools/bench/3dstudio-fixtures.mjs', 'tools/bench/3dstudio-node.mjs'
    ];
    const sourceHashes = {};
    for (const file of files) {
        try { sourceHashes[file] = Hash (await readFile (resolve (root, file))); }
        catch { sourceHashes[file] = null; }
    }
    const status = Git (['status', '--porcelain=v1', '--untracked-files=normal']);
    return {
        commit: Git (['rev-parse', 'HEAD']), dirty: status === null ? null : status !== '', gitStatus: status,
        appVersion: pkg.version, studioVersion: StudioVersion, studioLimits: StudioLimits,
        declaredManifold: pkg.devDependencies?.['manifold-3d'] || null,
        installedManifold: await InstalledManifold (), sourceHashes,
        device: {
            platform: os.platform (), release: os.release (), arch: os.arch (),
            cpuModel: os.cpus ()[0]?.model || null, logicalCpus: os.cpus ().length,
            availableParallelism: os.availableParallelism?.() ?? null, totalMemoryBytes: os.totalmem (),
            node: process.version, v8: process.versions.v8,
            virtualization: 'not detected by this harness; identify the execution environment in the milestone record',
            gpu: 'not measured', browser: 'not measured'
        }
    };
}

function Options (args)
{
    const options = { smoke: false, extended: false, list: false, out: 'work/3dstudio/m0-node-baseline.json', timeoutMs: 60000, ids: null };
    for (let index = 0; index < args.length; index++) {
        const arg = args[index];
        if (arg === '--smoke') { options.smoke = true; }
        else if (arg === '--extended') { options.extended = true; }
        else if (arg === '--list') { options.list = true; }
        else if (arg === '--out' || arg === '--fixtures' || arg === '--timeout-ms') {
            const value = args[++index];
            if (value === undefined || value.startsWith ('--')) { throw new Error ('Missing value for ' + arg); }
            if (arg === '--out') { options.out = value; }
            else if (arg === '--fixtures') {
                options.ids = value.split (',');
                if (!options.ids.length || new Set (options.ids).size !== options.ids.length ||
                    options.ids.some (id => !StudioFixtureIds.includes (id))) { throw new Error ('Use unique known fixture IDs; see --list.'); }
            } else {
                options.timeoutMs = Number (value);
                if (!Number.isInteger (options.timeoutMs) || options.timeoutMs < 1000 || options.timeoutMs > 120000) {
                    throw new Error ('Timeout must be an integer from 1000 through 120000 ms.');
                }
            }
        } else { throw new Error ('Unknown option: ' + arg + '. Use --list, --smoke, --extended, --fixtures IDS, --out PATH, --timeout-ms MS.'); }
    }
    return options;
}

async function Main (args)
{
    const options = Options (args);
    const fixtures = (options.ids || StudioFixtureIds.filter (id =>
        options.extended || CreateStudioBenchmarkFixture (id).group !== 'extended')).map (CreateStudioBenchmarkFixture);
    if (options.list) { process.stdout.write (JSON.stringify ((options.ids || StudioFixtureIds).map (CreateStudioBenchmarkFixture).map (Manifest), null, 2) + '\n'); return; }
    const startedAt = new Date ().toISOString ();
    let metadata = null, fatalError = null;
    const results = [];
    try {
        metadata = await Metadata ();
        if (!metadata.installedManifold.version) { throw new Error ('The actual manifold-3d package could not be resolved; install project dependencies first.'); }
        if (/^\d+\.\d+\.\d+$/.test (metadata.declaredManifold) && metadata.installedManifold.version !== metadata.declaredManifold) {
            throw new Error ('Installed manifold-3d version differs from the pinned package declaration.');
        }
        for (const fixture of fixtures) {
            const cold = [], isExtended = fixture.group === 'extended';
            const coldCount = options.smoke ? 1 : isExtended ? 3 : 5;
            for (let index = 0; index < coldCount; index++) {
                const result = await RunChild (fixture.id, 'cold', 0, 1, options.timeoutMs);
                cold.push (result);
                if (!result.verified) { break; }
            }
            const warmups = options.smoke ? 0 : 5;
            const measured = options.smoke ? 1 : isExtended ? 3 : 30;
            const warm = cold.every (item => item.verified) ?
                await RunChild (fixture.id, 'warm', warmups, measured, options.timeoutMs) : null;
            const coldKernel = cold.filter (item => item.verified).map (item => item.result.measuredSamples[0].evaluationMs);
            results.push ({
                fixture: Manifest (fixture),
                samplePolicy: {
                    cold: coldCount, warmups, measured,
                    note: options.smoke ? 'Smoke only: no warmed or tail-latency claim.' :
                        isExtended ? 'Bounded expensive-fixture count; report individual samples, no tail-latency claim.' :
                        'Five cold processes; five warmups then thirty samples in three batches of ten.'
                },
                verified: cold.length === coldCount && cold.every (item => item.verified) && warm?.verified === true,
                coldSummary: {
                    evaluation: Summary (coldKernel, false),
                    processStartToExit: Summary (cold.filter (item => item.verified).map (item => item.processStartToExitMs), false)
                },
                cold, warm
            });
        }
    } catch (error) { fatalError = Message (error); }
    const verified = fatalError === null && results.length === fixtures.length && results.every (result => result.verified);
    const report = {
        reportVersion: 1, startedAt, completedAt: new Date ().toISOString (),
        runMode: options.smoke ? 'smoke-not-benchmark' : 'engineering-node-baseline',
        status: verified ? 'completed-with-fixture-invariants' : 'failed-or-incomplete',
        performanceVerdict: 'No product latency budgets are adopted or passed by this report.',
        metadata, fatalError, timeoutPerChildMs: options.timeoutMs,
        unexecutedFixtureIds: fixtures.filter (fixture => !results.some (result => result.fixture.id === fixture.id)).map (fixture => fixture.id),
        requestedFixtureIds: fixtures.map (fixture => fixture.id),
        omittedFixtureIds: StudioFixtureIds.filter (id => !fixtures.some (fixture => fixture.id === id)),
        limitations: [
            'Node geometry/validator measurements only. No browser input/rendering, viewer, agent bridge, StudioModel adapter or archive timings.',
            'Cold evaluation includes first WASM initialization and kernel work together; module import is reported separately. Parent processStartToExitMs includes all evaluations, invariant verification, IPC and shutdown; it is not startup-only latency.',
            'Schema fixtures measure the validator, not browser worker creation or scene-history behavior.',
            'No actual browser cancellation, rapid-input waiter-pressure test, 50-cycle history stress, GPU measurements or native-wrapper allocation counting.',
            'Memory samples include output arrays, verification allocations and GC timing; they do not establish a live-WASM allocation count or leak verdict.',
            'The environment may be virtualized. Results do not substitute for reference laptop or physical touch-device evidence.',
            'Expected kernel-budget failures use the current generic error; this harness cannot attribute them to a specific internal budget counter.',
            'Near-limit detail/counts are fixed candidates. A failure remains visible and is never hidden by silently reducing fixture complexity.'
        ],
        results
    };
    const json = JSON.stringify (report, null, 2) + '\n';
    if (options.out === '-') { process.stdout.write (json); }
    else {
        const target = resolve (process.cwd (), options.out);
        await mkdir (dirname (target), { recursive: true });
        await writeFile (target, json, 'utf8');
        process.stdout.write (report.status + ': ' + target + '\n');
    }
    process.exitCode = verified ? 0 : 1;
}

try {
    const args = process.argv.slice (2);
    if (args[0] === '--child') { await ChildMain (args); }
    else { await Main (args); }
} catch (error) {
    process.stderr.write ('3Dstudio benchmark failed: ' + Message (error) + '\n');
    process.exitCode = 1;
    if (process.connected) { process.disconnect (); }
}

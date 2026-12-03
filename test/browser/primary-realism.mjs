import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ObserveCurrentMaterials } from './fixtures/primary-material-probe.mjs';
const root = path.resolve ('build/pages');
const types = { '.html' : 'text/html', '.js' : 'text/javascript', '.css' : 'text/css', '.json' : 'application/json', '.svg' : 'image/svg+xml', '.png' : 'image/png', '.woff' : 'font/woff', '.ttf' : 'font/ttf', '.wasm' : 'application/wasm' };
const browser = await chromium.launch ({ executablePath : process.env.BROWSER_EXECUTABLE || '/usr/bin/chromium', args : ['--no-sandbox', '--enable-unsafe-swiftshader'] });
let materialProbe;
try {
    const page = await browser.newPage ({ viewport : { width : 1500, height : 1000 } }); const errors = [], requests = []; page.on ('pageerror', error => errors.push (error.message)); page.on ('request', request => requests.push (request.url ()));
    await page.route ('https://auto3d.test/**', async route => {
        const url = new URL (route.request ().url ()), name = url.pathname;
        if (name.startsWith ('/api/auth/')) { return route.fulfill ({ json : { user : { id : 'primary-ui', email : 'test@example.com' } } }); }
        if (name === '/api/preferences') { return route.fulfill ({ json : { preferences : { theme : 2, units : 'metric' }, folders : [] } }); }
        if (name.startsWith ('/api/accounts/')) { return route.fulfill ({ json : { isAdmin : false } }); }
        if (name.startsWith ('/api/')) { return route.fulfill ({ json : [] }); }
        try { const file = path.resolve (root, '.' + (name === '/' ? '/index.html' : name)); assert.ok (file.startsWith (root + path.sep)); return route.fulfill ({ body : await readFile (file), contentType : types[path.extname (file)] || 'application/octet-stream' }); }
        catch { return route.fulfill ({ status : 404, body : 'Missing fixture asset' }); }
    });
    await page.goto ('https://auto3d.test/'); await page.waitForFunction (() => window.Auto3D && !document.body.classList.contains ('auth_locked'));
    const call = async (id, args = {}) => { if (process.env.PRIMARY_TEST_PROGRESS) { console.log (id); } const response = await page.evaluate (({ id, args }) => Auto3D.execute (id, args), { id, args }); if (!response.ok && response.error?.code === 'COMMAND_FAILED' && response.error.message === 'The viewer is busy. Retry after loading completes.') { throw Object.assign (new Error (response.error.message), { code : 'VIEWER_BUSY' }); } assert.equal (response.ok, true, JSON.stringify (response)); return response.result; };

    const poll = async predicate => {
        const deadline = Date.now () + 120000;
        for (;;) {
            try { if (await predicate ()) { return; } } catch (error) { if (error.code !== 'VIEWER_BUSY') { throw error; } }
            assert.ok (Date.now () < deadline, 'Timed out waiting for automatic product update.'); await page.waitForTimeout (100);
        }
    };
    materialProbe = await ObserveCurrentMaterials (page);
    await mkdir ('work/primary-realism-review', { recursive : true });
    await call ('ui.primary_products'); await call ('view.background', { preset : 'light' }); await call ('lighting.restore', { mode : 'hdri', environment : 'studio_small_09', brightness : 1, background : false }); await call ('primary.designs.select', { id : 'boston-inspired' });
    await call ('primary.configure', { material : 'frostedGlass' }); const bottle = await call ('primary.generate'); await call ('primary.callouts.set', { visible : false });
    assert.equal ((await call ('primary.inspect')).details.shoulder, 'rounded');
    await call ('primary.materials.open');
    const art = page.getByRole ('region', { name : 'Product label artwork', exact : true }); await art.waitFor ();
    const chooser = page.waitForEvent ('filechooser'); await art.getByRole ('button', { name : 'Import label image', exact : true }).click (); await (await chooser).setFiles ('test/testfiles/obj/texture.png');
    await poll (async () => (await call ('primary.inspect')).artwork.length === 1);
    await call ('primary.artwork.mapping', { zone : 'front', widthMm : 30, heightMm : 35, offsetXmm : 2, offsetYmm : 2, bleedMm : 2, finish : 'glossFilm' }); assert.equal ((await call ('primary.inspect')).artwork[0].bleedMm, 2);
    let materials = await materialProbe.read (call, bottle.objectId); assert.ok (materials.some (m => m.transmission === .94 && m.maps.bumpMap)); assert.ok (materials.some (m => m.name.startsWith ('Primary label') && m.clearcoat === 1));
    await page.locator ('#material_drawer_close').click ();
    const scale = await call ('primary.scale', { factor : 1.15, scaleArtwork : true }); assert.equal (scale.objectId, bottle.objectId);
    const resized = await call ('primary.inspect'); assert.equal (resized.artwork[0].widthMm, 34.5); assert.equal (resized.artwork[0].offsetXmm, 2.3); assert.equal (resized.heightMm, 172.5);
    await call ('history.undo'); await call ('primary.selected.load'); assert.equal ((await call ('primary.inspect')).heightMm, 150); await call ('history.redo'); await call ('primary.selected.load');
    await call ('view.focus', { objectId : bottle.objectId }); await page.waitForTimeout (300); await page.screenshot ({ path : 'work/primary-realism-review/frosted-bottle-label.png' });
    await call ('primary.materials.open'); await art.getByRole ('combobox', { name : 'Label finish', exact : true }).selectOption ('foil');
    await poll (async () => (await materialProbe.read (call, bottle.objectId)).some (m => m.name.startsWith ('Primary label') && m.metalness === 1));
    await page.setViewportSize ({ width : 390, height : 844 }); assert.equal (await page.evaluate (() => document.documentElement.scrollWidth > innerWidth), false); await page.screenshot ({ path : 'work/primary-realism-review/materials-mobile.png' }); await page.setViewportSize ({ width : 1500, height : 1000 });
    await page.locator ('#material_drawer_close').click (); await call ('primary.artwork.remove', { zone : 'front' });
    let previous = bottle.objectId;
    for (const [id, material] of [['standard-beverage', 'aluminum'], ['flat-bottom-coffee', 'kraftFilm'], ['food-deli', 'petClear'], ['rect-cleaner', 'naturalHDPE']]) {
        await call ('object.visibility', { objectId : previous, visible : false }); await call ('primary.designs.select', { id }); await call ('primary.configure', { material });
        const result = await call ('primary.generate'); previous = result.objectId; await call ('primary.callouts.set', { visible : false }); await call ('view.focus', { objectId : result.objectId });
        if (id === 'standard-beverage') {
            assert.ok (result.components.includes ('pull-tab'));
            // Label dieline of the printed wrap: the circumference, no glue overlap, downloaded as SVG and DXF.
            // Exact product CAD: one solid with the wrap label as named, coloured faces.
            const [stepFile, stepResult] = await Promise.all ([page.waitForEvent ('download'), page.evaluate (() => Auto3D.execute ('primary.export.step', { zones : ['wrap'] }))]);
            assert.equal (stepResult.ok, true, JSON.stringify (stepResult)); assert.deepEqual (stepResult.result.labels, ['wrap']);
            const stepText = (await readFile (await stepFile.path ())).toString (); assert.match (stepText, /MANIFOLD_SOLID_BREP/); assert.match (stepText, /STYLED_ITEM\('Label wrap'/);
            // The same product as GLB: the wrap label is its own named mesh and material.
            const [glbFile, glbResult] = await Promise.all ([page.waitForEvent ('download'), page.evaluate (() => Auto3D.execute ('primary.export.glb', { zones : ['wrap'] }))]);
            assert.equal (glbResult.ok, true, JSON.stringify (glbResult)); assert.deepEqual (glbResult.result.meshes, ['Body', 'Label wrap']); assert.match (glbFile.suggestedFilename (), /\.glb$/);
            const glb = await readFile (await glbFile.path ()); assert.equal (glb.toString ('latin1', 0, 4), 'glTF');
            const gltf = JSON.parse (glb.toString ('utf8', 20, 20 + glb.readUInt32LE (12)));
            assert.ok (['Body', 'Label wrap'].every (n => gltf.nodes.some (node => node.name === n && node.mesh !== undefined))); assert.equal (gltf.meshes.length, 2); assert.ok (gltf.materials.some (m => m.name === 'Label wrap'));
            const dieline = await call ('primary.label.dieline', { zone : 'wrap', format : 'json' }); assert.ok (Math.abs (dieline.trim.widthMm - Math.PI * 66.2) < 1e-6); assert.equal (dieline.overlapMm, 0);
            for (const format of ['svg', 'dxf']) {
                const [file] = await Promise.all ([page.waitForEvent ('download'), page.evaluate (format => Auto3D.execute ('primary.label.dieline', { zone : 'wrap', format }), format)]);
                assert.match (file.suggestedFilename (), new RegExp ('wrap label dieline\\.' + format + '$')); const text = (await readFile (await file.path ())).toString ();
                assert.match (text, format === 'svg' ? /<g id="TRIM"/ : /\r\nTRIM\r\n/);
            }
        }
        if (id === 'food-deli') { assert.ok (result.components.includes ('hinge')); }
        materials = await materialProbe.read (call, result.objectId); assert.ok (materials.some (m => m.maps.roughnessMap && m.maps.bumpMap));
        await page.waitForTimeout (400); await page.screenshot ({ path : 'work/primary-realism-review/' + id + '.png' });
    }
    await call ('primary.details.set', { closure : 'fliptop', textureStrength : .8 }); await call ('primary.update');
    const panel = page.getByRole ('region', { name : 'Primary Products', exact : true }); assert.equal (await panel.getByRole ('combobox', { name : 'Cap style', exact : true }).inputValue (), 'fliptop');
    const invalid = await page.evaluate (() => Auto3D.execute ('primary.details.set', { wallMm : 999 })); assert.equal (invalid.ok, false);
    assert.deepEqual (errors, []); console.log ('Realistic products, frosted/translucent textures, label finishes/offsets, scaling, Undo and mobile controls passed.');
} finally { await materialProbe?.dispose (); await browser.close (); }

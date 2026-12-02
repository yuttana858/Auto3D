import * as THREE from 'three';

const SelectionLayer = 31;
const VisibleMaterial = mesh => (Array.isArray (mesh.material) ? mesh.material : [mesh.material]).some (material => material?.visible !== false && material);

// Composite the contour of the selected geometry without changing its material or
// rebuilding its meshes. The bounded mask is only rendered when there is a selection.
export class SelectionOutline
{
    constructor ()
    {
        this.mask = new THREE.WebGLRenderTarget (1, 1, { depthBuffer : true, stencilBuffer : false });
        this.maskMaterial = new THREE.MeshBasicMaterial ({ color : 0xffffff, side : THREE.DoubleSide, toneMapped : false, fog : false });
        this.overlay = new THREE.Scene ();
        this.camera = new THREE.Camera ();
        this.size = new THREE.Vector2 ();
        this.bufferSize = new THREE.Vector2 ();
        this.clearColor = new THREE.Color ();
        this.material = new THREE.ShaderMaterial ({
            uniforms : { mask : { value : this.mask.texture }, offset : { value : new THREE.Vector2 () }, color : { value : new THREE.Color (0x61c5ff) } },
            depthTest : false, depthWrite : false, transparent : true, toneMapped : false,
            vertexShader : `
                varying vec2 vUv;
                void main () { vUv = uv; gl_Position = vec4 (position.xy, 0.0, 1.0); }`,
            fragmentShader : `
                uniform sampler2D mask;
                uniform vec2 offset;
                uniform vec3 color;
                varying vec2 vUv;
                void main () {
                    float center = texture2D (mask, vUv).r;
                    float edge = 0.0;
                    for (int x = -1; x <= 1; x++) {
                        for (int y = -1; y <= 1; y++) {
                            edge = max (edge, texture2D (mask, vUv + vec2 (float (x), float (y)) * offset).r);
                        }
                    }
                    float alpha = max (edge - center, 0.0);
                    gl_FragColor = vec4 (color, alpha);
                    #include <colorspace_fragment>
                }`
        });
        const quad = new THREE.Mesh (new THREE.PlaneGeometry (2, 2), this.material);
        quad.frustumCulled = false;
        this.overlay.add (quad);
    }

    Draw (viewer, roots)
    {
        const { renderer, scene, camera } = viewer;
        if (!roots.length || renderer.getRenderTarget () || renderer.getContext ().isContextLost ()) { return; }

        renderer.getSize (this.size);
        renderer.getDrawingBufferSize (this.bufferSize);
        const { x : width, y : height } = this.bufferSize;
        if (width < 1 || height < 1) { return; }
        const ratio = Math.min (1, 1200 / Math.max (width, height));
        this.mask.setSize (Math.max (1, Math.round (width * ratio)), Math.max (1, Math.round (height * ratio)));
        this.material.uniforms.offset.value.set (2 / this.size.x, 2 / this.size.y);

        const layers = new Map ();
        for (const root of roots) {
            root.traverseVisible (mesh => {
                if (!(mesh.isMesh || mesh.isLine || mesh.isPoints) || !VisibleMaterial (mesh) || layers.has (mesh)) { return; }
                layers.set (mesh, mesh.layers.mask);
                mesh.layers.enable (SelectionLayer);
            });
        }
        if (!layers.size) { return; }

        const background = scene.background;
        const override = scene.overrideMaterial;
        const cameraLayers = camera.layers.mask;
        const autoClear = renderer.autoClear;
        const clearAlpha = renderer.getClearAlpha ();
        const shadowAutoUpdate = renderer.shadowMap.autoUpdate;
        const shadowNeedsUpdate = renderer.shadowMap.needsUpdate;
        renderer.getClearColor (this.clearColor);
        try {
            camera.layers.set (SelectionLayer);
            scene.background = null;
            scene.overrideMaterial = this.maskMaterial;
            renderer.autoClear = false;
            renderer.shadowMap.autoUpdate = false;
            renderer.shadowMap.needsUpdate = false;
            renderer.setClearColor (0x000000, 0);
            renderer.setRenderTarget (this.mask);
            renderer.clear (true, true, false);
            renderer.render (scene, camera);
            renderer.setRenderTarget (null);
            renderer.render (this.overlay, this.camera);
        } finally {
            renderer.setRenderTarget (null);
            renderer.setClearColor (this.clearColor, clearAlpha);
            renderer.autoClear = autoClear;
            renderer.shadowMap.autoUpdate = shadowAutoUpdate;
            renderer.shadowMap.needsUpdate = shadowNeedsUpdate;
            scene.background = background;
            scene.overrideMaterial = override;
            camera.layers.mask = cameraLayers;
            for (const [mesh, mask] of layers) { mesh.layers.mask = mask; }
        }
    }
}

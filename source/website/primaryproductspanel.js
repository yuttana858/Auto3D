import { ProfileChanges } from '../../modules/primary-products/src/profilechanges.js';
import { PrimaryProfileWorkspace } from './primaryprofileworkspace.js';
import { PrimaryProductLiveUpdates } from './primaryproductslive.js';
import { PrimaryLabelCAD } from './primarylabelcad.js';
import { DefaultProductDetails, ScaleProductChanges } from '../../modules/primary-products/src/details.js';
import { ProductCategories, ListProductDesigns, ProductDesign } from '../../modules/primary-products/src/catalog.js';
import { PrimaryProductsArtwork } from './primaryproductsartwork.js';
import { ValidateProductArtwork } from '../../modules/primary-products/src/artwork.js';
import { ScaleLabelCAD } from '../../modules/primary-products/src/labelcad.js';
import { PrimaryProductsWorkspace } from './primaryproductsworkspace.js';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { ProductCalloutRecords } from './dimensioncore.js';
import { DefaultProductDraft, UpdateProductDraft, BottleShape, ProductSize, DimensionChanges } from '../../modules/primary-products/src/state.js';
const moduleUrl = new URL ('./primary-products/primary-products.module.js', import.meta.url);
moduleUrl.search = new URL (import.meta.url).search;
export class PrimaryProductsPanel
{
    constructor (website)
    {
        this.website = website; this.artwork = new PrimaryProductsArtwork (this); this.products = new PrimaryProductsWorkspace (this, async () => { await this.Ensure (); return this.module; }); this.draft = UpdateProductDraft (DefaultProductDraft (), { details : {} }); this.profileEditor = new PrimaryProfileWorkspace (this); this.callouts = true; this.owner = website.auth?.user?.id || null;
        this.panel = document.createElement ('section'); this.panel.id = 'primary_products_module_panel'; this.panel.className = 'primary_products_module_panel'; this.panel.hidden = true; this.panel.setAttribute ('aria-label', 'Primary Products'); website.parameters.rightContainerDiv.appendChild (this.panel);
        website.modulePanels.Register ('primary-products', { title : 'Primary Products', body : this.panel, animated : true, onOpen : () => this.Ensure (), onMode : () => this.Refresh (), onExtended : () => this.profileEditor.Open () });
        this.liveUpdates = new PrimaryProductLiveUpdates (this); this.labelCAD = new PrimaryLabelCAD (this);
        website.auth?.Subscribe?.(user => { const owner = user?.id || null; if (owner !== this.owner) { this.liveUpdates.Cancel (); this.labelCAD.Clear (); this.owner = owner; this.selectionKey = null; this.artworkTarget = null; this.catalogOpen = false; this.artwork.Clear (); this.draft = UpdateProductDraft (DefaultProductDraft (), { details : {} }); this.Refresh (); } });
    }
    Blocked () { return !this.website.auth?.user || this.website.accountReady === false || this.website.sessionEditor.readOnly || this.website.sessionEditor.busy || this.products?.active; }
    UnavailableReason ()
    {
        if (!this.website.auth?.user) { return 'Sign in to generate a product.'; }
        if (this.website.accountReady === false) { return 'Wait for your account to finish loading.'; }
        if (this.website.sessionEditor.readOnly) { return 'Open an editable session to generate a product.'; }
        if (this.products?.active) { return 'Generating product…'; }
        if (this.website.sessionEditor.busy) { return 'Wait for the current scene operation to finish.'; }
        return '';
    }
    Live () { return this.liveUpdates || (this.liveUpdates = new PrimaryProductLiveUpdates (this)); }
    LiveConfigure (changes, objectId) { return this.Live ().Apply (changes, objectId); }
    EditContext ()
    {
        const document = this.website.sessionEditor.document, owner = this.website.auth?.user?.id || null;
        if (!this.editContext || this.editContext.document !== document || this.editContext.owner !== owner) {
            this.editContext = { document, owner, revision : (this.editContext?.revision || 0) + 1 };
        }
        return this.editContext.revision;
    }
    ScaleBlocked ()
    {
        const editor = this.website.sessionEditor, context = this.scaling;
        if (context && editor.document === context.document && this.website.auth?.user?.id === context.owner && (editor.selected?.id || null) === context.objectId) {
            return !this.website.auth?.user || this.website.accountReady === false || editor.readOnly;
        }
        return this.Blocked ();
    }
    SyncSelected (force = false)
    {
        if (this.liveUpdates?.active || this.products?.active || this.website.sessionEditor.busy || !this.website.auth?.user || this.website.accountReady === false) { return false; }
        let selected; try { selected = this.products.Selected (); } catch { this.selectionKey = null; this.artworkTarget = null; return false; }
        const key = this.EditContext () + ':' + selected.object.id + JSON.stringify (selected.definition);
        if (!force && key === this.selectionKey) { return false; }
        this.selectionKey = key;
        try {
            this.artwork.Load (selected.definition, this.website.sessionEditor.document.CompactModel ([selected.object], true));
            this.draft = selected.definition.draft; this.artworkTarget = selected.object.id; return true;
        } catch (error) { this.workspace?.ReportError?.(error.message); return false; }
    }
    RefreshAvailability () { if (this.SyncSelected ()) { this.workspace?.Refresh (); } else { this.workspace?.SetDisabled (); } this.profileEditor?.Sync (); }
    Inspect () { const shape = this.draft.family === 'bottle' ? BottleShape (this.draft) : null; return { catalogCategory : this.catalogCategory || 'bottles', catalogOpen : this.catalogOpen === true, profile : shape ? { ...shape, bodyHeightMm : this.draft.heightMm - shape.shoulderHeightMm - shape.neckHeightMm - shape.capHeightMm } : null, schemaVersion : 1, editContext : this.EditContext (), units : 'mm', ...this.draft, artwork : this.artwork?.Inspect () || [], draftOnly : false, generationAvailable : true, liveObjectId : this.LiveTarget () ? this.website.sessionEditor.selected.id : null, liveUpdating : this.liveUpdates?.active === true, callouts : this.callouts, unavailableReason : this.UnavailableReason (), generating : this.products?.active === true }; }
    // Exact CAD of the current round product (cans) as a STEP solid of revolution, with its applied label zones (or the
    // given zones) as named, coloured faces. Downloads locally; nothing is uploaded and the scene is unchanged.
    async ExportProductStep ({ zones } = {})
    {
        await this.Ensure (); const module = this.module, labels = zones || this.artwork.entries.map (a => a.zone);
        const name = ((this.website.sessionEditor.selected?.name || this.draft.family)).replace (/[^\w .-]+/g, ' ').replace (/\s+/g, ' ').trim () || 'Product';
        const result = module.ProductStep ({ ...this.draft }, { zones : labels, name, colors : { body : this.draft.color || '#b0b4ba', label : '#e0457b' } });
        const filename = name + '.step'; this.website.sessionEditor.Download (result.text, filename, 'model/step');
        return { format : 'step', filename, bytes : result.text.length, units : 'mm', faces : result.faces, labels : result.labels,
            message : `STEP downloaded: one solid in mm, ${result.faces} faces` + (result.labels.length ? `, label region${result.labels.length === 1 ? '' : 's'} ${result.labels.join (' and ')} as named, coloured faces.` : ' (no label zones applied).') };
    }
    // The same product as a review GLB (metres, Y up): the body and each label zone as its own named mesh and material,
    // split exactly where the STEP label faces are, so viewers and DCC tools can select and re-colour the label regions.
    async ExportProductGlb ({ zones } = {})
    {
        await this.Ensure (); const module = this.module, labels = zones || this.artwork.entries.map (a => a.zone);
        const name = ((this.website.sessionEditor.selected?.name || this.draft.family)).replace (/[^\w .-]+/g, ' ').replace (/\s+/g, ' ').trim () || 'Product';
        const mesh = module.ProductMesh ({ ...this.draft }, { zones : labels }), metal = /alumin|steel|tin/i.test (this.draft.material || '');
        const scene = new THREE.Scene (), root = new THREE.Group (); root.name = name; scene.add (root);
        for (const group of mesh.groups) {
            const geometry = new THREE.BufferGeometry ();
            geometry.setAttribute ('position', new THREE.BufferAttribute (Float32Array.from (group.positions, v => v / 1000), 3)); geometry.setAttribute ('normal', new THREE.BufferAttribute (Float32Array.from (group.normals), 3));
            geometry.setIndex (group.indices);
            const material = group.label ? new THREE.MeshStandardMaterial ({ color : new THREE.Color ('#e0457b'), roughness : 0.5, metalness : 0 }) : new THREE.MeshStandardMaterial ({ color : new THREE.Color (this.draft.color || '#b0b4ba'), roughness : metal ? 0.3 : 0.45, metalness : metal ? 1 : 0 });
            material.name = group.name; const node = new THREE.Mesh (geometry, material); node.name = group.name; node.userData = group.label ? { labelZone : group.label } : {}; root.add (node);
        }
        root.userData = { units : 'm', source : 'Auto3D Primary Products', labelZones : mesh.labels };
        const bytes = await new GLTFExporter ().parseAsync (scene, { binary : true }), filename = name + '.glb';
        this.website.sessionEditor.Download (bytes, filename, 'model/gltf-binary');
        return { format : 'glb', filename, bytes : bytes.byteLength, units : 'm', meshes : mesh.groups.map (g => g.name), labels : mesh.labels, triangles : mesh.triangles,
            message : `GLB downloaded in metres: ${mesh.groups.length} mesh${mesh.groups.length === 1 ? '' : 'es'}` + (mesh.labels.length ? `, label region${mesh.labels.length === 1 ? '' : 's'} ${mesh.labels.join (' and ')} as named meshes with their own material.` : ' (no label zones applied).') };
    }
    // Label dieline (print template) of the current product draft's label zone, at physical scale: downloads SVG or DXF,
    // or returns the dieline (format json). Built from the same zones as the 3D label, so art designed on it lands where it
    // shows on the model; import it with the dieline's bleed.
    async ExportDieline ({ zone, format = 'svg', bleedMm, safeMm, overlapMm } = {})
    {
        if (!['svg', 'dxf', 'json'].includes (format)) { throw new Error ('Choose SVG, DXF or JSON.'); }
        await this.Ensure (); const module = this.module, options = Object.fromEntries (Object.entries ({ zone : zone || this.draft.labelZone, bleedMm, safeMm, overlapMm }).filter (([, v]) => v !== undefined));
        const dieline = module.LabelDieline (this.draft, options);
        if (format === 'json') { return dieline; }
        const name = ((this.website.sessionEditor.selected?.name || this.draft.family) + ' ' + dieline.zone + ' label').replace (/[^\w .-]+/g, ' ').replace (/\s+/g, ' ').trim ();
        const text = format === 'svg' ? module.DielineSvg (dieline, { name }) : module.DielineDxf (dieline, { name }), filename = name + ' dieline.' + format;
        this.website.sessionEditor.Download (text, filename, format === 'svg' ? 'image/svg+xml' : 'application/dxf');
        return { format, filename, bytes : text.length, units : 'mm', zone : dieline.zone, trim : dieline.trim, bleedMm : dieline.bleedMm, safeMm : dieline.safeMm, overlapMm : dieline.overlapMm, artwork : dieline.artwork,
            message : `Dieline downloaded: ${dieline.zone} label ${dieline.trim.widthMm.toFixed (1)} × ${dieline.trim.heightMm.toFixed (1)} mm trim, ${dieline.bleedMm} mm bleed${dieline.overlapMm ? `, ${dieline.overlapMm} mm glue overlap` : ''}.` };
    }
    Configure (changes)
    {
        if (this.Blocked ()) { throw new Error ('Open an editable session before changing the product draft.'); }
        const next = UpdateProductDraft (this.draft, changes.family && changes.family !== this.draft.family && changes.details === undefined ? { ...changes, details : {} } : changes);
        if (next.family !== this.draft.family && this.artwork?.entries.length) { throw new Error ('Remove artwork before changing product family.'); }
        ValidateProductArtwork (next, this.artwork?.Inspect () || []); this.draft = next; this.Refresh (); return this.Inspect ();
    }
    Details (changes)
    {
        return this.Configure ({ details : this.DetailChanges (changes) });
    }
    DetailChanges (changes)
    {
        if (changes === null) { return null; }
        const construction = ['glassPreset', 'baseMm', 'capWallMm', 'capMaterial', 'capColor'];
        if (this.draft.family === 'bottle' && Object.keys (changes).some (key => construction.includes (key))) {
            const special = Object.fromEntries (Object.entries (changes).filter (([key]) => construction.includes (key) || key === 'wallMm' || key === 'closure'));
            return { ...ProfileChanges (this.draft, special).details, ...Object.fromEntries (Object.entries (changes).filter (([key]) => !Object.hasOwn (special, key))) };
        }
        return { ...(this.draft.details || DefaultProductDetails (this.draft)), ...changes, ...(this.draft.family === 'bottle' && changes.wallMm !== undefined ? { glassPreset : 'custom' } : {}) };
    }
    LiveDetails (changes) { return this.LiveConfigure ({ details : this.DetailChanges (changes) }); }
    FitSelected ()
    {
        if (this.Blocked ()) { throw new Error ('Open an editable, idle session to frame the product.'); }
        const { object } = this.products.Selected (); this.website.layouter?.Resize ();
        this.website.sessionEditor.Focus (); this.website.viewer?.navigation?.FinishCameraMovement ();
        return { objectId : object.id, fitted : true };
    }
    async Scale ({ factor, scaleArtwork = true, objectId }, { live = false } = {})
    {
        if (this.Blocked () || typeof scaleArtwork !== 'boolean') { throw new Error ('Open an editable session and choose whether to scale artwork.'); }
        const editor = this.website.sessionEditor, document = editor.document, owner = this.website.auth?.user?.id;
        const target = this.LiveTarget () ? editor.selected : null;
        if (objectId !== undefined && objectId !== (target?.id || null)) { throw new Error ('The selected product changed. Edit its current size.'); }
        const next = UpdateProductDraft (this.draft, ScaleProductChanges (this.draft, factor, { live }));
        const entries = ValidateProductArtwork (next, this.artwork.Inspect ().map (a => scaleArtwork ? { ...a, widthMm : a.widthMm*factor, heightMm : a.heightMm*factor, ...(a.cad ? { cad : ScaleLabelCAD (a.cad, a.widthMm*factor, a.heightMm*factor) } : {}), ...(a.offsetXmm !== undefined ? { offsetXmm : a.offsetXmm*factor } : {}), ...(a.offsetYmm !== undefined ? { offsetYmm : a.offsetYmm*factor } : {}) } : a));
        const before = this.draft, arts = this.artwork.entries; this.draft = next; this.artwork.entries = entries;
        this.scaling = { document, owner, objectId : target?.id || null };
        try { const result = target ? await this.products.Generate (true, true) : null; this.Refresh (); return { ...ProductSize (next), updated : Boolean (result), objectId : result?.objectId || null, scaleArtwork }; }
        catch (error) {
            if (editor.document === document && this.website.auth?.user?.id === owner) {
                if (editor.selected === target) { this.draft = before; this.artwork.entries = arts; }
                this.SyncSelected (true); this.Refresh ();
            }
            throw error;
        }
        finally { this.scaling = null; this.Refresh (); }
    }
    Catalog (category = 'bottles', open = true)
    {
        if (['clamshell-retail', 'clamshell-food'].includes (category)) { category = 'clamshells'; }
        if (!Object.hasOwn (ProductCategories, category) || typeof open !== 'boolean') { throw new Error ('Choose a valid product category and drawer state.'); }
        this.catalogCategory = category; this.catalogOpen = open; this.Refresh (); return { category, open, designs : ListProductDesigns (category) };
    }
    SelectDesign (id)
    {
        if (this.Blocked ()) { throw new Error ('Open an editable idle session.'); }
        const next = ProductDesign (id); ValidateProductArtwork (next, this.artwork?.Inspect () || []);
        if (next.family !== this.draft.family && this.artwork?.entries.length) { throw new Error ('Remove artwork before changing product family.'); }
        this.draft = next; this.Refresh (); return this.Inspect ();
    }
    // Parametric resize shared by the panel's Enter key and primary.dimensions.set: update the draft, then rebuild the
    // selected generated product of the same family in one Undo step.
    async SetDimensions (dimensions, apply = true)
    {
        if (this.Blocked ()) { throw new Error ('Open an editable idle session before changing product dimensions.'); }
        if (typeof apply !== 'boolean') { throw new Error ('Choose whether to apply the dimensions to the selected product.'); }
        this.Configure (DimensionChanges (this.draft, dimensions));
        const target = apply && this.LiveTarget (); const result = target ? await this.products.Generate (true, true) : null;
        const size = ProductSize (this.draft), text = [size.widthMm, size.lengthMm, size.heightMm].map (v => Math.round (v * 100) / 100).join (' × ') + ' mm';
        return { ...size, units : 'mm', updated : Boolean (result), objectId : result?.objectId || null, message : result ? 'Resized selected product to ' + text + '.' : 'Draft set to ' + text + '. Select a generated ' + this.draft.family + ' to resize it live, or Generate.' };
    }
    // W × L × H callouts on the 3D model: the setting applies to newly generated products, and to the selected generated
    // product immediately (one Undo step through the Dimensions layer).
    SetCallouts (visible)
    {
        if (typeof visible !== 'boolean') { throw new Error ('Choose whether to show W × L × H callouts.'); }
        if (this.Blocked ()) { throw new Error ('Open an editable idle session before changing callouts.'); }
        this.callouts = visible; let object = null; try { object = this.products.Selected ().object; } catch { object = null; }
        let changed = false;
        if (object) {
            const doc = this.website.sessionEditor.document, current = doc.dimensions || [], own = current.filter (d => d.objectId === object.id && d.kind === 'design');
            if (visible && !own.length) { this.website.dimensions.Change ([...current, ...ProductCalloutRecords (doc, object)], true); changed = true; }
            if (!visible && own.length) { this.website.dimensions.Change (current.filter (d => !own.includes (d))); changed = true; }
        }
        this.Refresh (); return { callouts : visible, objectId : object?.id || null, changed, message : (visible ? 'W × L × H callouts on' : 'W × L × H callouts off') + (object ? ' for the selected product.' : ' for new products.') };
    }
    LiveTarget ()
    {
        try { return this.products.Selected ().definition.draft.family === this.draft.family; } catch { return false; }
    }
    async GenerateDesign (id)
    {
        this.SelectDesign (id); const result = await this.products.Generate ();
        return { ...result, design : id, message : 'Generated ' + ListProductDesigns ().find (design => design.id === id).name + '.' };
    }
    Reset ()
    {
        if (this.Blocked ()) { throw new Error ('Open an editable session before changing the product draft.'); }
        this.labelCAD?.Clear (); this.artwork?.Clear (); this.draft = UpdateProductDraft (DefaultProductDraft (), { details : {} }); this.Refresh (); return this.Inspect ();
    }
    async UpdateProfile (changes, objectId)
    {
        if (this.Blocked ()) { throw new Error ('Open an editable, idle session to edit a product.'); }
        const selected = this.products.Selected ();
        if (objectId !== undefined && objectId !== selected.object.id) { throw new Error ('The selected product changed. Edit its current profile.'); }
        const next = ProfileChanges (selected.definition.draft, changes);
        ValidateProductArtwork (next, selected.definition.artwork || []);
        const previous = { draft : this.draft, entries : this.artwork.entries, resources : this.artwork.resources };
        this.profileEditor.committing = true;
        try {
            this.artwork.Load (selected.definition, this.website.sessionEditor.document.CompactModel ([selected.object], true)); this.draft = next;
            const result = await this.products.Generate (true, true, changes);
            return { ...result, message : 'Model updated. Undo restores the previous dimensions.' };
        } catch (error) { this.draft = previous.draft; this.artwork.entries = previous.entries; this.artwork.resources = previous.resources; throw error; }
        finally { this.profileEditor.committing = false; this.Refresh (); }
    }
    async OpenMaterials ()
    {
        this.products.LoadSelected (); await this.Ensure ();
        this.artworkTarget = this.products.Selected ().object.id;
        await this.website.modulePanels.Set ('primary-products', 'minimal');
        this.website.materialPanel.Open (); return { opened : true, objectId : this.artworkTarget };
    }
    async MountArtwork (parent)
    {
        if (this.profileEditor.open) { return false; }
        let selected;
        try { selected = this.products.Selected (); } catch { return; }
        const id = selected.object.id; await this.Ensure ();
        if (!parent.isConnected || this.website.sessionEditor.selected?.id !== id) { return; }
        if (this.artworkTarget !== id) { this.products.LoadSelected (); this.artworkTarget = id; }
        parent.appendChild (this.workspace.artworkRoot); this.Refresh (); return true;
    }
    async ChangeArtwork (action)
    {
        const selectedId = this.website.sessionEditor.selected?.id, live = this.LiveTarget () && this.artworkTarget === selectedId, document = this.website.sessionEditor.document, owner = this.website.auth?.user?.id;
        const previous = { entries : this.artwork.entries, resources : new Map (this.artwork.resources) };
        try {
            const result = await action ();
            if (live) {
                if (this.website.sessionEditor.document !== document || this.website.auth?.user?.id !== owner || this.website.sessionEditor.selected?.id !== selectedId) { throw new Error ('The label target changed. Reopen the selected product.'); }
                this.artworkTarget = selectedId; await this.ApplyArtwork ();
            }
            return result;
        } catch (error) { if (document === this.website.sessionEditor.document && owner === this.website.auth?.user?.id && selectedId === this.website.sessionEditor.selected?.id) { this.artwork.entries = previous.entries; this.artwork.resources = previous.resources; this.Refresh (); } throw error; }
    }
    async ApplyArtwork ()
    {
        const selected = this.products.Selected ();
        if (selected.object.id !== this.artworkTarget) { throw new Error ('Open the material editor for the selected product first.'); }
        const shape = d => { const copy = { ...d }; delete copy.labelZone; return JSON.stringify (copy); };
        if (shape (selected.definition.draft) !== shape (this.draft)) { throw new Error ('Apply product changes before applying label artwork.'); }
        return this.products.Generate (true, true);
    }
    async Ensure ()
    {
        if (!this.loading) {
            this.panel.textContent = 'Loading Primary Products…';
            this.loading = (async () => {
                if (!this.styles) {
                    const css = new URL ('./primary-products.module.css', moduleUrl); css.search = moduleUrl.search;
                    this.styles = document.createElement ('link'); this.styles.rel = 'stylesheet'; this.styles.href = css.href;
                    await new Promise ((resolve, reject) => { this.styles.onload = resolve; this.styles.onerror = () => { this.styles.remove (); this.styles = null; reject (new Error ('Unable to load Primary Products styles. Open the module to retry.')); }; document.head.appendChild (this.styles); });
                }
                const url = new URL (moduleUrl); if (this.attempts) { url.searchParams.set ('retry', String (this.attempts)); } this.attempts = (this.attempts || 0) + 1;
                const module = await import (url.href); if (module.PrimaryProductsAPIVersion !== 1) { throw new Error ('Unsupported Primary Products module.'); } this.module = module; this.panel.replaceChildren ();
                this.workspace = new module.PrimaryProductsPanel ({ openProfile : () => this.profileEditor.Open (), setDetails : changes => this.LiveDetails (changes), scaleProduct : args => this.Scale (args, { live : true }), scaleBlocked : () => this.ScaleBlocked (), openMaterials : () => this.OpenMaterials (), applyArtwork : () => this.ApplyArtwork (), catalog : (category, open) => this.Catalog (category, open), selectDesign : id => this.SelectDesign (id), generateDesign : id => this.GenerateDesign (id), setCallouts : visible => this.SetCallouts (visible), setDimensions : dimensions => this.LiveConfigure (DimensionChanges (this.draft, dimensions)), inspect : () => this.Inspect (), configure : changes => this.Configure (changes), liveConfigure : changes => this.LiveConfigure (changes), liveBlocked : () => this.Live ().Blocked (), openLabelCAD : zone => this.labelCAD.Open ({ zone }), fitSelected : () => this.FitSelected (), reset : () => this.Reset (), generate : () => this.products.Generate (), update : () => this.products.Generate (true), loadSelected : () => this.products.LoadSelected (), artworkOpen : () => this.artwork.Open (), artworkText : args => this.ChangeArtwork (() => this.artwork.Text (args)), artworkRemove : zone => this.ChangeArtwork (() => this.artwork.Remove ({ zone })), artworkMapping : args => this.ChangeArtwork (() => this.artwork.Mapping (args)), exportDieline : format => this.ExportDieline ({ format }), exportProductStep : () => this.ExportProductStep (), exportProductGlb : () => this.ExportProductGlb (), artworkPreview : zone => { if (this.previewUrl) { URL.revokeObjectURL (this.previewUrl); this.previewUrl = null; } const a = this.artwork.entries.find (a => a.zone === zone), r = a && this.artwork.resources.get (a.resourceId); if (r) { this.previewUrl = URL.createObjectURL (new Blob ([r.buffer], { type : a.mime })); } return this.previewUrl; }, units : () => this.website.preferences.units, blocked : () => this.Blocked () }, this.panel);
            })().catch (error => { this.loading = null; this.panel.textContent = error.message; throw error; });
        }
        await this.loading; this.Refresh ();
    }
    Open () { return this.website.modulePanels.Open ('primary-products'); }
    Refresh () { this.SyncSelected (); this.workspace?.Refresh (); this.profileEditor?.Sync (); }
}

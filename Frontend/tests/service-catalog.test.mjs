import test from "node:test";
import assert from "node:assert/strict";
import {mountCatalog} from "../js/integration/service-catalog.mjs";
const words = en => ({en, si: "synthetic", ta: "synthetic"});
const service = {serviceId: "passport_service", title: words("Passport"), description: words("Prototype"), disclaimer: words("Unverified"), configurationVersion: "1", availability: "prototype_available", verificationStatus: "unverified_prototype"};
const pending = {...service, serviceId: "vehicle_licence_service", title: words("Vehicle licence"), availability: "pending_scope_confirmation"};
const category = {categoryId: "first_passport", title: words("First passport"), description: words("Prototype")};
const requirement = {documentTypeId: "birth_certificate", requirementLevel: "mandatory", title: words("Birth certificate"), description: words("<img src=x onerror=alert(1)>")};
function element() {
    return {disabled: true, value: "", textContent: "", children: [], handlers: {}, style: {}, naturalWidth: 640, naturalHeight: 400,
        async decode() {}, removeAttribute(name) {delete this[name];},
        replaceChildren(...nodes) {this.children = nodes;}, append(node) {this.children.push(node);},
        addEventListener(event, fn) {this.handlers[event] = fn;}};
}
function fixture() {
    const nodes = Object.fromEntries(["catalogLoad", "catalogService", "catalogCategory", "catalogStatus", "catalogDetails", "catalogRequirements", "checklistFields", "checklistEvaluate", "checklistResult", "walletDocument", "walletUpload", "walletReplace", "walletStatus", "walletRecords", "walletRetrieve", "walletPreview", "walletHide", "consistencyCheck", "consistencyResult", "consistencyStatus", "readinessCheck", "readinessStatus", "readinessResult", "submissionAck", "submissionSend", "submissionStatus", "submissionResult"].map(id => [id, element()]));
    const calls = []; let active = true;
    const responses = {listServices: {services: [service, pending]}, getServiceCategories: {service, categories: [category]}, getServiceRequirements: {service, category, documentRequirements: [requirement]}};
    const client = {async call(name, data) {calls.push([name, data]); return responses[name];}};
    const stop = mountCatalog({doc: {getElementById: id => nodes[id], createElement: element}, client, isActive: () => active});
    return {nodes, calls, responses, client, stop, end: () => {active = false;}, load: () => nodes.catalogLoad.handlers.click(), select: id => {nodes.catalogService.value = id; return nodes.catalogService.handlers.change();}, category: id => {nodes.catalogCategory.value = id; return nodes.catalogCategory.handlers.change();}};
}
test("catalog is read only, selected requirements render as literal text", async () => {
    const f = fixture(); assert.equal(f.calls.length, 0); await f.load(); await f.select(service.serviceId); await f.category(category.categoryId);
    assert.deepEqual(f.calls, [["listServices", {}], ["getServiceCategories", {serviceId: service.serviceId}], ["getServiceRequirements", {serviceId: service.serviceId, categoryId: category.categoryId}]]);
    assert.match(f.nodes.catalogRequirements.children[0].textContent, /<img src=x onerror=alert\(1\)>/); assert.match(f.nodes.catalogStatus.textContent, /Unverified/);
});
test("pending service cannot request categories", async () => {
    const f = fixture(); await f.load(); await f.select(pending.serviceId); assert.equal(f.calls.length, 1); assert.equal(f.nodes.catalogCategory.disabled, true); assert.match(f.nodes.catalogStatus.textContent, /Pending scope/);
});
test("unknown service and category cannot trigger requests", async () => {
    const f = fixture(); await f.load(); await f.select("invented"); await f.select(service.serviceId); await f.category("invented"); assert.equal(f.calls.length, 2);
});
test("malformed or duplicate catalog fails closed", async () => {
    for (const services of [[service, service], [{...service, verificationStatus: "verified_statutory"}], [{...service, title: {}}]]) {
        const f = fixture(); f.responses.listServices = {services}; await f.load(); assert.equal(f.nodes.catalogService.disabled, true); assert.match(f.nodes.catalogStatus.textContent, /failed/);
    }
});
test("mismatched category response clears prior requirements", async () => {
    const f = fixture(); await f.load(); await f.select(service.serviceId); await f.category(category.categoryId); f.responses.getServiceRequirements = {service, category: {...category, categoryId: "wrong"}, documentRequirements: [requirement]}; await f.category(category.categoryId); assert.equal(f.nodes.catalogRequirements.children.length, 0); assert.match(f.nodes.catalogStatus.textContent, /failed/);
});
test("configuration version mismatch blocks category selection", async () => {
    const f = fixture(); await f.load(); f.responses.getServiceCategories = {service: {...service, configurationVersion: "2"}, categories: [category]}; await f.select(service.serviceId); assert.equal(f.nodes.catalogCategory.disabled, true);
});
test("session loss during request suppresses results", async () => {
    const f = fixture(); let release; f.client.call = () => new Promise(r => {release = r;}); const work = f.load(); f.end(); release({services: [service]}); await work; assert.equal(f.nodes.catalogService.children.length, 1); assert.equal(f.nodes.catalogLoad.disabled, true);
});
test("logout cleanup clears catalog and blocks late results", async () => {
    const f = fixture(); await f.load(); let release; f.client.call = () => new Promise(r => {release = r;}); const work = f.select(service.serviceId); f.stop(); release({service, categories: [category]}); await work; assert.equal(f.nodes.catalogCategory.children.length, 1); assert.equal(f.nodes.catalogDetails.textContent, ""); assert.equal(f.nodes.catalogLoad.disabled, true);
});
test("duplicate request is suppressed and errors are generic", async () => {
    const f = fixture(); let reject; let count = 0; f.client.call = () => {count++; return new Promise((_,r) => {reject = r;});}; const first = f.load(); await f.load(); assert.equal(count, 1); reject(new Error("private details")); await first; assert.doesNotMatch(f.nodes.catalogStatus.textContent, /private details/); assert.equal(f.nodes.catalogLoad.disabled, false);
});

const conditional = {...requirement, documentTypeId: "conditional_doc", requirementLevel: "conditional", title: words("Conditional document")};
const optional = {...requirement, documentTypeId: "optional_doc", requirementLevel: "optional", title: words("Optional document")};
function result(declared = []) {
    const missing = declared.includes(requirement.documentTypeId) ? [] : [requirement.documentTypeId];
    return {ok: true, serviceId: service.serviceId, categoryId: category.categoryId, configurationVersion: service.configurationVersion,
        verificationStatus: "unverified_prototype", status: missing.length ? "incomplete" : "needs_review",
        declaredPresentDocumentTypeIds: declared, mandatoryDocumentsDeclaredPresent: !missing.length,
        missingMandatoryDocumentTypeIds: missing, unresolvedConditionalDocumentTypeIds: [conditional.documentTypeId], manualVerificationRequired: true};
}
async function checklist() {
    const f = fixture(); f.responses.getServiceRequirements.documentRequirements = [requirement, conditional, optional];
    await f.load(); await f.select(service.serviceId); await f.category(category.categoryId);
    f.evaluate = () => f.nodes.checklistEvaluate.handlers.click();
    f.inputs = () => f.nodes.checklistFields.children.map(row => row.children[0].children[0]);
    f.toggle = (i, checked = true) => { const input = f.inputs()[i]; input.checked = checked; input.handlers.change(); };
    return f;
}
test("no declarations returns server incomplete and unresolved conditional", async () => {
    const f = await checklist(); f.responses.evaluateServiceRequirements = result(); await f.evaluate();
    assert.deepEqual(f.calls.at(-1), ["evaluateServiceRequirements", {serviceId: service.serviceId, categoryId: category.categoryId, declaredPresentDocumentTypeIds: []}]);
    assert.match(f.nodes.checklistResult.textContent, /Incomplete.*Missing mandatory: Birth certificate.*Unresolved conditional: Conditional document.*Manual verification required/);
});
test("all mandatory declared needs review even with conditional declared", async () => {
    const f = await checklist(); f.toggle(0); f.toggle(1); f.responses.evaluateServiceRequirements = result([requirement.documentTypeId, conditional.documentTypeId]); await f.evaluate();
    assert.match(f.nodes.checklistResult.textContent, /Needs review.*Missing mandatory: None.*Unresolved conditional: Conditional document/);
    assert.deepEqual(f.calls.at(-1)[1].declaredPresentDocumentTypeIds, [requirement.documentTypeId, conditional.documentTypeId]);
    f.toggle(0, false); assert.equal(f.nodes.checklistResult.textContent, "");
});
test("unavailable or unknown selection cannot evaluate", async () => {
    const f = await checklist(); await f.select(pending.serviceId); const count = f.calls.length; await f.evaluate(); assert.equal(f.calls.length, count);
    assert.equal(f.nodes.checklistEvaluate.disabled, true); assert.equal(f.nodes.checklistFields.children.length, 0);
});
test("category change clears declarations and result", async () => {
    const f = await checklist(); f.toggle(0); f.responses.evaluateServiceRequirements = result([requirement.documentTypeId]); await f.evaluate();
    await f.category(category.categoryId); assert.equal(f.nodes.checklistResult.textContent, ""); assert.ok(f.inputs().every(input => !input.checked));
});
test("malformed evaluation cannot claim success", async () => {
    for (const patch of [{manualVerificationRequired:false}, {configurationVersion:"2"}, {categoryId:"wrong"}, {status:"needs_review"}, {missingMandatoryDocumentTypeIds:[]}, {unresolvedConditionalDocumentTypeIds:[]}, {declaredPresentDocumentTypeIds:["invented"]}, {verificationStatus:"verified_statutory"}]) {
        const f = await checklist(); f.responses.evaluateServiceRequirements = {...result(), ...patch}; await f.evaluate();
        assert.equal(f.nodes.checklistResult.textContent, ""); assert.match(f.nodes.catalogStatus.textContent, /failed/);
    }
});
test("logout clears declarations and suppresses in-flight evaluation", async () => {
    const f = await checklist(); f.toggle(0); let resolve; f.client.call = () => new Promise(r => {resolve = r;});
    const pending = f.evaluate(); f.stop(); resolve(result([requirement.documentTypeId])); await pending;
    assert.equal(f.nodes.checklistFields.children.length, 0); assert.equal(f.nodes.checklistResult.textContent, ""); assert.equal(f.nodes.checklistEvaluate.disabled, true);
});
test("duplicate evaluation blocked and response with changed selection suppressed", async () => {
    const f = await checklist(); let resolve; let count = 0; f.client.call = () => {count++; return new Promise(r => {resolve = r;});};
    const work = f.evaluate(); await f.evaluate(); assert.equal(count, 1); f.nodes.catalogCategory.value = "other"; resolve(result()); await work;
    assert.equal(f.nodes.checklistResult.textContent, ""); assert.equal(f.nodes.checklistEvaluate.disabled, true);
});
test("session loss and generic request failure leave no evaluation result", async () => {
    const f = await checklist(); let resolve; f.client.call = () => new Promise(r => {resolve = r;}); const pending = f.evaluate(); f.end(); resolve(result()); await pending;
    assert.equal(f.nodes.checklistResult.textContent, ""); assert.equal(f.nodes.checklistEvaluate.disabled, true);
    const g = await checklist(); g.responses.evaluateServiceRequirements = result(); await g.evaluate(); g.client.call = async () => {throw Error("private details");}; await g.evaluate();
    assert.equal(g.nodes.checklistResult.textContent, ""); assert.doesNotMatch(g.nodes.catalogStatus.textContent, /private details/);
});

function uploadResponse(overrides = {}) {
    const now = Date.now();
    return {documentId: "12345678-1234-4234-9234-123456789abc", version: 1, serviceId: service.serviceId,
        categoryId: category.categoryId, documentTypeId: requirement.documentTypeId, declaredDocumentType: "birth_certificate",
        configurationVersion: service.configurationVersion, mimeType: "image/jpeg", sizeBytes: 1000, width: 640,
        height: 400, readyAtMs: now, expiresAtMs: now + 60000, manualVerificationRequired: true, ...overrides};
}
async function wallet() {
    const f = await checklist();
    f.nodes.walletDocument.value = requirement.documentTypeId; f.nodes.walletDocument.handlers.change();
    f.upload = () => f.nodes.walletUpload.handlers.click();
    f.responses.uploadDocument = uploadResponse(); return f;
}
test("synthetic upload uses selected registry context and safe metadata", async () => {
    const f = await wallet(); assert.equal(f.nodes.walletUpload.disabled, false);
    assert.deepEqual(f.nodes.walletDocument.children.map(x => x.value), ["", requirement.documentTypeId]);
    await f.upload(); const [name, body] = f.calls.at(-1);
    assert.equal(name, "uploadDocument"); assert.deepEqual(Object.keys(body).sort(), ["categoryId", "contentBase64", "documentTypeId", "idempotencyKey", "mimeType", "serviceId"].sort());
    assert.equal(body.documentTypeId, requirement.documentTypeId); assert.equal(body.serviceId, service.serviceId); assert.equal(body.categoryId, category.categoryId);
    assert.equal(body.mimeType, "image/png"); assert.match(body.idempotencyKey, /^[0-9a-f-]{36}$/i);
    assert.equal(Buffer.from(body.contentBase64, "base64").subarray(0,8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(f.nodes.walletRecords.children.length, 1); assert.match(f.nodes.walletRecords.children[0].textContent, /Manual verification required/);
    assert.equal(f.nodes.walletUpload.disabled, true); const count = f.calls.length; await f.upload(); assert.equal(f.calls.length,count);
});
test("pending and unsupported document types cannot upload", async () => {
    const f = await wallet(); f.nodes.walletDocument.value = conditional.documentTypeId; f.nodes.walletDocument.handlers.change();
    let count = f.calls.length; await f.upload(); assert.equal(f.calls.length,count); assert.equal(f.nodes.walletUpload.disabled,true);
    await f.select(pending.serviceId); count = f.calls.length; await f.upload(); assert.equal(f.calls.length,count); assert.equal(f.nodes.walletDocument.disabled,true);
});
test("unconfirmed upload retries the same idempotency key", async () => {
    const f = await wallet(); f.responses.uploadDocument = undefined; await f.upload();
    const key = f.calls.at(-1)[1].idempotencyKey; assert.match(f.nodes.walletStatus.textContent,/not confirmed/);
    f.responses.uploadDocument = uploadResponse(); await f.upload(); assert.equal(f.calls.at(-1)[1].idempotencyKey,key);
    assert.equal(f.nodes.walletRecords.children.length,1);
});
test("malformed or mismatched upload metadata is rejected", async () => {
    for (const overrides of [{manualVerificationRequired:false},{documentTypeId:"invented"},{configurationVersion:"wrong"},{version:2},{documentId:"<script>"},{mimeType:"image/png"},{expiresAtMs:1}]) {
        const f=await wallet(); f.responses.uploadDocument=uploadResponse(overrides); await f.upload();
        assert.equal(f.nodes.walletRecords.children.length,0); assert.match(f.nodes.walletStatus.textContent,/not confirmed/);
    }
});
test("category change clears uploaded metadata and selection", async () => {
    const f=await wallet(); await f.upload(); await f.category(category.categoryId);
    assert.equal(f.nodes.walletRecords.children.length,0); assert.equal(f.nodes.walletDocument.value,""); assert.equal(f.nodes.walletUpload.disabled,true);
});
test("logout suppresses late upload result", async () => {
    const f=await wallet(); let resolve; f.client.call=()=>new Promise(r=>resolve=r); const pending=f.upload(); f.stop(); resolve(uploadResponse()); await pending;
    assert.equal(f.nodes.walletRecords.children.length,0); assert.equal(f.nodes.walletUpload.disabled,true); assert.match(f.nodes.walletStatus.textContent,/Session ended/);
});
test("duplicate uploads and stale selections suppress results", async () => {
    const f=await wallet(); let resolve,calls=0; f.client.call=()=>{calls++;return new Promise(r=>resolve=r);};
    const pending=f.upload(); await f.upload(); assert.equal(calls,1); f.nodes.catalogCategory.value="wrong"; resolve(uploadResponse()); await pending;
    assert.equal(f.nodes.walletRecords.children.length,0); assert.equal(f.nodes.walletUpload.disabled,true);
});
test("session loss during upload fails closed", async () => {
    const f=await wallet(); let resolve; f.client.call=()=>new Promise(r=>resolve=r); const pending=f.upload(); f.end(); resolve(uploadResponse()); await pending;
    assert.equal(f.nodes.walletRecords.children.length,0); assert.equal(f.nodes.walletUpload.disabled,true);
});

async function replacement() {
    const f = await wallet(); await f.upload();
    f.replace = () => f.nodes.walletReplace.handlers.click();
    f.responses.replaceDocument = uploadResponse({version: 2});
    return f;
}
test("replacement disabled before confirmed upload and unavailable selection", async () => {
    const f = await wallet(); const count = f.calls.length;
    assert.equal(f.nodes.walletReplace.disabled,true); await f.nodes.walletReplace.handlers.click(); assert.equal(f.calls.length,count);
    await f.upload(); assert.equal(f.nodes.walletReplace.disabled,false);
    await f.select(pending.serviceId); assert.equal(f.nodes.walletReplace.disabled,true);
});
test("replacement uses same document ID, separate key and distinct synthetic image", async () => {
    const f = await replacement(); const upload = f.calls.at(-1)[1]; await f.replace();
    const [name, body] = f.calls.at(-1); assert.equal(name,"replaceDocument");
    assert.deepEqual(Object.keys(body).sort(), [...Object.keys(upload),"documentId"].sort());
    assert.equal(body.documentId,uploadResponse().documentId); assert.notEqual(body.idempotencyKey,upload.idempotencyKey);
    assert.equal(body.serviceId,upload.serviceId); assert.equal(body.categoryId,upload.categoryId); assert.equal(body.documentTypeId,upload.documentTypeId);
    assert.equal(body.mimeType,"image/png"); assert.notEqual(body.contentBase64,upload.contentBase64);
    assert.equal(f.nodes.walletRecords.children.length,1); assert.match(f.nodes.walletRecords.children[0].textContent,/version 2/);
});
test("unconfirmed replacement retains reference and reuses operation key", async () => {
    const f = await replacement(); f.responses.replaceDocument=undefined; await f.replace(); const key=f.calls.at(-1)[1].idempotencyKey;
    assert.match(f.nodes.walletRecords.children[0].textContent,/version 1/); assert.match(f.nodes.walletStatus.textContent,/not confirmed/);
    f.responses.replaceDocument=uploadResponse({version:2}); await f.replace(); assert.equal(f.calls.at(-1)[1].idempotencyKey,key);
    f.responses.replaceDocument=uploadResponse({version:3}); await f.replace(); assert.notEqual(f.calls.at(-1)[1].idempotencyKey,key);
});
test("replacement accepts newer version with gaps but rejects non-increasing version", async () => {
    const f=await replacement(); f.responses.replaceDocument=uploadResponse({version:4}); await f.replace();
    assert.match(f.nodes.walletRecords.children[0].textContent,/version 4/);
    f.responses.replaceDocument=uploadResponse({version:3}); await f.replace(); assert.match(f.nodes.walletRecords.children[0].textContent,/version 4/);
});
test("malformed replacement metadata cannot overwrite previous reference", async () => {
    for(const patch of [{documentId:"22345678-1234-4234-9234-123456789abc"},{configurationVersion:"wrong"},{categoryId:"other"},{manualVerificationRequired:false},{version:1},{version:2.5}]) {
        const f=await replacement(); f.responses.replaceDocument=uploadResponse({version:2,...patch}); await f.replace();
        assert.match(f.nodes.walletRecords.children[0].textContent,/version 1/); assert.match(f.nodes.walletStatus.textContent,/not confirmed/);
    }
});
test("duplicate replacement and stale context cannot overwrite reference", async () => {
    const f=await replacement(); let resolve,count=0; f.client.call=()=>{count++;return new Promise(r=>resolve=r);};
    const work=f.replace(); await f.replace(); assert.equal(count,1); f.nodes.catalogCategory.value="other"; resolve(uploadResponse({version:2})); await work;
    assert.match(f.nodes.walletRecords.children[0].textContent,/version 1/); assert.equal(f.nodes.walletReplace.disabled,true);
});
test("logout or session loss suppresses late replacement result", async () => {
    for(const action of ["stop","end"]) {
        const f=await replacement(); let resolve; f.client.call=()=>new Promise(r=>resolve=r); const work=f.replace(); f[action](); resolve(uploadResponse({version:2})); await work;
        assert.equal(f.nodes.walletRecords.children.length,0); assert.equal(f.nodes.walletReplace.disabled,true);
    }
});
test("category reset clears replacement controls and previous document reference", async () => {
    const f=await replacement(); await f.replace(); await f.category(category.categoryId);
    assert.equal(f.nodes.walletRecords.children.length,0); assert.equal(f.nodes.walletReplace.disabled,true);
    const count=f.calls.length; await f.replace(); assert.equal(f.calls.length,count);
});

// Mocked decode validates controller behavior, not JPEG decoding itself.
function readResponse(metadata) {
    const bytes = Buffer.alloc(metadata.sizeBytes); bytes.set([255,216,255]); bytes.set([255,217],bytes.length-2);
    return {metadata, contentBase64: bytes.toString("base64")};
}
async function retrieval({replaced = false} = {}) {
    const f = await wallet(); await f.upload();
    let metadata = f.responses.uploadDocument;
    if (replaced) {metadata = uploadResponse({version:2}); f.responses.replaceDocument = metadata; await f.nodes.walletReplace.handlers.click();}
    f.responses.getDocument = readResponse(metadata);
    f.retrieve = () => f.nodes.walletRetrieve.handlers.click();
    return f;
}
test("retrieval requires confirmed reference and available category", async () => {
    const f=await wallet(); const n=f.calls.length; await f.nodes.walletRetrieve.handlers.click(); assert.equal(f.calls.length,n);
    await f.upload(); assert.equal(f.nodes.walletRetrieve.disabled,false); await f.select(pending.serviceId); assert.equal(f.nodes.walletRetrieve.disabled,true);
});
test("retrieval requests only confirmed ID and version and creates blob preview", async () => {
    const f=await retrieval({replaced:true}); await f.retrieve();
    assert.deepEqual(f.calls.at(-1),["getDocument",{documentId:f.responses.getDocument.metadata.documentId,version:2}]);
    const image=f.nodes.walletPreview.children[0]; assert.match(image.src,/^blob:/); assert.match(image.alt,/version 2/);
    assert.equal(f.nodes.walletHide.disabled,false); const url=image.src; const response=await fetch(url); assert.equal(response.headers.get("content-type"),"image/jpeg");
    f.nodes.walletHide.handlers.click(); assert.equal(f.nodes.walletPreview.children.length,0); assert.equal(image.src,undefined); await assert.rejects(fetch(url));
});
test("retrieval rejects mismatched metadata and expired reference", async () => {
    for(const patch of [{version:2},{documentId:"wrong"},{serviceId:"wrong"},{categoryId:"wrong"},{documentTypeId:"wrong"},{mimeType:"image/png"},{manualVerificationRequired:false},{expiresAtMs:1},{width:641},{sizeBytes:5}]) {
        const f=await retrieval(); Object.assign(f.responses.getDocument.metadata = {...f.responses.getDocument.metadata},patch); await f.retrieve();
        assert.equal(f.nodes.walletPreview.children.length,0); assert.match(f.nodes.walletStatus.textContent,/not confirmed/);
    }
});
test("retrieval rejects malformed or mismatched JPEG payload", async () => {
    for(const content of ["<script>","AAAA", "!".repeat(1336), Buffer.alloc(1000).toString("base64")]) {
        const f=await retrieval(); f.responses.getDocument.contentBase64=content; await f.retrieve(); assert.equal(f.nodes.walletPreview.children.length,0);
    }
});
test("retrieval failure clears prior preview and preserves confirmed reference", async () => {
    const f=await retrieval(); await f.retrieve(); const url=f.nodes.walletPreview.children[0].src;
    f.client.call=async()=>{throw new Error("private diagnostic")}; await f.retrieve(); assert.equal(f.nodes.walletPreview.children.length,0);
    await assert.rejects(fetch(url)); assert.equal(f.nodes.walletRecords.children.length,1); assert.doesNotMatch(f.nodes.walletStatus.textContent,/private diagnostic/);
});
test("category and document selection changes clear preview and revoke URL", async () => {
    const f=await retrieval(); await f.retrieve(); const url=f.nodes.walletPreview.children[0].src;
    f.nodes.walletDocument.handlers.change(); await assert.rejects(fetch(url)); assert.equal(f.nodes.walletPreview.children.length,0);
    await f.retrieve(); await f.category(category.categoryId); assert.equal(f.nodes.walletPreview.children.length,0); assert.equal(f.nodes.walletRetrieve.disabled,true);
});
test("duplicate retrieval and stale selection suppress response", async () => {
    const f=await retrieval(); let resolve,count=0; f.client.call=()=>{count++;return new Promise(r=>resolve=r);};
    const work=f.retrieve(); await f.retrieve(); assert.equal(count,1); f.nodes.catalogCategory.value="wrong"; resolve(f.responses.getDocument); await work;
    assert.equal(f.nodes.walletPreview.children.length,0); assert.equal(f.nodes.walletRetrieve.disabled,true);
});
test("logout and detected session loss clear preview or suppress late response", async () => {
    const f=await retrieval(); await f.retrieve(); const url=f.nodes.walletPreview.children[0].src; f.stop(); await assert.rejects(fetch(url)); assert.equal(f.nodes.walletPreview.children.length,0);
    const g=await retrieval(); let resolve; g.client.call=()=>new Promise(r=>resolve=r); const work=g.retrieve(); g.end(); resolve(g.responses.getDocument); await work;
    assert.equal(g.nodes.walletPreview.children.length,0); assert.equal(g.nodes.walletRetrieve.disabled,true);
});

const nicType = {...requirement, documentTypeId: "national_identity_card", title: words("NIC")};
async function consistencyFixture({both = true} = {}) {
    const f = fixture();
    f.responses.getServiceRequirements.documentRequirements = [nicType, requirement];
    await f.load(); await f.select(service.serviceId); await f.category(category.categoryId);
    const nic = uploadResponse({documentId:"22345678-1234-4234-9234-123456789abc", documentTypeId:nicType.documentTypeId, declaredDocumentType:nicType.documentTypeId});
    const birth = uploadResponse();
    f.choose = id => {f.nodes.walletDocument.value=id; f.nodes.walletDocument.handlers.change();};
    f.upload = async metadata => {f.choose(metadata.documentTypeId); f.responses.uploadDocument=metadata; await f.nodes.walletUpload.handlers.click();};
    f.verify = () => f.nodes.consistencyCheck.handlers.click();
    f.nic=nic; f.birth=birth;
    f.report = (n=nic,b=birth) => ({provider:"mock", simulated:true, manualVerificationRequired:true,
        disclaimer:"Simulated extraction. No AI analysis occurred. Manual verification required.",
        consistency:{schemaVersion:1, overallStatus:"insufficient_evidence", manualVerificationRequired:true,
            documents:[n,b].map(x=>({documentId:x.documentId,version:x.version,documentType:x.declaredDocumentType})),
            findings:["fullName","dateOfBirth"].map(field=>({field,status:"insufficient_evidence",reason:"missing_field"}))},
        extraction:[n,b].map(x=>({documentId:x.documentId,version:x.version,status:"inconclusive"}))});
    if (both) {await f.upload(nic); await f.upload(birth);}
    f.responses.verifyDocumentConsistency=f.report();
    return f;
}
test("consistency requires both confirmed passport documents", async () => {
    const f=await consistencyFixture({both:false}); const count=f.calls.length; await f.verify(); assert.equal(f.calls.length,count);
    await f.upload(f.nic); assert.equal(f.nodes.consistencyCheck.disabled,true); await f.upload(f.birth); assert.equal(f.nodes.consistencyCheck.disabled,false);
    await f.select(pending.serviceId); assert.equal(f.nodes.consistencyCheck.disabled,true);
});
test("consistency uses exact references and renders only simulated insufficient evidence", async () => {
    const f=await consistencyFixture(); await f.verify();
    assert.deepEqual(f.calls.at(-1),["verifyDocumentConsistency",{firstDocument:{documentId:f.nic.documentId,version:1},secondDocument:{documentId:f.birth.documentId,version:1}}]);
    assert.match(f.nodes.consistencyResult.textContent,/Insufficient evidence.*Full name: insufficient evidence.*date of birth: insufficient evidence.*No AI analysis occurred.*Manual verification required/);
});
test("consistency rejects positive or non-simulated responses", async () => {
    const f=await consistencyFixture(); for(const mutate of [r=>r.simulated=false,r=>r.provider="gemini",r=>r.manualVerificationRequired=false,r=>r.consistency.overallStatus="match",r=>r.consistency.findings[0].status="match",r=>r.extraction[0].status="extracted",r=>r.disclaimer="Approved"]) {
        const r=f.report(); mutate(r); f.responses.verifyDocumentConsistency=r; await f.verify(); assert.equal(f.nodes.consistencyResult.textContent,""); assert.match(f.nodes.consistencyStatus.textContent,/not confirmed/);
    }
});
test("consistency rejects malformed, mismatched or duplicate evidence", async () => {
    const f=await consistencyFixture(); for(const mutate of [r=>r.consistency.documents[0].version=2,r=>r.extraction[1].documentId=f.nic.documentId,r=>r.consistency.documents[1].documentType="national_identity_card",r=>r.consistency.findings[1].field="fullName",r=>r.consistency.schemaVersion=2,r=>r.consistency.manualVerificationRequired=false,r=>r.extra="private"]) {
        const r=f.report(); mutate(r); f.responses.verifyDocumentConsistency=r; await f.verify(); assert.equal(f.nodes.consistencyResult.textContent,"");
    }
});
test("replacement invalidates consistency and uses newer confirmed version", async () => {
    const f=await consistencyFixture(); await f.verify(); f.choose(f.nic.documentTypeId);
    const next={...f.nic,version:2}; f.responses.replaceDocument=next; await f.nodes.walletReplace.handlers.click(); assert.equal(f.nodes.consistencyResult.textContent,"");
    f.responses.verifyDocumentConsistency=f.report(next,f.birth); await f.verify(); assert.equal(f.calls.at(-1)[1].firstDocument.version,2); assert.match(f.nodes.consistencyResult.textContent,/NIC version 2/);
});
test("unconfirmed replacement blocks consistency until reconciled", async () => {
    const f=await consistencyFixture(); await f.verify(); f.choose(f.nic.documentTypeId); await f.nodes.walletReplace.handlers.click();
    assert.equal(f.nodes.consistencyResult.textContent,""); assert.equal(f.nodes.consistencyCheck.disabled,true); const n=f.calls.length; await f.verify(); assert.equal(f.calls.length,n);
    f.responses.replaceDocument={...f.nic,version:2}; await f.nodes.walletReplace.handlers.click(); assert.equal(f.nodes.consistencyCheck.disabled,false);
});
test("category reset and request failure clear previous consistency result", async () => {
    const f=await consistencyFixture(); await f.verify(); const original=f.client.call; f.client.call=async()=>{throw Error("private diagnostic")}; await f.verify();
    assert.equal(f.nodes.consistencyResult.textContent,""); assert.doesNotMatch(f.nodes.consistencyStatus.textContent,/private diagnostic/);
    f.client.call=original; await f.verify(); await f.category(category.categoryId); assert.equal(f.nodes.consistencyResult.textContent,""); assert.equal(f.nodes.consistencyCheck.disabled,true);
});
test("duplicate consistency requests and stale selections are suppressed", async () => {
    const f=await consistencyFixture(); let resolve,count=0; f.client.call=()=>{count++; return new Promise(r=>resolve=r);};
    const work=f.verify(); await f.verify(); assert.equal(count,1); f.nodes.catalogCategory.value="other"; resolve(f.report()); await work; assert.equal(f.nodes.consistencyResult.textContent,""); assert.equal(f.nodes.consistencyCheck.disabled,true);
});
test("logout and detected session loss suppress late consistency results", async () => {
    for (const action of ["stop","end"]) {const f=await consistencyFixture(); let resolve; f.client.call=()=>new Promise(r=>resolve=r); const work=f.verify(); f[action](); resolve(f.report()); await work; assert.equal(f.nodes.consistencyResult.textContent,""); assert.equal(f.nodes.consistencyCheck.disabled,true);}
});

async function readinessFixture() {
    const f=fixture(), cat={...category,categoryId:"new_passport"};
    f.responses.getServiceCategories.categories=[cat,category];
    const entries=[nicType,requirement,{...requirement,documentTypeId:"photo_acknowledgement",requirementLevel:"optional",title:words("Photo acknowledgement")}];
    f.responses.getServiceRequirements={service,category:cat,documentRequirements:entries};
    await f.load(); await f.select(service.serviceId); await f.category(cat.categoryId);
    f.nic=uploadResponse({categoryId:cat.categoryId,documentId:"22345678-1234-4234-9234-123456789abc",documentTypeId:nicType.documentTypeId,declaredDocumentType:nicType.documentTypeId});
    f.birth=uploadResponse({categoryId:cat.categoryId});
    f.choose=id=>{f.nodes.walletDocument.value=id;f.nodes.walletDocument.handlers.change();};
    f.upload=async r=>{f.choose(r.documentTypeId);f.responses.uploadDocument=r;await f.nodes.walletUpload.handlers.click();};
    f.assess=()=>f.nodes.readinessCheck.handlers.click();
    f.report=(records=[])=>({schemaVersion:1,serviceId:service.serviceId,categoryId:cat.categoryId,configurationVersion:service.configurationVersion,verificationStatus:"unverified_prototype",status:records.length===2?"requires_review":"incomplete",manualVerificationRequired:true,disclaimer:service.disclaimer,
        documents:entries.map(e=>{const r=records.find(r=>r.documentTypeId===e.documentTypeId);return {documentTypeId:e.documentTypeId,title:e.title,requirementLevel:e.requirementLevel,status:r?"available":e.requirementLevel==="mandatory"?"missing_required":"optional_not_provided",reference:r?{documentId:r.documentId,version:r.version}:null};}),
        consistency:{mode:records.length===2?"simulated":"not_run",findings:["fullName","dateOfBirth"].map((field,i)=>({ruleId:i?"date_match":"name_match",field,severity:"blocking",status:records.length===2?"insufficient_evidence":"not_assessed"}))},
        nextActions:[...entries.filter(e=>e.requirementLevel==="mandatory"&&!records.some(r=>r.documentTypeId===e.documentTypeId)).map(e=>({code:"upload_required_document",documentTypeId:e.documentTypeId})),...(records.length===2?[{code:"complete_consistency_verification"}]:[]),{code:"human_verification_required"}]});
    return f;
}
test("readiness accepts zero confirmed documents, ignores declared checklist",async()=>{const f=await readinessFixture();f.nodes.checklistFields.children[0].children[0].children[0].checked=true;f.responses.assessApplicationReadiness=f.report();await f.assess();assert.deepEqual(f.calls.at(-1),["assessApplicationReadiness",{serviceId:"passport_service",categoryId:"new_passport",documents:[]}]);assert.match(f.nodes.readinessResult.textContent,/Incomplete.*missing required document.*Consistency not assessed/);});
test("readiness one and two documents use exact versions without approval",async()=>{const f=await readinessFixture();await f.upload(f.nic);f.responses.assessApplicationReadiness=f.report([f.nic]);await f.assess();assert.match(f.nodes.readinessResult.textContent,/Incomplete.*stored version 1/);await f.upload(f.birth);assert.equal(f.nodes.readinessResult.textContent,"");f.responses.assessApplicationReadiness=f.report([f.nic,f.birth]);await f.assess();assert.match(f.nodes.readinessResult.textContent,/Requires review.*insufficient evidence.*Manual verification required/);assert.equal(f.calls.at(-1)[1].documents.length,2);});
test("readiness rejects unsupported category",async()=>{const f=fixture();await f.load();await f.select(service.serviceId);await f.category(category.categoryId);const n=f.calls.length;await f.nodes.readinessCheck.handlers.click();assert.equal(f.calls.length,n);assert.equal(f.nodes.readinessCheck.disabled,true);});
test("readiness rejects fabricated approval and mismatched evidence",async()=>{const f=await readinessFixture();await f.upload(f.nic);await f.upload(f.birth);for(const mutate of [r=>r.status="prepared_for_review",r=>r.consistency.mode="advisory",r=>r.documents[0].reference.version=3,r=>r.documents[1].documentTypeId=r.documents[0].documentTypeId,r=>r.nextActions.pop(),r=>r.manualVerificationRequired=false,r=>r.consistency.findings[0].status="match",r=>r.disclaimer=words("Approved")]){const r=f.report([f.nic,f.birth]);mutate(r);f.responses.assessApplicationReadiness=r;await f.assess();assert.equal(f.nodes.readinessResult.textContent,"");assert.match(f.nodes.readinessStatus.textContent,/not confirmed/);}});
test("readiness clears on replacement, blocks unresolved operation and accepts new reference",async()=>{const f=await readinessFixture();await f.upload(f.nic);await f.upload(f.birth);f.responses.assessApplicationReadiness=f.report([f.nic,f.birth]);await f.assess();f.choose(f.nic.documentTypeId);await f.nodes.walletReplace.handlers.click();assert.equal(f.nodes.readinessResult.textContent,"");assert.equal(f.nodes.readinessCheck.disabled,true);const next={...f.nic,version:2};f.responses.replaceDocument=next;await f.nodes.walletReplace.handlers.click();f.responses.assessApplicationReadiness=f.report([next,f.birth]);await f.assess();assert.equal(f.calls.at(-1)[1].documents[0].version,2);assert.match(f.nodes.readinessResult.textContent,/stored version 2/);});
test("readiness blocks unconfirmed upload",async()=>{const f=await readinessFixture();f.choose(f.nic.documentTypeId);await f.nodes.walletUpload.handlers.click();assert.equal(f.nodes.readinessCheck.disabled,true);const n=f.calls.length;await f.assess();assert.equal(f.calls.length,n);await f.upload(f.nic);assert.equal(f.nodes.readinessCheck.disabled,false);});
test("readiness suppresses duplicate and stale responses",async()=>{const f=await readinessFixture();let resolve,count=0;f.client.call=()=>{count++;return new Promise(r=>resolve=r);};const work=f.assess();await f.assess();assert.equal(count,1);f.nodes.catalogCategory.value="other";resolve(f.report());await work;assert.equal(f.nodes.readinessResult.textContent,"");assert.equal(f.nodes.readinessCheck.disabled,true);});
test("readiness clears on errors, category reset and session loss",async()=>{const f=await readinessFixture();f.responses.assessApplicationReadiness=f.report();await f.assess();assert.ok(f.nodes.readinessResult.textContent);delete f.responses.assessApplicationReadiness;await f.assess();assert.equal(f.nodes.readinessResult.textContent,"");f.responses.assessApplicationReadiness=f.report();await f.assess();await f.category("new_passport");assert.equal(f.nodes.readinessResult.textContent,"");for(const action of ["stop","end"]){const g=await readinessFixture();let resolve;g.client.call=()=>new Promise(r=>resolve=r);const work=g.assess();g[action]();resolve(g.report());await work;assert.equal(g.nodes.readinessResult.textContent,"");assert.equal(g.nodes.readinessCheck.disabled,true);}});

async function submissionFixture(prepare = true) {
    const f = await readinessFixture();
    f.submit = () => f.nodes.submissionSend.handlers.click();
    f.ack = () => { f.nodes.submissionAck.checked = true; f.nodes.submissionAck.handlers.change(); };
    f.receipt = () => ({schemaVersion:1, applicationId:"32345678-1234-4234-9234-123456789abc", serviceId:service.serviceId, categoryId:"new_passport", configurationVersion:service.configurationVersion, verificationStatus:"unverified_prototype", status:"submitted_for_review", readinessStatus:"requires_review", consistencyMode:"not_run", submittedAtMs:Date.now(), documents:[f.nic,f.birth].map(r=>({documentId:r.documentId,version:r.version,documentTypeId:r.documentTypeId})), prototype:true, manualVerificationRequired:true, disclaimer:"Prototype submission for internal human review only. Not submitted to a government department."});
    if (prepare) { await f.upload(f.nic); await f.upload(f.birth); f.responses.assessApplicationReadiness=f.report([f.nic,f.birth]); await f.assess(); }
    return f;
}
test("submission requires both documents, verified readiness and explicit acknowledgement", async()=>{const f=await submissionFixture(false);const n=f.calls.length;await f.submit();assert.equal(f.calls.length,n);await f.upload(f.nic);await f.upload(f.birth);f.ack();await f.submit();assert.equal(f.calls.at(-1)[0],"uploadDocument");f.responses.assessApplicationReadiness=f.report([f.nic,f.birth]);await f.assess();assert.equal(f.nodes.submissionSend.disabled,true);f.ack();assert.equal(f.nodes.submissionSend.disabled,false);});
test("submission sends exact references and displays only validated internal receipt", async()=>{const f=await submissionFixture();f.ack();f.responses.submitApplication=f.receipt();await f.submit();const [endpoint,payload]=f.calls.at(-1);assert.equal(endpoint,"submitApplication");assert.deepEqual({...payload,idempotencyKey:undefined},{serviceId:"passport_service",categoryId:"new_passport",documents:[f.nic,f.birth].map(r=>({documentId:r.documentId,version:r.version})),idempotencyKey:undefined,acknowledgePrototype:true});assert.match(payload.idempotencyKey,/^[0-9a-f-]{36}$/);assert.match(f.nodes.submissionResult.textContent,/Submitted for internal review.*Not submitted to a government department/);assert.equal(f.nodes.submissionSend.disabled,true);const n=f.calls.length;await f.submit();assert.equal(f.calls.length,n);});
test("unconfirmed submission retries identical payload and locks document changes",async()=>{const f=await submissionFixture();f.ack();await f.submit();const first=f.calls.at(-1)[1];assert.match(f.nodes.submissionStatus.textContent,/may already exist/);assert.equal(f.nodes.walletReplace.disabled,true);const n=f.calls.length;await f.nodes.walletReplace.handlers.click();await f.load();assert.equal(f.calls.length,n);f.responses.submitApplication=f.receipt();await f.submit();assert.deepEqual(f.calls.at(-1)[1],first);assert.match(f.nodes.submissionResult.textContent,/Submitted for internal review/);});
test("submission rejects forged approval and mismatched receipt evidence",async()=>{for(const mutate of [r=>r.status="approved",r=>r.documents[0].version=9,r=>r.manualVerificationRequired=false,r=>r.consistencyMode="advisory",r=>r.applicationId="bad",r=>r.disclaimer="Official approval",r=>r.prototype=false]){const f=await submissionFixture();f.ack();const r=f.receipt();mutate(r);f.responses.submitApplication=r;await f.submit();assert.equal(f.nodes.submissionResult.textContent,"");assert.match(f.nodes.submissionStatus.textContent,/not confirmed/);}});
test("replacement invalidates submission readiness and acknowledgement",async()=>{const f=await submissionFixture();f.ack();f.choose(f.nic.documentTypeId);f.responses.replaceDocument={...f.nic,version:2};await f.nodes.walletReplace.handlers.click();assert.equal(f.nodes.submissionSend.disabled,true);assert.equal(f.nodes.submissionAck.checked,false);const n=f.calls.length;await f.submit();assert.equal(f.calls.length,n);});
test("submission suppresses duplicate in-flight requests and stale selection",async()=>{const f=await submissionFixture();f.ack();let resolve,count=0;f.client.call=()=>{count++;return new Promise(r=>resolve=r);};const work=f.submit();await f.submit();assert.equal(count,1);f.nodes.catalogCategory.value="other";resolve(f.receipt());await work;assert.equal(f.nodes.submissionResult.textContent,"");assert.equal(f.nodes.submissionSend.disabled,true);});
test("logout or detected session loss suppresses late submission receipt",async()=>{for(const action of ["stop","end"]){const f=await submissionFixture();f.ack();let resolve;f.client.call=()=>new Promise(r=>resolve=r);const work=f.submit();f[action]();resolve(f.receipt());await work;assert.equal(f.nodes.submissionResult.textContent,"");assert.equal(f.nodes.submissionSend.disabled,true);}});

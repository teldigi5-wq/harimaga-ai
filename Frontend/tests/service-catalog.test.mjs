import test from "node:test";
import assert from "node:assert/strict";
import {mountCatalog} from "../js/integration/service-catalog.mjs";
const words = en => ({en, si: "synthetic", ta: "synthetic"});
const service = {serviceId: "passport_service", title: words("Passport"), description: words("Prototype"), disclaimer: words("Unverified"), configurationVersion: "1", availability: "prototype_available", verificationStatus: "unverified_prototype"};
const pending = {...service, serviceId: "vehicle_licence_service", title: words("Vehicle licence"), availability: "pending_scope_confirmation"};
const category = {categoryId: "first_passport", title: words("First passport"), description: words("Prototype")};
const requirement = {documentTypeId: "birth_certificate", requirementLevel: "mandatory", title: words("Birth certificate"), description: words("<img src=x onerror=alert(1)>")};
function element() {
    return {disabled: true, value: "", textContent: "", children: [], handlers: {},
        replaceChildren(...nodes) {this.children = nodes;}, append(node) {this.children.push(node);},
        addEventListener(event, fn) {this.handlers[event] = fn;}};
}
function fixture() {
    const nodes = Object.fromEntries(["catalogLoad", "catalogService", "catalogCategory", "catalogStatus", "catalogDetails", "catalogRequirements", "checklistFields", "checklistEvaluate", "checklistResult"].map(id => [id, element()]));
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

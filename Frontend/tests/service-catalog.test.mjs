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
    const nodes = Object.fromEntries(["catalogLoad", "catalogService", "catalogCategory", "catalogStatus", "catalogDetails", "catalogRequirements"].map(id => [id, element()]));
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

// Local prototype catalog, declared checklist and synthetic document ingestion.
import {syntheticPng, replacementPng} from "./synthetic-document.mjs";
const uploadTypes = new Map([["national_identity_card", "national_identity_card"], ["applicant_identity_card", "national_identity_card"], ["birth_certificate", "birth_certificate"]]);
const uuid = value => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
function validateUpload(raw, selection, entry, previous = null) {
    const versionValid = previous ? raw?.documentId === previous.documentId && Number.isSafeInteger(raw.version) && raw.version > previous.version : raw?.version === 1;
    check(uuid(raw?.documentId) && versionValid && raw.serviceId === selection.serviceId &&
        raw.categoryId === selection.categoryId && raw.documentTypeId === entry.id &&
        raw.declaredDocumentType === uploadTypes.get(entry.id) && raw.configurationVersion === selection.version &&
        raw.mimeType === "image/jpeg" && raw.manualVerificationRequired === true &&
        [raw.sizeBytes, raw.width, raw.height, raw.readyAtMs, raw.expiresAtMs].every(n => Number.isSafeInteger(n) && n > 0) &&
        raw.expiresAtMs > raw.readyAtMs && raw.expiresAtMs > Date.now());
    return {documentId: raw.documentId, version: raw.version, title: entry.title,
        sizeBytes: raw.sizeBytes, width: raw.width, height: raw.height, readyAtMs: raw.readyAtMs, expiresAtMs: raw.expiresAtMs};
}
function validateRead(raw, selection, entry, previous) {
    const m = raw?.metadata;
    check(m?.documentId === previous.documentId && m.version === previous.version &&
        m.serviceId === selection.serviceId && m.categoryId === selection.categoryId &&
        m.documentTypeId === entry.id && m.declaredDocumentType === uploadTypes.get(entry.id) &&
        m.configurationVersion === selection.version && m.mimeType === "image/jpeg" &&
        m.manualVerificationRequired === true && m.expiresAtMs > Date.now() &&
        ["sizeBytes", "width", "height", "readyAtMs", "expiresAtMs"].every(k => m[k] === previous[k]));
    const encoded = raw.contentBase64;
    const max = 5 * 1024 * 1024;
    check(m.sizeBytes <= max && typeof encoded === "string" && encoded.length === Math.ceil(m.sizeBytes / 3) * 4);
    const binary = atob(encoded);
    check(binary.length === m.sizeBytes && btoa(binary) === encoded && binary.length >= 5);
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    check(bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 && bytes.at(-2) === 255 && bytes.at(-1) === 217);
    return new Blob([bytes], {type: "image/jpeg"});
}
const ids = value => typeof value === "string" && /^[a-z][a-z0-9_]{0,127}$/.test(value);
const english = value => {
    if (typeof value?.en !== "string" || !value.en.trim()) throw new Error("Invalid localized text");
    return value.en;
};
const check = condition => { if (!condition) throw new Error("Invalid registry response"); };
function unique(items, key) {
    check(Array.isArray(items));
    const seen = new Set();
    for (const item of items) {
        check(ids(item?.[key]) && !seen.has(item[key]));
        seen.add(item[key]);
    }
    return items;
}
function service(entry) {
    check(ids(entry?.serviceId) && typeof entry.configurationVersion === "string" &&
        entry.configurationVersion.length > 0 && entry.verificationStatus === "unverified_prototype" &&
        ["prototype_available", "pending_scope_confirmation"].includes(entry.availability));
    return {id: entry.serviceId, title: english(entry.title), description: english(entry.description),
        disclaimer: english(entry.disclaimer), version: entry.configurationVersion, available: entry.availability === "prototype_available"};
}
export function validateServiceList(result) { return unique(result?.services, "serviceId").map(service); }
function category(entry) {
    check(ids(entry?.categoryId));
    return {id: entry.categoryId, title: english(entry.title), description: english(entry.description)};
}
function requirement(entry) {
    check(ids(entry?.documentTypeId) && ["mandatory", "optional", "conditional"].includes(entry.requirementLevel));
    return {id: entry.documentTypeId, title: english(entry.title), description: english(entry.description), level: entry.requirementLevel};
}
function sameIds(actual, expected) {
    return Array.isArray(actual) && actual.length === expected.length &&
        new Set(actual).size === actual.length && actual.every(id => expected.includes(id));
}
function verifyEvaluation(result, selection, declared) {
    const missing = selection.entries.filter(e => e.level === "mandatory" && !declared.includes(e.id)).map(e => e.id);
    const conditional = selection.entries.filter(e => e.level === "conditional").map(e => e.id);
    check(result?.ok === true && result.serviceId === selection.serviceId && result.categoryId === selection.categoryId &&
        result.configurationVersion === selection.version && result.verificationStatus === "unverified_prototype" &&
        result.manualVerificationRequired === true && result.status === (missing.length ? "incomplete" : "needs_review") &&
        result.mandatoryDocumentsDeclaredPresent === (missing.length === 0) &&
        sameIds(result.declaredPresentDocumentTypeIds, declared) && sameIds(result.missingMandatoryDocumentTypeIds, missing) &&
        sameIds(result.unresolvedConditionalDocumentTypeIds, conditional));
    return result;
}
// The callable currently guarantees simulated, inconclusive extraction only.
const exactKeys = (value, keys) => value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
function verifySimulatedConsistency(raw, nic, birth) {
    check(exactKeys(raw, ["consistency", "extraction", "manualVerificationRequired", "provider", "simulated", "disclaimer"]) &&
        raw.provider === "mock" && raw.simulated === true && raw.manualVerificationRequired === true &&
        raw.disclaimer === "Simulated extraction. No AI analysis occurred. Manual verification required.");
    const result = raw.consistency;
    check(exactKeys(result, ["schemaVersion", "documents", "findings", "overallStatus", "manualVerificationRequired"]) &&
        result.schemaVersion === 1 && result.manualVerificationRequired === true && result.overallStatus === "insufficient_evidence");
    check(Array.isArray(result.documents) && result.documents.length === 2 && Array.isArray(raw.extraction) && raw.extraction.length === 2);
    for (const [i, record, type] of [[0, nic, "national_identity_card"], [1, birth, "birth_certificate"]]) {
        const d = result.documents[i], e = raw.extraction[i];
        check(exactKeys(d, ["documentId", "version", "documentType"]) && d.documentId === record.documentId &&
            d.version === record.version && d.documentType === type);
        check(exactKeys(e, ["documentId", "version", "status"]) && e.documentId === record.documentId &&
            e.version === record.version && e.status === "inconclusive");
    }
    check(Array.isArray(result.findings) && result.findings.length === 2);
    for (const [i, field] of ["fullName", "dateOfBirth"].entries()) {
        const finding = result.findings[i];
        check(exactKeys(finding, ["field", "status", "reason"]) && finding.field === field &&
            finding.status === "insufficient_evidence" && finding.reason === "missing_field");
    }
}
// The ordinary local citizen readiness path is simulated or not assessed.
function verifyReadiness(raw, selection, references) {
    const full = references.size === 2;
    check(exactKeys(raw, ["schemaVersion", "serviceId", "categoryId", "configurationVersion", "verificationStatus", "status", "documents", "consistency", "nextActions", "manualVerificationRequired", "disclaimer"]) &&
        raw.schemaVersion === 1 && raw.serviceId === selection.serviceId && raw.categoryId === selection.categoryId &&
        raw.configurationVersion === selection.version && raw.verificationStatus === "unverified_prototype" &&
        raw.manualVerificationRequired === true && raw.status === (full ? "requires_review" : "incomplete"));
    const expectedActions = [];
    check(Array.isArray(raw.documents) && raw.documents.length === selection.entries.length);
    const seen = new Set();
    for (const d of raw.documents) {
        check(exactKeys(d, ["documentTypeId", "title", "requirementLevel", "status", "reference"]) && !seen.has(d.documentTypeId));
        seen.add(d.documentTypeId);
        const entry = selection.entries.find(e => e.id === d.documentTypeId), record = references.get(d.documentTypeId);
        check(entry && entry.level === d.requirementLevel && english(d.title) === entry.title);
        const expected = record ? "available" : entry.level === "mandatory" ? "missing_required" : entry.level === "conditional" ? "conditional_unresolved" : "optional_not_provided";
        check(d.status === expected && (record ? exactKeys(d.reference, ["documentId", "version"]) && d.reference.documentId === record.documentId && d.reference.version === record.version : d.reference === null));
        if (expected === "missing_required") expectedActions.push({code:"upload_required_document", documentTypeId:entry.id});
        if (entry.level === "conditional") expectedActions.push({code:"confirm_conditional_requirement", documentTypeId:entry.id});
    }
    check(exactKeys(raw.consistency, ["mode", "findings"]) && raw.consistency.mode === (full ? "simulated" : "not_run"));
    const findings = raw.consistency.findings;
    check(Array.isArray(findings) && findings.length === 2 && new Set(findings.map(f => f?.field)).size === 2 && new Set(findings.map(f => f?.ruleId)).size === 2);
    for (const f of findings) check(exactKeys(f, ["ruleId", "field", "severity", "status"]) && ids(f.ruleId) &&
        ["fullName", "dateOfBirth"].includes(f.field) && ["blocking", "advisory"].includes(f.severity) && f.status === (full ? "insufficient_evidence" : "not_assessed"));
    if (full) expectedActions.push({code:"complete_consistency_verification"});
    expectedActions.push({code:"human_verification_required"});
    check(Array.isArray(raw.nextActions) && raw.nextActions.length === expectedActions.length);
    const remaining = [...expectedActions];
    for (const action of raw.nextActions) {
        const index = remaining.findIndex(e => exactKeys(action,Object.keys(e)) && Object.keys(e).every(k => action[k] === e[k]));
        check(index >= 0); remaining.splice(index,1);
    }
    check(english(raw.disclaimer) === selection.disclaimer);
}
function verifySubmission(raw, snapshot, refs) {
    check(exactKeys(raw, ["schemaVersion", "applicationId", "serviceId", "categoryId", "configurationVersion", "verificationStatus", "status", "readinessStatus", "consistencyMode", "submittedAtMs", "documents", "prototype", "manualVerificationRequired", "disclaimer"]) &&
        raw.schemaVersion === 1 && uuid(raw.applicationId) && raw.serviceId === snapshot.serviceId && raw.categoryId === snapshot.categoryId &&
        raw.configurationVersion === snapshot.version && raw.verificationStatus === "unverified_prototype" && raw.status === "submitted_for_review" &&
        raw.readinessStatus === "requires_review" && raw.consistencyMode === "not_run" && raw.prototype === true && raw.manualVerificationRequired === true &&
        Number.isSafeInteger(raw.submittedAtMs) && raw.submittedAtMs > 0 && raw.submittedAtMs <= Date.now() + 60000 &&
        raw.disclaimer === "Prototype submission for internal human review only. Not submitted to a government department.");
    check(Array.isArray(raw.documents) && raw.documents.length === 2);
    for (const [i, type] of ["national_identity_card", "birth_certificate"].entries()) {
        const d = raw.documents[i], r = refs.get(type);
        check(exactKeys(d, ["documentId", "version", "documentTypeId"]) && d.documentTypeId === type && d.documentId === r.documentId && d.version === r.version);
    }
}
export function mountCatalog({doc, client, isActive}) {
    const nodes = Object.fromEntries(["catalogLoad", "catalogService", "catalogCategory", "catalogStatus", "catalogDetails", "catalogRequirements", "checklistFields", "checklistEvaluate", "checklistResult", "walletDocument", "walletUpload", "walletReplace", "walletStatus", "walletRecords", "walletRetrieve", "walletPreview", "walletHide", "consistencyCheck", "consistencyResult", "consistencyStatus", "readinessCheck", "readinessStatus", "readinessResult", "submissionAck", "submissionSend", "submissionStatus", "submissionResult"].map(id => [id, doc.getElementById(id)]));
    if (!Object.values(nodes).every(Boolean)) return () => {};
    const {catalogLoad: load, catalogService: select, catalogCategory: categories,
        catalogStatus: status, catalogDetails: details, catalogRequirements: requirements,
        checklistFields: fields, checklistEvaluate: evaluate, checklistResult: evaluation, walletDocument, walletUpload, walletReplace, walletStatus, walletRecords, walletRetrieve, walletPreview, walletHide, consistencyCheck, consistencyResult, consistencyStatus, readinessCheck, readinessStatus, readinessResult, submissionAck, submissionSend, submissionStatus, submissionResult} = nodes;
    let services = [], types = [], busy = false, stopped = false;
    let selection = null, controls = [];
    let stored = new Map(), keys = new Map(), replacementKeys = new Map();
    let previewUrl = null, previewImage = null;
    let readinessProof = null, submissionAttempt = null, submitted = false;
    function clearPreview() {
        walletPreview.replaceChildren();
        if (previewImage) previewImage.removeAttribute("src");
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = null; previewImage = null;
        walletHide.disabled = true;
    }
    function walletEntry() { return currentSelection() && selection.entries.find(e => e.id === walletDocument.value && uploadTypes.has(e.id)); }
    function consistencyPair() {
        if (!currentSelection() || selection.serviceId !== "passport_service") return null;
        const nic = stored.get("national_identity_card"), birth = stored.get("birth_certificate");
        if (!nic || !birth || nic.documentId === birth.documentId ||
            replacementKeys.has("national_identity_card") || replacementKeys.has("birth_certificate") ||
            nic.expiresAtMs <= Date.now() || birth.expiresAtMs <= Date.now()) return null;
        return [nic, birth];
    }
    function clearConsistency() {
        consistencyResult.textContent = "";
        consistencyStatus.textContent = "Requires two confirmed passport document versions; simulated extraction only.";
    }
    function readinessReferences() {
        if (!currentSelection() || selection.serviceId !== "passport_service" || selection.categoryId !== "new_passport") return null;
        const mandatory = selection.entries.filter(e => e.level === "mandatory").map(e => e.id);
        if (!sameIds(mandatory, ["national_identity_card", "birth_certificate"]) || replacementKeys.size ||
            [...keys.keys()].some(id => !stored.has(id))) return null;
        const refs = new Map();
        for (const id of ["national_identity_card", "birth_certificate"]) {
            const record = stored.get(id);
            if (record) {
                if (record.expiresAtMs <= Date.now() || [...refs.values()].some(r => r.documentId === record.documentId)) return null;
                refs.set(id, record);
            }
        }
        return refs;
    }
    function submissionReferences() {
        const refs = readinessReferences();
        if (!refs || refs.size !== 2 || !readinessProof || readinessProof.selection !== selection ||
            ![...refs].every(([id, r]) => readinessProof.refs.get(id) === r)) return null;
        return refs;
    }
    function clearReadiness() {
        readinessProof = null;
        submissionAck.checked = false;
        readinessResult.textContent = "";
        readinessStatus.textContent = "New ordinary passport only. Assessment uses confirmed synthetic documents, not checklist declarations.";
    }
    function clearWallet() {
        clearReadiness();
        clearConsistency();
        clearPreview();
        stored.clear(); keys.clear(); replacementKeys.clear(); resetSelect(walletDocument, "Select document type");
        walletRecords.replaceChildren(); walletStatus.textContent = "Select a service category first.";
    }
    function currentSelection() {
        return selection && select.value === selection.serviceId && categories.value === selection.categoryId;
    }
    function option(value, title) {
        const el = doc.createElement("option"); el.value = value; el.textContent = title; return el;
    }
    function resetSelect(el, title) { el.replaceChildren(option("", title)); el.value = ""; }
    function clearRequirements() {
        for (const control of controls) { control.input.checked = false; control.input.disabled = true; }
        selection = null; controls = []; requirements.replaceChildren(); fields.replaceChildren(); evaluation.textContent = ""; clearWallet();
    }
    function clearCategories() { types = []; resetSelect(categories, "Select category"); clearRequirements(); }
    function render() {
        const baseLocked = stopped || busy || !isActive();
        const locked = baseLocked || !!submissionAttempt;
        const eligible = submissionReferences();
        submissionAck.disabled = locked || !eligible;
        submissionSend.disabled = baseLocked || submitted || !eligible || submissionAck.checked !== true;
        if (!isActive() || stopped) { submissionResult.textContent = ""; submissionStatus.textContent = "Session ended."; }

        load.disabled = locked;
        select.disabled = locked || !services.length;
        categories.disabled = locked || !types.length;
        evaluate.disabled = locked || !currentSelection() || !controls.length;
        for (const control of controls) control.input.disabled = locked || !currentSelection();
        walletDocument.disabled = locked || !currentSelection() || !selection.entries.some(e => uploadTypes.has(e.id));
        const entry = walletEntry();
        walletUpload.disabled = locked || !entry || stored.has(entry.id);
        walletReplace.disabled = locked || !entry || !stored.has(entry.id);
        const record = entry && stored.get(entry.id);
        walletRetrieve.disabled = locked || !record || record.expiresAtMs <= Date.now();
        walletHide.disabled = locked || !previewUrl;
        const refs = readinessReferences();
        readinessCheck.disabled = locked || !refs;
        if (!isActive() || !refs) { clearReadiness(); submissionAck.disabled = true; submissionSend.disabled = true; }
        const pair = consistencyPair();
        consistencyCheck.disabled = locked || !pair;
        if (!isActive() || !pair) consistencyResult.textContent = "";
        if (!isActive() || !currentSelection()) clearPreview();
    }
    function stop() {
        submissionAttempt = null; submitted = false; readinessProof = null; submissionAck.checked = false; submissionResult.textContent = "";
        stopped = true; services = []; types = []; resetSelect(select, "Select service");
        clearCategories(); details.textContent = ""; status.textContent = "Session ended. Reload to continue."; walletStatus.textContent = status.textContent; render();
    }
    async function perform(action, submission = false) {
        if (stopped || busy || (submissionAttempt && !submission)) return;
        if (!isActive()) { stop(); return; }
        clearPreview(); busy = true; render(); status.textContent = "Loading prototype registry...";
        try { await action(); }
        catch { if (!stopped && isActive()) status.textContent = "Registry request failed. Reload the catalog to try again."; }
        finally { busy = false; if (!isActive()) stop(); else render(); }
    }
    async function request(endpoint, data) {
        const response = await client.call(endpoint, data);
        if (stopped || !isActive()) throw new Error("Session ended");
        return response;
    }
    function verifyService(raw, expected) {
        const actual = service(raw);
        check(actual.id === expected.id && actual.version === expected.version && actual.available && expected.available);
    }
    load.addEventListener("click", () => perform(async () => {
        services = []; resetSelect(select, "Select service"); clearCategories(); details.textContent = "";
        const result = await request("listServices", {});
        services = unique(result?.services, "serviceId").map(service);
        for (const entry of services) select.append(option(entry.id, entry.title + (entry.available ? "" : " (pending scope)")));
        status.textContent = services.length ? "Select a service. Requirements are unverified prototype guidance." : "No services returned.";
    }));
    select.addEventListener("change", () => perform(async () => {
        clearCategories(); details.textContent = "";
        const selected = services.find(item => item.id === select.value);
        if (!selected) { status.textContent = "Select a service."; return; }
        details.textContent = selected.description + " " + selected.disclaimer + " Configuration: " + selected.version;
        if (!selected.available) { status.textContent = "Pending scope confirmation. This service is not available for prototype transactions."; return; }
        const result = await request("getServiceCategories", {serviceId: selected.id});
        verifyService(result?.service, selected);
        types = unique(result?.categories, "categoryId").map(category);
        for (const type of types) categories.append(option(type.id, type.title));
        status.textContent = types.length ? "Select a category to view prototype requirements." : "No categories returned.";
    }));
    categories.addEventListener("change", () => perform(async () => {
        clearRequirements();
        const selected = services.find(item => item.id === select.value);
        const type = types.find(item => item.id === categories.value);
        if (!selected?.available || !type) { status.textContent = "Select a category."; return; }
        const result = await request("getServiceRequirements", {serviceId: selected.id, categoryId: type.id});
        verifyService(result?.service, selected);
        check(category(result?.category).id === type.id);
        const entries = unique(result?.documentRequirements, "documentTypeId").map(requirement);
        check(select.value === selected.id && categories.value === type.id);
        selection = {serviceId: selected.id, categoryId: type.id, version: selected.version, disclaimer: selected.disclaimer, entries};
        for (const entry of entries.filter(e => uploadTypes.has(e.id))) walletDocument.append(option(entry.id, entry.title));
        walletStatus.textContent = entries.some(e => uploadTypes.has(e.id)) ? "Select a supported document type. Only a generated synthetic image can be uploaded." : "No supported upload types for this category.";
        for (const entry of entries) {
            const li = doc.createElement("li"); li.textContent = entry.title + " (" + entry.level + "): " + entry.description; requirements.append(li);
            const input = doc.createElement("input"); input.type = "checkbox"; input.checked = false; input.disabled = true;
            const label = doc.createElement("label"); label.append(input); const text = doc.createElement("span");
            text.textContent = " " + entry.title + " (" + entry.level + ")"; label.append(text);
            const row = doc.createElement("div"); row.append(label); fields.append(row);
            const control = {id: entry.id, input}; controls.push(control);
            input.addEventListener("change", () => {
                if (controls.includes(control)) evaluation.textContent = "";
            });
        }
        status.textContent = entries.length ? "Unverified prototype requirements. Confirm with the relevant government authority." : "No requirements returned. Confirm with the relevant government authority.";
    }));
    evaluate.addEventListener("click", () => perform(async () => {
        evaluation.textContent = "";
        if (!currentSelection() || !controls.length) { status.textContent = "Select prototype requirements first."; return; }
        const snapshot = selection;
        const declared = controls.filter(c => c.input.checked).map(c => c.id);
        const raw = await request("evaluateServiceRequirements", {
            serviceId: snapshot.serviceId, categoryId: snapshot.categoryId, declaredPresentDocumentTypeIds: declared
        });
        check(selection === snapshot && currentSelection() && sameIds(controls.filter(c => c.input.checked).map(c => c.id), declared));
        const result = verifyEvaluation(raw, snapshot, declared);
        const titles = ids => snapshot.entries.filter(e => ids.includes(e.id)).map(e => e.title).join(", ") || "None";
        evaluation.textContent = (result.status === "incomplete" ? "Incomplete: mandatory documents not declared." : "Needs review: all mandatory documents declared.") +
            " Missing mandatory: " + titles(result.missingMandatoryDocumentTypeIds) +
            ". Unresolved conditional: " + titles(result.unresolvedConditionalDocumentTypeIds) +
            ". Manual verification required. Unverified prototype guidance; no legal eligibility, authenticity or approval established.";
        status.textContent = "Server checklist evaluation returned. Confirm with the relevant government authority.";
    }));
    walletDocument.addEventListener("change", () => { clearPreview(); if (!isActive()) stop(); else if (!busy && !stopped) render(); });
    walletUpload.addEventListener("click", () => perform(async () => {
        const entry = walletEntry();
        if (!entry || stored.has(entry.id)) return;
        clearConsistency();
        clearReadiness();
        const snapshot = selection;
        let key = keys.get(entry.id);
        if (!key) { key = crypto.randomUUID(); keys.set(entry.id, key); }
        walletStatus.textContent = "Uploading generated synthetic image...";
        try {
            const raw = await request("uploadDocument", {idempotencyKey: key, serviceId: snapshot.serviceId,
                categoryId: snapshot.categoryId, documentTypeId: entry.id, mimeType: "image/png", contentBase64: syntheticPng});
            check(selection === snapshot && currentSelection() && walletEntry() === entry);
            const metadata = validateUpload(raw, snapshot, entry);
            stored.set(entry.id, metadata);
            const li = doc.createElement("li");
            li.textContent = metadata.title + " — Stored synthetic document, version " + metadata.version + ". ID: " + metadata.documentId + ". Manual verification required.";
            walletRecords.append(li);
            walletStatus.textContent = "Synthetic document stored. Not authenticated as a genuine identity document. No approval established.";
            status.textContent = "Prototype requirements available.";
        } catch {
            if (!stopped && isActive()) walletStatus.textContent = "Upload not confirmed. Retry the same document type using the same operation key. No automatic retry.";
            throw new Error("Upload not confirmed");
        }
    }));
    walletReplace.addEventListener("click", () => perform(async () => {
        const entry = walletEntry();
        const previous = entry && stored.get(entry.id);
        if (!previous) return;
        clearConsistency();
        clearReadiness();
        const snapshot = selection;
        let key = replacementKeys.get(entry.id);
        if (!key) { key = crypto.randomUUID(); replacementKeys.set(entry.id, key); }
        walletStatus.textContent = "Replacing with generated synthetic test image...";
        try {
            const raw = await request("replaceDocument", {idempotencyKey: key, documentId: previous.documentId,
                serviceId: snapshot.serviceId, categoryId: snapshot.categoryId, documentTypeId: entry.id,
                mimeType: "image/png", contentBase64: replacementPng});
            check(selection === snapshot && currentSelection() && walletEntry() === entry && stored.get(entry.id) === previous);
            const metadata = validateUpload(raw, snapshot, entry, previous);
            stored.set(entry.id, metadata);
            replacementKeys.delete(entry.id);
            walletRecords.replaceChildren();
            for (const record of stored.values()) {
                const li = doc.createElement("li");
                li.textContent = record.title + " — Stored synthetic document, version " + record.version + ". ID: " + record.documentId + ". Manual verification required.";
                walletRecords.append(li);
            }
            walletStatus.textContent = "Synthetic replacement stored. Previous version retained by backend until expiry. Manual verification required.";
            status.textContent = "Prototype requirements available.";
        } catch {
            if (!stopped && isActive()) walletStatus.textContent = "Replacement not confirmed. Last confirmed reference retained; retry the same type using the same operation key. No automatic retry.";
            throw new Error("Replacement not confirmed");
        }
    }));
    walletRetrieve.addEventListener("click", () => perform(async () => {
        const entry = walletEntry();
        const previous = entry && stored.get(entry.id);
        if (!previous || previous.expiresAtMs <= Date.now()) return;
        const snapshot = selection;
        const stillCurrent = () => !stopped && isActive() && selection === snapshot && currentSelection() &&
            walletEntry() === entry && stored.get(entry.id) === previous && previous.expiresAtMs > Date.now();
        walletStatus.textContent = "Retrieving confirmed synthetic document version...";
        try {
            const raw = await request("getDocument", {documentId: previous.documentId, version: previous.version});
            check(stillCurrent());
            const blob = validateRead(raw, snapshot, entry, previous);
            const image = doc.createElement("img");
            image.alt = "Synthetic test image, version " + previous.version;
            image.style.maxWidth = "100%"; image.style.height = "auto";
            const url = URL.createObjectURL(blob);
            previewUrl = url; previewImage = image; image.src = url;
            await image.decode();
            check(stillCurrent() && previewUrl === url && image.naturalWidth === previous.width && image.naturalHeight === previous.height);
            walletPreview.append(image);
            walletStatus.textContent = "Synthetic document retrieved, version " + previous.version + ". Manual verification required.";
            status.textContent = "Prototype requirements available.";
        } catch {
            clearPreview();
            if (!stopped && isActive()) walletStatus.textContent = "Retrieval not confirmed. No image displayed.";
            throw new Error("Retrieval not confirmed");
        }
    }));
    readinessCheck.addEventListener("click", () => perform(async () => {
        clearReadiness();
        const refs = readinessReferences();
        if (!refs) return;
        const snapshot = selection;
        readinessStatus.textContent = "Assessing confirmed synthetic document evidence...";
        try {
            const raw = await request("assessApplicationReadiness", {
                serviceId: snapshot.serviceId, categoryId: snapshot.categoryId,
                documents: [...refs.values()].map(r => ({documentId:r.documentId,version:r.version}))
            });
            const current = readinessReferences();
            check(selection === snapshot && current && current.size === refs.size && [...refs].every(([id,r]) => current.get(id) === r));
            verifyReadiness(raw, snapshot, refs);
            const documents = snapshot.entries.map(e => {
                const r = refs.get(e.id);
                return e.title + ": " + (r ? "stored version " + r.version : e.level === "mandatory" ? "missing required document" : e.level === "conditional" ? "conditional requirement unresolved" : "optional, not provided");
            }).join("; ");
            readinessResult.textContent = (raw.status === "incomplete" ? "Incomplete. " : "Requires review. ") + documents + ". " +
                (refs.size === 2 ? "Simulated consistency: insufficient evidence for full name and date of birth. No live AI analysis. Complete consistency verification. " : "Consistency not assessed. Upload missing required documents. ") +
                "Manual verification required. No official eligibility, authenticity or approval established. " + snapshot.disclaimer;
            if (refs.size === 2 && raw.status === "requires_review") readinessProof = {selection: snapshot, refs};
            readinessStatus.textContent = "Server readiness report returned. Unverified prototype.";
            status.textContent = "Prototype requirements available.";
        } catch {
            clearReadiness();
            if (!stopped && isActive()) readinessStatus.textContent = "Readiness not confirmed. No report available. No automatic retry.";
            throw new Error("Readiness not confirmed");
        }
    }));
    submissionAck.addEventListener("change", () => { if (!isActive()) stop(); else if (!stopped && !busy) render(); });
    submissionSend.addEventListener("click", () => perform(async () => {
        const refs = submissionReferences();
        if (!refs || submitted || submissionAck.checked !== true) return;
        const snapshot = selection;
        if (!submissionAttempt) {
            submissionAttempt = {snapshot, refs, payload: Object.freeze({serviceId: snapshot.serviceId, categoryId: snapshot.categoryId,
                documents: Object.freeze([...refs.values()].map(r => Object.freeze({documentId: r.documentId, version: r.version}))),
                idempotencyKey: crypto.randomUUID(), acknowledgePrototype: true})};
        }
        const attempt = submissionAttempt;
        check(attempt.snapshot === snapshot && [...refs].every(([id,r]) => attempt.refs.get(id) === r));
        submissionResult.textContent = "";
        submissionStatus.textContent = "Submitting synthetic application for internal review...";
        try {
            const raw = await request("submitApplication", attempt.payload);
            const current = submissionReferences();
            check(submissionAttempt === attempt && selection === snapshot && current && [...refs].every(([id,r]) => current.get(id) === r));
            verifySubmission(raw, snapshot, refs);
            submitted = true;
            submissionResult.textContent = "Submitted for internal review. Application ID: " + raw.applicationId + ". NIC version " + refs.get("national_identity_card").version + "; birth certificate version " + refs.get("birth_certificate").version + ". Manual verification required. " + raw.disclaimer;
            submissionStatus.textContent = "Server submission receipt confirmed. No further submission in this page session.";
            status.textContent = "Internal prototype submission confirmed.";
        } catch {
            if (!stopped && isActive()) submissionStatus.textContent = "Submission not confirmed. It may already exist. Retry the identical request here; do not reload or create another application. No automatic retry.";
            throw new Error("Submission not confirmed");
        }
    }, true));
    consistencyCheck.addEventListener("click", () => perform(async () => {
        clearConsistency();
        const pair = consistencyPair();
        if (!pair) return;
        const [nic, birth] = pair, snapshot = selection;
        consistencyStatus.textContent = "Checking stored synthetic document evidence...";
        try {
            const raw = await request("verifyDocumentConsistency", {
                firstDocument: {documentId: nic.documentId, version: nic.version},
                secondDocument: {documentId: birth.documentId, version: birth.version}
            });
            const current = consistencyPair();
            check(selection === snapshot && current?.[0] === nic && current?.[1] === birth);
            verifySimulatedConsistency(raw, nic, birth);
            consistencyResult.textContent = "Insufficient evidence. Full name: insufficient evidence; date of birth: insufficient evidence. " +
                "NIC version " + nic.version + "; birth certificate version " + birth.version + ". " +
                "Simulated extraction (mock). No AI analysis occurred. Manual verification required. No authenticity or approval established.";
            consistencyStatus.textContent = "Server consistency report returned (simulation only).";
            status.textContent = "Prototype requirements available.";
        } catch {
            clearConsistency();
            if (!stopped && isActive()) consistencyStatus.textContent = "Consistency check not confirmed. No result available. No automatic retry.";
            throw new Error("Consistency check not confirmed");
        }
    }));
    walletHide.addEventListener("click", () => {
        clearPreview();
        if (!isActive()) stop();
        else if (!stopped && !busy) walletStatus.textContent = "Synthetic preview cleared.";
    });
    resetSelect(select, "Select service"); clearCategories(); render();
    return stop;
}

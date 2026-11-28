// Read-only local prototype catalog and declared document checklist. No government transactions.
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
export function mountCatalog({doc, client, isActive}) {
    const nodes = Object.fromEntries(["catalogLoad", "catalogService", "catalogCategory", "catalogStatus", "catalogDetails", "catalogRequirements", "checklistFields", "checklistEvaluate", "checklistResult"].map(id => [id, doc.getElementById(id)]));
    if (!Object.values(nodes).every(Boolean)) return () => {};
    const {catalogLoad: load, catalogService: select, catalogCategory: categories,
        catalogStatus: status, catalogDetails: details, catalogRequirements: requirements,
        checklistFields: fields, checklistEvaluate: evaluate, checklistResult: evaluation} = nodes;
    let services = [], types = [], busy = false, stopped = false;
    let selection = null, controls = [];
    function currentSelection() {
        return selection && select.value === selection.serviceId && categories.value === selection.categoryId;
    }
    function option(value, title) {
        const el = doc.createElement("option"); el.value = value; el.textContent = title; return el;
    }
    function resetSelect(el, title) { el.replaceChildren(option("", title)); el.value = ""; }
    function clearRequirements() {
        for (const control of controls) { control.input.checked = false; control.input.disabled = true; }
        selection = null; controls = []; requirements.replaceChildren(); fields.replaceChildren(); evaluation.textContent = "";
    }
    function clearCategories() { types = []; resetSelect(categories, "Select category"); clearRequirements(); }
    function render() {
        const locked = stopped || busy || !isActive();
        load.disabled = locked;
        select.disabled = locked || !services.length;
        categories.disabled = locked || !types.length;
        evaluate.disabled = locked || !currentSelection() || !controls.length;
        for (const control of controls) control.input.disabled = locked || !currentSelection();
    }
    function stop() {
        stopped = true; services = []; types = []; resetSelect(select, "Select service");
        clearCategories(); details.textContent = ""; status.textContent = "Session ended. Reload to continue."; render();
    }
    async function perform(action) {
        if (stopped || busy) return;
        if (!isActive()) { stop(); return; }
        busy = true; render(); status.textContent = "Loading prototype registry...";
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
        selection = {serviceId: selected.id, categoryId: type.id, version: selected.version, entries};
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
    resetSelect(select, "Select service"); clearCategories(); render();
    return stop;
}

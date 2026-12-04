import { resolveRootUrl } from "./config.js";

const TAGS = new Set("span a header aside li h3 section img label nav i button ul div h2 small option select p footer strong".split(" "));
const ATTRS = new Set("src type value href data-hm-href class alt role height hidden aria-checked aria-labelledby width data-theme-choice aria-modal data-nav-id aria-hidden aria-haspopup aria-label aria-expanded for title data-hm-action data-textsize-choice data-hm-src data-i18n id aria-controls".split(" "));
const COMPONENTS = new Set(["components/header.html", "components/footer.html", "components/notification-panel.html", "components/accessibility-panel.html"]);

// Copy only the known static component vocabulary; never inject fetched HTML directly.
export function parseComponent(html) {
    const template = document.createElement("template");
    template.innerHTML = html;
    function copy(node) {
        if (node.nodeType === 3) return document.createTextNode(node.textContent);
        if (node.nodeType === 8) return null;
        if (node.nodeType !== 1 || node.namespaceURI !== "http://www.w3.org/1999/xhtml" || !TAGS.has(node.localName)) throw new Error("Unexpected component element");
        const el = document.createElement(node.localName);
        for (const attr of node.attributes) {
            if (!ATTRS.has(attr.name)) throw new Error("Unexpected component attribute");
            if (["href", "src", "data-hm-href", "data-hm-src"].includes(attr.name)) continue;
            el.setAttribute(attr.name, attr.value);
        }
        for (const attr of ["href", "src"]) {
            const raw = node.getAttribute("data-hm-" + attr) ?? node.getAttribute(attr);
            if (raw === null) continue;
            if (attr === "href" && /^#[A-Za-z0-9_-]+$/.test(raw)) el.setAttribute(attr, raw);
            else el.setAttribute(attr, resolveRootUrl(raw));
        }
        for (const child of node.childNodes) { const next = copy(child); if (next) el.append(next); }
        return el;
    }
    const fragment = document.createDocumentFragment();
    for (const node of template.content.childNodes) { const next = copy(node); if (next) fragment.append(next); }
    const signIn = fragment.querySelector("#hmSignInLink");
    if (signIn) signIn.dataset.profileHref = resolveRootUrl("pages/digital-profile.html");
    return fragment;
}
async function fetchComponent(componentPath) {
    if (!COMPONENTS.has(componentPath)) throw new Error("Unknown component");
    const res = await fetch(resolveRootUrl(componentPath), { credentials: "omit", redirect: "error" });
    if (!res.ok) throw new Error("Component unavailable: " + componentPath);
    const html = await res.text();
    if (html.length > 65536) throw new Error("Component too large");
    return parseComponent(html);
}
export async function mountSharedComponents() {
    const header = document.getElementById("site-header") || document.getElementById("header-container");
    const footer = document.getElementById("site-footer") || document.getElementById("footer-container");
    const tasks = [];
    if (header) tasks.push(fetchComponent("components/header.html").then(f => header.replaceChildren(f)));
    if (footer) tasks.push(fetchComponent("components/footer.html").then(f => footer.replaceChildren(f)));
    if (!document.getElementById("hmNotifDrawer")) tasks.push(fetchComponent("components/notification-panel.html").then(f => document.body.append(f)));
    if (!document.getElementById("hmA11yBackdrop")) tasks.push(fetchComponent("components/accessibility-panel.html").then(f => document.body.append(f)));
    await Promise.all(tasks);
}

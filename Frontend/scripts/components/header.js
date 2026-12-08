/**
 * HARI MAGA | RIGHT PATH
 * Global Header, Navigation, More Menu & Mobile Drawer Controller
 * File: scripts/components/header.js
 */

import { setLanguage, getCurrentLanguage, t } from "../core/i18n.js";
import { toggleTheme } from "../core/theme.js";
import { openAccessibilityPanel } from "../core/accessibility.js";
import { toggleNotifications, showToast } from "./notifications.js";
import { trapFocus } from "../utils/dom.js";
import { resolveRootUrl } from "../core/config.js";
import { pageMode } from "../../js/integration/page-environment.mjs";

function normalizePathname(href) {
    try {
        return new URL(href, window.location.href).pathname.replace(/\/+$/, "");
    } catch {
        return "";
    }
}

function setActiveNav(activePage) {
    const currentPath = window.location.pathname.replace(/\/+$/, "");
    const isSubMode = document.body.dataset.catalogMode === "physical";

    document.querySelectorAll(".site-nav [data-nav-id]").forEach((link) => {
        const isCurrent = Boolean(activePage) && link.dataset.navId === activePage;
        link.classList.toggle("is-active", isCurrent);
        if (isCurrent) {
            link.setAttribute("aria-current", "page");
        } else {
            link.removeAttribute("aria-current");
        }
    });

    // Highlight exact route match in More Menu and Mobile Drawer (avoiding duplicate active items)
    document.querySelectorAll("#hmMoreMenuDropdown a[href], #hmMobileDrawer a[href]").forEach((link) => {
        const linkPath = normalizePathname(link.getAttribute("href"));
        const matchesPath = Boolean(linkPath && currentPath && linkPath === currentPath);
        const matchesFallback = !matchesPath && !isSubMode && Boolean(activePage) && link.dataset.navId === activePage;
        const isCurrent = matchesPath || matchesFallback;
        link.classList.toggle("is-active", isCurrent);
        if (isCurrent) {
            link.setAttribute("aria-current", "page");
        } else {
            link.removeAttribute("aria-current");
        }
    });
}

let headerBound = false;

// These controls are navigation only. The shared client and server still authorize every operation.
function bindAccountNavigation(){
    const get=id=>document.getElementById(id);
    const guests=["hmSignInLink","hmRegisterLink","hmMobileSignIn","hmMobileRegister"].map(get);
    const accounts=["hmAccountLink","hmMobileAccountLink"].map(get);
    const exits=["hmHeaderSignOut","hmMobileSignOut"].map(get);
    if([...guests,...accounts,...exits].some(n=>!n))return;
    const mode=pageMode(location.origin);
    let client=null, disposed=false, signingOut=false;
    const words={
        en:{citizen:"My dashboard",officer:"Officer workspace",admin:"Staff workspace",exit:"Sign Out",failed:"Sign-out could not be verified. Open the sign-in page."},
        si:{citizen:"මගේ උපකරණ පුවරුව",officer:"නිලධාරී සේවා",admin:"කාර්ය මණ්ඩල සේවා",exit:"ඉවත් වන්න",failed:"ඉවත් වීම තහවුරු කළ නොහැක."},
        ta:{citizen:"என் முகப்பு",officer:"அலுவலர் பணியிடம்",admin:"பணியாளர் பணியிடம்",exit:"வெளியேறு",failed:"வெளியேறுதல் உறுதிப்படுத்தப்படவில்லை."}
    };
    function render(){
        if(disposed)return;
        const session=client?.getSession();
        const role=session?.authenticated===true&&typeof session.uid==="string"&&session.uid.trim()?session.role:null;
        const path=role==="citizen"?"pages/dashboard/index.html":
            role==="officer"&&typeof session.departmentId==="string"&&session.departmentId.trim()?"pages/portal/officer.html":
            role==="admin"&&mode==="hosted"&&session.departmentId===null?"pages/portal/staff.html":null;
        const w=words[getCurrentLanguage()]||words.en;
        for(const node of guests)node.hidden=Boolean(path);
        for(const node of accounts){node.hidden=!path;node.textContent=path?w[role]:"";if(path)node.href=resolveRootUrl(path);else node.removeAttribute("href");}
        for(const node of exits){node.hidden=!path;node.disabled=signingOut;node.textContent=w.exit;}
    }
    async function sync(restore=false){
        if(!mode||disposed)return;
        try{
            client??=(await import("../../js/integration/page-bootstrap.mjs")).client;
            if(restore)await client.restoreSession();
        }catch{}
        render();
    }
    window.addEventListener("hm:sessionchange",()=>{if(client)render();else void sync();});
    window.addEventListener("hm:languagechange",render);
    window.addEventListener("pagehide",()=>{disposed=true;},{once:true});
    window.addEventListener("pageshow",event=>{if(event.persisted)location.reload();});
    for(const button of exits)button.addEventListener("click",async()=>{
        if(signingOut||!client?.getSession())return;
        signingOut=true;render();
        try{
            await client.signOut();
            if(client.getSession())throw Error();
            location.assign(resolveRootUrl("pages/authentication/signin.html"));
        }catch{
            showToast((words[getCurrentLanguage()]||words.en).failed,"error",4000);
        }finally{signingOut=false;render();}
    });
    // A marker is only a hint to initialize the verified client, never proof of a role.
    try{
        const key=mode==="hosted"?"harimaga:hosted-restore-permitted:v1":"harimaga:restore-permitted:v1";
        if(mode&&sessionStorage.getItem(key)==="1")void sync(true);
    }catch{}
    render();
}

export function initHeader(activePage = "home") {
    const header = document.getElementById("siteHeader");
    const langSelect = document.getElementById("hmLanguageSelect");
    const themeBtn = document.getElementById("hmThemeQuickBtn");
    const moreBtn = document.getElementById("hmMoreMenuBtn");
    const moreDropdown = document.getElementById("hmMoreMenuDropdown");
    const mobileBtn = document.getElementById("hmMobileDrawerBtn");
    const mobileDrawer = document.getElementById("hmMobileDrawer");
    const mobileBackdrop = document.getElementById("hmMobileDrawerBackdrop");
    const mobileClose = document.getElementById("hmMobileDrawerClose");

    setActiveNav(activePage);

    if (headerBound || header?.dataset.hmHeaderInit === "true") {
        if (langSelect) langSelect.value = getCurrentLanguage();
        return;
    }
    headerBound = true;
    if (header) header.dataset.hmHeaderInit = "true";
    bindAccountNavigation();

    if (langSelect) {
        langSelect.value = getCurrentLanguage();
        langSelect.addEventListener("change", (e) => {
            setLanguage(e.target.value);
        });
    }

    themeBtn?.addEventListener("click", () => {
        const next = toggleTheme();
        const label = next === "dark"
            ? t("a11y.dark", "Dark")
            : t("a11y.light", "Light");
        showToast(`${label} theme active.`, "info", 2000);
    });

    if (header) {
        const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 12);
        window.addEventListener("scroll", onScroll, { passive: true });
        onScroll();
    }

    const closeMoreMenu = () => {
        if (!moreDropdown || moreDropdown.hidden) return;
        moreDropdown.hidden = true;
        moreBtn?.setAttribute("aria-expanded", "false");
    };

    moreBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleNotifications(false);
        const nextOpen = moreDropdown.hidden;
        moreDropdown.hidden = !nextOpen;
        moreBtn.setAttribute("aria-expanded", String(nextOpen));
    });

    moreDropdown?.addEventListener("click", (e) => {
        const actionBtn = e.target.closest("[data-hm-action]");
        if (!actionBtn) return;
        const action = actionBtn.dataset.hmAction;
        closeMoreMenu();

        if (action === "notifications") {
            toggleNotifications(true);
        } else if (action === "accessibility" || action === "theme") {
            openAccessibilityPanel();
        }
    });

    document.addEventListener("click", (e) => {
        if (moreDropdown && !moreDropdown.hidden && !moreDropdown.contains(e.target) && !moreBtn?.contains(e.target)) {
            closeMoreMenu();
        }
    });

    let releaseDrawerFocus = null;
    const setDrawerOpen = (open) => {
        if (!mobileDrawer || !mobileBackdrop) return;
        if (open) closeMoreMenu();
        mobileDrawer.hidden = !open;
        mobileBackdrop.hidden = !open;
        mobileBtn?.setAttribute("aria-expanded", String(open));
        document.body.style.overflow = open ? "hidden" : "";
        if (open) {
            releaseDrawerFocus = trapFocus(mobileDrawer);
            mobileClose?.focus();
        } else {
            releaseDrawerFocus?.();
            releaseDrawerFocus = null;
            mobileBtn?.focus();
        }
    };

    mobileBtn?.addEventListener("click", () => setDrawerOpen(true));
    mobileClose?.addEventListener("click", () => setDrawerOpen(false));
    mobileBackdrop?.addEventListener("click", () => setDrawerOpen(false));

    mobileDrawer?.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", () => {
            mobileDrawer.hidden = true;
            mobileBackdrop.hidden = true;
            document.body.style.overflow = "";
            releaseDrawerFocus?.();
            releaseDrawerFocus = null;
        });
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            closeMoreMenu();
            if (mobileDrawer && !mobileDrawer.hidden) {
                setDrawerOpen(false);
            }
        }
    });
}

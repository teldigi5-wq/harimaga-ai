/* =========================================================
   HARI MAGA | RIGHT PATH
   DIGITAL WALLET - INTERACTIVE DASHBOARD
   File: js/wallet/digital-wallet.js

   Frontend functionality:
   - Dashboard navigation
   - Responsive sidebar
   - Theme management
   - Profile management
   - Document management
   - Dashboard statistics
   - Recent activity
   - CV generator demo
   - Career assistant demo
   - Toast notifications

   Backend integrations are not implemented here.
========================================================= */

"use strict";


/* =========================================================
   01. APPLICATION CONFIGURATION
========================================================= */

const WalletConfig = {

    storage: {
        profile: "hariMaga_wallet_profile",
        documents: "hariMaga_wallet_documents",
        activities: "hariMaga_wallet_activities",
        theme: "hariMaga_wallet_theme",
        connections: "hariMaga_wallet_connections"
    },

    maxFileSize: 10 * 1024 * 1024,

    allowedFileTypes: [
        "application/pdf",
        "image/jpeg",
        "image/png"
    ],

    maxActivities: 10

};


/* =========================================================
   02. DOM SELECTOR HELPERS
========================================================= */

const $ = (selector, parent = document) =>
    parent.querySelector(selector);


const $$ = (selector, parent = document) =>
    [...parent.querySelectorAll(selector)];


const getElement = (id) =>
    document.getElementById(id);


/* =========================================================
   03. SAFE LOCAL STORAGE
========================================================= */

const Storage = {

    get(key, fallback = null) {

        try {

            const value = localStorage.getItem(key);

            if (value === null) {
                return fallback;
            }

            return JSON.parse(value);

        } catch (error) {

            console.warn("Storage read error:", error);

            return fallback;

        }

    },


    set(key, value) {

        try {

            localStorage.setItem(
                key,
                JSON.stringify(value)
            );

            return true;

        } catch (error) {

            console.warn("Storage write error:", error);

            WalletUI.toast(
                "Unable to save data in this browser.",
                "error"
            );

            return false;

        }

    },


    remove(key) {

        try {

            localStorage.removeItem(key);

        } catch (error) {

            console.warn("Storage removal error:", error);

        }

    }

};


/* =========================================================
   04. APPLICATION STATE
========================================================= */

const WalletState = {

    currentPage: "overview",

    sidebarOpen: false,

    documents: [],

    activities: [],

    profile: {
        name: "",
        email: "",
        phone: "",
        nic: "",
        dob: "",
        address: "",
        created: ""
    },

    connections: {
        linkedin: false,
        github: false
    },

    selectedFile: null,

    searchQuery: ""

};


/* =========================================================
   05. GENERAL UTILITIES
========================================================= */

const Utils = {

    escapeHTML(value) {

        return String(value ?? "").replace(
            /[&<>"']/g,
            character => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            })[character]
        );

    },


    formatDate(date = new Date()) {

        return new Intl.DateTimeFormat(
            "en-LK",
            {
                day: "numeric",
                month: "long",
                year: "numeric"
            }
        ).format(date);

    },


    formatDateTime(date) {

        return new Intl.DateTimeFormat(
            "en-LK",
            {
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit"
            }
        ).format(new Date(date));

    },


    formatFileSize(bytes) {

        if (!bytes) return "0 KB";

        const units = ["Bytes", "KB", "MB", "GB"];

        const index = Math.min(
            Math.floor(Math.log(bytes) / Math.log(1024)),
            units.length - 1
        );

        return (
            bytes / Math.pow(1024, index)
        ).toFixed(2) + " " + units[index];

    },


    generateId() {

        if (crypto.randomUUID) {
            return crypto.randomUUID();
        }

        return (
            Date.now().toString(36) +
            Math.random().toString(36).slice(2)
        );

    },


    getInitials(name) {

        if (!name || !name.trim()) {
            return "U";
        }

        return name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(word => word.charAt(0).toUpperCase())
            .join("");

    },


    getFileIcon(fileType) {

        if (fileType === "application/pdf") {
            return "fa-file-pdf";
        }

        if (fileType.startsWith("image/")) {
            return "fa-file-image";
        }

        return "fa-file";

    },


    isValidDate(value) {

        if (!value) return false;

        const date = new Date(value);

        return !Number.isNaN(date.getTime());

    }

};


/* =========================================================
   06. TOAST NOTIFICATION SYSTEM
========================================================= */

const WalletUI = {

    toast(message, type = "success") {

        const container = getElement("toastContainer");

        if (!container) return;

        const toast = document.createElement("div");

        const icons = {

            success: "fa-circle-check",

            error: "fa-circle-exclamation",

            warning: "fa-triangle-exclamation",

            info: "fa-circle-info"

        };

        toast.className = `toast ${type}`;

        const icon = document.createElement("i");

        icon.className =
            `fa-solid ${icons[type] || icons.info}`;

        const text = document.createElement("span");

        text.textContent = message;

        toast.append(icon, text);

        container.appendChild(toast);

        setTimeout(() => {

            toast.classList.add("removing");

            setTimeout(() => {
                toast.remove();
            }, 300);

        }, 3500);

    },


    showModal(modalId) {

        const modal = getElement(modalId);

        if (!modal) return;

        modal.classList.add("show");

        document.body.style.overflow = "hidden";

    },


    hideModal(modal) {

        if (!modal) return;

        modal.classList.remove("show");

        document.body.style.overflow = "";

    }

};


/* =========================================================
   07. LOAD APPLICATION DATA
========================================================= */

function loadWalletData() {

    WalletState.profile = {
        ...WalletState.profile,
        ...Storage.get(
            WalletConfig.storage.profile,
            {}
        )
    };

    WalletState.documents = Storage.get(
        WalletConfig.storage.documents,
        []
    );

    WalletState.activities = Storage.get(
        WalletConfig.storage.activities,
        []
    );

    WalletState.connections = {
        ...WalletState.connections,
        ...Storage.get(
            WalletConfig.storage.connections,
            {}
        )
    };

    if (!Array.isArray(WalletState.documents)) {
        WalletState.documents = [];
    }

    if (!Array.isArray(WalletState.activities)) {
        WalletState.activities = [];
    }

}


/* =========================================================
   08. PROFILE MANAGEMENT
========================================================= */

const ProfileManager = {


    init() {

        this.renderProfile();

        this.populateForm();

        this.bindEvents();

    },


    getProfileName() {

        return WalletState.profile.name?.trim() || "User";

    },


    renderProfile() {

        const profile = WalletState.profile;

        const name = this.getProfileName();

        const initials = Utils.getInitials(name);

        const email = profile.email || "your@email.com";


        const nameElements = [

            "sidebarUserName",

            "topbarUserName",

            "welcomeUserName",

            "identityName"

        ];


        nameElements.forEach(id => {

            const element = getElement(id);

            if (element) {
                element.textContent = name;
            }

        });


        const emailElements = [

            "identityEmail",

            "identityEmailField"

        ];


        emailElements.forEach(id => {

            const element = getElement(id);

            if (element) {
                element.textContent = email;
            }

        });


        const profileFields = {

            identityFullName: profile.name,

            identityPhone: profile.phone,

            identityNic: profile.nic,

            identityDob: profile.dob,

            identityAddress: profile.address,

            identityCreated: profile.created

        };


        Object.entries(profileFields).forEach(
            ([id, value]) => {

                const element = getElement(id);

                if (!element) return;

                if (id === "identityDob" && value) {

                    const date = Utils.isValidDate(value)
                        ? Utils.formatDate(new Date(value))
                        : value;

                    element.textContent = date;

                } else {

                    element.textContent =
                        value || "Not provided";

                }

            }
        );


        this.renderAvatars(initials);

        this.updateCompletion();

    },


    renderAvatars(initials) {

        const avatarIds = [

            "sidebarAvatar",

            "topbarAvatar",

            "identityAvatar"

        ];


        avatarIds.forEach(id => {

            const avatar = getElement(id);

            if (!avatar) return;

            avatar.replaceChildren();

            const icon = document.createElement("span");

            icon.textContent = initials;

            icon.style.fontWeight = "800";

            avatar.appendChild(icon);

        });

    },


    populateForm() {

        const profile = WalletState.profile;

        const fields = {

            profileName: profile.name,

            profilePhone: profile.phone,

            profileDob: profile.dob,

            profileNic: profile.nic,

            profileAddress: profile.address

        };


        Object.entries(fields).forEach(([id, value]) => {

            const element = getElement(id);

            if (element) {
                element.value = value || "";
            }

        });

    },


    bindEvents() {

        const form = getElement("profileForm");

        if (!form) return;

        form.addEventListener(
            "submit",
            event => {

                event.preventDefault();

                this.saveProfile();

            }
        );

    },


    saveProfile() {

        const name = getElement("profileName").value.trim();

        const phone = getElement("profilePhone").value.trim();

        const dob = getElement("profileDob").value;

        const nic = getElement("profileNic").value.trim();

        const address = getElement("profileAddress").value.trim();


        if (!name) {

            WalletUI.toast(
                "Please enter your full name.",
                "warning"
            );

            getElement("profileName").focus();

            return;

        }


        if (phone && !/^[+\d\s()-]{7,20}$/.test(phone)) {

            WalletUI.toast(
                "Please enter a valid phone number.",
                "warning"
            );

            return;

        }


        const previousName = WalletState.profile.name;


        WalletState.profile = {

            ...WalletState.profile,

            name,

            phone,

            dob,

            nic,

            address

        };


        if (!WalletState.profile.created) {

            WalletState.profile.created =
                Utils.formatDate(new Date());

        }


        if (!Storage.set(
            WalletConfig.storage.profile,
            WalletState.profile
        )) {

            return;

        }


        this.renderProfile();

        this.populateForm();


        ActivityManager.add(
            "Profile updated",
            "Your personal profile was updated.",
            "fa-user-pen"
        );


        WalletUI.toast(
            "Profile updated successfully."
        );


        Navigation.goTo("identity");

    },


    updateCompletion() {

        const profile = WalletState.profile;

        const requiredFields = [

            profile.name,

            profile.phone,

            profile.dob,

            profile.nic,

            profile.address

        ];


        const completed = requiredFields.filter(
            value => String(value || "").trim().length > 0
        ).length;


        const percentage = Math.round(
            (completed / requiredFields.length) * 100
        );


        const circle = getElement("completionCircle");

        const percentageElement =
            getElement("completionPercentage");


        if (circle) {

            circle.style.setProperty(
                "--progress",
                `${percentage * 3.6}deg`
            );

        }


        if (percentageElement) {

            percentageElement.textContent =
                `${percentage}%`;

        }

    }

};


/* =========================================================
   09. ACTIVITY MANAGEMENT
========================================================= */

const ActivityManager = {


    add(title, description, icon = "fa-circle-check") {

        const activity = {

            id: Utils.generateId(),

            title,

            description,

            icon,

            date: new Date().toISOString()

        };


        WalletState.activities.unshift(activity);


        WalletState.activities =
            WalletState.activities.slice(
                0,
                WalletConfig.maxActivities
            );


        Storage.set(
            WalletConfig.storage.activities,
            WalletState.activities
        );


        this.render();

    },


    render() {

        const container = getElement("recentActivity");

        if (!container) return;


        if (!WalletState.activities.length) {

            container.innerHTML = `

                <div class="empty-state compact">

                    <span>

                        <i class="fa-regular fa-clock"></i>

                    </span>

                    <p>No recent activity yet.</p>

                </div>

            `;

            return;

        }


        container.innerHTML = WalletState.activities.map(
            activity => `

                <div class="activity-item">

                    <span class="activity-icon">

                        <i class="fa-solid ${
                            Utils.escapeHTML(activity.icon)
                        }"></i>

                    </span>


                    <div class="activity-details">

                        <strong>
                            ${Utils.escapeHTML(activity.title)}
                        </strong>

                        <span>
                            ${Utils.escapeHTML(activity.description)}
                            ·
                            ${Utils.escapeHTML(
                                Utils.formatDateTime(activity.date)
                            )}
                        </span>

                    </div>

                </div>

            `
        ).join("");

    }

};


/* =========================================================
   10. DASHBOARD STATISTICS
========================================================= */

const Dashboard = {


    init() {

        this.renderDate();

        this.updateStatistics();

        ActivityManager.render();

    },


    renderDate() {

        const element = getElement("currentDate");

        if (element) {

            element.textContent =
                Utils.formatDate(new Date());

        }

    },


    updateStatistics() {

        const documents = WalletState.documents.length;


        const applications = 0;

        const certificates = 0;


        const connections = Object.values(
            WalletState.connections
        ).filter(Boolean).length;


        this.setValue("statDocuments", documents);

        this.setValue("statApplications", applications);

        this.setValue("statCertificates", certificates);

        this.setValue("statConnections", connections);


        this.setValue("documentNavCount", documents);


        this.setValue("applicationTotal", 0);

        this.setValue("applicationPending", 0);

        this.setValue("applicationCompleted", 0);

    },


    setValue(id, value) {

        const element = getElement(id);

        if (element) {

            element.textContent = value;

        }

    }

};


/* =========================================================
   11. PAGE NAVIGATION
========================================================= */

const Navigation = {


    pageNames: {

        overview: "Overview",

        identity: "My Digital Identity",

        documents: "My Documents",

        certificates: "My Certificates",

        applications: "My Applications",

        payments: "Payment History",

        career: "Career Profile",

        connections: "Connected Accounts",

        cv: "AI CV Generator",

        "career-ai": "AI Career Assistant",

        notifications: "Notifications",

        security: "Security & Privacy",

        settings: "Account Settings"

    },


    init() {

        this.bindNavigation();

        this.bindOpenPageButtons();

        this.goTo("overview", false);

    },


    bindNavigation() {

        $$(".sidebar-link[data-page]").forEach(button => {

            button.addEventListener("click", () => {

                const page = button.dataset.page;

                this.goTo(page);

            });

        });

    },


    bindOpenPageButtons() {

        $$("[data-open-page]").forEach(button => {

            button.addEventListener("click", () => {

                const page = button.dataset.openPage;

                this.goTo(page);

            });

        });

    },


    goTo(page, updateHistory = true) {

        if (!this.pageNames[page]) {

            console.warn("Unknown wallet page:", page);

            return;

        }


        const target = getElement(`page-${page}`);

        if (!target) {

            console.warn("Page not found:", page);

            return;

        }


        $$(".wallet-page").forEach(section => {

            section.classList.remove("active");

        });


        target.classList.add("active");


        $$(".sidebar-link").forEach(button => {

            const active =
                button.dataset.page === page;

            button.classList.toggle("active", active);


            if (active) {

                button.setAttribute(
                    "aria-current",
                    "page"
                );

            } else {

                button.removeAttribute("aria-current");

            }

        });


        WalletState.currentPage = page;


        const breadcrumb = getElement("breadcrumbCurrent");

        if (breadcrumb) {

            breadcrumb.textContent = this.pageNames[page];

        }


        if (updateHistory) {

            history.replaceState(
                { page },
                "",
                `#${page}`
            );

        }


        this.closeSidebar();

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });


        if (page === "documents") {
            DocumentManager.render();
        }

        if (page === "identity") {
            ProfileManager.renderProfile();
        }

        if (page === "connections") {
            ConnectionManager.render();
        }

    },


    bindOpenPageFromURL() {

        const page = location.hash.replace("#", "");

        if (page && this.pageNames[page]) {

            this.goTo(page, false);

        }

    },


    openSidebar() {

        const sidebar = getElement("walletSidebar");

        const overlay = getElement("sidebarOverlay");

        if (!sidebar || !overlay) return;


        sidebar.classList.add("open");

        overlay.classList.add("show");

        WalletState.sidebarOpen = true;

        document.body.style.overflow = "hidden";

    },


    closeSidebar() {

        const sidebar = getElement("walletSidebar");

        const overlay = getElement("sidebarOverlay");

        if (!sidebar || !overlay) return;


        sidebar.classList.remove("open");

        overlay.classList.remove("show");

        WalletState.sidebarOpen = false;

        document.body.style.overflow = "";

    },


    initMobileNavigation() {

        getElement("mobileMenuButton")
            ?.addEventListener(
                "click",
                () => this.openSidebar()
            );


        getElement("sidebarClose")
            ?.addEventListener(
                "click",
                () => this.closeSidebar()
            );


        getElement("sidebarOverlay")
            ?.addEventListener(
                "click",
                () => this.closeSidebar()
            );

    }

};


/* =========================================================
   12. THEME MANAGEMENT
========================================================= */

const ThemeManager = {


    init() {

        const savedTheme = Storage.get(
            WalletConfig.storage.theme,
            "light"
        );


        this.apply(savedTheme);


        getElement("walletThemeToggle")
            ?.addEventListener(
                "click",
                () => this.toggle()
            );

    },


    apply(theme) {

        const isDark = theme === "dark";

        document.body.classList.toggle(
            "dark-theme",
            isDark
        );


        const icon = $(
            "#walletThemeToggle i"
        );


        if (icon) {

            icon.className = isDark
                ? "fa-solid fa-sun"
                : "fa-regular fa-moon";

        }


        const metaTheme = $(
            'meta[name="theme-color"]'
        );


        if (metaTheme) {

            metaTheme.content = isDark
                ? "#0b1424"
                : "#092b55";

        }


        Storage.set(
            WalletConfig.storage.theme,
            theme
        );

    },


    toggle() {

        const isDark =
            document.body.classList.contains("dark-theme");


        this.apply(
            isDark ? "light" : "dark"
        );


        WalletUI.toast(
            isDark
                ? "Light mode enabled."
                : "Dark mode enabled."
        );

    }

};


/* =========================================================
   13. DOCUMENT MANAGEMENT
========================================================= */

const DocumentManager = {


    init() {

        this.bindEvents();

        this.render();

    },


    bindEvents() {

        const uploadButton =
            getElement("uploadDocumentButton");


        const uploadForm =
            getElement("uploadForm");


        const fileInput =
            getElement("documentFile");


        const fileArea =
            getElement("fileUploadArea");


        const search =
            getElement("documentSearch");


        const filter =
            getElement("documentCategoryFilter");


        uploadButton?.addEventListener(
            "click",
            () => this.openUploadModal()
        );


        uploadForm?.addEventListener(
            "submit",
            event => {

                event.preventDefault();

                this.uploadDocument();

            }
        );


        fileInput?.addEventListener(
            "change",
            () => this.handleFile(fileInput.files[0])
        );


        search?.addEventListener(
            "input",
            () => this.render()
        );


        filter?.addEventListener(
            "change",
            () => this.render()
        );


        $$("[data-close-modal]").forEach(button => {

            button.addEventListener("click", () => {

                this.closeUploadModal();

            });

        });


        getElement("uploadModal")
            ?.addEventListener(
                "click",
                event => {

                    if (
                        event.target.id === "uploadModal"
                    ) {

                        this.closeUploadModal();

                    }

                }
            );


        this.initDragAndDrop(fileArea);

    },


    openUploadModal() {

        getElement("uploadForm")?.reset();

        WalletState.selectedFile = null;

        this.updateSelectedFileName();

        WalletUI.showModal("uploadModal");

    },


    closeUploadModal() {

        WalletUI.hideModal(
            getElement("uploadModal")
        );

    },


    handleFile(file) {

        if (!file) {

            WalletState.selectedFile = null;

            this.updateSelectedFileName();

            return;

        }


        if (
            !WalletConfig.allowedFileTypes.includes(file.type)
        ) {

            WalletUI.toast(
                "Only PDF, JPG and PNG files are supported.",
                "error"
            );

            getElement("documentFile").value = "";

            WalletState.selectedFile = null;

            this.updateSelectedFileName();

            return;

        }


        if (file.size > WalletConfig.maxFileSize) {

            WalletUI.toast(
                "Maximum document size is 10 MB.",
                "error"
            );

            getElement("documentFile").value = "";

            WalletState.selectedFile = null;

            this.updateSelectedFileName();

            return;

        }


        WalletState.selectedFile = file;

        this.updateSelectedFileName();

    },


    updateSelectedFileName() {

        const element = getElement("selectedFileName");

        if (!element) return;


        const file = WalletState.selectedFile;


        element.textContent = file

            ? `${file.name} (${Utils.formatFileSize(file.size)})`

            : "";

    },


    initDragAndDrop(area) {

        if (!area) return;


        ["dragenter", "dragover"].forEach(eventName => {

            area.addEventListener(eventName, event => {

                event.preventDefault();

                area.classList.add("drag-over");

            });

        });


        ["dragleave", "drop"].forEach(eventName => {

            area.addEventListener(eventName, event => {

                event.preventDefault();

                area.classList.remove("drag-over");

            });

        });


        area.addEventListener("drop", event => {

            const file = event.dataTransfer.files[0];

            if (!file) return;


            const input = getElement("documentFile");

            if (input) {

                const transfer = new DataTransfer();

                transfer.items.add(file);

                input.files = transfer.files;

            }


            this.handleFile(file);

        });

    },


    uploadDocument() {

        const name = getElement("documentName")
            .value.trim();


        const category = getElement("documentCategory")
            .value;


        const file = WalletState.selectedFile;


        if (!name) {

            WalletUI.toast(
                "Enter a document name.",
                "warning"
            );

            return;

        }


        if (!category) {

            WalletUI.toast(
                "Select a document category.",
                "warning"
            );

            return;

        }


        if (!file) {

            WalletUI.toast(
                "Please select a document.",
                "warning"
            );

            return;

        }


        const documentData = {

            id: Utils.generateId(),

            name,

            category,

            fileName: file.name,

            fileType: file.type,

            fileSize: file.size,

            uploadedAt: new Date().toISOString()

        };


        WalletState.documents.unshift(documentData);


        if (!Storage.set(
            WalletConfig.storage.documents,
            WalletState.documents
        )) {

            WalletState.documents.shift();

            return;

        }


        /*
          IMPORTANT:

          This demo saves document metadata only.

          The actual file bytes are NOT uploaded or
          securely stored by this frontend.

          Real storage requires an authenticated backend.
        */


        ActivityManager.add(
            "Document added",
            `${name} was added to your wallet.`,
            "fa-file-circle-plus"
        );


        this.render();

        Dashboard.updateStatistics();


        this.closeUploadModal();


        WalletUI.toast(
            "Document added to your wallet demo."
        );


    },


    render() {

        const grid = getElement("documentGrid");

        if (!grid) return;


        const search = (
            getElement("documentSearch")?.value || ""
        ).toLowerCase();


        const category =
            getElement("documentCategoryFilter")?.value
            || "all";


        const filtered = WalletState.documents.filter(doc => {

            const matchesSearch =
                doc.name.toLowerCase().includes(search) ||
                doc.fileName.toLowerCase().includes(search);


            const matchesCategory =
                category === "all" ||
                doc.category === category;


            return matchesSearch && matchesCategory;

        });


        if (!filtered.length) {

            grid.innerHTML = `

                <div class="empty-state">

                    <span>

                        <i class="fa-solid fa-folder-open"></i>

                    </span>

                    <h3>${
                        search || category !== "all"
                            ? "No matching documents"
                            : "No documents available"
                    }</h3>

                    <p>
                        ${
                            search || category !== "all"
                                ? "Try changing your search or category filter."
                                : "Your uploaded documents will appear here."
                        }
                    </p>

                </div>

            `;

            return;

        }


        grid.innerHTML = filtered.map(doc => `

            <article class="document-card">

                <div class="document-card-top">

                    <span class="document-file-icon">

                        <i class="fa-solid ${
                            Utils.getFileIcon(doc.fileType)
                        }"></i>

                    </span>

                    <button
                        type="button"
                        class="document-menu"
                        data-delete-document="${Utils.escapeHTML(doc.id)}"
                        aria-label="Delete document">

                        <i class="fa-solid fa-trash-can"></i>

                    </button>

                </div>


                <h3>
                    ${Utils.escapeHTML(doc.name)}
                </h3>


                <p>
                    ${Utils.escapeHTML(doc.fileName)}
                </p>


                <p>
                    ${Utils.escapeHTML(
                        Utils.formatFileSize(doc.fileSize)
                    )}
                    ·
                    ${Utils.escapeHTML(
                        Utils.formatDate(new Date(doc.uploadedAt))
                    )}
                </p>


                <span class="document-category">

                    ${Utils.escapeHTML(
                        this.getCategoryName(doc.category)
                    )}

                </span>


                <div class="document-actions">

                    <button
                        type="button"
                        data-document-info="${Utils.escapeHTML(doc.id)}">

                        <i class="fa-solid fa-circle-info"></i>

                        Details

                    </button>

                    <button
                        type="button"
                        data-delete-document="${Utils.escapeHTML(doc.id)}">

                        <i class="fa-solid fa-trash-can"></i>

                        Delete

                    </button>

                </div>

            </article>

        `).join("");

    },


    getCategoryName(category) {

        const names = {

            identity: "Identity",

            education: "Education",

            personal: "Personal",

            other: "Other"

        };


        return names[category] || "Other";

    },


    deleteDocument(id) {

        const doc = WalletState.documents.find(
            item => item.id === id
        );


        if (!doc) return;


        const confirmed = confirm(
            `Delete "${doc.name}" from your wallet?`
        );


        if (!confirmed) return;


        WalletState.documents =
            WalletState.documents.filter(
                item => item.id !== id
            );


        Storage.set(
            WalletConfig.storage.documents,
            WalletState.documents
        );


        ActivityManager.add(
            "Document removed",
            `${doc.name} was removed.`,
            "fa-trash-can"
        );


        this.render();

        Dashboard.updateStatistics();


        WalletUI.toast(
            "Document removed successfully."
        );

    },


    showDocumentInfo(id) {

        const doc = WalletState.documents.find(
            item => item.id === id
        );


        if (!doc) return;


        alert(

            `Document: ${doc.name}\n` +

            `File: ${doc.fileName}\n` +

            `Category: ${this.getCategoryName(doc.category)}\n` +

            `Size: ${Utils.formatFileSize(doc.fileSize)}\n` +

            `Added: ${Utils.formatDate(new Date(doc.uploadedAt))}\n\n` +

            "Demo note: The original file is not stored by this frontend."

        );

    }

};


/* =========================================================
   14. DOCUMENT ACTION DELEGATION
========================================================= */

function initDocumentActions() {

    getElement("documentGrid")
        ?.addEventListener(
            "click",
            event => {

                const deleteButton = event.target.closest(
                    "[data-delete-document]"
                );


                const infoButton = event.target.closest(
                    "[data-document-info]"
                );


                if (deleteButton) {

                    DocumentManager.deleteDocument(
                        deleteButton.dataset.deleteDocument
                    );

                    return;

                }


                if (infoButton) {

                    DocumentManager.showDocumentInfo(
                        infoButton.dataset.documentInfo
                    );

                }

            }
        );

}


/* =========================================================
   15. CONNECTED ACCOUNTS
========================================================= */

const ConnectionManager = {


    init() {

        this.bindEvents();

        this.render();

    },


    bindEvents() {

        $$("[data-provider]").forEach(button => {

            button.addEventListener("click", () => {

                const provider = button.dataset.provider;

                this.connect(provider);

            });

        });

    },


    connect(provider) {

        if (!["linkedin", "github"].includes(provider)) {
            return;
        }


        /*
          Real OAuth authentication is not implemented.

          Never collect third-party passwords here.
        */


        WalletUI.toast(
            `A secure ${provider} OAuth backend is required.`,
            "info"
        );

    },


    render() {

        ["linkedin", "github"].forEach(provider => {

            const status = getElement(
                `${provider}Status`
            );


            const button = $(
                `[data-provider="${provider}"]`
            );


            const connected =
                WalletState.connections[provider];


            if (status) {

                status.textContent = connected
                    ? "Connected"
                    : "Not connected";

                status.classList.toggle(
                    "connected",
                    connected
                );

            }


            if (button) {

                button.textContent = connected
                    ? "Connected"
                    : "Connect Account";

                button.classList.toggle(
                    "connected",
                    connected
                );

            }

        });

    }

};


/* =========================================================
   16. AI CV GENERATOR - FRONTEND DEMO
========================================================= */

const CVManager = {


    init() {

        getElement("cvForm")
            ?.addEventListener(
                "submit",
                event => {

                    event.preventDefault();

                    this.generate();

                }
            );

    },


    generate() {

        const type = getElement("cvType").value;

        const language = getElement("cvLanguage").value;


        const profile = WalletState.profile;


        if (!profile.name) {

            WalletUI.toast(
                "Complete your profile before preparing a CV.",
                "warning"
            );

            Navigation.goTo("settings");

            return;

        }


        const result = getElement("cvResult");


        result.className = "feature-result show";


        result.innerHTML = `

            <strong>

                <i class="fa-solid fa-circle-info"></i>

                CV Preferences Saved

            </strong>


            <p style="margin-top:8px;">

                Your CV configuration is ready.

            </p>


            <p style="margin-top:6px;">

                Name: ${Utils.escapeHTML(profile.name)}

            </p>


            <p>

                CV Type: ${Utils.escapeHTML(type)}

            </p>


            <p>

                Language: ${Utils.escapeHTML(language)}

            </p>


            <p style="margin-top:10px;">

                Connect an AI service and PDF generation backend
                to create and download your actual CV.

            </p>

        `;


        ActivityManager.add(
            "CV preferences prepared",
            "Your CV generation preferences were selected.",
            "fa-file-pdf"
        );


        WalletUI.toast(
            "CV preferences prepared successfully."
        );

    }

};


/* =========================================================
   17. AI CAREER ASSISTANT - DEMO
========================================================= */

const CareerAssistant = {


    init() {

        getElement("careerChatForm")
            ?.addEventListener(
                "submit",
                event => {

                    event.preventDefault();

                    this.sendMessage();

                }
            );

    },


    sendMessage() {

        const input = getElement("careerQuestion");

        const chat = getElement("careerChat");


        if (!input || !chat) return;


        const question = input.value.trim();


        if (!question) return;


        this.addMessage(question, "user");


        input.value = "";


        /*
          This is a local demonstration.

          It does not call an AI model or send
          personal information to an external service.
        */


        setTimeout(() => {

            const response = this.getDemoResponse(question);

            this.addMessage(response, "assistant");

        }, 650);

    },


    addMessage(message, type) {

        const chat = getElement("careerChat");


        const element = document.createElement("div");

        element.className = `chat-message ${type}`;

        element.textContent = message;


        chat.appendChild(element);


        chat.scrollTo({

            top: chat.scrollHeight,

            behavior: "smooth"

        });

    },


    getDemoResponse(question) {

        const text = question.toLowerCase();


        if (
            text.includes("cv") ||
            text.includes("resume")
        ) {

            return "A strong CV should clearly present your education, technical skills, projects and achievements. Use the CV Generator to configure your preferred CV format. An AI-generated CV requires a connected AI backend.";

        }


        if (
            text.includes("interview")
        ) {

            return "Prepare by researching the organization, understanding the job requirements and practising common questions. Use real examples when explaining your experience.";

        }


        if (
            text.includes("skill") ||
            text.includes("learn")
        ) {

            return "Start with the skills required for your target career. Build practical projects, document your work and develop your communication skills.";

        }


        if (
            text.includes("job") ||
            text.includes("career")
        ) {

            return "Start by identifying your career interests, improving relevant skills and preparing a professional CV. Build a portfolio that demonstrates your practical abilities.";

        }


        if (
            text.includes("student") ||
            text.includes("graduate")
        ) {

            return "As a student or graduate, highlight your academic projects, technical skills, teamwork and learning achievements. Practical experience can also come from workshops and personal projects.";

        }


        return "Thank you for your question. This is a demonstration assistant with limited predefined responses. Connect an AI API through a secure backend to enable intelligent career guidance.";

    }

};


/* =========================================================
   18. APPLICATIONS AND PAYMENT TABLES
========================================================= */

const RecordsManager = {


    init() {

        this.renderEmptyTables();

    },


    renderEmptyTables() {

        const applicationsTable =
            getElement("applicationsTable");


        const paymentsTable =
            getElement("paymentsTable");


        if (
            applicationsTable &&
            !applicationsTable.children.length
        ) {

            applicationsTable.innerHTML = `

                <tr>

                    <td colspan="5" class="table-empty">

                        No applications available.

                    </td>

                </tr>

            `;

        }


        if (
            paymentsTable &&
            !paymentsTable.children.length
        ) {

            paymentsTable.innerHTML = `

                <tr>

                    <td colspan="5" class="table-empty">

                        No payment records available.

                    </td>

                </tr>

            `;

        }

    }

};


/* =========================================================
   19. GLOBAL SEARCH
========================================================= */

const SearchManager = {


    init() {

        const input = getElement("walletSearch");

        if (!input) return;


        input.addEventListener(
            "input",
            () => {

                WalletState.searchQuery =
                    input.value.trim().toLowerCase();


                if (WalletState.searchQuery) {

                    Navigation.goTo("documents");

                    const documentSearch =
                        getElement("documentSearch");


                    if (documentSearch) {

                        documentSearch.value =
                            WalletState.searchQuery;

                        DocumentManager.render();

                    }

                } else {

                    DocumentManager.render();

                }

            }
        );


        document.addEventListener(
            "keydown",
            event => {

                if (
                    (event.ctrlKey || event.metaKey) &&
                    event.key.toLowerCase() === "k"
                ) {

                    event.preventDefault();

                    input.focus();

                }


                if (
                    event.key === "Escape" &&
                    WalletState.sidebarOpen
                ) {

                    Navigation.closeSidebar();

                }

            }
        );

    }

};


/* =========================================================
   20. NOTIFICATION BUTTON
========================================================= */

function initNotificationButton() {

    getElement("notificationButton")
        ?.addEventListener(
            "click",
            () => {

                Navigation.goTo("notifications");

            }
        );

}


/* =========================================================
   21. LOGOUT INTERFACE
========================================================= */

function initLogout() {

    const button = getElement("logoutButton");

    if (!button) return;


    button.addEventListener("click", () => {

        const confirmed = confirm(
            "Are you sure you want to sign out?"
        );


        if (!confirmed) return;


        /*
          Real logout must be handled by the
          authentication backend.

          Do not clear user data or pretend
          that an authenticated session ended.
        */


        WalletUI.toast(
            "Connect your authentication backend to complete logout.",
            "info"
        );

    });

}


/* =========================================================
   22. KEYBOARD AND GLOBAL EVENTS
========================================================= */

function initGlobalEvents() {


    window.addEventListener("popstate", () => {

        Navigation.bindOpenPageFromURL();

    });


    window.addEventListener("resize", () => {

        if (window.innerWidth > 900) {

            Navigation.closeSidebar();

        }

    });


    document.addEventListener("keydown", event => {

        if (event.key === "Escape") {

            const modal = getElement("uploadModal");

            if (modal?.classList.contains("show")) {

                DocumentManager.closeUploadModal();

            }

        }

    });

}


/* =========================================================
   23. APPLICATION INITIALIZATION
========================================================= */

function initializeWallet() {


    console.log(
        "%c HARI MAGA DIGITAL WALLET ",
        "background:#092b55;color:#38bdf8;padding:8px 14px;font-weight:bold;border-radius:5px;"
    );


    // Load saved frontend data.

    loadWalletData();


    // Theme.

    ThemeManager.init();


    // User profile.

    ProfileManager.init();


    // Page navigation.

    Navigation.init();

    Navigation.initMobileNavigation();

    Navigation.bindOpenPageFromURL();


    // Dashboard.

    Dashboard.init();


    // Activity.

    ActivityManager.render();


    // Documents.

    DocumentManager.init();

    initDocumentActions();


    // Connected accounts.

    ConnectionManager.init();


    // CV generator.

    CVManager.init();


    // Career assistant.

    CareerAssistant.init();


    // Application and payment records.

    RecordsManager.init();


    // Search.

    SearchManager.init();


    // Notifications.

    initNotificationButton();


    // Logout interface.

    initLogout();


    // Global events.

    initGlobalEvents();


    // Initial statistics.

    Dashboard.updateStatistics();


    console.log(
        "Hari Maga Digital Wallet initialized successfully."
    );

}


/* =========================================================
   24. START APPLICATION
========================================================= */

if (document.readyState === "loading") {

    document.addEventListener(
        "DOMContentLoaded",
        initializeWallet
    );

} else {

    initializeWallet();

}
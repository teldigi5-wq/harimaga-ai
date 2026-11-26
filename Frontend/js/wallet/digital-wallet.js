/* =====================================================
   HARI MAGA - DIGITAL WALLET
   DEMO VERSION - NO LOGIN REQUIRED
===================================================== */


/* =====================================================
   1. GLOBAL STATE
===================================================== */

const walletState = {

    user: JSON.parse(
        localStorage.getItem("hariMagaProfile") || "null"
    ) || {
        name: "Guest User",
        email: "",
        phone: "",
        nic: "",
        date_of_birth: "",
        address: ""
    },

    documents: [],

    applications: [],

    certificates: [],

    payments: [],

    activities: [],

    connections: [],

    currentPage: "overview"

};


/* =====================================================
   2. DOM HELPERS
===================================================== */

const $ = (selector, parent = document) =>
    parent.querySelector(selector);

const $$ = (selector, parent = document) =>
    [...parent.querySelectorAll(selector)];


function setText(id, value) {

    const element = document.getElementById(id);

    if (element) {
        element.textContent = value ?? "Not provided";
    }

}


function escapeHTML(value) {

    return String(value ?? "").replace(/[&<>"']/g, char => {

        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[char];

    });

}


/* =====================================================
   3. TOAST NOTIFICATIONS
===================================================== */

function showToast(message, type = "success") {

    const container = $("#toastContainer");

    if (!container) return;

    const toast = document.createElement("div");

    toast.className = `toast ${type}`;

    const icon = document.createElement("i");

    icon.className = type === "error"
        ? "fa-solid fa-circle-exclamation"
        : "fa-solid fa-circle-check";

    const text = document.createElement("span");

    text.textContent = message;

    toast.append(icon, text);

    container.appendChild(toast);

    setTimeout(() => {

        toast.style.opacity = "0";

        setTimeout(() => toast.remove(), 300);

    }, 3500);

}


/* =====================================================
   4. DATE
===================================================== */

function displayCurrentDate() {

    const element = $("#currentDate");

    if (!element) return;

    element.textContent = new Date().toLocaleDateString(
        "en-GB",
        {
            weekday: "short",
            day: "2-digit",
            month: "short",
            year: "numeric"
        }
    );

}


/* =====================================================
   5. USER INFORMATION
===================================================== */

function updateUserInformation() {

    const user = walletState.user;

    const name = user.name || "Guest User";

    const email = user.email || "Not provided";

    setText("welcomeUserName", name.split(" ")[0]);

    setText("sidebarUserName", name);

    setText("topbarUserName", name);

    setText("identityName", name);

    setText("identityEmail", email);

    setText("identityFullName", name);

    setText("identityEmailField", email);

    setText("identityPhone", user.phone);

    setText("identityNic", user.nic);

    setText(
        "identityDob",
        formatDate(user.date_of_birth)
    );

    setText("identityAddress", user.address);

    setText("identityCreated", "Demo Account");

    const initials = name
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map(part => part[0].toUpperCase())
        .join("");

    ["sidebarAvatar", "topbarAvatar", "identityAvatar"]
        .forEach(id => {

            const element = document.getElementById(id);

            if (element) {
                element.textContent = initials || "G";
            }

        });

    const profileName = $("#profileName");

    if (profileName) {
        profileName.value = user.name || "";
    }

    const profilePhone = $("#profilePhone");

    if (profilePhone) {
        profilePhone.value = user.phone || "";
    }

    const profileDob = $("#profileDob");

    if (profileDob) {
        profileDob.value = user.date_of_birth || "";
    }

    const profileNic = $("#profileNic");

    if (profileNic) {
        profileNic.value = user.nic || "";
    }

    const profileAddress = $("#profileAddress");

    if (profileAddress) {
        profileAddress.value = user.address || "";
    }

}


/* =====================================================
   6. DATE FORMAT
===================================================== */

function formatDate(value) {

    if (!value) return "Not available";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return date.toLocaleDateString("en-GB", {

        day: "2-digit",
        month: "short",
        year: "numeric"

    });

}


/* =====================================================
   7. WALLET STATISTICS
===================================================== */

function renderStatistics() {

    setText(
        "statDocuments",
        walletState.documents.length
    );

    setText(
        "statApplications",
        walletState.applications.length
    );

    setText(
        "statCertificates",
        walletState.certificates.length
    );

    setText(
        "statConnections",
        walletState.connections.length
    );

    setText(
        "documentNavCount",
        walletState.documents.length
    );

    setText(
        "applicationTotal",
        walletState.applications.length
    );

    setText("applicationPending", 0);

    setText("applicationCompleted", 0);

}


/* =====================================================
   8. PROFILE COMPLETION
===================================================== */

function updateProfileCompletion() {

    const user = walletState.user;

    const fields = [

        user.name,
        user.email,
        user.phone,
        user.nic,
        user.date_of_birth,
        user.address

    ];

    const completed = fields.filter(Boolean).length;

    const percentage = Math.round(
        completed / fields.length * 100
    );

    setText(
        "completionPercentage",
        `${percentage}%`
    );

    const circle = $("#completionCircle");

    if (circle) {

        circle.style.setProperty(
            "--progress",
            `${percentage * 3.6}deg`
        );

    }

}


/* =====================================================
   9. DOCUMENT RENDERING
===================================================== */

function renderDocuments() {

    const grid = $("#documentGrid");

    if (!grid) return;

    if (walletState.documents.length === 0) {

        grid.innerHTML = `

            <div class="empty-state">

                <span>
                    <i class="fa-solid fa-folder-open"></i>
                </span>

                <h3>No documents available</h3>

                <p>
                    Upload your documents to manage them here.
                </p>

            </div>

        `;

        return;

    }

    grid.innerHTML = walletState.documents.map(doc => {

        const name = escapeHTML(doc.name);

        const category = escapeHTML(doc.category);

        const icon = doc.type === "application/pdf"
            ? "fa-file-pdf"
            : "fa-file-image";

        return `

            <article class="document-card"
                data-category="${category}"
                data-name="${name.toLowerCase()}">

                <div class="document-card-top">

                    <span class="document-file-icon">

                        <i class="fa-solid ${icon}"></i>

                    </span>

                    <span class="status-pill completed">
                        Available
                    </span>

                </div>

                <h3>${name}</h3>

                <p>
                    ${category} · ${formatDate(doc.date)}
                </p>

                <div class="document-card-actions">

                    <button type="button"
                        data-view-document="${doc.id}">

                        <i class="fa-solid fa-eye"></i>
                        View

                    </button>

                    <button type="button"
                        data-delete-document="${doc.id}"
                        class="delete-document">

                        <i class="fa-solid fa-trash"></i>
                        Delete

                    </button>

                </div>

            </article>

        `;

    }).join("");

}


/* =====================================================
   10. DOCUMENT SEARCH
===================================================== */

function filterDocuments() {

    const search = (
        $("#documentSearch")?.value || ""
    ).toLowerCase();

    const category =
        $("#documentCategoryFilter")?.value || "all";

    $$(".document-card").forEach(card => {

        const matchesName =
            card.dataset.name.includes(search);

        const matchesCategory =
            category === "all" ||
            card.dataset.category === category;

        card.style.display =
            matchesName && matchesCategory
                ? ""
                : "none";

    });

}


$("#documentSearch")?.addEventListener(
    "input",
    filterDocuments
);

$("#documentCategoryFilter")?.addEventListener(
    "change",
    filterDocuments
);


/* =====================================================
   11. DOCUMENT UPLOAD MODAL
===================================================== */

const uploadModal = $("#uploadModal");

$("#uploadDocumentButton")?.addEventListener("click", () => {

    uploadModal?.classList.add("show");

});


$$("[data-close-modal]").forEach(button => {

    button.addEventListener("click", () => {

        uploadModal?.classList.remove("show");

    });

});


uploadModal?.addEventListener("click", event => {

    if (event.target === uploadModal) {

        uploadModal.classList.remove("show");

    }

});


/* =====================================================
   12. DOCUMENT FILE SELECTION
===================================================== */

$("#documentFile")?.addEventListener("change", event => {

    const file = event.target.files[0];

    if (!file) return;

    setText("selectedFileName", file.name);

});


/* =====================================================
   13. DOCUMENT UPLOAD
===================================================== */

$("#uploadForm")?.addEventListener("submit", event => {

    event.preventDefault();

    const name = $("#documentName").value.trim();

    const category = $("#documentCategory").value;

    const file = $("#documentFile").files[0];

    if (!file) {

        showToast("Please select a document.", "error");

        return;

    }

    const allowedTypes = [

        "application/pdf",
        "image/jpeg",
        "image/png"

    ];

    if (!allowedTypes.includes(file.type)) {

        showToast(
            "Only PDF, JPG and PNG files are allowed.",
            "error"
        );

        return;

    }

    if (file.size > 5 * 1024 * 1024) {

        showToast(
            "File size must be below 5 MB.",
            "error"
        );

        return;

    }

    const documentData = {

        id: Date.now().toString(),

        name,

        category,

        type: file.type,

        date: new Date().toISOString(),

        file,

        url: URL.createObjectURL(file)

    };

    walletState.documents.push(documentData);

    renderDocuments();

    renderStatistics();

    showToast("Document added successfully.");

    $("#uploadForm").reset();

    setText("selectedFileName", "");

    uploadModal.classList.remove("show");

});


/* =====================================================
   14. DOCUMENT VIEW / DELETE
===================================================== */

document.addEventListener("click", event => {

    const viewButton = event.target.closest(
        "[data-view-document]"
    );

    const deleteButton = event.target.closest(
        "[data-delete-document]"
    );


    if (viewButton) {

        const id = viewButton.dataset.viewDocument;

        const doc = walletState.documents.find(
            item => item.id === id
        );

        if (doc && doc.url) {

            window.open(
                doc.url,
                "_blank",
                "noopener,noreferrer"
            );

        }

    }


    if (deleteButton) {

        const id = deleteButton.dataset.deleteDocument;

        const confirmed = confirm(
            "Are you sure you want to delete this document?"
        );

        if (!confirmed) return;

        const doc = walletState.documents.find(
            item => item.id === id
        );

        if (doc?.url) {
            URL.revokeObjectURL(doc.url);
        }

        walletState.documents =
            walletState.documents.filter(
                item => item.id !== id
            );

        renderDocuments();

        renderStatistics();

        showToast("Document deleted successfully.");

    }

});


/* =====================================================
   15. PROFILE UPDATE
===================================================== */

$("#profileForm")?.addEventListener("submit", event => {

    event.preventDefault();

    walletState.user = {

        ...walletState.user,

        name: $("#profileName").value.trim(),

        phone: $("#profilePhone").value.trim(),

        date_of_birth: $("#profileDob").value,

        nic: $("#profileNic").value.trim(),

        address: $("#profileAddress").value.trim()

    };

    localStorage.setItem(
        "hariMagaProfile",
        JSON.stringify(walletState.user)
    );

    updateUserInformation();

    updateProfileCompletion();

    showToast("Profile updated successfully.");

});


/* =====================================================
   16. CONNECTED ACCOUNTS
===================================================== */

$$("[data-provider]").forEach(button => {

    button.addEventListener("click", () => {

        showToast(
            "Account integration will be available in a future release."
        );

    });

});


/* =====================================================
   17. APPLICATIONS
===================================================== */

function renderApplications() {

    const table = $("#applicationsTable");

    if (!table) return;

    table.innerHTML = `

        <tr>

            <td colspan="5" class="table-empty">

                No applications available.

            </td>

        </tr>

    `;

}


/* =====================================================
   18. PAYMENTS
===================================================== */

function renderPayments() {

    const table = $("#paymentsTable");

    if (!table) return;

    table.innerHTML = `

        <tr>

            <td colspan="5" class="table-empty">

                No payment records available.

            </td>

        </tr>

    `;

}


/* =====================================================
   19. RECENT ACTIVITIES
===================================================== */

function renderActivities() {

    const container = $("#recentActivity");

    if (!container) return;

    container.innerHTML = `

        <div class="empty-state compact">

            <span>
                <i class="fa-regular fa-clock"></i>
            </span>

            <p>No recent activity yet.</p>

        </div>

    `;

}


/* =====================================================
   20. NAVIGATION
===================================================== */

function showPage(pageName) {

    const target = document.getElementById(
        `page-${pageName}`
    );

    if (!target) return;

    $$(".wallet-page").forEach(page => {

        page.classList.remove("active");

    });

    target.classList.add("active");

    $$(".sidebar-link").forEach(button => {

        button.classList.toggle(
            "active",
            button.dataset.page === pageName
        );

    });

    const activeButton = $(
        `.sidebar-link[data-page="${pageName}"]`
    );

    setText(
        "breadcrumbCurrent",
        activeButton?.querySelector("span")?.textContent ||
        "Overview"
    );

    walletState.currentPage = pageName;

    closeSidebar();

    window.scrollTo({

        top: 0,

        behavior: "smooth"

    });

}


$$("[data-page]").forEach(button => {

    button.addEventListener("click", () => {

        showPage(button.dataset.page);

    });

});


$$("[data-open-page]").forEach(button => {

    button.addEventListener("click", () => {

        showPage(button.dataset.openPage);

    });

});


/* =====================================================
   21. MOBILE SIDEBAR
===================================================== */

const sidebar = $("#walletSidebar");

const overlay = $("#sidebarOverlay");


function openSidebar() {

    sidebar?.classList.add("open");

    overlay?.classList.add("show");

}


function closeSidebar() {

    sidebar?.classList.remove("open");

    overlay?.classList.remove("show");

}


$("#mobileMenuButton")?.addEventListener(
    "click",
    openSidebar
);

$("#sidebarClose")?.addEventListener(
    "click",
    closeSidebar
);

overlay?.addEventListener(
    "click",
    closeSidebar
);


/* =====================================================
   22. DARK MODE
===================================================== */

const savedTheme = localStorage.getItem(
    "hariMagaWalletTheme"
);


function updateThemeIcon() {

    const button = $("#walletThemeToggle");

    if (!button) return;

    const isDark = document.body.classList.contains(
        "dark-wallet"
    );

    button.innerHTML = isDark
        ? '<i class="fa-solid fa-sun"></i>'
        : '<i class="fa-regular fa-moon"></i>';

}


if (savedTheme === "dark") {

    document.body.classList.add("dark-wallet");

}

updateThemeIcon();


$("#walletThemeToggle")?.addEventListener("click", () => {

    document.body.classList.toggle("dark-wallet");

    const isDark = document.body.classList.contains(
        "dark-wallet"
    );

    localStorage.setItem(
        "hariMagaWalletTheme",
        isDark ? "dark" : "light"
    );

    updateThemeIcon();

});


/* =====================================================
   23. AI CV GENERATOR
===================================================== */

$("#cvForm")?.addEventListener("submit", event => {

    event.preventDefault();

    showToast(
        "AI CV generation will be available in a future release."
    );

});


/* =====================================================
   24. AI CAREER ASSISTANT
===================================================== */

$("#careerChatForm")?.addEventListener("submit", event => {

    event.preventDefault();

    const input = $("#careerQuestion");

    const question = input.value.trim();

    if (!question) return;

    const chat = $("#careerChat");

    const message = document.createElement("div");

    message.className = "chat-message user";

    message.textContent = question;

    chat.appendChild(message);

    input.value = "";

    const reply = document.createElement("div");

    reply.className = "chat-message assistant";

    reply.textContent =
        "AI Career Assistant integration will be available in a future release.";

    chat.appendChild(reply);

    chat.scrollTop = chat.scrollHeight;

});


/* =====================================================
   25. WALLET SEARCH SHORTCUT
===================================================== */

document.addEventListener("keydown", event => {

    if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k"
    ) {

        event.preventDefault();

        $("#walletSearch")?.focus();

    }

    if (event.key === "Escape") {

        closeSidebar();

        uploadModal?.classList.remove("show");

    }

});


/* =====================================================
   26. SIGN OUT BUTTON
===================================================== */

$("#logoutButton")?.addEventListener("click", () => {

    const confirmed = confirm(
        "Are you sure you want to return to the home page?"
    );

    if (!confirmed) return;

    window.location.href = "../home.html";

});


/* =====================================================
   27. INITIALIZE DIGITAL WALLET
===================================================== */

function initializeWallet() {

    displayCurrentDate();

    updateUserInformation();

    renderStatistics();

    renderDocuments();

    renderApplications();

    renderPayments();

    renderActivities();

    updateProfileCompletion();

    showPage("overview");

}


/* =====================================================
   28. APPLICATION START
===================================================== */

document.addEventListener("DOMContentLoaded", () => {

    initializeWallet();

    console.log(
        "Hari Maga Digital Wallet initialized successfully."
    );

});
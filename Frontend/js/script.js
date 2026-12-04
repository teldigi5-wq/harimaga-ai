// ========================================
// HEADER SCROLL REVEAL
// ========================================

document.addEventListener("DOMContentLoaded", () => {

    const header = document.getElementById("mainHeader");
    const hero = document.querySelector(".hero");

    if (!header || !hero) return;

    function handleHeaderScroll() {

        const heroBottom = hero.getBoundingClientRect().bottom;

        if (heroBottom <= 100) {

            header.classList.add("show-header");

        } else {

            header.classList.remove("show-header");

        }

    }

    window.addEventListener("scroll", handleHeaderScroll);

    handleHeaderScroll();

});

/* ==========================================
   MOBILE NAVIGATION - SAFE VERSION
========================================== */

document.addEventListener("DOMContentLoaded", () => {

    const menuToggle = document.getElementById("menuToggle");
    const navMenu = document.getElementById("navMenu");

    if (!menuToggle || !navMenu) {
        return;
    }

    const menuIcon = menuToggle.querySelector("i");

    function closeMobileMenu() {

        navMenu.classList.remove("show");

        menuToggle.setAttribute("aria-expanded", "false");

        if (menuIcon) {
            menuIcon.classList.remove("fa-xmark");
            menuIcon.classList.add("fa-bars");
        }

    }

    function toggleMobileMenu() {

        const isOpen = navMenu.classList.toggle("show");

        menuToggle.setAttribute(
            "aria-expanded",
            String(isOpen)
        );

        if (menuIcon) {

            menuIcon.classList.toggle("fa-bars", !isOpen);

            menuIcon.classList.toggle("fa-xmark", isOpen);

        }

    }

    menuToggle.addEventListener("click", toggleMobileMenu);

    navMenu.querySelectorAll("a").forEach(link => {

        link.addEventListener("click", closeMobileMenu);

    });

    // Close menu when clicking outside

    document.addEventListener("click", event => {

        if (
            !navMenu.contains(event.target) &&
            !menuToggle.contains(event.target)
        ) {
            closeMobileMenu();
        }

    });

    // Close menu when switching to desktop width

    window.addEventListener("resize", () => {

        if (window.innerWidth > 850) {
            closeMobileMenu();
        }

    });

        /* =================================
           SEARCH SYSTEM
        ================================= */

        const searchForm = document.getElementById("searchForm");

        const searchInput = document.getElementById("serviceSearch");

        const searchResults = document.getElementById("searchResults");

        const resultsContainer = document.getElementById("resultsContainer");


        searchForm.addEventListener("submit", function (event) {

            event.preventDefault();

            const query = searchInput.value.trim().toLowerCase();

            if (!query) return;

            const items = document.querySelectorAll(".search-item");

            resultsContainer.replaceChildren();

            let count = 0;

            items.forEach(item => {

                const title = item.innerText.toLowerCase();

                const keywords = (
                    item.dataset.search || ""
                ).toLowerCase();

                if (
                    title.includes(query) ||
                    keywords.includes(query)
                ) {

                    const result = document.createElement("a");

                    const target = item.id;
                    if (!/^service-[a-z-]+$/.test(target)) return;
                    result.href = "#" + target;

                    result.className = "search-result-item";

                    result.style.display = "block";

                    result.textContent = item.innerText.trim();

                    resultsContainer.appendChild(result);

                    count++;

                }

            });


            if (count === 0) {

                resultsContainer.textContent =
                    "No matching services or institutions found. Please try another search.";

            }


            searchResults.classList.add("show");

            searchResults.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

        });


        /* =================================
           LANGUAGE SWITCHER
        ================================= */

        const translations = {

            en: {

                home: "Home",

                services: "Services",

                institutions: "Institutions",

                applications: "Applications",

                information: "Information",

                news: "News & Updates",

                support: "Help & Support",

                login: "Sign In",

                heroTitle: 'Discover Government Services. Find Your Right Path.',

                heroDescription: "Access Sri Lankan government services, official information, institutions and digital resources through one convenient platform.",

                searchPlaceholder: "Search government services, institutions or information...",

                search: "Search",

                popular: "Popular:",

                quickServices: "Government Services",

                quickInstitutions: "Government Institutions",

                quickApplications: "Applications & Forms",

                quickSupport: "Citizen Support",

                popularServices: "Popular Government Services",

                browseCategories: "Browse Services by Category",

                institutionsTitle: "Government Institutions",

                applicationTitle: "Government Applications & Forms",

                informationTitle: "Government Information",

                newsTitle: "News & Announcements",

                aiTitle: "Need Help Finding the Right Government Service?"

            },


            si: {

                home: "මුල් පිටුව",

                services: "සේවා",

                institutions: "ආයතන",

                applications: "අයදුම්පත්",

                information: "තොරතුරු",

                news: "පුවත් සහ නිවේදන",

                support: "සහාය",

                login: "පිවිසෙන්න",

                heroTitle: "රාජ්‍ය සේවා සොයන්න. ඔබේ නිවැරදි මඟ සොයාගන්න.",

                heroDescription: "ශ්‍රී ලංකාවේ රාජ්‍ය සේවා, නිල තොරතුරු, ආයතන සහ ඩිජිටල් සම්පත් එකම ස්ථානයකින් පහසුවෙන් ලබාගන්න.",

                searchPlaceholder: "රාජ්‍ය සේවා, ආයතන හෝ තොරතුරු සොයන්න...",

                search: "සොයන්න",

                popular: "ජනප්‍රිය:",

                quickServices: "රාජ්‍ය සේවා",

                quickInstitutions: "රාජ්‍ය ආයතන",

                quickApplications: "අයදුම්පත් සහ පෝරම",

                quickSupport: "පුරවැසි සහාය",

                popularServices: "ජනප්‍රිය රාජ්‍ය සේවා",

                browseCategories: "කාණ්ඩ අනුව සේවා සොයන්න",

                institutionsTitle: "රාජ්‍ය ආයතන",

                applicationTitle: "රාජ්‍ය අයදුම්පත් සහ පෝරම",

                informationTitle: "රාජ්‍ය තොරතුරු",

                newsTitle: "පුවත් සහ නිවේදන",

                aiTitle: "ඔබට නිවැරදි රාජ්‍ය සේවාව සොයාගැනීමට සහාය අවශ්‍යද?"

            },


            ta: {

                home: "முகப்பு",

                services: "சேவைகள்",

                institutions: "நிறுவனங்கள்",

                applications: "விண்ணப்பங்கள்",

                information: "தகவல்கள்",

                news: "செய்திகள் மற்றும் அறிவிப்புகள்",

                support: "உதவி மற்றும் ஆதரவு",

                login: "உள்நுழைக",

                heroTitle: "அரசாங்க சேவைகளைக் கண்டறியுங்கள். சரியான வழியைக் கண்டறியுங்கள்.",

                heroDescription: "இலங்கை அரசாங்க சேவைகள், அதிகாரப்பூர்வ தகவல்கள் மற்றும் நிறுவனங்களை ஒரே தளத்தில் அணுகுங்கள்.",

                searchPlaceholder: "அரசாங்க சேவைகள் அல்லது நிறுவனங்களைத் தேடுங்கள்...",

                search: "தேடு",

                popular: "பிரபலமானவை:",

                quickServices: "அரசாங்க சேவைகள்",

                quickInstitutions: "அரசாங்க நிறுவனங்கள்",

                quickApplications: "விண்ணப்பங்கள் மற்றும் படிவங்கள்",

                quickSupport: "குடிமக்கள் ஆதரவு",

                popularServices: "பிரபலமான அரசாங்க சேவைகள்",

                browseCategories: "வகைகளின்படி சேவைகளைத் தேடுங்கள்",

                institutionsTitle: "அரசாங்க நிறுவனங்கள்",

                applicationTitle: "அரசாங்க விண்ணப்பங்கள் மற்றும் படிவங்கள்",

                informationTitle: "அரசாங்க தகவல்கள்",

                newsTitle: "செய்திகள் மற்றும் அறிவிப்புகள்",

                aiTitle: "சரியான அரசாங்க சேவையைக் கண்டறிய உதவி தேவையா?"

            }

        };


        const languageSelect = document.getElementById("languageSelect");


        languageSelect.addEventListener("change", function () {

            const language = this.value;

            const selectedTranslations = translations[language];


            // Update HTML language

            document.documentElement.lang = language;


            // Update text direction

            document.documentElement.dir = "ltr";


            // Update translated elements

            document.querySelectorAll("[data-i18n]").forEach(element => {

                const key = element.dataset.i18n;

                if (selectedTranslations[key]) {

                    element.textContent = selectedTranslations[key];

                }

            });


            // Update placeholders

            document.querySelectorAll("[data-i18n-placeholder]").forEach(element => {

                const key = element.dataset.i18nPlaceholder;

                if (selectedTranslations[key]) {

                    element.placeholder = selectedTranslations[key];

                }

            });

        });


        /* =================================
           NOTIFICATION
        ================================= */

        function showMessage(message) {

            alert(message);

        }


        /* =================================
           ACTIVE NAVIGATION
        ================================= */

        const navigationLinks = document.querySelectorAll(".nav-menu a");

        navigationLinks.forEach(link => {

            link.addEventListener("click", function () {

                navigationLinks.forEach(nav => {

                    nav.classList.remove("active");

                });

                this.classList.add("active");

            });

        });

        /* =================================
           DARK / LIGHT MODE TOGGLE
        ================================= */

        const themeToggle = document.getElementById("themeToggle");

if (themeToggle) {

    const themeIcon = themeToggle.querySelector("i");

    const savedTheme = localStorage.getItem("hariMagaTheme");

    if (savedTheme === "dark") {

        document.body.classList.add("dark-mode");

        if (themeIcon) {
            themeIcon.classList.replace("fa-sun", "fa-moon");
        }

    }

    themeToggle.addEventListener("click", () => {

        document.body.classList.toggle("dark-mode");

        const isDark = document.body.classList.contains("dark-mode");

        if (themeIcon) {

            themeIcon.classList.toggle("fa-moon", isDark);

            themeIcon.classList.toggle("fa-sun", !isDark);

        }

        localStorage.setItem(
            "hariMagaTheme",
            isDark ? "dark" : "light"
        );

    });

}

// ========================================
// HARI MAGA - AI VOICE ASSISTANT
// ========================================

const micButton = document.getElementById("micButton");

const voiceStatus = document.getElementById("voiceStatus");

const aiResponse = document.getElementById("aiResponse");

const voiceLanguage = document.getElementById("voiceLanguage");

const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

let recognition;
let isListening = false;


// ========================================
// LANGUAGE SETTINGS
// ========================================

function getLanguage() {
    return voiceLanguage.value;
}


// ========================================
// AI RESPONSE
// ========================================

function showResponse(message) {

    if (!aiResponse) return;
    const icon = document.createElement("i");
    icon.className = "fa-solid fa-sparkles";
    icon.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.textContent = String(message);
    aiResponse.replaceChildren(icon, label);

}


// ========================================
// TEXT TO SPEECH
// ========================================

function speakResponse(message) {

    if (!("speechSynthesis" in window)) {
        voiceStatus.textContent =
            "Voice output is not supported in this browser.";
        return;
    }

    window.speechSynthesis.cancel();

    const speech = new SpeechSynthesisUtterance(message);

    speech.lang = getLanguage();

    speech.rate = 0.95;

    speech.pitch = 1;

    speech.onstart = () => {

        voiceStatus.textContent = "Hari AI is speaking...";

    };

    speech.onend = () => {

        voiceStatus.textContent = "Tap to speak with Hari AI";

    };

    window.speechSynthesis.speak(speech);

}


// ========================================
// DEMO AI LOGIC
// ========================================

function getAIResponse(question) {

    const text = question.toLowerCase();

    if (
        text.includes("passport") ||
        text.includes("ගමන් බලපත්‍ර") ||
        text.includes("பாஸ்போர்ட்")
    ) {

        return {
            en: "I can guide you through the Sri Lankan passport application process. You can explore passport services to check requirements, application steps and payments.",
            si: "ඔබට ශ්‍රී ලංකා ගමන් බලපත්‍රයක් ලබාගැනීමට අවශ්‍ය නම්, මම ඒ සඳහා අවශ්‍ය ලේඛන, අයදුම් කිරීමේ පියවර සහ ගෙවීම් පිළිබඳව මඟ පෙන්වන්නම්.",
            ta: "இலங்கை கடவுச்சீட்டிற்கு விண்ணப்பிக்கும் முறையில் நான் உங்களுக்கு வழிகாட்ட முடியும்."
        };

    }

    if (
        text.includes("birth certificate") ||
        text.includes("උප්පැන්න") ||
        text.includes("பிறப்புச் சான்றிதழ்")
    ) {

        return {
            en: "I can help you understand how to obtain a birth certificate. Let me guide you through the required documents and application process.",
            si: "උප්පැන්න සහතිකයක් ලබාගන්නා ආකාරය පිළිබඳව මට ඔබට මඟ පෙන්විය හැකියි.",
            ta: "பிறப்புச் சான்றிதழைப் பெறுவதற்கான நடைமுறையில் நான் உதவ முடியும்."
        };

    }

    if (
        text.includes("driving licence") ||
        text.includes("driving license") ||
        text.includes("රියදුරු බලපත්‍ර") ||
        text.includes("ஓட்டுநர் உரிமம்")
    ) {

        return {
            en: "I can help you find information about driving licence services, required documents and application procedures.",
            si: "රියදුරු බලපත්‍රය ලබාගැනීම සහ අලුත් කිරීම පිළිබඳ තොරතුරු සොයාගැනීමට මට ඔබට උදව් කළ හැකියි.",
            ta: "ஓட்டுநர் உரிமம் தொடர்பான சேவைகள் மற்றும் விண்ணப்ப நடைமுறைகள் பற்றி உதவ முடியும்."
        };

    }

    return {
        en: "Thank you for contacting Hari Maga. I can help you explore Sri Lankan government services and guide you through their application processes.",
        si: "හරි මඟ වෙත පැමිණීම ගැන ස්තුතියි. ශ්‍රී ලංකාවේ රජයේ සේවාවන් සහ ඒවා සඳහා අයදුම් කරන ආකාරය පිළිබඳව මට ඔබට උදව් කළ හැකියි.",
        ta: "ஹரி மாகாவை தொடர்புகொண்டதற்கு நன்றி. இலங்கை அரசாங்க சேவைகள் தொடர்பாக நான் உங்களுக்கு வழிகாட்ட முடியும்."
    };

}


// ========================================
// PROCESS USER QUESTION
// ========================================

function processQuestion(question) {

    showResponse("Let me help you with that...");

    voiceStatus.textContent = "Processing your question...";

    const response = getAIResponse(question);

    let answer;

    if (getLanguage() === "si-LK") {

        answer = response.si;

    } else if (getLanguage() === "ta-IN") {

        answer = response.ta;

    } else {

        answer = response.en;

    }

    showResponse(answer);

    speakResponse(answer);

}

// ========================================
// SUGGESTION BUTTONS
// ========================================

document.querySelectorAll(".suggestion-btn")
.forEach(button => {

    button.addEventListener("click", () => {

        const question = button.dataset.question;

        processQuestion(question);

    });

});


// ========================================
// SEARCH BUTTON
// ========================================

const searchButton = document.getElementById("searchButton");

const heroSearch = document.getElementById("heroSearch");

if (searchButton && heroSearch) {

    searchButton.addEventListener("click", () => {

        const query = heroSearch.value.trim();

        if (query) {

            window.location.href =
                "services.html?search=" +
                encodeURIComponent(query);

        }

    });

}

/* =====================================================
   HARI MAGA - THREE DOTS DROPDOWN FUNCTIONALITY
===================================================== */

document.addEventListener("DOMContentLoaded", function () {

    const menuToggle = document.getElementById("moreMenuToggle");

    const menuPanel = document.getElementById("moreMenu");

    const menuWrapper = document.querySelector(".more-menu-wrapper");


    if (!menuToggle || !menuPanel || !menuWrapper) {
        return;
    }


    // OPEN MENU

    function openMenu() {

        menuPanel.hidden = false;

        menuPanel.classList.remove("is-open");

        // Restart animation
        void menuPanel.offsetWidth;

        menuPanel.classList.add("is-open");

        menuToggle.setAttribute("aria-expanded", "true");

    }


    // CLOSE MENU

    function closeMenu() {

        menuPanel.classList.remove("is-open");

        menuPanel.hidden = true;

        menuToggle.setAttribute("aria-expanded", "false");

    }


    // TOGGLE MENU

    menuToggle.addEventListener("click", function (event) {

        event.stopPropagation();

        if (menuPanel.hidden) {

            openMenu();

        } else {

            closeMenu();

        }

    });


    // CLOSE WHEN CLICKING OUTSIDE

    document.addEventListener("click", function (event) {

        if (!menuWrapper.contains(event.target)) {

            closeMenu();

        }

    });


    // CLOSE WITH ESCAPE KEY

    document.addEventListener("keydown", function (event) {

        if (event.key === "Escape") {

            closeMenu();

            menuToggle.focus();

        }

    });


    // MENU ITEM ACTIONS

    menuPanel.addEventListener("click", function (event) {

        const actionButton = event.target.closest("[data-menu-action]");

        if (!actionButton) {
            return;
        }


        const action = actionButton.dataset.menuAction;


        // LANGUAGE SETTINGS

        if (action === "language") {

            const languageSelect = document.getElementById("languageSelect");

            closeMenu();

            if (languageSelect) {

                languageSelect.focus();

                languageSelect.click();

            }

        }


        // APPEARANCE SETTINGS

        else if (action === "appearance") {

            const themeToggle = document.getElementById("themeToggle");

            closeMenu();

            if (themeToggle) {

                themeToggle.click();

            }

        }


        // ACCESSIBILITY SETTINGS

        else if (action === "accessibility") {

            const enabled = document.body.classList.toggle("large-text");

            actionButton.setAttribute("aria-pressed", String(enabled));

            closeMenu();

        }

    });


    // CLOSE AFTER CLICKING LINKS

    menuPanel.querySelectorAll("a").forEach(function (link) {

        link.addEventListener("click", function () {

            closeMenu();

        });

    });

});

});

/* ============================================
   HARI MAGA
   INFINITE CATEGORY CAROUSEL

   Features:
   01. Seamless Infinite Scrolling
   02. No Hover Pause
   03. Mouse Drag Navigation
   04. Mouse Wheel Navigation
   05. Mobile Touch Swipe
   06. Accurate Loop Position
   07. Smooth Animation
============================================ */

document.addEventListener("DOMContentLoaded", function () {

    const carousel = document.querySelector(".category-carousel");
    const track = document.getElementById("categoryTrack");

    if (!carousel || !track) return;

    const originalGroup = track.querySelector(".category-group");

    if (!originalGroup) return;


    /* ========================================
       CONFIGURATION
    ======================================== */

    const CONFIG = {
        speed: 25,
        enableDrag: true,
        enableWheel: true,
        resumeDelay: 1200
    };


    /* ========================================
       DUPLICATE CATEGORY GROUP
    ======================================== */

    const clonedGroup = originalGroup.cloneNode(true);

    clonedGroup.setAttribute("aria-hidden", "true");

    clonedGroup.querySelectorAll("a").forEach(link => {
        link.setAttribute("tabindex", "-1");
    });

    track.appendChild(clonedGroup);


    /* ========================================
       VARIABLES
    ======================================== */

    let position = 0;
    let groupWidth = 0;

    let isDragging = false;
    let isPaused = false;

    let startX = 0;
    let startPosition = 0;

    let previousTime = 0;

    let animationFrame;
    let resumeTimer;

    let activePointerId = null;


    /* ========================================
       MEASURE EXACT GROUP DISTANCE
    ======================================== */

function measureGroupWidth() {

    const originalRect =
        originalGroup.getBoundingClientRect();

    const clonedRect =
        clonedGroup.getBoundingClientRect();

    groupWidth = clonedRect.left - originalRect.left;

    console.log("Original Group Width:", originalRect.width);
    console.log("Clone Position Distance:", groupWidth);
    console.log("Difference:", groupWidth - originalRect.width);

    if (groupWidth <= 0) return;

    position = normalizePosition(position);

    updatePosition();

}

    /* ========================================
       INFINITE POSITION NORMALIZATION
    ======================================== */

    function normalizePosition(value) {

        if (groupWidth <= 0) return value;

        value = value % groupWidth;

        if (value > 0) {
            value -= groupWidth;
        }

        return value;

    }


    /* ========================================
       UPDATE POSITION
    ======================================== */

    function updatePosition() {

        track.style.transform =
            `translate3d(${position}px, 0, 0)`;

    }


    /* ========================================
       AUTOMATIC INFINITE SCROLL
    ======================================== */

    function animate(timestamp) {

        if (!previousTime) {
            previousTime = timestamp;
        }

        const deltaTime = Math.min(
            (timestamp - previousTime) / 1000,
            0.05
        );

        previousTime = timestamp;

        if (!isPaused && !isDragging && groupWidth > 0) {

            position -= CONFIG.speed * deltaTime;

            position = normalizePosition(position);

            updatePosition();

        }

        animationFrame = requestAnimationFrame(animate);

    }


    /* ========================================
       PAUSE
    ======================================== */

    function pauseCarousel() {

        isPaused = true;
        previousTime = 0;

    }


    /* ========================================
       RESUME
    ======================================== */

    function resumeCarousel() {

        clearTimeout(resumeTimer);

        if (isDragging) return;

        resumeTimer = setTimeout(() => {

            isPaused = false;
            previousTime = 0;

        }, CONFIG.resumeDelay);

    }


    /* ========================================
       MOUSE DRAG & TOUCH SWIPE
    ======================================== */

    if (CONFIG.enableDrag) {

        carousel.addEventListener("pointerdown", function (event) {

            if (event.target.closest("a, button")) return;

            if (event.pointerType === "mouse" && event.button !== 0) {
                return;
            }

            isDragging = true;

            activePointerId = event.pointerId;

            pauseCarousel();

            clearTimeout(resumeTimer);

            startX = event.clientX;

            startPosition = position;

            carousel.classList.add("dragging");

            carousel.setPointerCapture(event.pointerId);

        });


        carousel.addEventListener("pointermove", function (event) {

            if (!isDragging) return;

            if (event.pointerId !== activePointerId) return;

            const difference = event.clientX - startX;

            position = normalizePosition(
                startPosition + difference
            );

            updatePosition();

        });


        function stopDragging(event) {

            if (!isDragging) return;

            if (
                event &&
                event.pointerId !== activePointerId
            ) return;

            isDragging = false;

            activePointerId = null;

            carousel.classList.remove("dragging");

            resumeCarousel();

        }


        carousel.addEventListener("pointerup", stopDragging);

        carousel.addEventListener("pointercancel", stopDragging);

        carousel.addEventListener("lostpointercapture", stopDragging);

    }


    /* ========================================
       MOUSE WHEEL
    ======================================== */

    if (CONFIG.enableWheel) {

        carousel.addEventListener("wheel", function (event) {

            const movement =
                Math.abs(event.deltaX) > Math.abs(event.deltaY)
                    ? event.deltaX
                    : event.deltaY;

            if (movement === 0) return;

            event.preventDefault();

            pauseCarousel();

            clearTimeout(resumeTimer);

            position = normalizePosition(
                position - movement
            );

            updatePosition();

            resumeCarousel();

        }, { passive: false });

    }


    /* ========================================
       PREVENT IMAGE DRAGGING
    ======================================== */

    carousel.addEventListener("dragstart", function (event) {

        event.preventDefault();

    });


    /* ========================================
       KEYBOARD ACCESSIBILITY
    ======================================== */

    carousel.addEventListener("focusin", function () {

        pauseCarousel();

    });

    carousel.addEventListener("focusout", function () {

        setTimeout(() => {

            if (!carousel.contains(document.activeElement)) {

                resumeCarousel();

            }

        }, 0);

    });


    /* ========================================
       RESPONSIVE RESIZE
    ======================================== */

    let resizeTimer;

    window.addEventListener("resize", function () {

        clearTimeout(resizeTimer);

        resizeTimer = setTimeout(() => {

            measureGroupWidth();

        }, 150);

    });


    /* ========================================
       OBSERVE CATEGORY GROUP SIZE
    ======================================== */

    if ("ResizeObserver" in window) {

        const resizeObserver = new ResizeObserver(() => {

            measureGroupWidth();

        });

        resizeObserver.observe(originalGroup);

    }


    /* ========================================
       INITIALIZE
    ======================================== */

    requestAnimationFrame(() => {

        measureGroupWidth();

        animationFrame = requestAnimationFrame(animate);

    });


    /* ========================================
       CLEANUP
    ======================================== */

    window.addEventListener("pagehide", function () {

        cancelAnimationFrame(animationFrame);

        clearTimeout(resumeTimer);

        clearTimeout(resizeTimer);

    });

});
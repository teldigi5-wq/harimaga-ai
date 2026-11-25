function changeLanguage(lang) {

    localStorage.setItem("selectedLanguage", lang);

    document.documentElement.lang = lang;

    document.querySelectorAll("[data-i18n]").forEach(element => {

        const key = element.getAttribute("data-i18n");

        if (translations[lang] && translations[lang][key]) {
            element.textContent = translations[lang][key];
        }

    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach(element => {

        const key = element.getAttribute("data-i18n-placeholder");

        if (translations[lang] && translations[lang][key]) {
            element.placeholder = translations[lang][key];
        }

    });
}

// Load previously selected language
document.addEventListener("DOMContentLoaded", () => {

    const savedLanguage = localStorage.getItem("selectedLanguage") || "si";

    changeLanguage(savedLanguage);

});

/* =========================================
   HARI MAGA - LEGAL DOCUMENTATION
   Shared JavaScript
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    /* -------------------------------------
       1. PRINT / SAVE AS PDF
    ------------------------------------- */

    const printButton = document.getElementById("printDocument");

    if (printButton) {
        printButton.addEventListener("click", () => {
            window.print();
        });
    }


    /* -------------------------------------
       2. AUTOMATIC COPYRIGHT YEAR
    ------------------------------------- */

    const yearElements = document.querySelectorAll(".current-year");

    const currentYear = new Date().getFullYear();

    yearElements.forEach((element) => {
        element.textContent = currentYear;
    });


    /* -------------------------------------
       3. TABLE OF CONTENTS
    ------------------------------------- */

    const tocLinks = document.querySelectorAll(".toc-link");

    const sections = document.querySelectorAll(".legal-section");

    if (tocLinks.length && sections.length) {

        const setActiveLink = (sectionId) => {

            tocLinks.forEach((link) => {

                const targetId = link.getAttribute("href");

                link.classList.toggle(
                    "active",
                    targetId === `#${sectionId}`
                );

            });

        };


        /* Active link when clicking */

        tocLinks.forEach((link) => {

            link.addEventListener("click", (event) => {

                const targetId = link.getAttribute("href");

                const targetSection = document.querySelector(targetId);

                if (!targetSection) {
                    return;
                }

                event.preventDefault();

                targetSection.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });

                history.replaceState(null, "", targetId);

                setActiveLink(targetSection.id);

            });

        });


        /* Active link while scrolling */

        if ("IntersectionObserver" in window) {

            const observer = new IntersectionObserver(
                (entries) => {

                    const visibleEntries = entries
                        .filter((entry) => entry.isIntersecting)
                        .sort((a, b) => {
                            return b.intersectionRatio - a.intersectionRatio;
                        });

                    if (visibleEntries.length) {
                        setActiveLink(visibleEntries[0].target.id);
                    }

                },
                {
                    root: null,
                    rootMargin: "-15% 0px -70% 0px",
                    threshold: [0, 0.1, 0.25, 0.5]
                }
            );

            sections.forEach((section) => {
                observer.observe(section);
            });

        }

    }


    /* -------------------------------------
       4. INITIAL HASH NAVIGATION
    ------------------------------------- */

    if (window.location.hash) {

        const target = document.querySelector(
            window.location.hash
        );

        if (target && target.classList.contains("legal-section")) {

            setTimeout(() => {

                target.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });

            }, 150);

        }

    }

});
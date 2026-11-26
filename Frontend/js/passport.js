/* =====================================
   PASSPORT PAGE JAVASCRIPT
===================================== */


// FAQ ACCORDION

document.addEventListener("DOMContentLoaded", function () {

    const faqItems = document.querySelectorAll(".faq-item");

    faqItems.forEach(function (item) {

        const question = item.querySelector(".faq-question");

        question.addEventListener("click", function () {

            const isActive = item.classList.contains("active");

            // Close all FAQ items

            faqItems.forEach(function (faq) {

                faq.classList.remove("active");

                const icon = faq.querySelector(".faq-question i");

                icon.classList.remove("fa-minus");

                icon.classList.add("fa-plus");

            });


            // Open selected FAQ

            if (!isActive) {

                item.classList.add("active");

                const icon = question.querySelector("i");

                icon.classList.remove("fa-plus");

                icon.classList.add("fa-minus");

            }

        });

    });


    // SMOOTH SCROLL

    document.querySelectorAll('a[href^="#"]').forEach(function (link) {

        link.addEventListener("click", function (event) {

            const targetId = this.getAttribute("href");

            if (targetId === "#") return;

            const target = document.querySelector(targetId);

            if (target) {

                event.preventDefault();

                target.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });

            }

        });

    });

});
/* =========================================================
   HARI MAGA - HERO BACKGROUND SLIDESHOW
========================================================= */

document.addEventListener("DOMContentLoaded", () => {

    const slides = document.querySelectorAll(".hero-slide");

    if (slides.length <= 1) return;

    let currentSlide = 0;

    const slideInterval = 10000;

    function showNextSlide() {

        // Remove active class from current image
        slides[currentSlide].classList.remove("active");

        // Move to next image
        currentSlide = (currentSlide + 1) % slides.length;

        // Activate next image
        slides[currentSlide].classList.add("active");

    }

    // Automatically change images every 10 seconds
    setInterval(showNextSlide, slideInterval);

});
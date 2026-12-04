(() => {
    const shell = document.querySelector(".auth-shell");
    const loginView = document.getElementById("loginView");
    const registerView = document.getElementById("registerView");
    const loginPromo = document.getElementById("loginPromo");
    const registerPromo = document.getElementById("registerPromo");
    const recoveryForm = document.getElementById("forgotPasswordForm");

    if (recoveryForm) {
        const recoveryEmail = document.getElementById("recoveryEmail");
        const recoveryFeedback = document.getElementById("forgotFeedback");

        recoveryEmail?.addEventListener("input", () => {
            recoveryEmail.removeAttribute("aria-invalid");
            if (recoveryFeedback) {
                recoveryFeedback.textContent = "";
                recoveryFeedback.classList.remove("is-info", "is-error", "is-success");
            }
        });

        recoveryEmail?.addEventListener("invalid", () => {
            recoveryEmail.setAttribute("aria-invalid", "true");
        });

        recoveryForm.addEventListener("submit", (event) => {
            event.preventDefault();
            if (!recoveryFeedback) return;

            recoveryFeedback.textContent = "Password reset is not connected to an authentication service yet; no email has been sent.";
            recoveryFeedback.classList.remove("is-error", "is-success");
            recoveryFeedback.classList.add("is-info");
        });
    }

    if (!shell || !loginView || !registerView || !loginPromo || !registerPromo) {
        return;
    }

    const views = {
        login: { form: loginView, promo: loginPromo, title: "Sign in | හරි මඟ - RIGHT PATH" },
        register: { form: registerView, promo: registerPromo, title: "Create an account | හරි මඟ - RIGHT PATH" }
    };

    function setMode(mode, moveFocus = true) {
        const activeView = views[mode];
        if (!activeView) return;

        const isRegister = mode === "register";
        shell.classList.toggle("is-register", isRegister);

        Object.entries(views).forEach(([viewMode, view]) => {
            const isActive = viewMode === mode;
            view.form.hidden = !isActive;
            view.promo.hidden = !isActive;
            view.form.setAttribute("aria-hidden", String(!isActive));
            view.promo.setAttribute("aria-hidden", String(!isActive));
        });

        document.title = activeView.title;

        if (moveFocus) {
            const firstInput = activeView.form.querySelector("input:not([type='checkbox'])");
            firstInput?.focus({ preventScroll: true });
        }
    }

    document.querySelectorAll("[data-auth-mode]").forEach((control) => {
        control.addEventListener("click", () => setMode(control.dataset.authMode));
    });

    document.querySelectorAll("[data-password-toggle]").forEach((control) => {
        control.addEventListener("click", () => {
            const input = document.getElementById(control.dataset.passwordToggle);
            if (!input) return;

            const willShow = input.type === "password";
            input.type = willShow ? "text" : "password";
            control.setAttribute("aria-pressed", String(willShow));
            control.setAttribute("aria-label", willShow ? "Hide password" : "Show password");

            const icon = control.querySelector("i");
            if (icon) {
                icon.classList.toggle("fa-eye", !willShow);
                icon.classList.toggle("fa-eye-slash", willShow);
            }
        });
    });

    function clearFeedback(form) {
        const feedback = form.querySelector(".auth-feedback");
        if (!feedback) return;
        feedback.textContent = "";
        feedback.classList.remove("is-error", "is-success");
    }

    document.querySelectorAll(".auth-form").forEach((form) => {
        if (form.id === "loginForm" && document.getElementById("loginSubmit")) return;
        form.querySelectorAll("input").forEach((input) => {
            input.addEventListener("input", () => {
                input.removeAttribute("aria-invalid");
                clearFeedback(form);

                if (form.id === "registerForm") {
                    updatePasswordMatch();
                }
            });

            input.addEventListener("invalid", () => {
                input.setAttribute("aria-invalid", "true");
            });
        });

        form.addEventListener("submit", (event) => {
            event.preventDefault();
            clearFeedback(form);

            const feedback = form.querySelector(".auth-feedback");
            if (!feedback) return;

            if (form.id === "registerForm") {
                const password = form.elements.password;
                const confirmation = form.elements.confirmPassword;
                updatePasswordMatch();

                if (password.value !== confirmation.value) {
                    const message = "Passwords do not match. Please check them and try again.";
                    confirmation.setCustomValidity(message);
                    confirmation.setAttribute("aria-invalid", "true");
                    feedback.textContent = message;
                    feedback.classList.add("is-error");
                    confirmation.focus();
                    confirmation.reportValidity();
                    return;
                }

                if (!form.reportValidity()) return;

                feedback.textContent = "Your details look good. Account creation needs a connected authentication service.";
                feedback.classList.add("is-success");
                return;
            }

            if (!form.reportValidity()) return;
            feedback.textContent = "The sign-in form is ready. Connect an authentication service to sign in.";
        });
    });

    function updatePasswordMatch() {
        const password = document.getElementById("registerPassword");
        const confirmation = document.getElementById("confirmPassword");
        if (!password || !confirmation) return;

        const feedback = document.getElementById("registerFeedback");
        const mismatchMessage = "Passwords do not match.";
        const mismatch = confirmation.value.length > 0 && password.value !== confirmation.value;
        confirmation.setCustomValidity(mismatch ? mismatchMessage : "");

        if (mismatch) {
            confirmation.setAttribute("aria-invalid", "true");
            if (feedback) {
                feedback.textContent = mismatchMessage;
                feedback.classList.remove("is-success");
                feedback.classList.add("is-error");
            }
        } else {
            confirmation.removeAttribute("aria-invalid");
            if (feedback?.textContent === mismatchMessage) {
                feedback.textContent = "";
                feedback.classList.remove("is-error");
            }
        }
    }

    setMode("login", false);
})();

"use strict";

const API_BASE_URL = "/api";

const loginForm = document.getElementById("loginForm");
const signupForm = document.getElementById("signupForm");
const forgotPasswordForm = document.getElementById("forgotPasswordForm");
const loginButton = document.getElementById("loginButton");
const buttonText = document.getElementById("buttonText");
const loginMessage = document.getElementById("loginMessage");
const signupMessage = document.getElementById("signupMessage");
const forgotMessage = document.getElementById("forgotMessage");

function showAuthForm(signup) {
    loginForm.hidden = signup;
    signupForm.hidden = !signup;
    if (forgotPasswordForm) forgotPasswordForm.hidden = true;

    document.getElementById("formEyebrow").textContent =
        signup ? "JOIN ATTENDAI" : "WELCOME BACK";

    document.getElementById("formTitle").textContent =
        signup ? "Create your student account" : "Sign in to your account";

    document.getElementById("formSubtitle").textContent =
        signup ? "Enter your details to get started." : "Enter your credentials to continue.";

    loginMessage.textContent = "";
    signupMessage.textContent = "";
    if (forgotMessage) forgotMessage.textContent = "";
}

function showForgotForm() {
    loginForm.hidden = true;
    signupForm.hidden = true;
    if (forgotPasswordForm) forgotPasswordForm.hidden = false;

    document.getElementById("formEyebrow").textContent = "ACCOUNT RECOVERY";
    document.getElementById("formTitle").textContent = "Reset your password";
    document.getElementById("formSubtitle").textContent =
        "Enter your username or email to get a reset token.";

    loginMessage.textContent = "";
    signupMessage.textContent = "";
    if (forgotMessage) {
        forgotMessage.textContent = "";
        forgotMessage.className = "message";
    }
    const stepTwo = document.getElementById("resetStepTwo");
    if (stepTwo) stepTwo.hidden = true;
}

document.getElementById("showSignup")?.addEventListener("click", () => {
    showAuthForm(true);
});

document.getElementById("showLogin")?.addEventListener("click", () => {
    showAuthForm(false);
});

document.getElementById("showForgotPassword")?.addEventListener("click", () => {
    showForgotForm();
});

document.getElementById("backToLoginFromForgot")?.addEventListener("click", () => {
    showAuthForm(false);
});

window.fillCredentials = function(username, password) {
    showAuthForm(false);
    const uInput = document.getElementById("username");
    const pInput = document.getElementById("password");
    if (uInput && pInput) {
        uInput.value = username;
        pInput.value = password;
        loginMessage.textContent = `Demo credentials loaded for ${username}. Click "Sign In" below.`;
        loginMessage.className = "message";
        uInput.focus();
    }
};

// LOGIN
loginForm?.addEventListener("submit", async event => {
    event.preventDefault();

    loginMessage.textContent = "";
    loginMessage.className = "message";

    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value;

    loginButton.disabled = true;
    buttonText.textContent = "Signing in...";

    try {
        const response = await fetch(API_BASE_URL + "/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Login failed.");
        }

        if (!data.token) {
            throw new Error("Authentication token was not received.");
        }

        sessionStorage.setItem("attendai_token", data.token);

const role = (data.user?.role || data.role || "").toUpperCase();

        sessionStorage.setItem("attendai_role", role);
        sessionStorage.setItem(
            "attendai_name",
            data.user?.full_name || data.user?.username || username
        );
        sessionStorage.setItem("attendai_username", username);

        loginMessage.textContent = "Login successful!";
        loginMessage.className = "message success";

        buttonText.textContent = "Success!";

        setTimeout(() => {
    const pendingInvite = sessionStorage.getItem("pending_class_invite");
    if (role === "STUDENT" && pendingInvite) {
        window.location.href = "join-class.html?token=" + encodeURIComponent(pendingInvite);
    } else if (role === "ADMIN") {
        window.location.href = "admin_dashboard.html";
    } else {
        window.location.href = "dashboard.html";
    }
}, 700);

    } catch (error) {
        loginMessage.textContent =
            error.message || "Unable to connect to the server.";

        loginMessage.className = "message error";

        loginButton.disabled = false;
        buttonText.textContent = "Sign In";
    }
});

// STUDENT SIGN UP
signupForm?.addEventListener("submit", async event => {
    event.preventDefault();

    signupMessage.textContent = "";
    signupMessage.className = "message";

    const password = document.getElementById("newPassword").value;

    const confirmPassword =
        document.getElementById("confirmPassword").value;

    if (password !== confirmPassword) {
        signupMessage.textContent = "Passwords do not match.";
        signupMessage.className = "message error";
        return;
    }

    const payload = {
        username: document.getElementById("newUsername").value.trim(),
        full_name: document.getElementById("fullName").value.trim(),
        email: document.getElementById("email").value.trim(),
        password: password,
        role: "STUDENT",
        roll_no: document.getElementById("rollNo").value.trim(),
        college_name: document.getElementById("collegeName").value.trim(),
        department: document.getElementById("department").value.trim(),
        semester: Number(document.getElementById("semester").value)
    };

    const button = document.getElementById("signupButton");

    button.disabled = true;
    button.textContent = "Creating account...";

    try {
        const response = await fetch(API_BASE_URL + "/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Registration failed.");
        }

        signupMessage.textContent =
            "Account created successfully. You can now sign in.";

        signupMessage.className = "message success";

        signupForm.reset();

        setTimeout(() => {
            showAuthForm(false);
        }, 1300);

    } catch (error) {
        signupMessage.textContent =
            error.message || "Unable to connect to the server.";

        signupMessage.className = "message error";

    } finally {
        button.disabled = false;
        button.textContent = "Create Student Account →";
    }
});

// FORGOT PASSWORD - REQUEST RESET TOKEN
document.getElementById("requestResetTokenButton")?.addEventListener("click", async () => {
    const identifier = document.getElementById("resetIdentifier").value.trim();
    const requestBtn = document.getElementById("requestResetTokenButton");
    const stepTwo = document.getElementById("resetStepTwo");
    const tokenInput = document.getElementById("resetToken");

    forgotMessage.textContent = "";
    forgotMessage.className = "message";

    if (!identifier) {
        forgotMessage.textContent = "Please enter your username or email address.";
        forgotMessage.className = "message error";
        return;
    }

    requestBtn.disabled = true;
    requestBtn.textContent = "Generating token...";

    try {
        const response = await fetch(API_BASE_URL + "/auth/forgot-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ identifier })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Could not generate reset token.");
        }

        if (data.reset_token && tokenInput) {
            tokenInput.value = data.reset_token;
        }
        if (stepTwo) stepTwo.hidden = false;

        forgotMessage.textContent =
            data.message || "Reset token generated. Enter your new password below.";
        forgotMessage.className = "message success";
    } catch (error) {
        forgotMessage.textContent = error.message || "Unable to connect to the server.";
        forgotMessage.className = "message error";
    } finally {
        requestBtn.disabled = false;
        requestBtn.textContent = "Get Reset Token →";
    }
});

// FORGOT PASSWORD - SUBMIT NEW PASSWORD
forgotPasswordForm?.addEventListener("submit", async event => {
    event.preventDefault();

    const resetToken = document.getElementById("resetToken").value.trim();
    const newPassword = document.getElementById("resetNewPassword").value;
    const confirmPassword = document.getElementById("resetConfirmPassword").value;
    const submitBtn = document.getElementById("resetPasswordButton");

    forgotMessage.textContent = "";
    forgotMessage.className = "message";

    if (newPassword.length < 8) {
        forgotMessage.textContent = "New password must contain at least 8 characters.";
        forgotMessage.className = "message error";
        return;
    }

    if (newPassword !== confirmPassword) {
        forgotMessage.textContent = "Passwords do not match.";
        forgotMessage.className = "message error";
        return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Resetting...";

    try {
        const response = await fetch(API_BASE_URL + "/auth/reset-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                token: resetToken,
                new_password: newPassword
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Password reset failed.");
        }

        forgotMessage.textContent = data.message || "Password reset successfully!";
        forgotMessage.className = "message success";
        forgotPasswordForm.reset();

        setTimeout(() => {
            showAuthForm(false);
        }, 1500);
    } catch (error) {
        forgotMessage.textContent = error.message || "Unable to reset password.";
        forgotMessage.className = "message error";
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Reset Password →";
    }
});
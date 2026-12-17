/* ============================================ */
/* FLUENT FUTURE - ADMIN LOGIN SYSTEM           */
/* Complete authentication with security features */
/* ============================================ */

// App Configuration
const appConfig = {
  apiKey: "AIzaSyAXTPxNngR3i6wwJv6kfNqJn6jrjKLQgHk",
  authDomain: "fluent-future-academy.firebaseapp.com",
  projectId: "fluent-future-academy",
  storageBucket: "fluent-future-academy.firebasestorage.app",
  messagingSenderId: "228748850828",
  appId: "1:228748850828:web:06e285e99cdc1eca9f2da9"
};

// Initialize backend
firebase.initializeApp(appConfig);

// Session keys
const auth = firebase.auth();
let loggingIn = false;
try {
  localStorage.removeItem('ff_admin_session');
  sessionStorage.removeItem('ff_admin_session');
} catch {}
const THEME_KEY = "ff_admin_theme";
const REMEMBER_KEY = "ff_admin_remember";

// DOM Elements
const loginForm = document.getElementById("loginForm");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const togglePassword = document.getElementById("togglePassword");
const rememberMe = document.getElementById("rememberMe");
const loginBtn = document.getElementById("loginBtn");
const loginCard = document.getElementById("loginCard");
const themeToggle = document.getElementById("themeToggle");
const toast = document.getElementById("toast");
const toastMessage = document.getElementById("toastMessage");
const particlesContainer = document.getElementById("particles");

/* ============================================ */
/* INITIALIZATION                               */
/* ============================================ */

document.addEventListener("DOMContentLoaded", () => {
  loginForm.addEventListener("submit", handleLogin);
  auth.onAuthStateChanged(user=>{
    if(user){
      if(!loggingIn)redirectToAdmin();
      return;
    }
    initTheme();
    createParticles();
    loadRememberedEmail();
    setupEventListeners();
    loginBtn.disabled=false;
  },()=>showToast("Could not restore sign-in. Please reload the page.","error"));
});

/* ============================================ */
/* THEME MANAGEMENT                             */
/* ============================================ */

function initTheme() {
  let savedTheme;try{savedTheme=localStorage.getItem(THEME_KEY)}catch{}
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

  if (savedTheme === "dark" || (!savedTheme && prefersDark)) {
    document.documentElement.setAttribute("data-theme", "dark");
    updateThemeIcon(true);
  } else {
    document.documentElement.setAttribute("data-theme", "light");
    updateThemeIcon(false);
  }
}

function toggleTheme() {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  const newTheme = isDark ? "light" : "dark";

  document.documentElement.setAttribute("data-theme", newTheme);
  localStorage.setItem(THEME_KEY, newTheme);
  updateThemeIcon(!isDark);

  document.body.style.transition = "background 0.5s ease";
}

function updateThemeIcon(isDark) {
  const icon = themeToggle.querySelector('.theme-icon');
  FFIcons.set(icon, isDark ? 'moon' : 'sun');
  icon.style.animation = 'none';
  icon.offsetHeight;
  icon.style.animation = 'fadeInDown 0.3s ease';
}

/* ============================================ */
/* PARTICLE SYSTEM                              */
/* ============================================ */

function createParticles() {
  if (!particlesContainer) return;

  const particleCount = window.innerWidth < 768 ? 15 : 25;

  for (let i = 0; i < particleCount; i++) {
    const particle = document.createElement('div');
    particle.className = 'particle';
    particle.style.left = Math.random() * 100 + '%';
    particle.style.animationDelay = Math.random() * 15 + 's';
    particle.style.animationDuration = (10 + Math.random() * 10) + 's';
    particle.style.width = (2 + Math.random() * 4) + 'px';
    particle.style.height = particle.style.width;

    const colors = ['#4CAF50', '#2196F3', '#81C784', '#42A5F5', '#66BB6A'];
    particle.style.background = colors[Math.floor(Math.random() * colors.length)];

    particlesContainer.appendChild(particle);
  }
}

/* ============================================ */
/* REMEMBER ME FUNCTIONALITY                    */
/* ============================================ */

function loadRememberedEmail() {
  let remembered;try{remembered=localStorage.getItem(REMEMBER_KEY)}catch{return}
  if (remembered) {
    try {
      const data = JSON.parse(remembered);
      if (data.email) {
        emailInput.value = data.email;
        emailInput.classList.add("has-value");
        rememberMe.checked = true;
      }
    } catch (e) {
      localStorage.removeItem(REMEMBER_KEY);
    }
  }
}

function saveRememberedEmail(email) {
  if (rememberMe.checked) {
    localStorage.setItem(REMEMBER_KEY, JSON.stringify({ email: email }));
  } else {
    localStorage.removeItem(REMEMBER_KEY);
  }
}

/* ============================================ */
/* PASSWORD TOGGLE                              */
/* ============================================ */

function togglePasswordVisibility() {
  const isPassword = passwordInput.type === "password";
  passwordInput.type = isPassword ? "text" : "password";
  FFIcons.set(togglePassword.querySelector('.eye-icon'), isPassword ? 'eye-off' : 'eye');
}

/* ============================================ */
/* LOGIN FORM HANDLING                          */
/* ============================================ */

function handleLogin(e) {
  e.preventDefault();

  if (loggingIn || loginBtn.disabled) return;
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  clearErrors();

  let hasError = false;

  if (!email) {
    showInputError("emailGroup", "Please enter your email");
    hasError = true;
  } else if (!isValidEmail(email)) {
    showInputError("emailGroup", "Please enter a valid email");
    hasError = true;
  }

  if (!password) {
    showInputError("passwordGroup", "Please enter your password");
    hasError = true;
  }

  if (hasError) {
    shakeCard();
    return;
  }

  loggingIn=true;
  setLoading(true);
  auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL)
    .then(()=>auth.signInWithEmailAndPassword(email,password))
    .then(()=>{
      passwordInput.value="";
      try {saveRememberedEmail(email)} catch {}
      showSuccessAnimation();
    })
    .catch((error)=>{
      loggingIn=false;
      if (error.code === 'auth/wrong-password' || error.code === 'auth/user-not-found') {
        setLoading(false);
        showToast("Invalid email or password. Please try again.", "error");
        shakeCard();
        passwordInput.value = "";
        passwordInput.focus();
      } else if (error.code === 'auth/network-request-failed') {
        setLoading(false);
        showToast("Network error. Check your internet connection.", "error");
        shakeCard();
      } else {
        setLoading(false);
        showToast("Login error: " + cleanErrorMessage(error.message), "error");
        shakeCard();
      }
    });
}

/* ============================================ */
/* UI FEEDBACK FUNCTIONS                        */
/* ============================================ */

function showInputError(groupId, message) {
  const group = document.getElementById(groupId);
  if (group) {
    group.classList.add("error");
    setTimeout(() => {
      group.classList.remove("error");
    }, 3000);
  }
}

function clearErrors() {
  document.querySelectorAll('.input-group').forEach(group => {
    group.classList.remove("error");
  });
}

function shakeCard() {
  loginCard.classList.add("shake");
  setTimeout(() => {
    loginCard.classList.remove("shake");
  }, 500);
}

function setLoading(loading) {
  loginBtn.disabled=loading;
  if (loading) {
    loginBtn.classList.add("loading");
    loginBtn.querySelector('.btn-text').textContent = "Signing in...";
    FFIcons.set(loginBtn.querySelector('.btn-icon'), 'loader');
    loginBtn.classList.add("ff-spin");
  } else {
    loginBtn.classList.remove("loading");
    loginBtn.querySelector('.btn-text').textContent = "Sign In";
    FFIcons.set(loginBtn.querySelector('.btn-icon'), 'arrow-right');
    loginBtn.classList.remove("ff-spin");
  }
}

function cleanErrorMessage(msg) {
  return String(msg || "Something went wrong")
    .replace(/^Firebase:\s*/i, "")
    .replace(/\s*\(auth\/[^)]+\)\.?/i, "")
    .replace(/Firebase/gi, "")
    .trim() || "Something went wrong";
}

function showToast(message, type = "error") {
  toastMessage.textContent = message;

  const icon = toast.querySelector('.toast-icon');
  FFIcons.set(icon, type === "error" ? "alert-triangle" : (type === "info" ? "info" : "check-circle"));

  toast.style.background = type === "error"
    ? "rgba(244, 67, 54, 0.95)"
    : (type === "info" ? "rgba(33, 150, 243, 0.95)" : "rgba(76, 175, 80, 0.95)");

  toast.classList.add("show");

  setTimeout(() => {
    toast.classList.remove("show");
  }, 4000);
}

function showSuccessAnimation() {
  loginCard.classList.add("flipped");

  setTimeout(() => {
    redirectToAdmin();
  }, 2500);
}

function redirectToAdmin() {
  if(auth.currentUser){let target='admin.html';try{if(sessionStorage.getItem('ff-open-requests'))target+='#requests'}catch{}window.location.replace(target)}
}

/* ============================================ */
/* UTILITY FUNCTIONS                            */
/* ============================================ */

function isValidEmail(email) {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
}

/* ============================================ */
/* EVENT LISTENERS                              */
/* ============================================ */

function setupEventListeners() {


  if (togglePassword) {
    togglePassword.addEventListener("click", togglePasswordVisibility);
  }

  if (themeToggle) {
    themeToggle.addEventListener("click", toggleTheme);
  }

  [emailInput, passwordInput].forEach(input => {
    if (input) {
      input.addEventListener("focus", () => {
        input.parentElement.classList.add("focused");
      });

      input.addEventListener("blur", () => {
        input.parentElement.classList.remove("focused");
      });

      input.addEventListener("input", () => {
        input.parentElement.classList.remove("error");
      });
    }
  });

  if (loginForm) {
    loginForm.setAttribute("autocomplete", "off");
  }

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "L") {
      e.preventDefault();
      toggleTheme();
    }
  });
}

/* ============================================ */
/* FORGOT PASSWORD HANDLER                      */
/* ============================================ */

const forgotPassword = document.getElementById("forgotPassword");
if (forgotPassword) {
  forgotPassword.addEventListener("click", (e) => {
    e.preventDefault();
    showToast("Please contact the administrator to reset your password.", "info");
  });
}


/* ============================================ */
/* FLUENT FUTURE - ADMIN LOGIN SYSTEM           */
/* Complete authentication with security features */
/* ============================================ */

// App Configuration
const appConfig = {
  databaseURL:"https://fluent-future-academy-default-rtdb.asia-southeast1.firebasedatabase.app",
  apiKey: "AIzaSyAXTPxNngR3i6wwJv6kfNqJn6jrjKLQgHk",
  authDomain: window.ffAcademyDomain === true ? "auth.fluentfuture.edu.lk" : "fluent-future-academy.firebaseapp.com",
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
  let initialized=false;
  auth.onAuthStateChanged(user=>{
    if(user){
      if(!loggingIn)redirectToAdmin();
      return;
    }
    if(initialized)return;
    initialized=true;
    initTheme();
    createParticles();
    loadRememberedEmail();
    setupEventListeners();
    loginBtn.disabled=false;
    if(googleBtn)auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL)
      .then(()=>{googleBtn.disabled=false})
      .catch(()=>showToast("Allow browser storage and reload.","error"));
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
      if (data.email && !emailInput.value) {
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
    .then(async result=>{
      await verifyAdmin(result.user);
      passwordInput.value="";
      try {saveRememberedEmail(email)} catch {}
      showSuccessAnimation();
    })
    .catch((error)=>{
      loggingIn=false;
      setLoading(false);
      const invalid = credentialErrors.has(error.code);
      showToast(invalid ? "Check your admin email and password. Use Forgot password? to reset it." : authMessage(error), "error");
      shakeCard();
      if(invalid) {
        passwordInput.value = "";
        passwordInput.focus();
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
  if(googleBtn)googleBtn.disabled=loading;
  if (loading) {
    loginBtn.classList.add("loading");
    loginBtn.querySelector('.btn-text').textContent = "Signing in...";
    FFIcons.set(loginBtn.querySelector('.btn-icon'), 'loader');
    loginBtn.classList.add("ff-spin");
  } else {
    loginBtn.classList.remove("loading");
    loginBtn.querySelector('.btn-text').textContent = "Sign in with email";
    FFIcons.set(loginBtn.querySelector('.btn-icon'), 'arrow-right');
    loginBtn.classList.remove("ff-spin");
  }
}

const credentialErrors=new Set(['auth/wrong-password','auth/user-not-found','auth/invalid-credential','auth/invalid-login-credentials']);
function authMessage(err) {
  const code=err?.code;
  const messages={
    'auth/operation-not-allowed':'Email/Password sign-in is disabled. Please contact the academy.',
    'auth/admin-denied':'Signed in, but admin access was not confirmed. Check the admin UID and rules.',
    'auth/user-disabled':'This account is disabled. Contact the academy.',
    'auth/network-request-failed':'Check your internet connection and try again.',
    'auth/too-many-requests':'Too many attempts. Wait before trying again.',
    'auth/web-storage-unsupported':'Allow site storage in your browser, then reload.',
    'auth/invalid-email':'Check the admin email address.',
    'auth/unauthorized-domain':'Use the official academy website.',
    'auth/invalid-api-key':'Please contact the academy.'
  };
  return messages[code] || 'Unable to complete the request. '+(/^auth\/[a-z-]+$/.test(code)?code:'Please reload and try again.');
}
let toastTimer;
function showToast(message, type = "error") {
  clearTimeout(toastTimer);
  toastMessage.textContent = message;

  const icon = toast.querySelector('.toast-icon');
  FFIcons.set(icon, type === "error" ? "alert-triangle" : (type === "info" ? "info" : "check-circle"));

  toast.style.background = type === "error"
    ? "rgba(244, 67, 54, 0.95)"
    : (type === "info" ? "rgba(33, 150, 243, 0.95)" : "rgba(76, 175, 80, 0.95)");

  toast.classList.add("show");

  toastTimer=setTimeout(() => {
    toast.classList.remove("show");
  }, 7500);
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
    loginForm.setAttribute("autocomplete", "on");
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
let sending=false, nextReset=0;
forgotPassword?.addEventListener("click",async e=>{
  e.preventDefault();
  if (sending||loggingIn||loginBtn.disabled) return;
  const email=emailInput.value.trim();
  if(!isValidEmail(email)){
    emailInput.focus();
    showToast("Enter your admin email address first.","info");
    return;
  }
  if(Date.now()<nextReset){
    showToast("Please wait a minute and check your inbox and spam folder.","info");
    return;
  }
  if(!await (typeof window.ffConfirm==="function"?window.ffConfirm("Send a password reset link to "+email+"?",{title:"Reset password?",confirmText:"Send link",cancelText:"Cancel",tone:"info"}):Promise.resolve(window.confirm("Send a password reset link to "+email+"?"))))return;
  const sent=()=>{
    nextReset=Date.now()+60000;
    showToast("If this email is registered, check your inbox and spam folder for a reset link.","info");
  };
  sending=true;
  loginBtn.disabled=true;
  forgotPassword.textContent="Sending…";
  try{
    await auth.sendPasswordResetEmail(email);
    sent();
  }catch(error){
    if(credentialErrors.has(error.code)||error.code==='auth/user-disabled')sent();
    else showToast(authMessage(error),"error");
  }finally{
    sending=false;
    loginBtn.disabled=false;
    forgotPassword.textContent="Forgot password?";
  }
});

const googleBtn=document.getElementById('adminGoogle');
if(googleBtn)googleBtn.onclick=async()=>{
  if(loggingIn||sending||googleBtn.disabled)return;
  loggingIn=true;
  setLoading(true);
  const provider=new firebase.auth.GoogleAuthProvider();
  provider.setCustomParameters({prompt:'select_account'});
  let signed=false;
  try{
    const result=await auth.signInWithPopup(provider);
    signed=true;
    await verifyAdmin(result.user);
    passwordInput.value='';
    await offerPassword(result.user);
    showSuccessAnimation();
  }catch(error){
    if(signed)await auth.signOut().catch(()=>{});
    loggingIn=false;
    setLoading(false);
    const message={
      'auth/popup-closed-by-user':'Google sign-in cancelled.',
      'auth/popup-blocked':'Allow pop-ups and try again in Chrome or Safari.',
      'auth/account-exists-with-different-credential':'Use your original admin sign-in method.',
      'auth/operation-not-allowed':'Google sign-in is unavailable. Please contact the academy.'
    }[error.code];
    showToast(message||authMessage(error),'error');
  }
};
async function verifyAdmin(user){
  let timer;
  try{
    await Promise.race([
      adminRecord(user),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),12000)})
    ]);
    if(!user||auth.currentUser?.uid!==user.uid)throw Error('denied');
  }catch(err){
    await auth.signOut().catch(()=>{});
    throw Object.assign(Error('Access check failed'),{code:err.message==='timeout'?'auth/network-request-failed':'auth/admin-denied'});
  }finally{clearTimeout(timer)}
}
function offerPassword(user){
  const dlg=document.getElementById('passwordSetup');
  if(!dlg?.showModal||!user.email||!user.emailVerified||user.providerData.some(x=>x.providerId==='password'))return;
  return new Promise(resolve=>{
    const form=document.getElementById('setupForm'),save=document.getElementById('setupSave'),skip=document.getElementById('setupSkip');
    const first=document.getElementById('setupSecret'),second=document.getElementById('setupConfirm'),msg=document.getElementById('setupStatus');
    document.getElementById('setupAddress').value=user.email;
    dlg.oncancel=e=>{if(save.disabled)e.preventDefault()};
    dlg.onclose=()=>{form.reset();form.onsubmit=null;resolve()};
    skip.onclick=()=>dlg.close();
    form.onsubmit=async e=>{
      e.preventDefault();
      if(save.disabled)return;
      if(first.value!==second.value){msg.textContent='Both passwords must match.';second.focus();return}
      save.disabled=skip.disabled=true;
      msg.textContent='Saving…';
      try{
        if(auth.currentUser?.uid!==user.uid)throw {code:'auth/admin-denied'};
        const credential=firebase.auth.EmailAuthProvider.credential(user.email,first.value);
        await user.linkWithCredential(credential);
        msg.textContent='';
        dlg.close();
        showToast('Email and Google sign-in are ready.','success');
      }catch(err){
        msg.textContent=({
          'auth/provider-already-linked':'Password sign-in is already linked. Use Forgot password if needed.',
          'auth/email-already-in-use':'That email is linked elsewhere. Contact the academy.',
          'auth/credential-already-in-use':'That email is linked elsewhere. Contact the academy.',
          'auth/weak-password':'Use a stronger password with mixed case, numbers and a symbol.',
          'auth/password-does-not-meet-requirements':'Choose a stronger password with mixed case, numbers and a symbol.',
          'auth/requires-recent-login':'Please sign out and sign in again with Google.'
        })[err.code]||authMessage(err);
      }finally{save.disabled=skip.disabled=false}
    };
    dlg.showModal();
  });
}

async function adminRecord(user){
  const primary=firebase.database().ref('admin_uid');
  try{
    if((await primary.once('value')).val()===user.uid)return primary;
  }catch(e){
    if(!/permission[_ ]denied/i.test(e.code||e.message))throw e;
  }
  const token=await user.getIdTokenResult();
  if(token.signInProvider==='password'){
    const secondary=firebase.database().ref('admin_password_uid');
    if((await secondary.once('value')).val()===user.uid)return secondary;
  }
  throw Error('denied');
}

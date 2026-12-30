(() => {
const appConfig = {
  apiKey: "AIzaSyAXTPxNngR3i6wwJv6kfNqJn6jrjKLQgHk",
  authDomain: window.ffAcademyDomain === true ? "auth.fluentfuture.edu.lk" : "fluent-future-academy.firebaseapp.com",
  projectId: "fluent-future-academy",
  storageBucket: "fluent-future-academy.firebasestorage.app",
  messagingSenderId: "228748850828",
  appId: "1:228748850828:web:06e285e99cdc1eca9f2da9",
  databaseURL: "https://fluent-future-academy-default-rtdb.asia-southeast1.firebasedatabase.app"
};

const by=id=>document.getElementById(id);
const gate=by('ffGate'), content=by('ffContent'), button=by('ffGoogle'), note=by('ffNote'), retry=by('ffRetry');
const tip="Your Google email will be used for admissions.";
let app,auth,active='',ready=false;
const timeout=setTimeout(()=>failure({code:'timeout'}),15000);
retry.onclick=()=>location.reload();
const messages={
 'auth/unauthorized-domain':'Please sign in at fluentfuture.edu.lk or contact the academy.',
 'auth/operation-not-allowed':'Google sign-in is not enabled yet. Please contact the academy.',
 'auth/popup-blocked':'Allow pop-ups or open this page directly in Chrome, Edge or Safari.',
 'auth/popup-closed-by-user':'Sign-in cancelled. You can try again.',
 'auth/cancelled-popup-request':'Please finish sign-in in the Google window.',
 'auth/network-request-failed':'Check your internet connection, then try again.',
 'auth/web-storage-unsupported':'Allow site storage in your browser, then try again.',
 'auth/account-exists-with-different-credential':'Please use a separate Google account for admissions.',
 'timeout':'Sign-in is taking longer than expected. Check your connection and try again.',
 'identity':'Use a verified Google account to continue.'
};
function failure(error){
 clearTimeout(timeout);
 button.disabled=!ready;
 retry.hidden=ready;
 note.classList.add('error');
 note.textContent=messages[error?.code]||'Unable to sign in. Refresh or contact the academy.';
}
function hide(){
 content.hidden=true;
 gate.hidden=false;
 by('ffMail').textContent='';
}
async function verified(){
 const user=auth.currentUser;
 if(!user)throw {code:'identity'};
 const result=await user.getIdTokenResult();
 if(auth.currentUser!==user || result.signInProvider!=='google.com'||result.claims.email_verified!==true||!user.email||result.claims.email!==user.email)throw {code:'identity'};
 return user;
}
async function state(user){
 clearTimeout(timeout);
 if(active && active!==user?.uid){hide();location.replace('index.html');return}
 if(!user){
   hide();ready=true;button.disabled=false;retry.hidden=true;
   note.textContent=tip;note.classList.remove('error');return;
 }
 try{
   await verified();
   active=user.uid;
   by('ffMail').textContent=user.email;
   if(by('email'))by('email').value=user.email;
   gate.hidden=true;content.hidden=false;
   if(by('protectedForm'))window.beginRequest?.(app.database(),user);
   if(by('particles'))window.dispatchEvent(new Event('resize'));
 }catch(error){
   hide();await auth.signOut().catch(()=>{});failure(error);
 }
}
async function init(){
 app=firebase.initializeApp(appConfig,'AcademyParents');
 auth=app.auth();
 window.parentAccess=Object.freeze({app,verified});
 await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
 const provider=new firebase.auth.GoogleAuthProvider();
 provider.setCustomParameters({prompt:'select_account'});
 button.onclick=async()=>{
   button.disabled=true;note.classList.remove('error');note.textContent='Choose your account in the Google window.';
   try{await auth.signInWithPopup(provider)}catch(error){failure(error)}
 };
 by('ffExit').onclick=async()=>{
   if(by('admissionForm')&&!await (typeof window.ffConfirm==='function'?window.ffConfirm('Sign out and clear this form?',{title:'Sign out?',confirmText:'Sign out',cancelText:'Stay',tone:'warn'}):Promise.resolve(window.confirm('Sign out and clear this form?'))))return;
   try{await auth.signOut()}catch{await (typeof window.ffAlert==='function'?window.ffAlert('Could not sign out. Please try again.',{title:'Sign out failed',tone:'error'}):Promise.resolve(window.alert('Could not sign out. Please try again.')))}
 };
 auth.onAuthStateChanged(state,failure);
}
window.addEventListener('pageshow',event=>{if(event.persisted){hide();location.reload()}});
window.addEventListener('pagehide',hide);
init().catch(failure);
})();

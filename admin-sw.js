// Online-only admin app. No HTML, credentials or student data are cached here.
importScripts('/ff-firebase-app-compat.js','/ff-firebase-auth-compat.js');
const appConfig = {
  apiKey: "AIzaSyAXTPxNngR3i6wwJv6kfNqJn6jrjKLQgHk",
  authDomain: "fluent-future-academy.firebaseapp.com",
  projectId: "fluent-future-academy",
  storageBucket: "fluent-future-academy.firebasestorage.app",
  messagingSenderId: "228748850828",
  appId: "1:228748850828:web:06e285e99cdc1eca9f2da9",
  databaseURL: "https://fluent-future-academy-default-rtdb.asia-southeast1.firebasedatabase.app"
};

firebase.initializeApp(appConfig);
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>e.waitUntil((async()=>{
 const user=await new Promise(resolve=>{
  const off=firebase.auth().onAuthStateChanged(u=>{off();resolve(u)},()=>resolve(null));
 });
 if(!user||!await self.registration.pushManager.getSubscription())return;
 await user.getIdToken();
 if(!firebase.auth().currentUser)return;
 await self.registration.showNotification('Fluent Future Admin',{
  body:'Admission access · Open the admin panel to review requests.',
  icon:'/admin-192.png',tag:'ff-access',renotify:true
 });
})()));
self.addEventListener('notificationclick',e=>{
 e.notification.close();
 e.waitUntil((async()=>{
  const tabs=await self.clients.matchAll({type:'window'});
  const tab=tabs.find(x=>new URL(x.url).pathname==='/admin.html');
  if(tab){await tab.focus();tab.postMessage('openRequests');return}
  await self.clients.openWindow('/admin.html#requests');
 })());
});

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
// Chrome counts a fetch handler as "installable"; this one always falls through to the network.
self.addEventListener('fetch',()=>{});
self.addEventListener('push',e=>e.waitUntil((async()=>{
 const user=await new Promise(resolve=>{
  const off=firebase.auth().onAuthStateChanged(u=>{off();resolve(u)},()=>resolve(null));
 });
 if(!user||!await self.registration.pushManager.getSubscription())return;
 await user.getIdToken();
 if(!firebase.auth().currentUser)return;
 // Optional payload from the push Worker: {title, body, tag, url}. Falls back to the original text.
 let p={};try{p=e.data?.json()||{}}catch{}
 const str=(v,n)=>typeof v==='string'?v.slice(0,n):'';
 const url=/^\/admin\.html(#[a-z-]{0,32})?$/.test(p.url||'')?p.url:'/admin.html#requests';
 await self.registration.showNotification(str(p.title,80)||'Fluent Future Admin',{
  body:str(p.body,160)||'Admission access · Open the admin panel to review requests.',
  icon:'/admin-192.png',badge:'/admin-192.png',tag:str(p.tag,40)||'ff-access',renotify:true,
  vibrate:[120,60,120],data:{url}
 });
})()));
self.addEventListener('notificationclick',e=>{
 e.notification.close();
 const url=e.notification.data?.url||'/admin.html#requests';
 e.waitUntil((async()=>{
  const tabs=await self.clients.matchAll({type:'window'});
  const tab=tabs.find(x=>new URL(x.url).pathname==='/admin.html');
  if(tab){await tab.focus();tab.postMessage('openRequests');return}
  await self.clients.openWindow(url);
 })());
});

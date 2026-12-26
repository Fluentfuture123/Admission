// Online-only admin app. No HTML, credentials or student data are cached here.
importScripts('/ff-firebase-app-compat.js','/ff-firebase-auth-compat.js','/ff-firebase-database-compat.js');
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
// Reads the newest pending request (the admin is already signed in here) so the alert can name the parent.
async function latestRequest(){
 try{
  const snap=await Promise.race([firebase.database().ref('accessRequests').once('value'),new Promise((_,no)=>setTimeout(no,4500))]);
  const list=Object.values(snap.val()||{}).filter(x=>x&&x.status==='pending').sort((a,b)=>(b.at||0)-(a.at||0));
  if(!list.length)return null;
  const x=list[0],more=list.length-1,str=(v,n)=>typeof v==='string'?v.slice(0,n):'';
  return {
   title:'New admission request',
   body:[str(x.name,60),str(x.phone,24)].filter(Boolean).join(' · ')+(more?'\n+'+more+' more waiting for approval':'\nTap to review and approve')
  };
 }catch{return null}
}
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
// Chrome only installs this as a real app when the worker answers fetches. It always asks the network; nothing is cached.
self.addEventListener('fetch',e=>{if(e.request.cache==='only-if-cached'&&e.request.mode!=='same-origin')return;e.respondWith(fetch(e.request))});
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
 const url=/^\/admin(\.html)?(#[a-z-]{0,32})?$/.test(p.url||'')?p.url:'/admin.html#requests';
 const info=p.title||p.body?null:await latestRequest();
 await self.registration.showNotification(str(p.title,80)||info?.title||'Fluent Future Admin',{
  body:str(p.body,160)||info?.body||'Admission access · Open the admin panel to review requests.',
  icon:'/admin-icon-192.png',badge:'/admin-badge-2.png',tag:str(p.tag,40)||'ff-access',renotify:true,
  vibrate:[120,60,120],data:{url}
 });
})()));
self.addEventListener('notificationclick',e=>{
 e.notification.close();
 const url=e.notification.data?.url||'/admin.html#requests';
 e.waitUntil((async()=>{
  const tabs=await self.clients.matchAll({type:'window'});
  const tab=tabs.find(x=>['/admin','/admin.html'].includes(new URL(x.url).pathname));
  if(tab){await tab.focus();tab.postMessage('openRequests');return}
  await self.clients.openWindow(url);
 })());
});

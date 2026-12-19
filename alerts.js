(()=>{
'use strict';
let promptEvent;
const scope='/admin',key='ff-admin-alert-id';
const status=m=>{const el=document.querySelector('#pushStatus');if(el)el.textContent=m;window.dispatchEvent(new CustomEvent('ff-alert-status',{detail:m}))};
const ready='serviceWorker' in navigator?navigator.serviceWorker.register('/admin-sw.js',{scope,updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).catch(()=>null):Promise.resolve(null);
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e});
window.ffInstall=async()=>{
 if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)return status('Already running as an app.');
 if(!promptEvent)return status('Open admin.html in Chrome and choose Install app, or use Safari → Share → Add to Home Screen.');
 await promptEvent.prompt();promptEvent=null;
};
window.ffDigest=async str=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str))),n=>n.toString(16).padStart(2,'0')).join('');
async function service(url,op,body){
 if(!/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(url))throw Error('Save your Worker address first.');
 const res=await fetch(url+'/'+op,{method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error'});
 if(!res.ok)throw Error('Check the notification Worker and its DB binding.');
 return res.json();
}
window.ffServerKey=async url=>{
 const {key}=await service(url,'key');
 if(!/^[A-Za-z0-9_-]{87}$/.test(key))throw Error('Invalid push server key');
 return Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0));
};
window.ffStopAlerts=async(remove=false)=>{
 let id;
 try{id=localStorage.getItem(key);localStorage.removeItem(key)}catch{}
 const tasks=[];
 if(remove&&id)tasks.push(firebase.database().ref('alertDevices/'+id).remove());
 if('serviceWorker' in navigator)tasks.push((async()=>{
  const reg=await navigator.serviceWorker.getRegistration('/admin.html');
  if(!reg||new URL(reg.scope).pathname!==scope)return;
  try{for(const n of await reg.getNotifications())n.close()}catch{}
  const sub=await reg.pushManager?.getSubscription();if(sub)await sub.unsubscribe();
 })());
 await Promise.race([Promise.allSettled(tasks),new Promise(resolve=>setTimeout(resolve,2400))]);
};
window.ffAlerts=async(op,db,url)=>{
 if(op==='disable'){await window.ffStopAlerts(true);return status('Alerts turned off on this device.')}
 if(!(matchMedia('(display-mode: standalone)').matches||navigator.standalone))return status('Install the admin app first and open it from your Home Screen.');
 if(!('PushManager' in window)||!('Notification' in window))return status('Install this admin app on a supported phone and open it from the Home Screen.');
 if(await Notification.requestPermission()!=='granted')return status('Allow notifications in your browser and phone settings.');
 const reg=await Promise.race([ready,new Promise(ok=>setTimeout(()=>ok(null),6000))]);if(!reg)throw Error('Admin service worker unavailable. Reload admin.html.');
 if((await db.ref('alertService').once('value')).val()!==url)throw Error('Save the Worker URL first.');
 const publicKey=await window.ffServerKey(url);
 await window.ffStopAlerts(true);
 const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey});
 const id=Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join('');
 const owner=firebase.auth().currentUser.uid;
 try{
  localStorage.setItem(key,id);
  await db.ref('alertDevices/'+id).set({owner,digest:await window.ffDigest(sub.endpoint)});
  await service(url,'register',{id,endpoint:sub.endpoint});
  if(firebase.auth().currentUser?.uid!==owner)throw Error('Please sign in again.');
  status('Alerts enabled. Check for a test notification on this device.');
 }catch(err){await window.ffStopAlerts(true);throw err}
};
})();

/* Fluent Future admin — app behaviour when installed:
   • bottom dock for the main sections (phones)
   • one-tap notification setup, and automatic re-subscribe after a reinstall */
(()=>{
'use strict';
const standalone=['standalone','fullscreen','minimal-ui'].some(m=>matchMedia('(display-mode: '+m+')').matches)||navigator.standalone===true;
if(!standalone)return;
document.documentElement.classList.add('ff-app');
const $=s=>document.querySelector(s);

/* ---------- bottom dock ---------- */
const items=[['Overview','Home','clipboard-list'],['Students','Students','user'],['Attendance','Attendance','check-circle'],['Access Requests','Requests','mail']];
const dock=document.createElement('nav');dock.id='ffDock';dock.setAttribute('aria-label','Main sections');
function buildDock(){
  const sel=$('#tabs select');if(!sel)return;
  const have=new Set([...sel.options].map(o=>o.value));
  const list=items.filter(([t])=>have.has(t));
  dock.replaceChildren();
  for(const [tab,label,icon] of list){
    const b=document.createElement('button');b.type='button';b.dataset.tab=tab;
    b.innerHTML=(window.FFIcons?FFIcons.svg(icon,{stroke:1.9}):'')+'<span></span>';
    b.lastChild.textContent=label;
    if(sel.value===tab)b.setAttribute('aria-current','page');
    dock.append(b);
  }
  const scan=document.createElement('button');scan.type='button';scan.dataset.scan='1';
  scan.innerHTML=(window.FFIcons?FFIcons.svg('ticket',{stroke:1.9}):'')+'<span>Scanner</span>';
  dock.append(scan);
}
dock.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.scan){window.open('/scan.html','_blank','noopener');return}
  const sel=$('#tabs select');if(!sel)return;
  sel.value=b.dataset.tab;sel.dispatchEvent(new Event('change',{bubbles:true}));
});
document.body.append(dock);
const tabs=$('#tabs');
if(tabs)new MutationObserver(buildDock).observe(tabs,{childList:true,subtree:true});
buildDock();

/* ---------- notifications ---------- */
const note=document.createElement('section');note.id='ffNote';note.setAttribute('aria-live','polite');
$('.container')?.prepend(note);
const SKIP='ff-push-skip',say=(t,s,btns)=>{
  note.replaceChildren();
  const box=document.createElement('div');box.className='txt';
  const b=document.createElement('b');b.textContent=t;const sp=document.createElement('span');sp.textContent=s;box.append(b,sp);note.append(box);
  for(const [label,cls,fn] of btns||[]){const x=document.createElement('button');x.type='button';x.textContent=label;if(cls)x.className=cls;x.onclick=fn;note.append(x)}
  note.classList.add('show');
};
const hide=()=>note.classList.remove('show');
async function state(){
  if(!('Notification' in window)||!('PushManager' in window)||!navigator.serviceWorker)return 'unsupported';
  if(Notification.permission==='denied')return 'denied';
  let sub=null;
  try{sub=await(await navigator.serviceWorker.getRegistration('/admin.html'))?.pushManager?.getSubscription()}catch{}
  const id=(()=>{try{return localStorage.getItem('ff-admin-alert-id')}catch{}})();
  if(Notification.permission==='granted'&&sub&&id)return 'on';
  return Notification.permission==='granted'?'resub':'ask';
}
async function enable(){
  say('Turning on notifications…','Please wait.');
  try{
    const db=firebase.database(),url=(await db.ref('alertService').once('value')).val();
    if(!url){say('Notification server not set up','Open Access Requests → Alerts and save the Worker address once, then try again.',[['Close','',hide]]);return}
    await window.ffAlerts('enable',db,url);
  }catch(err){say('Could not turn on notifications',err.message||'Try again.',[['Try again','go',enable],['Later','',later]])}
}
function later(){try{localStorage.setItem(SKIP,String(Date.now()))}catch{}hide()}
addEventListener('ff-alert-status',e=>{
  const m=String(e.detail||'');
  if(/enabled/i.test(m)){say('Notifications are on','New admission requests will alert this phone, even when the app is closed.',[['Done','go',hide]]);setTimeout(hide,6000)}
  else if(/allow notifications/i.test(m))say('Notifications are blocked','Allow notifications for this app in your phone settings, then tap Try again.',[['Try again','go',enable],['Later','',later]]);
});
async function onboard(){
  const s=await state();
  if(s==='on'||s==='unsupported')return;
  if(s==='denied'){return}
  if(s==='resub'){try{const db=firebase.database(),url=(await db.ref('alertService').once('value')).val();if(url)await window.ffAlerts('enable',db,url)}catch{}return}
  let skipped=0;try{skipped=Number(localStorage.getItem(SKIP))||0}catch{}
  if(Date.now()-skipped<3*864e5)return;
  say('Get alerts on this phone','Know the moment a new admission request arrives, like any other app.',[['Turn on','go',enable],['Later','',later]]);
}
let tries=0;
const wait=setInterval(()=>{
  const ready=window.staffRole==='admin'&&$('#authChecking')?.classList.contains('hidden');
  if(ready){clearInterval(wait);onboard().catch(()=>{})}
  else if(++tries>120)clearInterval(wait);
},500);
})();

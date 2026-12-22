'use strict';
const API='https://fluent-otp.fluentfutureacademylk.workers.dev';
const $=s=>document.querySelector(s);
// Public web config (not a secret). A separate app name keeps admin logins untouched.
const app=firebase.initializeApp({apiKey:'AIzaSyAXTPxNngR3i6wwJv6kfNqJn6jrjKLQgHk',authDomain:'fluent-future-academy.firebaseapp.com',projectId:'fluent-future-academy',appId:'1:228748850828:web:06e285e99cdc1eca9f2da9',databaseURL:'https://fluent-future-academy-default-rtdb.asia-southeast1.firebasedatabase.app'},'portal');
const auth=app.auth(),db=app.database();
const SUBJECTS=['Maths','Science','Geography','Tamil','English'];
let goal='portal',email='',timer,expiry,refs=[],data={},tab='Marks',month=new Date().toLocaleDateString('sv-SE').slice(0,7);
const el=(tag,props={},...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids.filter(k=>k!=null));return n};
const safe=u=>/^https:\/\//.test(u||'')?u:'';
const list=o=>Object.values(o||{});
const view=id=>{for(const v of ['landing','gateway','admit','portal','wait'])$('#'+v).hidden=v!==id};
const key=()=>email.replace(/\./g,',');

/* ---------- OTP login ---------- */
const boxes=Array.from({length:6},(_,i)=>el('input',{inputMode:'numeric',maxLength:6,ariaLabel:'Digit '+(i+1),autocomplete:i?'off':'one-time-code'}));
$('#boxes').append(...boxes);
const fill=(i,t)=>{const d=t.replace(/\D/g,'');if(!d){boxes[i].value='';return}[...d.slice(0,6-i)].forEach((c,j)=>boxes[i+j].value=c);boxes[Math.min(i+d.length,5)].focus()};
boxes.forEach((b,i)=>{b.oninput=()=>fill(i,b.value);b.onkeydown=e=>{if(e.key==='Backspace'&&!b.value&&i)boxes[i-1].focus()};b.onpaste=e=>{e.preventDefault();fill(0,e.clipboardData.getData('text'))}});
async function api(path,body){
  let r;try{r=await fetch(API+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)})}catch{throw Error('Network problem. Try again.')}
  const d=await r.json().catch(()=>({}));
  if(!r.ok){if(d.retryAfter)countdown(d.retryAfter);throw Error(d.error||'Please try again.')}
  return d;
}
function countdown(s){
  clearInterval(timer);const b=$('#resend');
  const tick=()=>{b.disabled=s>0;b.textContent=s>0?'Resend in '+s+'s':'Resend';if(s--<=0)clearInterval(timer)};
  tick();timer=setInterval(tick,1000);
}
async function busy(form,msg,fn){
  const b=form.querySelector('.go');b.disabled=true;const old=b.textContent;b.textContent='Please wait…';$(msg).textContent='';
  try{await fn()}catch(e){$(msg).textContent=e.message}finally{b.disabled=false;b.textContent=old}
}
async function send(){
  email=$('#email').value.trim().toLowerCase();
  if(!/^[a-z0-9._+-]+@gmail\.com$/.test(email))throw Error('Enter a valid @gmail.com address.');
  await api('/send-otp',{email});
  $('#mailForm').hidden=true;$('#codeForm').hidden=false;boxes.forEach(b=>b.value='');boxes[0].focus();countdown(60);
}
$('#mailForm').onsubmit=e=>{e.preventDefault();busy(e.target,'#loginMsg',send)};
$('#resend').onclick=()=>send().catch(e=>$('#loginMsg').textContent=e.message);
$('#codeForm').onsubmit=e=>{e.preventDefault();busy(e.target,'#loginMsg',async()=>{
  const d=await api('/verify-otp',{email,otp:boxes.map(b=>b.value).join('')});
  if(!d.firebaseToken)throw Error('Login server is not fully set up.');
  await auth.setPersistence('session');await auth.signInWithCustomToken(d.firebaseToken);
  $('#login').close();await open();
})};

/* ---------- navigation and session ---------- */
function stop(){refs.forEach(r=>r.off());refs=[];data={};clearTimeout(expiry)}
async function logout(){stop();await auth.signOut();$('#portal').replaceChildren();$('#form').reset();view('gateway')}
async function open(){
  const u=auth.currentUser,c=u&&(await u.getIdTokenResult()).claims;
  if(!c?.portalEmail||c.portalExp*1000<Date.now()){
    if(u)await logout();
    $('#mailForm').hidden=false;$('#codeForm').hidden=true;$('#loginMsg').textContent='';return $('#login').showModal();
  }
  stop();email=c.portalEmail;expiry=setTimeout(logout,c.portalExp*1000-Date.now());view('wait');
  const watch=(path,fn)=>{const r=db.ref(path+'/'+key());refs.push(r);r.on('value',s=>fn(s.val()),()=>{view(goal);(goal==='admit'?$('#formMsg'):$('#portal')).textContent='Could not load your records. Log out and try again.'})};
  if(goal==='admit')watch('admissionRequests',v=>{
    view('admit');const f=$('#form');f.email.value=email;
    $('#status').hidden=!v;$('#status').textContent=v?'Request status: '+v.status:'';
    f.querySelector('.go').hidden=!!v;
  });
  else watch('portal',v=>{data=v||{};view('portal');render()});
}
$('#start').onclick=()=>view('gateway');
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{goal=b.dataset.go;open()});
document.querySelector('[data-out]').onclick=logout;
$('#close').onclick=()=>$('#login').close();$('#shut').onclick=()=>$('#viewer').close();

/* ---------- admission form ---------- */
$('[name=grade]').append(...Array.from({length:10},(_,i)=>el('option',{textContent:'Grade '+(i+1)})));
$('#subjects').append(...SUBJECTS.map(s=>el('label',{},el('input',{type:'checkbox',name:'subject',value:s}),' '+s)));
$('#form').onsubmit=e=>{e.preventDefault();busy(e.target,'#formMsg',async()=>{
  const f=new FormData(e.target),subjects=f.getAll('subject');
  if(!subjects.length)throw Error('Choose at least one subject.');
  await db.ref('admissionRequests/'+key()).set({name:f.get('name').trim(),grade:f.get('grade'),subjects,email,phone:f.get('phone'),mode:f.get('mode'),status:'pending',createdAt:firebase.database.ServerValue.TIMESTAMP})
    .catch(()=>{throw Error('Could not submit. Try again.')});
})};

/* ---------- files: preview and download ---------- */
function preview(url,title){
  const pdf=/\.pdf($|\?|%3F)/i.test(url),node=el(pdf?'iframe':'img',{src:url,title,alt:title});
  if(!pdf)node.onclick=()=>node.classList.toggle('zoom');
  $('#viewer .stage').replaceChildren(node);$('#dl').onclick=()=>download(url,title);$('#viewer').showModal();
}
async function download(url,name){
  try{const r=await fetch(url);if(!r.ok)throw 0;const b=await r.blob();const a=el('a',{href:URL.createObjectURL(b),download:name+'.'+(b.type.split('/')[1]||'file')});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
  catch{window.open(url,'_blank','noopener')}
}
const fileBtn=(url,name,label='Download')=>safe(url)?el('button',{textContent:label,onclick:()=>download(url,name)}):null;

/* ---------- tabs ---------- */
const card=(...k)=>el('div',{className:'card'},...k);
const text=(t,v)=>el(t,{textContent:v??''});
const items=(arr,empty,make)=>arr.length?el('div',{className:'grid'},...arr.map(make)):card(text('p',empty));
const table=(head,rows)=>el('div',{className:'card scroll'},el('table',{},el('tr',{},...head.map(h=>text('th',h))),...rows.map(r=>el('tr',{},...r.map(c=>c instanceof Node?el('td',{},c):text('td',c??'—'))))));
const TABS={
  Marks(){
    const m=Object.entries(data.marks||{});if(!m.length)return card(text('p','No marks published yet'));
    return el('div',{className:'grid'},...m.map(([s,x])=>{
      const t=[x.term1,x.term2,x.term3],got=t.filter(v=>typeof v==='number'),total=got.reduce((a,b)=>a+b,0),avg=got.length?Math.round(total/got.length):null;
      const g=avg==null?'—':avg>=75?'A':avg>=65?'B':avg>=50?'C':avg>=35?'S':'W';
      return card(text('h3',s),el('span',{className:'tag',textContent:'Grade '+g}),text('p','Total '+total+' · Average '+(avg??'—')),
        ...t.map((v,i)=>{const bar=el('i');bar.style.width=Math.max(0,Math.min(100,v||0))*.7+'%';return el('div',{className:'bar'},'T'+(i+1),bar,String(v??'—'))}),text('p',x.remarks))}));
  },
  Certificates:()=>items(list(data.certificates),'No certificates uploaded yet',c=>card(text('h3',c.title),text('p',c.date),safe(c.url)?el('button',{textContent:'Preview',onclick:()=>preview(c.url,c.title||'certificate')}):null,' ',fileBtn(c.url,c.title||'certificate'))),
  Gallery:()=>items(list(data.images).filter(i=>safe(i.url)),'No images uploaded yet',i=>card(el('img',{className:'thumb',src:i.url,alt:i.caption||'',loading:'lazy',onclick:()=>preview(i.url,i.caption||'image')}),text('p',i.caption),fileBtn(i.url,i.caption||'image'))),
  Attendance(){
    const a=data.attendance||{},[y,m]=month.split('-').map(Number),days=new Date(y,m,0).getDate();
    const marks=Array.from({length:days},(_,i)=>a[month+'-'+String(i+1).padStart(2,'0')]);
    const n=marks.filter(Boolean).length,p=marks.filter(v=>v==='P').length;
    return card(el('input',{type:'month',value:month,onchange:e=>{month=e.target.value||month;render()}}),text('h3',n?Math.round(p/n*100)+'% present ('+p+' of '+n+')':'No attendance recorded this month'),
      el('div',{className:'cal'},...['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=>text('small',d)),...Array.from({length:new Date(y,m-1,1).getDay()},()=>el('span')),
      ...marks.map((v,i)=>el('b',{className:v||'',textContent:i+1,title:v==='P'?'Present':v==='A'?'Absent':''}))),text('p','Green: present · Red: absent'));
  },
  Fees:()=>list(data.fees).length?table(['Month','Amount (LKR)','Status','Receipt'],list(data.fees).map(f=>[f.month,f.amount,f.status,fileBtn(f.receiptUrl,'receipt-'+f.month)])):card(text('p','No payment records yet')),
  Classes:()=>el('div',{},items(list(data.schedule),'No upcoming classes',c=>card(text('h3',c.subject),text('p',c.date+' · '+c.time),text('p',c.mode))),
    items(list(data.materials),'No study materials yet',h=>card(text('h3',h.title),text('p',h.due?'Due '+h.due:''),fileBtn(h.url,h.title||'material')))),
  Notices:()=>items(list(data.announcements),'No announcements',a=>card(text('h3',a.title),text('small',a.date),text('p',a.message)))
};
function render(){
  const p=data.profile,out=el('button',{textContent:'Logout',onclick:logout});
  if(!p)return $('#portal').replaceChildren(card(text('h2','No student record yet'),text('p','Nothing is linked to '+email+'. Contact the academy: 076 89 80 815.'),out));
  $('#portal').replaceChildren(
    card(el('div',{className:'head'},safe(p.photoUrl)?el('img',{src:p.photoUrl,alt:''}):null,el('div',{},text('h2',p.name),text('p',[p.studentId,'Grade '+p.grade,p.mode].join(' · ')),text('p',list(p.subjects).join(', ')),el('span',{className:'tag',textContent:p.status||'Active'})),out)),
    el('nav',{},...Object.keys(TABS).map(t=>el('button',{textContent:t,ariaSelected:String(t===tab),onclick:()=>{tab=t;render()}}))),
    TABS[tab]());
}

'use strict';
/* Student profile: uses the SAME Google login as the rest of the site (no second login).
   Read-only view of portal/<gmail key>; only the registered Gmail can open it. */
const $=s=>document.querySelector(s);
const app=firebase.initializeApp({
  apiKey:'AIzaSyAXTPxNngR3i6wwJv6kfNqJn6jrjKLQgHk',
  authDomain:window.ffAcademyDomain===true?'auth.fluentfuture.edu.lk':'fluent-future-academy.firebaseapp.com',
  projectId:'fluent-future-academy',appId:'1:228748850828:web:06e285e99cdc1eca9f2da9',
  databaseURL:'https://fluent-future-academy-default-rtdb.asia-southeast1.firebasedatabase.app'});
const auth=app.auth(),db=app.database();
let email='',ref=null,data=null,tab='Marks',month=new Date().toLocaleDateString('sv-SE').slice(0,7);
const el=(tag,props={},...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids.filter(k=>k!=null&&k!==false));return n};
const safe=u=>/^https:\/\//.test(u||'')?u:'';
const list=o=>Object.values(o||{});
const key=e=>e.toLowerCase().replace(/\./g,',');
const show=id=>{for(const v of ['wait','auth','nofile','portal'])$('#'+v).hidden=v!==id;$('#logout').hidden=!['nofile','portal'].includes(id)};

/* ---------- session ---------- */
function stop(){ref?.off();ref=null;data=null}
async function logout(){stop();await auth.signOut()}
$('#logout').onclick=logout;
$('#switch').onclick=async()=>{await logout();location.href='index.html'};
auth.onAuthStateChanged(async user=>{
  stop();
  if(!user)return show('auth');
  show('wait');
  const google=user.providerData.some(p=>p.providerId==='google.com');
  if(!google||!user.email){await auth.signOut();return}
  email=user.email.toLowerCase();
  ref=db.ref('portal/'+key(email));
  ref.on('value',s=>{data=s.val();data?.profile?(show('portal'),render()):(show('nofile'),$('#nofileText').textContent='You are signed in as '+email+', but no student profile is linked to this Gmail yet. Please complete the admission form first.')},
    ()=>{show('nofile');$('#nofileText').textContent='We could not load your records. Log out and try again.'});
});

/* ---------- files ---------- */
function preview(url,title){
  const pdf=/\.pdf($|\?|%3F)/i.test(url),node=el(pdf?'iframe':'img',{src:url,title,alt:title});
  if(!pdf)node.onclick=()=>node.classList.toggle('zoom');
  $('#viewer .stage').replaceChildren(node);$('#dl').onclick=e=>{e.preventDefault();download(url,title)};$('#viewer').showModal();
}
async function download(url,name){
  try{const r=await fetch(url);if(!r.ok)throw 0;const b=await r.blob();const a=el('a',{href:URL.createObjectURL(b),download:name+'.'+(b.type.split('/')[1]||'file')});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
  catch{window.open(url,'_blank','noopener')}
}
$('#shut').onclick=()=>$('#viewer').close();
const fileBtn=(url,name,label='Download')=>safe(url)?el('button',{className:'ghost',textContent:label,onclick:()=>download(url,name)}):null;

/* ---------- views ---------- */
const text=(t,v,c='')=>el(t,{textContent:v??'',className:c});
const card=(...k)=>el('div',{className:'glass card'},...k);
const empty=(icon,msg)=>el('div',{className:'glass card empty'},el('span',{className:'big',textContent:icon}),text('p',msg));
const items=(arr,icon,msg,make)=>arr.length?el('div',{className:'grid'},...arr.map(make)):empty(icon,msg);
const table=(head,rows)=>el('div',{className:'glass card scroll'},el('table',{},el('tr',{},...head.map(h=>text('th',h))),...rows.map(r=>el('tr',{},...r.map(c=>c instanceof Node?el('td',{},c):text('td',c??'—'))))));
const gradeOf=a=>a==null?'—':a>=75?'A':a>=65?'B':a>=50?'C':a>=35?'S':'W';
const avgOf=x=>{const g=[x.term1,x.term2,x.term3].filter(v=>typeof v==='number');return g.length?g.reduce((a,b)=>a+b,0)/g.length:null};
const TABS={
  Marks(){
    const m=Object.entries(data.marks||{});if(!m.length)return empty('📝','No marks published yet');
    return el('div',{className:'grid'},...m.map(([s,x])=>{
      const t=[x.term1,x.term2,x.term3],a=avgOf(x),total=t.reduce((p,v)=>p+(typeof v==='number'?v:0),0);
      return card(el('span',{className:'grade',textContent:gradeOf(a)}),text('h3',s),text('p','Total '+total+' · Average '+(a==null?'—':Math.round(a)),'sub'),
        ...t.map((v,i)=>{const bar=el('i');bar.style.width=Math.max(0,Math.min(100,v||0))+'%';return el('div',{className:'bar'},text('span','T'+(i+1)),el('span',{className:'track'},bar),text('span',v??'—'))}),
        x.remarks?text('p','“'+x.remarks+'”'):null)}));
  },
  Certificates:()=>items(list(data.certificates),'🎓','No certificates uploaded yet',c=>card(text('h3',c.title),text('p',c.date,'sub'),el('div',{className:'actions'},safe(c.url)?el('button',{className:'primary',textContent:'Preview',onclick:()=>preview(c.url,c.title||'certificate')}):null,fileBtn(c.url,c.title||'certificate')))),
  Gallery:()=>items(list(data.images).filter(i=>safe(i.url)),'🖼️','No images uploaded yet',i=>card(el('img',{className:'thumb',src:i.url,alt:i.caption||'Uploaded image',loading:'lazy',onclick:()=>preview(i.url,i.caption||'image')}),text('p',i.caption),el('div',{className:'actions'},fileBtn(i.url,i.caption||'image')))),
  Attendance(){
    const a=data.attendance||{},[y,m]=month.split('-').map(Number),days=new Date(y,m,0).getDate();
    const marks=Array.from({length:days},(_,i)=>a[month+'-'+String(i+1).padStart(2,'0')]);
    const n=marks.filter(Boolean).length,p=marks.filter(v=>v==='P').length;
    return card(el('div',{className:'monthbar'},text('h3',n?Math.round(p/n*100)+'% present · '+p+' of '+n+' days':'No attendance recorded this month'),el('input',{type:'month',value:month,ariaLabel:'Month',onchange:e=>{month=e.target.value||month;render()}})),
      el('div',{className:'cal'},...['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=>text('small',d)),...Array.from({length:new Date(y,m-1,1).getDay()},()=>el('span')),
        ...marks.map((v,i)=>el('b',{className:v||'',textContent:i+1,title:v==='P'?'Present':v==='A'?'Absent':''}))),text('p','Green: present · Red: absent','sub'));
  },
  Fees:()=>list(data.fees).length?table(['Month','Amount (LKR)','Status','Receipt'],list(data.fees).map(f=>[f.month,f.amount,el('span',{className:'badge'+(f.status==='Paid'?'':' warn'),textContent:f.status||'Pending'}),fileBtn(f.receiptUrl,'receipt-'+f.month)])):empty('💳','No payment records yet'),
  Classes(){
    const cls=list(data.schedule).map(c=>card(text('h3',c.subject),text('p',[c.date,c.time].filter(Boolean).join(' · ')),text('p',c.mode,'sub')));
    const mat=list(data.materials).map(h=>card(text('h3',h.title),text('p',h.due?'Due '+h.due:'Study material','sub'),el('div',{className:'actions'},fileBtn(h.url,h.title||'material'))));
    return cls.length+mat.length?el('div',{className:'grid'},...cls,...mat):empty('📅','No upcoming classes or study materials');
  },
  Notices:()=>items(list(data.announcements),'📣','No announcements',a=>card(text('h3',a.title),text('p',a.date,'sub'),text('p',a.message)))
};
function stats(){
  const att=Object.values(data.attendance||{}),p=att.filter(v=>v==='P').length;
  const avgs=Object.values(data.marks||{}).map(avgOf).filter(v=>v!=null),avg=avgs.length?Math.round(avgs.reduce((a,b)=>a+b,0)/avgs.length):null;
  const due=list(data.fees).filter(f=>f.status!=='Paid').length;
  return [['📊',avg==null?'—':avg,'Average marks'],['✅',att.length?Math.round(p/att.length*100)+'%':'—','Attendance'],['🎓',list(data.certificates).length,'Certificates'],['💳',due,'Fees pending']];
}
function render(){
  const p=data.profile,name=p.name||'Student';
  $('#portal').replaceChildren(
    el('div',{className:'hero'},el('div',{className:'who'},
      safe(p.photoUrl)?el('img',{className:'avatar',src:p.photoUrl,alt:name}):el('div',{className:'avatar',textContent:name.charAt(0).toUpperCase()}),
      el('div',{},text('h2',name),text('p',[p.studentId,p.grade?'Grade '+p.grade:'',p.mode].filter(Boolean).join(' · ')),
        el('div',{className:'chips'},...list(p.subjects).map(s=>text('span',s,'chip')),text('span',p.status||'Active','chip ok'))))),
    el('div',{className:'stats'},...stats().map(([i,v,l])=>el('div',{className:'glass stat'},text('span',i,'ico'),el('div',{},text('b',v),text('small',l))))),
    el('nav',{className:'glass'},...Object.keys(TABS).map(t=>el('button',{textContent:t,ariaSelected:String(t===tab),onclick:()=>{tab=t;render()}}))),
    TABS[tab]());
}

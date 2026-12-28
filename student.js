'use strict';
/* Parent profile. Login = Gmail + 6-digit code (Cloudflare Worker). The Worker returns only the records
   that belong to that Gmail. The session stays on this phone until the parent taps Log out. */
const API='https://fluent-otp.fluentfutureacademylk.workers.dev';
const KEY='ff-parent-session';
const $=s=>document.querySelector(s);
let token=read(),email='',timer,family=[],child=0,tab='Marks',month=new Date().toLocaleDateString('sv-SE').slice(0,7);
function read(){try{return localStorage.getItem(KEY)||''}catch{return ''}}
function keep(t){token=t;try{t?localStorage.setItem(KEY,t):localStorage.removeItem(KEY)}catch{}}
const el=(tag,props={},...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids.filter(k=>k!=null&&k!==false));return n};
const show=id=>{for(const v of ['wait','auth','nofile','portal'])$('#'+v).hidden=v!==id;$('#logout').hidden=!['nofile','portal'].includes(id)};
const say=t=>$('#msg').textContent=t||'';
const safe=u=>/^https:\/\//.test(u||'')||/^data:image\/jpeg;base64,/.test(u||'')?u:'';

/* ---------- code boxes ---------- */
const boxes=Array.from({length:6},(_,i)=>el('input',{inputMode:'numeric',maxLength:6,autocomplete:i?'off':'one-time-code',ariaLabel:'Digit '+(i+1)}));
$('#boxes').append(...boxes);
let verifying=false;
const fill=(i,t)=>{const d=t.replace(/\D/g,'');if(!d){boxes[i].value='';return}[...d.slice(0,6-i)].forEach((c,j)=>boxes[i+j].value=c);boxes[Math.min(i+d.length,5)].focus();if(boxes.every(b=>b.value)&&!verifying)$('#codeForm').requestSubmit()};
boxes.forEach((b,i)=>{b.oninput=()=>fill(i,b.value);b.onkeydown=e=>{if(e.key==='Backspace'&&!b.value&&i)boxes[i-1].focus()};b.onpaste=e=>{e.preventDefault();fill(0,e.clipboardData.getData('text'))}});

async function call(path,body,auth){
  let r;
  try{r=await fetch(API+path,{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})},body:JSON.stringify(body||{}),signal:AbortSignal.timeout(20000)})}
  catch{throw Object.assign(Error('No internet connection. Try again.'),{offline:true})}
  const d=await r.json().catch(()=>({}));
  if(!r.ok){if(d.retryAfter)countdown(d.retryAfter);throw Object.assign(Error(d.error||'Please try again.'),{status:r.status})}
  return d;
}
function countdown(s){
  clearInterval(timer);const b=$('#resend');
  const tick=()=>{b.disabled=s>0;b.textContent=s>0?'Resend code in '+s+'s':'Resend code';if(s--<=0)clearInterval(timer)};
  tick();timer=setInterval(tick,1000);
}
async function busy(form,fn){
  const b=form.querySelector('.primary'),old=b.textContent;b.disabled=true;b.textContent='Please wait…';say('');
  try{await fn()}catch(e){say(e.message)}finally{b.disabled=false;b.textContent=old}
}
async function sendCode(){
  email=$('#email').value.trim().toLowerCase();
  if(!/^[a-z0-9._+-]+@gmail\.com$/.test(email))throw Error('Enter a valid @gmail.com address.');
  await call('/send-otp',{email});
  $('#mailForm').hidden=true;$('#codeForm').hidden=false;boxes.forEach(b=>b.value='');boxes[0].focus();countdown(60);
}
$('#mailForm').onsubmit=e=>{e.preventDefault();busy(e.target,sendCode)};
$('#resend').onclick=()=>sendCode().catch(e=>say(e.message));
$('#changeMail').onclick=()=>{clearInterval(timer);$('#codeForm').hidden=true;$('#mailForm').hidden=false;say('');$('#email').focus()};
$('#codeForm').onsubmit=e=>{e.preventDefault();if(verifying)return;verifying=true;busy(e.target,async()=>{
  const otp=boxes.map(b=>b.value).join('');
  if(otp.length<6)throw Error('Enter all 6 digits.');
  try{const d=await call('/verify-otp',{email,otp});keep(d.token)}
  catch(err){if(err.status===401){boxes.forEach(b=>b.value='');boxes[0].focus()}throw err}
  await load();
}).finally(()=>{verifying=false})};

/* ---------- session ---------- */
function logout(){keep('');family=[];child=0;clearInterval(timer);$('#mailForm').hidden=false;$('#codeForm').hidden=true;$('#email').value='';say('');show('auth')}
$('#logout').onclick=logout;$('#switch').onclick=logout;
async function load(){
  show('wait');
  try{
    const d=await call('/profile',{},token);
    if(d.session)keep(d.session);
    email=d.email;family=d.children;child=Math.min(child,Math.max(0,family.length-1));
    if(!family.length){$('#nofileText').textContent='You are logged in as '+email+', but no admitted student uses this Gmail. Please use the Gmail given at admission, or fill the admission form.';return show('nofile')}
    show('portal');render();
  }catch(e){
    if(e.status===401){keep('');show('auth');say('Your login ended. Please log in again.');return}
    show('auth');say('Could not load the profile: '+e.message+' Tap Log out and try again, or call the academy.');
  }
}
if(token)load();else show('auth');

/* ---------- views ---------- */
const text=(t,v,c='')=>el(t,{textContent:v??'',className:c});
const card=(...k)=>el('div',{className:'glass card'},...k);
const empty=(icon,msg)=>el('div',{className:'glass card empty'},el('span',{className:'big',textContent:icon}),text('p',msg));
const rupees=v=>'LKR '+Number(v||0).toLocaleString('en-US');
const fmt=d=>{const x=new Date(d+'T12:00:00');return isNaN(x)?(d||''):x.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})};
const open=(href,label)=>el('a',{className:'primary btn link-btn',href,target:'_blank',rel:'noopener noreferrer',textContent:label});
const TABS={
  Marks(c){
    if(!c.exams.length)return empty('📝','No exam marks added yet');
    return el('div',{},
      card(el('div',{className:'sum'},el('span',{className:'grade',style:'float:none',textContent:c.summary.grade}),el('div',{},text('b','Average '+c.summary.average+'%'),text('p',c.summary.exams+' exam'+(c.summary.exams===1?'':'s'),'sub')))),
      el('div',{className:'grid',style:'margin-top:14px'},...c.exams.map(e=>{const bar=el('i');bar.style.width=Math.min(100,e.percent)+'%';
        return card(text('h3',e.title),text('p',fmt(e.date),'sub'),text('p',e.score+' / '+e.max+' ('+e.percent+'%)'),el('div',{className:'bar'},el('span',{className:'track'},bar)))})));
  },
  Attendance(c){
    const [y,m]=month.split('-').map(Number),days=new Date(y,m,0).getDate();
    const marks=Array.from({length:days},(_,i)=>c.attendance[month+'-'+String(i+1).padStart(2,'0')]);
    const n=marks.filter(Boolean).length,p=marks.filter(v=>v==='present'||v==='late').length,cls={present:'P',absent:'A',late:'L'};
    return card(el('div',{className:'monthbar'},text('h3',n?Math.round(p/n*100)+'% present · '+p+' of '+n+' classes':'No attendance recorded this month'),el('input',{type:'month',value:month,ariaLabel:'Month',onchange:e=>{month=e.target.value||month;render()}})),
      el('div',{className:'cal'},...['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=>text('small',d)),...Array.from({length:new Date(y,m-1,1).getDay()},()=>el('span')),
        ...marks.map((v,i)=>el('b',{className:cls[v]||'',textContent:i+1,title:v||''}))),text('p','Green: present · Amber: late · Red: absent','sub'));
  },
  Fees(c){
    const f=c.fees;
    return el('div',{},card(el('div',{className:'sum'},el('div',{},text('p','Course fee','sub'),text('b',rupees(f.total))),el('div',{},text('p','Paid','sub'),text('b',rupees(f.paid))),el('div',{},text('p','Balance','sub'),text('b',rupees(f.balance))))),
      f.receipts.length?el('div',{className:'glass card scroll',style:'margin-top:14px'},el('table',{},el('tr',{},...['Receipt','Date','Paid','Mode','Balance'].map(h=>text('th',h))),...f.receipts.map(r=>el('tr',{},text('td',r.no||'—'),text('td',fmt(r.date)),text('td',rupees(r.amount)),text('td',r.mode),text('td',rupees(r.balance))))))
        :el('div',{style:'margin-top:14px'},empty('💳','No payments recorded yet')));
  },
  Certificates(c){
    return c.certificates.length?el('div',{className:'grid'},...c.certificates.map(x=>card(text('h3',x.title),text('p',x.className,'sub'),text('p',[x.issueDate?'Issued '+fmt(x.issueDate):'',x.grade?'Grade '+x.grade:''].filter(Boolean).join(' · ')),el('div',{className:'actions'},open(x.verifyUrl,'View and verify'))))):empty('🎓','No certificates issued yet');
  },
  Timetable(c){
    const order=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
    if(!c.schedule.length)return empty('📅','No class timetable yet');
    return el('div',{className:'grid'},...order.filter(d=>c.schedule.some(s=>s.day===d)).map(d=>card(text('h3',d),...c.schedule.filter(s=>s.day===d).sort((a,b)=>String(a.start||'').localeCompare(String(b.start||''))).map(s=>el('div',{className:'day'},text('p',(s.start||'')+' – '+(s.end||'')+(s.subject?' · '+s.subject:'')),text('p',[s.teacher,s.room].filter(Boolean).join(' · '),'sub'))))));
  },
  Materials(c){
    return c.materials.length?el('div',{className:'grid'},...c.materials.map(m=>card(text('h3',m.title),text('p',fmt(m.date),'sub'),el('div',{className:'actions'},open(m.link,'Open'))))):empty('📚','No study materials yet');
  }
};
function stats(c){
  const att=Object.values(c.attendance),p=att.filter(v=>v==='present'||v==='late').length;
  return [['📊',c.summary.average==null?'—':c.summary.average+'%','Average marks'],['✅',att.length?Math.round(p/att.length*100)+'%':'—','Attendance'],['🎓',c.certificates.length,'Certificates'],['💳',rupees(c.fees.balance),'Fee balance']];
}
function avatar(p,name){
  const initial=()=>el('div',{className:'avatar',textContent:(name.trim().charAt(0)||'S').toUpperCase()});
  const src=safe(p.photo);
  if(!src)return initial();
  const img=el('img',{className:'avatar',src,alt:name,referrerPolicy:'no-referrer'});
  img.onerror=()=>img.replaceWith(initial());
  return img;
}
function render(){
  const c=family[child],p=c.profile,name=String(p.name||'Student');
  const gradeText=String(p.grade??'').trim();
  const status=String(p.status||'active').trim();
  const active=status.toLowerCase()==='active';
  $('#portal').replaceChildren(...[
    family.length>1?el('div',{className:'kids'},...family.map((k,i)=>el('button',{textContent:k.profile.name,ariaPressed:String(i===child),onclick:()=>{child=i;render()}}))):null,
    el('div',{className:'hero'},el('div',{className:'who'},
      avatar(p,name),
      el('div',{},text('h2',name),text('p',[p.admissionNumber,gradeText?(/^\d+$/.test(gradeText)?'Grade '+gradeText:gradeText):'',p.className].filter(Boolean).join(' · ')),
        el('div',{className:'chips'},...p.subjects.map(s=>text('span',s,'chip')),status?text('span',active?'Active':status.charAt(0).toUpperCase()+status.slice(1),active?'chip ok':'chip'):null)))),
    el('div',{className:'stats'},...stats(c).map(([i,v,l])=>el('div',{className:'glass stat'},text('span',i,'ico'),el('div',{},text('b',v),text('small',l))))),
    el('nav',{className:'glass'},...Object.keys(TABS).map(t=>el('button',{textContent:t,ariaSelected:String(t===tab),onclick:()=>{tab=t;render()}}))),
    TABS[tab](c)
  ].filter(Boolean));
}

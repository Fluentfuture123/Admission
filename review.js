const ffAsk=(m,o)=>typeof window.ffConfirm==='function'?window.ffConfirm(m,o):Promise.resolve(window.confirm(m));
import {esc,table} from './ui.js?v=spark5';
let db,records={},left={},invites={},mode='approval',service='',filter='pending',query='',openRequests,code='',problem='',offset=0;
const $=q=>document.querySelector(q);
const date=n=>new Date(n).toLocaleString();
const now=()=>Date.now()+offset;
const state=(k,r)=>r.status==='approved'&&(!left[k]||r.expires<=now())?(left[k]?'expired':'used'):r.status;
const btn=(op,text,cls='')=>'<button type="button" class="'+cls+'" data-do="'+op+'">'+text+'</button>';
const opt=(k,v)=>'<option value="'+k+'">'+v+'</option>';
const tell=t=>{if($('#arMsg'))$('#arMsg').textContent=t};
function selectValue(id,value){
 const el=$(id); if(!el||el.value===value)return;
 el.value=value; el.dispatchEvent(new Event('change'));
}
function sync(){
 const n=Object.values(records).filter(x=>x.status==='pending').length;
 const note=$('#pendingNotice');
 if(!note)return;
 note.hidden=!n&&!problem;
 note.innerHTML=problem?esc(problem):'<strong>'+n+' pending admission request'+(n===1?'':'s')+'</strong>'+btn('review','Review now','yes');
 note.onclick=()=>{filter='pending';query='';openRequests();if($('#arFilter')){selectValue('#arFilter',filter);$('#arSearch').value='';rows()}};
 if($('#arList')){
  selectValue('#arMode',mode);
  $('#arInvites').hidden=mode!=='invite';
  if(document.activeElement!==$('#arService'))$('#arService').value=service;
  rows();
 }
}
export function startReview(database,open){
 db=database;openRequests=open;
 for(const [key,set] of [['admissionMode',v=>mode=v||'approval'],['.info/serverTimeOffset',v=>offset=v||0],['accessRequests',v=>records=v||{}],['accessLeft',v=>left=v||{}],['inviteCodes',v=>invites=v||{}],['alertService',v=>service=v||'']]){
  db.ref(key).on('value',s=>{set(s.val());sync()},()=>{problem='Access settings unavailable. Check Firebase Rules and reload.';sync()});
 }
}
function rows(){
 const list=$('#arList');if(!list)return;
 const counts={};for(const x of Object.values(records))counts[x.phone]=(counts[x.phone]||0)+1;
 const visible=Object.entries(records).filter(([k,v])=>(filter==='all'||filter===state(k,v))&&[v.name,v.email,v.phone].join(' ').toLowerCase().includes(query.toLowerCase())).sort((a,b)=>b[1].at-a[1].at);
 const all=visible.map(([k,v])=>{
  const s=state(k,v),block=s==='blocked';
  return [esc(v.name),esc(v.email),esc(v.phone)+(counts[v.phone]>1?' • Duplicate':''),date(v.at),esc(s),left[k]||0,v.expires?date(v.expires):'—',
   '<div data-key="'+esc(k)+'" class="line">'+(block?btn('unblock','Unblock'):('<label>Forms<input type="number" min="1" max="20" value="1" required></label><label>Hours<input type="number" min="1" max="720" value="24" required></label>'+btn('approve','Approve','yes')+btn('reject','Reject')+btn('block','Block','no')))+'</div>'];
 });
 list.innerHTML=all.length?table(['Parent','Email','Phone','Requested','Status','Left','Expires','Actions'],all,'Admission access'):'<p>No matching requests.</p>';
 $('#arCodes').innerHTML=Object.entries(invites).sort((a,b)=>b[1].expires-a[1].expires).slice(0,50).map(([k,v])=>'<div class="line" data-key="'+esc(k)+'"><small>•••• '+esc(v.tail)+' · '+(v.used?'Used':v.expires<=now()?'Expired':date(v.expires))+'</small>'+(!v.used&&v.expires>now()?btn('revoke','Revoke'):'')+'</div>').join('');
}
async function write(changes,action,target){
 const id=db.ref('audit_logs').push().key;
 await db.ref().update({...changes,['audit_logs/'+id]:{action,targetType:'admission access',targetId:target,details:'Admission access · '+action,performedBy:firebase.auth().currentUser.uid,timestamp:firebase.database.ServerValue.TIMESTAMP}});
}
async function act(b){
 const op=b.dataset.do,el=b.closest('[data-key]'),id=el?.dataset.key;
 if(op==='mode'){
  const val=$('#arMode').value;
  if(val==='public'&&!await ffAsk('Allow all verified Google accounts except blocked accounts?',{title:'Switch to public mode?',confirmText:'Allow public',cancelText:'Cancel',tone:'warn'}))return sync();
  await write({admissionMode:val},'Mode '+val,'settings');tell('Mode saved.');return;
 }
 if(op==='issue'){
  const raw='FFA'+Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
  const hash=await window.ffDigest(raw);
  await write({['inviteCodes/'+hash]:{tail:raw.slice(-4),expires:now()+86400000}},'Create invitation','invitation');
  code='FFA-'+raw.slice(3).match(/.{4}/g).join('-');$('#arNew').textContent=code;tell('Copy the code now. Valid for 24 hours and one application.');return;
 }
 if(op==='copy'){if(code){await navigator.clipboard.writeText(code);tell('Copied.')}return}
 if(op==='revoke'){if(await ffAsk('Cancel this invitation?',{title:'Cancel invitation?',confirmText:'Cancel invite',cancelText:'Keep',tone:'danger'})){await write({['inviteCodes/'+id]:null},'Revoke invitation','invitation');code='';$('#arNew').textContent=''}return}
 if(op==='install'){await window.ffInstall();return}
 if(op==='enable'||op==='disable'){await window.ffAlerts(op,db,$('#arService').value.trim());return}
 if(op==='service'){
  const url=$('#arService').value.trim().replace(/\/$/,'');
  if(!/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(url))throw Error('Paste your notification Worker HTTPS address.');
  await window.ffServerKey(url);
  await write({alertService:url},'Set notification service','settings');tell('Address saved. Choose Enable notifications on this device.');return;
 }
 if(!id||!records[id])return;
 const base='accessRequests/'+id+'/',change={};
 if(op==='approve'){
  const [a,h]=el.querySelectorAll('input');
  if(!a.reportValidity()||!h.reportValidity())return;
  if(!await ffAsk('Allow '+records[id].name+' to submit '+a.value+' form(s) in the next '+h.value+' hours? This replaces any remaining permission.',{title:'Approve request?',confirmText:'Approve',cancelText:'Cancel',tone:'success'}))return;
  change[base+'status']='approved';change[base+'expires']=now()+Number(h.value)*3600000;change['accessLeft/'+id]=Number(a.value);
 }else{
  const status={reject:'rejected',block:'blocked',unblock:'pending'}[op];
  const label=b.textContent.trim();
  if(!status||!await ffAsk(label+' '+records[id].name+'?',{title:label+' request?',confirmText:label,cancelText:'Cancel',tone:op==='unblock'?'info':'danger'}))return;
  change[base+'status']=status;change[base+'expires']=null;change['accessLeft/'+id]=null;
 }
 await write(change,op,id);tell('Request updated.');
}
export function mountReview(root){
 if($('#arList'))return sync();
 root.innerHTML='<section class="aa"><h2>Admission access</h2><div class="modeLine"><label>Admission mode<select id="arMode" class="edit-input">'+opt('approval','Approval required')+opt('public','Public · Google sign-in')+opt('invite','Invitation only')+opt('closed','Closed')+'</select></label>'+btn('mode','Save mode','yes')+'</div><p>Approvals apply in Approval mode. Blocking overrides all modes. Unblocking returns the request to Pending.</p>'+
 '<section id="arInvites">'+btn('issue','Generate invitation','yes')+' '+btn('copy','Copy latest code')+'<p id="arNew" class="ticket">'+esc(code)+'</p><div id="arCodes"></div></section>'+
 '<details><summary>Install admin app &amp; notifications</summary><p>Install on this phone first. Open the installed app and sign in. On iPhone, use Safari → Share → Add to Home Screen.</p>'+btn('install','Install admin app')+'<label>Notification Worker URL<input id="arService" type="url" autocomplete="off"></label><div class="line">'+btn('service','Save URL')+btn('enable','Enable notifications','yes')+btn('disable','Turn off on this device')+'</div><p id="pushStatus" role="status"></p></details>'+
 '<p role="status" id="arMsg"></p><div class="line"><label>Find a parent<input id="arSearch" type="search" placeholder="Name, phone or email"></label><label>Status<select id="arFilter" class="edit-input">'+['pending','approved','rejected','blocked','used','expired','all'].map(x=>opt(x,x[0].toUpperCase()+x.slice(1))).join('')+'</select></label></div><div id="arList"></div></section>';
 const host=root.querySelector('.aa');
 try{if(localStorage.getItem('ff-admin-alert-id'))$('#pushStatus').textContent='Alerts are set up on this device.'}catch{}
 $('#arSearch').value=query;selectValue('#arFilter',filter);
 $('#arSearch').oninput=e=>{query=e.target.value.trim();rows()};
 $('#arFilter').onchange=e=>{filter=e.target.value;rows()};
 host.onclick=async e=>{
   const b=e.target.closest('[data-do]');if(!b)return;
   b.disabled=true;
   try{await act(b)}catch(err){tell(err.message||'Please retry.')}finally{b.disabled=false}
 };
 sync();
}

/* FF Scan — fast QR attendance for Fluent Future Academy.
   Reads only the one student + one attendance row per scan (not the whole database),
   shows the result instantly, and saves in the background with an offline-safe queue.
   Writes the same records as the admin panel (attendance row + audit log + sparkRevision). */
(()=>{
'use strict';
const $=s=>document.querySelector(s);
const appConfig={
  databaseURL:'https://fluent-future-academy-default-rtdb.asia-southeast1.firebasedatabase.app',
  apiKey:'AIzaSyAXTPxNngR3i6wwJv6kfNqJn6jrjKLQgHk',
  authDomain:window.ffAcademyDomain===true?'auth.fluentfuture.edu.lk':'fluent-future-academy.firebaseapp.com',
  projectId:'fluent-future-academy',storageBucket:'fluent-future-academy.firebasestorage.app',
  messagingSenderId:'228748850828',appId:'1:228748850828:web:06e285e99cdc1eca9f2da9'
};
firebase.initializeApp(appConfig);
const auth=firebase.auth(),db=firebase.database();
let user=null,started=false,classes={},camera=null,front=false,working=false,lastValue='',lastAt=0,sheetOpen=false;
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Colombo'});
const val=async p=>(await db.ref(p).once('value')).val();
const KEY=/^[^.#$\[\]/\x00-\x1f\x7f]{1,128}$/;
const norm=x=>String(x||'').toUpperCase().replace(/[\s-]/g,'');

/* ---------- sound / haptics ---------- */
let ac,sound=localStorage.getItem('ff-scan-sound')!=='0';
$('#soundToggle').checked=sound;
$('#soundToggle').onchange=e=>{sound=e.target.checked;localStorage.setItem('ff-scan-sound',sound?'1':'0')};
addEventListener('pointerdown',()=>{try{ac??=new(window.AudioContext||window.webkitAudioContext)();ac.resume()}catch{}},{once:true});
function cue(kind){
  try{navigator.vibrate?.(kind==='ok'?[40]:kind==='dup'?[30,60,30]:[120,60,120])}catch{}
  if(!sound||!ac)return;
  try{
    const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime,f={ok:[880,1320],dup:[660,660],err:[240,170]}[kind];
    o.connect(g);g.connect(ac.destination);
    o.frequency.setValueAtTime(f[0],t);o.frequency.setValueAtTime(f[1],t+.09);
    g.gain.setValueAtTime(.2,t);g.gain.exponentialRampToValueAtTime(.001,t+.24);o.start(t);o.stop(t+.26);
  }catch{}
}

/* ---------- sign in ---------- */
const show=id=>{for(const x of ['#boot','#login','#app'])$(x).hidden=x!==id};
async function isAdmin(u){
  try{if(await val('admin_uid')===u.uid)return true}catch(e){if(!/permission[_ ]denied/i.test(e.code||e.message))throw e}
  const t=await u.getIdTokenResult();
  return t.signInProvider==='password'&&await val('admin_password_uid')===u.uid;
}
const say=m=>$('#loginMsg').textContent=m||'';
const errors={'auth/invalid-credential':'Wrong email or password.','auth/wrong-password':'Wrong email or password.','auth/user-not-found':'Wrong email or password.','auth/too-many-requests':'Too many attempts. Wait a few minutes.','auth/network-request-failed':'No internet connection.','auth/popup-closed-by-user':'Google sign-in cancelled.','auth/popup-blocked':'Pop-up blocked. Use email and password instead.','auth/unauthorized-domain':'Use the official academy website.'};
auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(()=>{});
auth.onAuthStateChanged(async u=>{
  if(!u){user=null;stopCamera();started=false;show('#login');return}
  try{
    if(!await isAdmin(u)){say('This account is not an academy admin.');await auth.signOut();return}
  }catch{say('Could not check permissions. Check your connection.');show('#login');return}
  user=u;say('');show('#app');start();
});
$('#loginForm').onsubmit=async e=>{
  e.preventDefault();say('');const b=$('#loginBtn');b.disabled=true;
  try{await auth.signInWithEmailAndPassword($('#email').value.trim(),$('#password').value)}
  catch(err){say(errors[err.code]||'Sign-in failed. Try again.')}finally{b.disabled=false}
};
$('#googleBtn').onclick=async()=>{
  say('');
  try{await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider())}
  catch(err){say(errors[err.code]||'Google sign-in failed. Use email and password.')}
};
$('#logoutBtn').onclick=()=>auth.signOut();

/* ---------- start ---------- */
function start(){
  if(started)return;started=true;
  $('#dateLabel').textContent=new Date().toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'Asia/Colombo'});
  db.ref('classes').on('value',snap=>{
    classes=Object.fromEntries(Object.entries(snap.val()||{}).filter(([,v])=>v&&typeof v==='object'));
    const sel=$('#classSel'),keep=sel.value;
    sel.replaceChildren(new Option('Auto — each student’s own class',''));
    for(const [id,c] of Object.entries(classes).sort((a,b)=>String(a[1].name||a[1].className||a[0]).localeCompare(String(b[1].name||b[1].className||b[0]))))
      sel.append(new Option(c.name||c.className||id,id));
    sel.value=[...sel.options].some(o=>o.value===keep)?keep:'';
  },()=>{});
  renderRecent();pump();startCamera();wake();
}

/* ---------- student lookup (small reads only) ---------- */
const gradeNumber=v=>{const m=String(v??'').trim().match(/^(?:(?:grade|class|std|standard)\s*[-.:]?\s*)?0*([1-9]|1[0-3])(?:st|nd|rd|th)?$/i);return m?Number(m[1]):0};
function gradeGroups(){
  const g={};
  for(const [id,c] of Object.entries(classes).sort(([a],[b])=>a.localeCompare(b))){
    const n=gradeNumber(c.admissionGrade)||gradeNumber(c.name)||gradeNumber(c.className);
    if(n&&(!g[n]||id==='grade_'+n))g[n]=id;
  }
  return g;
}
function derive(a,s){
  if(a?.status==='Deleted'||(!a&&!s))return null;
  const n=gradeNumber(a?.grade)||gradeNumber(s?.grade),g=gradeGroups();
  let gradeClass=g[n]||'';
  if(n&&!gradeClass){gradeClass='grade_'+n;while(Object.hasOwn(classes,gradeClass))gradeClass+='_'}
  const assigned=String(s?.classId||a?.classId||''),manual=assigned&&classes[assigned]?assigned:'';
  const pick=(o,k)=>Object.fromEntries(k.split(' ').filter(x=>o&&Object.hasOwn(o,x)).map(x=>[x,o[x]]));
  return {status:'active',...pick(a,'name phone grade admissionNumber'),...s,classId:manual||gradeClass||assigned,gradeClass,grade:n};
}
function classLabel(id,s){
  const c=classes[id];
  return c?.name||c?.className||(s?.grade?'Class '+s.grade:'')||id||'Unassigned';
}
let subsIndex=null;
async function findByNumber(raw){
  if(!subsIndex){
    const all=await val('submissions')||{};
    subsIndex=new Map();
    for(const [k,v] of Object.entries(all))for(const n of [k,v?.admissionNumber]){
      const x=norm(n);if(!x)continue;subsIndex.set(x,subsIndex.has(x)&&subsIndex.get(x)!==k?null:k);
    }
    setTimeout(()=>subsIndex=null,120000);
  }
  return subsIndex.get(norm(raw))||'';
}
function token(text){
  const raw=String(text||'').trim();
  if(/^https?:/i.test(raw)){
    try{const u=new URL(raw);if(!u.pathname.endsWith('/admin.html'))return '';return new URLSearchParams(u.hash.slice(1)).get('attend')||''}
    catch{return ''}
  }
  return raw;
}
const cache=new Map();
async function lookup(raw){
  const id=token(raw).trim();
  if(!id||id.length>128)return {error:'This is not a student ID code.'};
  let key=KEY.test(id)?id:'',a=null,s=null;
  const read=k=>Promise.all([val('submissions/'+k),val('students/'+k)]);
  if(key){const c=cache.get(key);if(c&&Date.now()-c.t<120000)({a,s}=c);else[a,s]=await read(key)}
  if(!a&&!s){key=await findByNumber(id);if(key)[a,s]=await read(key)}
  if(!a&&!s)return {error:'No student found for “'+id.slice(0,40)+'”.'};
  cache.set(key,{a,s,t:Date.now()});
  const student=derive(a,s);
  return student?{key,student}:{error:'This student record was removed.'};
}

/* ---------- scan handling ---------- */
function showResult(kind,name,meta,verdict,student){
  const r=$('#result');r.className='result '+kind;
  $('#rName').textContent=name;$('#rMeta').textContent=meta;$('#rVerdict').textContent=verdict;
  const av=$('#avatar'),photo=student?.photoData||student?.photoUrl||'';
  av.style.backgroundImage='';av.textContent=(name||'?').trim().charAt(0).toUpperCase();
  if(/^data:image\/(jpeg|png|webp);base64,/.test(photo)||/^https:\/\//.test(photo)){av.style.backgroundImage='url("'+photo.replace(/"/g,'%22')+'")';av.textContent=''}
  const f=$('#flash');f.className='flash';void f.offsetWidth;f.className='flash '+kind;setTimeout(()=>f.className='flash',160);
  cue(kind);
}
function confirmChange(title,text){
  return new Promise(done=>{
    sheetOpen=true;$('#sheetTitle').textContent=title;$('#sheetText').textContent=text;$('#sheet').hidden=false;
    const end=v=>{$('#sheet').hidden=true;sheetOpen=false;done(v)};
    $('#sheetYes').onclick=()=>end(true);$('#sheetNo').onclick=()=>end(false);
    $('#sheetYes').focus();
  });
}
async function handle(raw){
  if(working||sheetOpen||!user)return;
  const now=Date.now();
  if(raw===lastValue&&now-lastAt<3200)return;
  working=true;lastValue=raw;lastAt=now;
  try{
    const res=await lookup(raw);
    if(res.error){showResult('err','Not recognised',res.error,'Try again');return}
    const {key,student}=res,date=today(),chosen=$('#classSel').value;
    const label=(student.name||key)+(student.admissionNumber?' · '+student.admissionNumber:'');
    if(student.status!=='active'){showResult('err',student.name||key,'Student is '+student.status+'.','Not active',student);return}
    let cid=chosen||student.classId||student.gradeClass;
    if(chosen&&!(student.classId===chosen||student.gradeClass===chosen)){
      showResult('err',student.name||key,'Not in '+classLabel(chosen)+' (belongs to '+classLabel(student.classId,student)+').','Wrong class',student);return;
    }
    if(!cid){showResult('err',student.name||key,'Assign a class in the admin panel first.','No class',student);return}
    const meta=(student.admissionNumber||key)+' · '+classLabel(cid,student);
    const local=history().items.find(x=>x.id===key&&x.cid===cid&&x.state!=='failed');
    const existing=local?{status:'present'}:await val('attendance/'+cid+'/'+date+'/'+key);
    if(existing?.status==='present'){showResult('dup',student.name||key,meta,'Already present',student);return}
    if(existing?.status){
      showResult('dup',student.name||key,meta,'Marked '+existing.status,student);
      if(!await confirmChange(student.name||key,'Currently marked '+existing.status+' today. Change to present?'))return;
    }
    showResult('ok',student.name||key,meta,'Present ✓',student);
    enqueue({id:key,cid,date,name:student.name||key,cls:classLabel(cid,student),ts:Date.now(),nonce:crypto.randomUUID()});
  }catch(e){
    showResult('err','Could not check',navigator.onLine?'Try scanning again.':'No internet. Reconnect and scan again.','Failed');
    lastValue='';
  }finally{working=false}
}
$('#manualForm').onsubmit=e=>{e.preventDefault();const v=$('#manual').value.trim();if(!v)return;lastValue='';$('#manual').value='';handle(v)};

/* ---------- history ---------- */
const HKEY='ff-scan-log';
function history(){
  try{const h=JSON.parse(localStorage.getItem(HKEY));if(h?.date===today())return h}catch{}
  return {date:today(),items:[]};
}
function saveHistory(h){try{localStorage.setItem(HKEY,JSON.stringify({date:h.date,items:h.items.slice(0,200)}))}catch{}}
function renderRecent(){
  const h=history(),ul=$('#recent');ul.replaceChildren();
  for(const x of h.items.slice(0,10)){
    const li=document.createElement('li');li.className=x.state;
    const a=document.createElement('span'),b=document.createElement('span');
    a.textContent=x.name+' · '+x.cls;
    b.textContent={ok:'✓ '+new Date(x.ts).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Colombo'}),pending:'Saving…',failed:'Not saved'}[x.state];
    li.append(a,b);ul.append(li);
  }
  $('#countChip').textContent=h.items.filter(x=>x.state!=='failed').length+' today';
  const q=queue.length;$('#queueChip').hidden=!q;$('#queueChip').textContent=q+' waiting';
}
function setState(nonce,state){const h=history(),x=h.items.find(i=>i.nonce===nonce);if(x){x.state=state;saveHistory(h)}renderRecent()}

/* ---------- save queue (survives reload, retries when online) ---------- */
const QKEY='ff-scan-queue';
let queue=[];try{queue=JSON.parse(localStorage.getItem(QKEY))||[]}catch{}
const persist=()=>{try{localStorage.setItem(QKEY,JSON.stringify(queue))}catch{}};
function enqueue(item){
  const h=history();h.items.unshift({...item,state:'pending'});saveHistory(h);
  queue.push(item);persist();renderRecent();pump();
}
const timeout=(p,ms)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(Object.assign(Error('timeout'),{transient:true})),ms))]);
async function write(it,explicit){
  const rev=explicit?Number(await val('sparkRevision')||0)+1:firebase.database.ServerValue.increment(1);
  const updates={
    ['attendance/'+it.cid+'/'+it.date+'/'+it.id]:{status:'present',timestamp:it.ts,markedBy:user.uid},
    ['audit_logs/'+it.nonce+'-0']:{action:'mark',targetType:'attendance',targetId:it.cid,details:it.date+' • 1',performedBy:user.uid,timestamp:it.ts},
    sparkRevision:rev
  };
  await timeout(db.ref().update(updates),10000);
}
let pumping=false;
async function pump(){
  if(pumping||!user)return;pumping=true;
  try{
    while(queue.length){
      const it=queue[0];
      try{
        try{await write(it,false)}
        catch(e){if(e.transient)throw e;await write(it,true)}
        queue.shift();persist();setState(it.nonce,'ok');
      }catch(e){
        if(e.transient||!navigator.onLine)break;
        queue.shift();persist();setState(it.nonce,'failed');
        showResult('err',it.name,'Could not save: '+(/permission/i.test(e.code||e.message)?'permission denied.':'please mark it in the admin panel.'),'Not saved');
      }
    }
  }finally{pumping=false;renderRecent()}
}
addEventListener('online',pump);
setInterval(pump,15000);

/* ---------- camera ---------- */
const camState=m=>$('#camState').textContent=m;
async function stopCamera(){try{if(camera?.isScanning)await camera.stop()}catch{}}
async function startCamera(){
  if(!user||document.hidden)return;
  $('#camStart').hidden=true;camState('Starting camera…');
  try{
    camera??=new Html5Qrcode('reader',{formatsToSupport:[0],verbose:false,useBarCodeDetectorIfSupported:true});
    await stopCamera();
    const cfg={fps:15,qrbox:(w,h)=>{const s=Math.floor(Math.min(Math.min(w,h)*.62,300));return {width:s,height:s}},aspectRatio:1,disableFlip:false};
    try{await camera.start({facingMode:front?'user':'environment'},cfg,handle,()=>{})}
    catch(err){
      if(/denied|permission|NotAllowed/i.test(String(err)))throw err;
      const cams=await Html5Qrcode.getCameras();if(!cams.length)throw err;
      await camera.start(cams[front?0:cams.length-1].id,cfg,handle,()=>{});
    }
    camState('Point at a student ID');
    try{const t=camera.getRunningTrackCameraCapabilities?.().torchFeature?.();$('#torchBtn').hidden=!t?.isSupported();$('#torchBtn').onclick=async()=>{const on=$('#torchBtn').getAttribute('aria-pressed')!=='true';await t.apply(on);$('#torchBtn').setAttribute('aria-pressed',String(on))}}catch{$('#torchBtn').hidden=true}
  }catch(err){
    camState(/denied|permission|NotAllowed/i.test(String(err))?'Camera is blocked. Allow camera for this app in phone settings, then tap Start camera.':'Camera could not start. Tap Start camera to retry.');
    $('#camStart').hidden=false;
  }
}
$('#camStart').onclick=startCamera;
$('#flipBtn').onclick=()=>{front=!front;startCamera()};
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)stopCamera();else if(user){startCamera();wake();pump()}
});

/* keep the screen on while scanning */
let lock;
async function wake(){try{lock=await navigator.wakeLock?.request('screen')}catch{}}
})();

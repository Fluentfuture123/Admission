const ffAsk=(m,o)=>typeof window.ffConfirm==='function'?window.ffConfirm(m,o):Promise.resolve(window.confirm(m));
import {dialog,modal,esc,load,button,row,field,select,today} from './ui.js?v=17';
function token(text){
 const raw=String(text||'').trim();
 if(/^https?:/i.test(raw)){
  try{
   const u=new URL(raw);
   if(!u.pathname.endsWith('/admin.html'))return '';
   return new URLSearchParams(u.hash.slice(1)).get('attend')||'';
  }catch{return ''}
 }
 return raw;
}
export function identify(raw,list){
 const id=token(raw).trim();
 if(!id)return;
 const exact=list.find(([key])=>key===id);
 if(exact)return exact;
 const norm=x=>String(x||'').toUpperCase().replace(/[\s-]/g,'');
 const hits=list.filter(([key,s])=>[key,s.admissionNumber].some(v=>norm(v)===norm(id)));
 if(hits.length===1)return hits[0];
}
export function pendingAttendance(){
 let id=new URLSearchParams(location.hash?.slice(1)).get('attend');
 try{
  const item=JSON.parse(sessionStorage.getItem('ff-attendance'));
  if(!id&&item?.until>Date.now())id=item.id;
  sessionStorage.removeItem('ff-attendance');
  if(id)history.replaceState(null,'',location.pathname+location.search);
 }catch{}
 return id;
}
export function confirmEntry(student,groups,submit){
 modal('Confirm attendance','<h3>'+esc(student.name)+'</h3>'+select('Class','group',groups)+field('Date','when',today(),'date','required max="'+today()+'"')+'<p>Existing absence or late marks must be reviewed in Attendance.</p>',submit,'Mark present');
}
export async function roll(className,day,list,existing,submit){
 modal('Scan attendance',`<p><b>${esc(className)}</b> · ${esc(day)}</p><div id="reader"></div>
 <p id="cameraState" class="tip">Starting camera…</p>
 <div class="rollResult" role="status" aria-live="polite">Show a student ID. Keep scanning one card at a time.</div>
 <p id="rollCount"></p>
 ${row(button('Switch camera','flip'),button('Choose QR photo','pick'),'<input type="file" accept="image/*" hidden id="qrImage">')}
 ${row(field('Admission no.','manual','','text','autocomplete="off"'),button('Mark present','manualMark','', 'btn-export'))}
 <div id="recentRoll"></div>`);
 const form=dialog.querySelector('form'),get=q=>form.querySelector(q),result=get('.rollResult'),info=get('#cameraState');
 const present=new Set(list.filter(([i])=>existing[i]?.status==='present').map(([i])=>i));
 let busy=false,closed=false,camera,front=false,previous='',time=0,working=false;
 const alive=()=>!closed&&dialog.open&&form.isConnected;
 const count=()=>get('#rollCount').textContent=present.size+' / '+list.length+' present';
 const say=(msg,ok=false)=>{result.textContent=msg;result.classList.toggle('good',ok)};
 count();
 async function receive(value){
  if(!alive()||busy||!value||value===previous&&Date.now()-time<3200)return;
  previous=value;time=Date.now();
  const item=identify(value,list);
  if(!item)return say('No match in '+className+'. Check the class or admission number.');
  const [id,s]=item,label=s.name+' · '+(s.admissionNumber||id);
  if(present.has(id))return say(label+' • Already present',true);
  busy=true;
  try{
   const status=existing[id]?.status;
   if(status&&(!await ffAsk(label+' is marked '+status+'. Change to present?',{title:'Update attendance?',confirmText:'Mark present',cancelText:'Keep '+status,tone:'warn'})||!alive()))return;
   say('Saving '+label+'…');
   const response=await submit(id,status||'');
   present.add(id);
   if(!alive())return;
   count();say(label+(response.already?' • Already present':' • Present ✓'),true);
   const entry=document.createElement('p');entry.textContent=label+' ✓';get('#recentRoll').prepend(entry);
   if(get('#recentRoll').childElementCount>4)get('#recentRoll').lastChild.remove();
   get('[name=manual]').value='';
  }catch(e){say(e.message||'Save failed. Try again.')}finally{busy=false;time=Date.now()}
 }
 const manual=()=>{previous='';receive(get('[name=manual]').value.trim())};
 form.onsubmit=e=>{e.preventDefault();manual()};
 get('[data-act=manualMark]').onclick=manual;
 const stop=async()=>{if(camera?.isScanning)await camera.stop()};
 const cleanup=async()=>{closed=true;await stop();if(form.isConnected)camera?.clear()};
 dialog.addEventListener('close',()=>cleanup().catch(()=>{}),{once:true});
 const flip=get('[data-act=flip]'),pick=get('[data-act=pick]'),file=get('#qrImage');
 flip.disabled=pick.disabled=true;
 async function start(){
  if(!alive())return;
  working=true;flip.disabled=pick.disabled=true;
  try{
   await stop();
   if(!alive())return;
   try{await camera.start({facingMode:front?'user':'environment'},{fps:10},receive)}
   catch(err){
    if(!alive()||/denied|permission/i.test(String(err)))throw err;
    const devices=await Html5Qrcode.getCameras();
    if(!devices.length||!alive())throw err;
    await camera.start(devices[front?0:devices.length-1].id,{fps:10},receive);
   }
   if(!alive())await stop();
   else info.textContent='Camera ready • Scan the next card after you see the name.';
  }catch{info.textContent='Allow camera access in browser settings, or choose a QR photo or enter the admission number.'}
  finally{working=false;flip.disabled=pick.disabled=false}
 }
 flip.onclick=()=>{if(!working){front=!front;start()}};
 pick.onclick=()=>file.click();
 file.onchange=async()=>{
  const img=file.files[0];if(!img||working)return;
  const restart=camera.isScanning;
  working=true;flip.disabled=pick.disabled=true;
  try{await stop();previous='';await receive(await camera.scanFile(img,false))}
  catch{say('Cannot read QR. Choose a clearer photo.')}
  finally{file.value='';working=false;flip.disabled=pick.disabled=false;if(restart)await start()}
 };
 try{
  await load('Html5Qrcode','scanner.min.js?v=238');
  if(!alive())return;
  camera=new Html5Qrcode('reader',{formatsToSupport:[0],verbose:false});
  await start();
 }catch{info.textContent='Scanner could not start. Enter an admission number below.'}
}

(()=>{
const box=document.querySelector('#permission'),form=document.querySelector('#protectedForm');
const digest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),n=>n.toString(16).padStart(2,'0')).join('');
let started=false;
window.beginRequest=(db,user)=>{
 if(started)return;started=true;
 const id=user.uid,path='accessRequests/'+id,left='accessLeft/'+id;
 let mode,record,count,offset=0,service='',code='',expires=0,timer,broken=false,screen='';
 const now=()=>Date.now()+offset;
 function show(key,title,message,html=''){
  const open=key==='open';
  form.hidden=!open;
  if(!open&&document.body.classList.contains('preview-open'))document.body.classList.remove('preview-open');
  if(key===screen&&key==='ask')return false;
  screen=key;
  box.innerHTML='<h2>'+title+'</h2><p>'+message+'</p>'+html+'<p role="status" class="aaMsg"></p>';
  return true;
 }
 function render(){
  clearTimeout(timer);
  if(broken)return show('fail','Unable to check access','Please reload or contact the academy.');
  if([mode,record,count].includes(undefined))return;
  if(record?.status==='blocked')return show('block','Access unavailable','Please contact the academy for help.');
  if(mode==='closed')return show('closed','Admissions are closed','Please check back later.');
  if(mode==='public')return show('open','Admissions open','Complete one application per child.');
  if(mode==='invite'){
    if(code&&expires>now()){timer=setTimeout(render,Math.max(5,expires-now()+10));return show('open','Invitation accepted','This invitation covers one application.')}code='';
    if(screen==='code')return;
    show('code','Enter your invitation','Use the one-time code from Fluent Future Academy.','<form id="aaCode"><label>Invitation code<input required maxlength="60" autocomplete="off" placeholder="FFA-…"></label><button>Continue</button></form>');
    box.querySelector('form').onsubmit=async e=>{
     e.preventDefault();
     const raw=e.target.querySelector('input').value.replace(/[\s-]/g,'').toUpperCase();
     const key=await digest(raw);
     try{
      const v=(await db.ref('inviteCodes/'+key).once('value')).val();
      if(!v||v.used||v.expires<=now())throw Error();
      if(mode==='invite'){code=key;expires=v.expires;render()}
     }catch{box.querySelector('.aaMsg').textContent='Code unavailable, expired or already used.'}
    };
    return;
  }
  code='';
  if(mode!=='approval')return show('fail','Access unavailable','Please contact the academy.');
  if(record?.status==='pending'){
    show('pending','Waiting for approval','Your request is saved. This page opens automatically after approval. You can also return later.');
    return;
  }
  if(record?.status==='rejected')return show('reject','Request declined','Contact the academy to ask for a review.');
  if(record?.status==='approved'&&count>0&&record.expires>now()){
    show('open','Admission approved',count+' application(s) left · Valid until '+new Date(record.expires).toLocaleString());
    timer=setTimeout(render,Math.min(2147483000,record.expires-now()+20));return;
  }
  if(!show('ask','Request admission access',record?'Your previous permission has ended. Request access for another child.':'Send your details to the academy. You can fill out the form once approved.',
  '<form id="aaAsk"><label>Parent or guardian name<input name="guardian" autocomplete="name" minlength="2" maxlength="90" required></label><label>Phone number<input type="tel" autocomplete="tel" name="phone" maxlength="24" required></label><button>Send request</button></form>'))return;
  const ask=box.querySelector('form');ask.elements.guardian.value=record?.name||user.displayName||'';ask.elements.phone.value=record?.phone||'';
  ask.onsubmit=async e=>{
   e.preventDefault();
   const name=ask.elements.guardian.value.trim(),phone=ask.elements.phone.value.replace(/[\s()+-]/g,'');
   if(!/^[0-9]{7,15}$/.test(phone)||name.length<2){box.querySelector('.aaMsg').textContent='Enter a name and a valid phone number.';return}
   ask.querySelector('button').disabled=true;
   const ticket=Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join(''),at=firebase.database.ServerValue.TIMESTAMP;
   try{
    await db.ref().update({[path]:{name,phone,email:user.email,status:'pending',at,ticket},['alertTickets/'+ticket]:at});
    if(!service)service=(await db.ref('alertService').once('value')).val();
    if(service&&/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(service)){
     const ping=()=>fetch(service+'/notify',{method:'POST',body:JSON.stringify({ticket}),keepalive:true,credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>{if(!r.ok)throw Error()});
     ping().catch(()=>setTimeout(()=>ping().catch(()=>{}),2500));
    }
   }catch{if(screen==='ask'){box.querySelector('.aaMsg').textContent='Request not saved. Check the connection and try again.';box.querySelector('button').disabled=false}}
  };
 }
 for(const [key,set] of [['.info/serverTimeOffset',v=>offset=v||0],['admissionMode',v=>mode=v||'approval'],[path,v=>record=v],[left,v=>count=v||0]]){
  db.ref(key).on('value',snap=>{set(snap.val());render()},()=>{broken=true;render()});
 }
 db.ref('alertService').on('value',snap=>service=snap.val()||'',()=>{});
 window.admissionPermit=async()=>{
  if(form.hidden||broken)throw Error('No admission permission');
  if(mode==='invite'&&code)return {update:{['inviteCodes/'+code+'/used']:id},fields:{inviteKey:code}};
  if(mode==='public')return {update:{},fields:{}};
  if(mode==='approval'&&count>0&&record?.expires>now())return {update:{[left]:count-1},fields:{}};
  throw Error('No admission permission');
 };
};
})();

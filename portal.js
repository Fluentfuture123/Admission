import {root,panel,field,row,esc} from './ui.js?v=17';
const supplied=new URLSearchParams(location.search).get('verify')||'';
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const number=/^FFA-\d{4}-(?:[A-F0-9]{4}-){2}[A-F0-9]{4}$/i;
function course(value){
 const t=String(value||'').trim(),m=t.match(/^(?:(?:grade|class|std|standard)\s*[-.:]?\s*)?0*([1-9]|1[0-3])(?:st|nd|rd|th)?$/i);
 return m?'Grade '+m[1]:t;
}
function legacyNumber(id){
 return 'FFA-'+id.replaceAll('-','').toUpperCase().match(/.{8}/g).join('-');
}
root.style.maxWidth='790px';root.style.margin='auto';
root.innerHTML=panel('Certificate verification',
 '<div id="result" role="status" aria-live="polite"></div>'+
 '<form id="lookup"><p>Scan a certificate QR or enter its verification number or link.</p>'+
 row(field('Verification number or link','verify','','text','required autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="1200"'),'<button class="btn-control btn-export">Verify</button>')+'</form>');
const form=document.getElementById('lookup'),result=document.getElementById('result');
let request=0;
const message=t=>{result.innerHTML='<p class="tip">'+esc(t)+'</p>'};
const read=async key=>(await firebase.database().ref('public_certificates/'+key).once('value')).val();
async function lookup(value){
 const seq=++request;
 let code=value.trim();
 try{code=new URL(code).searchParams.get('verify')||''}catch{}
 code=code.trim().toUpperCase();
 if(/^FFA-(?:[A-F0-9]{8}-){3}[A-F0-9]{8}$/.test(code)){
  const id=code.slice(4).replaceAll('-','');
  code=[id.slice(0,8),id.slice(8,12),id.slice(12,16),id.slice(16,20),id.slice(20)].join('-');
 }
 const isNumber=number.test(code);
 if(!isNumber&&!uuid.test(code)){message('Enter a complete verification number, original code or certificate link.');return}
 message('Checking the academy register…');
 try{
  let id=code.toLowerCase();
  if(isNumber){
   const alias=await read(code);
   if(seq!==request)return;
   if(alias?.isValid===false){message('This certificate is no longer valid.');return}
   if(!uuid.test(alias?.ref)){message('No matching certificate. Check the number.');return}
   id=alias.ref;
  }
  const x=await read(id);
  if(seq!==request)return;
  if(!x){message('No matching certificate. Check the number or contact the academy.');return}
  if(x.isValid!==true||x.verificationCode!==id||(isNumber&&x.serial!==code)){
   message('This certificate is no longer valid. Contact the academy.');return;
  }
  const serial=number.test(x.serial)?x.serial:legacyNumber(id);
  const info=(k,v)=>'<div style="padding:12px;min-width:0"><small>'+esc(k)+'</small><br><b>'+esc(v)+'</b></div>';
  result.innerHTML=`<section style="overflow-wrap:anywhere;border:1px solid #dbc595;border-radius:16px;text-align:center;overflow:hidden;background:#fffcf5">
   <div style="background:#102f50;color:#fff;padding:22px 12px;border-bottom:3px solid #c7a65b">
   <strong style="color:#a7efce">✓ Valid certificate</strong>
   <p style="color:white;margin:12px 0 0">${esc(x.academy||'Fluent Future Academy')}</p></div>
   <div style="padding:26px 10px;color:#102f50">
   <small style="letter-spacing:1.5px">VERIFICATION NUMBER</small>
   <div style="margin:8px auto 24px;font-weight:700;font-size:clamp(15px,3vw,21px);user-select:all">${esc(serial)}</div>
   ${esc(x.title||'Certificate of Completion')}
   <h2 style="font:700 30px Georgia,serif;margin:10px auto;color:#102f50">${esc(x.studentName)}</h2>
   <div style="display:flex;justify-content:center;flex-wrap:wrap">${info('Course',course(x.className))+info('Grade',x.grade)+info('Issued',x.issueDate)}</div></div>
   </section>`;
  form.elements.verify.value='';
 }catch{if(seq===request)message('Unable to reach the academy. Check your connection and try again.')}
}
form.onsubmit=e=>{e.preventDefault();lookup(form.elements.verify.value)};
form.oninput=()=>{request++;result.textContent=''};
if(supplied)lookup(supplied);

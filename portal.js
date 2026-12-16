import {root,panel,field,row,badge,esc} from './ui.js?v=spark4';
const supplied=new URLSearchParams(location.search).get('verify')||'';
root.innerHTML=panel('Verify a certificate',
  '<p>Scan the QR on a certificate with your phone camera, or paste its verification code or link here.</p>'+
  '<p class="tip" lang="ta">சான்றிதழில் உள்ள QR-ஐ மொபைல் கேமராவில் ஸ்கேன் செய்து வரும் இணைப்பைத் திறக்கவும். அல்லது QR-க்குக் கீழே உள்ள குறியீட்டை இங்கே உள்ளிடவும். Student ID தேவையில்லை.</p>'+
  '<form id="lookup">'+row(field('Certificate code or link','verify',supplied,'text','required autocomplete="off" spellcheck="false" autocapitalize="none"'),'<button class="btn-control btn-export">Verify certificate</button>')+'</form>'+
  '<div id="result" aria-live="polite"></div>');
const form=document.getElementById('lookup'),result=document.getElementById('result');
let request=0;
async function lookup(){
  const seq=++request;
  let code=form.elements.verify.value.trim();
  try{code=new URL(code).searchParams.get('verify')||''}catch{}
  code=code.trim().toLowerCase();
  if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(code)){
    result.innerHTML='<p class="problem">Enter the complete code printed beneath the certificate QR. A student ID or receipt number cannot verify a certificate.</p>';return;
  }
  form.elements.verify.value=code;
  result.textContent='Checking the academy register…';
  try{
    const x=(await firebase.database().ref('public_certificates/'+code).once('value')).val();
    if(seq!==request)return;
    if(!x){result.innerHTML='<p class="problem">No matching certificate. Check the code or contact the academy.</p>';return}
    if(x.isValid!==true||x.verificationCode!==code){
      result.innerHTML='<p class="problem">This certificate is no longer valid. Contact the academy.</p>';return;
    }
    result.innerHTML='<section class="sheet">'+badge('Valid certificate')+
       '<p>'+esc(x.academy||'Fluent Future Academy')+' · '+esc(x.title||'Certificate of Completion')+'</p><h2>'+esc(x.studentName)+'</h2><p>'+esc(x.className)+' · Grade '+esc(x.grade)+'</p><p>Issued '+esc(x.issueDate)+'</p><small>'+esc(code)+'</small>'+
      '<p lang="ta">சான்றிதழ் செல்லுபடியாகிறது. பெயர், வகுப்பு, மதிப்பெண் தரம், தேதி ஆகியவை சான்றிதழுடன் பொருந்துகிறதா என்று பார்க்கவும்.</p></section>';
  }catch{
    if(seq===request)result.innerHTML='<p class="problem">Unable to reach the register. Check your connection and try again.</p>';
  }
}
form.onsubmit=e=>{e.preventDefault();lookup()};
form.oninput=()=>{request++;result.textContent=''};
if(supplied)lookup();

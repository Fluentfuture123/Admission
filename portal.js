import {root,panel,field,row,badge,esc,error} from './ui.js';
const code=new URLSearchParams(location.search).get('verify')||'';
root.innerHTML=panel('Verify a certificate','<form target="_self">'+row(field('Verification code','verify',code),'<button class="btn-control btn-export">Verify</button>')+'</form><div id="result"></div>');
async function lookup(){
  if(!/^[a-f0-9-]{36}$/i.test(code))throw Error('Invalid certificate code');
  const x=(await firebase.database().ref('public_certificates/'+code).once('value')).val();
  document.getElementById('result').innerHTML=x?.isValid===true&&x.verificationCode===code?
    badge('Valid certificate')+'<h2>'+esc(x.studentName)+'</h2><p>'+esc(x.className)+' · Grade '+esc(x.grade)+'</p><p>Issued '+esc(x.issueDate)+'</p>':badge('Unverified')+'<p>Unknown or revoked certificate.</p>';
}
if(code)lookup().catch(error);

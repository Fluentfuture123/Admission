import {esc,cash,load,dialog} from './ui.js';
const qr=value=>`<div class="qr" data-code="${esc(value)}"></div>`;
const brand='<strong class="brand">Fluent Future Academy</strong>';
async function print(html,type){
  await load('QRCode','https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js');
  const box=document.createElement('div');
  box.id='paper';box.className=type;
  const size=type==='certificate'?'A4 landscape':type==='thermal'?'80mm 165mm':'A4 portrait';
  box.innerHTML=`<style>@page{size:${size};margin:${type==='thermal'?'3mm':'10mm'}}</style>`+html;
  document.querySelector('#paper')?.remove();
  document.body.append(box);
  try{
    for(const node of box.querySelectorAll('.qr')){
      new QRCode(node,{text:node.dataset.code,width:360,height:360,correctLevel:QRCode.CorrectLevel.M});
      const img=document.createElement('img');
      img.src=node.querySelector('canvas').toDataURL();node.replaceChildren(img);
    }
    await Promise.all([...box.querySelectorAll('img')].map(img=>img.decode().catch(()=>{throw Error('Could not load an ID photo or QR code. Check image links.')})));
    await document.fonts.ready;
    for(const node of box.querySelectorAll('.fit')){
      let n=parseFloat(getComputedStyle(node).fontSize);
      while(node.scrollHeight>node.clientHeight+1&&n>8)node.style.fontSize=(--n)+'px';
      if(node.scrollHeight>node.clientHeight+1)throw Error('Text too long for this print size. Shorten the name or use a larger format.');
    }
    if(dialog.open)dialog.close();
    document.body.classList.add('printing');
    window.addEventListener('afterprint',()=>{box.remove();document.body.classList.remove('printing')},{once:true});
    window.print();
  }catch(e){box.remove();document.body.classList.remove('printing');throw e}
}
export function receipt(id,x,thermal=false){
  const rows=[['Receipt',id],['Date',x.date],['Student',x.studentName],['Student ID',x.studentId],['Class ID',x.classId||'—'],['Payment mode',x.paymentMode],['Tuition',cash(x.totalFee)],['Previously paid',cash(x.previousPaid)],['Paid today',cash(x.amountPaid)],['Remaining',cash(x.balanceAfter)]];
  return print(`<article class="bill fit">${brand}<h2>Fee receipt</h2>${rows.map(([k,v])=>`<div><span>${k}</span><b>${esc(v)}</b></div>`).join('')}${qr(id)}<small>${esc(x.verificationHash)}</small></article>`,thermal?'thermal':'a4');
}
export function certificate(id,x){
  if(!x.isValid)throw Error('Certificate revoked');
  const url=new URL('portal.html',location.href);url.searchParams.set('verify',id);
  return print(`<article class="award fit">${brand}<h1>Certificate of Completion</h1><p>This certifies that</p><h2>${esc(x.studentName)}</h2><p>has successfully completed <b>${esc(x.className)}</b> with grade <b>${esc(x.grade)}</b>.</p><div>${qr(url.href)}<small>Scan to verify · ${esc(x.issueDate)}<br>${esc(x.verificationCode)}</small></div></article>`,'certificate');
}
export function ids(students,className){
  if(!students.length)throw Error('No active students in this class');
  let pages='';
  for(let i=0;i<students.length;i+=4){
    pages+=`<section class="gridPaper">${students.slice(i,i+4).map(([id,x])=>{
      const photo=/^https:\/\//i.test(x.photoUrl)?`<img class="photo" referrerpolicy="no-referrer" src="${esc(x.photoUrl)}" alt="">`:'<b class="photo">FF</b>';
      return `<article class="plastic">${brand}<div class="identity">${photo}<div class="fit"><b>${esc(x.name)}</b><p>${esc(id)}</p><p>${esc(className)}</p></div></div></article>
      <article class="plastic">${brand}<div class="identity">${qr(id)}<div class="fit"><b>Blood group · ${esc(x.bloodGroup||'—')}</b><p>Emergency contact</p><b>${esc(x.parentPhone||x.phone||'—')}</b><p>${esc(id)}</p></div></div></article>`;
    }).join('')}</section>`;
  }
  return print(pages,'cards');
}

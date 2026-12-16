import {esc,cash,load,dialog} from './ui.js?v=spark5';
const qr=value=>`<div class="qr" data-code="${esc(value)}"></div>`;
const brand='<strong class="brand">Fluent Future Academy</strong>';
async function print(html,type){

  const box=document.createElement('div');
  box.id='paper';box.className=type;
  const size=type==='certificate'?'A4 landscape':type==='thermal'?'80mm 165mm':'A4 portrait';
  box.innerHTML=`<style>@page{size:${size};margin:${type==='thermal'?'3mm':'10mm'}}</style>`+html;
  document.querySelector('#paper')?.remove();
  document.body.append(box);
  try{
    for(const node of box.querySelectorAll('.qr')){
      const canvas=document.createElement('canvas');canvas.width=canvas.height=540;
      drawQR(canvas.getContext('2d'),node.dataset.code,0,0,540);
      const img=document.createElement('img');img.src=canvas.toDataURL();node.replaceChildren(img);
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
export function certificate(id,x){
  if(!x.isValid)throw Error('Certificate revoked');
  const url=new URL('portal.html',location.href);url.searchParams.set('verify',id);
  return print(`<article class="award fit">${brand}<h1>Certificate of Completion</h1><p>This certifies that</p><h2>${esc(x.studentName)}</h2><p>has successfully completed <b>${esc(x.className)}</b> with grade <b>${esc(x.grade)}</b>.</p><div>${qr(url.href)}<small>Scan to verify · ${esc(x.issueDate)}<br>${esc(x.verificationCode)}</small></div></article>`,'certificate');
}
import {drawQR} from './qr.js?v=spark5';
import {photoPage,preview} from './files.js?v=spark5';
import {assets,payment,numberFor,attendanceCode,identity,ordered,schedule} from './paper.js?v=spark5';
export async function receipt(id,x,small=false){
  const no=numberFor(id,x);
  preview('Receipt '+no,'Receipt-'+no,[photoPage(payment(id,x,small,await assets()))],small?'Choose 80 mm roll paper.':'A4 • Keep this copy for your records.');
}
export async function studentQR(id,s,cls){
  const p=attendanceCode(id,s,cls,await assets()),png=p.canvas.toDataURL();
  preview(s.name+' • '+id,'Attendance-'+id,[photoPage(p)],'Show this pass at attendance. The QR encodes only the student ID.',png);
}
export async function ids(students,cls){
  if(!students.length)throw Error('No active students. Assign a student to this class first.');
  const img=await assets(),pages=[];
  for(let i=0;i<students.length;i+=4)pages.push(photoPage(await identity(students.slice(i,i+4),cls,img)));
  preview('Student ID cards','ID-'+(students.length===1?students[0][0]:cls),pages,'Front and back side by side. Print A4 at 100% or Actual size. Missing or blocked photos use initials.');
}
export async function timetableFile(name,slots,student=''){
  if(!slots.length)throw Error('Add a session in Timetable first.');
  const items=ordered(slots),pages=[],img=await assets();
  for(let i=0;i<items.length;i+=10)pages.push(photoPage(schedule(name,items.slice(i,i+10),img,student,i/10,Math.ceil(items.length/10))));
  preview('Weekly timetable','Timetable-'+name,pages,'Share the PDF with your class or save the image to your phone.');
}

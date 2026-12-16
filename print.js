import {esc,cash,load,dialog} from './ui.js?v=17';
export {certificate} from './awards.js?v=17';
import {photoPage,preview} from './files.js?v=17';
import {assets,payment,numberFor,attendanceCode,identity,ordered,schedule} from './paper.js?v=17';
export async function receipt(id,x,small=false){
  const no=numberFor(id,x);
  preview('Receipt '+no,'Receipt-'+no,[photoPage(payment(id,x,small,await assets()))],small?'Choose 80 mm roll paper.':'A4 • Keep this copy for your records.');
}
export async function studentQR(id,s,cls){
  const p=attendanceCode(id,s,cls,await assets()),png=p.canvas.toDataURL();
  preview(s.name+' • '+id,'Attendance-'+id,[photoPage(p)],'Show this pass at attendance. Staff can scan with the Attendance scanner or open the QR link and sign in.',png);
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

import {drawQR} from './qr.js?v=spark3';
const navy='#133457',blue='#1565c0',green='#267639',soft='#eff6ff',muted='#50667b',line='#d5e2eb';
const academy='Fluent Future Academy';
const money=v=>'LKR '+Number(v??0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
export const ordered=slots=>[...slots].sort((a,b)=>days.indexOf(a.day)-days.indexOf(b.day)||a.startTime.localeCompare(b.startTime));
export function numberFor(id,x){
  if(x.receiptNo)return x.receiptNo;
  if(id.length<=14)return id;
  return 'R-'+id.replace(/-/g,'').slice(0,10).toUpperCase();
}
export function attendanceLink(id){
 const u=new URL('admin.html',location.href);u.hash='attend='+encodeURIComponent(id);return u.href;
}
const brandUrl='IMG/logo.jpeg';
async function image(url){
  if(!url)return null;
  const img=new Image();
  img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';
  img.src=url;
  let t;
  try{await Promise.race([img.decode(),new Promise((_,fail)=>t=setTimeout(fail,5500))]);return img}
  catch{return null}finally{clearTimeout(t)}
}
let logo;
export async function assets(){
  await document.fonts.ready;
  return logo??=image(brandUrl);
}
function page(width=210,height=297,scale=8){
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.scale(scale,scale);
  function box(x,y,w,h,color,r=0){
    ctx.fillStyle=color;
    if(!r||!ctx.roundRect)return ctx.fillRect(x,y,w,h);
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
  }
  function text(v,x,y,max,size=4,color=navy,weight=500,align='left'){
    ctx.textBaseline='middle';ctx.textAlign=align;ctx.fillStyle=color;
    ctx.font=weight+' '+(size*scale)+'px Inter, Arial, sans-serif';
    ctx.save();ctx.scale(1/scale,1/scale);ctx.fillText(String(v??'—'),x*scale,y*scale,max*scale);ctx.restore();
  }
  function qr(value,x,y,w){
    ctx.save();ctx.scale(1/scale,1/scale);drawQR(ctx,value,Math.round(x*scale),Math.round(y*scale),Math.round(w*scale));ctx.restore();
  }
  function mark(img,x,y,w,ink=false,rounded=false){
    if(img){
      const ratio=w/Math.max(img.width,img.height),a=img.width*ratio,b=img.height*ratio;
      const left=x+(w-a)/2,top=y+(w-b)/2;
      ctx.save();
      if(rounded){
        const r=Math.min(a,b)*.23;
        ctx.beginPath();ctx.moveTo(left+r,top);
        ctx.arcTo(left+a,top,left+a,top+b,r);
        ctx.arcTo(left+a,top+b,left,top+b,r);
        ctx.arcTo(left,top+b,left,top,r);
        ctx.arcTo(left,top,left+a,top,r);
        ctx.closePath();ctx.clip();
      }
      ctx.drawImage(img,left,top,a,b);ctx.restore();
    }else{
      box(x,y,w,w,ink?'black':blue,w/4);
      text('FF',x+w/2,y+w/2,w*.8,w*.46,'white',800,'center');
    }
  }
  function header(img,title,sub){
    box(12,12,186,1.6,blue);box(152,12,46,1.6,green);
    mark(img,12,20,19);
    text(academy,36,26,117,6,navy,800);text('Shaping Minds, Building Futures.',36,34,114,3.4,muted);
    text(title,198,25,54,4.4,blue,800,'right');text(sub,198,34,53,3.5,muted,600,'right');
    box(12,45,186,.32,line);
  }
  function footer(label){
    box(12,276,186,.3,line);text(academy,12,283,71,3.5,blue,700);
    text(label,198,283,108,3.3,muted,500,'right');
  }
  box(0,0,width,height,'white');
  return {canvas,width,height,ctx,box,text,qr,mark,header,footer};
}
export function payment(id,x,small,img){
  const no=numberFor(id,x),cls=x.className||'—',paid=money(x.amountPaid),balance=money(x.balanceAfter);
  const p=small?page(80,164,12):page(),{text,box,qr,mark,header,footer}=p;
  const details=[['Student',x.studentName],['Student ID',x.studentId],['Class',cls],['Payment mode',x.paymentMode]];
  const items=[['Course fee',money(x.totalFee)],['Previously paid',money(x.previousPaid)],['Amount received',paid],['Balance due',balance]];
  if(small){
    const mid=(v,y,size=3.5,b=700)=>text(v,40,y,69,size,'#000',b,'center');
    mark(img,33,4,14,true);mid(academy,22,4.6);mid('FEE RECEIPT',29,3.6);
    const pair=(k,v,y,b=500)=>{text(k,5,y,27,3.15,'black',b);text(v,75,y,41,3.2,'black',700,'right')};
    pair('Receipt',no,36,700);pair('Date',x.date,42);box(5,46,70,.3,'black');
    mid(x.studentName,52,4);
    details.slice(1).forEach(([k,v],i)=>pair(k,v,59+i*6));
    box(5,76,70,.35,'black');items.forEach(([k,v],i)=>pair(k,v,82+i*7,i>1?800:500));
    box(5,108,70,.45,'black');qr(id,23,110,34);
    mid('Scan for receipt ID',147,3);mid('Thank you for your payment.',155,3.2);
    return p;
  }
  header(img,'FEE RECEIPT',no);
  text('Payment received',12,59,123,8,navy,800);text(x.date,198,59,58,4.6,muted,600,'right');
  box(12,71,186,48,soft,4);
  details.forEach(([k,v],i)=>{
    const left=19+(i%2)*92,y=81+Math.floor(i/2)*21;
    text(k.toUpperCase(),left,y,80,3.1,blue,700);text(v,left,y+8,80,4.8,navy,700);
  });
  text('Payment details',12,133,130,5.3,navy,800);text('LKR',198,133,36,3.4,muted,700,'right');
  items.forEach(([k,v],i)=>{
    const y=149+i*17;
    if(i===2)box(12,y-8,186,16,'#e9f7ee',2);
    else box(12,y-8,186,.24,line);
    text(k,18,y,80,4.4,i===2?green:navy,i>=2?700:500);
    text(v,192,y,88,i===2?6:4.8,i===2?green:navy,800,'right');
  });
  box(12,211,186,.34,line);qr(id,12,220,40);
  text('Receipt verification',57,231,92,4.5,navy,700);
  text('Scan the QR and check the ID in Fees.',57,240,82,3.4,muted);
  text(no,57,249,85,4,blue,700);
  box(148,246,50,.3,muted);text('Authorized signature',173,253,50,3.25,muted,500,'center');
  footer('Thank you for your payment. Keep this receipt for your records.');
  return p;
}
export function gradeLabel(s,cls=''){
  const parse=v=>String(v??'').trim().match(/^(?:(?:grade|class|std|standard)\s*[-.:]?\s*)?0*([1-9]|1[0-3])(?:st|nd|rd|th)?$/i)?.[1];
  const grade=parse(s.grade)||parse(cls);
  const course=cls&&!parse(cls)&&cls!=='Unassigned'?cls:'';
  return grade?'Grade '+grade+(course?' • '+course:''):course||String(s.grade||'Unassigned');
}
export function attendanceCode(id,s={},cls='',img){
  const p=page(86,124,12),{box,text,mark,qr}=p;
  const mid=(v,y,size,color=navy,bold=700)=>text(v,43,y,76,size,color,bold,'center');
  box(0,0,86,26,soft);
  mark(img,6,5,15,false,true);
  text(academy,24,10,58,4.65,navy,800);
  text('STUDENT ATTENDANCE',24,17,57,2.85,blue,700);
  box(0,25,86,1,green);
  mid(s.name||id,34,5.3,navy,800);
  mid(gradeLabel(s,cls),41,3.8,muted);
  qr(attendanceLink(id),14,45,58);
  box(14,104,58,10,soft,3);
  mid(id,109,4.7,blue,800);
  mid('Show this code at attendance',119,3,green,600);
  return p;
}
export async function identity(students,cls,img){
  const single=students.length===1;
  const p=single?page(210,297,10):page(297,210,10);
  const {box,text,qr,mark,ctx}=p;
  const photos=await Promise.all(students.map(([,s])=>image(s.photoData?.startsWith('data:image/jpeg;base64,')?s.photoData:/^https:\/\//i.test(s.photoUrl)?s.photoUrl:null)));
  const w=53.98,h=85.6,gap=5,span=2*w+gap;
  text('STUDENT ID CARDS',14,9,100,3.2,blue,800);
  text('CR80   /   Actual size   /   100%',p.width-14,9,85,3,muted,600,'right');
  students.forEach(([id,s],i)=>{
    const x=single?(p.width-span)/2:(p.width-2*span-14)/2+(i%2)*(span+14);
    const y=single?26:16+Math.floor(i/2)*92,b=x+w+gap;
    const center=(left,v,top,size,color=navy,weight=700)=>text(v,left+w/2,y+top,w-5,size,color,weight,'center');
    for(const l of [x,b]){
      ctx.strokeStyle='#8195a6';ctx.lineWidth=.14;ctx.strokeRect(l,y,w,h);
      box(l+.2,y+.2,w-.4,13.6,soft);
      mark(img,l+2.5,y+2,10,false,true);
      text('Fluent Future',l+15,y+5.2,36,4.2,navy,800);
      text('A C A D E M Y',l+15,y+10.1,36,2.65,blue,700);
      box(l+.2,y+13.8,w-.4,.65,green);
      box(l+.2,y+h-2,w-.4,1.8,blue);
    }
    const cx=x+w/2,photo=photos[i];
    box(cx-12.5,y+18,25,31,soft,2);
    if(photo){
      const f=Math.max(23/photo.width,29/photo.height);
      ctx.save();ctx.beginPath();ctx.rect(cx-11.5,y+19,23,29);ctx.clip();
      ctx.drawImage(photo,cx-photo.width*f/2,y+33.5-photo.height*f/2,photo.width*f,photo.height*f);
      ctx.restore();
    }else{
      const initials=String(s.name||'FF').trim().split(/\s+/).slice(0,2).map(v=>v[0]).join('').toUpperCase();
      center(x,initials,33.5,7,blue,800);
    }
    center(x,'STUDENT',53,2.55,green,800);
    center(x,s.name,59.2,4.35,navy,800);
    center(x,gradeLabel(s,cls),66,3.15,muted,600);
    box(x+3,y+71,w-6,9,soft,2);
    center(x,id,75.5,3.85,blue,800);
    qr(attendanceLink(id),Math.round((b+w/2-17)*10)/10,y+16,34);
    center(b,id,51.5,3.5,blue,800);
    box(b+4,y+55,w-8,.25,line);
    center(b,'BLOOD GROUP',59.5,2.45,muted);
    center(b,s.bloodGroup||'—',65,3.9,navy,800);
    center(b,'EMERGENCY CONTACT',71.5,2.45,muted);
    center(b,s.parentPhone||s.phone||'—',77,3.65,navy,800);
  });
  text('Front on the left   /   Back on the right',p.width/2,single?120:201,p.width-28,3,muted,600,'center');
  return p;
}
export function schedule(cls,slots,img,student='',index=0,count=1){
  const p=page(),{box,text,header,footer}=p;
  header(img,'WEEKLY TIMETABLE',student||'Class schedule');
  text(cls,12,61,185,8.8,navy,800);
  const active=new Set(slots.map(s=>s.day));
  text('CLASS DAYS',12,76,33,3.1,muted,800);
  days.forEach((d,i)=>{
    const x=48+21.7*i;
    box(x,70,19.6,12,active.has(d)?'#dcf4e5':'#f0f4f8',3);
    text(d,x+9.8,76,16,3.65,active.has(d)?green:muted,active.has(d)?800:500,'center');
  });
  box(12,89,186,14,navy,2);
  const cols=[16,36,78,121,166],widths=[18,40,40,43,29];
  ['DAY','TIME','SUBJECT','TEACHER','ROOM'].forEach((s,i)=>text(s,cols[i],96,widths[i],3.2,'white',700));
  slots.forEach((s,i)=>{
    const y=114+Math.min(25,145/Math.max(1,slots.length-1))*i;
    const h=slots.length>7?14:20;
    box(12,y-h/2,186,h,i%2?'#f4f8fc':'#edf6ff',2);
    box(12,y-h/2,1.3,h,i%2?green:blue);
    [s.day,s.startTime+' – '+s.endTime,s.subject||'—',s.teacherName,s.room||'—'].forEach((v,j)=>text(v,cols[j],y,widths[j],j===1?4.2:3.85,j===0?blue:navy,j<2?800:600));
  });
  if(slots.length<7)text('Please arrive before your session begins.',12,266,185,3.65,green,700);
  footer('Weekly timetable    /    '+(index+1)+' of '+count);
  return p;
}

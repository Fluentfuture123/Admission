import {assets} from './paper.js?v=17';
import {drawQR} from './qr.js?v=spark5';
import {modal,dialog,row,field,error} from './ui.js?v=17';
import {photoPage,preview} from './files.js?v=17';
const defaults={
 academy:'Fluent Future Academy',subtitle:'',title:'Certificate of Completion',
 intro:'This certificate is proudly presented to',
 message:'For successfully completing the course of study in',
 signer:'',position:'Course Instructor',signature:'',roleLabel:'Academy Director',
 seal:'EXCELLENCE',gradeLabel:'GRADE',dateLabel:'ISSUED',
 color:'#10365a',accent:'#af7827',logo:''
};
const decode=async src=>{const img=new Image();img.src=src;await img.decode();return img};
export function paint(canvas,x,id,img,scale=1){
 const d={...defaults,...x.design},blue=d.color,gold=d.accent;
 const serif='Georgia,"Times New Roman",serif',sans='Inter,Arial,sans-serif';
 canvas.width=1782*scale;canvas.height=1260*scale;
 const c=canvas.getContext('2d');c.scale(scale,scale);
 const rect=(a,b,w,h,ink)=>{c.fillStyle=ink;c.fillRect(a,b,w,h)};
 const path=(pts,ink,width=2,fill=false)=>{
  c.beginPath();pts.forEach(([a,b],i)=>i?c.lineTo(a,b):c.moveTo(a,b));
  c.lineWidth=width;if(fill){c.fillStyle=ink;c.fill()}else{c.strokeStyle=ink;c.stroke()}
 };
 const ring=(x,y,r,ink,w=1,fill=false)=>{
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.lineWidth=w;
  if(fill){c.fillStyle=ink;c.fill()}else{c.strokeStyle=ink;c.stroke()}
 };
 const label=(v,x,y,size,max,ink=blue,font=sans,weight=600,spacing=0)=>{
   if(!v)return;
   c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';c.letterSpacing=spacing+'px';
   c.font=weight+' '+size+'px '+font;
   const fit=Math.min(1,max/c.measureText(v).width);
   c.font=weight+' '+Math.max(size*fit,Math.min(20,size))+'px '+font;
   c.fillText(v,x,y,max);c.letterSpacing='0px';
 };
 rect(0,0,1782,1260,blue);rect(24,24,1734,1212,'#fffdf6');
 c.save();c.globalAlpha=.04;
 for(let j=0;j<90;j++){
   const pts=[];
   for(let a=25;a<=1757;a+=4)pts.push([a,630+Math.sin(a*.005+j*.026)*335+Math.cos(a*.009-j*.034)*180]);
   path(pts,gold,1);
 }
 c.restore();
 for(const [border,width,color] of [[13,2,gold],[46,3,gold],[56,1,blue],[66,1,gold]]){
   c.lineWidth=width;c.strokeStyle=color;c.strokeRect(border,border,1782-2*border,1260-2*border);
 }
 for(const [a,b] of [[1,1],[1,-1],[-1,1],[-1,-1]]){
   c.save();c.translate(a>0?0:1782,b>0?0:1260);c.scale(a,b);
   path([[0,0],[306,0],[246,43],[113,43],[43,113],[43,246],[0,306]],blue,1,true);
   path([[12,263],[28,236],[28,103],[103,28],[236,28],[263,12]],gold,4);
   path([[80,212],[80,132],[132,80],[212,80]],gold,3);
   path([[92,92],[106,92],[92,106]],gold,1,true);
   for(let k=0;k<2;k++){
    c.save();if(k)c.transform(0,1,1,0,0,0);
    for(let i=0;i<6;i++){
     c.beginPath();c.ellipse(143+19*i,94,12-i,4,-.55,0,Math.PI*2);c.fillStyle=gold;c.fill();
    }
    c.restore();
   }
   c.restore();
 }
 if(img){
  const ratio=Math.min(170/img.width,119/img.height);
  c.drawImage(img,891-img.width*ratio/2,146-img.height*ratio/2,img.width*ratio,img.height*ratio);
 }else{ring(891,146,52,blue,1,true);label(d.academy.split(/\s+/).map(w=>w[0]).slice(0,3).join(''),891,147,34,86,'white',serif)}
 label(d.academy,891,246,43,1320,blue,sans,700,2);
 label(d.subtitle,891,296,22,1250,gold,sans,600,3);
 label(d.title,891,385,101,1490,blue,serif,500);
 for(const dir of [-1,1]){
  path([[891+dir*29,466],[891+dir*410,466]],gold,2);
  ring(891+dir*410,466,4,gold,0,true);
 }
 path([[873,466],[891,454],[909,466],[891,478]],gold,0,true);
 label(d.intro,891,525,32,1390,blue,serif,'italic');
 label(x.studentName,891,625,91,1460,blue,serif,'italic bold');
 path([[340,699],[1442,699]],gold,1.4);
 const words=d.message.split(' ');let lines=[''];
 c.font='400 30px '+sans;
 for(const w of words){
  if(lines.length<3&&c.measureText(lines.at(-1)+' '+w).width>1320)lines.push(w);
  else lines[lines.length-1]=(lines.at(-1)+' '+w).trim();
 }
 lines.forEach((line,i)=>label(line,891,763+(i-(lines.length-1)/2)*35,30,1360,blue,sans,400));
 label(x.className,891,856,54,1350,blue,serif,700);
 label([d.gradeLabel,x.grade].join('  '),640,925,23,452,gold,sans,700,2);
 ring(891,924,4,gold,0,true);
 label([d.dateLabel,x.issueDate].join('  '),1142,925,23,452,gold,sans,700,2);
 for(const [center,name,role] of [[367,d.signer,d.position],[1415,d.signature,d.roleLabel]]){
  label(name,center,1046,38,412,blue,serif,'italic');
  path([[center-198,1088],[center+198,1088]],gold,2);
  label(role,center,1123,23,410,blue,sans,600,1);
 }
 const medal=760,y=1062;
 for(let i=0;i<42;i++){
  c.save();c.translate(medal,y);c.rotate(i*Math.PI/21);c.strokeStyle=gold;
  c.lineWidth=1.5;c.beginPath();c.ellipse(0,0,91,59,0,0,Math.PI*2);c.stroke();c.restore();
 }
 ring(medal,y,73,blue,1,true);ring(medal,y,67,'#f3d79a',1.8);
 path(Array.from({length:10},(_,i)=>{
   const a=Math.PI*i/5-Math.PI/2,r=i%2?11:26;
   return [medal+Math.cos(a)*r,y-17+Math.sin(a)*r];
 }), '#f7d28d',1,true);
 label(d.seal,medal,y+28,15,119,'#ffe6b0',sans,700,1);
 if(id){
  const u=new URL('portal.html',location.href);u.searchParams.set('verify',id);
  c.save();c.resetTransform();drawQR(c,u.href,929*scale,956*scale,199*scale);c.restore();
 }else label('PREVIEW',1028,1058,24,210,blue,sans,700,2);
 label(id?'VERIFY  /  '+id:'Verification QR added on issue',891,1174,18,775,blue,sans,500,1);
 return {canvas,width:297,height:210};
}
export async function certificate(id,x){
 if(!x.isValid)throw Error('Certificate revoked');
 const logo=x.design?.logo?await decode(x.design.logo):await assets();
 const p=paint(document.createElement('canvas'),x,id,logo,2);
 preview('Certificate • '+x.studentName,'Certificate-'+id,[photoPage(p)],'A4 landscape • Scan the QR to check the current register.');
}
export async function designer(source,edit,save){
 let d={...defaults,...source.design},img=d.logo?await decode(d.logo):await assets(),loading=false;
 const input=(label,key)=>field(label,key,d[key],'text',['title','academy'].includes(key)?'required maxlength="100"':'maxlength="100"');
 const content=`<div class="awardEdit"><div class="awardPreview"><canvas aria-label="Certificate preview"></canvas><small>Live A4 preview • Name, course, grade, date, academy and title appear in public verification.</small></div><div>
 ${field('Student name','studentName',source.studentName,'text','required maxlength="180"')}
 ${field('Class or course','className',source.className,'text','required maxlength="150"')}
 ${row(field('Grade','grade',source.grade,'text','required maxlength="24"'),field('Issue date','issueDate',source.issueDate,'date'))}
 ${input('Academy','academy')+input('Certificate title','title')}
 <label>Change logo<input class="edit-input" type="file" accept="image/png,image/jpeg,image/webp" name="picture"></label>
 <button type="button" class="btn-control soft" id="resetLogo">Use academy logo</button>
 ${row(field('Ink','color',d.color,'color'),field('Border & seal','accent',d.accent,'color'))}
 ${input('Academy subtitle','subtitle')+input('Introduction','intro')}
 ${field('Achievement text','message',d.message,'text','maxlength="220"')}
 ${row(input('Grade label','gradeLabel'),input('Date label','dateLabel'))}
 ${input('Seal text','seal')+input('Left signature name','signer')+input('Left designation','position')+input('Right signature name','signature')+input('Right designation','roleLabel')}
 <label class="vary"><input type="checkbox" name="reuse"> Use this design for future certificates in this class</label>
 </div></div>`;
 modal(edit?'Customize certificate':'Design certificate',content,async()=>{
   if(loading)throw Error('Wait for the logo to finish loading.');
   const result=await save(read());
   await certificate(result.id,result.record);
 },edit?'Update & preview':'Issue & preview');
 dialog.classList.add('wideAward');
 const form=dialog.querySelector('form'),canvas=form.querySelector('canvas');
 function read(){
  const data=new FormData(form),design={...d};
  for(const key of Object.keys(defaults))if(key!=='logo')design[key]=String(data.get(key)??'').trim();
  return {design,reuse:form.elements.reuse.checked,...Object.fromEntries(['studentName','className','issueDate','grade'].map(k=>[k,String(data.get(k)||'').trim()]))};
 }
 function update(){paint(canvas,read(),edit?source.verificationCode:'',img)}
 form.oninput=update;form.onchange=update;
 dialog.addEventListener('close',()=>dialog.classList.remove('wideAward'),{once:true});
 async function change(file){
  if(loading)return;
  loading=true;
  try{
    if(!file){img=await assets();d.logo=''}
    else{
      if(file.size>8000000||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Choose a PNG, JPEG or WebP logo up to 8 MB.');
      const url=URL.createObjectURL(file);
      try{
       const pic=await decode(url),c=document.createElement('canvas');
       const ratio=Math.min(1,360/Math.max(pic.width,pic.height));
       c.width=Math.max(1,Math.round(pic.width*ratio));c.height=Math.max(1,Math.round(pic.height*ratio));
       const ctx=c.getContext('2d');ctx.drawImage(pic,0,0,c.width,c.height);
       let src=c.toDataURL();
       if(src.length>100000){
        ctx.globalCompositeOperation='destination-over';ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
        src=c.toDataURL('image/jpeg',.82);
       }
       if(src.length>100000)throw Error('Please use a smaller logo.');
       img=await decode(src);d.logo=src;
      }finally{URL.revokeObjectURL(url)}
    }
    update();
  }catch(e){error(e)}finally{loading=false}
 }
 form.elements.picture.onchange=e=>change(e.target.files[0]);
 form.querySelector('#resetLogo').onclick=()=>{form.elements.picture.value='';change(null)};
 update();
}

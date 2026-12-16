import {assets} from './paper.js?v=17';
import {drawQR} from './qr.js?v=spark5';
import {modal,dialog,row,field,error,select} from './ui.js?v=17';
import {photoPage,preview} from './files.js?v=17';
const defaults={
 academy:'Fluent Future Academy',subtitle:'',title:'Certificate of Completion',
 intro:'This certificate is proudly presented to',
 message:'For successfully completing the course of study in',
 signer:'',position:'Course Instructor',signature:'',roleLabel:'Academy Director',
 seal:'EXCELLENCE',gradeLabel:'GRADE',dateLabel:'ISSUED',
 registration:'',registrationSide:'right',color:'#102f50',accent:'#a57632',logo:''
};
const decode=async src=>{const img=new Image();img.src=src;await img.decode();return img};
function course(value){
 const text=String(value??'').trim(),m=text.match(/^(?:(?:grade|class|std|standard)\s*[-.:]?\s*)?0*([1-9]|1[0-3])(?:st|nd|rd|th)?$/i);
 return m?'Grade '+m[1]:text;
}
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
 rect(0,0,1782,1260,blue);
 const sheet=c.createRadialGradient(891,610,120,891,610,1040);
 sheet.addColorStop(0,'#fffefa');sheet.addColorStop(1,'#faf5e8');
 rect(28,28,1726,1204,sheet);
 const foil=c.createLinearGradient(0,0,1782,620);
 for(const [stop,tint] of [[0,gold],[.22,'#e9cc86'],[.42,gold],[.65,'#dabb77'],[1,gold]])foil.addColorStop(stop,tint);
 for(const [margin,size,tint] of [[14,2,foil],[37,3,gold],[58,1.6,gold],[69,2,blue],[75,1,gold]]){
   c.lineWidth=size;c.strokeStyle=tint;c.strokeRect(margin,margin,1782-2*margin,1260-2*margin);
 }
 function diamond(cx,cy,w,h,ink){path([[cx-w,cy],[cx,cy-h],[cx+w,cy],[cx,cy+h]],ink,0,true)}
 for(const side of [1,-1]){
  c.save();c.translate(side===1?0:1782,side===1?0:1260);c.scale(side,side);
  for(let i=53;i<1735;i+=14)diamond(i,48,5,3,foil);
  for(let i=53;i<1210;i+=14)diamond(48,i,3,5,foil);
  c.restore();
 }
 for(const sx of [1,-1])for(const sy of [1,-1]){
  c.save();c.translate(sx>0?0:1782,sy>0?0:1260);c.scale(sx,sy);
  path([[27,27],[237,27],[185,77],[151,77],[77,151],[77,185],[27,237]],blue,0,true);
  path([[41,200],[41,42],[202,42]],gold,3);
  path([[65,178],[65,65],[178,65]],gold,1.7);
  diamond(84,84,12,12,gold);
  for(const swap of [false,true]){
   c.save();if(swap)c.transform(0,1,1,0,0,0);
   path([[93,177],[177,93],[366,93]],gold,1.4);
   for(let i=0;i<9;i++){
    c.fillStyle=gold;c.beginPath();c.ellipse(174+i*18,106,12-i*.8,4.6-i*.25,-.61,0,Math.PI*2);c.fill();
   }
   c.restore();
  }
  c.restore();
 }
 c.save();c.translate(891,631);c.globalAlpha=.046;
 for(let j=0;j<45;j++){
  c.rotate(Math.PI/45);
  c.beginPath();c.ellipse(0,0,395,265,0,0,Math.PI*2);c.strokeStyle=gold;c.lineWidth=1.2;c.stroke();
 }
 c.restore();
 if(d.registration?.trim()){
  const col=d.registrationSide==='left'?387:1395;
  label('GOVT. REG. NO.',col,151,16,355,gold,sans,700,2.4);
  label(d.registration.trim(),col,182,24,408,blue,sans,600,1);
 }
 if(img){
  const ratio=Math.min(225/img.width,157/img.height);
  c.save();c.globalCompositeOperation='multiply';
  c.drawImage(img,891-img.width*ratio/2,164-img.height*ratio/2,img.width*ratio,img.height*ratio);
  c.restore();
 }else{
  ring(891,155,54,blue,1,true);ring(891,155,49,foil,2);
  label(d.academy.split(/\s+/).map(w=>w[0]).slice(0,3).join(''),891,155,34,84,'white',serif);
 }
 label(d.academy,891,274,47,1394,blue,serif,700,2);
 label(d.subtitle,891,322,21,1250,gold,sans,600,3);
 label(d.title,891,d.subtitle?406:387,98,1430,blue,serif,500);
 for(const dir of [-1,1]){
  path([[891+dir*48,471],[891+dir*400,471]],gold,1.6);
  path([[891+dir*66,477],[891+dir*300,477]],foil,1);
  diamond(891+dir*409,471,9,4,gold);
  diamond(891+dir*31,471,5,5,gold);
 }
 diamond(891,471,18,11,gold);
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
 label(course(x.className),891,856,54,1350,blue,serif,700);
 label([d.gradeLabel,x.grade].join('  '),640,925,23,452,gold,sans,700,2);
 ring(891,924,4,gold,0,true);
 label([d.dateLabel,x.issueDate].join('  '),1142,925,23,452,gold,sans,700,2);
 const left=d.showInstructor!==false,right=d.showDirector!==false;
 const both=left&&right;
 const signatures=both?[[375,d.signer,d.position],[1407,d.signature,d.roleLabel]]:
   [left?[891,d.signer,d.position]:[891,d.signature,d.roleLabel]];
 for(const [center,name,role] of signatures){
  label(name,center,1046,38,412,blue,serif,'italic');
  path([[center-198,1088],[center+198,1088]],gold,2);
  label(role,center,1123,23,410,blue,sans,600,1);
 }
 const medal=both?756:378,y=1072;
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
 const qx=both?1026:1404;
 if(id){
  const u=new URL('portal.html',location.href);u.searchParams.set('verify',id);
  c.save();c.resetTransform();drawQR(c,u.href,(qx-101)*scale,971*scale,202*scale);c.restore();
 }else{
  c.strokeStyle=gold;c.lineWidth=1;c.strokeRect(qx-80,992,160,160);
  label('QR',qx,1072,30,120,gold,serif);
 }
 return {canvas,width:297,height:210};
}
export async function certificate(id,x){
 if(!x.isValid)throw Error('Certificate revoked');
 const logo=x.design?.logo?await decode(x.design.logo):await assets();
 const p=paint(document.createElement('canvas'),x,id,logo,2);
 preview('Certificate • '+x.studentName,'Certificate-'+(x.serial||x.studentName),[photoPage(p)],'A4 landscape • Scan the QR to check the current register.');
}
export async function designer(source,edit,save){
 let d={...defaults,...source.design},img=d.logo?await decode(d.logo):await assets(),loading=false;
 const input=(label,key)=>field(label,key,d[key],'text',['title','academy'].includes(key)?'required maxlength="100"':'maxlength="100"');
 const content=`<div class="awardEdit"><div class="awardPreview"><canvas aria-label="Certificate preview"></canvas><small>Live A4 preview • Name, course, grade, date, academy and title appear in public verification.</small></div><div>
 ${field('Student name','studentName',source.studentName,'text','required maxlength="180"')}
 ${field('Class or course','className',course(source.className),'text','required maxlength="150"')}
 ${row(field('Grade','grade',source.grade,'text','required maxlength="24"'),field('Issue date','issueDate',source.issueDate,'date'))}
 ${input('Academy','academy')+input('Certificate title','title')}
 ${field('Government registration number (optional)','registration',d.registration,'text','maxlength="64" placeholder="Leave blank to hide"')}
 ${select('Registration number position','registrationSide',[['right','Top right'],['left','Top left']],d.registrationSide)}
 <label>Change logo<input class="edit-input" type="file" accept="image/png,image/jpeg,image/webp" name="picture"></label>
 <button type="button" class="btn-control soft" id="resetLogo">Use academy logo</button>
 ${row(field('Ink','color',d.color,'color'),field('Border & seal','accent',d.accent,'color'))}
 ${input('Academy subtitle','subtitle')+input('Introduction','intro')}
 ${field('Achievement text','message',d.message,'text','maxlength="220"')}
 ${row(input('Result label','gradeLabel'),input('Date label','dateLabel'))}
 ${input('Seal text','seal')}
 <h3>Signatures</h3><small>Tick one or both. A single signature is centered.</small>
 <label class="vary"><input type="checkbox" name="showInstructor" ${d.showInstructor!==false?'checked':''}> Course Instructor</label>
 <div id="instructorFields">${input('Instructor name','signer')+input('Designation','position')}</div>
 <label class="vary"><input type="checkbox" name="showDirector" ${d.showDirector!==false?'checked':''}> Academy Director</label>
 <div id="directorFields">${input('Director name','signature')+input('Designation','roleLabel')}</div>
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
  design.showInstructor=form.elements.showInstructor.checked;
  design.showDirector=form.elements.showDirector.checked;
  return {design,reuse:form.elements.reuse.checked,...Object.fromEntries(['studentName','className','issueDate','grade'].map(k=>[k,String(data.get(k)||'').trim()]))};
 }
 function update(e){
  const {showInstructor:left,showDirector:right}=form.elements;
  if(!left.checked&&!right.checked)(e?.target===right?left:right).checked=true;
  form.querySelector('#instructorFields').hidden=!left.checked;
  form.querySelector('#directorFields').hidden=!right.checked;
  paint(canvas,read(),edit?source.verificationCode:'',img);
 }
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

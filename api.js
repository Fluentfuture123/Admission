(function(){
'use strict';
class Invalid extends Error {}
function check(ok,message='Invalid request'){if(!ok)throw new Invalid(message)}
function key(id){
  check(typeof id==='string'&&/^[^.#$\[\]/\x00-\x1f\x7f]{1,128}$/.test(id)&&!(id in Object.prototype),'Invalid ID');
  return id;
}
function str(v,n=120,optional=false){
  check(typeof v==='string'&&v.length<=n&&(optional||v.trim()),'Missing or invalid field');
  return v.trim();
}
function date(v){
  check(/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v,'Invalid date');
  return v;
}
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Colombo'});
function amount(v){
  check(/^\d{1,10}(\.\d{1,2})?$/.test(String(v)),'Use a non-negative amount with up to two decimals');
  return Number(v);
}
function link(v){
  if(!v)return '';
  check(URL.canParse(str(v,2048))&&new URL(v).protocol==='https:','Use a valid HTTPS link');
  return v;
}
function pick(o,fields){return Object.fromEntries(fields.split(' ').filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]))}
function phone(v){return String(v||'').replace(/\D/g,'').replace(/^00/,'').replace(/^0/,'94')}
function person(d){
  const data=pick(d,'name age dob gender email phone school address subjects grade message');
  for(const k of Object.keys(data))data[k]=str(data[k],k==='message'?4000:500,true);
  for(const k of ['name','age','dob','gender','email','phone'])str(data[k],180);
  return data;
}
// Derive grade groups without migrating admissions or changing a manual assignment.
function gradeNumber(value){
 const m=String(value??'').trim().match(/^(?:(?:grade|class|std|standard)\s*[-.:]?\s*)?0*([1-9]|1[0-3])(?:st|nd|rd|th)?$/i);
 return m?Number(m[1]):0;
}
function attachGrades(r){
 r.classes=Object.fromEntries(Object.entries(r.classes||{}).filter(([,v])=>v&&typeof v==='object'));
 const groups=r.gradeGroups={};
 for(const [id,c] of Object.entries(r.classes).sort(([a],[b])=>a.localeCompare(b))){
   const n=gradeNumber(c.admissionGrade)||gradeNumber(c.name)||gradeNumber(c.className);
   if(n&&(!groups[n]||id==='grade_'+n))groups[n]=id;
 }
 for(const id of new Set([...Object.keys(r.submissions),...Object.keys(r.students)])){
   const a=r.submissions[id],s=r.students[id];
   if(a?.status==='Deleted'||(!a&&!s))continue;
   const n=gradeNumber(a?.grade)||gradeNumber(s?.grade);
   if(!n||groups[n])continue;
   let k='grade_'+n;
   while(Object.hasOwn(r.classes,k))k+='_';
   groups[n]=k;
   r.classes[k]={autoGroup:true,name:'Class '+n,admissionGrade:n,teacherName:'',roomNumber:''};
 }
 return r;
}
function student(r,id){
  const a=r.submissions?.[key(id)],s=r.students?.[id];
  if(a?.status==='Deleted'||(!a&&!s))return;
  const n=gradeNumber(a?.grade)||gradeNumber(s?.grade);
  const assigned=String(s?.classId||a?.classId||'');
  const gradeClass=r.gradeGroups[n]||'';
  const manual=assigned&&r.classes[assigned]?assigned:'';
  return {totalFee:0,paidFee:0,status:'active',...pick(a||{},'name phone grade admissionNumber'),...s,
    classId:manual||gradeClass||assigned,gradeClass,manualClass:manual};
}
function roster(r){
  const rows={};
  for(const id of new Set([...Object.keys(r.submissions||{}),...Object.keys(r.students||{})])){
    const s=student(r,id);
    if(s)rows[id]=s;
  }
  return rows;
}
const grade=p=>p>=75?'A':p>=65?'B':p>=55?'C':p>=40?'S':'F';
const names='students submissions classes attendance timetables fees assessments certificates audit_logs'.split(' ');
function view(r){
  for(const [id,s] of Object.entries(r.submissions)){
    if(s?.timestamp)r.audit_logs['form-'+id]={action:'create',targetType:'student',targetId:id,details:'Admission record',performedBy:'public-form',timestamp:Date.parse(s.timestamp)||0};
  }
  return {...pick(r,names.filter(k=>k!=='submissions').join(' ')),students:roster(r)}}
function activePlan(c){return c?.activePlan||'main'}
function updateDays(r,cid){
 const c=r.classes[cid],rows=Object.values(r.timetables).filter(x=>x.classId===cid&&(x.plan||'main')===activePlan(c));
 Object.assign(c,{scheduleDays:[...new Set(rows.map(t=>t.day))],startTime:rows.map(t=>t.startTime).sort()[0]||'',endTime:rows.map(t=>t.endTime).sort().at(-1)||''});
}
function clash(r,slot){
 const norm=v=>String(v||'').trim().replace(/\s+/g,' ').toLowerCase();
 for(const t of Object.values(r.timetables)){
   if(t===slot||t.day!==slot.day||slot.startTime>=t.endTime||slot.endTime<=t.startTime)continue;
   const same=t.classId===slot.classId;
   if((t.plan||'main')!==(same?(slot.plan||"main"):activePlan(r.classes[t.classId])))continue;
   if(!same&&(slot.plan||"main")!==activePlan(r.classes[slot.classId]))continue;
   const reason=same?'Class':slot.room&&norm(slot.room)===norm(t.room)?'Room':norm(slot.teacherName)===norm(t.teacherName)?'Teacher':'';
   check(!reason,t.day+' • '+reason+' already booked '+t.startTime+' – '+t.endTime+'. No sessions saved.');
 }
}
function courseName(v){
 const n=gradeNumber(v);
 return n?'Grade '+n:v;
}
function setSerial(r,record){
 if(record.serial)return;
 const used=new Set(Object.values(r.certificates||{}).map(x=>x.serial));
 let serial;
 do{
   const suffix=crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase().match(/.{4}/g).join('-');
   serial='FFA-'+record.issueDate.slice(0,4)+'-'+suffix;
 }while(used.has(serial));
 record.serial=serial;
}
function customize(record,d){
 const a=d.design;
 if(!a)return;
 const fields={};
 for(const k of ['academy','title','intro','message','signer','position','signature','roleLabel','subtitle','seal','gradeLabel','dateLabel']){
  fields[k]=str(a[k]??'',k==='message'?220:100,!['academy','title'].includes(k));
 }
 fields.registration=str(a.registration??'',64,true);
 fields.registrationSide=a.registrationSide==='left'?'left':'right';
 fields.showInstructor=a.showInstructor!==false;
 fields.showDirector=a.showDirector!==false;
 check(fields.showInstructor||fields.showDirector,'Select at least one signatory.');
 fields.color=/^#[0-9a-f]{6}$/i.test(a.color)?a.color:'#10365a';
 fields.accent=/^#[0-9a-f]{6}$/i.test(a.accent)?a.accent:'#b58232';
 if(a.logo){
  check(/^data:image\/(jpeg|png);base64,[a-zA-Z0-9+/]+=*$/.test(a.logo)&&a.logo.length<=100000,'Invalid logo.');
  fields.logo=a.logo;
 }
 Object.assign(record,{studentName:str(d.studentName,180),className:courseName(str(d.className,150)),grade:str(d.grade,24),issueDate:date(d.issueDate),design:fields,academy:fields.academy,title:fields.title});
}
function verify(c){return c?.isValid===true?pick(c,'serial academy title studentName className issueDate grade verificationCode isValid'):{isValid:false}}
async function mutate(r,action,d,user,nonce=crypto.randomUUID()){
  const uid=user.uid;
  const timestamp=Date.now(),by=uid||'public-form';
  let seq=0;
  function logAudit(action,targetType,targetId,details){
    (r.audit_logs??={})[nonce+'-'+seq++]={action,targetType,targetId,details,performedBy:by,timestamp};
    r.revision=nonce;
  }
  const id=d.id===undefined?undefined:key(d.id),cid=d.classId?key(d.classId):'';
  const c=cid&&r.classes?.[cid],s=id&&student(r,id);
  const active=x=>x&&x.status==='active'&&(x.classId===cid||x.gradeClass===cid);
  const ensureStudent=i=>{
    const x=student(r,key(i));check(x,'Student unavailable');
    const {manualClass,gradeClass,...fields}=x;
    return (r.students??={})[i]??={...fields,classId:manualClass,photoUrl:'',bloodGroup:'',parentPhone:x.phone||''};
  };
  switch(action){
    case 'edit':{
      check(s&&r.submissions?.[id]);
      const p=person(d.changes),x=ensureStudent(id);
      if(x.parentPhone===s.phone)x.parentPhone=p.phone;
      Object.assign(x,pick(p,'name phone grade'));
      Object.assign(r.submissions[id],p,{editedAt:new Date(timestamp).toISOString()});
      logAudit('edit','student',id,'Admission details');
      break;
    }
    case 'remove':
      check(Array.isArray(d.ids)&&d.ids.length);
      for(const i of d.ids){
        check(r.submissions?.[key(i)]);
        const x=ensureStudent(i);
        x.status='dropped';
        Object.assign(r.submissions[i],{status:'Deleted',deletedAt:new Date(timestamp).toISOString()});
        logAudit('delete','student',i,'Soft deletion');
      }break;
    case 'photo':{
      const x=ensureStudent(id);
      if(d.cloudUrl){
        const url=new URL(link(d.cloudUrl));
        check(url.origin==='https://res.cloudinary.com'&&url.pathname.startsWith('/cuizwen3/image/upload/')&&!url.username&&!url.password,'Unexpected Cloudinary URL.');
        delete x.photoData;x.photoUrl=url.href;
        logAudit('edit','student',id,'Linked Cloudinary ID photo');break;
      }
      const v=d.photoData;
      check(typeof v==='string'&&v.length<=48000&&(!v||/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(v)),'Choose a valid JPEG photo.');
      if(v)x.photoData=v;else delete x.photoData;
      x.photoUrl='';
      logAudit('edit','student',id,v?'Saved ID photo':'Removed ID photo');break;
    }
    case 'profile':{
      check(s&&(!cid||c));
      const x=ensureStudent(id);
      check(['active','dropped'].includes(d.status));
      const parentPhone=str(d.parentPhone,24);
      check(/^\d{8,15}$/.test(phone(parentPhone)),'Enter the registered phone with country code');
      const documents={};
      for(const k of ['identity','birth','marks'])documents[k]=link(d[k]);
      if(d.photoUrl&&d.photoUrl!==x.photoUrl)delete x.photoData;
      Object.assign(x,{classId:cid,status:d.status,bloodGroup:str(d.bloodGroup,12,true),parentPhone,photoUrl:link(d.photoUrl),documents:{...x.documents,...documents}});
      logAudit('edit','student',id,d.status+' • '+(cid||'Unassigned'));break;
    }
    case 'deleteClass':{
      check(c&&!c.autoGroup,'Automatic admission groups cannot be deleted.');
      check(!Object.values(roster(r)).some(x=>x.classId===cid||x.gradeClass===cid),'Move assigned students first. Admission grades with students must stay available.');
      check(!Object.values(r.timetables).some(t=>t?.classId===cid),'Remove this class’s timetable sessions first.');
      check(!Object.keys(c.studyMaterials||{}).length,'Remove the study material links first.');
      check(!r.attendance[cid]&&!r.assessments[cid]&&![...Object.values(r.fees),...Object.values(r.certificates)].some(t=>t?.classId===cid),'This class has saved history. Keep it to preserve attendance, grades, receipts and certificates.');
      delete r.classes[cid];
      logAudit('delete','class',cid,c.name||c.className||cid);break;
    }
    case 'class':{
      check(!cid||c);
      const n=gradeNumber(d.name);
      const previous=gradeNumber(c?.admissionGrade)||gradeNumber(c?.name)||gradeNumber(c?.className);
      check(!n||!r.gradeGroups[n]||r.gradeGroups[n]===cid,'This grade already exists. Select it and choose Edit class.');
      check(!previous||!n||previous===n,'Keep the original grade number. Create a separate class for another grade.');
      const i=cid||nonce;
      (r.classes??={})[i]={...c,...(previous||n?{admissionGrade:previous||n}:{}),name:str(d.name),teacherName:str(d.teacherName??"",120,true),roomNumber:str(d.roomNumber??'',120,true),scheduleDays:c?.scheduleDays||[],startTime:c?.startTime||'',endTime:c?.endTime||''};
      delete r.classes[i].autoGroup;
      logAudit(c?'edit':'create','class',i,d.name);return {classId:i};
    }
    case 'material':case 'removeMaterial':{
      check(c);
      if(action==='material')(c.studyMaterials??={})[nonce]={title:str(d.title),link:link(str(d.link,2048)),date:today()};
      else {check(c.studyMaterials?.[key(id)]);delete c.studyMaterials[id]}
      logAudit(action,'class',cid,id||nonce);break;
    }
    case 'newPlan':case 'activatePlan':case 'renamePlan':{
      check(c);
      const plan=action==='newPlan'?nonce:key(d.plan);
      const plans=c.plans??={};
      check(action==='newPlan'||plan==='main'||plans[plan]);
      if(action==='activatePlan'){
        const rows=Object.values(r.timetables).filter(t=>t.classId===cid&&(t.plan||'main')===plan);
        check(rows.length,'Add a session before activating this timetable.');
        c.activePlan=plan;
        for(const t of rows)clash(r,t);
        updateDays(r,cid);
      }else{
        const title=str(d.title,65);
        check(!Object.entries({main:'Weekly timetable',...plans}).some(([k,v])=>k!==plan&&v.toLowerCase()===title.toLowerCase()),'Choose a different timetable name.');
        plans[plan]=title;
      }
      logAudit(action,'timetable',plan,cid+' • '+(plans[plan]||'Weekly timetable'));return {plan};
    }
    case 'slot':case 'deleteSlot':{
      check(c);
      const slots=r.timetables??={};
      if(action==='deleteSlot'){check(slots[key(id)]?.classId===cid);delete slots[id]}
      else{
        const batch=d.sessions??[d];
        check(Array.isArray(batch)&&batch.length&&batch.length<=7,'Choose one to seven days.');
        const previousPlan=id?(slots[id]?.plan||'main'):null;
        if(id){check(slots[id]?.classId===cid&&batch.length===1,'Session no longer available');delete slots[id]}
        const plan=key(d.plan||previousPlan||activePlan(c));
        check(plan==='main'||c.plans?.[plan],'Timetable unavailable');
        const seen=new Set();
        for(const [j,item] of batch.entries()){
          const {day,startTime,endTime}=item,teacherName=str(item.teacherName),room=str(item.room??'',120,true);
          check(['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].includes(day)&&!seen.has(day),'Select each day once.');
          seen.add(day);
          check([startTime,endTime].every(t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t))&&startTime<endTime,day+' • End time must be later than start time.');
          const slot={classId:cid,plan,teacherName,room,day,startTime,endTime,subject:str(item.subject??'',80,true)};
          clash(r,slot);
          slots[id||(j?nonce+'-'+j:nonce)]=slot;
        }
      }
      updateDays(r,cid);
      logAudit(action,'timetable',id||nonce,cid+' • '+(d.sessions?.map(x=>x.day).join(', ')||d.day||'removed'));break;
    }
    case 'attendance':{
      check(c&&date(d.date)<=today(),'Select today or an earlier date');
      const row=(((r.attendance??={})[cid]??={})[d.date]??={});
      check(Object.keys(d.marks).length);
      for(const [i,status] of Object.entries(d.marks)){
        check(active(student(r,i))&&['present','absent','late'].includes(status),'Check class membership');
        if(d.scan&&row[i]?.status){
          if(row[i].status==='present')return {already:true};
          check(!['late','absent'].includes(row[i].status)||d.replace===row[i].status,'Already marked '+row[i].status+'. Review this student manually.');
        }
        row[i]={status,timestamp,markedBy:uid};
      }
      logAudit('mark','attendance',cid,d.date+' • '+Object.keys(d.marks).length);break;
    }
    case 'tuition':case 'pay':{
      const x=ensureStudent(id),paid=amount(s.paidFee),total=amount(s.totalFee);
      if(action==='tuition'){
        check(amount(d.totalFee)>=paid,'Total cannot be less than collected fees');
        x.totalFee=amount(d.totalFee);
        logAudit('edit','student',id,'Tuition '+total+' → '+x.totalFee);break;
      }
      const i=key(d.requestId),amountPaid=amount(d.amountPaid),paymentMode=d.paymentMode;
      check(['Cash','Bank transfer','Card'].includes(paymentMode));
      const fees=r.fees??={};
      if(fees[i]){check(fees[i].studentId===id&&fees[i].amountPaid===amountPaid&&fees[i].paymentMode===paymentMode);return {id:i,record:fees[i]}}
      const next=Number((paid+amountPaid).toFixed(2));
      check(amountPaid>0&&next<=total&&paid===amount(d.expectedPaid),'Check amount and refresh the balance before collecting');
      x.paidFee=next;
      const prefix='FF-'+today().slice(2,4)+'-';
      const last=Object.values(fees).reduce((max,item)=>{
        const no=item?.receiptNo||'';
        return no.startsWith(prefix)?Math.max(max,parseInt(no.slice(prefix.length),10)||0):max;
      },0);
      const receiptNo=prefix+String(last+1).padStart(4,'0');
      const cls=r.classes?.[s.classId];
      const record={receiptNo,createdAt:timestamp,className:cls?.name||cls?.className||'Unassigned',studentId:id,studentName:s.name,classId:s.classId,amountPaid,paymentMode,date:today(),balanceAfter:Number((total-next).toFixed(2)),totalFee:total,previousPaid:paid};
      record.verificationHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(i+JSON.stringify(record)))),b=>b.toString(16).padStart(2,'0')).join('');
      fees[i]=record;
      logAudit('create','fee',i,id+' • '+amountPaid);
      logAudit('edit','student',id,'Paid '+next);
      return {id:i,record};
    }
    case 'exam':case 'deleteExam':{
      check(c);
      const exams=(r.assessments??={})[cid]??={};
      if(id)check(exams[id]);
      if(action==='deleteExam'){check(id);delete exams[id]}
      else{
        const maxMarks=amount(d.maxMarks),scores={...exams[id]?.scores};
        check(maxMarks>0);
        for(const [i,v] of Object.entries(d.scores)){
          check(active(student(r,i))&&amount(v)<=maxMarks,'Review marks or class membership');
          scores[i]=amount(v);
        }
        check(Object.values(scores).every(v=>v<=maxMarks),'Existing mark exceeds maximum');
        exams[id||nonce]={examTitle:str(d.examTitle),maxMarks,date:date(d.date),scores};
      }
      logAudit(action==='deleteExam'?'delete':id?'edit':'create','grade',id||nonce,cid+' • '+(d.examTitle||'Exam'));break;
    }
    case 'issue':{
      check(c&&active(s));
      const exams=Object.values(r.assessments?.[cid]||{});
      check(exams.length&&exams.every(e=>e.scores?.[id]!=null),'Complete all exams first');
      const g=grade(exams.reduce((sum,e)=>sum+100*e.scores[id]/e.maxMarks,0)/exams.length);
      check(g!=='F','Minimum average is 40%');
      const certs=r.certificates??={};
      check(!Object.values(certs).some(x=>x.isValid&&x.studentId===id&&x.classId===cid),'Valid certificate already issued');
      const record={studentId:id,studentName:s.name,classId:cid,className:c.name||c.className,issueDate:today(),grade:g,verificationCode:nonce,isValid:true};
      customize(record,d);
      setSerial(r,record);
      if(d.reuse&&record.design)c.awardStyle=record.design;
      certs[nonce]=record;
      logAudit('create','certificate',nonce,id);return {id:nonce,record};
    }
    case 'editCertificate':{
      const record=r.certificates[key(id)];
      check(record?.isValid&&d.design,'Certificate unavailable');
      customize(record,d);
      setSerial(r,record);
      if(d.reuse&&record.design&&r.classes[record.classId])r.classes[record.classId].awardStyle=record.design;
      logAudit('edit','certificate',id,record.studentName+' • '+record.className);return {id,record};
    }
    case 'revoke':
      check(r.certificates?.[key(id)]?.isValid);
      r.certificates[id].isValid=false;
      logAudit('revoke','certificate',id,'Invalidated');break;
    default:check(false);
  }
  return {ok:true};
}
const read=async path=>(await db.ref(path).once('value')).val();
async function snapshot(){
  const pairs=await Promise.all(names.map(async k=>[k,(await read(k))||{}]));
  return attachGrades(Object.fromEntries(pairs));
}
window.academy=async(action,d={})=>{
  const user=firebase.auth().currentUser;
  check(user,'Please sign in again');
  if(action==='view')return view(await snapshot());
  const version=Number(await read('sparkRevision')||0);
  const original=await snapshot(),r=structuredClone(original);
  const result=await mutate(r,action,d,user);
  const changes={sparkRevision:version+1};
  for(const k of names){
    for(const i of new Set([...Object.keys(original[k]),...Object.keys(r[k])])){
      if(JSON.stringify(original[k][i])===JSON.stringify(r[k][i]))continue;
      changes[k+'/'+i]=r[k][i]??null;
      if(k==='certificates'){
        const cert=r[k][i],serial=cert?.serial||original[k][i]?.serial;
        changes['public_certificates/'+i]=verify(cert);
        if(serial&&/^FFA-\d{4}-(?:[A-F0-9]{4}-){2}[A-F0-9]{4}$/.test(serial)){
          changes['public_certificates/'+serial]=cert?.isValid?{ref:i}:{isValid:false};
        }
      }
    }
  }
  if(Object.keys(changes).length>1){
    try{await db.ref().update(changes)}
    catch(e){throw Error('Save failed. Refresh and check the latest records and Firebase rules before retrying.')}
  }
  return result;
};
})();

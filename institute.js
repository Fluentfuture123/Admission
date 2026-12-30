const ffAsk=(m,o)=>typeof window.ffConfirm==='function'?window.ffConfirm(m,o):Promise.resolve(window.confirm(m));
import {roll,identify,pendingAttendance,confirmEntry} from './roll.js?v=18';
import {designer} from './awards.js?v=19';
let feeClass='',admissionClass='',lastScreen='',pending=true;
const plans=new Map();
const activePlan=cls=>data.classes?.[cls]?.activePlan||'main';
const planOptions=cls=>Object.entries({main:'Weekly timetable',...data.classes?.[cls]?.plans});
const chosenPlan=cls=>planOptions(cls).some(([k])=>k===plans.get(cls))?plans.get(cls):activePlan(cls);
const planName=(cls,id)=>planOptions(cls).find(([k])=>k===id)?.[1]||'Weekly timetable';
import {$,root,esc,entries,values,cash,button as btn,badge,field,select,row,panel,cards,link,table,dialog,modal,error,load,receiptRows,certificateRows,today} from './ui.js?v=17';
import {numberFor,ordered} from './paper.js?v=17';
import {ids,receipt,certificate,timetableFile,studentQR} from './print.js?v=19';

import {sessionForm,photoEditor} from './options.js?v=17';

let lookup='';
const compact=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[\s\-_.]+/g,'');
const matches=(id,s,q=lookup)=>!compact(q)||[id,s?.admissionNumber,s?.name].some(v=>compact(v).includes(compact(q)));
const visible=()=>members().filter(([i,s])=>matches(i,s));
const matchRecord=x=>matches(x.studentId,data.students?.[x.studentId])||matches(x.studentId,{name:x.studentName});
const usesLookup=()=>!!current||!['Students','Admissions','Audit logs'].includes(tab);
const scoped=()=>!current&&['Classes','Attendance','Timetable','Gradebook','Certificates'].includes(tab);
function findBar(){
  return '<div class="findBar">'+field('Find a student','lookup',lookup,'search','placeholder="Admission no. or student name" autocomplete="off"')+
    btn('Clear','resetLookup')+'</div><div id="suggestions" aria-live="polite">'+suggestions()+'</div>';
}
function suggestions(){
  if(!compact(lookup))return '';
  const all=students().filter(([i,s])=>matches(i,s));
  if(!all.length)return '<p class="tip">No matching student. Check the name or admission number.</p>';
  const targets=all.filter(([,s])=>!scoped()||tab==='Timetable'||!inClass(s,cid));
  if(!targets.length)return '';
  const hits=targets.slice(0,8).map(([id,s])=>{
    const groups=classes().filter(([i])=>inClass(s,i)).map(([i])=>i);
    const commands=scoped()&&groups.length?groups.map(i=>btn(className(i),'jumpClass',i)).join(''):btn('Manage','manage',id);
    return '<div class="hit">'+who(id,s)+row(commands)+'</div>';
  });
  return '<div class="matches"><small>'+targets.length+(scoped()&&tab!=='Timetable'?' in other classes or unassigned':' matches')+(targets.length>8?' • Showing 8. Refine your search.':'')+'</small>'+hits.join('')+'</div>';
}
function bodyMarkup(){
  const requiresClass=['Classes','Timetable','Attendance','Gradebook','Certificates'].includes(tab);
  return requiresClass&&!cid?row('No active students with a class. Set the grade in Admissions.',primary('Admissions','tab','Admissions')):pages[tab]();
}
function applyLookup(){
  $('#suggestions').innerHTML=suggestions();
  if(!current&&tab!=='Overview'&&tab!=='Timetable')$('#picked').innerHTML=bodyMarkup();
}


let current='',studentSearch='',studentClass='',role,admin,tab,cid='',day=today(),filter='All',query='',data={},serial=0,charts=[],dirty=false;
const tabs={
  admin:['Students','Admissions','Access Requests','Overview','Classes','Attendance','Timetable','Fees','Gradebook','Certificates','Audit logs'],
  teacher:['Overview','Students','Classes','Attendance','Timetable','Gradebook','Certificates','Leave'],
  accountant:['Overview','Fees']
};
const className=id=>data.classes?.[id]?.name||data.classes?.[id]?.className||id||'Unassigned';
const classes=()=>{
 const used=new Set(students().filter(([,s])=>s.status==='active').flatMap(([,s])=>[s.classId,s.gradeClass]));
 return entries(data.classes).filter(([id])=>used.has(id)).map(([id])=>[id,className(id)]).sort((a,b)=>a[1].localeCompare(b[1],'en',{numeric:true}));};
const inClass=(s,i)=>!!i&&(s.classId===i||s.gradeClass===i);
const classLabels=s=>[...new Set([s.classId,s.gradeClass].filter(Boolean))].map(className).join(' · ')||'Unassigned';
const students=()=>entries(data.students);
const members=()=>students().filter(([,s])=>inClass(s,cid)&&s.status==='active');
const exams=()=>entries(data.assessments?.[cid]);
const due=s=>Math.round((s.totalFee-s.paidFee)*100)/100;
const status=s=>+s.totalFee===0?'Unbilled':due(s)<=0?'Paid':+s.paidFee?'Partial':'Pending';
const grade=p=>p>=75?'A':p>=65?'B':p>=55?'C':p>=40?'S':'F';
const rate=records=>records.length?Math.round(100*records.filter(x=>['present','late'].includes(x.status)).length/records.length):null;
const primary=(t,a,i)=>btn(t,a,i,'btn-refresh');
const danger=(t,a,i)=>admin?btn(t,a,i,'btn-danger'):'';
const name=(i,s)=>`<b>${esc(s.name)}</b><br><small>${esc(s.admissionNumber||i)}</small>`;
const selector=()=>select('Class','classId',classes(),cid);
const heading=(...actions)=>row(selector(),...actions);
const school='Fluent Future Academy';
function notify(id,absent=false){
 return btn(absent?'Notify Parent':'Remind',absent?'absenceMessage':'feeMessage',id);
}
function parentNumber(raw){
 const digits=raw.trim().replace(/[\s().-]/g,'');
 if(!/^\+?\d+$/.test(digits))return '';
 const value=digits.startsWith('+')?digits.slice(1):digits.startsWith('00')?digits.slice(2):
   /^0\d{9}$/.test(digits)?'94'+digits.slice(1):/^7\d{8}$/.test(digits)?'94'+digits:digits;
 return /^[1-9]\d{7,14}$/.test(value)&&(!value.startsWith('94')||value.length===11)?value:'';
}
function parentMessage(id,s,absent){
 if(!s||!tabs[role]?.includes(absent?'Attendance':'Fees'))throw Error('Access unavailable.');
 if(absent?data.attendance?.[cid]?.[day]?.[id]?.status!=='absent':!(due(s)>0))throw Error('Please refresh the record.');
 const clean=v=>String(v||'').replace(/[\r\n\t]+/g,' ').trim();
 const student=clean(s.name),raw=clean(s.parentPhone)||clean(s.phone);
 const number=parentNumber(raw);
 const grade=v=>/^\d+$/.test(v)?'Grade '+v:clean(v);
 const course=absent?grade(className(cid)):[...new Set([s.classId,s.gradeClass].filter(i=>data.classes?.[i]).map(i=>grade(className(i))))].join(' · ')||grade(s.grade);
 const date=absent?new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'';
 const en=absent?'Our attendance register shows your child was absent from this class. Please reply with the reason, or let us know if the entry needs correcting.':
 'A balance remains on your child’s class fees. Please arrange payment at your convenience. If you’ve already paid, thank you. Please reply with the receipt number so we can check our records.';
 const ta=absent?'கீழே குறிப்பிட்ட வகுப்புக்கு உங்கள் பிள்ளை வரவில்லை எனப் பதிவு செய்துள்ளோம். தயவுசெய்து காரணத்தைத் தெரிவிக்கவும். பதிவில் தவறு இருந்தால் இந்தச் செய்திக்குப் பதில் அனுப்பவும்.':
 'உங்கள் பிள்ளையின் வகுப்புக் கட்டணத்தில் மீதமுள்ள தொகையைக் கீழே காணலாம். தங்களுக்கு வசதியான நேரத்தில் செலுத்தவும். ஏற்கெனவே செலுத்தியிருந்தால் நன்றி. பதிவைச் சரிபார்க்க ரசீது எண்ணை மட்டும் அனுப்பவும்.';
 function template(lang){
   const t=(e,a)=>lang==='en'?e:lang==='ta'?a:e+' / '+a;
   const title=absent?t('Attendance update','வருகைப் பதிவு'):t('Fee reminder','கட்டண நினைவூட்டல்');
   const info=[student&&t('Student','மாணவர்')+': '+student,course&&t('Class','வகுப்பு')+': '+course,
     ...(absent?[t('Date','தேதி')+': '+date]:[t('Total fee','மொத்தக் கட்டணம்')+': '+cash(s.totalFee),t('Paid','செலுத்தியது')+': '+cash(s.paidFee),'*'+t('Balance due','மீதிக் கட்டணம்')+': '+cash(due(s))+'*'])].filter(Boolean).join('\n');
   const paragraphs=[lang!=='ta'&&'Dear Parent,\n'+en,lang!=='en'&&'அன்புள்ள பெற்றோரே,\n'+ta].filter(Boolean);
   return ['*'+school+'*\n'+title,...paragraphs,info,t('Thank you','நன்றி')+'\n'+school].join('\n\n');
 }
 modal(absent?'Attendance message':'Fee reminder',
   '<p class="tip"><strong>'+esc(student)+'</strong> · '+esc(s.admissionNumber||id)+'</p>'+
   field(s.parentPhone?'Parent WhatsApp number':'WhatsApp number · confirm parent contact','recipient',number?'+'+number:raw,'tel','autocomplete="off" maxlength="30"')+
   '<small>Check the number before sharing. Edits here apply only to this message.</small>'+
   '<div class="waLanguages" role="group" aria-label="Message language">'+[ ['both','English + தமிழ்'],['en','English'],['ta','தமிழ்'] ].map(([key,label])=>btn(label,'language',key)).join('')+'</div>'+
   '<label>Message · edit before sending<textarea class="edit-input waDraft" name="draft" rows="10" required></textarea></label>'+
   row(btn('Copy message','copyMessage'),'<small role="status" class="waStatus"></small>')+
   '<small>Review in WhatsApp and tap Send there.</small>',(d,form)=>{
     const phone=parentNumber(d.recipient),message=d.draft.trim();
     if(!phone){form.elements.recipient.focus();throw Error('Check the phone number. Use 07X XXX XXXX or include the country code.')}
     if(!message)throw Error('Enter a message.');
     if(message.length>1800)throw Error('Shorten your message to 1,800 characters or use Copy message.');
     if(dirty)throw Error('Records have changed. Close and reopen this reminder to check the latest details.');
     window.open('https://wa.me/'+phone+'?text='+encodeURIComponent(message),'_blank','noopener,noreferrer');
   },'Open WhatsApp');
 const form=dialog.querySelector('form'),draft=form.elements.draft,notice=form.querySelector('.waStatus');
 const languages=form.querySelectorAll('[data-act=language]'),drafts=new Map();
 let lang;
 function choose(key){
   if(lang)drafts.set(lang,draft.value);
   lang=key;draft.value=drafts.get(key)??template(key);draft.scrollTop=0;notice.textContent='';
   languages.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===key)));
 }
 languages.forEach(b=>b.onclick=()=>choose(b.dataset.id));
 choose('both');
 draft.oninput=()=>notice.textContent='';
 form.querySelector('[data-act=copyMessage]').onclick=async()=>{
   if(!draft.value.trim()){notice.textContent='Enter a message.';return}
   if(dirty){notice.textContent='Records changed. Reopen this reminder.';return}
   try{await navigator.clipboard.writeText(draft.value.trim());notice.textContent='Copied'}
   catch{draft.focus();draft.select();notice.textContent='Select Copy on your device.'}
 };
}
function kpis(list=students()){
  const sum=k=>list.reduce((n,[,s])=>n+Number(s[k]||0),0);
  const expected=sum('totalFee'),paid=sum('paidFee');
  return cards([['Total expected',cash(expected)],['Total collected',cash(paid)],['Pending dues',cash(expected-paid)]]);
}
function summary(){
  const active=students().filter(([,s])=>s.status==='active').length;
  const graphs=[['Enrollment','doughnut',['Active','Dropped'],[active,students().filter(([,s])=>s.status==='dropped').length]]];
  if(role!=='accountant')graphs.push(['Attendance by class (%)','bar',classes().map(x=>x[1]),classes().map(([id])=>rate(values(data.attendance?.[id]).flatMap(values)))]);
  if(role!=='teacher'){
    const months=Array.from({length:12},(_,i)=>{const dt=new Date(today());dt.setUTCDate(1);dt.setUTCMonth(dt.getUTCMonth()-11+i);return dt.toISOString().slice(0,7)});
    graphs.push(['Monthly collections (LKR)','line',months,months.map(m=>values(data.fees).filter(x=>x.date.startsWith(m)).reduce((n,x)=>n+Number(x.amountPaid),0))]);
  }
  const version=serial;
  load('Chart','ff-chart-4.4.7.js').then(()=>{
    if(version!==serial||tab!=='Overview')return;
    graphs.forEach(([label,type,labels,points],i)=>{
      const circle=type==='doughnut';
      charts.push(new Chart($('#graph'+i),{type,data:{labels,datasets:[{label,data:points,backgroundColor:circle?['#4caf50','#e2e8f0']:'#2196f3',borderColor:circle?'white':'#1976d2',borderRadius:6}]},options:{maintainAspectRatio:false,plugins:{legend:{display:circle}},scales:circle?{}:{y:{beginAtZero:true,...(type==='bar'?{max:100}:{})}}}}));
    });
  }).catch(error);
  return cards([['Active',active],['Dropped',graphs[0][3][1]],['Classes',classes().length]])+(role==='teacher'?'':kpis())+'<div class="graphs">'+graphs.map(([label],i)=>panel(label,`<div class="graph"><canvas id="graph${i}"></canvas></div>`)).join('')+'</div>';
}
const slotsFor=(cls,plan=chosenPlan(cls))=>ordered(entries(data.timetables).filter(([,v])=>v.classId===cls&&(v.plan||'main')===plan).map(([id,x])=>({...x,id})));
const who=(id,s)=>`<div class="studentLabel"><span class="avatar">${(photo=>photo?'<img alt="" loading="lazy" src="'+esc(photo)+'">':esc(s.name?.trim()?.charAt(0)?.toUpperCase()||'•'))(s.photoData?.startsWith('data:image/jpeg;base64,')?s.photoData:/^https:\/\//.test(s.photoUrl||'')?s.photoUrl:'')}</span><div>${name(id,s)}</div></div>`;
function rosterList(){
  const q=studentSearch.toLowerCase().trim();
  const list=students().filter(([i,s])=>(!studentClass||(studentClass==='-'?!s.classId:inClass(s,studentClass)))&&(matches(i,s,q)||[s.phone,s.parentPhone].some(v=>String(v||'').toLowerCase().includes(q)))).sort((a,b)=>String(a[1].name).localeCompare(String(b[1].name)));
  return table(['Student','Class','Status','Actions'],list.map(([i,s])=>[who(i,s),esc(classLabels(s)),badge(s.status),row(primary('Manage','manage',i),btn('QR code','qr',i),btn('ID card','id',i))]),'Students');
}
function directory(){
  if(current&&data.students?.[current])return hub(current,data.students[current]);
  current='';
  return `<div class="intro"><div><h3>Student directory</h3><p>Find a student, then choose Manage for their profile, payments and results.</p></div><a class="btn-control btn-export" href="form.html" target="_blank" rel="noopener">+ Add student</a></div>`+
  row(field('Search name, student ID or phone','studentSearch',studentSearch,'search','autocomplete="off" placeholder="Name, ID or phone"'),select('Filter by class','studentClass',[['','All classes'],...(students().some(([,v])=>!v.classId)?[['-','Unassigned']]:[]),...classes()],studentClass,false),studentClass&&studentClass!=='-'?primary('Print class IDs','ids'):btn('Print class IDs','chooseClass'))+
  '<div id="rosterList">'+rosterList()+'</div>';
}
const monthNames='January February March April May June July August September October November December'.split(' ');
let periodChoice='',profileMonth='';
function studentMarks(id){
 const rows=[];
 for(const [cls,dates] of entries(data.attendance)){
  for(const [date,marks] of entries(dates)){
   const mark=marks?.[id];
   if(mark?.status&&/^\d{4}-(0[1-9]|1[0-2])-[0-3]\d$/.test(date))rows.push({date,cls,status:mark.status});
  }
 }
 return rows.sort((a,b)=>b.date.localeCompare(a.date)||className(a.cls).localeCompare(className(b.cls)));
}
function attendanceArchive(id,history){
 const now=today().slice(0,7);
 profileMonth=now;
 const years=[...new Set([now.slice(0,4),...history.map(x=>x.date.slice(0,4))])].sort().reverse();
 const selected=periodChoice||now,year=selected.slice(0,4);
 const yearly=history.filter(x=>x.date.startsWith(year+'-'));
 const months=Array.from({length:12},()=>[]);
 for(const item of yearly)months[Number(item.date.slice(5,7))-1].push(item);
 const annual=selected===year;
 const index=Number(selected.slice(5))-1;
 const shown=annual?yearly:months[index];
 const period=annual?'Full year '+year:monthNames[index]+' '+year;
 const tab=(key,title,note='',disabled=false)=>`<button type="button" data-act="historyPeriod" data-id="${key}" aria-pressed="${key===selected}" ${disabled?'disabled':''}>${title}${note?'<small>'+note+'</small>':''}</button>`;
 const yearButtons=years.map(y=>`<button type="button" data-act="historyPeriod" data-id="${y}" aria-pressed="${year===y}">${y}</button>`).join('');
 const monthButtons=months.map((items,i)=>{
   const key=year+'-'+String(i+1).padStart(2,'0');
   const note=items.length?items.length+(items.length===1?' record':' records'):key===now?'Current':'—';
   return tab(key,monthNames[i],note,!items.length&&key!==now);
 }).join('');
 const score=rate(shown);
 const summary=['present','absent','late'].map(k=>'<span class="count-'+k+'">'+k[0].toUpperCase()+k.slice(1)+' <b>'+shown.filter(x=>x.status===k).length+'</b></span>').join('');
 const student=data.students[id];
 const result=shown.length?table(['Date','Class','Status'],shown.map(x=>{
   const title=String(className(x.cls)).trim().replace(/^(?:class\s*)?0*([1-9]|1[0-3])$/i,'Grade $1');
   return [esc(x.date),esc(title),badge(x.status)];
 }),'Attendance • '+period+' • '+(student.admissionNumber||id)+' • '+student.name):
 '<p class="tip">No attendance recorded for '+period+'.</p>';
 return `<div class="historyHead"><h3>Attendance history</h3><button type="button" data-act="historyPeriod" data-id="now">This month</button></div>
 <div class="historyYears" role="group" aria-label="Attendance years">${yearButtons}</div>
 <div class="historyMonths" role="group" aria-label="Months in ${year}">${monthButtons}</div>
 <div class="historyHead"><button type="button" data-act="historyPeriod" data-id="all" aria-pressed="${annual}">Full year · ${year}</button><small>${yearly.length} ${yearly.length===1?'record':'records'} in ${year}</small></div>
 <div class="historyStats" role="status"><strong>${period}${score===null?'':' · '+score+'%'}</strong>${summary}</div>${result}`;
}
function paintArchive(focus){
 const box=document.getElementById('attendanceArchive');
 if(!box||!current||!data.students?.[current])return;
 box.innerHTML=attendanceArchive(current,studentMarks(current));
 if(focus)box.querySelector('[data-id="'+focus+'"]')?.focus({preventScroll:true});
}
function checkPeriod(){
 if(current&&profileMonth!==today().slice(0,7))paintArchive();
}
if(typeof window.setInterval==='function'){
 window.setInterval(checkPeriod,60000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkPeriod()});
}


function hub(id,s){
 const own=records=>Object.fromEntries(entries(records).filter(([,item])=>item.studentId===id));
 const history=studentMarks(id);
 const pct=rate(history);
 const receipts=own(data.fees),certs=own(data.certificates);
 const assigned=s.classId&&data.classes?.[s.classId]&&s.status==='active';
 const legacy=getSubmissions().some(x=>x.cloudKey===id);
 return row(btn('← All students','back'),badge(s.status),badge(classLabels(s)))+
 `<div class="student-head">${who(id,s)}<p>${esc(s.parentPhone||s.phone||'Phone missing')} · Blood group ${esc(s.bloodGroup||'—')}</p></div>`+
 row(primary('Edit profile & documents','profile',id),btn(s.photoData||s.photoUrl?'Change ID photo':'Add ID photo','photo',id,'btn-export'),legacy?btn('Edit admission','editAdmission',id):'',btn('QR code','qr',id),btn('ID card','id',id))+
 (!assigned&&s.status==='active'?'<p class="tip">Set the admission grade or choose a class in Edit profile & documents before scanning attendance.</p>':'')+
 cards([['Overall attendance',pct==null?'No marks':pct+'%'],['Paid',cash(s.paidFee)],['Due',cash(due(s))]])+
 panel('Payments',row(badge(status(s)),btn('Set fee','tuition',id),due(s)>0?primary('Collect fee','pay',id)+notify(id):'')+(entries(receipts).length?receiptRows(receipts):'<p>No receipts yet.</p>'))+
 panel('Learning',row(btn('Progress','progress',id),assigned?btn('Class timetable','schedule',id):'',assigned?btn('Take attendance','toClass',s.classId):'')+
 '<section id="attendanceArchive" aria-label="Attendance history">'+attendanceArchive(id,history)+'</section>')+
 (entries(certs).length?panel('Certificates',certificateRows(certs,true)):'');
}
function profile(id,s){
  const docs=[['identity','ID proof'],['birth','Birth certificate'],['marks','Previous marksheet']];
  modal(s.name+' • '+id,row(select('Class assignment','classId',[['',s.gradeClass?'Use admission grade • '+className(s.gradeClass):'Unassigned'],...(s.manualClass&&!classes().some(([i])=>i===s.manualClass)?[[s.manualClass,className(s.manualClass)+' (current)']]:[]),...classes()],s.manualClass??s.classId,false),select('Status','status',['active','dropped'],s.status))+
    row(field('Parent phone','parentPhone',s.parentPhone||s.phone,'tel'),field('Blood group','bloodGroup',s.bloodGroup,'text','maxlength="12"'))+
    field('Photo URL (optional)','photoUrl',s.photoUrl,'url','')+'<small>Use Manage → Add ID photo to upload a picture. A new link replaces an uploaded photo.</small>'+'<h3>Student documents</h3><p>Paste a restricted sharing link from your school drive for each document, then save. Only links are stored here. Clear a link and save to remove it. The original file stays in your drive.</p>'+
    docs.map(([k,t])=>row(field(t+' link (optional)',k,s.documents?.[k],'url','placeholder="https://…"'),link(s.documents?.[k],'Preview'),link(s.documents?.[k],'Download',true))).join(''),
    d=>save('profile',{...d,id}));
}
function classPage(){
  const c=data.classes?.[cid];
  return row(selector(),btn('Edit class','editClass'))+(c?
    panel('Students • '+className(cid),row(badge(visible().length+' active'),btn('Attendance','toClass',cid),btn(compact(lookup)?'Print matching IDs':'Print class IDs','groupIds',cid))+
      table(['Student','Status','Actions'],students().filter(([i,s])=>inClass(s,cid)&&matches(i,s)).map(([id,s])=>[who(id,s),badge(s.status),row(primary('Manage','manage',id),btn('ID card','id',id),btn('QR code','qr',id))]),'Class roster'))+
    panel('Teacher & materials',row(badge(c.teacherName||'Teacher unassigned'),c.roomNumber?badge('Classroom • '+c.roomNumber):'',esc(values(c.scheduleDays).join(' · ')),primary('Post material','material'))+
    table(['Date','Study material','Actions'],entries(c.studyMaterials).map(([i,m])=>[esc(m.date),link(m.link,m.title),danger('Remove','removeMaterial',i)]),'Materials')):'');
}
function timetable(){
  const slots=slotsFor(cid);
  const plan=chosenPlan(cid),live=plan===activePlan(cid);
  return heading(select('Timetable','chosenPlan',planOptions(cid),plan),btn('New timetable','newPlan'),btn('Rename','renamePlan'))+
    row(badge(live?'Active':'Inactive'),!live&&slots.length?btn('Make active','activatePlan'):'',primary('Add session','slot'),slots.length?btn('PDF, image & share','schedule','','btn-export'):'')+
    (slots.length?table(['Day','Time','Subject','Teacher','Classroom','Actions'],slots.map(x=>[badge(x.day),esc(x.startTime+' – '+x.endTime),esc(x.subject||"—"),esc(x.teacherName),esc(x.room||'—'),row(btn('Edit','editSlot',x.id),danger('Delete','deleteSlot',x.id))]),'Timetable'):'<p class="tip">Add your first session to create the weekly timetable for this class.</p>');
}
function attendance(){
  return '<p class="tip">Select a class and date. Scan QR keeps the camera open for the whole class. You can also use an ID photo or type the admission number.</p>'+heading(field('Date','date',day,'date','max="'+today()+'"'),primary(compact(lookup)?'Mark '+visible().length+' matching present':'Mark All Present','all'),btn('Scan QR','scan'),btn('Student QR codes','showQR'))+
    table(['Student','Status','Mark attendance','Contact'],visible().map(([i,x])=>{
      const current=data.attendance?.[cid]?.[day]?.[i]?.status;
      return [name(i,x),badge(current||'Unmarked'),row(...['present','absent','late'].map(t=>btn(t[0].toUpperCase()+t.slice(1),t,i,t===current?'btn-refresh':'soft'))),current==='absent'?notify(i,true):''];
    }),'Attendance');
}
async function scan(){
 const cls=cid,date=day;
 await roll(className(cls),date,members(),data.attendance?.[cls]?.[date]||{},(id,replace)=>save('attendance',{classId:cls,date,scan:true,replace,marks:{[id]:'present'}}));
}

function fees(){
  const selected=students().filter(([,s])=>!feeClass||inClass(s,feeClass));
  return kpis(selected)+row(btn('Verify receipt','lookupReceipt'),select('Class','feeClass',[['','All classes'],...classes()],feeClass,false),select('Payment status','filter',['All','Paid','Partial','Pending','Unbilled'],filter))+
    table(['Student','Status','Expected','Collected','Due','Actions'],selected.filter(([i,s])=>matches(i,s)&&(filter==='All'||status(s)===filter)).map(([i,s])=>[name(i,s),badge(status(s)),cash(s.totalFee),cash(s.paidFee),cash(due(s)),row(btn('Set fee','tuition',i),due(s)>0?primary('Collect fee','pay',i)+notify(i):'')]),'Fees')+panel('Receipt register',receiptRows(Object.fromEntries(entries(data.fees).filter(([,x])=>matchRecord(x)&&(!feeClass||inClass(data.students?.[x.studentId]||{},feeClass))))));
}
function exam(id){
  const x=data.assessments?.[cid]?.[id],list=members();
  modal(x?'Edit gradebook':'Create exam',row(field('Exam title','examTitle',x?.examTitle),field('Maximum marks','maxMarks',x?.maxMarks??100,'number','required min="0.01" step="0.01"'),field('Exam date','date',x?.date||today(),'date'))+
    field('Find a student','scoreSearch',lookup,'search','placeholder="Admission no. or name" autocomplete="off"')+'<small id="scoreCount"></small>'+table(['Student','Marks','Result'],list.map(([i,s],j)=>[name(i,s),field('','score'+j,x?.scores?.[i]??'','number','min="0" step="0.01" aria-label="Marks" '+(x?.scores?.[i]!=null?'required':'')),'']),'Scores'),
    d=>save('exam',{id:id||undefined,classId:cid,examTitle:d.examTitle,maxMarks:d.maxMarks,date:d.date,scores:Object.fromEntries(list.map(([i],j)=>[i,d['score'+j]]).filter(([,v])=>v!==''))}));
  const calc=()=>dialog.querySelectorAll('tbody tr').forEach(tr=>{
    const input=tr.querySelector('input'),max=dialog.querySelector('[name=maxMarks]').value;
    input.max=max;
    const p=100*input.value/max;
    tr.lastElementChild.textContent=input.value&&+max>0?p.toFixed(1)+'% · '+grade(p):'—';
  });
  const restrict=()=>{
    const q=dialog.querySelector('[name=scoreSearch]').value;
    let count=0;
    dialog.querySelectorAll('tbody tr').forEach((tr,j)=>{
      tr.hidden=!matches(list[j][0],list[j][1],q);
      if(!tr.hidden)count++;
    });
    dialog.querySelector('#scoreCount').textContent=count+' of '+list.length+' students shown. Your other marks are retained.';
  };
  dialog.querySelector('form').addEventListener('invalid',e=>{
    if(e.target.closest('tr')?.hidden){
      dialog.querySelector('[name=scoreSearch]').value='';
      restrict();
    }
  },true);
  dialog.querySelector('form').oninput=e=>e.target.name==='scoreSearch'?restrict():calc();calc();restrict();
}
function results(i){
  const points=exams().map(([,x])=>x.scores?.[i]==null?null:x.scores[i]*100/x.maxMarks);
  return points.length&&!points.includes(null)?points.reduce((n,v)=>n+v,0)/points.length:null;
}
function academics(){
  const cert=tab==='Certificates';
  return heading(cert?'':primary('New exam','exam'))+(cert?'<p>Complete all class exams with at least 40% average to issue a certificate. Use Verify below to check a certificate or Copy link to share the public result.</p>':
    table(['Exam','Date','Maximum','Actions'],exams().map(([i,x])=>[esc(x.examTitle),esc(x.date),esc(x.maxMarks),row(btn('Enter marks','exam',i),danger('Delete','deleteExam',i))]),'Exams'))+
    table(['Student','Average','Grade','Actions'],visible().map(([i,s])=>{
      const p=results(i),issued=values(data.certificates).some(x=>x.classId===cid&&x.studentId===i&&x.isValid);
      return [name(i,s),p==null?'Incomplete':p.toFixed(1)+'%',p==null?'—':badge(grade(p)),row(btn('Progress','progress',i),cert&&p>=40&&!issued?primary('Design & issue','issue',i):'')];
    }),'Progress')+(cert?certificateRows(Object.fromEntries(entries(data.certificates).filter(([,x])=>matchRecord(x)&&(x.classId===cid||!x.classId&&x.className===className(cid)))),admin):'');
}
function progress(id,s){
  modal(s.name+' • Progress',table(['Class','Exam','Score','Achievement'],entries(data.assessments).flatMap(([cls,exams])=>entries(exams).filter(([,x])=>inClass(s,cls)||x.scores?.[id]!=null).map(([,x])=>{
    const m=x.scores?.[id],p=100*m/x.maxMarks;
    return [esc(className(cls)),esc(x.examTitle),m==null?'—':esc(m+' / '+x.maxMarks),m==null?'Unmarked':`<progress value="${p}" max="100"></progress> ${p.toFixed(1)}% · ${grade(p)}`];
  })),'Progress'));
}
function logs(){
  return field('Search by admission no., name or event','query',query,'search','')+'<div id="events">'+events()+'</div>';
}
function events(){
  const people=students().filter(([i,s])=>matches(i,s,query)).map(([i])=>compact(i));
  const rows=values(data.audit_logs).sort((a,b)=>b.timestamp-a.timestamp).map(x=>[new Date(x.timestamp).toLocaleString(),x.action,x.targetType,x.targetId,x.details,x.performedBy]);
  return table(['Time','Action','Type','ID','Details','By'],rows.filter(xs=>!query||compact(xs.join(' ')).includes(compact(query))||people.some(i=>compact(xs[3])===i||compact(xs[4]).startsWith(i))).map(xs=>xs.map(esc)),'Audit');
}
const pages={Overview:summary,Students:directory,Classes:classPage,Timetable:timetable,Attendance:attendance,Fees:fees,Gradebook:academics,Certificates:academics,'Audit logs':logs};
import {startReview,mountReview} from './review.js?v=27';
function render(){
  const screen=tab+'|'+current;
  if(screen!==lastScreen){
    lastScreen=screen;
    const host=tab==='Admissions'?$('#legacy'):root;
    if(host.animate&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
      host.animate([{opacity:0,transform:'translateY(22px)'},{opacity:1,transform:'translateY(0)'}],{duration:520,easing:'cubic-bezier(.16,1,.3,1)'});
    }
  }
  charts.forEach(x=>x.destroy());charts=[];
  
  const tabsHtml=tabs[role].map(t=>btn(t,'tab',t,tab===t?'btn-refresh':'soft')).join('');
  $('#tabs').innerHTML=`<div class="modulebar"><label>Go to<select name="module" class="edit-input" aria-label="Go to section">${tabs[role].map(t=>`<option ${t===tab?'selected':''}>${t}</option>`).join('')}</select></label>${btn('Sign out','logout')}</div><div class="desktopNav">${tabsHtml}<a href="portal.html">Verify certificate</a>${btn('Sign out','logout')}</div>`;
  $('#tabs select').onchange=e=>action('tab',e.target.value);
  $('#legacy').hidden=tab!=='Admissions';root.hidden=tab==='Admissions';
  if(admin&&tab==='Access Requests'){mountReview(root);return}
  const available=classes();
  if(!available.some(([i])=>i===feeClass))feeClass='';
  if(!available.some(([i])=>i===admissionClass))admissionClass='';
  if(root.hidden){
    root.innerHTML='';
    const host=$('#admissionChoices');
    host.innerHTML=row(select('Class','admissionClass',[['','All classes'],...available],admissionClass,false));
    window.inAdmissionClass=id=>!admissionClass||inClass(data.students?.[id]||{},admissionClass);
    host.onchange=e=>{admissionClass=e.target.value;window.filterSubmissions?.()};
    window.filterSubmissions?.();
    return;
  }
  if(!available.some(([i])=>i===cid))cid=available[0]?.[0]||'';
  if(studentClass!=='-'&&!available.some(([i])=>i===studentClass))studentClass='';

  const tips={Classes:'Admission grades appear automatically. Select a class to see its students. Only classes with active students appear here.',Fees:'Totals cover the selected class. Search filters the student and receipt lists below.',Gradebook:'Create an exam, enter the marks and save. Blank marks stay ungraded.',Timetable:'New timetables start inactive. Make active replaces the current weekly schedule and keeps the previous one. Teacher and classroom clashes are checked on activation.'};
  root.innerHTML=panel(current&&tab==='Students'?'Student profile':tab,(tips[tab]?'<p class="tip">'+tips[tab]+'</p>':'')+(usesLookup()?findBar():'')+'<div id="picked">'+bodyMarkup()+'</div>'+(tab==='Certificates'?'<a href="portal.html" target="_blank" rel="noopener">Check another certificate</a>':''));

}
async function refresh(){
  const n=++serial;
  const focused=document.activeElement,search=focused?.name;
  const next=await academy('view');
  if(n!==serial)return;
  if(dialog.open){dirty=true;return}
  const retain=focused===document.activeElement&&['studentSearch','query','lookup'].includes(search);
  const caret=retain?focused.selectionStart:0;
  data=next;render();
  if(pending){
    pending=false;
    const code=pendingAttendance();
    if(code&&tabs[role].includes('Attendance')){
      const hit=identify(code,students().filter(([,s])=>s.status==='active'));
      const groups=hit?classes().filter(([i])=>inClass(hit[1],i)):[];
      if(!groups.length){modal('Attendance','<p>No active class found for this ID.</p>');return}
      const [id,student]=hit;
      cid=groups[0][0];day=today();tab='Attendance';lookup=id;render();
      confirmEntry(student,groups,async d=>{
        cid=d.group;day=d.when;
        const old=data.attendance?.[cid]?.[day]?.[id]?.status;
        if(old&&old!=='present'&&!await ffAsk('Change '+old+' to present?',{title:'Update attendance?',confirmText:'Mark present',cancelText:'Keep '+old,tone:'warn'}))throw Error('No change made.');
        const result=await save('attendance',{classId:cid,date:day,marks:{[id]:'present'},scan:true,replace:old||''});
        showAdminToast(result.already?'Already present':student.name+' • Present');
      });
    }
  }
  if(retain){
    const el=root.querySelector('[name="'+search+'"]');
    el?.focus({preventScroll:true});el?.setSelectionRange(caret,caret);
  }
}
dialog.addEventListener('close',()=>{if(dirty){dirty=false;refresh().catch(error)}});
async function save(action,d){
  const result=await academy(action,d);
  if(result.classId)cid=result.classId;
  if(dialog.open)dirty=true;else refresh().catch(error);
  return result;
}
const mark=marks=>save('attendance',{classId:cid,date:day,marks});
root.onchange=e=>{
  const {name,value}=e.target;
  if(name==='studentClass')studentClass=value;
  else if(name==='chosenPlan')plans.set(cid,value);
  else if(name==='date'){if(!value||value>today())return render();day=value}
  else if(name==='classId')cid=value;
  else if(name==='feeClass')feeClass=value;
  else if(name==='filter')filter=value;
  else return;
  render();
};
root.oninput=e=>{if(e.target.name==='lookup'){lookup=e.target.value;applyLookup();return}if(e.target.name==='studentSearch'){studentSearch=e.target.value;$('#rosterList').innerHTML=rosterList()}if(e.target.name==='query'){query=e.target.value;$('#events').innerHTML=events()}};
function verifyReceipt(){
 modal('Verify receipt',row(btn('Scan QR','scanFee','','btn-export'),btn('Choose QR photo','photoFee'))+
 '<input hidden type="file" accept="image/*" id="feePhoto"><div id="feeReader"></div>'+
 '<p role="status" id="feeHint">Scan a receipt to check it, or a student card to find receipts.</p>'+
 field('Receipt number or ID','code','','text','required autocomplete="off" maxlength="512"'),async d=>{
   await stop();
   if(!alive())return;
   const code=d.code.trim();
   if(!code)throw Error('Enter a receipt number.');
   hint.textContent='Checking records…';
   const source=await academy('view');
   if(!alive())return;
   const fees=entries(source.fees);
   const exact=fees.find(([id])=>id===code);
   const hits=exact?[exact]:fees.filter(([id,x])=>String(numberFor(id,x)).toUpperCase()===code.toUpperCase());
   function show([id,x]){
    modal('Receipt on file',badge('Recorded')+'<h3>'+esc(numberFor(id,x))+'</h3><p>'+esc(x.studentName)+' · '+esc(x.date)+'</p><p>'+cash(x.amountPaid)+' · '+esc(x.paymentMode)+'</p><p>Balance '+cash(x.balanceAfter)+'</p>');
   }
   if(hits.length===1)return show(hits[0]);
   hint.textContent='Scan again or enter a receipt number.';
   if(hits.length)throw Error('Multiple matches. Scan the original receipt QR.');
   const student=identify(code,entries(source.students));
   if(!student)throw Error('No matching receipt or student ID.');
   const list=fees.filter(([,x])=>x.studentId===student[0]).sort((a,b)=>String(b[1].date).localeCompare(String(a[1].date)));
   modal('Student receipts','<h3>'+esc(student[1].name)+'</h3>'+(list.length?'<p>Select a receipt to check its details.</p>'+list.map(([id,x],n)=>row(btn(numberFor(id,x)+' · '+x.date+' · '+cash(x.amountPaid),'feeDetails',n))).join(''):'<p>No receipts on file.</p>'));
   dialog.querySelectorAll('[data-act=feeDetails]').forEach(b=>b.onclick=()=>show(list[Number(b.dataset.id)]));
 },'Check record');
 const form=dialog.querySelector('form'),get=q=>form.querySelector(q);
 const hint=get('#feeHint'),scan=get('[data-act=scanFee]'),photo=get('[data-act=photoFee]'),file=get('#feePhoto');
 const alive=()=>dialog.open&&form.isConnected;
 let reader,version=0,closing=Promise.resolve();
 function stop(){
   ++version;
   const old=reader;reader=null;
   scan.textContent='Scan QR';
   closing=closing.then(async()=>{
     if(old?.isScanning)await old.stop();
     if(old&&form.isConnected)old.clear();
   }).catch(()=>get('#feeReader').querySelectorAll('video').forEach(v=>v.srcObject?.getTracks().forEach(t=>t.stop())));
   return closing;
 }
 const hide=()=>{if(document.hidden&&reader){stop();hint.textContent='Camera paused. Tap Scan QR to restart.'}};
 document.addEventListener('visibilitychange',hide);
 dialog.addEventListener('close',()=>{document.removeEventListener('visibilitychange',hide);stop()},{once:true});
 async function read(image){
   if(get('.modal-footer .btn-export').disabled)return;
   scan.disabled=photo.disabled=true;
   const stopped=stop(),key=version;
   const valid=()=>alive()&&version===key;
   try{
     await stopped;
     hint.textContent=image?'Reading photo…':'Allow camera access, then point at the QR. If needed, turn the code sideways.';
     await load('Html5Qrcode','scanner.min.js?v=238');
     if(!valid())return;
     const qr=reader=new Html5Qrcode('feeReader',{formatsToSupport:[0],verbose:false});
     const found=value=>{
       if(!valid())return;
       ++version;
       if(!value.trim()||value.length>512){stop();hint.textContent='Invalid QR. Try another.';return}
       form.elements.code.value=value.trim();
       form.requestSubmit();
     };
     if(image){
       let value;
       try{value=await qr.scanFile(image,false)}
       catch{
         if(!valid())return;
         // Retry at a different angle for QR patterns missed in the first pass.
         const bitmap=await createImageBitmap(image);
         const canvas=document.createElement('canvas');
         const scale=Math.min(1,2000/Math.max(bitmap.width,bitmap.height));
         canvas.width=Math.round(bitmap.height*scale);
         canvas.height=Math.round(bitmap.width*scale);
         const ctx=canvas.getContext('2d');
         ctx.translate(canvas.width,0);
         ctx.rotate(Math.PI/2);
         ctx.drawImage(bitmap,0,0,canvas.height,canvas.width);
         bitmap.close();
         const blob=await new Promise(resolve=>canvas.toBlob(resolve));
         if(!valid())return;
         value=await qr.scanFile(new File([blob],'retry.png',{type:'image/png'}),false);
       }
       found(value);
     }
     else{
       await qr.start({facingMode:'environment'},{fps:10},found);
       if(!valid()){if(qr.isScanning&&reader!==qr)await qr.stop();return}
       scan.textContent='Stop camera';
     }
   }catch{
     if(valid()){await stop();hint.textContent=image?'Cannot read QR. Try a clearer photo.':'Camera unavailable. Allow camera access, choose a photo or type the receipt number.'}
   }finally{scan.disabled=photo.disabled=false}
 }
 scan.onclick=()=>{if(reader){stop();hint.textContent='Camera stopped.'}else read()};
 photo.onclick=()=>{stop();file.click()};
 file.onchange=()=>{const image=file.files[0];file.value='';if(image)read(image)};
}

async function action(a,id){
  const s=data.students?.[id],c=data.classes?.[cid];
  switch(a){
    case 'feeMessage':case 'absenceMessage':parentMessage(id,s,a==='absenceMessage');break;
    case 'tab':lookup='';current='';tab=id;render();if(window.scrollY>120)$('#tabs').scrollIntoView({block:'start'});break;
    case 'historyPeriod':{
      if(!current)break;
      if(id==='now')periodChoice='';
      else if(id==='all')periodChoice=(periodChoice||today()).slice(0,4);
      else if(/^\d{4}(-\d{2})?$/.test(id))periodChoice=id;
      else break;
      paintArchive(id);
      break;
    }
    case 'manage':case 'back':periodChoice='';lookup='';current=id;tab='Students';render();root.scrollIntoView({block:'start'});break;
    case 'editAdmission':openEdit(getSubmissions().findIndex(x=>x.cloudKey===id));break;
    case 'resetLookup':lookup='';root.querySelector('[name=lookup]').value='';applyLookup();root.querySelector('[name=lookup]').focus();break;
    case 'jumpClass':cid=id;render();break;
    case 'photo':photoEditor(id,s,save);break;
    case 'toClass':lookup='';cid=id;tab='Attendance';current='';render();break;
    case 'showQR':studentClass=cid;studentSearch=lookup;lookup='';tab='Students';current='';render();break;
    case 'qr':await studentQR(id,s,className(s.classId));break;
    case 'id':await ids([[id,s]],className(s.classId));break;
    case 'chooseClass':
      if(!classes().length){tab='Classes';render();break}
      modal('Print class IDs',select('Choose a class','pick',classes())+'<p>Includes all active students, four front/back pairs per page.</p>',async d=>{
        const list=students().filter(([,x])=>inClass(x,d.pick)&&x.status==='active');
        await ids(list,className(d.pick));
      },'Preview IDs');break;
    case 'schedule':{
      const cls=id?s.classId:cid;
      const plan=id?activePlan(cls):chosenPlan(cls);
      await timetableFile(className(cls)+' • '+planName(cls,plan),slotsFor(cls,plan),id?s.name:'');break;
    }
    case 'logout':handleLogout();break;
    case 'profile':profile(id,s);break;
    case 'progress':progress(id,s);break;
    case 'groupIds':await ids(visible(),className(cid));break;
    case 'ids':await ids(students().filter(([,x])=>inClass(x,studentClass)&&x.status==='active'),className(studentClass));break;
    case 'editClass':{
      modal('Edit class',field('Class name','name',c.name||c.className)+row(field('Teacher','teacherName',c.teacherName,'text',''),field('Classroom (optional)','roomNumber',c.roomNumber,'text','')),d=>save('class',{...d,classId:cid}));break;
    }
    case 'newPlan':case 'renamePlan':{
      const plan=chosenPlan(cid);
      modal(a==='newPlan'?'New timetable':'Rename timetable',field('Name','title',a==='newPlan'?'':planName(cid,plan),'text','required maxlength="65" placeholder="Term 2 • 2027"'),async d=>{
        const result=await save(a,{...d,classId:cid,plan});plans.set(cid,result.plan);
      });break;
    }
    case 'activatePlan':{
      if(await ffAsk('Switch to '+planName(cid,chosenPlan(cid))+'? The previous timetable will remain available.',{title:'Switch timetable?',confirmText:'Switch plan',cancelText:'Cancel',tone:'warn'}))await save(a,{classId:cid,plan:chosenPlan(cid)});
      break;
    }
    case 'material':modal('Study material',field('Title','title')+field('HTTPS link','link','','url'),d=>save(a,{...d,classId:cid}));break;
    case 'slot':sessionForm(cid,className(cid),c,(a,d)=>save(a,{...d,plan:chosenPlan(cid)}));break;
    case 'editSlot':sessionForm(cid,className(cid),c,(a,d)=>save(a,{...d,plan:chosenPlan(cid)}),slotsFor(cid).find(t=>t.id===id));break;
    case 'removeMaterial':case 'deleteSlot':case 'deleteExam':case 'revoke':
      if(await ffAsk(a==='revoke'?'Revoke this certificate?':'Remove this record?',{title:a==='revoke'?'Revoke certificate?':'Remove record?',confirmText:a==='revoke'?'Revoke':'Remove',cancelText:'Cancel',tone:'danger'}))await save(a,{id,classId:cid});break;
    case 'all':{
      const list=visible();
      if(!list.length)throw Error('No matching active students in this class.');
      const message='Mark '+list.length+(compact(lookup)?' matching':' active')+' students in '+className(cid)+' present for '+day+'? Existing marks for those students will be replaced.';
      if(await ffAsk(message,{title:'Mark all present?',confirmText:'Mark present',cancelText:'Cancel',tone:'warn'}))await mark(Object.fromEntries(list.map(([i])=>[i,'present'])));
      break;
    }
    case 'present':case 'absent':case 'late':await mark({[id]:a});break;
    case 'scan':if(!members().length)throw Error('Assign active students to this class before scanning.');await scan();break;
    case 'tuition':modal(s.name,field('Total tuition (LKR)','totalFee',s.totalFee,'number','min="'+Number(s.paidFee)+'" step="0.01" required'),d=>save(a,{id,...d}));break;
    case 'pay':{
      const requestId=crypto.randomUUID();
      modal('Collect fee • '+s.name,row(field('Amount (LKR)','amountPaid',due(s),'number','required min="0.01" max="'+due(s)+'" step="0.01"'),select('Payment mode','paymentMode',['Cash','Bank transfer','Card']))+select('Paper','format',['A4','80 mm']),async d=>{
        const result=await save(a,{...d,id,expectedPaid:s.paidFee,requestId});
        dialog.close();
        await receipt(result.id,result.record,d.format==='80 mm');
      },'Collect & print');break;
    }
    case 'lookupReceipt':verifyReceipt();break;
    case 'receipt':case 'thermal':await receipt(id,{...data.fees[id],className:data.fees[id].className||className(data.fees[id].classId)},a==='thermal');break;
    case 'exam':exam(id);break;
    case 'issue':case 'customCert':{
      const edit=a==='customCert';
      const source=edit?data.certificates[id]:{design:c.awardStyle,studentName:s.name,className:className(cid),grade:grade(results(id)),issueDate:today()};
      await designer(source,edit,async fields=>save(edit?'editCertificate':'issue',{...fields,classId:cid,id}));
      break;
    }
    case 'copyVerify':{
      const url=new URL('portal.html',location.href);url.searchParams.set('verify',id);
      try{await navigator.clipboard.writeText(url.href);showAdminToast('Verification link copied');}
      catch{modal('Copy verification link',field('Public link','publicLink',url.href,'text','readonly'));dialog.querySelector('[name=publicLink]').select()}
      break;
    }
    case 'certificate':await certificate(id,data.certificates[id]);break;

  }
}
$('#legacy').addEventListener('click',e=>{
 const b=e.target.closest('[data-student]');if(b)action('manage',b.dataset.student);
});
dialog.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(b&&['receipt','thermal','certificate','customCert','copyVerify'].includes(b.dataset.act))action(b.dataset.act,b.dataset.id).catch(error);
});
for(const host of [root,$('#tabs')])host.onclick=async e=>{
  const b=e.target.closest('[data-act]');if(!b||b.disabled)return;
  const caption=b.textContent;
  const busy=['ids','id','qr','schedule','receipt','thermal','scan'].includes(b.dataset.act);
  if(busy)b.textContent='Preparing…';
  b.disabled=true;
  try{await action(b.dataset.act,b.dataset.id)}catch(err){error(err)}finally{b.disabled=false;if(busy)b.textContent=caption}
};
window.startInstitute=r=>{
  if(role)return;
  role=r;admin=r==='admin';tab=tabs[r][0];
  if(admin){
    const open=()=>action('tab','Access Requests');
    if(location.hash==='#requests')tab='Access Requests';
    try{if(sessionStorage.getItem('ff-open-requests'))tab='Access Requests';sessionStorage.removeItem('ff-open-requests')}catch{}
    if(location.hash==='#requests')history.replaceState(null,'',location.pathname);
    startReview(db,open);
    navigator.serviceWorker?.addEventListener('message',e=>{if(e.data==='openRequests')open()});
  }
  $('.header-text p').textContent=school+' • '+role;
  render();
  db.ref('submissions').on('child_added',()=>{clearTimeout(window.rosterRefresh);window.rosterRefresh=setTimeout(()=>refresh().catch(error),400)});
  db.ref('sparkRevision').on('value',()=>refresh().catch(e=>{root.hidden=false;error(e)}),()=>location.reload());
};

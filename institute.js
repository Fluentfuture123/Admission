import {$,root,esc,entries,values,cash,button as btn,badge,field,select,row,panel,cards,link,table,dialog,modal,error,load,receiptRows,certificateRows,today} from './ui.js';
import {ids,receipt,certificate} from './print.js';

let role,admin,tab,cid='',day=today(),filter='All',query='',data={},serial=0,charts=[],scanner,dirty=false;
const tabs={
  admin:['Admissions','Overview','Students','Classes','Attendance','Timetable','Fees','Gradebook','Certificates','Audit logs'],
  teacher:['Overview','Students','Classes','Attendance','Timetable','Gradebook','Certificates','Leave'],
  accountant:['Overview','Fees']
};
const className=id=>data.classes?.[id]?.name||data.classes?.[id]?.className||id||'Unassigned';
const classes=()=>entries(data.classes).map(([id])=>[id,className(id)]);
const students=()=>entries(data.students);
const members=()=>students().filter(([,s])=>s.classId===cid&&s.status==='active');
const exams=()=>entries(data.assessments?.[cid]);
const due=s=>Math.round((s.totalFee-s.paidFee)*100)/100;
const status=s=>+s.totalFee===0?'Unbilled':due(s)<=0?'Paid':+s.paidFee?'Partial':'Pending';
const grade=p=>p>=75?'A':p>=65?'B':p>=55?'C':p>=40?'S':'F';
const rate=records=>records.length?Math.round(100*records.filter(x=>['present','late'].includes(x.status)).length/records.length):null;
const primary=(t,a,i)=>btn(t,a,i,'btn-refresh');
const danger=(t,a,i)=>admin?btn(t,a,i,'btn-danger'):'';
const name=(i,s)=>`<b>${esc(s.name)}</b><br><small>${esc(i)}</small>`;
const selector=()=>select('Class','classId',classes(),cid);
const heading=(...actions)=>row(selector(),...actions);
const school='Fluent Future Academy';
function notify(s,absent=false){
  const number=String(s.parentPhone||s.phone||'').replace(/\D/g,'').replace(/^00/,'').replace(/^0/,'94');
  if(!/^\d{8,15}$/.test(number))return 'Check phone';
  const text=absent?
    `Dear Parent, ${s.name} was marked absent from ${className(s.classId)} on ${day}. Please let us know the reason.\nஅன்புள்ள பெற்றோரே, ${s.name} ${day} அன்று வகுப்பிற்கு வரவில்லை. காரணத்தைத் தெரிவிக்கவும்.`:
    `Dear Parent, the outstanding tuition balance for ${s.name} is ${cash(due(s))}. Please arrange payment or contact us for assistance.\nஅன்புள்ள பெற்றோரே, ${s.name} செலுத்த வேண்டிய மீதிக் கட்டணம் ${cash(due(s))}. தயவுசெய்து கட்டணத்தைச் செலுத்தவும்.`;
  return link('https://wa.me/'+number+'?text='+encodeURIComponent(text+'\n'+school),absent?'Notify Parent':'Remind');
}
function kpis(){
  const sum=k=>students().reduce((n,[,s])=>n+Number(s[k]||0),0);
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
  load('Chart','https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js').then(()=>{
    if(version!==serial||tab!=='Overview')return;
    graphs.forEach(([label,type,labels,points],i)=>{
      const circle=type==='doughnut';
      charts.push(new Chart($('#graph'+i),{type,data:{labels,datasets:[{label,data:points,backgroundColor:circle?['#4caf50','#e2e8f0']:'#2196f3',borderColor:circle?'white':'#1976d2',borderRadius:6}]},options:{maintainAspectRatio:false,plugins:{legend:{display:circle}},scales:circle?{}:{y:{beginAtZero:true,...(type==='bar'?{max:100}:{})}}}}));
    });
  }).catch(error);
  return cards([['Active',active],['Dropped',graphs[0][3][1]],['Classes',classes().length]])+(role==='teacher'?'':kpis())+'<div class="graphs">'+graphs.map(([label],i)=>panel(label,`<div class="graph"><canvas id="graph${i}"></canvas></div>`)).join('')+'</div>';
}
function directory(){
  return row(admin?link('form.html','+ Add student'):'',select('Class','classId',[['','All classes'],...classes()],cid,false),primary('Print class IDs','ids'))+
    table(['Student','Class','Status','Profile'],students().filter(([,x])=>!cid||x.classId===cid).map(([i,x])=>[name(i,x),esc(className(x.classId)),badge(x.status),row(admin?btn('Profile & documents','profile',i):'',btn('Progress','progress',i))]),'Students');
}
function profile(id,s){
  const docs=[['identity','ID proof'],['birth','Birth certificate'],['marks','Previous marksheet']];
  modal(s.name+' • '+id,row(select('Class','classId',[['','Unassigned'],...classes()],s.classId,false),select('Status','status',['active','dropped'],s.status))+
    row(field('Parent phone','parentPhone',s.parentPhone||s.phone,'tel'),field('Blood group','bloodGroup',s.bloodGroup,'text','maxlength="12"'))+
    field('Photo URL','photoUrl',s.photoUrl,'url','')+'<h3>Document vault</h3><p>Use access-controlled HTTPS links. Clear a field to detach it.</p>'+
    docs.map(([k,t])=>row(field(t,k,s.documents?.[k],'url',''),link(s.documents?.[k],'Preview'),link(s.documents?.[k],'Download',true))).join(''),
    d=>save('profile',{...d,id}));
}
function classPage(){
  const c=data.classes?.[cid];
  return row(classes().length?selector():'',primary('New class','newClass'),c?btn('Edit class','editClass'):'')+(c?
    panel(className(cid),row(badge(c.teacherName||'Teacher unassigned'),badge('Room '+(c.roomNumber||'—')),esc(values(c.scheduleDays).join(' · ')),primary('Post material','material'))+
    table(['Date','Study material','Actions'],entries(c.studyMaterials).map(([i,m])=>[esc(m.date),link(m.link,m.title),danger('Remove','removeMaterial',i)]),'Materials')):'');
}
function timetable(){
  return heading(primary('Add slot','slot'))+table(['Day','Time','Class','Teacher','Room','Actions'],entries(data.timetables).sort((a,b)=>(a[1].day+a[1].startTime).localeCompare(b[1].day+b[1].startTime)).map(([i,x])=>[esc(x.day),esc(x.startTime+' – '+x.endTime),esc(className(x.classId)),esc(x.teacherName),esc(x.room),danger('Delete','deleteSlot',i)]),'Timetable');
}
function attendance(){
  return heading(field('Date','date',day,'date','max="'+today()+'"'),primary('Mark All Present','all'),btn('Scan QR','scan'))+
    table(['Student','Status','Mark attendance','Contact'],members().map(([i,x])=>{
      const current=data.attendance?.[cid]?.[day]?.[i]?.status;
      return [name(i,x),badge(current||'Unmarked'),row(...['present','absent','late'].map(t=>btn(t[0].toUpperCase()+t.slice(1),t,i,t===current?'btn-refresh':'soft'))),current==='absent'?notify(x,true):''];
    }),'Attendance');
}
async function scan(){
  await load('Html5Qrcode','https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js');
  modal('Scan student ID','<div id="reader"></div><p id="scanInfo">Show the student QR code to the camera.</p>');
  let busy=false;
  const camera=new Html5Qrcode('reader');scanner=camera;
  const stop=async()=>{scanner=null;if(camera.isScanning)await camera.stop();camera.clear()};
  dialog.addEventListener('close',()=>stop().catch(()=>{}),{once:true});
  await camera.start({facingMode:'environment'},{fps:8},async id=>{
    if(busy||scanner!==camera)return;
    const student=members().find(([i])=>i===id);
    if(!student){$('#scanInfo').textContent='ID not in this class';return}
    busy=true;
    try{
      await mark({[id]:'present'});
      if(dialog.open&&scanner===camera)dialog.close();
    }catch(e){error(e)}finally{busy=false}
  });
  if(!dialog.open||scanner!==camera)await stop();
}
function fees(){
  return kpis()+row(btn('Verify receipt','lookupReceipt'),select('Payment status','filter',['All','Paid','Partial','Pending','Unbilled'],filter))+
    table(['Student','Status','Expected','Collected','Due','Actions'],students().filter(([,s])=>filter==='All'||status(s)===filter).map(([i,s])=>[name(i,s),badge(status(s)),cash(s.totalFee),cash(s.paidFee),cash(due(s)),row(btn('Set fee','tuition',i),due(s)>0?primary('Collect fee','pay',i)+notify(s):'')]),'Fees')+panel('Receipt register',receiptRows(data.fees));
}
function exam(id){
  const x=data.assessments?.[cid]?.[id],list=members();
  modal(x?'Edit gradebook':'Create exam',row(field('Exam title','examTitle',x?.examTitle),field('Maximum marks','maxMarks',x?.maxMarks??100,'number','required min="0.01" step="0.01"'),field('Exam date','date',x?.date||today(),'date'))+
    table(['Student','Marks','Result'],list.map(([i,s],j)=>[name(i,s),field('','score'+j,x?.scores?.[i]??'','number','min="0" step="0.01" aria-label="Marks" '+(x?.scores?.[i]!=null?'required':'')),'']),'Scores'),
    d=>save('exam',{id:id||undefined,classId:cid,examTitle:d.examTitle,maxMarks:d.maxMarks,date:d.date,scores:Object.fromEntries(list.map(([i],j)=>[i,d['score'+j]]).filter(([,v])=>v!==''))}));
  const calc=()=>dialog.querySelectorAll('tbody tr').forEach(tr=>{
    const input=tr.querySelector('input'),max=dialog.querySelector('[name=maxMarks]').value;
    input.max=max;
    const p=100*input.value/max;
    tr.lastElementChild.textContent=input.value&&+max>0?p.toFixed(1)+'% · '+grade(p):'—';
  });
  dialog.querySelector('form').oninput=calc;calc();
}
function results(i){
  const points=exams().map(([,x])=>x.scores?.[i]==null?null:x.scores[i]*100/x.maxMarks);
  return points.length&&!points.includes(null)?points.reduce((n,v)=>n+v,0)/points.length:null;
}
function academics(){
  const cert=tab==='Certificates';
  return heading(cert?'':primary('New exam','exam'))+(cert?'<p>Requires all class exams and a mean score of at least 40%.</p>':
    table(['Exam','Date','Maximum','Actions'],exams().map(([i,x])=>[esc(x.examTitle),esc(x.date),esc(x.maxMarks),row(btn('Enter marks','exam',i),danger('Delete','deleteExam',i))]),'Exams'))+
    table(['Student','Average','Grade','Actions'],members().map(([i,s])=>{
      const p=results(i),issued=values(data.certificates).some(x=>x.classId===cid&&x.studentId===i&&x.isValid);
      return [name(i,s),p==null?'Incomplete':p.toFixed(1)+'%',p==null?'—':badge(grade(p)),row(btn('Progress','progress',i),cert&&p>=40&&!issued?primary('Issue','issue',i):'')];
    }),'Progress')+(cert?certificateRows(Object.fromEntries(entries(data.certificates).filter(([,x])=>x.classId===cid||!x.classId&&x.className===className(cid))),admin):'');
}
function progress(id,s){
  modal(s.name+' • Progress',table(['Exam','Score','Achievement'],entries(data.assessments?.[s.classId]).map(([,x])=>{
    const m=x.scores?.[id],p=100*m/x.maxMarks;
    return [esc(x.examTitle),m==null?'—':esc(m+' / '+x.maxMarks),m==null?'Unmarked':`<progress value="${p}" max="100"></progress> ${p.toFixed(1)}% · ${grade(p)}`];
  }),'Progress'));
}
function logs(){
  return field('Search events','query',query,'search','')+'<div id="events">'+events()+'</div>';
}
function events(){
  return table(['Time','Action','Type','ID','Details','By'],values(data.audit_logs).sort((a,b)=>b.timestamp-a.timestamp).map(x=>[new Date(x.timestamp).toLocaleString(),x.action,x.targetType,x.targetId,x.details,x.performedBy]).filter(xs=>xs.join(' ').toLowerCase().includes(query.toLowerCase())).map(xs=>xs.map(esc)),'Audit');
}
const pages={Overview:summary,Students:directory,Classes:classPage,Timetable:timetable,Attendance:attendance,Fees:fees,Gradebook:academics,Certificates:academics,'Audit logs':logs};
function render(){
  charts.forEach(x=>x.destroy());charts=[];
  const scroll=$('#tabs .row')?.scrollLeft||0;
  $('#tabs').innerHTML=row(...tabs[role].map(t=>btn(t,'tab',t,tab===t?'btn-refresh':'soft')),link('portal.html','Verify certificate'),tab==='Admissions'?'':btn('Logout','logout'));
  const strip=$('#tabs .row');if(strip)strip.scrollLeft=scroll;
  $('#legacy').hidden=tab!=='Admissions';root.hidden=tab==='Admissions';
  if(root.hidden){root.innerHTML='';return}
  if(tab!=='Students'&&(!cid||!data.classes?.[cid]))cid=classes()[0]?.[0]||'';
  const needsClass=['Timetable','Attendance','Gradebook','Certificates'].includes(tab);
  root.innerHTML=panel(tab,needsClass&&!cid?'Create a class in Classes first.':pages[tab]());
}
async function refresh(){
  const n=++serial;
  const next=await academy('view');
  if(n!==serial)return;
  if(dialog.open){dirty=true;return}
  data=next;render();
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
  if(name==='date'){if(!value||value>today())return render();day=value}
  else if(name==='classId')cid=value;
  else if(name==='filter')filter=value;
  else return;
  render();
};
root.oninput=e=>{if(e.target.name==='query'){query=e.target.value;$('#events').innerHTML=events()}};
async function action(a,id){
  const s=data.students?.[id],c=data.classes?.[cid];
  switch(a){
    case 'tab':tab=id;render();break;
    case 'logout':handleLogout();break;
    case 'profile':profile(id,s);break;
    case 'progress':progress(id,s);break;
    case 'ids':if(!cid)throw Error('Select one class to print IDs');await ids(members(),className(cid));break;
    case 'newClass':case 'editClass':{
      const x=a==='editClass'?c:null;
      modal(x?'Edit class':'New class',field('Class name','name',x?.name||x?.className)+row(field('Teacher','teacherName',x?.teacherName),field('Room','roomNumber',x?.roomNumber)),d=>save('class',{...d,classId:x?cid:''}));break;
    }
    case 'material':modal('Study material',field('Title','title')+field('HTTPS link','link','','url'),d=>save(a,{...d,classId:cid}));break;
    case 'slot':modal('Schedule • '+className(cid),row(field('Teacher','teacherName',c.teacherName),field('Room','room',c.roomNumber))+row(select('Day','day',['Mon','Tue','Wed','Thu','Fri','Sat','Sun']),field('Starts','startTime','','time'),field('Ends','endTime','','time')),d=>save(a,{...d,classId:cid}));break;
    case 'removeMaterial':case 'deleteSlot':case 'deleteExam':case 'revoke':
      if(confirm(a==='revoke'?'Revoke this certificate?':'Remove this record?'))await save(a,{id,classId:cid});break;
    case 'all':if(members().length&&confirm('Mark all active students present, replacing existing marks for '+day+'?'))await mark(Object.fromEntries(members().map(([i])=>[i,'present'])));break;
    case 'present':case 'absent':case 'late':await mark({[id]:a});break;
    case 'scan':await scan();break;
    case 'tuition':modal(s.name,field('Total tuition (LKR)','totalFee',s.totalFee,'number','min="'+Number(s.paidFee)+'" step="0.01" required'),d=>save(a,{id,...d}));break;
    case 'pay':{
      const requestId=crypto.randomUUID();
      modal('Collect fee • '+s.name,row(field('Amount (LKR)','amountPaid',due(s),'number','required min="0.01" max="'+due(s)+'" step="0.01"'),select('Payment mode','paymentMode',['Cash','Bank transfer','Card']))+select('Paper','format',['A4','80 mm']),async d=>{
        const result=await save(a,{...d,id,expectedPaid:s.paidFee,requestId});
        dialog.close();
        await receipt(result.id,result.record,d.format==='80 mm');
      },'Collect & print');break;
    }
    case 'lookupReceipt':{
      modal('Verify receipt',field('Receipt ID from QR','code'),async d=>{
        const source=await academy('view'),i=d.code.trim();
        if(!Object.hasOwn(source.fees||{},i))throw Error('No matching receipt');
        const x=source.fees[i];
        modal('Receipt on file',badge('Recorded')+'<p>'+esc(x.studentName)+' · '+esc(x.date)+'</p><p>'+cash(x.amountPaid)+' · '+esc(x.paymentMode)+'</p><p>Balance '+cash(x.balanceAfter)+'</p><small>'+esc(x.verificationHash)+'</small>');
      },'Check record');break;
    }
    case 'receipt':case 'thermal':await receipt(id,data.fees[id],a==='thermal');break;
    case 'exam':exam(id);break;
    case 'issue':{const result=await save(a,{classId:cid,id});await certificate(result.id,result.record);break}
    case 'certificate':await certificate(id,data.certificates[id]);break;

  }
}
for(const host of [root,$('#tabs')])host.onclick=async e=>{
  const b=e.target.closest('[data-act]');if(!b||b.disabled)return;
  b.disabled=true;
  try{await action(b.dataset.act,b.dataset.id)}catch(err){error(err)}finally{b.disabled=false}
};
window.startInstitute=r=>{
  if(role)return;
  role=r;admin=r==='admin';tab=tabs[r][0];
  $('.header-text p').textContent=school+' • '+role;
  render();
  db.ref('submissions').on('child_added',()=>{clearTimeout(window.rosterRefresh);window.rosterRefresh=setTimeout(()=>refresh().catch(error),400)});
  db.ref('sparkRevision').on('value',()=>refresh().catch(e=>{root.hidden=false;error(e)}),()=>location.reload());
};

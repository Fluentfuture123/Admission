import {modal,dialog,row,field,esc,button} from './ui.js?v=17';

const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const sets={'Whole week':days,Weekdays:days.slice(0,5),Weekend:days.slice(5),'Mon / Wed / Fri':['Mon','Wed','Fri'],'Tue / Thu':['Tue','Thu'],Clear:[]};

export function sessionForm(classId,className,cls,save,existing=null){
  const single=!!existing,initial=existing||cls;
  const dayList=days.map(d=>`<label class="dayChoice"><input type="checkbox" name="days" value="${d}" ${d===existing?.day?'checked':''}><span>${d}</span></label>`).join('');
  const preset=Object.keys(sets).map(v=>button(v,'preset',v)).join('');
  const config=(suffix,x)=>row(field('Subject (optional)','subject'+suffix,x.subject||'','text','maxlength="80" placeholder="English, Tamil…"'),field('Teacher','teacherName'+suffix,x.teacherName),field('Classroom (optional)','room'+suffix,x.room??x.roomNumber,'text','placeholder="e.g. Hall A or Lab 2"'))+
    row(field('Starts','startTime'+suffix,x.startTime||'','time'),field('Ends','endTime'+suffix,x.endTime||'','time'));
  const original=initial.startTime&&single?initial:{...initial,startTime:'',endTime:''};
  const controls=single?'<p>Change the day, teacher, room or time for this weekly session.</p>':
    '<p>Choose one or more days. Each session repeats weekly.</p>'+row(preset);
  const selection=single?days.map(d=>`<label class="dayChoice"><input type="radio" name="days" value="${d}" ${d===existing.day?'checked':''}><span>${d}</span></label>`).join(''):dayList;
  const split=single?'':'<label class="vary"><input type="checkbox" name="custom"> Set a different time, teacher or room for each day</label>';
  modal((single?'Edit session • ':'Add sessions • ')+className,controls+
    '<div class="weekSelect">'+selection+'</div>'+split+'<div id="commonTimes">'+config('',original)+'</div><div id="separateTimes"></div><p class="tip" id="sessionInfo" aria-live="polite"></p>',
    async (_,form)=>{
      const chosen=selected();
      if(!chosen.length)throw Error('Select at least one day.');
      const sessions=chosen.map(day=>({day,...read(custom?.checked?'_'+day:'')}));
      await save('slot',{classId,sessions,...(single?{id:existing.id}:{} )});
    },single?'Save changes':'Save sessions');
  const form=dialog.querySelector('form'),custom=form.elements.custom;
  const selected=()=>[...form.querySelectorAll('[name=days]:checked')].map(el=>el.value);
  const read=suffix=>Object.fromEntries(['teacherName','subject','room','startTime','endTime'].map(k=>[k,form.elements[k+suffix].value.trim()]));
  function group(el,active){
    el.hidden=!active;
    el.querySelectorAll('input,button').forEach(i=>i.disabled=!active);
  }
  function sync(){
    const chosen=selected(),split=!!custom?.checked;
    group(form.querySelector('#commonTimes'),!split);
    const host=form.querySelector('#separateTimes');
    for(const day of days){
      let block=host.querySelector('[data-day="'+day+'"]');
      const enabled=split&&chosen.includes(day);
      if(!block&&enabled){
        block=document.createElement('section');block.dataset.day=day;
        block.innerHTML='<h3>'+day+'</h3>'+config('_'+day,read(''));host.append(block);
      }
      if(block)group(block,enabled);
    }
    form.querySelector('#sessionInfo').textContent=chosen.length?
      chosen.length+' weekly session'+(chosen.length===1?'':'s')+' • '+chosen.join(', ')+'. Any conflict stops the entire save.':'Choose the days to schedule.';
  }
  form.querySelectorAll('[data-act=preset]').forEach(b=>b.onclick=()=>{
    form.querySelectorAll('[name=days]').forEach(el=>el.checked=sets[b.dataset.id].includes(el.value));sync();
  });
  form.onchange=e=>{if(['days','custom'].includes(e.target.name))sync()};
  sync();
}

export function crop(ctx,img,zoom=1,x=50,y=50){
  const {width:w,height:h}=ctx.canvas;
  const scale=Math.max(w/img.width,h/img.height)*zoom;
  const dw=img.width*scale,dh=img.height*scale;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
  ctx.drawImage(img,(w-dw)*x/100,(h-dh)*y/100,dw,dh);
}
export async function uploadPortrait(photoData,preset){
  if(!preset||preset.length>128)throw Error('Enter your unsigned upload preset name.');
  const body=new FormData();
  body.append('upload_preset',preset);
  body.append('file',photoData);
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),45000);
  try{
    const res=await fetch('https://api.cloudinary.com/v1_1/cuizwen3/image/upload',{method:'POST',body,signal:abort.signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!res.ok)throw Error('Cloudinary rejected the upload. Check your unsigned preset and image settings.');
    const result=await res.json();
    if(!result.secure_url?.startsWith('https://res.cloudinary.com/cuizwen3/image/upload/'))throw Error('Cloudinary returned an unexpected photo link.');
    return result.secure_url;
  }finally{clearTimeout(timer)}
}
export function photoEditor(id,s,save){
  let photo=null,revision=0,remove=false,busy=false;
  const existing=s.photoData||s.photoUrl;
  const slider=(label,key,min,max,value)=>`<label>${label}<input type="range" min="${min}" max="${max}" value="${value}" name="${key}"></label>`;
  modal('ID photo • '+s.name,
    `<div class="photoEditor"><div class="portrait">${existing?`<img referrerpolicy="no-referrer" alt="Current ID photo" src="${esc(existing)}">`:''}<canvas width="276" height="348" hidden></canvas><b ${existing?'hidden':''}>${esc(s.name?.trim().slice(0,1)||'FF')}</b></div>
    <div><label>Choose photo<input type="file" accept="image/jpeg,image/png,image/webp" class="edit-input" name="picture"></label>
    <p>JPG, PNG or WebP up to 10 MB. Only the cropped ID photo is saved.</p>
    <label class="vary"><input type="checkbox" name="useCloud"> Save cropped photo in Cloudinary</label>
    <div class="cloudOptions" hidden><p>Cloud • cuizwen3. Anyone with the image link may see this photo. Only upload with permission. Replacing or removing a link does not delete the Cloudinary file.</p>
    <label>Unsigned upload preset<input class="edit-input" name="presetName" maxlength="128" value="ff_student_ids" autocomplete="off"></label></div>
    <div class="adjust" hidden>${slider('Zoom','zoom',100,260,100)}${slider('Horizontal','shiftX',0,100,50)}${slider('Vertical','shiftY',0,100,50)}</div>
    ${existing?button('Remove photo','removePhoto','','btn-danger'):''}
    <p class="photoStatus" role="status">Without a photo the card uses initials.</p></div></div>`,
    async()=>{
      if(busy)throw Error('Wait for the preview to finish.');
      if(!photo&&!remove)throw Error('Select a photo or close this window.');
      let photoData='';
      if(photo){
        for(const q of [.84,.74,.62,.50,.38]){
          photoData=canvas.toDataURL('image/jpeg',q);
          if(photoData.length<=48000)break;
        }
        if(photoData.length>48000)throw Error('Try a smaller image.');
      }
      if(photoData&&field.useCloud.checked){
        const preset=field.presetName.value.trim();
        status.textContent='Uploading cropped photo…';
        const cloudUrl=await uploadPortrait(photoData,preset);
        status.textContent='Upload complete. Saving the link…';
        try{await save('photo',{id,cloudUrl})}
        catch{throw Error('Uploaded but not linked. Copy this URL to Photo URL in the student profile or delete the unused photo in Cloudinary: '+cloudUrl)}
      }else await save('photo',{id,photoData});
    },'Save photo');
  const form=dialog.querySelector('form'),canvas=form.querySelector('canvas'),controls=form.querySelector('.adjust');
  const field=form.elements,old=form.querySelector('img'),initial=form.querySelector('.portrait b'),status=form.querySelector('.photoStatus');
  field.useCloud.onchange=()=>{form.querySelector('.cloudOptions').hidden=!field.useCloud.checked};
  function draw(){if(photo)crop(canvas.getContext('2d'),photo,+field.zoom.value/100,+field.shiftX.value,+field.shiftY.value)}
  controls.oninput=draw;
  function reset(clear){
    photo=null;remove=clear;controls.hidden=canvas.hidden=true;
    if(old)old.hidden=clear;
    initial.hidden=!!old&&!clear;
    field.zoom.value=100;field.shiftX.value=field.shiftY.value=50;
    form.querySelector('.problem')?.remove();
  }
  if(old)old.onerror=()=>{old.hidden=true;initial.hidden=false};
  field.picture.onchange=async()=>{
    const ticket=++revision,file=field.picture.files[0];
    reset(false);busy=false;
    if(!file){status.textContent='No file selected.';return}
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024){status.textContent='Choose a JPG, PNG or WebP under 10 MB.';return}
    busy=true;status.textContent='Preparing photo…';
    const url=URL.createObjectURL(file);
    try{
      const image=new Image();image.src=url;await image.decode();
      if(ticket!==revision||!form.isConnected)return;
      photo=image;draw();initial.hidden=true;if(old)old.hidden=true;
      canvas.hidden=controls.hidden=false;status.textContent='Adjust the crop, then choose Save photo.';
    }catch{if(ticket===revision){reset(false);status.textContent='Cannot open this image. Try another file.'}}
    finally{URL.revokeObjectURL(url);if(ticket===revision)busy=false}
  };
  const clear=form.querySelector('[data-act=removePhoto]');
  if(clear)clear.onclick=()=>{revision++;busy=false;reset(true);field.picture.value='';status.textContent='Save to clear the photo from this profile. External files are not deleted.'};
}

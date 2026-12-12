export const $=s=>document.querySelector(s), root=$('#workspace');
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
export const entries=o=>Object.entries(o||{}), values=o=>Object.values(o||{});
export const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Colombo'});
export const cash=v=>'LKR '+Number(v||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
export const button=(title,action,id='',style='soft')=>`<button type="button" class="btn-control ${style}" data-act="${esc(action)}" data-id="${esc(id)}">${esc(title)}</button>`;
export const badge=t=>`<span class="pill ${['absent','Pending','rejected','dropped','Revoked','Unverified'].includes(t)?'warn':''}">${esc(t)}</span>`;
export const field=(label,k,v='',type='text',attr='required')=>`<label>${esc(label)}<input class="edit-input" name="${k}" type="${type}" value="${esc(v)}" ${attr}></label>`;
export const select=(label,k,opts,v='',required=true)=>`<label>${esc(label)}<select class="edit-input" name="${k}" ${required?'required':''}>${opts.map(x=>{
  const [id,t]=Array.isArray(x)?x:[x,x];
  return `<option value="${esc(id)}" ${id===v?'selected':''}>${esc(t)}</option>`;
}).join('')}</select></label>`;
export const row=(...items)=>'<div class="row">'+items.join('')+'</div>';
export const panel=(title,body)=>`<section class="sheet"><div class="section-header"><h2>${esc(title)}</h2><div class="section-line"></div></div>${body}</section>`;
export const cards=items=>`<div class="metrics">${items.map(([label,n],i)=>`<div class="stat-card stat-${i%2?'last':'total'}"><div class="stat-info"><div class="stat-number">${esc(n)}</div><div class="stat-label">${esc(label)}</div></div><div class="stat-glow"></div></div>`).join('')}</div>`;
export function link(url,label,download=false){
  try{if(new URL(url).protocol==='https:')return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" ${download?'download':''}>${esc(label)}</a>`}catch{}
  return '';
}
export function table(headers,rows,title='Records'){
  return `<div class="data">${row(`<small>${rows.length} records</small>`,button('Export CSV','csv',title))}<div class="scroll"><table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(v=>`<td>${v}</td>`).join('')+'</tr>').join('')}</tbody></table></div>${rows.length?'':'<p>No records to show.</p>'}</div>`;
}
document.addEventListener('click',event=>{
  const b=event.target.closest('[data-act="csv"]');
  if(!b)return;
  const rows=[...b.closest('.data').querySelectorAll('tr')];
  const csv=rows.map(tr=>[...tr.cells].map(td=>{
    const clone=td.cloneNode(true);
    clone.querySelectorAll('button,progress').forEach(x=>x.remove());
    clone.querySelectorAll('a').forEach(x=>x.replaceWith(x.href+' '));
    const v=td.querySelector('input')?.value??clone.textContent.trim();
    return '"'+(/^\s*[=+\-@]/.test(v)?"'":'')+v.replaceAll('"','""')+'"';
  }).join(',')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  a.download=b.dataset.id+'-'+today()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
});
export const dialog=document.createElement('dialog');
dialog.className='ff';
document.body.append(dialog);
export function error(e){
  const host=dialog.open?dialog:root;
  let el=host.querySelector('.problem');
  if(!el){el=document.createElement('p');el.className='problem';el.role='alert';host.prepend(el)}
  el.textContent=e.message||String(e);el.scrollIntoView({block:'nearest'});
}
export function modal(title,html,save,submit='Save'){
  dialog.innerHTML=`<form><div class="modal-header"><h2>${esc(title)}</h2></div><div class="content">${html}</div><div class="modal-footer">${button('Close','close')}${save?`<button class="btn-control btn-export">${esc(submit)}</button>`:''}</div></form>`;
  dialog.querySelector('[data-act=close]').onclick=()=>dialog.close();
  dialog.querySelector('form').onsubmit=async e=>{
    e.preventDefault();if(!save)return;
    const form=e.target,btn=form.querySelector('[type=submit],.modal-footer .btn-export');
    if(btn.disabled)return;
    btn.disabled=true;
    try{await save(Object.fromEntries(new FormData(form)),form);if(dialog.contains(form))dialog.close()}
    catch(err){error(err)}finally{btn.disabled=false}
  };
  if(!dialog.open)dialog.showModal();
}
const libraries={};
export function load(name,url){
  if(window[name])return Promise.resolve();
  return libraries[name]??=new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=url;
    script.onload=resolve;script.onerror=()=>{delete libraries[name];reject(Error('Unable to load '+name+'. Check your connection.'))};
    document.head.append(script);
  });
}
export const receiptRows=fees=>table(['Receipt ID','Date','Student','Mode','Paid','Balance','Print'],entries(fees).sort((a,b)=>b[1].date.localeCompare(a[1].date)).map(([i,x])=>[esc(i),esc(x.date),esc(x.studentName),esc(x.paymentMode),cash(x.amountPaid),cash(x.balanceAfter),row(button('A4','receipt',i),button('80 mm','thermal',i))]),'Receipts');
export const certificateRows=(certs,admin=false)=>table(['Student','Class','Issued','Grade','Status','Actions'],entries(certs).map(([i,x])=>[esc(x.studentName),esc(x.className),esc(x.issueDate),esc(x.grade),badge(x.isValid?'Valid':'Revoked'),x.isValid?row(button('Print','certificate',i),admin?button('Revoke','revoke',i):''):'—']),'Certificates');

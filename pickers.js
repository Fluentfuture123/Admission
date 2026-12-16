// Keep native controls as the form data source. The visual controls work in ordinary
// pages and inside the existing admission editor and modal dialogs.
(()=>{
  if(!window.HTMLDialogElement?.prototype.showModal||!window.MutationObserver)return;
  const selector='select.edit-input,input.edit-input[type="date"],input.edit-input[type="time"]';
  const bound=new WeakMap();
  const pop=document.createElement('dialog');
  pop.className='ffPicker';pop.id='ffPicker';pop.setAttribute('aria-labelledby','ffPickerTitle');
  document.body.append(pop);
  let source=null,anchor=null,search='',timer;
  const pad=v=>String(v).padStart(2,'0');
  const dateString=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const labelFor=el=>el.labels?.[0]?.firstChild?.textContent?.trim()||el.getAttribute('aria-label')||'Choose an option';
  function element(tag,text,cls){
    const el=document.createElement(tag);el.textContent=text||'';el.className=cls||'';return el;
  }
  function button(text,action,cls=''){
    const el=element('button',text,cls);el.type='button';el.onclick=action;return el;
  }
  function caption(el){
    if(el.tagName==='SELECT')return el.selectedOptions[0]?.text||'Choose…';
    if(!el.value)return el.type==='date'?'Select date':'Select time';
    return el.type==='date'?new Date(el.value+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):el.value;
  }
  function enhance(el){
    let control=bound.get(el);
    if(!control){
      control=button('',()=>open(el,control),'edit-input ffChoice');
      control.setAttribute('aria-haspopup','dialog');control.setAttribute('aria-controls',pop.id);
      control.setAttribute('aria-expanded','false');
      control.addEventListener('keydown',e=>{
        if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();open(el,control)}
      });
      el.after(control);bound.set(el,control);el.hidden=true;
      if(el.id){
        control.id=el.id+'-picker';
        for(const lbl of [...el.labels])if(lbl.htmlFor===el.id){
          control.dataset.label=lbl.textContent;lbl.htmlFor=control.id;
        }
      }
      el.addEventListener('change',()=>enhance(el));
      el.addEventListener('invalid',e=>{e.preventDefault();if(!pop.open)open(el,control)});
    }
    const title=caption(el);
    if(control.textContent!==title)control.textContent=title;
    control.dataset.kind=el.type;
    control.disabled=el.disabled;
    control.setAttribute('aria-label',(control.dataset.label||labelFor(el))+' · '+title);
  }
  function inspect(node){
    if(node.nodeType!==1)return;
    if(node.matches(selector))enhance(node);
    node.querySelectorAll(selector).forEach(enhance);
  }
  const observer=new MutationObserver(records=>{
    for(const rec of records){
      if(rec.target.closest?.('.ffPicker'))continue;
      if(rec.target.matches?.(selector))enhance(rec.target);
      rec.addedNodes.forEach(inspect);
    }
    if(pop.open&&(!source?.isConnected||!anchor?.getClientRects().length))pop.close();
  });
  const legacy=document.getElementById('editModal');
  if(legacy)new MutationObserver(()=>inspect(legacy)).observe(legacy,{attributes:true,attributeFilter:['style']});
  inspect(document.body);
  observer.observe(document.body,{subtree:true,childList:true});
  function choose(value){
    const el=source;
    if(!el?.isConnected)return pop.close();
    const old=el.value;el.value=value;enhance(el);pop.close();
    if(old!==el.value){
      el.dispatchEvent(new Event('input',{bubbles:true}));
      el.dispatchEvent(new Event('change',{bubbles:true}));
      if(!el.isConnected&&el.name)requestAnimationFrame(()=>{
        const next=[...document.querySelectorAll(selector)].find(x=>x.name===el.name&&bound.get(x)?.getClientRects().length);
        bound.get(next)?.focus({preventScroll:true});
      });
    }
  }
  function position(){
    if(!pop.open||!anchor?.isConnected)return;
    const r=anchor.getBoundingClientRect(),w=innerWidth,h=innerHeight;
    const width=Math.min(w-24,Math.max(source.tagName==='SELECT'?260:325,Math.min(460,r.width)));
    pop.style.width=width+'px';
    pop.style.left=Math.max(12,Math.min(w-width-12,r.left))+'px';
    const height=pop.offsetHeight,below=r.bottom+6,above=r.top-6-height;
    const y=below+height<h-10?below:above>=10?above:(h-height)/2;
    pop.style.top=Math.max(8,y)+'px';
  }
  function list(){
    const list=element('div','','choices');
    list.setAttribute('role','listbox');list.setAttribute('aria-labelledby','ffPickerTitle');
    const items=[...source.options].map(opt=>{
      const item=button(opt.text,()=>choose(opt.value),'pickItem');
      item.disabled=opt.disabled;item.setAttribute('role','option');
      item.setAttribute('aria-selected',String(opt.selected));item.tabIndex=opt.selected?0:-1;
      list.append(item);return item;
    }).filter(el=>!el.disabled);
    list.onkeydown=e=>{
      const i=items.indexOf(document.activeElement);
      let next;
      if(e.key==='ArrowDown')next=items[(i+1)%items.length];
      else if(e.key==='ArrowUp')next=items[(i+items.length-1)%items.length];
      else if(e.key==='Home')next=items[0];
      else if(e.key==='End')next=items.at(-1);
      else if(e.key.length===1&&!e.ctrlKey&&!e.altKey&&e.key!==' '){
        clearTimeout(timer);search+=e.key.toLowerCase();timer=setTimeout(()=>search='',650);
        next=items.find(el=>el.textContent.toLowerCase().startsWith(search));
      }
      if(next){e.preventDefault();items.forEach(b=>b.tabIndex=b===next?0:-1);next.focus()}
    };
    pop.append(list);
  }
  function calendar(){
    const now=new Date(),initial=source.value?new Date(source.value+'T12:00:00'):now;
    let year=initial.getFullYear(),month=initial.getMonth();
    const main=element('div','','calendar');pop.append(main);
    function render(){
      main.replaceChildren();
      const first=new Date(year,month,1),bar=element('div','','dateBar');
      const move=step=>{const d=new Date(year,month+step,1);month=d.getMonth();year=d.getFullYear();render();position()};
      const prev=button('‹',()=>move(-1)),next=button('›',()=>move(1));
      prev.setAttribute('aria-label','Previous month');next.setAttribute('aria-label','Next month');
      const yr=element('input');yr.type='number';yr.min='1000';yr.max='9999';yr.value=year;yr.setAttribute('aria-label','Year');
      yr.onchange=()=>{if(yr.valueAsNumber>=1000&&yr.valueAsNumber<=9999){year=Math.trunc(yr.valueAsNumber);render()}else yr.value=year};
      bar.append(prev,element('b',first.toLocaleString('en',{month:'long'})),yr,next);
      const grid=element('div','','days');
      for(const letter of ['Su','Mo','Tu','We','Th','Fr','Sa'])grid.append(element('small',letter));
      for(let i=0;i<first.getDay();i++)grid.append(element('span'));
      for(let i=1;i<=new Date(year,month+1,0).getDate();i++){
        const v=dateString(new Date(year,month,i));
        const d=button(String(i),()=>choose(v));d.setAttribute('aria-label',v);
        d.disabled=!!((source.min&&v<source.min)||(source.max&&v>source.max));
        if(v===source.value)d.className='chosen';
        grid.append(d);
      }
      const actions=element('div','','dateBar');
      if(!source.required)actions.append(button('Clear',()=>choose('')));
      const today=button('Today',()=>choose(dateString(now)));
      today.disabled=!!((source.max&&dateString(now)>source.max)||(source.min&&dateString(now)<source.min));
      actions.append(today);main.append(bar,grid,actions);
    }
    render();
  }
  function time(){
    const pair=(source.value||'00:00').split(':');
    const columns=element('div','','clock'),save=button('Use '+pair.join(':'),()=>choose(pair.join(':')),'chosen applyTime');
    ['Hour (24h)','Minute'].forEach((label,k)=>{
      const wrap=element('div'),opts=element('div','','timeList');
      wrap.append(element('b',label),opts);columns.append(wrap);
      for(let n=0;n<(k?60:24);n++){
        const b=button(pad(n),()=>{
          opts.querySelector('.chosen')?.classList.remove('chosen');b.classList.add('chosen');
          pair[k]=pad(n);save.textContent='Use '+pair.join(':');
        },pair[k]===pad(n)?'chosen':'');
        opts.append(b);
      }
    });
    pop.append(columns,save);
  }
  function open(el,control){
    if(pop.open||el.disabled)return;
    source=el;anchor=control;search='';
    const top=element('div','','pickHead'),title=element('strong',control.dataset.label||labelFor(el));
    title.id='ffPickerTitle';const close=button('×',()=>pop.close());close.setAttribute('aria-label','Close');
    top.append(title,close);pop.replaceChildren(top);
    if(el.tagName==='SELECT')list();else if(el.type==='date')calendar();else time();
    pop.showModal();anchor.setAttribute('aria-expanded','true');position();
    const focused=pop.querySelector('[aria-selected=true]:not(:disabled),.pickItem[tabindex="0"],.days .chosen,.timeList .chosen')||pop.querySelector('.pickItem:not(:disabled)');
    focused?.focus({preventScroll:true});
    pop.querySelectorAll('[aria-selected=true],.timeList .chosen').forEach(x=>x.scrollIntoView({block:'nearest'}));
  }
  pop.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation()});
  pop.onclose=()=>{if(!pop.open){anchor?.setAttribute('aria-expanded','false');source=anchor=null}};
  pop.onclick=e=>{
    const r=pop.getBoundingClientRect();
    if(e.target===pop&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))pop.close();
  };
  window.addEventListener('resize',position);
})();

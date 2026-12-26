'use strict';
const app=new URLSearchParams(location.search).get('app')==='scan'?'scan':'admin';
const url=app==='scan'?'scan.webmanifest':'admin.webmanifest';
document.getElementById('mf').href=url;
document.getElementById('title').textContent='Install check: FF '+(app==='scan'?'Scan':'Admin');
const out=document.getElementById('out');
const add=(level,title,note)=>{const d=document.createElement('div');d.className='row '+level;const b=document.createElement('b');b.textContent=(level==='ok'?'OK  ':level==='bad'?'PROBLEM  ':'CHECK  ')+title;d.append(b);if(note){const s=document.createElement('small');s.textContent=note;d.append(s)}out.append(d)};
const scopeOf=(m)=>new URL(m.scope||'.',new URL(url,location.href));
(async()=>{
  let m;
  try{
    const r=await fetch(url,{cache:'no-store'});
    if(!r.ok)throw Error('HTTP '+r.status);
    m=await r.json();
    add('ok','Manifest loads','name: '+m.name+' | scope: '+m.scope+' | start_url: '+m.start_url);
  }catch(e){return add('bad','Manifest does not load ('+e.message+')','Upload '+url+' to the website root, then open this page again.')}

  const start=new URL(m.start_url,new URL(url,location.href)),scope=scopeOf(m);
  start.href.startsWith(scope.href)?add('ok','start_url is inside scope'):add('bad','start_url is outside scope','Chrome will make a plain shortcut. Fix scope or start_url.');

  try{
    const r=await fetch(start.href,{redirect:'manual',cache:'no-store'});
    r.type==='opaqueredirect'?add('warn','start_url redirects to another address','Use the final address as start_url.'):add(r.ok?'ok':'bad','start_url opens ('+r.status+')');
  }catch(e){add('warn','Could not test start_url')}

  const icons=m.icons||[];
  for(const ic of icons){
    const src=new URL(ic.src,new URL(url,location.href)).href;
    await new Promise(res=>{const i=new Image();
      i.onload=()=>{const want=ic.sizes.split('x').map(Number),ok=i.naturalWidth===want[0]&&i.naturalHeight===want[1];
        add(ok?'ok':'bad','Icon '+ic.src+' ('+ic.purpose+')',ok?i.naturalWidth+'x'+i.naturalHeight:'File is '+i.naturalWidth+'x'+i.naturalHeight+' but manifest says '+ic.sizes);res()};
      i.onerror=()=>{add('bad','Icon '+ic.src+' is missing (404)','Upload this file to the website root. Missing icons make Chrome create only a shortcut.');res()};
      i.src=src+'?c='+Date.now()});
  }
  if(!icons.some(i=>/192/.test(i.sizes))||!icons.some(i=>/512/.test(i.sizes)))add('bad','Needs a 192x192 and a 512x512 icon');

  if('serviceWorker' in navigator){
    const regs=await navigator.serviceWorker.getRegistrations();
    const mine=regs.filter(r=>new URL(r.scope).pathname.startsWith(scope.pathname.replace(/\/$/,'')||'/'));
    mine.length?add('ok','Service worker registered','scope: '+mine.map(r=>new URL(r.scope).pathname).join(', ')):add('warn','No service worker for this app yet','Open the '+app+' login page once, then run this check again.');
  }else add('bad','Service workers are not available in this browser');

  const other=await fetch(app==='scan'?'admin.webmanifest':'scan.webmanifest',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null);
  if(other){const o=scopeOf({scope:other.scope});const mine=scope.href,theirs=new URL(other.scope||'.',new URL(app==='scan'?'admin.webmanifest':'scan.webmanifest',location.href)).href;
    (mine.startsWith(theirs)||theirs.startsWith(mine))&&theirs!==mine?add('bad','The other app\'s scope overlaps this one','Other scope: '+other.scope+'. Keep them separate: /admin and /scan.'):add('ok','Admin and Scan scopes do not overlap')}

  add('warn','Is the other app already installed on this phone?','If FF Scan was installed when its scope was "/", it still covers the whole website. Uninstall it first, install FF Admin, then install FF Scan again.');
  add(matchMedia('(display-mode: standalone)').matches?'ok':'warn','Running as installed app: '+(matchMedia('(display-mode: standalone)').matches?'yes':'no'));

  let fired=false;addEventListener('beforeinstallprompt',()=>{fired=true;add('ok','Chrome says this app CAN be installed','Use the Install button or Chrome menu > Install app (not "Add to Home screen").')});
  setTimeout(()=>{if(!fired)add('warn','Chrome did not offer install','Check the PROBLEM rows above. If everything is OK, this app is probably already installed, or another installed app covers this address.')},6000);
})();

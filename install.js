/* Fluent Future — "Install app" helper (shared by admin + scanner apps)
   <script src="install.js" data-name="FF Admin" data-sw="/admin-sw.js" data-scope="/admin"
           data-icon="admin-192.png" data-gate="true"></script>
   - Hides itself when already running as an installed app.
   - Shows the install card again automatically if the app is uninstalled.
   - On phones, data-gate="true" replaces the browser page with an "Install the app" screen. */
(()=>{
'use strict';
const me=document.currentScript,cfg={
  name:me.dataset.name||'App',sw:me.dataset.sw,scope:me.dataset.scope,icon:me.dataset.icon||'',
  gate:me.dataset.gate==='true',manifest:me.dataset.manifest||document.querySelector('link[rel=manifest]')?.href||''
};
const ua=navigator.userAgent;
const ios=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
const phone=ios||/Android/i.test(ua)||(matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<820);
const inAppBrowser=/FBAN|FBAV|Instagram|Line\/|MicroMessenger|; wv\)|WhatsApp|Snapchat/i.test(ua);
const standalone=()=>['standalone','fullscreen','minimal-ui'].some(m=>matchMedia('(display-mode: '+m+')').matches)||navigator.standalone===true;
if(standalone()){document.documentElement.classList.add('ff-app');register();return}
register();
function register(){
  if(!cfg.sw||!('serviceWorker' in navigator))return;
  navigator.serviceWorker.register(cfg.sw,{scope:cfg.scope,updateViaCache:'none'}).catch(()=>{});
}
let deferred=null,installedHere=false,already=false,settled=false;
const bypassKey='ff-gate-bypass';
let bypass=false;try{bypass=sessionStorage.getItem(bypassKey)==='1'}catch{}
addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;already=false;paint()});
addEventListener('appinstalled',()=>{installedHere=true;deferred=null;paint()});
(async()=>{
  try{const apps=await navigator.getInstalledRelatedApps?.();already=!!apps?.length}catch{}
  setTimeout(()=>{settled=true;paint()},2600);
  paint();
})();

const css=document.createElement('link');css.rel='stylesheet';css.href='install.css?v=1';document.head.append(css);
const host=document.createElement('div');host.id='ffInstall';host.hidden=true;
(document.body?Promise.resolve():new Promise(r=>addEventListener('DOMContentLoaded',r))).then(()=>{document.body.append(host);paint()});

const shareIcon='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m8 7 4-4 4 4"/><path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/></svg>';
function logo(){return cfg.icon?'<img src="'+cfg.icon+'" alt="" width="64" height="64">':''}
function body(){
  if(installedHere)return {t:cfg.name+' is installed',p:'Close this tab and open <b>'+cfg.name+'</b> from your Home Screen or app list.',btn:''};
  if(already)return {t:cfg.name+' is already on this phone',p:'Open <b>'+cfg.name+'</b> from your Home Screen or app list. If you removed it, wait a moment and this page will offer to install it again.',btn:''};
  if(deferred)return {t:'Install '+cfg.name,p:'Works like a normal app: full screen, its own icon, no browser bars.',btn:'<button type="button" class="ffiPrimary" data-i="go">Install app</button>'};
  if(ios)return {t:'Install '+cfg.name,p:'<ol class="ffiSteps"><li>Tap the Share button '+shareIcon+' in Safari</li><li>Choose <b>Add to Home Screen</b></li><li>Tap <b>Add</b>, then open <b>'+cfg.name+'</b> from your Home Screen</li></ol>',btn:''};
  if(inAppBrowser)return {t:'Open in your browser',p:'This in-app browser cannot install apps. Open this page in <b>Chrome</b> (menu ⋮ → Open in browser), then install.',btn:''};
  if(!settled)return {t:'Checking this phone…',p:'One moment.',btn:''};
  return {t:'Install from Chrome',p:'Open this page in <b>Chrome</b> and choose <b>⋮ → Install app</b> (or Add to Home screen).',btn:''};
}
function paint(){
  if(!host.isConnected)return;
  const b=body(),canEscape=settled&&!deferred&&!ios&&!already&&!installedHere;
  const gate=cfg.gate&&phone&&!bypass;
  host.hidden=false;host.className=gate?'ffiGate':'ffiCard';
  if(!gate&&!(deferred||ios&&phone||already)){host.hidden=true;document.documentElement.classList.remove('ffi-lock');return}
  document.documentElement.classList.toggle('ffi-lock',gate);
  host.innerHTML='<div class="ffiBox" role="'+(gate?'dialog':'region')+'" aria-label="Install '+cfg.name+'">'+
    (gate?logo():'')+'<h2>'+b.t+'</h2><div class="ffiText">'+b.p+'</div>'+b.btn+
    (!gate&&(deferred||ios)?'<button type="button" class="ffiGhost" data-i="hide">Not now</button>':'')+
    (gate&&canEscape?'<button type="button" class="ffiGhost" data-i="skip">Continue in browser</button>':'')+'</div>';
}
host.addEventListener('click',async e=>{
  const a=e.target.closest('[data-i]')?.dataset.i;
  if(a==='go'&&deferred){deferred.prompt();const r=await deferred.userChoice.catch(()=>null);if(r?.outcome==='accepted')installedHere=true;deferred=null;paint()}
  if(a==='hide'){host.hidden=true}
  if(a==='skip'){bypass=true;try{sessionStorage.setItem(bypassKey,'1')}catch{}paint()}
});
})();

import {modal,dialog,button,row,error,esc} from './ui.js?v=spark5';
export function download(blob,name){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
export function photoPage(p){
  const src=p.canvas.toDataURL('image/jpeg',.97);
  const result={src,width:p.width,height:p.height,w:p.canvas.width,h:p.canvas.height};
  p.canvas.width=1;p.canvas.height=1;
  return result;
}
// Each sheet is a JPEG image on a page measured in PDF points.
export function pdf(pages){
  const chunks=[],offsets=[0];let bytes=0;
  const write=x=>{chunks.push(x);bytes+=x.length};
  function obj(n,s){offsets[n]=bytes;write(n+' 0 obj\n'+s+'\nendobj\n')}
  write('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
  obj(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
  pages.forEach(({src,w,h,width,height},i)=>{
    const id=3+i*3,W=(width*72/25.4).toFixed(4),H=(height*72/25.4).toFixed(4);
    obj(id,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Pic ${id+2} 0 R >> >> /Contents ${id+1} 0 R >>`);
    const command=`q ${W} 0 0 ${H} 0 0 cm /Pic Do Q\n`;
    obj(id+1,`<< /Length ${command.length} >>\nstream\n${command}endstream`);
    const bin=atob(src.split(',')[1]),arr=new Uint8Array(bin.length);
    for(let j=0;j<bin.length;j++)arr[j]=bin.charCodeAt(j);
    offsets[id+2]=bytes;
    write(`${id+2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${arr.length} >>\nstream\n`);
    write(arr);write('\nendstream\nendobj\n');
  });
  const xref=bytes;
  write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  offsets.slice(1).forEach(n=>write(String(n).padStart(10,'0')+' 00000 n \n'));
  write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks,{type:'application/pdf'});
}
export function preview(title,filename,pages,hint='',png){
  const safe=filename.replace(/[\\/:*?"<>|]/g,'-'),file=new File([pdf(pages)],safe+'.pdf',{type:'application/pdf'});
  let current=0;
  const multi=pages.length>1,share=navigator.canShare?.({files:[file]});
  modal(title,`<div class="output">${row(button('Download PDF','filepdf','','btn-refresh'),button('Print','fileprint'),button(multi?'Save page as PNG':'Save PNG','filepng'),button(share?'Share PDF':'Share options','fileshare','','btn-export'))}
    <small>${esc(hint)}</small>
    ${multi?row(button('Previous','prev'),'<b id="pageNo"></b>',button('Next','next')):''}
    <img id="sample" alt="${esc(title)}">
    <p id="shareHelp" role="status"></p></div>`);
  const host=dialog.querySelector('.output'),sample=host.querySelector('img');
  function update(){
    sample.src=png||pages[current].src;
    if(!multi)return;
    host.querySelector('#pageNo').textContent=(current+1)+' / '+pages.length;
    host.querySelector('[data-act=prev]').disabled=current===0;
    host.querySelector('[data-act=next]').disabled=current===pages.length-1;
  }
  update();
  host.onclick=async e=>{
    e.stopPropagation();
    const a=e.target.closest('button')?.dataset.act;
    try{
      if(a==='prev'||a==='next'){current+=a==='prev'?-1:1;update()}
      if(a==='filepdf')download(file,file.name);
      if(a==='filepng'){
        await sample.decode();
        const canvas=document.createElement('canvas');canvas.width=sample.naturalWidth;canvas.height=sample.naturalHeight;
        canvas.getContext('2d').drawImage(sample,0,0);
        canvas.toBlob(b=>download(b,safe+(multi?'-'+(current+1):'')+'.png'));
      }
      if(a==='fileshare'){
        if(share)await navigator.share({files:[file],title});
        else{download(file,file.name);host.querySelector('#shareHelp').textContent='PDF downloaded. In WhatsApp, choose Attach → Document and select '+file.name+'.'}
      }
      if(a==='fileprint'){
        const {width,height}=pages[0];
        const paper=document.createElement('div');paper.id='paper';paper.className='sheets';
        paper.innerHTML=`<style>@page{size:${width}mm ${height}mm;margin:0}</style>`;
        for(const p of pages){
          const im=document.createElement('img');im.src=p.src;im.style.width=width+'mm';im.style.height=(height-.15)+'mm';paper.append(im);
        }
        await Promise.all([...paper.querySelectorAll('img')].map(im=>im.decode()));
        document.querySelector('#paper')?.remove();document.body.append(paper);
        dialog.close();document.body.classList.add('printing');
        function clean(){document.body.classList.remove('printing');paper.remove()}
        window.addEventListener('afterprint',clean,{once:true});
        try{window.print()}catch(err){clean();throw err}
      }
    }catch(err){if(err.name!=='AbortError')error(err)}
  };
}

// Portable Excel workbook. Plain XML cells keep IDs, phone numbers and user input as text.
const encode=s=>new TextEncoder().encode(s);
function archive(files){
  const chunks=[],directory=[];
  let offset=0;
  const u16=n=>[n&255,(n>>>8)&255],u32=n=>[...u16(n),...u16(n>>>16)];
  for(const [name,s] of Object.entries(files)){
    const path=encode(name),data=encode(s);
    let crc=-1;
    for(const byte of data){
      crc^=byte;
      for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    const info=[...u16(20),0,0,0,0,0,0,33,0,...u32(~crc),...u32(data.length),...u32(data.length),...u16(path.length),0,0];
    const header=new Uint8Array([80,75,3,4,...info,...path]);
    chunks.push(header,data);
    directory.push(new Uint8Array([80,75,1,2,20,0,...info,...new Array(10).fill(0),...u32(offset),...path]));
    offset+=header.length+data.length;
  }
  const count=u16(directory.length);
  const end=new Uint8Array([80,75,5,6,0,0,0,0,...count,...count,...u32(directory.reduce((n,v)=>n+v.length,0)),...u32(offset),0,0]);
  return new Blob([...chunks,...directory,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const xml=v=>String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').slice(0,32767).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const col=i=>String.fromCharCode(65+i);
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const relationships=items=>`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([type,target],i)=>`<Relationship Id="rId${i+1}" Type="${rel}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
function styles(){
 const fonts=[['FFFFFF',17,1],['FFFFFF',11,1],['183652',11,0],['246836',11,1],['476582',10,0]];
 const fills=['none','gray125','14385E','1565C0','FFFFFF','F0F7FD','E8F6ED'];
 const formats=[[2,4],[0,2],[1,3],[2,5],[3,6],[4,5],[2,4,164],[2,5,164],[3,6,164],[2,4,10],[2,5,10]];
 return `<styleSheet xmlns="${ns}"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;LKR &quot;#,##0.00"/></numFmts>
 <fonts count="${fonts.length}">${fonts.map(([color,size,bold])=>`<font>${bold?'<b/>':''}<sz val="${size}"/><color rgb="FF${color}"/><name val="Calibri"/></font>`).join('')}</fonts>
 <fills count="${fills.length}">${fills.map((v,i)=>i<2?`<fill><patternFill patternType="${v}"/></fill>`:`<fill><patternFill patternType="solid"><fgColor rgb="FF${v}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}</fills>
 <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
 <cellStyleXfs count="1"><xf numFmtId="0" fontId="2" fillId="0" borderId="0"/></cellStyleXfs>
 <cellXfs count="${formats.length}">${formats.map(([font,fill,num=0])=>`<xf xfId="0" fontId="${font}" fillId="${fill}" borderId="0" numFmtId="${num}" applyNumberFormat="1" applyFill="1" applyFont="1" applyAlignment="1"><alignment vertical="center" horizontal="${num?'right':'left'}" indent="1" wrapText="1"/></xf>`).join('')}</cellXfs>
 <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}
function sheet(title,subtitle,headers,rows,summary=false){
 const last=col(headers.length-1);
 const widths=headers.map((v,i)=>Math.min(55,Math.max(summary?32:19,v.length+8,...rows.slice(0,500).map(r=>String(r[i]??'').length+6))));
 const makeRow=(pos,values,height,style)=>`<row r="${pos}" ht="${height}" customHeight="1">${values.map((v,i)=>{
   let fmt=style,number=typeof v==='number'&&Number.isFinite(v);
   if(typeof v==='string'&&/^LKR [\d,]+\.\d\d$/.test(v)){
     v=Number(v.slice(4).replaceAll(',',''));number=true;fmt=style===4?8:style===3?7:6;
   }else if(typeof v==='string'&&/^\d+(\.\d+)?%$/.test(v)){
     v=parseFloat(v)/100;number=true;fmt=style===3?10:9;
   }else if(['Marks','Maximum','Age','No'].includes(headers[i])&&/^\d+(\.\d+)?$/.test(v)){number=true;v=Number(v)}
   const ref=col(i)+pos;
   return number?`<c r="${ref}" s="${fmt}"><v>${v}</v></c>`:`<c r="${ref}" s="${fmt}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
 }).join('')}</row>`;
 const body=[makeRow(1,['Fluent Future Academy'],36,1),makeRow(2,[title],27,2),makeRow(3,[subtitle],32,5),makeRow(4,headers,30,2)];
 rows.forEach((r,j)=>{
   const lines=Math.max(...r.map((v,i)=>Math.ceil(String(v).length/Math.max(8,(widths[i]-4)*.82))));
   body.push(makeRow(5+j,r,Math.min(380,Math.max(27,lines*17+10)),summary?4:j%2?3:0));
 });
 return `<worksheet xmlns="${ns}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
 <cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${body.join('')}</sheetData>
 ${summary?'':`<autoFilter ref="A4:${last}${rows.length+4}"/>`}
 <mergeCells count="3">${[1,2,3].map(n=>`<mergeCell ref="A${n}:${last}${n}"/>`).join('')}</mergeCells>
 <printOptions horizontalCentered="1"/><pageMargins left="0.25" right="0.25" top="0.5" bottom="0.55" header="0.2" footer="0.25"/>
 <pageSetup orientation="${headers.length>4?'landscape':'portrait'}" paperSize="9" fitToWidth="1" fitToHeight="0"/>
 <headerFooter><oddFooter>&amp;LFluent Future Academy&amp;RPage &amp;P of &amp;N</oddFooter></headerFooter></worksheet>`;
}
export function workbook(title,headers,rows,context=''){
 const date=new Date().toLocaleDateString('en-GB',{timeZone:'Asia/Colombo',day:'2-digit',month:'short',year:'numeric'});
 const metrics=[['Report',title],['Prepared on',date],['Record count',rows.length]];
 if(context)metrics.push(['Scope',context]);
 headers.forEach((h,i)=>{
   const vals=rows.map(r=>r[i]);
   if(['Expected','Collected','Paid','Due'].includes(h)&&vals.length&&vals.every(v=>String(v).startsWith('LKR '))){
     const total=vals.reduce((t,v)=>t+Number(v.slice(4).replaceAll(',','')),0);
     metrics.push(['Total '+h.toLowerCase(),'LKR '+total.toFixed(2)]);
   }
   if(['Status','Grade'].includes(h)){
     const counts=new Map();for(const v of vals)counts.set(v,(counts.get(v)||0)+1);
     for(const [k,n] of counts)metrics.push([h+' • '+k,n]);
   }
 });
 const types='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 return archive({
 '[Content_Types].xml':`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${[['workbook','sheet.main'],['styles','styles'],['worksheets/sheet1','worksheet'],['worksheets/sheet2','worksheet']].map(([p,t])=>`<Override PartName="/xl/${p}.xml" ContentType="${types}${t}+xml"/>`).join('')}</Types>`,
 '_rels/.rels':relationships([['officeDocument','xl/workbook.xml']]),
 'xl/workbook.xml':`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="Summary" sheetId="1" r:id="rId1"/><sheet name="Records" sheetId="2" r:id="rId2"/></sheets><definedNames><definedName name="_xlnm.Print_Titles" localSheetId="1">Records!$1:$4</definedName></definedNames></workbook>`,
 'xl/_rels/workbook.xml.rels':relationships([['worksheet','worksheets/sheet1.xml'],['worksheet','worksheets/sheet2.xml'],['styles','styles.xml']]),
 'xl/styles.xml':styles(),
 'xl/worksheets/sheet1.xml':sheet('Report summary','See Records for the full list.',['Measure','Value'],metrics,true),
 'xl/worksheets/sheet2.xml':sheet(title,[context,date,rows.length+' records'].filter(Boolean).join('   •   '),headers,rows)
 });
}
export function exportExcel(title,headers,rows,context){
 const url=URL.createObjectURL(workbook(title,headers,rows,context));
 const a=document.createElement('a');a.href=url;
 a.download='Fluent-Future-'+title.replace(/[^a-z0-9]+/gi,'-')+'-'+new Date().toISOString().slice(0,10)+'.xlsx';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}

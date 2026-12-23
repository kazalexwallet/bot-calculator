(() => {
  if(window.qaGarage)return true;
  const bookId='1QA_garage_acceptance_sheet_0123456789abcdef';
  const address='https://docs.google.com/spreadsheets/d/'+bookId+'/edit';
  const tabName='Гараж QA',fakeToken='QA-OFFLINE-DUMMY-TOKEN';
  const stateKey='qa-virtual-sheets-book',idle=ms=>new Promise(r=>setTimeout(r,ms));
  const require=(v,m)=>{if(!v)throw Error(m);return v;};
  const get=id=>require(document.getElementById(id),'Нет #'+id);
  const read=()=>JSON.parse(sessionStorage.getItem(stateKey)||'{"sheets":[{"id":11,"name":"Личный лист","rows":[["НЕ ТРОГАТЬ"]]}]}');
  const save=v=>sessionStorage.setItem(stateKey,JSON.stringify(v));
  const sheet=(book,name)=>require(book.sheets.find(t=>t.name===name),'Не создана тестовая вкладка '+name);
  const rows=()=>sheet(read(),tabName).rows;
  const replaceRows=rows=>{const b=read();sheet(b,tabName).rows=rows;save(b);};
  const log=[];
  const asValue=v=>{if(v==null||v==='')return {};const userEnteredValue=typeof v==='number'?{numberValue:v}:typeof v==='boolean'?{boolValue:v}:{stringValue:v};return {userEnteredValue,effectiveValue:userEnteredValue,formattedValue:String(v)};};
  const cellValue=c=>{const v=c?.userEnteredValue||{};return v.stringValue??v.numberValue??v.boolValue??v.formulaValue??'';};
  const prop=s=>({sheetId:s.id,title:s.name,sheetType:'GRID',gridProperties:{rowCount:1000,columnCount:26}});
  const asJSON=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json'}});
  const csv=matrix=>matrix.map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
  function copyCells(sh,row,col,records) {
    for(let i=0;i<records.length;i++){
      const target=sh.rows[row+i]||(sh.rows[row+i]=[]);
      for(const [j,cell] of (records[i].values||[]).entries())target[col+j]=cellValue(cell);
    }
  }
  async function simulate(resource,init={}){
    const req=new Request(resource,init),url=new URL(req.url);
    const book=read();
    log.push({host:url.hostname,path:url.pathname,method:req.method});
    if(url.hostname==='docs.google.com'&&url.pathname==='/spreadsheets/d/'+bookId+'/gviz/tq'){
      require(!req.headers.has('Authorization'),'публичный CSV не должен получать Bearer');
      const target=url.searchParams.has('gid')?book.sheets.find(s=>s.id===Number(url.searchParams.get('gid'))):book.sheets.find(s=>s.name===url.searchParams.get('sheet'));
      return target?new Response(csv(target.rows),{status:200,headers:{'Content-Type':'text/csv'}}):new Response('Нет листа',{status:404});
    }
    const base='/v4/spreadsheets/'+bookId;
    require(url.hostname==='sheets.googleapis.com'&&[base,base+':batchUpdate'].includes(url.pathname),'Неожиданный внешний путь '+url.hostname+url.pathname);
    require(req.headers.get('Authorization')==='Bearer '+fakeToken,'Неверный тестовый токен');
    if(req.method==='GET'){
      const ranges=url.searchParams.getAll('ranges'),relevant=ranges.length?book.sheets.filter(s=>ranges.some(a=>a.includes(s.name))):book.sheets;
      if(ranges.length&&!relevant.length)return asJSON({error:{message:'Unknown range'}},400);
      return asJSON({spreadsheetId:bookId,spreadsheetUrl:address,namedRanges:book.namedRanges||[],properties:{title:'Тестовая книга'},sheets:relevant.map(s=>({
        properties:prop(s),...(ranges.length?{data:[{startRow:0,startColumn:0,rowData:s.rows.map(r=>({values:r.map(asValue)}))}]}:{})
      }))});
    }
    require(req.method==='POST'&&url.pathname.endsWith(':batchUpdate'),'Неожиданная операция '+req.method);
    const body=await req.json(),replies=[];
    for(const cmd of body.requests){
      if(cmd.addSheet){
        const p=cmd.addSheet.properties;
        require(!book.sheets.some(s=>s.name===p.title),'попытка создать дубликат');
        const s={id:p.sheetId??Math.max(...book.sheets.map(s=>s.id))+1,name:p.title,rows:[]};book.sheets.push(s);replies.push({addSheet:{properties:prop(s)}});continue;
      }
      if(cmd.addNamedRange){
        const r={...cmd.addNamedRange.namedRange};book.namedRanges=book.namedRanges||[];
        require(!book.namedRanges.some(n=>n.name===r.name),'версия уже записана');
        if(!r.namedRangeId)r.namedRangeId='token-'+(book.serial=(book.serial||0)+1);
        book.namedRanges.push(r);replies.push({addNamedRange:{namedRange:r}});continue;
      }
      if(cmd.deleteNamedRange){
        const affected=(book.namedRanges||[]).filter(n=>n.namedRangeId===cmd.deleteNamedRange.namedRangeId);
        require(affected.length===1,'неизвестный идентификатор версии');
        book.namedRanges=book.namedRanges.filter(n=>!affected.includes(n));replies.push({});continue;
      }
      if(cmd.updateSheetProperties||cmd.appendDimension){replies.push({});continue;}
      const action=cmd.updateCells||cmd.appendCells;
      require(action,'Неизвестный запрос '+Object.keys(cmd).join(','));
      const id=action.start?.sheetId??action.range?.sheetId??action.sheetId;
      const s=require(book.sheets.find(s=>s.id===id),'Нет листа по gid '+id);require(s.name===tabName,'запись в постороннюю вкладку');
      const row=cmd.appendCells?s.rows.length:action.start?.rowIndex??action.range?.startRowIndex??0;
      const col=action.start?.columnIndex??action.range?.startColumnIndex??0;
      copyCells(s,row,col,action.rows||[]);replies.push({});
    }
    save(book);return asJSON({spreadsheetId:bookId,replies});
  }
  function fill(id,value){
    const e=get(id);e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));
  }
  async function transfer(operation,options={}){
    const original=window.fetch,conf=window.confirm;const errors=[];const first=log.length;
    const button=get('garage-'+operation),box=button.closest('details');if(box&&!box.open)box.querySelector('summary').click();
    if(options.public)document.getElementById('garage-forget-tokens')?.click();
    fill('garage-url',address);fill('garage-tab',tabName);fill('garage-token',options.public?'':fakeToken);
    window.fetch=async(...args)=>{try{return await simulate(...args);}catch(e){errors.push(e.message);throw e;}};
    window.confirm=()=>true;
    try{
      get('garage-'+operation).click();
      for(let i=0;i<200;i++){
        await idle(10);
        if(log.length>first&&!get('garage-'+operation).disabled)break;
        if(errors.length)break;
      }
      await idle(25);
      require(!errors.length,errors.join(' / '));
      require(log.length>first,'Интерфейс не обратился к Sheets: '+get('announcer').textContent);
      require(!get('garage-'+operation).disabled,'Кнопка не разблокировалась');
      const b=read();require(JSON.stringify(sheet(b,'Личный лист').rows)==='[["НЕ ТРОГАТЬ"]]','изменение посторонней вкладки');
      return get('announcer').textContent;
    }finally{window.fetch=original;window.confirm=conf;}
  }
  function saved(){
    const items=prefix=>JSON.parse(localStorage.getItem('bot-renderer.2.3.'+prefix+'.garage-2')||'{"builds":[]}').builds.sort((a,b)=>a.id.localeCompare(b.id));
    return {components:items('builds'),bots:items('full-builds')};
  }
  window.qaGarage={transfer,rows,replaceRows,saved,address,tabName,log,simulate,fakeToken};
  return true;
})()

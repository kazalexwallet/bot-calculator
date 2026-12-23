/* A:P belong to the garage. A named range over A1 serializes renderer commits.
 * Authorization is supplied by the caller. */
(function(root){
  'use strict';
  const columns=16, idColumn=14, defaultTab='сборки';
  const isId=value=>typeof value==='string' && /^[A-Za-z0-9_-]+$/.test(value);
  const isGid=value=>Number.isSafeInteger(value)&&value>=0&&value<=2147483647;
  const empty=value=>value===''||value==null;
  const cell=value=>empty(value)?'':String(value);
  const blankRow=row=>row.every(empty);
  const headers=()=>root.BOT_GARAGE_CODEC.headers;
  const fail=message=>{throw new Error(message);};
  function validTab(name){
    if(typeof name!=='string'||!name.trim()||name.length>100||/[\u0000-\u001f]/.test(name))fail('Введите допустимое имя вкладки Google Sheets.');
    return name;
  }
  function parseBinding(value,tabName=''){
    let url;try{url=new URL(value);}catch{fail('Введите ссылку на книгу Google Sheets.');}
    const match=url.pathname.match(/^\/spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)(?:\/|$)/);
    if(url.origin!=='https://docs.google.com'||url.username||url.password||!match)fail('Введите ссылку https://docs.google.com/spreadsheets/d/…');
    if(tabName!=null && typeof tabName!=='string')fail('Введите название вкладки.');
    const title=(tabName||'').trim();
    if(title)return {spreadsheetId:match[1],gid:null,tabName:validTab(title)};
    const valueGid=new URLSearchParams(url.hash.slice(1)).get('gid')??url.searchParams.get('gid');
    if(valueGid==null)return {spreadsheetId:match[1],gid:null,tabName:defaultTab};
    if(!/^\d+$/.test(valueGid)||!isGid(Number(valueGid)))fail('В ссылке некорректный gid вкладки.');
    return {spreadsheetId:match[1],gid:Number(valueGid),tabName:null};
  }
  function target(binding){
    if(!binding||!isId(binding.spreadsheetId))fail('Некорректная привязка книги.');
    if(binding.tabName!=null && binding.gid!=null)fail('Для привязки используйте имя вкладки или gid.');
    if(binding.tabName!=null)validTab(binding.tabName);
    else if(!isGid(binding.gid))fail('Некорректный gid вкладки.');
    return binding;
  }
  function cleanToken(token){
    if(token && typeof token.request==='function')return token;
    if(token==null)return '';
    if(typeof token!=='string'||/[\r\n]/.test(token))fail('Требуется временный OAuth-токен Google.');
    return token.trim();
  }
  const endpoint=b=>'https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(b.spreadsheetId);
  async function google(url,token,body){
    const shared=typeof token.request==='function';
    const init={headers:shared?{}:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'};
    if(body){init.method='POST';init.headers['Content-Type']='application/json';init.body=JSON.stringify(body);}
    let res;try{res=await (shared?token.request(url,init):fetch(url,init));}catch(error){if(error.googleAuth)throw error;fail(body?'Нет подтверждения записи от Google. Повторно прочитайте вкладку перед следующей попыткой.':'Не удалось соединиться с Google Sheets.');}
    if(!res.ok){
      if(res.status===401||res.status===403)fail('Google Sheets: HTTP '+res.status+'. Проверьте срок токена, права на книгу и разрешение spreadsheets для записи.');
      if(body&&[400,409,412].includes(res.status))fail('Google отклонил пакет (HTTP '+res.status+'). Возможно, вкладку изменили одновременно. Повторно прочитайте её перед экспортом.');
      fail('Google Sheets: HTTP '+res.status+'. Проверьте книгу и доступ.');
    }
    return res.json();
  }
  function parseCsv(text){
    const src=text.replace(/^\uFEFF/,''),rows=[];
    if(!src)return rows;
    let field='',row=[],quoted=false,closed=false;
    const push=()=>{row.push(field);field='';closed=false;};
    for(let i=0;i<src.length;i++){
      const c=src[i];
      if(quoted){
        if(c==='"' && src[i+1]==='"'){field+='"';i++;}
        else if(c==='"'){quoted=false;closed=true;}
        else field+=c;
      }else if(c===',')push();
      else if(c==='\r'||c==='\n'){
        push();rows.push(row);row=[];if(c==='\r'&&src[i+1]==='\n')i++;
      }else if(c==='"'&&field===''&&!closed)quoted=true;
      else if(c==='"'||closed)fail('Недопустимый формат CSV от Google Sheets.');
      else field+=c;
    }
    if(quoted)fail('Незакрытые кавычки в CSV от Google.');
    if(row.length||field||closed||src.endsWith(',')){push();rows.push(row);}
    return rows;
  }
  function cleanRows(rows){
    if(!Array.isArray(rows)||rows.some(row=>!Array.isArray(row)))fail('Некорректные строки гаража.');
    const trimmed=rows.map(row=>{
      if(row.slice(columns).some(v=>!empty(v)))fail('Ожидался диапазон A:P для гаража.');
      if(row.some(v=>!empty(v)&&!['string','number','boolean'].includes(typeof v)))fail('Некорректное значение в гараже.');
      return row.slice(0,columns);
    });
    while(trimmed.length&&blankRow(trimmed[trimmed.length-1]))trimmed.pop();
    if(trimmed.length && !headers().every((v,i)=>v===trimmed[0][i]))fail('У вкладки другой заголовок A1:P1. Выберите лист гаража или пустую вкладку.');
    return trimmed;
  }
  async function publicRead(b){
    const url=new URL('https://docs.google.com/spreadsheets/d/'+b.spreadsheetId+'/gviz/tq');
    for(const [k,v] of [['tqx','out:csv'],['headers','1'],['range','A:P'],b.gid==null?['sheet',b.tabName]:['gid',b.gid]])url.searchParams.set(k,v);
    let response;
    try{response=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});}catch{fail('Google не предоставил публичный CSV. Для закрытой книги или ограничений браузера используйте OAuth-токен.');}
    if(!response.ok)fail('Публичный CSV недоступен (HTTP '+response.status+'). Проверьте вкладку или используйте OAuth-токен.');
    const text=await response.text();
    if(/^\s*(?:<|\/\*|google\.visualization)/i.test(text))fail('Google не вернул CSV. Проверьте доступ к вкладке или введите OAuth-токен.');
    const rows=cleanRows(parseCsv(text));
    return {spreadsheetId:b.spreadsheetId,gid:b.gid,title:b.tabName,exists:true,rows,public:true};
  }
  const markerName=gid=>'BOT_GARAGE_REV_'+gid;
  function readMarker(meta,gid){
    const n=(meta.namedRanges||[]).find(x=>x.name?.toUpperCase()===markerName(gid));
    if(!n)return null;
    const r=n.range||{};
    if(!/^botGarage_[a-f0-9]{32}$/.test(n.namedRangeId)||(r.sheetId??0)!==gid||(r.startRowIndex||0)!==0||(r.startColumnIndex||0)!==0||r.endRowIndex!==1||r.endColumnIndex!==1)
      fail('Имя '+markerName(gid)+' уже используется другим именованным диапазоном.');
    return n.namedRangeId;
  }
  async function authRead(b,token){
    const url=new URL(endpoint(b));
    url.searchParams.set('fields','spreadsheetId,sheets(properties(sheetId,title,sheetType,gridProperties(rowCount,columnCount))),namedRanges(namedRangeId,name,range)');
    const meta=await google(url,token);
    if(meta.spreadsheetId!==b.spreadsheetId||!Array.isArray(meta.sheets))fail('Ответ Google Sheets относится к другой книге.');
    const sheets=meta.sheets.map(s=>s.properties);
    const props=sheets.find(p=>b.gid!=null?p.sheetId===b.gid:p.title===b.tabName);
    if(!props){
      if(b.gid!=null)fail('В книге отсутствует вкладка с gid='+b.gid+'. Для создания новой укажите имя.');
      return {spreadsheetId:b.spreadsheetId,gid:null,title:b.tabName,exists:false,rows:[],revision:null};
    }
    if(props.sheetType&&props.sheetType!=='GRID')fail('Выбранная вкладка не является обычной сеткой Google Sheets.');
    const gid=props.sheetId,title=props.title,revision=readMarker(meta,gid);
    const gridColumns=props.gridProperties?.columnCount??26;
    const lastColumn=String.fromCharCode(64+Math.min(columns,gridColumns));
    url.searchParams.set('ranges',"'"+title.replace(/'/g,"''")+"'!A:"+lastColumn);
    url.searchParams.set('fields','spreadsheetId,sheets(properties(sheetId,title),data(startRow,startColumn,rowData(values(userEnteredValue))))');
    const result=await google(url,token),sheet=result.sheets?.[0];
    if(result.spreadsheetId!==b.spreadsheetId||sheet?.properties?.sheetId!==gid||sheet.properties.title!==title)fail('Открытая вкладка изменилась во время чтения.');
    const rows=[];
    for(const grid of sheet.data||[]){
      if(grid.startColumn)fail('Некорректный диапазон гаража.');
      for(const [offset,row] of (grid.rowData||[]).entries()){
        const r=(grid.startRow||0)+offset;
        while(rows.length<r)rows.push([]);
        rows[r]=(row.values||[]).slice(0,columns).map((c,i)=>{
          const u=c.userEnteredValue||{};
          if('formulaValue' in u)fail('В '+String.fromCharCode(65+i)+(r+1)+' находится формула. Для гаража нужна вкладка с обычными значениями.');
          return u.stringValue??u.numberValue??u.boolValue??'';
        });
      }
    }
    return {spreadsheetId:b.spreadsheetId,gid,title,exists:true,rows:cleanRows(rows),revision,gridColumns};
  }
  async function read(binding,token){
    const b=target(binding),t=cleanToken(token);
    return t?authRead(b,t):publicRead(b);
  }
  const rowKey=row=>root.BOT_GARAGE_CODEC.rowId(row);
  function indexed(rows){
    const map=new Map();
    for(let i=1;i<rows.length;i++){
      const row=rows[i];if(blankRow(row))continue;
      const id=rowKey(row);
      if(!id||map.has(id))fail('Пустой или повторяющийся ID гаража, строка '+(i+1)+'.');
      map.set(id,{row,index:i});
    }
    return map;
  }
  const equals=(a,b)=>a&&b&&Array.from({length:columns},(_,i)=>cell(a[i])===cell(b[i])).every(Boolean);
  function withId(row,id){
    const copy=Array.from({length:columns},(_,i)=>row[i]??'');
    copy[idColumn]=id;return copy;
  }
  function validBaseline(b,base,current){
    if(!base)return;
    if(base.spreadsheetId!==b.spreadsheetId ||
       (base.gid!=null&&base.gid!==current.gid) ||
       (base.gid==null&&base.title!==current.title) || (base.exists&&!current.exists))
      fail('Исходные данные относятся к другой вкладке. Повторно прочитайте гараж.');
  }
  function planMerge(input,now,baseline){
    const local=indexed(input),remote=indexed(now),base=indexed(baseline);
    const merged=now.length?now.map(r=>r.slice()):[headers().slice()];
    for(const [id,entry] of local){
      const next=withId(entry.row,id),was=base.get(id)?.row,r=remote.get(id);
      if(!r){
        if(!was){merged.push(next);}
        else if(!equals(next,withId(was,id)))fail('Сборка «'+id+'» удалена на вкладке и изменена локально. Сначала согласуйте версии.');
        continue;
      }
      if(equals(r.row,next))continue;
      const sameContents=equals(next,withId(r.row,id));
      if(!sameContents && (!was||!equals(was,r.row))){
        if(was&&equals(next,withId(was,id)))continue; // Only the remote value changed.
        fail('Конфликт сборки «'+id+'». Содержимое одного ID различается. Сначала согласуйте изменения или сохраните свою копию с новым ID.');
      }
      merged[r.index]=next;
    }
    return merged;
  }
  function makeRow(row){
    return {values:Array.from({length:row.length},(_,i)=>{
      const v=row[i];if(empty(v))return {};
      const k=typeof v==='number'?'numberValue':typeof v==='boolean'?'boolValue':'stringValue';
      return {userEnteredValue:{[k]:v}};
    })};
  }
  const randomWords=()=>crypto.getRandomValues(new Uint32Array(4));
  const revisionId=()=>'botGarage_'+Array.from(randomWords(),x=>x.toString(16).padStart(8,'0')).join('');
  async function write(binding,token,rows,options={}){
    const b=target(binding),t=cleanToken(token);
    if(!t)fail('Для записи нужен временный OAuth-токен с разрешением spreadsheets.');
    const local=cleanRows(rows);
    if(!local.length)fail('Экспорт должен содержать заголовок гаража.');
    const current=await authRead(b,t);
    validBaseline(b,options.baseline,current);
    const base=options.baseline?cleanRows(options.baseline.rows):[];
    const deletions=options.deletions?.(current)||[];
    const deleted=new Set(deletions.map(rowKey)),remote=indexed(current.rows);
    for(const row of deletions){
      const id=rowKey(row),found=remote.get(id);
      if(found&&!equals(withId(found.row,id),withId(row,id)))
        fail('Сборка изменилась в таблице после синхронизации. Отмените отметку удаления и выполните импорт. ID '+id);
    }
    const retained=local.filter((row,i)=>i===0||blankRow(row)||!deleted.has(rowKey(row)));
    const merged=planMerge(retained,current.rows,base);
    if(deleted.size){
      options.detachReferences?.(merged,deleted);
      for(const id of deleted){const found=remote.get(id);if(found)merged[found.index]=[];}
    }
    if(options.validateRows)await options.validateRows(merged);
    const edits=[];
    for(let i=1;i<current.rows.length;i++)if(!equals(current.rows[i],merged[i]))edits.push({index:i,row:merged[i]});
    const adds=merged.slice(Math.max(1,current.rows.length));
    if(current.rows.length&&!edits.length&&!adds.length)return current;
    // Manual edits and the expected marker must still agree after validation.
    const latest=await authRead(b,t);
    if(current.gid!==latest.gid||current.revision!==latest.revision||JSON.stringify(current.rows)!==JSON.stringify(latest.rows))
      fail('Вкладка изменилась во время экспорта. Прочитайте её снова.');
    if(options.deletions){
      const signature=list=>JSON.stringify(list.map(row=>JSON.stringify(row)).sort());
      if(signature(deletions)!==signature(options.deletions(latest)))
        fail('Очередь удалений изменилась. Повторите экспорт.');
    }
    const gid=current.exists?current.gid:randomWords()[0]&0x7fffffff;
    const requests=[];
    if(!current.exists)requests.push({addSheet:{properties:{sheetId:gid,title:b.tabName}}});
    else if(current.gridColumns<columns)requests.push({appendDimension:{sheetId:gid,dimension:'COLUMNS',length:columns-current.gridColumns}});
    if(current.revision)requests.push({deleteNamedRange:{namedRangeId:current.revision}});
    const marker=revisionId();
    requests.push({addNamedRange:{namedRange:{name:markerName(gid),namedRangeId:marker,range:{sheetId:gid,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:1}}}});
    function setCells(rowIndex,columnIndex,values){
      requests.push({updateCells:{start:{sheetId:gid,rowIndex,columnIndex},rows:[makeRow(values)],fields:'userEnteredValue'}});
    }
    if(!current.rows.length)setCells(0,0,headers());
    for(const edit of edits){
      const previous=current.rows[edit.index];
      // Only write changed, consecutive cells. A simultaneous manual edit in
      // an unrelated column of this same build therefore stays intact.
      let from=null;
      for(let i=0;i<=columns;i++){
        const changed=i<columns&&cell(previous[i])!==cell(edit.row[i]);
        if(changed&&from===null)from=i;
        if(!changed&&from!==null){setCells(edit.index,from,Array.from({length:i-from},(_,j)=>edit.row[from+j]));from=null;}
      }
    }
    if(adds.length)requests.push({appendCells:{sheetId:gid,rows:adds.map(makeRow),fields:'userEnteredValue'}});
    await google(endpoint(b)+':batchUpdate',t,{requests});
    const result=await authRead({spreadsheetId:b.spreadsheetId,tabName:null,gid},t);
    const actual=indexed(result.rows),expected=indexed(merged);
    if(!result.rows.length||Array.from(deleted).some(id=>actual.has(id))||Array.from(expected).some(([id,item])=>!equals(item.row,actual.get(id)?.row)))
      fail('Google принял запись, но проверка строк обнаружила последующие изменения. Прочитайте актуальный гараж.');
    return result;
  }
  root.BOT_GARAGE_API={parseBinding,read,write};
})(globalThis);

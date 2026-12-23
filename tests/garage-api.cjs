'use strict';
const assert=require('node:assert/strict');
require('../work/garage-codec.js');
require('../work/garage-api.js');
const {parseBinding,read,write}=BOT_GARAGE_API;
const {headers,rowId}=BOT_GARAGE_CODEC;
const bookId='1unit-test_garage',token='test-token',url='https://docs.google.com/spreadsheets/d/'+bookId+'/edit', name="Сборки О'Брайен";
const byName=parseBinding(url+'#gid=0',name);
const blank=()=>Array(16).fill('');
function record(id,title,modules='У'){
  const r=blank();r[0]='Оружие';r[1]=title;r[2]='Молот';r[3]=modules;r[14]=id;return r;
}
const gridValue=v=>v==null||v===''?{}:{userEnteredValue:typeof v==='object'?v:{[typeof v==='string'?'stringValue':'numberValue']:v}};
const clone=v=>structuredClone(v);
let db,posts,history, beforePost;
function reset(){
  db={sheets:[{sheetId:0,title:'Личные заметки',rows:[['Будущие расчёты']],width:26}],marks:[]};posts=0;history=[];beforePost=null;
}
const tab=()=>db.sheets.find(s=>s.title===name);
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
global.fetch=async (raw,init)=>{
  const query=new URL(raw);
  assert.equal(query.origin,'https://sheets.googleapis.com');assert.equal(init.headers.Authorization,'Bearer '+token);
  assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');assert.equal(init.referrerPolicy,'no-referrer');assert.equal(init.cache,'no-store');
  assert(!query.href.includes(token));history.push(query.href);
  if(init.method!=='POST'){
    assert.equal(query.pathname,'/v4/spreadsheets/'+bookId);
    const range=query.searchParams.get('ranges');
    const sheets=db.sheets.filter(s=>!range||range.startsWith("'"+s.title.replace(/'/g,"''")+"'!")).map(s=>{
      const data={properties:{sheetId:s.sheetId,title:s.title,sheetType:'GRID',gridProperties:{columnCount:s.width,rowCount:1000}}};
      if(range)data.data=[{rowData:s.rows.map(row=>({values:row.slice(0,16).map(gridValue)}))}];
      return data;
    });
    return response({spreadsheetId:bookId,sheets,namedRanges:db.marks});
  }
  assert.equal(query.pathname,'/v4/spreadsheets/'+bookId+':batchUpdate');posts++;
  if(beforePost){const run=beforePost;beforePost=null;await run();}
  const scratch=clone(db),requests=JSON.parse(init.body).requests;
  for(const req of requests){
    const type=Object.keys(req)[0],v=req[type];
    const g=v.start?.sheetId??v.sheetId;
    if(type==='addSheet'){
      if(scratch.sheets.some(s=>s.title===v.properties.title||s.sheetId===v.properties.sheetId))return response({},400);
      scratch.sheets.push({...v.properties,rows:[],width:26});
    }else if(type==='addNamedRange'){
      const m=v.namedRange;if(scratch.marks.some(x=>x.name===m.name||x.namedRangeId===m.namedRangeId))return response({},400);scratch.marks.push(m);
    }else if(type==='deleteNamedRange'){
      if(!scratch.marks.some(m=>m.namedRangeId===v.namedRangeId))return response({},400);
      scratch.marks=scratch.marks.filter(m=>m.namedRangeId!==v.namedRangeId);
    }else if(type==='appendDimension')scratch.sheets.find(s=>s.sheetId===g).width+=v.length;
    else{
      assert(['updateCells','appendCells'].includes(type));assert.equal(v.fields,'userEnteredValue');
      const s=scratch.sheets.find(obj=>obj.sheetId===g);
      assert.equal(s.title,name);
      for(const [offset,row] of v.rows.entries()){
        const i=v.start?v.start.rowIndex+offset:s.rows.length;
        const dest=s.rows[i]||(s.rows[i]=[]);
        const column=v.start?.columnIndex??0;assert(column>=0&&column+row.values.length<=16);
        row.values.forEach((c,j)=>{assert(!c.userEnteredValue?.formulaValue);dest[column+j]=Object.values(c.userEnteredValue||{})[0]??'';});
      }
    }
  }
  db=scratch;return response({spreadsheetId:bookId,replies:requests.map(()=>({}))});
};
const mockFetch=global.fetch;
async function main(){
  reset();const a=record('u-a','Альфа'),b=record('u-b','Бета');
  assert.equal(parseBinding(url).tabName,'сборки');assert.equal(parseBinding(url+'#gid=0').gid,0);
  assert.equal(parseBinding(url+'?gid=6').gid,6);assert.equal(byName.gid,null);assert.equal(byName.tabName,name);
  for(const v of ['https://docs.google.com.fake.example/spreadsheets/d/x','https://user@docs.google.com/spreadsheets/d/id',url+'#gid=-1'])assert.throws(()=>parseBinding(v));
  await assert.rejects(read(parseBinding(url+'#gid=23'),token),/отсутствует вкладка/);
  const none=await read(byName,token);assert.equal(none.exists,false);
  await assert.rejects(write(byName,'',[headers,a]),/OAuth/);
  let merged;let initial=await write(byName,token,[headers,a],{validateRows:rows=>{merged=rows;}});
  assert.equal(merged.length,2);assert.equal(initial.exists,true);assert.equal(posts,1);assert.deepEqual(tab().rows,[headers,a]);
  assert.equal(db.sheets[0].rows[0][0],'Будущие расчёты');
  await write(byName,token,[headers,a]);assert.equal(posts,1,'идемпотентность');
  tab().rows[1][16]='Формула соседнего аналитика';tab().rows.push(b);
  const change=record('u-a','=Название записывается текстом','З');
  let latest=await write(byName,token,[headers,change],{baseline:initial});
  assert.equal(posts,2);assert.equal(tab().rows[1][16],'Формула соседнего аналитика');
  assert.equal(tab().rows[2][14],'u-b');assert.equal(db.marks.length,1);assert.notEqual(initial.revision,latest.revision);
  await assert.rejects(write(byName,token,[headers,a]),/Конфликт/);assert.equal(posts,2);
  tab().rows[1][1]='Прямая правка в Google';
  await assert.rejects(write(byName,token,[headers,record('u-a','Правка в браузере')],{baseline:latest}),/Конфликт/);
  await write(byName,token,[headers,change],{baseline:latest});
  assert.equal(tab().rows[1][1],'Прямая правка в Google');assert.equal(posts,2,'просто удалённые правки сохранены');
  const manual=record('','Вручную');tab().rows.push(manual);
  const recorded=await read(byName,token),withKey=record(rowId(manual),'Вручную');
  await write(byName,token,[headers,withKey],{baseline:recorded});
  assert.equal(tab().rows.length,4);assert.equal(tab().rows[3][14],rowId(manual));
  await assert.rejects(write(byName,token,[headers,a,a]),/повторяющийся/);
  await assert.rejects(write(byName,token,[headers,record('u-z','ZZ')],{validateRows:()=>{throw Error('Ссылка на корпус отсутствует');}}),/Ссылка/);
  assert.equal(posts,3);
  assert.equal(await read(byName,token).then(x=>x.rows.length),4);
  const same=await read(byName,token);
  const before=JSON.stringify(tab().rows);
  beforePost=async()=>{await write(byName,token,[headers,record('u-conc','Чужая новая')],{baseline:same});};
  await assert.rejects(write(byName,token,[headers,record('u-mine','Моя новая')],{baseline:same}),/Google отклонил пакет/);
  assert(!tab().rows.some(r=>r[14]==='u-mine'));assert(tab().rows.some(r=>r[14]==='u-conc'));
  assert.equal(JSON.stringify(tab().rows.slice(0,-1)),before);
  await assert.rejects(write(byName,token,[headers,record('u-race','Браузер')],{validateRows:()=>{tab().rows[1][1]='Ручная правка при валидации';}}),/изменилась во время/);
  assert(!tab().rows.some(r=>r[14]==='u-race'));
  const note=parseBinding(url+'#gid=0');
  await assert.rejects(write(note,token,[headers,a]),/другой заголовок/);
  tab().rows[2][3]={formulaValue:'=A1'};
  await assert.rejects(write(byName,token,[headers,change]),/формула/);tab().rows[2][3]=b[3];
  const secret='мок-пароль';let calls=0;
  global.fetch=async(raw,init)=>{
    assert(!JSON.stringify(init).includes(secret));assert.equal(init.headers,undefined);
    assert.equal(init.credentials,'omit');const u=new URL(raw);assert.equal(u.origin,'https://docs.google.com');assert.equal(u.searchParams.get('sheet'),name);
    calls++;const esc=x=>'"'+String(x??'').replaceAll('"','""')+'"';const csv=[headers,record('u-c','Два, "слова"\nи строка')].map(r=>r.map(esc).join(',')).join('\r\n');
    return new Response('\uFEFF'+csv,{headers:{'Content-Type':'text/csv'}});
  };
  const pub=await read(byName);assert.equal(calls,1);assert.equal(pub.rows[1][1],'Два, "слова"\nи строка');assert.equal(pub.public,true);
  global.fetch=async()=>new Response('<html>login</html>');await assert.rejects(read(byName),/не вернул CSV/);
  global.fetch=mockFetch;reset();
  const twin=record('u-second',a[1],'А'),baseline=await write(byName,token,[headers,a,twin]);
  tab().rows[1][16]='keep Q';tab().rows[2][16]='keep other Q';
  const remove={baseline,deletions:()=>[a]};
  tab().rows[1][3]='З';
  await assert.rejects(write(byName,token,[headers,twin],remove),/изменилась в таблице/);assert.equal(posts,1);
  tab().rows[1][3]=a[3]; // Simulate sorting the sheet after the deletion was queued.
  [tab().rows[1],tab().rows[2]]=[tab().rows[2],tab().rows[1]];
  let lostResponse=true;
  global.fetch=async(...args)=>{
    const r=await mockFetch(...args);
    if(args[1].method==='POST'&&lostResponse){lostResponse=false;throw Error('response lost');}
    return r;
  };
  await assert.rejects(write(byName,token,[headers,twin],remove),/Нет подтверждения/);
  await write(byName,token,[headers,twin],remove);assert.equal(posts,2,'no repeated write');
  assert.deepEqual(tab().rows[1],[...twin,'keep other Q']);
  assert(tab().rows[2].slice(0,16).every(v=>v===''));assert.equal(tab().rows[2][16],'keep Q');
  global.fetch=mockFetch;console.log('Гараж Sheets: обычный обмен, конфликт, удаление по ID, сохранность Q+, повтор после потери ответа проверены.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});

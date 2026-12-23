const assert=require('node:assert/strict');
globalThis.BOT_SCHEMA=require('../data/schema.json');require('../work/engine.js');
const s=require('../data/snapshot.json'),e=BOT.create(s,{spreadsheet:true});
const eq=(a,b)=>assert.ok(Math.abs(a-b)<1e-8*Math.max(1,Math.abs(b)),a+' != '+b);
// Simulate each shot in time. No use of the engine counts, window or DPS formulas.
function simulate(v,cover,fire){
 const firstSupply=Math.min(v.clip,cover*v.supply);
 let t=v.w.mode==='continuous'?Math.max(0,(1-firstSupply)/v.supply):Math.max(0,v.reload-cover),n=0;
 while(t<=fire+1e-9){
   n++;
   if(v.w.mode==='continuous')t=Math.max(t+1/v.rate,(n+1-firstSupply)/v.supply);
   else t+=n%v.clip===0?v.reload:1/v.rate;
 }
 return n;
}
let simulated=0,enumerated=0;
for(const w of e.weapons.filter(w=>w.timing==='standard')){
 for(const mod of [null,...e.modules('weapon',w.id)]){
  for(const [cover,fire] of [[0,0],[1,.1],[0,30],[3.5,2.1],[99,30],[90,93.1]]){
   const picks=mod?[mod.id]:[],v=e.weapon(w.id,picks,{cover,fire});
   eq(v.shots,simulate(v,cover,fire));simulated++;
  }
 }
}
for(const w of e.weapons.filter(w=>w.timing!=='laser_tick')){
 const opts=e.modules('weapon',w.id),scenario={cover:4.5,fire:3.75};
 for(const objective of ['windowDamage','average','burst']){
  const list=e.optimize(w.id,scenario,objective);
  if(!w.showBurst && objective==='burst'){assert.equal(list.length,0);continue;}
  let expected=1;for(let i=1;i<=w.slots;i++)expected=expected*(opts.length+i)/i;
  assert.equal(list.length,Math.round(expected));
  assert.equal(new Set(list.map(x=>JSON.stringify([...x.mods].sort()))).size,list.length);
  assert.ok(list.every((v,i)=>!i||list[i-1].score>=v.score));
  for(const v of list)eq(v.score,e.weapon(w.id,v.mods,scenario)[objective]);
  enumerated+=list.length;
 }
}
const p={weapon:'GC2',mods:[],laserMods:[],distance:0,preheat:3,fire:10,cover:10,armor:1};
for(const w of e.weapons.filter(w=>e.modules('weapon',w.id).some(m=>m.id==='Durability'))){
  const sc={cover:5,fire:6};
  for(const slots of [[0],[1,3],[0,1,2,3]]){
    const installed=Array.from({length:w.slots},(_,i)=>slots.includes(i)?'Durability':'');
    for(const objective of ['windowDamage','average','burst']){
      const candidates=e.optimize(w.id,sc,objective,installed);
      if(!candidates.length){assert.equal(e.weapon(w.id,installed,sc)[objective],null);continue;}
      const allowed=e.optimize(w.id,sc,objective).filter(v=>v.mods.filter(m=>m==='Durability').length>=slots.length);
      eq(candidates[0].score,allowed[0].score);
      for(const row of candidates){
        assert(slots.every(i=>row.mods[i]==='Durability'));
        eq(row.score,e.weapon(w.id,row.mods,sc)[objective]);
      }
      if(slots.length===w.slots)assert.deepEqual(candidates.map(v=>v.mods),[installed]);
    }
  }
}
const saturated=e.dragon(p);assert.equal(saturated.da,null);assert.equal(saturated.bonus,null);assert.ok(saturated.extra>0&&saturated.thermalDamage>0);
const b=structuredClone(s);
const tab=(k)=>b.sheets[k].rows;
tab('BOT_Catalog').push(['QA_BOT','QA test','Тест','SPRINT']);
const bot=structuredClone(tab('BOT').find(r=>r[0]==='R2H2'&&r[3]===3));bot[0]='QA_BOT';tab('BOT').push(bot);
tab('Equipment_Catalog').push(['QA_GUN','Тест','Test','magazine',1,true,'standard']);
const wr=structuredClone(tab('Weapons').find(r=>r[0]==='GC2'&&r[3]===3));wr[0]='QA_GUN';tab('Weapons').push(wr);
tab('Range_Models').push(['QA_GUN','Test',wr[11],1,1]);
const drop=structuredClone(tab('database_dropoff').find(r=>r[0]==='Hammer'));drop[0]='Test';tab('database_dropoff').push(drop);
tab('Module_Catalog').push(['Weapon','QA_MOD','Test upgrade','Тестовый модуль']);
const m=structuredClone(tab('WeaponsUpgrades').find(r=>r[8]==='GC2'&&r[10]==='Damage'&&r[11]==='3'));
m[0]='QA_UP';m[8]='QA_GUN';m[10]='QA_MOD';tab('WeaponsUpgrades').push(m);
const ext=BOT.create(b);
const sc={cover:5,fire:10};eq(ext.weapon('QA_GUN',['QA_MOD'],sc).salvo,e.weapon('GC2',['Damage'],sc).salvo);eq(ext.bot('QA_BOT',{}).ehp,e.bot('R2H2',{}).ehp);
const bad=structuredClone(s);bad.sheets.Weapons.rows[0][7]='moved';assert.throws(()=>BOT.create(bad));
console.log('Независимая симуляция залпов:',simulated,'; оценки совместимых комплектов:',enumerated,'; проверены защита 100% и добавление сущностей в памяти');
const textBase=structuredClone(s),atlasRow=textBase.sheets.BOT.rows.find(r=>r[0]==='R2H2'&&r[3]===3);
atlasRow[7]=String(atlasRow[7]);assert.equal(BOT.create(textBase).bot('R2H2',{}).tower,e.bot('R2H2',{}).tower);

// Both dynamic columns in Range_Models are exported reference values from Sheets.
// Cover every playable T3 item, including flat, sampled and truncated curves.
const weaponsDistance=s.references['Calculator Weapons'].values[0][10];
const dragonDistance=s.references['Calculator Dragon'].values[0][9];
for(const w of e.weapons) {
  const ref=s.sheets.Range_Models.rows.find(r=>r[0]===w.id);
  const at=d=>e.weapon(w.id,[],{cover:99,fire:1,distance:d,armor:0});
  const base=at(0);
  for(const [d,coef] of [[weaponsDistance,ref[3]],[dragonDistance,ref[4]]]){
    eq(at(d).salvo,base.salvo*coef);
    if(w.id!=='DRAGON'){
      const protectedHit=e.weapon(w.id,[],{cover:99,fire:1,distance:d,armor:.61});
      eq(protectedHit.salvo,base.salvo*coef*.39);
    }
  }
  eq(at(w.range+.01).salvo,0);
}
const power=(id,d)=>e.weapon(id,[],{cover:99,fire:1,armor:0,distance:d}).salvo;
eq(power('GC3',420)/power('GC3',0),.46509433962264146);
eq(power('GC3',420.01),0);
eq(power('GC2',420)/power('GC2',0),.6657534246575343+(.5534246575342465-.6657534246575343)*.4);
eq(power('GH1',380),power('GH1',350));
eq(power('GH1',380.01),0);
console.log('Дальность: все доступные T3 при двух контрольных дистанциях, границы 380/420 м, интерполяция и защита.');

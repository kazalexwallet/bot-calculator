'use strict';
// Regression for an assembled game bot. All temporary variants are plain objects in memory.
const assert = require('node:assert/strict');
globalThis.BOT_SCHEMA = require('../data/schema.json');
globalThis.BOT_MOUNTS = require('../data/mounts.json');
require('../work/engine.js');
require('../work/full-engine.js');
const snapshot = require('../data/snapshot.json');
const eng = BOT.create(snapshot);
const full = BOT_FULL_ENGINE;
const scenario = {cover:99,fire:17,preheat:3,armorAP:0,armorHE:0,distance:0};
const chassis = bot => ({chassis:{bot,botMods:{tower:[],legs:[],core:[]}},weapons:{},laserMods:[],scenario:{...scenario}});
const gun = (weapon, ...mods) => ({weapon,mods});
const quantities = ['windowDamage','average','burst'];
let count = 0;
function near(actual, expected, why) {
  count++;
  if(expected==null) assert.equal(actual,expected,why);
  else assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<1e-8*Math.max(1,Math.abs(expected)),`${why}: ${actual} != ${expected}`);
}
function reject(build, why) { count++; assert.throws(()=>full.evaluate(eng,build),undefined,why); }
const requirements = {
  R2M1:'left:L right:L top:M back:MS',R2M3:'left:M right:M top:M back:MS',
  R4L1:'left:L right:L back:LS',R6M4:'upperLeft:L upperRight:L lowerLeft:L lowerRight:L back:MS',
  R2L1:'left:L right:L back:LS',R2H1:'left:M right:M top:H',
  R2M2:'upperLeft:M upperRight:M lowerLeft:L lowerRight:L back:MS',R2L2:'left:L top:M back:LS',
  R2H2:'left:M right:M top:D back:MS',R4H3:'top:H left:L right:L back:MS'
};
const category = {L:'light',M:'medium',MS:'medium special',LS:'light special',H:'heavy',D:'heavy special'};
for(const [id, layout] of Object.entries(requirements)) {
  const slots = full.slots(id), b = chassis(id);
  const expected = layout.split(' ').map(item=>item.split(':')).map(([key,kind])=>[key,category[kind]]);
  assert.deepEqual(slots.map(slot=>[slot.id,slot.category]),expected);count++;
  const empty = full.evaluate(eng,b);
  near(empty.ehp,eng.bot(id,b.chassis.botMods).ehp,`${id} chassis`);
  let raw = 0, average = 0;
  for(const slot of slots) {
    if(slot.locked){assert.equal(slot.locked,'DRAGON');continue;}
    const w=eng.weapons.find(w=>w.category===slot.category);
    b.weapons[slot.id] = gun(w.id);
    const other=eng.weapons.find(w=>w.category!==slot.category);
    const bad=structuredClone(b);bad.weapons[slot.id]=gun(other.id);reject(bad,`${id} ${slot.id} category`);
    if(!full.excludedFromTotals(w)) {
      const v=eng.weapon(w.id,[],scenario);raw+=v.windowDamage;average+=v.average;
    }
  }
  const stats=full.evaluate(eng,b);
  if(id!=='R2H2') {
    near(stats.windowDamage,raw,id+' physical');
    near(stats.average,average,id+' avg');
    near(stats.da,null,id+' DA');
  }
}
const atlas=chassis('R2H2');atlas.laserMods=['LaserPower','LaserPower','LaserCooling','LaserCooling'];
const laser=full.evaluate(eng,atlas);
const standalone=eng.weapon('DRAGON',atlas.laserMods,{...scenario,laserTimeline:'dragon'});
for(const key of ['windowDamage','average','burst'])near(laser[key],standalone[key],'Atlas alone: '+key);
const d=snapshot.references['Calculator Dragon'].values;
const gameNames=require('../data/locale-game.json').entities;
const extraNames=require('../data/locale-extra.json').entities;
const byLabel=(list,label)=>list.find(item=>[item.ru,item.name,gameNames[item.id]?.en,...(extraNames[item.id]||[])].includes(label));
const names=eng.modules('weapon','DRAGON');
const mods=d[2].slice(1,5).map(label=>label?byLabel(names,label).id:'');
const live=chassis('R2H2');live.laserMods=mods;live.scenario=Object.fromEntries(['cover','fire','preheat','armor','distance'].map((k,i)=>[k,d[0][i*2+1]]));
live.scenario.armorAP=live.scenario.armorHE=live.scenario.armor;
const row=d[4],w=byLabel(eng.weapons,row[0]);
const active=row.slice(1,5).map(label=>label?byLabel(eng.modules('weapon',w.id),label).id:'');
live.weapons.left=gun(w.id,...active);
const liveStats=full.evaluate(eng,live);
near(liveStats.windowDamage,d[2][9]+row[9],'one weapon + Dragon J3 + J5');
near(liveStats.average,d[2][5]+row[5],'nominal DPS adjusted by physical hit times');
// The sheet gives standalone beam DPS in G3/M3. The assembled Atlas must
// include the cooldown falling inside its preheat + magazine discharge window.
const burstWindow=live.scenario.preheat+(w.mode==='continuous'?live.scenario.fire:row[7]);
// The example empties its beam at 8 s, before the last physical hit.
// Its full afterburn is already included in the live sheet total.
assert.ok(burstWindow>=d[2][7] && burstWindow<d[2][7]+d[2][10]);count++;
const laserDps=d[2][8]/burstWindow;
near(liveStats.laserSalvo,d[2][15],'shared laser effective power');near(liveStats.laserRate,1,'one thermal tick per second');
near(liveStats.burstTime,burstWindow,'the displayed clock includes preheat');
near(liveStats.burst,laserDps+row[8]/burstWindow,'single heat channel over the entire burst window');
near(liveStats.da,d[2][17],'DA R3');
const double=structuredClone(live);double.weapons.right=gun(w.id,...active);
const both=full.evaluate(eng,double);near(both.windowDamage,d[2][9]+2*row[9],'each physical hit counted once');
function ignored(build,slot,wid) {
  const a=full.evaluate(eng,build);const equipped=structuredClone(build);equipped.weapons[slot]=gun(wid);
  const b=full.evaluate(eng,equipped);
  for(const k of [...quantities,'reload','burstTime','burstDamage','salvo','da'])near(b[k],a[k],`excluded ${wid}: ${k}`);
}
ignored(double,'back','GCS2');ignored(chassis('R2L2'),'back','GAS1');
// These catalog-only cases test identity matching, without assigning fictional game stats.
for(const w of [{id:'GEMPS1',name:'Fulgur'}, {id:'future-id',name:'Ancile'}, {id:'ANCILE',ru:'—'}]) {
  assert.equal(full.excludedFromTotals(w),true,`Excluded identity: ${w.id}`);count++;
}
assert.equal(full.excludedFromTotals(eng.weapons.find(w=>w.id==='GC2')),false);count++;
const regular=chassis('R2H1');regular.weapons={left:gun('GR2'),right:gun('GR2'),top:gun('GCS3')};
const long=full.evaluate(eng,regular);near(long.reload,null,'continuous supply');near(long.burstTime,null,'continuous supply duration');
regular.weapons.left=gun('GC2');near(full.evaluate(eng,regular).reload,5,'slowest magazine');
near(long.burst,null,'continuous-only chassis has no burst denominator');
near(long.burstDamage,null,'there is no finite first magazine window');
const mixed=chassis('R2H1');
mixed.weapons={left:gun('GC3'),right:gun('GR1')};
const cycles=full.evaluate(eng,mixed);
near(cycles.burstTime,11.484375,'longest magazine, no preheat on Tirpitz');
near(cycles.burstDamage,50*106+36*180,'three complete Vulcan magazines inside a Cyclone burst');
near(cycles.burst,cycles.burstDamage/cycles.burstTime,'DPS uses displayed interval');
mixed.weapons.right=gun('GR2');
const replenished=full.evaluate(eng,mixed);
near(replenished.burstDamage,50*106+9*485,'Sarisa can use three replenished charges during the Cyclone burst');
const oneShot=chassis('R2M1');oneShot.weapons.back=gun('GHS2');
const instant=full.evaluate(eng,oneShot);
near(instant.burstDamage,1700,'single initial impact');
near(instant.burstTime,0,'single impact timestamp');near(instant.burst,null,'instantaneous impact has no finite DPS');
near(full.evaluate(eng,chassis('R2M1')).burstTime,null,'empty mounts have no discharge window');
const wrong=structuredClone(atlas);wrong.weapons.top=gun('DRAGON');reject(wrong,'fixed laser');
const nonAtlas=chassis('R2M1');nonAtlas.laserMods=['LaserPower'];reject(nonAtlas,'laser on a non-Atlas chassis');
const invalid=structuredClone(atlas);invalid.scenario.fire=661;reject(invalid,'horizon');
invalid.scenario={...scenario};invalid.laserMods=['RateOfFire'];reject(invalid,'incompatible module');


const cross=chassis('R2H1');
cross.weapons={left:gun('GC2'),right:gun('GR2')};
const compareScenario={cover:99,fire:3,distance:415,armorAP:.15,armorHE:.69};
cross.scenario=compareScenario;
const gunResults=[eng.weapon('GC2',[],{...compareScenario,armor:.15}),eng.weapon('GR2',[],{...compareScenario,armor:.69})];
const checked=full.evaluate(eng,cross);
for(const key of ['windowDamage','average'])near(checked[key],gunResults[0][key]+gunResults[1][key],'mixed armor '+key);
const switched=full.evaluate(eng,{...cross,scenario:{...compareScenario,armorAP:.69,armorHE:.15}});
assert.notEqual(switched.windowDamage,checked.windowDamage,'mixed armors must change the result when swapped');
const outOfRange=full.evaluate(eng,{...cross,scenario:{...compareScenario,distance:5000}});
near(outOfRange.windowDamage,0,'both mounts out of range');
for(const key of ['distance','armorAP','armorHE']){
 const invalid={...cross,scenario:{...cross.scenario,[key]:-1}};reject(invalid,'invalid '+key);
}
console.log(`Полные корпуса, исключения и обновлённая таблица: ${count} проверок`);

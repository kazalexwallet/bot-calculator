'use strict';
const assert=require('node:assert/strict');
globalThis.BOT_SCHEMA=require('../data/schema.json');
require('../work/engine.js');
const eng=BOT.create(require('../data/snapshot.json'));
const eps=1e-8;
function exposure(v,fire,cover,mode){
  let remaining=v.clip,ready=0;
  function shoot(t){
    if(--remaining>0)ready=t+1/v.rate;
    else {
      ready=t+v.reload+(v.w.timing==='single_cycle'?v.burstTime:0);
      remaining=v.clip;
    }
  }
  while(ready<=fire+eps)shoot(ready);
  if(mode==='force'&&remaining<v.clip){remaining=v.clip;ready=fire+v.reload;}
  const start=fire+cover,times=[];
  ready=Math.max(start,ready);
  while(ready<=start+fire+eps){times.push(Math.max(0,ready-start));shoot(ready);}
  return times;
}
let count=0;
for(const w of eng.weapons.filter(w=>w.mode==='magazine')){
  for(const mods of [[],eng.modules('weapon',w.id).slice(0,2).map(m=>m.id)]){
    const v=eng.weapon(w.id,mods,{cover:1,fire:1});
    for(const mode of [undefined,'force','keep']){
      for(const cover of [0,.001,1,2.25,v.reload/2,v.reload,v.reload+.1,32]){
        for(const fire of [0,.11,1/v.rate,2,4.27,v.burstTime,v.burstTime+v.reload,32.82]){
          const sc={cover,fire,magazineMode:mode};
          const actual=eng.weapon(w.id,mods,sc);
          const hits=exposure(v,fire,cover,'force');
          assert.equal(actual.shots,hits.length,JSON.stringify({id:w.id,mods,sc}));
          assert.equal(actual.windowDamage,hits.length*v.salvo);
          assert.equal(actual.windowDps,fire?actual.windowDamage/fire:null);
          assert.equal(actual.windowTime,fire);
          // Tick values encode the exact second of impact, checking hit timing as well as the count.
          const ticks=Array.from({length:Math.ceil(fire)+1},(_,i)=>10+i);
          const heated=eng.heatedWeapon(w.id,mods,{...sc,preheat:0,wait:0,armor:.3,ticks});
          const extra=hits.reduce((sum,t)=>sum+ticks[Math.min(ticks.length-1,Math.floor(t+eps))],0)*v.salvo/1000;
          assert.equal(heated.shots,hits.length);
          assert.ok(Math.abs(heated.extra-extra)<eps);
          count++;
        }
      }
    }
  }
}
function hammer(cover,mode){return eng.weapon('GC2',[],{fire:2,cover,magazineMode:mode}).windowDamage;}
assert.deepEqual([hammer(5,'keep'),hammer(5,'force'),hammer(1,'keep'),hammer(1,'force')],[1095,1095,0,0]);
for(const id of ['GR2','GCS3','DRAGON']){
  const sc={cover:6,fire:3,preheat:2,distance:250,armor:.33};
  const base=eng.weapon(id,[],sc),tactical=eng.weapon(id,[],{...sc,magazineMode:'force'});
  assert.equal(base.windowDamage,tactical.windowDamage);
  assert.equal(base.windowDps,base.windowDamage/(id==='DRAGON'?5:3));
}
console.log(count+' second-exposure cases matched the event simulation, including heated hit timing.');

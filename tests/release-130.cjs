'use strict';

const assert=require('node:assert/strict');
globalThis.BOT_SCHEMA=require('../data/schema.json');
globalThis.BOT_MOUNTS=require('../data/mounts.json');
require('../work/engine.js');
require('../work/full-engine.js');

const snapshot=require('../data/snapshot.json');
const engine=BOT.create(snapshot);
let checks=0;
function near(actual,expected,label) {
  assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<1e-8, label+' · '+actual+' / '+expected);
  checks++;
}
function equal(actual,expected,label) {assert.deepEqual(actual,expected,label);checks++;}

const nelly=engine.bots.find(b=>b.ru==='Нелли').id;
near(engine.bot(nelly,{}).leg,14800/6,'Нога Нелли без округления исходной базы');
near(engine.bot(nelly,{legs:['Armor_Legs']}).leg,14800/6+480,'Модуль Нелли даёт 480 HP каждой ноге');

const corm=engine.bots.find(b=>b.ru==='Баклан').id;
const flight=mods=>engine.bot(corm,{legs:mods});
const base=flight([]);
near(base.verticalSpeed,70,'Справочная вертикальная скорость');
near(base.flightReady,5,'Справочная готовность');
for(const [id,delta] of [['FlightCooldown',[-.5,0,0,0]],['FlySpeed',[0,11,0,8]],['FlyAcceleration',[0,0,2.2,0]]]){
  const used=flight([id]);
  for(const [i,key] of ['flightReady','flight','flightAccel','verticalSpeed'].entries())near(used[key]-base[key],delta[i],id+' · '+key);
}
const atlas=engine.bots.find(b=>b.ru==='Атлас').id;
const stats=engine.bot(atlas,{core:Array(4).fill('EMPResist')});
near(stats.empResistance,.48,'Четыре ЭМ-контура');
near(engine.empDuration(5,stats.empResistance),2.6,'ЭМИ после защиты');
const boundary=stats.sprint*stats.sprintDuration/3.6;
const exact=engine.sprintTo(stats,boundary),excess=engine.sprintTo(stats,boundary+5),zero=engine.sprintTo(stats,0);
equal(exact.reachable,true,'Конец спринта включительно');near(exact.time,stats.sprintDuration,'Время на границе');
equal(excess.reachable,false,'Не хватает спринта');near(excess.shortfall,5,'Недостача');equal(excess.time,null,'Время не вычисляется');
equal(zero.reachable,true,'0 м достижимо');near(zero.time,0,'0 м сразу');equal(engine.sprintTo(base,20),null,'Летун не спринтер');

const bully=engine.bots.find(b=>b.ru==='Задира').id;
const bare={chassis:{bot:bully,botMods:{tower:[],legs:[],core:[]}},weapons:{},laserMods:[],scenario:{cover:10,fire:5,preheat:3,armor:.33,distance:0}};
const shield=BOT_FULL_ENGINE.evaluate(engine,{...bare,shield:{id:'ANCILE',mods:Array(4).fill('Heavy_AP')}});
near(shield.shieldAp,.75,'Потолок защиты щита');near(shield.shieldHe,0,'Отдельное сопротивление БКС');
near(shield.shieldCenterHp+8*shield.shieldSideHp,shield.shieldHp,'Девять пластин составляют весь щит');
near(shield.windowDamage,0,'Машина с одним щитом не наносит урон');
console.log(checks+' независимых проверок дополнительных характеристик 1.3');

'use strict';
// Independent examples for the one-second thermal model and an assembled Atlas.
const assert=require('node:assert/strict');
globalThis.BOT_SCHEMA=require('../data/schema.json');
globalThis.BOT_MOUNTS=require('../data/mounts.json');
require('../work/engine.js');
require('../work/full-engine.js');
const engine=BOT.create(require('../data/snapshot.json'));
const scenario={cover:99,fire:1,preheat:0,distance:0,armor:.33};
const laser=(args,mods=[])=>engine.weapon('DRAGON',mods,{...scenario,...args});
const atlas=(args={},weapons={})=>({chassis:{bot:'R2H2',botMods:{tower:[],legs:[],core:[]}},laserMods:[],weapons,scenario:{...scenario,...args}});
const bot=(args={},weapons={})=>BOT_FULL_ENGINE.evaluate(engine,atlas(args,weapons));
const gun=weapon=>({weapon,mods:[]});
function near(a,b,label){assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8*Math.max(1,Math.abs(b)),label+': '+a+' != '+b);}

near(laser({fire:4.5,cover:0,laserTimeline:'weapons'}).windowDamage,0,'half cooldown boundary');
// Half a beam-second at power 260 deposits 130, leaves 5, and deals round(5/2).
near(laser({fire:5,cover:0,laserTimeline:'weapons'}).windowDamage,3,'fractional sortie');
// A 4-second half-charged beam produces four live and four positive afterburn hits.
const halfBeam=engine.laserWindow({...scenario,cover:0,fire:4});
assert.deepEqual(halfBeam.ticks,[0,260,395,530,665,540,415,290,165,40]);
near(halfBeam.thermalDamage,68+135+203+270+208+145+83+20,'one target layer and complete tail');
near(laser({cover:6.75,fire:16.5}).startBeam,6,'75 percent opening charge');
near(laser({cover:6.75,fire:16.5}).wait,0,'charged enough for immediate use');
near(laser({cover:0,fire:2,laserTimeline:'weapons',preheat:3}).windowDamage,0,'ordinary timing ignores preheat');
near(laser({fire:1,distance:750}).windowDamage,0,'heat below 125 cools before damage is applied');
near(laser({distance:1000,fire:22}).windowDamage,0,'out of range');
near(laser({fire:0}).windowDamage,0,'cold empty interval');
assert.equal(laser({armor:1}).da,null);

const hot=engine.laserWindow({...scenario,laserMods:Array(4).fill('LaserPower'),preheat:3,fire:5});
assert.equal(hot.peak,1000);
assert.deepEqual(hot.ticks,[0,400,675,950,1000,1000,1000,1000,1000,875,750,625,500,375,250,125]);
near(hot.thermalDamage,138+275+413+5*438+375+313+250+188+125+63,'cap before cooling; integer rounding every tick');
const decimal=engine.laserWindow({...scenario,distance:1,fire:2});
near(decimal.ticks[1],259.74,'fractional input');
near(decimal.ticks[2],394.48,'fractional heat survives previous tick');
near(decimal.thermalDamage,67+135+72+10,'only damage is rounded');

const params={cover:99,preheat:2,fire:.01,armorAP:.33,armorHE:.70},left=gun('GC2'),right=gun('GR2');
const cold=bot(params),ap=bot(params,{left}),he=bot(params,{right}),both=bot(params,{left,right});
// A hit exactly at t=2 samples heat before cooling, 395. Confirm each armor
// channel against physical damage in isolation, then add thermal damage once.
const apDamage=engine.weapon('GC2',[],{cover:99,fire:.01,armor:0}).salvo;
const heDamage=engine.weapon('GR2',[],{cover:99,fire:.01,armor:0}).salvo;
near(ap.withLaser,apDamage*(1-.33+.395),'AP hit');
near(he.withLaser,heDamage*(1-.70+.395),'HE hit');
near(both.windowDamage,cold.windowDamage+ap.withLaser+he.withLaser,'one beam across mixed mounts');
near(both.da,both.reduction*(apDamage+heDamage)/(apDamage*.67+heDamage*.30),'mixed armor DA');
near(both.windowDps,both.windowDamage/2.01,'shared exposure includes preheat');
assert.equal(cold.da,null,'unequal armor without physical input has no DA denominator');
const noHits=bot({cover:0,fire:0,preheat:2},{left:gun('GC3')});
assert.equal(noHits.unobserved.length,1);assert.equal(noHits.average,null);assert.equal(noHits.burst,null);
near(noHits.windowDamage,68+135+73+10,'preheat only, single layer with afterburn');
const zero=bot({preheat:0,fire:0});assert.equal(zero.windowDps,null);
const only=bot({preheat:0,fire:1});
near(only.burstTime,8,'lone Dragon discharge');near(only.reload,9,'lone Dragon cooldown');
near(only.burst,laser({}).burst,'lone Dragon uses one beam');
for(const row of [both,laser({})])assert.ok(!Object.keys(row).some(k=>/^(point(Window|Average|Burst)|thermal(Armor|Core))/.test(k)),'removed duplicate layer metrics');
console.log('Laser: threshold, fractional heat, integer ticks, cap, afterburn, single layer, AP/HE and shared Atlas clock.');

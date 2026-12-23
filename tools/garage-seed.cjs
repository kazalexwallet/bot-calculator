/* Compile the compact sheet rows with the same parser as the browser. */
'use strict';
const fs=require('node:fs');
globalThis.BOT_SCHEMA=require('../data/schema.json');
globalThis.BOT_MOUNTS=require('../data/mounts.json');
require('../work/engine.js');
require('../work/full-engine.js');
require('../work/garage-codec.js');
const {snapshot,rows,garage}=JSON.parse(fs.readFileSync(0,'utf8'));
const eng=BOT.create(snapshot);
const w=snapshot.references['Calculator Weapons'].values[0], d=snapshot.references['Calculator Dragon'].values[0];
const scenario={cover:w[3], fire:w[5], preheat:d[5], armor:d[7], distance:d[9]};
if(garage){
  console.log(JSON.stringify(BOT_GARAGE_CODEC.encode(eng,garage.components.builds,garage.bots.builds)));
}else{
  const {components,bots}=BOT_GARAGE_CODEC.decode(eng,rows,scenario);
  console.log(JSON.stringify({rows,components:{kind:'bot-builds',schema:2,builds:components},bots:{kind:'bot-full-builds',schema:2,builds:bots}}));
}

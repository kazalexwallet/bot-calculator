const fs=require('node:fs');
globalThis.BOT_SCHEMA=require('../data/schema.json');
require('../work/engine.js');
require('../work/sync.js');
const s=JSON.parse(fs.readFileSync(process.argv[2]||require.resolve('../data/snapshot.json'),'utf8'));
const e=BOT.create(s);
BOT.requireCurrentReferences(s);
for(const k of Object.keys(BOT_SCHEMA.references))if(!s.references?.[k]?.values?.length)throw Error('Пустой лист '+k);
console.log(e.weapons.length+' оружий T3, '+e.bots.length+' роботов. '+e.warnings.join('; '));

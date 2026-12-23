/* A draft name describes equipment only; saved labels and scenarios are separate. */
(function(root){
  'use strict';
  const scopes=['tower','legs','core'];
  const weaponCodes={Damage:'У',RateOfFire:'А',AmmoCapacity:'О',ReloadDuration:'П',Durability:'З',LaserPower:'Н',LaserCooling:'О',ThermalComponents:'Т'};
  function slots(values=[]){
    const normalized=values.map(v=>v||'');
    while(normalized.length && !normalized[normalized.length-1])normalized.pop();
    return normalized;
  }
  const en=()=>root.BOT_I18N?.lang?.()==='en';
  function nameOf(eng,id,kind){
    const entry=(kind==='bot'?eng.bots:eng.weapons).find(e=>e.id===id);
    const fullRussian={GC1:'Мясорубка',GCS3:'Инквизитор'};
    const fallback=en()?entry?.name||id:fullRussian[id]||entry?.ru||entry?.name||id;
    return root.BOT_I18N?.entity?.(id,fallback)||fallback;
  }
  function code(eng,id,kind,owner){
    if(!id)return '—';
    const translated=root.BOT_I18N?.modCode?.(id,kind);
    if(translated)return translated;
    if(kind==='weapon' && weaponCodes[id])return weaponCodes[id];
    const m=kind==='shield'?null:eng.modules(kind,owner).find(m=>m.id===id);
    return (en()?m?.name:m?.ru)||m?.name||id;
  }
  function grouped(items,separator){
    const groups=[];
    for(const text of items){
      const last=groups[groups.length-1];
      if(last?.text===text)last.count++;
      else groups.push({text,count:1});
    }
    return groups.map(g=>g.text+(g.count===1?'':'×'+g.count)).join(separator);
  }
  function shape(kind,b){
    if(kind==='weapon')return [b.weapon,slots(b.mods)];
    if(kind==='bot')return [b.bot,...scopes.map(s=>slots(b.botMods?.[s]))];
    const weapons=Object.keys(b.weapons||{}).sort().filter(k=>b.weapons[k]).map(k=>[k,...shape('weapon',b.weapons[k])]);
    return [shape('bot',b.chassis),weapons,slots(b.laserMods),b.shield?[b.shield.id,slots(b.shield.mods)]:null];
  }
  const signature=(kind,b)=>JSON.stringify(shape(kind,b));
  function bodyCodes(eng,b){
    return scopes.map(scope=>grouped(slots(b.botMods?.[scope]).map(id=>code(eng,id,'bot',b.bot)),', ')).filter(Boolean).join(' / ');
  }
  function gunCodes(eng,b){return slots(b.mods).map(id=>code(eng,id,'weapon',b.weapon)).join('');}
  function shorten(name,key){
    if(name.length<=90)return name;
    // Keep the main armament and the final module group readable. The suffix
    // distinguishes changes in omitted slots within the 90-character limit.
    let hash=2166136261;
    for(const ch of key)hash=Math.imul(hash^ch.codePointAt(0),16777619)>>>0;
    const suffix=hash.toString(36).padStart(7,'0');
    return name.slice(0,58).trimEnd()+'…'+name.slice(-21).trimStart()+' · '+suffix;
  }
  function buildName(eng,kind,b){
    const blank=root.BOT_I18N?.t('без модулей') || (en()?'no modules':'без модулей');
    if(kind==='weapon')return shorten(nameOf(eng,b.weapon,kind)+' · '+(gunCodes(eng,b)||blank),signature(kind,b));
    if(kind==='bot')return shorten(nameOf(eng,b.bot,kind)+' · '+(bodyCodes(eng,b)||blank),signature(kind,b));
    const armament=[];
    for(const mount of root.BOT_FULL_ENGINE.slots(b.chassis.bot)){
      let part=b.weapons[mount.id];
      if(mount.locked==='DRAGON')part={weapon:'DRAGON',mods:b.laserMods};
      if(part)armament.push([nameOf(eng,part.weapon,'weapon'),gunCodes(eng,part)].filter(Boolean).join(' '));
      else if(b.shield && mount.id==='left'){
        const mods=slots(b.shield.mods).map(id=>code(eng,id,'shield','ANCILE'));
        armament.push(['Ancile',grouped(mods,', ')].filter(Boolean).join(' '));
      }
    }
    const items=[grouped(armament,' / '),bodyCodes(eng,b.chassis)].filter(Boolean);
    return shorten(nameOf(eng,b.chassis.bot,'bot')+' · '+(items.join(' / ')||blank),signature(kind,b));
  }
  root.BOT_BUILD_NAMES={name:buildName,signature};
})(globalThis);

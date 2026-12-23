/* Translate the presentation layer. The simulation, workbook schema and saved IDs are language independent. */
(function(root){
  'use strict';
  const key='bot-renderer.language',game=root.BOT_GAME_LOCALE;
  const extra=root.BOT_LOCALE_EXTRA || {languages:[],strings:{},entities:{}};
  const languages=['ru','en',...extra.languages];
  let active='ru';
  const position=()=>extra.languages.indexOf(active);
  const local=english=>extra.strings[english]?.[position()] || english;
  try{const stored=localStorage.getItem(key);if(languages.includes(stored))active=stored;}catch{}
  const lang=()=>active;
  function setLang(value){
    if(!languages.includes(value))throw Error('Unsupported language');
    active=value;try{localStorage.setItem(key,value);}catch{}
    document.documentElement.lang=value;
  }
  const entity=(id,fallback)=>active==='ru'?fallback:extra.entities[id]?.[position()]||game.entities[id]?.en||fallback;
  function modCode(id,kind){
    if(kind==='shield'){
      const [size,protection]=id.split('_');
      const family=protection==='AP'?'PDR_':protection==='HE'?'RDR_':'';
      id='Armor_'+family+size;
    }
    const e=game.entities[id];
    return (active!=='ru'?e?.code:e?.ruCode)||null;
  }
  function savedName(id,value){
    const p=game.presets[id];
    return active!=='ru' && p?.ru===value?local(p.en):value;
  }
  const dict=Object.assign(Object.create(null),root.BOT_LOCALE_MAIN.strings,root.BOT_LOCALE_FULL.strings);
  for(const e of Object.values(game.entities))if(e.ru && e.ru!==e.en && !(e.ru in dict))dict[e.ru]=e.en;
  const patterns=[...root.BOT_LOCALE_MAIN.patterns,...root.BOT_LOCALE_FULL.patterns];
  const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const phrases=Object.keys(dict).filter(k=>/[А-Яа-яЁё]/u.test(k)).sort((a,b)=>b.length-a.length);
  const boundary='[\\p{L}\\p{N}_]';
  const word=c=>!!c&&/[\p{L}\p{N}_]/u.test(c);
  const fragments=new RegExp(phrases.map(term=>
    (word(term[0])?'(?<!'+boundary+')':'')+escape(term)+(word(term.at(-1))?'(?!'+boundary+')':'')
  ).join('|'),'gu');
  function t(value){
    if(active==='ru'||typeof value!=='string')return value;
    if(Object.hasOwn(dict,value))return local(dict[value]);
    if(!/[А-Яа-яЁё]/u.test(value))return local(value);
    const trimmed=value.trim();
    if(trimmed && Object.hasOwn(dict,trimmed))return value.replace(trimmed,()=>local(dict[trimmed]));
    // Preserve arbitrary user-supplied names quoted in status messages and confirmation prompts.
    const names=[];
    let text=value.replace(/«([^»]*)»/g,(whole,name)=>{
      const stored=Object.values(game.presets).find(p=>p.ru===name);
      names.push(stored?local(stored.en):name);return '«\uE000'+(names.length-1)+'\uE001»';
    });
    for(const [pattern,replacement] of patterns)text=text.replace(pattern,local(replacement));
    text=text.replace(fragments,term=>local(dict[term]));
    return text.replace(/\uE000(\d+)\uE001/g,(_,i)=>names[Number(i)]);
  }
  const painted=new WeakMap();
  const attrs=['title','aria-label','placeholder','alt','aria-description'];
  function localize(node){
    if(node.nodeType===3){
      const host=node.parentElement;
      if(!host||host.closest('script,style,noscript,textarea,[translate="no"]'))return;
      const option=host.closest('option');
      if(option && /^(?:u-|full-)/.test(option.value)){
        // Names of private builds are literal user input.
        const old=painted.get(node),raw=old?.shown===node.data?old.raw:node.data;
        const shown=savedName(option.value,raw);
        painted.set(node,{raw,shown});if(node.data!==shown)node.data=shown;
        return;
      }
      const old=painted.get(node),raw=old?.shown===node.data?old.raw:node.data;
      const shown=t(raw);if(shown!==raw||old)painted.set(node,{raw,shown});
      if(node.data!==shown)node.data=shown;
      return;
    }
    if(node.nodeType!==1 || node.matches('script,style,noscript,textarea,[translate="no"]'))return;
    const old=painted.get(node)||{};
    for(const attr of attrs){
      if(!node.hasAttribute(attr))continue;
      const now=node.getAttribute(attr),raw=old[attr]?.shown===now?old[attr].raw:now;
      const shown=t(raw);
      if(shown!==raw||old[attr]){old[attr]={raw,shown};painted.set(node,old);}
      if(now!==shown)node.setAttribute(attr,shown);
    }
    for(const child of node.childNodes)localize(child);
  }
  function observe(dom){
    const observer=new MutationObserver(records=>{
      if(active==='ru')return;
      for(const r of records){
        if(r.type==='childList')for(const node of r.addedNodes)localize(node);
        else localize(r.target);
      }
    });
    observer.observe(dom,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs});
  }
  root.BOT_I18N={languages,lang,setLang,entity,modCode,savedName,t,localize,observe};
})(globalThis);

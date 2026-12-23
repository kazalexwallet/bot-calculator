async({version,phase})=>{
  const results=[], q=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
  const el=id=>{const n=document.getElementById(id);if(!n)throw Error('Missing #'+id);return n;};
  const need=(x,why)=>{if(!x)throw Error(why);return x;};
  const eq=(x,y,where)=>{if(JSON.stringify(x)!==JSON.stringify(y))throw Error(where+' | '+JSON.stringify(x)+' ≠ '+JSON.stringify(y));};
  const test=async(name,fn)=>{try{const info=await fn();results.push({case:version+' · '+name,ok:true,...(info?{detail:info}:{})});}catch(e){results.push({case:version+' · '+name,ok:false,detail:e.message});}};
  const settle=()=>new Promise(r=>setTimeout(r,25));
  function set(id,v){const n=el(id);n.value=String(v);eq(n.value,String(v),id);n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}));}
  const lang=async(code)=>{set('ui-language',code);await settle();eq(document.documentElement.lang,code,'document language');};
  const tab=async(i)=>{all('nav button')[i].click();await settle();};
  const metric=(key,col=1)=>{
    if(['1.3.8','1.4.0','1.4.1','1.5.0'].includes(version)&&document.getElementById('full-compare')){
      const pairs={windowDamage:'pointWindowDamage',average:'pointAverage',burst:'pointBurst'};
      if(Object.hasOwn(pairs,key)){
        const control=document.getElementById('full-damage-total');
        if(!control)key=pairs[key];else if(control.getAttribute('aria-pressed')!=='true')control.click();
      }
    }
    const cell=all('#calc-results .comparison-value[data-stat="'+key+'"]')[col-1] || q('[data-metric="'+key+'"]').cells[col];return Number(cell.textContent.replace(/[\s\u00a0\u202f]/g,'').match(/[-−]?[\d.,]+/u)?.[0].replace('−','-').replace(/,/g,document.documentElement.lang==='ru'?'.':''));
  };
  const labels={en:['Weapons','Chassis','Builds','Radar','Data'],ru:['Оружие','Корпус','Сборки','Радар','Данные']};
  const privateName='Молот Корпус · лично';
  function scan(){
    const cir=/[А-Яа-яЁё]/u,issues=new Set();
    for(const n of all('body *:not(script,style,noscript,option)')){
      if(!n.getClientRects().length||n.closest('[translate=no]'))continue;
      const direct=[...n.childNodes].filter(v=>v.nodeType===3).map(v=>v.textContent).join('').trim();
      const samples=[direct,...['title','aria-label','placeholder','alt'].map(k=>n.getAttribute(k))];
      if(n.tagName==='SELECT')samples.push(...[...n.options].map(o=>o.textContent));
      for(const value of samples)if(value && cir.test(value.replaceAll(privateName,'')))issues.add((n.id||n.tagName)+' '+value.slice(0,150));
    }
    return [...issues];
  }
  async function expand(){all('main details').forEach(n=>n.open=true);await settle();}
  if(phase==='desktop'){
    await test('Fresh profile starts in Russian and the five navigation labels switch to English',async()=>{
      eq(document.documentElement.lang,'ru','fresh language');eq(all('nav button').map(n=>n.textContent),labels.ru,'RU navigation');await lang('en');eq(all('nav button').map(n=>n.textContent),labels.en,'EN navigation');
    });
    if(version==='1.5.0') for(const code of ['it','zh','pt','fr','es','ja']) await test('All five views and existing equipment in '+code,async()=>{
      await tab(0);set('entity','GC2');set('m-weapon-0','Damage');
      const damage=metric('windowDamage');await lang(code);
      const n=window.BOT_LOCALE_EXTRA.languages.indexOf(code);
      const moduleLabel=window.BOT_LOCALE_EXTRA.entities.Damage[n];
      eq(el('entity').value,'GC2','selected weapon');eq(el('m-weapon-0').selectedOptions[0].textContent,moduleLabel,'module caption');
      const number=new Intl.NumberFormat(code,{maximumFractionDigits:2}).format(damage);
      need(all('[data-stat="windowDamage"]').some(c=>c.textContent.includes(number)),'same numeric result '+number);
      for(let page=0;page<5;page++){await tab(page);need(q('main h1')||q('main h2'),'visible heading');eq(document.documentElement.lang,code,'view language');}
      await tab(0);await lang('en');
    });
    await test('Selected language and both menu options have readable contrast',async()=>{
      const picker=el('ui-language');
      function luminance(css){
        const rgb=css.match(/\d+(?:\.\d+)?/g).slice(0,3).map(v=>Number(v)/255);
        const linear=rgb.map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
        return linear[0]*0.2126+linear[1]*0.7152+linear[2]*0.0722;
      }
      for(const [code,label] of [['ru','Русский'],['en','English']]){
        await lang(code);picker.focus();
        eq(picker.selectedOptions[0].textContent,label,'selected label');
        for(const node of [picker,...picker.options]){
          const css=getComputedStyle(node), fg=luminance(css.color), bg=luminance(css.backgroundColor);
          need((Math.max(fg,bg)+0.05)/(Math.min(fg,bg)+0.05)>=4.5,'language label contrast');
        }
      }
    });
    for(const [i,name] of labels.en.entries())await test('English text, controls and accessible labels · '+name,async()=>{
      await tab(i);await expand();eq(scan(),[],name);
    });
    await test('All built-in weapon, chassis and robot preset names follow each language',async()=>{
      const catalog=window.BOT_GAME_LOCALE.presets;
      for(const [i,prefix] of [[0,'weapon-build'],[1,'bot-build'],[2,'full']]){
        await tab(i);for(const code of ['ru','en']){
          await lang(code);
          const opts=[...el(prefix+'-select').options].filter(o=>catalog[o.value]);
          need(opts.length>=3,'preset list');for(const opt of opts)eq(opt.textContent,catalog[opt.value][code],prefix+' '+opt.value);
          set(prefix+'-select',opts[0].value);el(prefix+'-load').click();eq(el(prefix+'-name').value,catalog[opts[0].value][code],prefix+' active preset');
        }
      }
    });
    await test('Switching languages retains the weapon, scenario, computed damage, address and pinned comparison',async()=>{
      await tab(0);set('entity','GC2');set('m-weapon-0','Damage');set('sc-fire',5.375);el('pin-component').click();
      const damage=metric('windowDamage'),pinned=metric('windowDamage',2);need(damage>0,'computed damage');const url=q('main details a[href*="docs.google.com"]').href;
      for(const code of ['ru','en']){
        await lang(code);eq(el('sc-fire').value,'5.375','scenario');eq(el('entity').value,'GC2','selected weapon');eq(el('m-weapon-0').value,'Damage','selected module');
        eq(metric('windowDamage'),damage,'numeric damage');eq(metric('windowDamage',2),pinned,'pinned result');eq(q('main details a[href*="docs.google.com"]').href,url,'same audit cell');
      }
    });
    await test('Auto-name follows equipment edits, uses English module codes, saves as a new build, and leaves original intact',async()=>{
      const preset='u-ru-hammer-uuao',typed=window.BOT_GAME_LOCALE.presets[preset].en;
      await tab(0);set('weapon-build-select',preset);el('weapon-build-load').click();const ref=[...all('[id^="m-weapon-"]')].map(e=>e.value);
      set('m-weapon-0','Durability');const draft=el('weapon-build-name').value;
      need(draft.includes('Hammer')&&draft!==typed&&!/[А-Яа-яЁё]/u.test(draft),'English equipment name: '+draft);
      set('sc-fire',4.125);eq(el('weapon-build-name').value,draft,'scenario does not rename a build');await lang('ru');
      need(el('weapon-build-name').value.includes('Молот'),'RU auto-name');await lang('en');eq(el('weapon-build-name').value,draft,'round-trip English auto-name');
      set('weapon-build-name',privateName);el('weapon-build-save').click();const saved=el('weapon-build-select').value;need(saved!==preset,'new ID');
      sessionStorage.setItem('qa-locale-private-id',saved);sessionStorage.setItem('qa-locale-private-result',String(metric('windowDamage')));
      set('weapon-build-select',preset);el('weapon-build-load').click();eq(all('[id^="m-weapon-"]').map(e=>e.value),ref,'original preset equipment');
      set('weapon-build-select',saved);el('weapon-build-load').click();for(const code of ['ru','en']){
        await lang(code);eq(el('weapon-build-name').value,privateName,'custom name');eq(el('weapon-build-select').selectedOptions[0].textContent,privateName,'custom option name');
      }
    });
    await test('Full builds localize shield, laser, nested editors and generated names without changing damage',async()=>{
      await tab(2);set('full-chassis','base-R2L2');set('full-weapon-left','shield-ANCILE');set('full-shield-mod-0','Heavy_AP');await expand();
      need(!/[А-Яа-яЁё]/u.test(el('full-name').value),'English robot auto-name');const shield=metric('shieldHp');eq(shield,23920,'shield HP');
      eq(scan(),[],'shield panel');
      await lang('ru');eq(metric('shieldHp'),shield,'same shield HP');need(el('full-name').value.includes('Задира'),'RU generated chassis name');
      await lang('en');set('full-chassis','base-R2H2');set('full-weapon-left','u-ru-hammer-uuao');set('inline-top-mod-0','LaserPower');el('full-pin').click();await expand();
      need(el('inline-top-name').value.includes('Dragon'),'laser auto-name');const damage=metric('windowDamage');need(damage>0,'Atlas damage');eq(scan(),[],'Atlas and pin');
      await lang('ru');eq(metric('windowDamage'),damage,'same Atlas damage');await lang('en');
    });
    await test('The optimizer, inline settings and full editor suggest new names only for equipment changes',async()=>{
      await tab(0);set('entity','GC2');for(let i=0;i<4;i++)set('m-weapon-'+i,i===0?'Durability':'');
      set('opt-objective','average');
      const old=el('weapon-build-name').value;el('opt-apply').click();await settle();
      need(el('weapon-build-name').value!==old && el('weapon-build-name').value.includes('Hammer'),'optimizer result has a new name');
      await tab(2);set('full-select','full-ru-mite');el('full-load').click();const name=el('full-name').value;
      set('inline-left-mod-0','Durability');const changed=el('full-name').value;
      need(changed!==name && !/[А-Яа-яЁё]/u.test(changed),'mount change yields an English robot name: '+changed);
      set('full-scenario-cover',7.875);eq(el('full-name').value,changed,'scenario keeps the name');
      set('full-chassis','base-R2H2');set('full-weapon-left',sessionStorage.getItem('qa-locale-private-id'));await settle();
      need(q('[data-metric="weapons"]').cells[1].textContent.includes(privateName),'saved Russian weapon name in full build');
    });
    if(version==='1.3.7')await test('Magazine tactics and grouped values are translated and keep their selection',async()=>{
      await tab(0);set('entity','GC2');el('sc-magazine-force').click();await expand();
      eq(el('sc-magazine-force').textContent,'Force reload','English label');
      eq(scan(),[],'second-exposure policy');
      await lang('ru');eq(el('sc-magazine-force').getAttribute('aria-pressed'),'true','selected after language switch');
      eq(el('sc-magazine-force').textContent,'Принудительная перезарядка','Russian label');await lang('en');
    });
    if(['1.3.8','1.4.0','1.4.1','1.5.0'].includes(version))await test('Atlas damage channel and fixed reload remain readable in both languages',async()=>{
      await tab(0);set('entity','GC2');await expand();
      need(!q('[id*="-magazine-"]')&&q('.scenario-box').textContent.includes('Forced reload'),'passive reload description');eq(scan(),[],'reload description');
      await tab(2);set('full-chassis','base-R2H2');el('full-damage-total').click();await expand();
      eq(el('full-damage-total').textContent,'Armor + core','English total');
      eq(scan(),[],'total damage channel');await lang('ru');
      eq(el('full-damage-total').getAttribute('aria-pressed'),'true','channel retained');eq(el('full-damage-total').textContent,'Броня + ядро','Russian total');
      el('full-damage-point').click();await lang('en');eq(el('full-damage-point').textContent,'One part','English point');
    });
    await test('A radar preset and archive note follow the interface language',async()=>{
      await tab(3);set('radar-mode','radar');const id='u-ru-bully';set('radar-a',id);
      for(const code of ['ru','en']){await lang(code);eq(el('radar-a').value,id,'radar preset id');eq(el('radar-a').selectedOptions[0].textContent,window.BOT_GAME_LOCALE.presets[id][code],'radar preset');}
      set('radar-mode','weapons');set('radar-wa','GC3');set('radar-wb','DRAGON');set('radar-threshold',80);await expand();eq(scan(),[],'archive study');
    });
    await test('Google Sheets feedback uses the current language and preserves the actual worksheet address',async()=>{
      await lang('en');await tab(4);const binding=el('garage-url').value;await lang('ru');eq(el('garage-url').value,binding,'RU binding');await lang('en');
      el('garage-token').value='';el('garage-export').click();await settle();
      const error=el('garage-status').textContent;need(/token/i.test(error)&&!/[А-Яа-яЁё]/u.test(error),'English export error: '+error);
    });
  }
  if(phase==='reopen'){
    await test('Language persists across reopening; saved custom weapon name and numbers survive both languages',async()=>{
      eq(el('ui-language').value,'en','persisted language');eq(document.documentElement.lang,'en','document language');await tab(0);
      set('weapon-build-select',sessionStorage.getItem('qa-locale-private-id'));el('weapon-build-load').click();
      eq(el('weapon-build-name').value,privateName,'custom label');eq(metric('windowDamage'),Number(sessionStorage.getItem('qa-locale-private-result')),'stored damage');
      await lang('ru');eq(el('weapon-build-name').value,privateName,'RU custom label');
    });
  }
  if(phase.startsWith('mobile')){
    const width=+phase.slice(6);
    if(['1.3.8','1.4.0','1.4.1','1.5.0'].includes(version))await test('Atlas and one comparison fit at '+width+' CSS px in both channels',async()=>{
      await tab(2);set('full-chassis','base-R2H2');
      while(q('#full-make-current-1'))q('#full-compare thead th:nth-child(3) button:last-child').click();
      el('full-pin').click();
      for(const id of ['point','total']){
        el('full-damage-'+id).click();await settle();
        const grid=el('full-compare');
        need(grid.scrollWidth<=grid.clientWidth+1,'two columns in '+grid.clientWidth+'px, table '+grid.scrollWidth);
        need(document.documentElement.scrollWidth<=width+1,'page overflow');
      }
    });
    for(const code of ['ru','en'])await test('Mobile '+width+' CSS px · '+code.toUpperCase()+' · five pages, keyboard and nested controls',async()=>{
      await lang(code);eq(window.innerWidth,width,'viewport');eq(all('nav button').map(n=>n.textContent),labels[code],'navigation');
      for(let i=0;i<5;i++){
        await tab(i);if(i===0){set('entity','GC2');el('opt-search').click();need(all('#opt-options tbody button').length===6,'accessible candidates');}
        if(i===2){set('full-chassis','base-R2L2');set('full-weapon-left','shield-ANCILE');el('full-shield-editor').open=true;}
        need(document.documentElement.scrollWidth<=width+1,'page overflows viewport: '+labels[code][i]);
        el('ui-language').focus();eq(document.activeElement.id,'ui-language','keyboard');
      }
    });
  }
  if(['1.4.0','1.4.1','1.5.0'].includes(version) && (phase==='desktop'||phase.startsWith('mobile'))){
    for(const code of ['ru','en'])await test('Illustrated equipment picker · '+code+' · '+innerWidth+' px',async()=>{
      await lang(code);await tab(2);set('full-select','full-ru-tirpitz');el('full-load').click();await settle();
      const trigger=el('full-weapon-left-picker');
      need(trigger.innerText.includes(code==='ru'?'Молот':'Hammer'),'equipment name');
      need(document.documentElement.scrollWidth<=innerWidth+1,'build overview fits');
      trigger.click();await settle();const dialog=q('dialog[open]');
      const current=dialog.querySelector('input:checked').closest('label');
      need(current.innerText.includes(code==='ru'?'Установлено':'Equipped'),'installed item');
      const hammer=dialog.querySelector('input[value="base-GC2"]').closest('label');
      need(hammer.innerText.includes(code==='ru'?'БОПС':'AP'),'localized damage');
      eq(hammer.querySelector('img').dataset.model,'GC2','same artwork');
      dialog.querySelector('input[value="base-GR2"]').click();
      need(!dialog.querySelector('.part-picker-foot button').disabled,'staged choice');
      const box=dialog.getBoundingClientRect(),footer=dialog.querySelector('.part-picker-foot').getBoundingClientRect();
      need(box.left>=-1&&box.right<=innerWidth+1&&footer.bottom<=innerHeight+1,'picker and footer fit');
      need(document.documentElement.scrollWidth<=innerWidth+1,'page fits with picker open');
      dialog.querySelector('.part-picker-head button').click();await settle();
      eq(el('full-weapon-left').value,'u-ru-hammer-uuao','cancel');
    });
  }
  if(['1.3.8','1.4.0','1.4.1','1.5.0'].includes(version) && (phase==='desktop'||phase.startsWith('mobile')))await test('Long equipment and scenario descriptions wrap in both columns at '+window.innerWidth+' px',async()=>{
    const previousLanguage=document.documentElement.lang;
    await lang('ru');
    await tab(2);set('full-select','full-ru-nelly');el('full-load').click();
    set('full-scenario-cover',123.25);set('full-scenario-fire',27.125);
    while(q('#full-make-current-1'))q('#full-compare thead th:nth-child(3) button:last-child').click();
    el('full-pin').click();await settle();
    const grid=el('full-compare');
    function checkWrap(cell){
      const walker=document.createTreeWalker(cell,NodeFilter.SHOW_TEXT),lines=new Set();
      while(walker.nextNode()){
        const range=document.createRange();range.selectNodeContents(walker.currentNode);
        for(const rect of range.getClientRects())if(rect.width)lines.add(Math.round(rect.top));
      }
      need(lines.size>1 && cell.scrollWidth<=cell.clientWidth+1,'wrapped cell: '+cell.textContent);
    }
    for(const key of ['chassis','weapons','scenario']){
      const cells=grid.querySelectorAll('tr[data-metric="'+key+'"] td');eq(cells.length,2,'current and pinned');
      cells.forEach(checkWrap);
    }
    const name=grid.querySelector('tr[data-metric="weapons"] td [translate=no]');
    const original=name.textContent;name.textContent='W'.repeat(90);
    checkWrap(name.closest('td'));need(grid.scrollWidth<=grid.clientWidth+1,'long name fits within comparison');
    name.textContent=original;
    await lang(previousLanguage);
  });
  return results;
}

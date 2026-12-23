async ({version, phase}) => {
  const results = [];
  const linked=version!=='1.3.0';
  const remote=window.qaGarage;
  const q = (sel, root = document) => root.querySelector(sel);
  const all = (sel, root = document) => [...root.querySelectorAll(sel)];
  const need = (value, hint) => { if (!value) throw Error(hint); return value; };
  const equal = (actual, expected, hint) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw Error(`${hint} | ${JSON.stringify(actual)} ≠ ${JSON.stringify(expected)}`);
  };
  const near = (actual, target, epsilon=.011) => {
    if (!Number.isFinite(actual) || !Number.isFinite(target) || Math.abs(actual - target)>epsilon) throw Error(`${actual} вне допуска ${target} ± ${epsilon}`);
  };
  const check = async (label, fn) => {
    try {const detail = await fn(); results.push({case:version+' · '+label,ok:true,...(detail===undefined?{}:{detail})});}
    catch (e) {results.push({case:version+' · '+label,ok:false,detail:String(e.message||e)});}
  };
  const button = (label, root=document) => need(all('button', root).find(el=>el.textContent.trim()===label),'Кнопка «'+label+'»');
  const byId = id => need(document.getElementById(id),'Элемент #'+id);
  const tab = name => button(name,q('nav')).click();
  function input(id,value){
    const el=typeof id==='string'?byId(id):id;el.value=String(value);
    if(el.tagName==='SELECT')equal(el.value,String(value),'нет варианта '+value+' в '+el.id);
    el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function option(select,match){ const item=[...select.options].find(match); return need(item, 'Вариант для '+select.id); }
  function chooseText(id,text) {const el=byId(id);input(el,option(el,o=>o.textContent.includes(text)).value);}
  function cell(name,column=1,root=q('main')){
    const row=all('tr',root).find(r=>r.cells[0]?.textContent.trim()===name);
    if(row)return need(row.cells[column],'Колонка '+column);
    return need(all('.comparison-value[data-label]',root).filter(el=>el.dataset.label===name)[column-1],'Строка '+name+', колонка '+column);
  }
  function value(name,column=1,root=q('main')) {return parseFloat(cell(name,column,root).textContent.replace(/[\s\u00a0\u202f]/g,'').replace(',','.'));}
  function savedName(prefix, name) {input(prefix+'-name',name);byId(prefix+'-save').click();}
  const snap=JSON.parse(q('#model-data').textContent);
  const pause = ms=>new Promise(r=>setTimeout(r,ms));
  async function importFile(id,obj){
    const el=byId(id),files=new DataTransfer();files.items.add(new File([typeof obj==='string'?obj:JSON.stringify(obj)],'qa.json',{type:'application/json'}));
    el.files=files.files;el.dispatchEvent(new Event('change',{bubbles:true}));
    for(let i=0;i<100&&el.isConnected&&el.value;i++)await pause(15);
  }
  async function download(id){
    let blob;const create=URL.createObjectURL, click=HTMLAnchorElement.prototype.click;
    try {URL.createObjectURL=b=>{blob=b;return create.call(URL,b);};HTMLAnchorElement.prototype.click=()=>{};(typeof id === 'string' ? byId(id) : id).click();}
    finally{URL.createObjectURL=create;HTMLAnchorElement.prototype.click=click;}
    return JSON.parse(await need(blob,'Файл для скачивания').text());
  }
  const kinds=['Оружие','Корпус','Сборки','Радар','Данные'];
  const hulls={
    R2M1:['light','light','medium','medium special'],R2M3:['medium','medium','medium','medium special'],
    R4L1:['light','light','light special'],R6M4:['light','light','light','light','medium special'],
    R2L1:['light','light','light special'],R2H1:['medium','medium','heavy'],
    R2M2:['medium','medium','light','light','medium special'],R2L2:['light','medium','light special'],
    R2H2:['medium','medium','medium special'],R4H3:['heavy','light','light','medium special']
  };
  const forbiddenWeapon = ['Залпов в магазине','Залпов за выход'];
  const forbidRows=(labels,root=q('main'))=>{ const visible=all('tbody tr',root).filter(row=>!row.closest('details')).map(row=>row.cells[0]?.textContent.trim());for(const label of labels)equal(visible.includes(label),false,'скрытый показатель '+label);};
  function checkAudit(){
    const detail=need(all('details').find(el=>/Свери|Сверк/i.test(q('summary',el)?.textContent||'') && q('table',el)),'Сверка с входами');
    const tables=all('table',detail);need(tables.length,'Таблица входов');
    for(const t of tables){const cols=all('thead th',t).map(n=>n.textContent.trim());need(cols.includes('Куда ввести'),'В сверке обнаружена посторонняя таблица '+JSON.stringify(cols));}
    need(q('a[href*="docs.google.com"][href*="range="]',detail),'Ссылка на ячейку');equal(all('pre,code',detail).length,0,'скрытые формулы или показатели');
  }
  if(phase==='navigation'){
    if(['1.3.5','1.3.6','1.3.7','1.3.8','1.4.0','1.4.1','1.5.0'].includes(version))await check('Показатели оружия и корпуса выровнены по левому краю с заголовками',()=>{
      for(const name of ['Оружие','Корпус']){
        tab(name);byId('pin-component').click();
        for(const cell of all('th,td',q('.component-comparison')))equal(getComputedStyle(cell).textAlign,'left','ячейка '+cell.textContent);
        button('Убрать',q('.component-comparison')).click();
      }
    });
    await check('Пять вкладок без отдельных Dragon и подбора',()=>equal(all('nav button').map(e=>e.textContent.trim()),kinds,'структура'));
    await check('Автономный HTML открывает все разделы без сетевых ресурсов',()=>{
      equal(snap.version,'2.3.0','версия данных');equal(document.documentElement.lang,'ru','язык');equal(all('script[src],link[rel=stylesheet][href^="http"],iframe[src]').length,0,'внешние ресурсы');
      for(const k of kinds){tab(k);need(q('main h1'),k);equal(/Не удалось показать раздел|Расчёт недоступен/.test(q('main').textContent),false,k);}
    });
  }
  if(phase==='navigation'){
    await check('В новом гараже ровно 5 оружий, 6 корпусов и 3 бота из листа сборки',()=>{
      tab('Оружие'); equal(byId('weapon-build-select').options.length,5,'оружие');
      tab('Корпус'); equal(byId('bot-build-select').options.length,6,'корпуса');
      tab('Сборки'); equal(byId('full-select').options.length,3,'боты');
      for(const [id,mounts] of Object.entries({
        mite:{left:'mangler-uuao',right:'mangler-uuao'},
        nelly:{upperLeft:'tormentor-uuao',upperRight:'tormentor-uuao',lowerLeft:'tormentor-aaoo',lowerRight:'tormentor-aaoo'},
        tirpitz:{left:'hammer-uuao',right:'hammer-uuao',top:'inquisitor-zouu'}
      })){
        input('full-select','full-ru-'+id);byId('full-load').click();
        equal(byId('full-chassis').value,'u-ru-'+id,id+' корпус');
        for(const el of all('select[data-mount]'))equal(el.value,mounts[el.dataset.mount]?'u-ru-'+mounts[el.dataset.mount]:'',id+' '+el.dataset.mount);
      }
    });
  }
  if(phase==='weapon'){
    tab('Оружие');
    await check('Код модулей следует порядку слотов в текущей и закреплённой сборках',()=>{
      const modules=column=>cell('Модули',column,q('.component-comparison'));
      input('weapon-build-select','u-ru-hammer-uuao');byId('weapon-build-load').click();
      equal(modules(1).textContent,'УУАО','Молот');
      byId('pin-component').click();
      input('weapon-build-select','u-ru-tormentor-aaoo');byId('weapon-build-load').click();
      equal(modules(1).textContent,'ААОО','Мучитель');
      equal(modules(2).textContent,'УУАО','закреплённый Молот');
      input('m-weapon-1','');
      equal(modules(1).textContent,'А—ОО','пустой второй слот');
      equal(modules(2).textContent,'УУАО','закреплённый Молот после правки');
      button('Убрать',q('.component-comparison')).click();
    });
    await check('Строка Молота на эталоне, единицы и скрытые поля',()=>{
      input('entity','GC2');const ref=snap.references['Calculator Weapons'].values[2];for(let i=0;i<4;i++)chooseText('m-weapon-'+i,ref[i+1]);near(value('Урон в сценарии'),ref[9]);near(value('Средний DPS'),ref[5]);near(value('DPS до разряда'),ref[6]);near(value('Урон за выстр.'),ref[13]);forbidRows(forbiddenWeapon);need(cell('Скорострельность').textContent.includes('выстр./с'),'единицы скорострельности');
    });
    await check('Ручная сверка оружия содержит только входы',checkAudit);
    await check('Подбор выполняется из сценария и применяет комплект',()=>{
      const run=button('Подобрать');const scen=need(run.closest('fieldset,section'),'секция подбора');need(scen.textContent.includes('Максимизировать'),'цель в той же секции');run.click();
      const apply=all('button').find(el=>/Применить|^Открыть$/.test(el.textContent.trim()));if(apply)apply.click();need(Number.isFinite(value('Урон в сценарии')),'числовой результат после подбора');
    });
    await check('Оружие в сравнении сохраняет собственный сценарий',()=>{
      input('sc-fire',13);const kept=value('Урон в сценарии');button('В сравнение').click();input('sc-fire',2);near(value('Урон в сценарии',2),kept);need(value('Урон в сценарии')!==kept,'текущая сборка обновилась');input('compare-mode','common');near(value('Урон в сценарии',2),value('Урон в сценарии'));input('compare-mode','saved');near(value('Урон в сценарии',2),kept);input('sc-fire',30);
    });
    await check('Максимизировать применяет лучшую комбинацию, пустой DPS даёт прочерк',()=>{
      input('entity','GC2');input('opt-objective','average');byId('opt-search').click();const tbl=all('table').find(t=>t.caption?.textContent==='Варианты подбора');const optTable=need(tbl,'таблица подбора'),sortedColumn=[...optTable.tHead.rows[0].cells].findIndex(x=>/Средний DPS/.test(x.textContent)),first=[...optTable.tBodies[0].rows].find(r=>r.querySelector('button'));const n=parseFloat((first.cells[sortedColumn].querySelector('.comparison-value')||first.cells[sortedColumn]).textContent.replace(/[\s\u00a0\u202f]/g,'').replace(',','.'));byId('opt-apply').click();near(value('Средний DPS'),n);
      input('entity','GHS2');input('opt-objective','burst');byId('opt-apply').click();equal(cell('DPS до разряда').textContent.trim(),'—','DPS Пилума');need(q('main').textContent.includes('не определён'),'объяснение');
    });
  }
  if(phase==='hull'){
    tab('Корпус');
    await check('Порядок и значения характеристик корпуса совпадают с листом',()=>{
      const ref=snap.references['Calculator BOT'].values;
      const model=snap.sheets.BOT_Catalog.rows.find(r=>r.includes(ref[2][0]));
      input('entity',model[0]);
      for(const [scope,start] of [['tower',3],['legs',9],['core',15]]){
        const ids=all('select[id^="m-'+scope+'-"]').map(n=>n.id);
        for(const [i,id] of ids.entries()){
          const label=ref[start+i]?.[2];
          if(label)chooseText(id,label);else input(id,'');
        }
      }
      near(value('Средняя прочность'),ref[6][6]);near(value('Только против БОПС'),ref[4][6]);near(value('Только против БКС'),ref[5][6]);
      const labels=['Средняя прочность','Только против БОПС','Только против БКС','Защита от БОПС','Защита от БКС','Броня башни','Броня ядра','Скорость хода','Скорость спринта','Перезарядка спринта','Длительность спринта','Дистанция спринта','Радар','Открытость радару'];
      const rows=all('tr').filter(el=>!el.closest('details')).map(el=>el.cells[0]?.textContent.trim()).filter(n=>labels.includes(n));equal(rows,labels,'порядок');
      forbidRows(['Средняя скорость хода и спринта','Сигнатура']);
    });
    await check('Сверка корпуса содержит только входы',checkAudit);
    for(const [id,title,absent] of [['R4L1','Ускорение прыжка','Скорость спринта'],['R2M2','Скорость полёта','Ускорение прыжка']]){
      await check('Применимые характеристики корпуса '+id,()=>{input('entity',id);need(Number.isFinite(value(title)),title);forbidRows([absent]);});
    }
  }
  if(phase==='components'){
    await check('Сохранённые модули оружия загружаются с именем и сценарием',()=>{
      tab('Оружие');input('weapon-build-select','u-ru-hammer-uuao');byId('weapon-build-load').click();for(let i=0;i<4;i++)input('m-weapon-'+i,'Damage');input('sc-fire',13);savedName('weapon-build','QA Молот');
      input('entity','GH1');chooseText('weapon-build-select','QA Молот');byId('weapon-build-load').click();equal(byId('entity').value,'GC2','Молот');equal(byId('sc-fire').value,'13','время');equal(all('select[id^="m-weapon-"]').map(el=>el.value),['Damage','Damage','Damage','Damage'],'4 модуля');
    });
    await check('Именованный корпус Атласа сохраняет модули и допускает закрепление',()=>{
      tab('Корпус');input('entity','R2H2');const mod=byId('m-tower-0');const picked=option(mod,o=>Boolean(o.value)).value;input(mod,picked);savedName('bot-build','QA Атлас');
      input('entity','R2L1');chooseText('bot-build-select','QA Атлас');byId('bot-build-load').click();equal(byId('entity').value,'R2H2','Атлас');equal(byId('m-tower-0').value,picked,'модуль');
      const ehp=value('Средняя прочность');byId('pin-component').click();input('m-tower-0','');near(value('Средняя прочность',2),ehp);
    });
    await check('Невалидное время не сохраняет и не фиксирует старый ввод',()=>{
      tab('Оружие');input('sc-fire',-1);equal(byId('weapon-build-save').disabled,true,'сохранение заблокировано');equal(byId('pin-component').disabled,true,'сравнение заблокировано');equal(byId('opt-search').disabled,true,'подбор заблокирован');input('sc-fire',13);
    });
  }
  if(phase==='garage'){
    tab('Сборки');
    const bases=snap.sheets.Weapons.rows.filter(row=>row[3]===3);
    const slotsOf=id=>id==='R6M4'||id==='R2M2'?['upperLeft','upperRight','lowerLeft','lowerRight','back']:id==='R4H3'?['top','left','right','back']:id==='R2L2'?['left','top','back']:id==='R2H1'?['left','right','top']:['R4L1','R2L1','R2H2'].includes(id)?['left','right','back']:['left','right','top','back'];
    for(const [id,classes] of Object.entries(hulls)){
      await check('Оружейные точки и калибры '+id,()=>{
        input('full-chassis','base-'+id);const mounts=all('select[data-mount]').filter(el=>!(id==='R2H2'&&el.dataset.mount==='top'));const requiredSlots=slotsOf(id);
        equal(mounts.map(n=>n.dataset.mount).sort(),[...requiredSlots].sort(),'набор точек');
        requiredSlots.forEach((slot,i)=>{const el=byId('full-weapon-'+slot);const actual=[...el.options].map(x=>x.value).filter(x=>x.startsWith('base-')).sort();
          const expected=bases.filter(row=>row[4]===classes[i] && row[0]!=='DRAGON').map(row=>'base-'+row[0]).sort();equal(actual,expected,slot+' · '+classes[i]);});
        equal(Boolean(q('#full-weapon-top')&&[...q('#full-weapon-top').options].some(o=>o.value==='base-DRAGON')),id==='R2H2','Dragon только на Atlas');
      });
    }
    await check('Корпус и оснащение доступны без ухода со вкладки сборки',()=>{
      chooseText('full-chassis','QA Атлас');chooseText('full-weapon-left','QA Молот');
      for(const key of ['chassis','left','right','back','top'])need(byId('inline-'+key).querySelector('summary'),'раскладной блок '+key);
      checkAudit();
    });
  }
  const metricValue=(key,col=1)=>{
    if(['1.3.8','1.4.0','1.4.1','1.5.0'].includes(version)&&q('#full-compare')){
      const pairs={windowDamage:'pointWindowDamage',windowDps:'pointWindowDps',burstDamage:'pointBurstDamage',burst:'pointBurst',average:'pointAverage'};
      if(Object.hasOwn(pairs,key)){
        if(q('#full-damage-total')){if(q('#full-damage-total').getAttribute('aria-pressed')!=='true')q('#full-damage-total').click();}
        else key=pairs[key];
      }else if(Object.values(pairs).includes(key)&&q('#full-damage-point')?.getAttribute('aria-pressed')==='false')q('#full-damage-point').click();
    }
    const sub=all('.comparison-value[data-stat="'+key+'"]',q('#calc-results'))[col-1];
    if(sub)return parseFloat(sub.textContent.replace(/[\s\u00a0\u202f]/g,'').replace(',','.'));
    const r=need(q('main tr[data-metric="'+key+'"]'),'Строка '+key);return parseFloat(need(r.cells[col],key+' колонка '+col).textContent.replace(/[\s\u00a0\u202f]/g,'').replace(',','.'));
  };
  const openInline=key=>{const panel=byId('inline-'+key);if(!panel.open)panel.querySelector('summary').click();return panel;};
  const dragonRef=snap.references['Calculator Dragon'].values;
  const laserMods=dragonRef[2].slice(1,5).map(label=>snap.sheets.Module_Catalog.rows.find(r=>r[3]===label)?.[1]||'');
  const scenarioForm=()=>Object.fromEntries(['cover','fire','preheat','armor','distance'].map((key,i)=>[key,dragonRef[0][i*2+1]*(key==='armor'?100:1)]));
  if(phase==='newLaser'){
    await check('Оружие Dragon повторяет все три точечных значения строки Weapons при 0 м',()=>{
      tab('Оружие');input('entity','DRAGON');input('laser-timeline','weapons');input('sc-cover',99);input('sc-fire',30);input('sc-distance',0);
      for(let i=0;i<4;i++)input('m-weapon-'+i,laserMods[i]);
      const wr=snap.references['Calculator Weapons'].values.find(row=>row[0]==='Дракон'&&row.slice(1,5).join('|')===dragonRef[2].slice(1,5).join('|'));
      need(wr,'эталонный Dragon');for(const [k,c] of [['windowDamage',9],['average',5],['burst',6],['pointAverage',23],['pointBurst',24],['pointWindowDamage',25]])near(metricValue(k),wr[c]);
    });
    await check('Нестандартные модули Dragon адресуются в пустую строку-шаблон Google Sheets',()=>{
      input('m-weapon-0','Durability');const detail=all('main details').find(x=>/Сверить/.test(q('summary',x)?.textContent||''));
      const rows=snap.references['Calculator Weapons'].values,fr=snap.references['Calculator Weapons'].formulas;
      const template=fr.findIndex((r,i)=>i>=2 && !(rows[i]||[]).slice(0,5).some(Boolean) && r.slice(5,11).some(x=>typeof x==='string'&&x[0]==='='))+1;
      need(template>0,'есть строка с формулами');const urls=all('a',detail).map(a=>decodeURIComponent(a.hash));need(urls.some(x=>x.endsWith('range=A'+template)),'адрес A'+template);input('m-weapon-0',laserMods[0]);
    });
    await check('Отдельный Dragon при дистанции 300 м: явная пометка в ручной сверке',()=>{
      input('sc-distance',300);const detail=all('main details').find(x=>/Сверить/.test(q('summary',x)?.textContent||''));need(detail,'сверка');need(/0\s*м|нулев|ближн/.test(detail.textContent),'дальность для сравнения с Weapons');
    });
    await check('Режим Atlas воспроизводит строки J3/N3/R3 и создаёт лазерный пресет',()=>{
      input('laser-timeline','dragon');for(const [key,n] of Object.entries(scenarioForm()))input('sc-'+key,n);
      for(const [k,c] of [['windowDamage',9],['average',5],['burst',6],['pointAverage',11],['pointBurst',12],['pointWindowDamage',13]])near(metricValue(k),dragonRef[2][c]);
      near(metricValue('da'),dragonRef[2][17]*100);
      const distance=byId('sc-distance');distance.value='1000';distance.dispatchEvent(new Event('input',{bubbles:true}));near(metricValue('windowDamage'),0);equal(document.getElementById('sc-distance')===distance,true,'числовой ввод остаётся на месте');input('sc-distance',scenarioForm().distance);
      savedName('weapon-build','QA Луч 12');
    });
    await check('При выборе пресета Dragon в гараже параметры сценария остаются прежними',()=>{
      tab('Сборки');chooseText('full-chassis','QA Атлас');
      const requested={cover:44,fire:8,preheat:2.5,distance:250,armor:41};
      for(const [key,n] of Object.entries(requested))input('full-scenario-'+key,n);
      chooseText('full-weapon-top','QA Луч 12');for(const [key,n] of Object.entries(requested))near(byId('full-scenario-'+key).valueAsNumber,n);
      openInline('top');equal(all('#inline-top select[id*="-mod-"]').map(el=>el.value),laserMods,'загружены четыре модуля луча');
    });
    await check('Atlas: физический урон в момент попаданий + два тепловых канала; точечный — один',()=>{
      for(const [key,n] of Object.entries(scenarioForm()))input('full-scenario-'+key,n);
      input('full-weapon-left','u-ru-hammer-uuao');input('full-weapon-right','');input('full-weapon-back','');
      near(metricValue('windowDamage'),dragonRef[2][9]+dragonRef[4][9]);near(metricValue('pointWindowDamage'),dragonRef[2][13]+dragonRef[4][9]);
      near(metricValue('average'),dragonRef[2][5]+dragonRef[4][5]);near(metricValue('pointAverage'),dragonRef[2][11]+dragonRef[4][5]);
      near(metricValue('da'),dragonRef[2][17]*100);const one=metricValue('windowDamage');
      input('full-weapon-right','u-ru-hammer-uuao');near(metricValue('windowDamage'),one+dragonRef[4][9]);
      const both=metricValue('windowDamage');input('full-weapon-back','base-GCS2');near(metricValue('windowDamage'),both);
      near(metricValue('thermalArmor'),dragonRef[2][13]);near(metricValue('thermalCore'),dragonRef[2][13]);
    });
    await check('На 1000 м без тепла действует броня цели',()=>{
      input('full-scenario-distance',1000);near(metricValue('thermalArmor'),0);near(metricValue('thermalCore'),0);near(metricValue('da'),0);near(metricValue('windowDamage'),metricValue('pointWindowDamage'));
      const before=metricValue('windowDamage');need(before>0,'есть физический урон');input('full-scenario-armor',50);near(metricValue('windowDamage'),before*.5/(1-dragonRef[0][7]),.03);
      input('full-scenario-distance',300);input('full-scenario-armor',33);
    });
  }
  if(phase==='inlineEdit'){
    tab('Сборки');
    await check('Вложенный редактор орудия меняет модуль и сохраняет именованный компонент',()=>{
      openInline('left');input('inline-left-mod-0','AmmoCapacity');openInline('left');equal(byId('inline-left-mod-0').value,'AmmoCapacity','новое значение после перерисовки');
      input('inline-left-name','QA Молот из гаража');byId('inline-left-save').click();need(q('#full-chassis'),'остались в гараже');
      chooseText('full-weapon-right','QA Молот из гаража');openInline('right');equal(byId('inline-right-mod-0').value,'AmmoCapacity','второй слот получает сохранённый компонент');
    });
    await check('Из гаража сохранены корпус и отдельный Dragon, правки применяются симметрично',()=>{
      openInline('chassis');const first=byId('inline-chassis-core-0');const pick=option(first,o=>Boolean(o.value) && o.value!==first.value).value;input(first,pick);
      openInline('chassis');input('inline-chassis-name','QA Корпус в гараже');byId('inline-chassis-save').click();
      openInline('top');input('inline-top-mod-2','LaserPower');openInline('top');input('inline-top-name','QA Луч из гаража');byId('inline-top-save').click();
      chooseText('full-weapon-top','QA Луч из гаража');openInline('top');equal(byId('inline-top-mod-2').value,'LaserPower','лазерные модули в пресете');
      tab('Оружие');chooseText('weapon-build-select','QA Луч из гаража');byId('weapon-build-load').click();equal(byId('entity').value,'DRAGON','лазерная модель');equal(byId('m-weapon-2').value,'LaserPower','загрузка с противоположной стороны');tab('Сборки');
    });
    await check('Сохранение полного бота, общие и индивидуальные условия и сверка входов',()=>{
      savedName('full','QA Atlas 12');const damage=metricValue('windowDamage');byId('full-pin').click();input('full-scenario-fire',1);near(metricValue('windowDamage',2),damage);input('full-compare-mode','common');near(metricValue('windowDamage',2),metricValue('windowDamage'));input('full-compare-mode','saved');near(metricValue('windowDamage',2),damage);
      chooseText('full-select','QA Atlas 12');byId('full-load').click();near(metricValue('windowDamage'),damage);checkAudit();
    });
    if(linked)await check('Привязанная вкладка принимает весь гараж, включая вложенные модули Атласа',async()=>{
      await remote.transfer('export');const rows=remote.rows();need(rows.some(r=>r.includes('QA Atlas 12')),'имя полного Атласа на листе');
      need(rows.some(r=>r.includes('QA Молот из гаража')),'отдельная именованная сборка оружия на том же листе');
      sessionStorage.setItem('qa-garage-atlas-damage',String(metricValue('windowDamage')));
    });else await check('Самодостаточный JSON целого бота готов к загрузке в чистый профиль',async()=>{
      const pack=await download('full-export');const save=need(pack.builds.find(x=>x.name==='QA Atlas 12'),'целый бот в JSON');
      equal(save.build.weapons.right.mods[0],'AmmoCapacity','модули правого орудия');equal(save.build.chassis.bot,'R2H2','Атлас');
      sessionStorage.setItem('v12-qa-transfer',JSON.stringify(pack));
    });
  }
  if(phase==='reload'){
    await check('После повторного открытия восстанавливаются корпус, лазер Dragon и модули обоих стволов',()=>{
      tab('Сборки');chooseText('full-select','QA Atlas 12');byId('full-load').click();for(const key of ['left','right']){openInline(key);equal(byId('inline-'+key+'-mod-0').value,'AmmoCapacity','модуль '+key);}
      openInline('top');equal(byId('inline-top-mod-2').value,'LaserPower','модуль луча');
      tab('Оружие');chooseText('weapon-build-select','QA Молот из гаража');byId('weapon-build-load').click();equal(byId('m-weapon-0').value,'AmmoCapacity','модули на вкладке оружия');
    });
  }
  if(phase==='freshDevice'){
    if(linked)await check('В новом профиле общая вкладка восстанавливает Атлас и отдельные компоненты; повторный импорт не дублирует записи',async()=>{
      tab('Данные');await remote.transfer('import');tab('Сборки');chooseText('full-select','QA Atlas 12');byId('full-load').click();
      openInline('right');equal(byId('inline-right-mod-0').value,'AmmoCapacity','правый ствол');openInline('top');equal(byId('inline-top-mod-2').value,'LaserPower','верхний луч');
      near(metricValue('windowDamage'),Number(sessionStorage.getItem('qa-garage-atlas-damage')));
      const previous=remote.saved();await remote.transfer('import');equal(remote.saved(),previous,'повторный импорт');
      tab('Оружие');chooseText('weapon-build-select','QA Молот из гаража');byId('weapon-build-load').click();equal(byId('m-weapon-0').value,'AmmoCapacity','компонент восстановлен');
    });else await check('Импорт в профиль без исходных компонентов сохраняет результат и все модули',async()=>{
      tab('Сборки');const pack=JSON.parse(sessionStorage.getItem('v12-qa-transfer'));await importFile('full-import',pack);chooseText('full-select','QA Atlas 12');byId('full-load').click();openInline('right');equal(byId('inline-right-mod-0').value,'AmmoCapacity','встроенная копия');openInline('top');equal(byId('inline-top-mod-2').value,'LaserPower','встроенный луч');
      const n=byId('full-select').options.length;await importFile('full-import',pack);equal(byId('full-select').options.length,n,'повтор');const bad=JSON.parse(JSON.stringify(pack.builds[0]));bad.id='full-invalid';bad.build.weapons.left.weapon='GCS3';await importFile('full-import',{...pack,builds:[{...pack.builds[0],id:'full-valid-test'},bad]});equal(byId('full-select').options.length,n,'отказ всего файла');
    });
  }
  function checkNoLegacyBlock(){
    equal(all('#full-legacy-select,#full-legacy-mount').length,0,'старые поля удалены');
    equal(all('main summary,main button').filter(el=>/Загрузить комплект Dragon из версии 1\.0|Применить комплект/.test(el.textContent)).length,0,'заголовок и кнопка старого блока удалены');
    need(byId('full-weapon-top'),'обычный выбор верхнего лазера доступен');
  }
  if(phase==='migration'){
    if(!linked)await check('Импорт настоящей структуры 1.1 с legacy laserMods и комплектом Dragon',async()=>{
      const legacyLaser={id:'u-legacy-dragon',name:'QA старый Dragon',build:{type:'dragon',bot:'R2H1',weapon:'GC2',mods:['Damage'],laserMods:['LaserPower','LaserCooling'],botMods:{tower:[],legs:[],core:[]},scenario:{cover:10,fire:4,preheat:1,armor:.2,distance:100}}};
      const legacyFull={id:'full-legacy-atlas',name:'QA 1.1 Атлас',build:{chassis:{bot:'R2H1',botMods:{tower:[],legs:[],core:[]}},weapons:{left:{weapon:'GC2',mods:['Damage']}},laserMods:['LaserPower','LaserCooling'],scenario:{cover:44,fire:7,preheat:2,armor:.5,distance:100}}};
      tab('Данные');await importFile('import-builds',{kind:'bot-builds',schema:1,builds:[legacyLaser]});tab('Сборки');await importFile('full-import',{kind:'bot-full-builds',schema:1,builds:[legacyFull]});chooseText('full-select',legacyFull.name);byId('full-load').click();
      openInline('top');equal([byId('inline-top-mod-0').value,byId('inline-top-mod-1').value],legacyFull.build.laserMods,'перенос старого laserMods');
      openInline('left');equal(byId('inline-left-mod-0').value,'Damage','обычный ствол сохранён');near(byId('full-scenario-cover').valueAsNumber,44);near(byId('full-scenario-fire').valueAsNumber,7);need(Number.isFinite(metricValue('pointWindowDamage')),'результат после переноса');
      checkNoLegacyBlock();near(byId('full-scenario-preheat').valueAsNumber,2);near(byId('full-scenario-distance').valueAsNumber,100);near(byId('full-scenario-armor').valueAsNumber,50);
      tab('Данные');const oldPack=await download(button('Экспорт компонентов JSON'));const mixed=need(oldPack.builds.find(x=>x.id===legacyLaser.id),'общий экспорт старого комплекта');
      equal(mixed.build.type,'dragon','тип');equal(mixed.build.weapon,legacyLaser.build.weapon,'оружие');equal(mixed.build.laserMods.filter(Boolean),legacyLaser.build.laserMods,'лазер');
      const oldEntries=[['bot-renderer.2.2.full-builds.v1',legacyFull,'full-local-legacy','QA локальный Атлас'],['bot-renderer.2.2.builds.v1',legacyLaser,'u-local-legacy','QA локальный Dragon']];
      for(const [key,fixture,id,name] of oldEntries){const pack={schema:1,kind:id.startsWith('full-')?'bot-full-builds':'bot-builds',builds:[{...fixture,id,name}]};localStorage.setItem(key,JSON.stringify(pack));}
    });
  }
  if(phase==='migration'){
    await check('Готовим старый гараж и снимок, где у тяжёлых корпусов прежние коды',()=>{
      const reverse=id=>({'R2H1':'R2H2','R2H2':'R2H1'})[id] || id;
      for(const [suffix,full] of [['builds',false],['full-builds',true]]){
        const prefix='bot-renderer.2.3.'+suffix+'.garage-';
        const pack=JSON.parse(localStorage.getItem(prefix+'2'));
        equal(pack.schema,2,'новое сохранение имеет свой номер схемы');
        for(const entry of pack.builds){
          const b=entry.build,part=full?b.chassis:(b.type==='bot'?b:null);
          if(!part)continue;
          if(part.sourceId==='base-'+part.bot)part.sourceId='base-'+reverse(part.bot);
          part.bot=reverse(part.bot);
        }
        const scenario={cover:10,fire:1,preheat:2,distance:0,armor:.33};
        for(const [oldId,label] of [['R2H1','Atlas'],['R2H2','Tirpitz']]){
          const chassis={bot:oldId,botMods:{tower:[],legs:[],core:[]}};
          const build=full?{chassis:{...chassis,sourceId:'base-'+oldId},weapons:label==='Tirpitz'?{top:{weapon:'GCS3',mods:[],sourceId:'base-GCS3'}}:{},laserMods:label==='Atlas'?['LaserPower']:[],scenario}:{type:'bot',...chassis,scenario};
          pack.builds.push({id:(full?'full':'u')+'-old-id-'+label,name:'QA прежний '+label,build});
        }
        localStorage.setItem('bot-renderer.2.2.'+suffix+'.garage-1',JSON.stringify({...pack,schema:1}));
        localStorage.removeItem(prefix+'2');
      }
      const cached=JSON.parse(JSON.stringify(snap));
      for(const name of ['BOT_Catalog','BOT'])for(const row of cached.sheets[name].rows)row[0]=reverse(row[0]);
      localStorage.setItem('bot-renderer.2.3.snapshot.v2',JSON.stringify(cached));
    });
  }
  if(phase==='migrationBoot'){
    await check('Старое хранилище восстанавливает Атлас и Тирпиц, их крепления и компоненты',async()=>{
      for(const [id,label] of [['R2H2','Atlas'],['R2H1','Tirpitz']]){
        tab('Корпус');input('bot-build-select','u-old-id-'+label);byId('bot-build-load').click();
        equal(byId('entity').value,id,'прежний корпус '+label);
        tab('Сборки');input('full-select','full-old-id-'+label);byId('full-load').click();
        equal(byId('full-chassis').value,'base-'+id,'прежняя базовая привязка '+label);
        equal(byId('full-weapon-top').value,label==='Tirpitz'?'base-GCS3':'embedded','верхнее крепление '+label);
        if(label==='Atlas'){
          openInline('top');equal(byId('inline-top-mod-0').value,'LaserPower','сохранён лазерный модуль');
        }
      }
      tab('Данные');need(q('main').textContent.includes('Встроенный снимок'),'старый кеш отклонён');
      if(linked){
        await remote.transfer('export');await remote.transfer('import');tab('Корпус');input('bot-build-select','u-old-id-Atlas');byId('bot-build-load').click();
        equal(byId('entity').value,'R2H2','повторный обмен с новой схемой сохраняет ID Атласа');
        return;
      }
      const pack=await download(button('Экспорт компонентов JSON'));
      equal(pack.schema,2,'маркировка нового экспорта');
      const count=pack.builds.length;
      await importFile('import-builds',pack);
      const again=await download(button('Экспорт компонентов JSON'));
      equal(again.builds.length,count,'повторный импорт новых ключей');
      equal(again.builds.find(x=>x.id==='u-old-id-Atlas').build.bot,'R2H2','исключена повторная подмена ID');
    });

    await check('Записи старого выпуска автоматически не появляются в новом гараже',async()=>{
      tab('Сборки');need(!Array.from(byId('full-select').options).some(o=>o.value==='full-local-legacy'),'старый бот не появляется');
      tab('Данные');
      if(linked){need(!remote.saved().components.some(x=>x.id==='u-local-legacy'),'старый компонент не появляется');return;}
      const pack=await download(button('Экспорт компонентов JSON'));
      need(!pack.builds.some(x=>x.id==='u-local-legacy'),'старый компонент не появляется');
      need(pack.builds.some(x=>x.id==='u-legacy-dragon'),'явно импортированный файл сохранился');
    });
  }
  if(phase==='gamedata'){
    await check('Старый снимок без новых колонок отклоняется без потери сборок',async()=>{
      tab('Данные');const old=JSON.parse(JSON.stringify(snap));old.references['Calculator Weapons'].values[1]=old.references['Calculator Weapons'].values[1].slice(0,23);old.references['Calculator Dragon'].values[1]=['Лазер T3','Слот 1','Слот 2','Слот 3','Слот 4','Мощность','Мощн. на дистанции'];await importFile('import-snapshot',old);need(q('main').textContent.includes('Импорт отклонён'),'явное сообщение');tab('Сборки');chooseText('full-select','QA Atlas 12');byId('full-load').click();need(metricValue('windowDamage')>0,'данные сохранены');
    });
    await check('Встроенная проверка обновлённой таблицы не обнаружила расхождений',()=>{tab('Данные');button('Проверить снимок').click();const m=/Проверено (\d+) показателей · расхождений (\d+)/.exec(q('main').textContent);need(m,'сводка');equal(+m[2],0,'расхождения');return {checked:+m[1]};});
    await check('Радар доступен и показывает только ручные входы',()=>{tab('Радар');input('radar-mode','radar');checkAudit();});
  }
  // Read only observable editor state. The reference is the same editor before
  // pinning, so even a changed module, audit link, input value or result fails.
  const comparisonRoot=type=>type==='full'?byId('full-compare'):q('.component-comparison');
  const storageKey=type=>'bot-renderer.2.3.'+(type==='full'?'full-builds':'builds')+'.garage-2';
  const baseId=type=>type==='full'?'full':type+'-build';
  const liveResult=type=>metricValue(type==='bot'?'ehp':'windowDamage');
  function editorRecord(type){
    const select=type==='full'?'#full-chassis,select[data-mount],#config input[type="number"],select[id^="inline-"],input[id^="inline-"]':
      '#entity,select[id^="m-"],input[id^="sc-"],#laser-timeline';
    const prefix=baseId(type);
    const audit=all('main details').find(el=>/Сверить/.test(q('summary',el)?.textContent||''));
    return {
      name:byId(prefix+'-name').value,selected:byId(prefix+'-select').value,
      fields:all(select).map(el=>[el.id,el.value]),
      panels:type==='full'?all('details[id^="inline-"]').map(el=>[el.id,el.open]):[],
      audit:all('tbody tr',audit).map(el=>[q('a',el).href,el.cells[1].textContent]),
      result:liveResult(type)
    };
  }
  function pinned(type){
    return all('thead th',comparisonRoot(type)).slice(2);
  }
  function headerButtons(type){
    const root=comparisonRoot(type);
    equal(all('thead th',root).slice(0,2).flatMap(el=>all('button',el)).length,0,'без действий в текущем столбце');
    for(const [i,el] of pinned(type).entries()){
      const swap=byId(type+'-make-current-'+(type==='full'?i+1:i));
      need(swap.closest('th')===el,'соответствие заголовка и кнопки');
      equal(all('button',el).map(b=>b.textContent.trim()),['Сделать текущей','Убрать'],'обе операции у столбца');
    }
  }
  function swap(type,index){byId(type+'-make-current-'+(type==='full'?index+1:index)).click();}
  function pin(type){byId(type==='full'?'full-pin':'pin-component').click();}
  function fullLimit(type){
    const name=baseId(type)+'-name', l2='Второй · '+type,l3='Третий · '+type,live='Редактирую · '+type;
    input(name,l2);pin(type);
    input(name,l3);pin(type);
    input(name,live);pin(type);
    headerButtons(type);equal(pinned(type).length,3,'лимит три');
    const before=pinned(type).map(el=>el.textContent);
    swap(type,1);equal(byId(name).value,l2,'выбран средний закреплённый');equal(pinned(type)[0].textContent,before[0],'слева без изменений');equal(pinned(type)[2].textContent,before[2],'справа без изменений');need(pinned(type)[1].textContent.includes(live),'прежняя текущая на месте выбранной');
    swap(type,2);equal(byId(name).value,l3,'выбран последний');need(pinned(type)[2].textContent.includes(l2),'бывший второй занял место третьего');
    button('Убрать',pinned(type)[1]).click();equal(pinned(type).length,2,'средний снят');headerButtons(type);
    swap(type,1);equal(byId(name).value,l2,'обмен после изменения индексов');
  }
  function firstMod(id){const el=byId(id);input(el,option(el,o=>Boolean(o.value)&&o.value!==el.value).value);}
  function setScenario(prefix,vars){for(const [k,v] of Object.entries(vars))input(prefix+k,v);}
  if(['swapWeapon','swapBody','swapFull'].includes(phase)){
    const type={swapWeapon:'weapon',swapBody:'bot',swapFull:'full'}[phase];
    const label={weapon:'Оружие',bot:'Корпус',full:'Сборки'}[type];
    tab(label);const prefix=baseId(type),filter=type==='weapon'?'compare-mode':'full-compare-mode';
    let a,b,raw;
    await check(label+' · два сохранённых варианта имеют различные редактируемые данные',async()=>{
      if(type==='weapon'){
        input('entity','GC2');input('m-weapon-0','Damage');setScenario('sc-',{cover:23.5,fire:11.75});
      }else if(type==='bot'){
        input('entity','R2H2');firstMod('m-tower-0');firstMod('m-core-0');
      }else{
        input('full-chassis','base-R2H2');input('full-weapon-left','base-GC2');input('full-weapon-right','base-GR2');
        openInline('chassis');firstMod('inline-chassis-core-0');openInline('left');input('inline-left-mod-0','Damage');openInline('top');input('inline-top-mod-2','LaserCooling');
        setScenario('full-scenario-',{cover:19.25,fire:12.75,preheat:2.5,distance:287.5,armor:31.25});
      }
      savedName(prefix,'QA A · '+label);
      if(type==='full'){openInline('top');input('inline-top-name','Черновик верхнего Dragon');openInline('left');input('inline-left-name','Не сохранённый левый ствол');await pause(30);}
      a=editorRecord(type);pin(type);
      if(type==='weapon'){
        input('entity','DRAGON');input('laser-timeline','dragon');input('m-weapon-0',laserMods[0]);input('m-weapon-2','LaserCooling');setScenario('sc-',{cover:41.25,fire:6.25,preheat:1.75,armor:28.5,distance:350.75});
      }else if(type==='bot'){
        input('entity','R4L1');firstMod('m-legs-0');
      }else{
        input('full-chassis','base-R4L1');input('full-weapon-left','base-GC1');openInline('left');input('inline-left-mod-0','Damage');
        setScenario('full-scenario-',{cover:42.25,fire:7.25});
      }
      savedName(prefix,'QA B · '+label);
      if(type==='full'){openInline('left');input('inline-left-name','Черновик лёгкого оружия');await pause(30);}
      b=editorRecord(type);raw=localStorage.getItem(storageKey(type));
      need(a.selected!==b.selected && a.result!==b.result,'независимые сохранения и результаты');
      near(metricValue(type==='bot'?'ehp':'windowDamage',2),a.result);
      if(type==='full')equal(all('#full-legacy-select,#full-legacy-mount').length,0,'нет прежних полей ни на обычном шасси, ни при закреплённом Атласе');
      headerButtons(type);
    });
    await check(label+' · двусторонний обмен восстанавливает имя, модули, входы сверки и собственный сценарий',async()=>{
      if(type!=='bot')input(filter,'common');
      swap(type,0);await pause(25);
      equal(editorRecord(type),a,'восстановлена A');if(type!=='bot')equal(byId(filter).value,'common','режим сохранён');
      if(type==='full'){checkNoLegacyBlock();need(byId('inline-top').open,'верхний лазер раскрыт');equal(byId('inline-top-name').value,'Черновик верхнего Dragon','черновик сохранения компонента');}
      equal(localStorage.getItem(storageKey(type)),raw,'A не перезаписана при обмене');
      swap(type,0);await pause(25);equal(editorRecord(type),b,'восстановлена B');
      if(type!=='bot'){input(filter,'saved');near(metricValue('windowDamage',2),a.result);}
      equal(localStorage.getItem(storageKey(type)),raw,'B не перезаписана при обратном обмене');
    });
    const newEquipmentName=type==='bot' && ['1.3.2','1.3.3','1.3.4','1.3.5','1.3.6','1.3.7','1.3.8','1.4.0','1.4.1','1.5.0'].includes(version);
    await check(label+(newEquipmentName?' · изменённые модули сохраняются под новым автоименем':' · явное сохранение после обмена обновляет только выбранную запись'),async()=>{
      swap(type,0);
      if(type==='weapon')input('sc-fire',15.125);
      else if(type==='full')input('full-scenario-fire',14.125);
      else firstMod('m-tower-0');
      equal(localStorage.getItem(storageKey(type)),raw,'правка черновика не записывает данные');
      const modified=editorRecord(type);byId(prefix+'-save').click();
      const prev=JSON.parse(raw).builds,next=JSON.parse(localStorage.getItem(storageKey(type))).builds;
      let editedId=a.selected;
      if(newEquipmentName){
        equal(next.length,prev.length+1,'новая конфигурация получила отдельную запись');
        editedId=next.find(x=>!prev.some(p=>p.id===x.id)).id;
        equal(next.filter(x=>x.id!==editedId),prev,'прежние записи сохранены');
      }else{
        equal(next.length,prev.length,'не создан дубликат');
        equal(next.filter(x=>x.id!==a.selected),prev.filter(x=>x.id!==a.selected),'остальные записи не изменились');
        need(JSON.stringify(next.find(x=>x.id===a.selected))!==JSON.stringify(prev.find(x=>x.id===a.selected)),'обновлена именно A');
      }
      input(prefix+'-select',b.selected);byId(prefix+'-load').click();near(liveResult(type),b.result);
      input(prefix+'-select',editedId);byId(prefix+'-load').click();
      equal(editorRecord(type).fields.filter(x=>!x[0].endsWith('-name')),modified.fields.filter(x=>!x[0].endsWith('-name')),'загружена изменённая A');
      near(liveResult(type),modified.result);
    });
    await check(label+' · при трёх закреплённых вариантах меняются только выбранные колонки',()=>fullLimit(type));
  }
  if(phase.startsWith('mobile')){
    const width=+phase.slice(6);
    await check('Новые поля и таблицы доступны на ширине '+width+' CSS px',()=>{
      tab('Сборки');input('full-chassis','base-R2L2');input('full-weapon-left','shield-ANCILE');
      const shield=byId('full-shield-editor');if(!shield.open)shield.querySelector('summary').click();input('full-shield-mod-0','Heavy_AP');
      need(document.documentElement.scrollWidth<=width+1,'форма щита помещается по ширине');
      tab('Корпус');input('entity','R2L2');const emp=byId('emp-duration').closest('details');if(!emp.open)emp.querySelector('summary').click();input('emp-duration',5.5);
      if(version!=='1.3.0'){
        const sprint=byId('sprint-target').closest('details');if(!sprint.open)sprint.querySelector('summary').click();input('sprint-target',400);
        tab('Оружие');input('entity','GC2');input('opt-objective','windowDamage');byId('opt-search').click();const candidates=byId('opt-options');
        equal(all('button',candidates).filter(b=>b.textContent.trim()==='Применить').length,6,'доступны 6 вариантов');
        const scroll=all('*',candidates).find(n=>n.scrollWidth>n.clientWidth+4 && ['auto','scroll'].includes(getComputedStyle(n).overflowX));need(scroll,'горизонтальная прокрутка внутри таблицы подбора');
        scroll.scrollLeft=80;need(scroll.scrollLeft>0,'таблица подбора прокручивается');
      }
      need(document.documentElement.scrollWidth<=width+1,'узкий документ без общей горизонтальной прокрутки');
    });
    await check('Фактическая ширина экрана '+width+' CSS px',()=>equal(window.innerWidth,width,'ширина'));
    for(const k of kinds){
      await check(k+' помещается по ширине '+width+' px',()=>{
        tab(k);if(k==='Сборки'){chooseText('full-select','QA Atlas 12');byId('full-load').click();for(let i=0;i<3;i++)byId('full-pin').click();for(const key of ['chassis','left','right','back','top'])openInline(key);}
        if(['Оружие','Корпус','Сборки'].includes(k)){
          const t={'Оружие':'weapon','Корпус':'bot','Сборки':'full'}[k];if(t!=='full')pin(t);
          headerButtons(t);const index=pinned(t).length-1,control=byId(t+'-make-current-'+(t==='full'?index+1:index));
          control.scrollIntoView({block:'nearest',inline:'nearest'});control.focus();equal(document.activeElement.id,control.id,'доступ с клавиатуры');const box=control.getBoundingClientRect();need(box.right>0&&box.left<window.innerWidth&&box.height>0,'кнопка видна после прокрутки');swap(t,index);swap(t,index);
        }
        const doc=document.documentElement;need(doc.scrollWidth<=doc.clientWidth+1,`страница ${doc.scrollWidth} при ${doc.clientWidth}`);
        const unlabelled=all('main select, main input').filter(el=>el.type!=='hidden'&&!el.labels.length&&!el.getAttribute('aria-label')&&!el.getAttribute('aria-labelledby'));equal(unlabelled.map(el=>el.id),[],'подписи полей');
        if(k==='Сборки'){
          const target=byId('full-compare');const scroll=[target,...all('*',target)].find(n=>n.scrollWidth>n.clientWidth+4 && ['auto','scroll'].includes(getComputedStyle(n).overflowX));
          need(scroll,'широкое сравнение имеет свою область прокрутки');scroll.scrollLeft=40;need(scroll.scrollLeft>0,'таблица действительно прокручивается');
        }
      });
    }
  }

  if(phase==='deleteComponents'){
    await check('English · deleting an open preset keeps its displayed name and names it in the prompt',()=>{
      tab('Оружие');input('ui-language','en');
      const previous=window.confirm;
      try{
        input('weapon-build-select','u-ru-inquisitor-zouu');byId('weapon-build-load').click();
        const name=byId('weapon-build-name').value;
        equal(byId('weapon-build-delete').textContent,'Delete build','button');
        let prompt='';window.confirm=text=>{prompt=text;return true;};
        byId('weapon-build-delete').click();
        equal(prompt.split('\n')[0],'Delete “'+name+'” from the local garage?','confirmation');
        equal(byId('weapon-build-name').value,name,'open draft name');
      }finally{window.confirm=previous;input('ui-language','ru');}
    });
    for(const [kind,page,preset,metric] of [
      ['weapon','Оружие','u-ru-hammer-uuao','Средний DPS'],
      ['bot','Корпус','u-ru-tirpitz','Средняя прочность']
    ]){
      await check(page+' · отмена, удаление выбранной записи, сравнение и повторное сохранение',()=>{
        const prefix=kind+'-build-',list=()=>byId(prefix+'select');
        tab(page);input(list(),preset);byId(prefix+'load').click();
        byId('pin-component').click();
        const before=value(metric), originalName=byId(prefix+'name').value;
        const ids=[...list().options].map(o=>o.value);
        const other=ids.find(id=>id!==preset);
        input(list(),other);
        const target=list().selectedOptions[0].textContent;
        const confirmBefore=window.confirm;
        const originalCount=list().options.length;
        let asked='';
        try{
          window.confirm=text=>{asked=text;return false;};
          byId(prefix+'delete').click();
          need(asked.includes(target),'подтверждение называет выбранную сборку');
          equal(list().options.length,originalCount,'отмена');
          window.confirm=()=>true;
          byId(prefix+'delete').click();
          equal([...list().options].map(o=>o.value),ids.filter(id=>id!==other),'удалена только выбранная запись');
          equal(byId(prefix+'name').value,originalName,'имя открытого черновика');
          input(list(),preset);byId(prefix+'delete').click();
          near(value(metric),before);near(value(metric,2),before);
          byId(prefix+'save').click();
          need(list().value!==preset && list().selectedOptions[0].textContent===originalName,'повторное сохранение как новая запись');
          while(!list().disabled)byId(prefix+'delete').click();
          need(byId(prefix+'delete').disabled && byId(prefix+'load').disabled,'пустой список');
          near(value(metric),before);
        }finally{window.confirm=confirmBefore;}
      });
    }
  }
  if(phase==='deletedOnReload'){
    await check('После перезагрузки списки пусты, а у Тирпица остались встроенные корпус и вооружение',()=>{
      for(const [page,prefix] of [['Оружие','weapon'],['Корпус','bot']]){
        tab(page);need(byId(prefix+'-build-delete').disabled,'удаление сохраняется');
      }
      tab('Сборки');input('full-select','full-ru-tirpitz');byId('full-load').click();
      equal(byId('full-chassis').value,'embedded','встроенный корпус');
      for(const select of all('select[data-mount]'))equal(select.value,'embedded','встроенное оружие '+select.dataset.mount);
      need(value('Средняя прочность')>0 && value('Средний DPS')>0,'характеристики полного бота');
    });
  }
  const originalId='u-ru-hammer-uuao',twinId='u-qa-second-hammer';
  const erase=(kind,id)=>{
    const previous=window.confirm;window.confirm=()=>true;
    try{input(kind+'-build-select',id);byId(kind+'-build-delete').click();}finally{window.confirm=previous;}
  };
  if(phase==='syncDeleteStart')await check('Две одноимённые сборки · удаление по ID и импорт до экспорта',async()=>{
    sessionStorage.removeItem('qa-virtual-sheets-book');tab('Данные');
    await remote.transfer('export');
    const rows=remote.rows(),twin=[...rows.find(r=>r[14]===originalId)];twin[14]=twinId;
    rows.push(twin);remote.replaceRows(rows);
    await remote.transfer('import');tab('Оружие');
    const list=byId('weapon-build-select');
    need(option(list,o=>o.value===originalId).textContent!==option(list,o=>o.value===twinId).textContent,'различимы в списке');
    erase('weapon',originalId);tab('Данные');
    need(byId('garage-pending').textContent.includes(originalId),'ожидает экспорта');
    input('garage-tab','Другой лист');need(byId('garage-pending').hidden,'отметка привязана к вкладке');
    input('garage-tab',remote.tabName);await remote.transfer('import');
    need(!remote.saved().components.some(e=>e.id===originalId)&&remote.saved().components.some(e=>e.id===twinId),'импорт не восстановил удалённую сборку');
    need(remote.rows().some(r=>r[14]===originalId),'импорт не изменяет лист');
  });
  if(phase==='syncDeleteFinish'){
    await check('Перезагрузка, конфликт и отмена отметки',async()=>{
      tab('Данные');need(byId('garage-pending').textContent.includes(originalId),'очередь пережила перезагрузку');
      const rows=remote.rows();rows.find(r=>r[14]===originalId)[1]+=' v2';remote.replaceRows(rows);
      const result=await remote.transfer('export');need(result.includes('изменилась в таблице'),result);
      need(remote.rows().some(r=>r[14]===originalId),'изменённая версия сохранена');
      button('Отменить отметку',byId('garage-pending')).click();await remote.transfer('import');
      need(remote.saved().components.find(e=>e.id===originalId).name.endsWith('v2'),'отмена и восстановление');
    });
    await check('Удаляются только подтверждённые ID, Тирпиц сохраняет свои модули',async()=>{
      tab('Оружие');erase('weapon',originalId);
      tab('Корпус');erase('bot','u-ru-tirpitz');
      tab('Данные');const before=remote.saved().bots.find(e=>e.id==='full-ru-tirpitz').build;
      const result=await remote.transfer('export');need(result.startsWith('Экспорт завершён'),result);
      const ids=remote.rows().map(r=>r[14]);need(!ids.includes(originalId)&&!ids.includes('u-ru-tirpitz')&&ids.includes(twinId),'строки листа');
      need(byId('garage-pending').hidden,'подтверждённая очередь очищена');
      await remote.transfer('import');
      const after=remote.saved().bots.find(e=>e.id==='full-ru-tirpitz').build;
      equal(after.chassis.botMods,before.chassis.botMods,'модули корпуса');
      equal(after.weapons.left.mods,before.weapons.left.mods,'модули оружия');
      const remoteRows=remote.rows();remote.replaceRows(remoteRows.filter(r=>r[14]!==twinId));
      await remote.transfer('import');
      need(!remote.saved().components.some(e=>e.id===twinId),'удаление с другого устройства');
      await remote.transfer('export');
      need(!remote.rows().some(r=>r[14]===twinId),'повторный экспорт не возвращает строку');
    });
  }
  if(phase==='weaponTactics'){
    tab('Оружие');input('entity','GC2');
    await check('Подобрать, применить и максимизировать сохраняют защиту в исходных слотах',()=>{
      input('m-weapon-1','Durability');input('m-weapon-3','Durability');
      byId('opt-search').click();
      const candidates=all('#opt-options tbody tr');
      equal(candidates.length,6,'шесть вариантов');
      need(candidates.every(r=>r.cells[0].textContent[1]==='З'&&r.cells[0].textContent[3]==='З'),'слоты 2 и 4');
      button('Применить',candidates[1]).click();
      byId('opt-apply').click();
      for(const slot of [1,3])equal(byId('m-weapon-'+slot).value,'Durability','защита закреплена');
      for(const slot of [0,2])input('m-weapon-'+slot,'Durability');
      byId('opt-search').click();equal(all('#opt-options tbody tr').length,1,'все слоты заняты защитой');
    });
    if(['1.3.8','1.4.0','1.4.1','1.5.0'].includes(version)){
      await check('Принудительная перезарядка применяется и без переключателя',()=>{
        for(let i=0;i<4;i++)input('m-weapon-'+i,'');
        input('sc-fire',2);input('sc-cover',5);near(metricValue('windowDamage'),1095);
        input('sc-cover',1);near(metricValue('windowDamage'),0);
        need(!q('[id*="-magazine-"]')&&q('.scenario-box').textContent.includes('Принудительная перезарядка'),'только описание');
      });
      await check('Сравнение ботов показывает выбранный канал и сохраняет строки времени и обычный столбец',()=>{
        tab('Сборки');input('full-chassis','base-R2H1');
        while(q('#full-make-current-1'))button('Убрать',byId('full-compare')).click();
        input('full-weapon-left','base-GC2');input('full-scenario-cover',5);input('full-scenario-fire',2);
        need(!q('#full-damage-total'),'обычный бот');
        byId('full-pin').click();input('full-chassis','base-R2H2');
        input('full-scenario-distance',0);input('full-scenario-preheat',3);
        equal(byId('full-damage-point').getAttribute('aria-pressed'),'true','точечный по умолчанию');
        const read=(k,col=0)=>Number(all('#full-compare [data-stat="'+k+'"]')[col].dataset.value);
        const point=read('pointWindowDamage'),other=read('pointWindowDamage',1),time=read('windowTime'),core=read('thermalCore');
        near(time,5);near(read('pointWindowDps'),point/time);
        const timer=read('burstTime'),reload=read('reload'),avg=read('pointAverage'),burst=read('pointBurst'),burstDamage=read('pointBurstDamage');
        byId('full-damage-total').click();near(read('windowDamage'),point+core);near(read('windowDamage',1),other);
        near(read('windowDps'),(point+core)/time);near(read('windowTime'),time);near(read('burstTime'),timer);near(read('reload'),reload);
        need(read('average')>avg && read('burst')>burst && read('burstDamage')>burstDamage,'канал меняется в обеих группах и среднем DPS');
        need(!q('#full-compare [data-stat="salvo"]')&&!q('#full-compare [data-metric="salvo"]'),'убран урон за выстрел');
        byId('full-make-current-1').click();near(read('windowDamage'),other);byId('full-damage-point').click();near(read('pointWindowDamage',1),point);
        button('Убрать',byId('full-compare')).click();need(!q('#full-damage-point'),'после удаления последнего Атласа переключатель скрывается');
      });
    }else{
    await check('Тактика в укрытии меняет урон второго выхода, DPS и выдачу подбора',()=>{
      for(let i=0;i<4;i++)input('m-weapon-'+i,'');
      input('sc-fire',2);input('sc-cover',5);
      const damage=()=>metricValue('windowDamage');
      byId('sc-magazine-keep').click();near(damage(),730);
      near(metricValue('windowDps'),365);near(metricValue('windowTime'),2);
      byId('sc-magazine-force').click();near(damage(),1095);near(metricValue('windowDps'),547.5);
      input('sc-cover',1);near(damage(),0);
      byId('sc-magazine-keep').click();near(damage(),730);
      byId('opt-search').click();need(byId('opt-options').querySelector('tbody tr button'),'варианты для второго выхода');
      while(q('#calc-results .compare-header') && all('#calc-results .compare-header button').some(n=>n.textContent==='Убрать'))
        button('Убрать',byId('calc-results')).click();
      byId('pin-component').click();byId('sc-magazine-force').click();
      input('compare-mode','saved');near(metricValue('windowDamage',2),730);near(damage(),0);
      input('compare-mode','common');near(metricValue('windowDamage',2),0);
      byId('sc-magazine-sheet').click();near(damage(),0);
      equal(byId('sc-magazine-sheet').getAttribute('aria-pressed'),'true','режим сверки');
      input('entity','GR2');need(!document.getElementById('sc-magazine-force'),'нет кнопки у Сарисы');
      input('entity','DRAGON');need(!document.getElementById('sc-magazine-force'),'нет кнопки у лазера');
    });
    await check('Сценарий целого бота и Атласа использует тактику установленного магазинного оружия',()=>{
      tab('Сборки');input('full-chassis','base-R2H1');
      function onlyHammer(){
        for(const node of all('select[data-mount]')){
          if(node.dataset.mount!=='left' && node.value && [...node.options].some(o=>o.value===''))input(node.id,'');
        }
        input('full-weapon-left','base-GC2');
      }
      onlyHammer();input('full-scenario-cover',5);input('full-scenario-fire',2);
      byId('full-scenario-magazine-force').click();near(metricValue('windowDamage'),1095);
      byId('full-scenario-magazine-keep').click();near(metricValue('windowDamage'),730);
      input('full-chassis','base-R2H2');onlyHammer();
      input('full-scenario-preheat',0);input('full-scenario-distance',1000);input('full-scenario-armor',0);
      byId('full-scenario-magazine-force').click();near(metricValue('windowDamage'),1095);
      byId('full-scenario-magazine-keep').click();near(metricValue('windowDamage'),730);
    });
    }
  }
  if(phase==='sharedBurst')await check('Атлас · тяж: общий интервал в текущем и закреплённом столбцах',()=>{
    tab('Сборки');input('full-chassis','base-R2H2');
    while(q('#full-make-current-1'))button('Убрать',byId('full-compare')).click();
    for(const [key,value] of Object.entries({cover:10,fire:8,preheat:3,distance:300,armor:36}))
      input('full-scenario-'+key,value);
    for(const [key,gun,mod] of [['left','GC3','RateOfFire'],['right','GC3','RateOfFire'],['back','GHS2','ReloadDuration'],['top','DRAGON','LaserPower']]){
      input('full-weapon-'+key,'base-'+gun);openInline(key);
      for(let i=0;i<4;i++)input('inline-'+key+'-mod-'+i,mod);
    }
    near(metricValue('pointBurstDamage'),16604.14);near(metricValue('pointBurst'),2012.62);near(metricValue('burstTime'),8.25);
    near(metricValue('burstDamage'),18844.14);near(metricValue('burst'),2284.14);
    byId('full-pin').click();input('full-scenario-preheat',0);
    near(metricValue('burstTime'),5.25);near(metricValue('burstTime',2),8.25);
    near(metricValue('burst',2),2284.14);near(metricValue('pointBurst',2),2012.62);
    input('full-compare-mode','common');
    near(metricValue('burstTime',2),5.25);near(metricValue('pointBurst',2),metricValue('pointBurst'));
  });
  if(phase==='thumbnails'){
    tab('Сборки');input('full-select','full-ru-tirpitz');byId('full-load').click();
    const openPicker=id=>{byId(id+'-picker').click();return need(q('dialog[open]'),'окно выбора');};
    const pick=(dialog,key)=>need(dialog.querySelector('input[value="'+key+'"]'),'вариант '+key).click();
    const install=(id,key)=>{const dialog=openPicker(id);pick(dialog,key);button('Установить',dialog).click();};
    await check('Все 22 миниатюры декодируются офлайн и соответствуют установленным деталям Тирпица',async()=>{
      need(byId('full-thumbnails').checked,'исходная настройка');
      const art=Object.entries(window.BOT_THUMBNAILS);equal(art.length,22,'размер атласа');
      await Promise.all(art.map(async([key,uri])=>{
        need(uri.startsWith('data:image/webp;base64,'),key);const im=new Image();im.src=uri;await im.decode();
        need(im.naturalWidth>0&&im.naturalHeight>0,key);
      }));
      equal(all('.part-trigger img').map(im=>im.dataset.model),['R2H1','GC2','GC2','GCS3'],'карточки сборки');
      need(!q('#full-compare img'),'таблица сравнения');
      near(metricValue('pointWindowDamage'),49992);
    });
    await check('Выбор Сарисы, отмена и установка с пересчётом только после подтверждения',async()=>{
      let dialog=openPicker('full-weapon-left');
      equal(q('input:checked',dialog).value,'u-ru-hammer-uuao','установленный Молот');
      equal(all('input[value^="base-"]',dialog).map(r=>r.value).sort(),['base-GC2','base-GC3','base-GR1','base-GR2'],'совместимые модели');
      need(button('Установить',dialog).disabled,'без изменений');pick(dialog,'base-GR2');
      equal(byId('full-weapon-left').value,'u-ru-hammer-uuao','только предварительный выбор');
      near(metricValue('pointWindowDamage'),49992);
      button('Отмена',dialog).click();await pause(30);
      equal(document.activeElement.id,'full-weapon-left-picker','возврат фокуса');
      equal(byId('full-weapon-left').value,'u-ru-hammer-uuao','отмена');
      install('full-weapon-left','base-GR2');
      near(metricValue('pointWindowDamage'),45771);
      equal(byId('full-weapon-left-picker').querySelector('img').dataset.model,'GR2','новая карточка');
      equal(byId('full-weapon-right').value,'u-ru-hammer-uuao','правый Молот');
      install('full-weapon-left','u-ru-hammer-uuao');
      openInline('left');equal([0,1,2,3].map(i=>byId('inline-left-mod-'+i).value),[0,1,2,3].map(i=>byId('inline-right-mod-'+i).value),'сохранённые модули');
      near(metricValue('pointWindowDamage'),49992);
      install('full-weapon-left','');equal(byId('full-weapon-left').value,'','снятие оружия');
    });
    await check('Щит Ancile и закреплённый Dragon доступны через карточки своих корпусов',()=>{
      install('full-chassis','base-R2L2');install('full-weapon-left','shield-ANCILE');
      equal(byId('full-weapon-left-picker').querySelector('img').dataset.model,'ANCILE','щит');
      equal(all('[id^="full-shield-mod-"]').length,4,'слоты щита');
      install('full-chassis','base-R2H2');
      const trigger=byId('full-weapon-top-picker');need(trigger.textContent.includes('Dragon')&&!q('img',trigger),'текстовый Dragon');
      const dialog=openPicker('full-weapon-top');
      need(q('input[value="base-DRAGON"]',dialog)&&!q('input[value=""]',dialog)&&!q('img',dialog),'только Dragon');
      button('Отмена',dialog).click();openInline('top');need(byId('inline-top-mod-0'),'модули лазера');
    });
    await check('Миниатюры можно отключить с сохранением выбора и чисел',()=>{
      const before=metricValue('pointWindowDamage');
      byId('full-thumbnails').click();need(!q('.part-thumbnail')&&!byId('full-thumbnails').checked,'текстовые карточки');
      near(metricValue('pointWindowDamage'),before);
      const dialog=openPicker('full-chassis');need(all('input[type="radio"]',dialog).length>=10&&!q('img',dialog),'текстовый выбор');
      button('Отмена',dialog).click();
    });
  }
  if(phase==='thumbnailPrefs')await check('Настройка миниатюр сохраняется после повторного открытия',()=>{
    tab('Сборки');need(!byId('full-thumbnails').checked&&!q('.part-thumbnail'),'запомнено');
    byId('full-thumbnails').click();need(q('.part-trigger img'),'изображения снова видны');
  });
  return results;
}

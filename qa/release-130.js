async ({version,phase}) => {
  const results=[];
  const one=(selector,root=document)=>root.querySelector(selector);
  const all=(selector,root=document)=>[...root.querySelectorAll(selector)];
  const need=(x,why)=>{if(!x)throw Error(why);return x;};
  const item=id=>need(document.getElementById(id),'Не найден #'+id);
  function eq(actual,expected,why){
    if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error(why+': '+JSON.stringify(actual)+' вместо '+JSON.stringify(expected));
  }
  function near(actual,expected,tolerance=.012){
    if(!Number.isFinite(actual)||Math.abs(actual-expected)>tolerance)throw Error(actual+' вместо '+expected+' ± '+tolerance);
  }
  const parse=text=>parseFloat(String(text).replace(/[\s\u00a0\u202f]/g,'').replace(',','.'));
  const check=async (name,fn)=>{try {const detail=await fn(); results.push({case:version+' · '+name,ok:true,...(detail===undefined?{}:{detail})});}catch(e){results.push({case:version+' · '+name,ok:false,detail:String(e.message||e)});}};
  const set=(id,value)=>{
    const node=item(id);node.value=String(value);
    if(node.tagName==='SELECT')eq(node.value,String(value),'нет варианта для '+id);
    node.dispatchEvent(new Event('input',{bubbles:true}));node.dispatchEvent(new Event('change',{bubbles:true}));
  };
  const button=(label,root=document)=>need(all('button',root).find(e=>e.textContent.trim()===label),'Нет кнопки «'+label+'»');
  const enter=name=>button(name,one('nav')).click();
  const data=JSON.parse(item('model-data').textContent);
  const botId=ru=>need(data.sheets.BOT_Catalog.rows.find(r=>r[2]===ru),'Корпус '+ru)[0];
  const row=(key)=>need(one('tr[data-metric="'+key+'"]'),'Нет строки '+key);
  const result=(key,col=1)=>{
    if(['1.3.8','1.4.0','1.4.1','1.5.0'].includes(version)&&document.getElementById('full-compare')){
      const pairs={windowDamage:'pointWindowDamage',average:'pointAverage',burst:'pointBurst'};
      if(Object.hasOwn(pairs,key)){
        const control=document.getElementById('full-damage-total');
        if(!control)key=pairs[key];else if(control.getAttribute('aria-pressed')!=='true')control.click();
      }
    }
    return parse((all('#calc-results .comparison-value[data-stat="'+key+'"]')[col-1]||row(key).cells[col]).textContent);
  };
  const tableValue=(label,col)=>{const r=all('main tr').find(el=>el.cells[0]?.textContent.trim()===label);return need(r,'Нет '+label).cells[col].textContent.trim();};
  if(phase==='v13-radar'){
    enter('Радар');
    await check('Радар учитывает открытую цель свыше 100% и включённую границу обнаружения',()=>{
      set('radar-mode','radar');set('radar-a','base-R2H1');
      const target=data.sheets.BOT.rows.find(r=>r[3]===3&&r[20]===140);
      need(target,'корпус с открытостью 140%');set('radar-b','base-'+target[0]);
      const observer=data.sheets.BOT.rows.find(r=>r[0]==='R2H1'&&r[3]===3);
      const radius=observer[19]*target[20]/100;set('radar-distance',radius);
      near(parse(tableValue('Радиус, м',1)),radius);eq(tableValue('Обнаруживает второго робота',1),'Да','на границе');
      set('radar-distance',radius+1);eq(tableValue('Обнаруживает второго робота',1),'Нет','за радиусом');return {radius};
    });
    await check('Порог Dragon меняет только радиус луча и учитывает точную границу',()=>{
      set('radar-mode','weapons');set('radar-wa','DRAGON');set('radar-wb','GC2');
      set('radar-threshold',80);set('radar-distance',200);near(parse(tableValue('Радиус, м',1)),200);near(parse(tableValue('Радиус, м',2)),500);eq(tableValue('Центр второй цели в зоне',1),'Да','200 м');
      set('radar-distance',200.5);eq(tableValue('Центр второй цели в зоне',1),'Нет','200,5 м');
      set('radar-threshold',50);near(parse(tableValue('Радиус, м',1)),500);near(parse(tableValue('Радиус, м',2)),500);
      set('radar-threshold',100);near(parse(tableValue('Радиус, м',1)),0);set('radar-threshold',0);near(parse(tableValue('Радиус, м',1)),1000);
    });
  }
  if(phase==='v13-radar'){
    await check('Архивные замеры T1/T3 показывают порог в справке, а круг обычного оружия остаётся паспортным',()=>{
      set('radar-mode','weapons');set('radar-wa','GC3');set('radar-wb','GC2');
      const info=item('radar-profile-info');if(!info.open)one('summary',info).click();
      need(item('radar-profile-info').contains(item('radar-threshold')),'без лазера порог доступен в справке');
      set('radar-threshold',80);
      const points=data.sheets.Range_Profiles.rows.slice(1);
      const active=[...new Set(points.filter(r=>r[3]==='active').map(r=>r[0]))];eq(active,['DRAGON'],'единственная актуальная кривая');
      const interpolation=id=>{const series=points.filter(r=>r[0]===id);const pos=series.findIndex(r=>r[2]<.8);need(pos>0,'замеры вокруг 80% у '+id);const lo=series[pos-1],hi=series[pos];return lo[1]+(hi[1]-lo[1])*(lo[2]-.8)/(lo[2]-hi[2]);};
      const refs=all('tbody tr',item('radar-profile-info'));
      for(const [i,id] of ['GC3','GC2'].entries()){
        const profile=points.find(r=>r[0]===id),r=refs[i];
        near(parse(r.cells[1].textContent),interpolation(id));need(/архив/i.test(r.textContent),'видимый архивный статус '+id);
        need(r.textContent.includes('T'+profile[4])&&r.textContent.includes(profile[5]),'тир и условия опыта '+id);need(all('a',r).some(a=>a.href===profile[6]),'источник '+id);
        const weapon=data.sheets.Weapons.rows.find(w=>w[0]===id&&w[3]===3);
        near(parse(tableValue('Радиус, м',i+1)),weapon[11]);
      }
      const previous=[1,2].map(n=>tableValue('Радиус, м',n));set('radar-threshold',50);eq([1,2].map(n=>tableValue('Радиус, м',n)),previous,'оба паспортных круга сохранены');
      set('radar-wb','DRAGON');need(!item('radar-profile-info').contains(item('radar-threshold')),'при лазере основной порог открыт');set('radar-threshold',80);
      near(parse(tableValue('Радиус, м',2)),200);eq(tableValue('Радиус, м',1),previous[0],'паспорт Циклона');const pair=all('tbody tr',item('radar-profile-info'));near(parse(pair[0].cells[1].textContent),interpolation('GC3'));near(parse(pair[1].cells[1].textContent),200);need(/актуальн/i.test(pair[1].textContent),'актуальная кривая Dragon');
      set('radar-wb','GH1');const missing=all('tbody tr',item('radar-profile-info'))[1];need(/нет|отсутств/i.test(missing.textContent),'нет пороговой кривой');need(Number.isFinite(parse(tableValue('Радиус, м',2))),'паспорт по-прежнему доступен');
      return {cyclone80m:interpolation('GC3'),hammer80m:interpolation('GC2')};
    });
  }
  if(phase==='v13-body'){
    await check('Тип урона обычного оружия и Dragon берётся из их карточек',()=>{
      enter('Оружие');for(const id of ['GC2','GC3','DRAGON']){
        set('entity',id);const field=item('weapon-damage-type').textContent,r=data.sheets.Weapons.rows.find(x=>x[0]===id&&x[3]===3);
        need(r&&r[15]&&field.includes(r[15]),field+' / '+r?.[15]);
      }
    });
    if(version==='1.3.0')await check('Промежуточный выпуск сохраняет прежний подбор и не включает рубеж спринта',()=>{
      enter('Оружие');set('entity','GC2');item('opt-search').click();eq(Boolean(one('.comparison-bar')),false,'визуализация относится к 1.3.1');enter('Корпус');set('entity',botId('Атлас'));eq(Boolean(one('#sprint-target')),false,'поле появится в 1.3.1');
    });
    enter('Корпус');set('entity','R2M2');
    await check('Баклан показывает справочную вертикальную скорость; три разных модуля дают свои эффекты',()=>{
      const engine1=item('m-legs-0');
      const starter=need([...engine1.options].find(o=>/стартер|starter/i.test(o.textContent+' '+o.value)),'модуль Starter');
      const ready=result('flightReady'),speed=result('flight'),accel=result('flightAccel');
      near(result('verticalSpeed'),70);near(ready,5);need(/справочн|ориентир|источник/i.test(one('main').textContent),'пометка справочных значений');
      set('m-legs-0',starter.value);
      near(result('flightReady'),ready-.5);near(result('flight'),speed);near(result('flightAccel'),accel);near(result('verticalSpeed'),70);
      set('m-legs-1','FlySpeed');near(result('flight'),speed+11);near(result('flightAccel'),accel);near(result('verticalSpeed'),78);
      set('m-legs-2','FlyAcceleration');near(result('flightAccel'),accel+2.2);near(result('flightReady'),ready-.5);
      return {readyBefore:ready,readyAfter:result('flightReady'),speed:result('flight'),accel:result('flightAccel')};
    });
    await check('ЭМИ раскрывается по желанию; четыре ЭМ-контура оставляют от номинальных 5 с ровно 2,6 с',()=>{
      set('entity','R2H2');
      for(let i=0;i<4;i++)set('m-core-'+i,'EMPResist');
      const inp=item('emp-duration'),d=need(inp.closest('details'),'раскладной расчёт ЭМИ');
      eq(d.open,false,'изначально закрыт');one('summary',d).click();set('emp-duration',5);
      const zone=item('emp-duration').closest('details').textContent;
      need(/48\s*%/.test(zone),zone);need(/2[,.]6\s*с/.test(zone),zone);
      set('emp-duration',0);const zero=item('emp-duration').closest('details').textContent;need(/\b0\s*с/.test(zero),'0 с даёт 0');
    });
    if(version!=='1.3.0')await check('Спринт Атласа на ровной поверхности: время, недостающие метры и отключение ориентира',()=>{
      set('entity','R2H2');
      const prompt=item('sprint-target'),details=prompt.closest('details');if(details&&!details.open)one('summary',details).click();
      const scope=()=>{const el=item('sprint-target');return (el.closest('details')||el.closest('fieldset')||el.parentElement.parentElement.parentElement).textContent;};
      near(result('sprint'),86);near(result('sprintDuration'),10);
      set('sprint-target',172);const nearLabel=scope();need(/7[,.]2(?:0)?\s*с/.test(nearLabel),nearLabel);
      set('sprint-target',300);const farLabel=scope();need(/61[,.]11\s*м/.test(farLabel),farLabel);
      set('sprint-target','');eq(item('bot-build-save').disabled,false,'пустой ориентир не блокирует сохранение');eq(item('pin-component').disabled,false,'пустой ориентир не блокирует сравнение');
      near(result('sprintDistance'),86*10/3.6);
      set('entity','R4L1');eq(Boolean(one('#sprint-target')),false,'у прыжкового корпуса поля спринта нет');
    });
  }
  if(phase==='v13-opt'){
    enter('Оружие');set('entity','GC2');set('sc-cover',10);set('sc-fire',2);set('opt-objective','windowDamage');
    const best=()=>item('opt-search').click();
    const rows=()=>all('#opt-options table tbody tr').filter(r=>one('button',r));
    const defs=['windowDamage','average','burst'];
    function scores(tr){return defs.map((_,i)=>{const c=tr.cells[i+1];const n=one('[data-value]',c)||c;return n.hasAttribute('data-value')?Number(n.dataset.value):parse((one('.comparison-value',c)||c).textContent);});}
    await check('Подбор сразу показывает 6 вариантов и все три показателя, каждый вариант можно воспроизвести',()=>{
      best();eq(rows().length,6,'число результатов');const gold=rows().map(scores);
      const headings=all('#opt-options thead th').map(e=>e.textContent.trim()).join(' ');
      need(/урон/i.test(headings)&&/средний DPS/i.test(headings)&&/до разряда/i.test(headings),'три заголовка');
      for(let i=1;i<gold.length;i++)need(gold[i-1][0]>=gold[i][0],'сортировка по урону');
      for(let i=0;i<6;i++){
        best();button('Применить',rows()[i]).click();
        defs.forEach((key,k)=>near(result(key),gold[i][k]));
      }
      return {maxDamageAt2s:gold[0][0],applied:6};
    });
    await check('Направление, длина и подпись полосы совпадают с разницей к текущей сборке',()=>{
      for(let i=0;i<4;i++)set('m-weapon-'+i,'Damage');
      best();const base=defs.map(k=>result(k)),vals=rows().map(scores);const dirs=new Set();
      for(const [i,tr] of rows().entries())defs.forEach((_,j)=>{
        const el=need(one('.comparison-reading',tr.cells[j+1]),'читаемая полоса'),delta=vals[i][j]-base[j];
        const max=Math.max(base[j],...vals.map(v=>v[j])),expected=Math.abs(delta)<.012?'equal':delta>0?'up':'down';dirs.add(expected);eq(el.dataset.direction,expected,'знак разницы');
        near(parseFloat(one('.comparison-base',el).style.width),Math.min(base[j],vals[i][j])*100/max,.02);
        const segment=one('.comparison-delta',el);
        if(expected==='equal')eq(Boolean(segment),false,'нулевая разница');else {need(segment.classList.contains(expected),'цвет и направление');near(parseFloat(segment.style.width),Math.abs(delta)*100/max,.02);}
        need(one('.delta-text',el).textContent.trim(),'текст разницы без цвета');
      });eq([...dirs].sort(),['down','equal','up'],'все три направления');
    });
    await check('При защите в числе кандидатов сравнение включает HP оружия, абсолютное число воспроизводимо',()=>{
      best();const tbl=item('opt-options'),hdr=all('th',tbl).map(el=>el.textContent.trim());const ix=hdr.findIndex(t=>/HP|прочн/i.test(t));need(ix!==-1,'нет колонки HP');
      const samples=rows().map(r=>parse((one('.comparison-value',r.cells[ix])||r.cells[ix]).textContent));const n=samples.findIndex(x=>x>1850);need(n!==-1,'есть вариант с защитой');button('Применить',rows()[n]).click();
      const protection=all('select[id^="m-weapon-"]').filter(el=>el.value==='Durability').length;
      near(samples[n],1850+1200*protection);need(protection>0,'выбрана защита Молота');
      for(let i=0;i<4;i++)set('m-weapon-'+i,'Damage');
      set('sc-fire',5);best();need(!all('#opt-options thead th').some(h=>/Прочность|HP/i.test(h.textContent)),'HP скрыта в результатах без З');
    });
  }
  if(phase==='v13-shield'){
    enter('Сборки');let armedStats,baseStats,shieldChoice;const mods=['Heavy_AP','Medium_HE','Light','Medium'];
    const values=()=>Object.fromEntries(['windowDamage','average','burst','walk','sprint','sprintDistance','tower','core','ehp'].map(k=>[k,result(k)]));
    await check('Щит подходит только левому лёгкому креплению Задиры среди всех десяти шасси',()=>{
      for(const [id] of data.sheets.BOT_Catalog.rows.slice(1).filter(r=>r[0])){
        set('full-chassis','base-'+id);const mounts=all('select[data-mount]');const available=mounts.filter(el=>[...el.options].some(o=>/ancile|анцил/i.test(o.value+' '+o.textContent)));
        eq(available.map(s=>s.id),id==='R2L2'?['full-weapon-left']:[],'совместимость '+id);
      }
      set('full-chassis','base-R2L2');shieldChoice=need([...item('full-weapon-left').options].find(o=>/ancile/i.test(o.value)),'щит для Задиры').value;
      set('full-weapon-top','base-GC2');set('full-weapon-left','');set('full-weapon-back','');baseStats=values();
      set('full-weapon-left','base-GC1');armedStats=values();need(armedStats.windowDamage>baseStats.windowDamage,'второе оружие добавило урон');
    });
    await check('Ancile заменяет оружие; прочность отдельная; базовый штраф уменьшает ход, спринт и его дальность',()=>{
      set('full-weapon-left',shieldChoice);eq(all('select[id^="full-shield-mod-"]').length,4,'четыре слота');
      const now=values();for(const k of ['windowDamage','average','burst','tower','core','ehp'])near(now[k],baseStats[k]);
      near(result('shieldHp'),21220);near(result('shieldWalkDelta'),-10);near(result('shieldSprintDelta'),-18);
      near(now.walk,baseStats.walk-10);near(now.sprint,baseStats.sprint-18);
      near(now.sprintDistance,now.sprint*result('sprintDuration')/3.6);
      mods.forEach((v,i)=>set('full-shield-mod-'+i,v));
      near(result('shieldHp'),21220+2700+1620+970+3220);near(result('shieldWalkDelta'),-10);near(result('shieldSprintDelta'),-18);
      near(result('shieldCenterHp'),29730*.23);near(result('shieldSideHp'),29730*.09625);
      near(result('shieldAp'),18.8);near(result('shieldHe'),8);
      near(result('windowDamage'),baseStats.windowDamage);return {shieldHp:result('shieldHp'),walk:result('walk'),sprint:result('sprint')};
    });
    await check('Полный бот переносит все четыре модуля щита, выбранное состояние и раздельное сравнение с оружием',async()=>{
      set('full-name','QA Ancile 1.3');item('full-save').click();const savedId=item('full-select').value;
      item('full-pin').click();set('full-weapon-left','base-GC1');
      near(result('windowDamage'),armedStats.windowDamage);near(result('windowDamage',2),baseStats.windowDamage);
      need(/—|без щита/i.test(row('shieldHp').cells[1].textContent),'текущий щит отсутствует');near(result('shieldHp',2),29730);
      item('full-make-current-1').click();need(item('full-weapon-left').value.startsWith('shield-'),'щит вернулся через обмен');
      eq(mods.map((_,i)=>item('full-shield-mod-'+i).value),mods,'модули после обмена');
      let copyId=savedId;
      if(version!=='1.3.0'){
        const remote=window.qaGarage;
        await remote.transfer('export');
        need(remote.rows().some(r=>r[14]===savedId),'ID оснащённого щитом бота записан на лист');
        sessionStorage.setItem('qa-shield-id',savedId);
      }else{
        let blob;const create=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;
        try{URL.createObjectURL=b=>{blob=b;return create.call(URL,b);};HTMLAnchorElement.prototype.click=()=>{};item('full-export').click();}
        finally{URL.createObjectURL=create;HTMLAnchorElement.prototype.click=click;}
        const pack=JSON.parse(await need(blob,'экспортный JSON').text());const saved=need(pack.builds.find(x=>x.id===savedId),'запись щита');need(mods.every(m=>JSON.stringify(saved.build).includes('"'+m+'"')),'модули в переносимом JSON');
        const copy=JSON.parse(JSON.stringify(saved));copy.id='full-qa-import-ancile-13';copy.name='QA Ancile с другого устройства';
        const field=item('full-import'),files=new DataTransfer();files.items.add(new File([JSON.stringify({...pack,builds:[copy]})],'ancile.json',{type:'application/json'}));field.files=files.files;field.dispatchEvent(new Event('change',{bubbles:true}));
        for(let i=0;i<80&&![...item('full-select').options].some(o=>o.value===copy.id);i++)await new Promise(r=>setTimeout(r,15));
        copyId=copy.id;
      }
      set('full-chassis','base-R2H2');need(!one('#full-shield-mod-0'),'на Атласе редактора щита нет');set('full-select',copyId);item('full-load').click();
      need(item('full-weapon-left').value.startsWith('shield-'),'импортированный щит');eq(mods.map((_,i)=>item('full-shield-mod-'+i).value),mods,'модули после импорта');near(result('shieldHp'),29730);
      set('full-chassis','base-R2H2');set('full-chassis','base-R2L2');eq(item('full-weapon-left').value,'','несовместимая машина сняла щит');near(result('walk'),baseStats.walk);
      set('full-scenario-cover',7.75);set('full-scenario-fire',4.125);set('full-weapon-top','base-GR2');set('full-weapon-left','shield-'+copyId);
      eq(mods.map((_,i)=>item('full-shield-mod-'+i).value),mods,'выбран щит сохранённого бота');
      eq(item('full-weapon-top').value,'base-GR2','другой ствол сохранён');near(item('full-scenario-cover').valueAsNumber,7.75);near(item('full-scenario-fire').valueAsNumber,4.125);
    });
  }
  if(phase==='v13-garage'){
    const remote=window.qaGarage,id=sessionStorage.getItem('qa-shield-id');
    const savedNamed=(records,name)=>need(records.find(r=>r.name===name),'Запись '+name);
    await check('Один интерфейс связи доступен из Данных и Сборок; старые кнопки JSON не дублируют обмен',()=>{
      for(const page of ['Данные','Сборки']){
        enter(page);for(const field of ['url','tab','token','import','export'])eq(all('#garage-'+field).length,1,'один #garage-'+field+' в '+page);
        eq(all('#full-import,#full-export,#import-builds').length,0,'нет JSON-кнопок гаража');
        need(item('garage-token').type==='password','токен скрыт на экране');
      }
    });
    let baseline;
    await check('Чистый профиль импортирует из одной вкладки корпус, оружие, Атлас с лазером и щит с четырьмя модулями',async()=>{
      enter('Данные');await remote.transfer('import');baseline=remote.saved();
      const bot=savedNamed(baseline.bots,'QA Atlas 12');savedNamed(baseline.components,'QA Луч из гаража');savedNamed(baseline.components,'QA Корпус в гараже');
      enter('Сборки');set('full-select',id);item('full-load').click();eq(item('full-chassis').value,'base-R2L2','шасси щита');
      eq([0,1,2,3].map(i=>item('full-shield-mod-'+i).value),['Heavy_AP','Medium_HE','Light','Medium'],'модули Ancile');near(result('shieldHp'),29730);
      set('full-select',bot.id);item('full-load').click();
      eq(item('inline-top-mod-2').value,'LaserPower','лазер в текущем импорте');eq(item('inline-right-mod-0').value,'AmmoCapacity','боезапас');
      near(result('windowDamage'),Number(sessionStorage.getItem('qa-garage-atlas-damage')));
      item('full-pin').click();set('full-name','QA локальный черновик');set('full-scenario-cover',11.125);
      await remote.transfer('import');eq(item('full-name').value,'QA локальный черновик','текущий редактор');near(item('full-scenario-cover').valueAsNumber,11.125);need(one('#full-make-current-1'),'закреплённая колонка сохранена');
      eq(remote.saved(),baseline,'импорт не создал дубликатов и не изменил сохранённые значения');
      need(!Array.from({length:localStorage.length},(_,i)=>localStorage.getItem(localStorage.key(i))).some(v=>v?.includes('QA-OFFLINE-DUMMY-TOKEN')),'токен не записан локально');
      enter('Данные');await remote.transfer('import',{public:true});eq(remote.saved(),baseline,'та же опубликованная вкладка читается без токена');
      need(remote.log.some(r=>r.host==='docs.google.com'&&r.path.endsWith('/gviz/tq')),'чтение опубликованного CSV');
      enter('Сборки');
    });
    await check('Повреждённая строка Google Sheets отклоняется целиком и сохраняет локальный гараж',async()=>{
      const original=remote.rows(),before=remote.saved();
      const copy=original.map(r=>[...r]),first=copy.find(r=>r.includes('QA Молот из гаража'));
      need(first,'редактируемая строка оружия');
      first[first.indexOf('QA Молот из гаража')]='QA недопустимое частичное обновление';
      const target=copy.find(r=>r[14]===id);need(target,'существующий щит');
      target[0]='Дефектная конфигурация QA';
      remote.replaceRows(copy);
      try{
        const message=await remote.transfer('import');need(/ошиб|не удалось|отклон|строк|неизвест|некоррект|конфликт/i.test(message),'понятное сообщение об ошибке: '+message);
        eq(remote.saved(),before,'атомарный отказ для ботов и компонентов');eq(item('full-name').value,'QA локальный черновик','черновик сохранён');
      }finally{remote.replaceRows(original);}
    });
    await check('Экспорт сохраняет независимую строку другого устройства и останавливается при параллельной правке одного ID',async()=>{
      const rows=remote.rows(),gear=rows.find(r=>r.includes('QA Молот из гаража'));need(gear,'исходное оружие');
      const outside=[...gear];outside[1]='QA другой игрок';outside[14]='u-qa-foreign';remote.replaceRows([...rows,outside]);
      enter('Оружие');set('weapon-build-select',gear[14]);item('weapon-build-load').click();set('sc-fire',15.625);item('weapon-build-save').click();
      enter('Данные');let message=await remote.transfer('export');need(/экспорт заверш|экспортирова/i.test(message),message);
      eq(remote.rows().find(r=>r[14]==='u-qa-foreign'),outside,'сохранена посторонняя строка');
      let changed=remote.rows(),both=changed.find(r=>r[14]===gear[14]);near(Number(both[9]),15.625);both[9]=20.25;remote.replaceRows(changed);
      enter('Оружие');set('sc-fire',19.875);item('weapon-build-save').click();enter('Сборки');
      const count=remote.log.filter(r=>r.method==='POST').length;
      message=await remote.transfer('export');need(/не выполнен|конфликт|одновремен/i.test(message),message);
      eq(remote.log.filter(r=>r.method==='POST').length,count,'конфликт выявлен до записи');
      near(Number(remote.rows().find(r=>r[14]===gear[14])[9]),20.25);near(remote.saved().components.find(e=>e.id===gear[14]).build.scenario.fire,19.875);
      await remote.transfer('import');enter('Оружие');
      near(item('sc-fire').valueAsNumber,19.875);set('weapon-build-select',gear[14]);item('weapon-build-load').click();near(item('sc-fire').valueAsNumber,20.25);
    });
    await check('Строка, введённая вручную без ID, восстанавливает четыре модуля и получает постоянный ID при записи',async()=>{
      const name='QA вручную «Молот»';
      remote.replaceRows([...remote.rows(),['Оружие',name,'Молот','УУАО','','','','','6,25','3,5']]);
      enter('Данные');await remote.transfer('import');enter('Оружие');
      const pick=[...item('weapon-build-select').options].find(o=>o.textContent.includes(name));need(pick,'новая запись в выборе');
      set('weapon-build-select',pick.value);item('weapon-build-load').click();eq(item('entity').value,'GC2','Молот');near(item('sc-cover').valueAsNumber,6.25);near(item('sc-fire').valueAsNumber,3.5);
      eq([0,1,2,3].map(i=>item('m-weapon-'+i).value),['Damage','Damage','RateOfFire','AmmoCapacity'],'код УУАО');
      enter('Сборки');await remote.transfer('export');const matches=remote.rows().filter(r=>r[1]===name);
      eq(matches.length,1,'строка единственная');eq(matches[0][14],pick.value,'постоянный ID записан в O');
    });
  }
  return results;
}

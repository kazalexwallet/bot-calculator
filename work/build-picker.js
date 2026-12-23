/* Illustrated component picker for full builds. The existing select owns the
   accepted value and runs the same compatibility and installation handlers. */
(() => {
  'use strict';
  const preference='bot-renderer.build-thumbnails';
  const supported=()=>typeof HTMLDialogElement!=='undefined' && typeof HTMLDialogElement.prototype.showModal==='function';
  let showImages;

  function toggle(api){
    if(!supported())return null;
    if(showImages===undefined)showImages=api.readLocal(preference)!=='false';
    const input=api.h('input',{id:'full-thumbnails',type:'checkbox',checked:showImages});
    input.addEventListener('change',()=>{
      showImages=input.checked;api.storeLocal(preference,showImages);api.redraw();
      document.getElementById('full-thumbnails')?.focus({preventScroll:true});
    });
    return api.h('label',{class:'thumb-preference'},input,'Миниатюры');
  }
  function thumbnail(api,id){
    const src=showImages&&globalThis.BOT_THUMBNAILS?.[id];
    if(!src)return null;
    const image=api.h('img',{src,alt:'','data-model':id});
    const frame=api.h('span',{class:'part-thumbnail','aria-hidden':'true'},image);
    image.addEventListener('error',()=>{frame.hidden=true;},{once:true});
    return frame;
  }
  function selectPart(api,selector,items,chassisId){
    if(!supported())return selector;
    const {h}=api,i18n=globalThis.BOT_I18N;
    i18n.localize(selector);
    const select=selector.querySelector('select'),caption=selector.querySelector('span').textContent;
    const byId=new Map(items.map(item=>[item.id,item]));
    const modelId=item=>item?.part?.bot||item?.part?.weapon||item?.shield?.id;
    const captions=new Map(Array.from(select.options,option=>[option.value,option.textContent]));
    const current=select.value, triggerId=select.id+'-picker';
    selector.hidden=true;
    const trigger=h('button',{id:triggerId,type:'button',class:'part-trigger','aria-haspopup':'dialog'},
      thumbnail(api,modelId(byId.get(current))),
      h('span',{class:'part-copy'},h('small',{},caption),h('strong',{translate:'no'},captions.get(current))),
      h('span',{class:'part-chevron','aria-hidden':'true'},'›'));
    const wrapper=h('div',{class:'part-control'},selector,trigger);

    trigger.addEventListener('click',()=>{
      const dialog=h('dialog',{class:'part-picker','aria-labelledby':triggerId+'-title'});
      let pending=current;
      const preview=h('strong',{translate:'no'},captions.get(current));
      const apply=api.button('Установить',()=>{
        if(pending===current)return;
        dialog.close();
        select.value=pending;
        select.dispatchEvent(new Event('change',{bubbles:true}));
        document.getElementById(triggerId)?.focus({preventScroll:true});
      },true);
      apply.disabled=true;
      const cancel=api.button('Отмена',()=>dialog.close());
      const list=h('div',{class:'part-list'});
      function addSection(title,keys){
        if(!keys.length)return;
        const section=h('fieldset',{class:'part-section'},h('legend',{},title));
        for(const key of keys){
          const item=byId.get(key),id=modelId(item);
          const base=key.startsWith('base-');
          const weapon=base&&item?.part?.weapon?api.eng.weapons.find(w=>w.id===id):null;
          const entity=base?(weapon||api.eng.bots.find(b=>b.id===id)):null;
          const damageType=weapon&&({AP:'БОПС',HE:'БКС',Heating:'Нагрев'}[weapon.damageType]||weapon.damageType);
          const range=Number.isFinite(weapon?.range)?api.format.format(weapon.range)+' '+i18n.t('м'):'';
          const description=[damageType?i18n.t(damageType):'',range].filter(Boolean).join(' · ');
          const radio=h('input',{type:'radio',name:triggerId+'-choice',value:key,checked:key===current});
          radio.addEventListener('change',()=>{
            if(!radio.checked)return;
            pending=key;preview.textContent=captions.get(key);apply.disabled=key===current;
          });
          section.append(h('label',{class:'part-option'},
            thumbnail(api,id),
            h('span',{class:'part-copy'},h('strong',{translate:'no'},entity?api.names(entity):captions.get(key)),
              description?h('small',{},description):null,
              key===current?h('small',{class:'part-installed'},'Установлено'):null),radio));
        }
        list.append(section);
      }
      const keys=Array.from(captions.keys());
      const equipped=id=>id==='embedded'||id==='shield-equipped';
      const bare=id=>id.startsWith('base-')||id==='shield-ANCILE';
      addSection('В этой сборке',keys.filter(equipped));
      addSection('Сохранённые сборки',keys.filter(id=>id&&!equipped(id)&&!bare(id)));
      addSection('Без модулей',keys.filter(bare));
      addSection('Крепление',keys.filter(id=>id===''));
      const chassis=chassisId&&api.eng.bots.find(b=>b.id===chassisId);
      const heading=h('div',{class:'part-copy'},h('h2',{id:triggerId+'-title'},caption),
        chassis?h('small',{},api.names(chassis)+' · T3'):null);
      dialog.append(h('div',{class:'part-picker-head'},heading,cancel),list,
        h('div',{class:'part-picker-foot'},h('span',{class:'part-copy'},h('small',{},'К установке'),preview),apply));
      wrapper.append(dialog);i18n.localize(dialog);
      dialog.addEventListener('close',()=>{dialog.remove();if(trigger.isConnected)trigger.focus({preventScroll:true});},{once:true});
      dialog.showModal();
      const checked=list.querySelector('input:checked');
      if(checked){checked.focus({preventScroll:true});checked.scrollIntoView({block:'nearest'});}
    });
    return wrapper;
  }
  globalThis.BOT_BUILD_PICKER={toggle,selectPart};
})();

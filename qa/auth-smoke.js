async({version,phase})=>{
  const results=[],storageKey='bot-renderer.google-auth.v1', token='qa-only-auth-v133',refresh='qa-only-refresh-v133';
  const client='qa-client',renewed='qa-only-renewed-v133',el=id=>document.getElementById(id);
  const snapshot=JSON.parse(el('model-data').textContent);
  const pause=()=>new Promise(r=>setTimeout(r,20));
  const assert=(test,why)=>{if(!test)throw Error(why);};
  async function check(name,action){
    try{await action();results.push({case:version+' · '+name,ok:true});}
    catch(e){results.push({case:version+' · '+name,ok:false,detail:e.message});}
  }
  function fill(id,value){const input=el(id);input.value=value;input.dispatchEvent(new Event('change',{bubbles:true}));}
  function tab(i){document.querySelectorAll('nav button')[i].click();}
  const raw=()=>localStorage.getItem(storageKey);
  const secret='qa-private-client-only';
  let writeCalls=0,acceptedWrites=0,requestBody;
  let live=phase==='auth-restore'?renewed:token,renewals=0,okOps=0,invalid=0;
  let real=window.fetch;
  const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
  window.fetch=async (target,init={})=>{
    const url=new URL(target);
    if(url.href==='https://oauth2.googleapis.com/token'){
      assert(init.body.get('refresh_token')===refresh && init.body.get('client_id')===client,'renewal fields');
      renewals++;
      if(['auth-secret','auth-export'].includes(phase)&&init.body.get('client_secret')!==secret)
        return response({error:'invalid_request',error_description:'client_secret is missing.'},400);
      return response({access_token:phase==='auth-export'?window.qaGarage.fakeToken:renewed,expires_in:3600,token_type:'Bearer'});
    }
    assert(url.origin==='https://sheets.googleapis.com','unexpected host');
    if(phase==='auth-export'){
      const qa=window.qaGarage;
      if(url.pathname.endsWith(':batchUpdate')){
        writeCalls++;
        if(writeCalls===1){requestBody=init.body;return response({},401);}
        assert(init.body===requestBody && init.headers.Authorization==='Bearer '+qa.fakeToken,'replay uses identical body and new token');
        acceptedWrites++;
      }
      return qa.simulate(target,{...init,headers:{...init.headers,Authorization:'Bearer '+qa.fakeToken}});
    }
    if(init.headers.Authorization!=='Bearer '+live){invalid++;return response({},401);}
    okOps++;
    if(url.pathname.endsWith('/values:batchGet')){
      const which=url.searchParams.get('valueRenderOption');
      const valueRanges=url.searchParams.getAll('ranges').map(range=>{
        const title=range.split('!')[0].slice(1,-1);
        return {range,values:snapshot.sheets[title]?.rows??snapshot.references[title][which==='FORMULA'?'formulas':'values']};
      });
      return response({spreadsheetId:snapshot.spreadsheetId,valueRanges});
    }
    const sh={properties:{sheetId:1177426417,title:'сборки',sheetType:'GRID',gridProperties:{columnCount:20}}};
    if(url.searchParams.has('ranges'))sh.data=[{rowData:[]}];
    return response({spreadsheetId:snapshot.spreadsheetId,sheets:[sh]});
  };
  async function click(id){
    const was=okOps;el(id).click();
    for(let i=0;i<100 && (okOps<=was||el(id)?.disabled);i++)await pause();
    assert(okOps>was,'Sheets request did not complete');await pause();
  }
  tab(4);
  try{
    if(phase==='auth-memory')await check('Shared memory credential works in both panels without storage',async()=>{
      assert(!el('google-remember').checked && el('garage-refresh-token').closest('[hidden]'),'default memory mode');
      fill('google-token',token);await click('garage-import');await click('google-sync');
      assert(!raw() && renewals===0 && invalid===0,'memory-only reuse');
    });
    if(phase==='auth-persist')await check('Reload forgets memory credentials; opt-in in either panel saves the pair',async()=>{
      assert(!raw()&&el('google-forget-tokens').disabled,'memory cleared by reload');
      el('garage-remember').click();
      assert(el('google-remember').checked&&!el('google-refresh-token').closest('[data-refresh-fields]').hidden,'shared remember setting');
      fill('garage-token',token);fill('google-refresh-token',refresh);fill('garage-client-id',client);
      assert(JSON.parse(raw()).refresh===refresh && JSON.parse(raw()).access===token,'persistent credentials missing');
    });
    if(phase==='auth-restore')await check('Restored refresh token renews the catalog request and garage uses the new access token',async()=>{
      assert(el('garage-remember').checked && el('google-client-id').value===client,'persistent fields after reload');
      await click('google-sync');await click('garage-import');
      assert(invalid>0 && renewals===1 && JSON.parse(raw()).access===renewed,'one renewal, access updated');
      el('google-remember').click();assert(!raw()&&!el('garage-remember').checked && el('garage-refresh-token').closest('[data-refresh-fields]').hidden,'opt out erases persistent pair');
      await click('garage-import');assert(renewals===1,'keeps access in memory on opt out');
    });
    if(phase==='auth-forget')await check('Disabled persistence survives reload and Forget removes all credentials',async()=>{
      assert(!raw() && el('garage-forget-tokens').disabled,'opt out after restart');
      fill('google-token',token);el('garage-remember').click();fill('garage-refresh-token',refresh);
      el('google-forget-tokens').click();assert(!raw()&&el('garage-forget-tokens').disabled&&!el('google-remember').checked,'forget all');
    });
    if(phase==='auth-secret')await check('Client secret fixes a rejected renewal; input masks and status reflect saved credentials',async()=>{
      el('garage-remember').click();
      fill('garage-token',token);fill('garage-client-id',client);fill('garage-refresh-token',refresh);
      const stat=()=>el('garage-check-refresh').closest('[data-google-auth]').querySelector('[role=status]').textContent;
      async function verify(){
        const n=renewals;el('garage-check-refresh').click();
        for(let i=0;i<100 && (renewals===n||el('garage-check-refresh').disabled);i++)await pause();
        await pause();
      }
      await verify();assert(stat().includes('Playground') && JSON.parse(raw()).access===token,'failed preflight keeps usable access');
      fill('google-client-secret',secret);await verify();
      assert(renewals===2 && JSON.parse(raw()).access===renewed,'successful preflight from other panel');
      for(const field of ['garage-token','garage-refresh-token','garage-client-secret'])
        assert(el(field).value==='' && el(field).placeholder==='••••••••','field present without revealing credential');
      assert(!raw().includes(secret),'client secret held only in tab');
    });
    if(phase==='auth-export')await check('401 during batchUpdate renews with the client secret and exports just once',async()=>{
      assert(el('garage-client-secret').placeholder!=='••••••••','secret cleared on reload');
      fill('garage-client-secret',secret);
      const qa=window.qaGarage;fill('garage-url',qa.address);fill('garage-tab',qa.tabName);
      el('garage-export').click();
      for(let i=0;i<120 && (!acceptedWrites||el('garage-export')?.disabled);i++)await pause();
      assert(writeCalls===2 && acceptedWrites===1 && renewals===1,'one accepted write');
      assert(qa.rows().length>1 && JSON.parse(raw()).access===qa.fakeToken,'written rows and renewed credentials');
      assert(!el('garage-export').disabled && !/не выполнен|failed/i.test(el('garage-status').textContent),'verified export');
    });
  }finally{window.fetch=real;}
  return results;
}

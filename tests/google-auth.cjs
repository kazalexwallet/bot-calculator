'use strict';
const assert=require('node:assert/strict');
require('../work/google-auth.js');
const url='https://sheets.googleapis.com/v4/spreadsheets/test';
const values=new Map();
globalThis.localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
globalThis.location=new URL('file:///renderer.html');
const data=()=>JSON.parse([...values.values()][0]||'null');
const response=(n,p={})=>new Response(JSON.stringify(p),{status:n});
async function main(){
  const s=BOT_AUTH.create(), t1='test-access-one',rt='test-refresh',client='test-client';
  let calls=0,renewals=0,accepted=t1,refreshed='test-new',refreshError=null,sheetsStatus=0,expiresIn=3600;
  let hold=null,expectedSecret=null;
  globalThis.fetch=async (target,init)=>{
    assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');assert.equal(init.cache,'no-store');
    if(String(target)==='https://oauth2.googleapis.com/token'){
      renewals++;assert.equal(init.method,'POST');assert.equal(init.body.get('client_id'),client);assert.equal(init.body.get('refresh_token'),rt);
      assert(!init.headers?.Authorization);assert.equal(init.body.get('client_secret'),expectedSecret);
      if(hold)await hold;
      return refreshError?response(400,{error:refreshError}):response(200,{access_token:refreshed,token_type:'Bearer',expires_in:expiresIn});
    }
    assert.equal(String(target),url);assert.equal(init.referrerPolicy,'no-referrer');
    calls++;return response(sheetsStatus||(init.headers.Authorization==='Bearer '+accepted?200:401));
  };
  assert(!s.credential());s.enter({access:t1});
  assert.equal((await s.credential().request(url)).status,200);assert.equal((await s.credential().request(url)).status,200);
  assert.equal(values.size,0);assert(!BOT_AUTH.create().credential());
  await assert.rejects(s.credential().request('https://elsewhere.test/'),/Недопустимый/);
  sheetsStatus=403;assert.equal((await s.credential().request(url)).status,403);assert(s.status().hasAccess);assert.equal(renewals,0);sheetsStatus=0;
  accepted='expired';await assert.rejects(s.credential().request(url),/истёк/);assert(!s.credential());assert.equal(renewals,0);
  s.setRemember(true);s.enter({refresh:rt,client});s.enter({access:t1});assert.equal(data().refresh,rt);
  assert(BOT_AUTH.create().status().hasRefresh);
  accepted=refreshed;
  const c=s.credential();await Promise.all([c.request(url),c.request(url)]);assert.equal(renewals,1);assert.equal(data().access,refreshed);
  assert(!JSON.stringify(s.status()).includes(refreshed));assert(!JSON.stringify(s.credential()).includes(rt));
  // Known expiry elicits one new grant without knowingly sending a stale token.
  const snapshot=data();snapshot.expires=Date.now()-1;values.set([...values.keys()][0],JSON.stringify(snapshot));
  const resumed=BOT_AUTH.create(),prevCalls=calls;await resumed.credential().request(url);assert.equal(calls,prevCalls+1);assert.equal(renewals,2);
  s.setRemember(false);assert.equal(values.size,0);assert(!s.status().hasRefresh);assert(s.status().hasAccess);await s.credential().request(url);
  assert(!BOT_AUTH.create().credential());
  s.forget();assert(!s.credential());s.setRemember(true);s.enter({access:t1,refresh:rt});
  await assert.rejects(s.credential().request(url),/Client ID/);assert(s.status().hasRefresh);
  s.enter({client});refreshError='invalid_client';await assert.rejects(s.credential().request(url),/Client secret/);assert(s.status().hasRefresh);
  refreshError='invalid_grant';await assert.rejects(s.checkRefresh(),/invalid_grant/);assert.equal(data().refresh,rt);
  refreshError='unauthorized_client';await assert.rejects(s.checkRefresh(),/unauthorized_client/);
  refreshError='invalid_request';await assert.rejects(s.checkRefresh(),/invalid_request/);
  refreshError=null;s.enter({secret:'private-test-value'});expectedSecret='private-test-value';
  await s.checkRefresh();assert(s.status().hasSecret);assert(!JSON.stringify(data()).includes(expectedSecret));
  assert(!BOT_AUTH.create().status().hasSecret);
  s.enter({client:'another-client'});assert(!s.status().hasSecret);s.enter({client});expectedSecret=null;
  globalThis.location=new URL('https://host.example');
  const hosted=BOT_AUTH.create();assert.throws(()=>hosted.enter({secret:'demo'}),/скачанный HTML/);
  globalThis.location=new URL('file:///renderer.html');
  refreshError=null;s.enter({refresh:rt,client});
  let release;hold=new Promise(r=>release=r);
  const late=s.checkRefresh();s.forget();release();await assert.rejects(late,/изменились/);assert(!s.credential());assert.equal(values.size,0);
  s.setRemember(true);s.enter({access:t1,refresh:rt,client});s.enter({access:'test-other-account'});assert(!data().refresh);
  s.forget();const writer=globalThis.localStorage.setItem;globalThis.localStorage.setItem=()=>{throw Error('QuotaExceeded');};
  assert.throws(()=>s.setRemember(true),/localStorage/);assert(!s.status().remember);globalThis.localStorage.setItem=writer;
  console.log('Google authorization: memory/persistence, restore, opt-out, 401/403, token renewal, concurrency, account change and forget verified.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

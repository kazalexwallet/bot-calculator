/* One private credential store for both Sheets features. Exports contain only game data. */
(function(root){
  'use strict';
  const key='bot-renderer.google-auth.v1';
  const blank=()=>({access:'',refresh:'',client:'',expires:0,bound:false});
  function authError(message){return Object.assign(new Error(message),{googleAuth:true});}
  const expired='Срок действия access_token истёк. Введите новый токен Google.';
  function create(){
    let data=blank(),remember=false,generation=0,pending=null;
    let clientSecret='',newRefresh=false;
    const loc=root.location;
    const localCopy=loc?.protocol==='file:'||(['http:','https:'].includes(loc?.protocol)&&['localhost','127.0.0.1','[::1]'].includes(loc.hostname));
    const listeners=new Set();
    function notify(){for(const fn of listeners)fn();}
    function restore(raw){
      const previousClient=data.client;
      if(!raw){data=blank();remember=false;}
      else{
        const item=JSON.parse(raw);
        if(item?.version!==1||typeof item.access!=='string'||typeof item.refresh!=='string'||typeof item.client!=='string')throw Error('Invalid credentials record');
        data={access:item.access,refresh:item.refresh,client:item.client,expires:Number(item.expires)||0,bound:!!item.bound};
        remember=true;
      }
      if(!remember||data.client!==previousClient)clientSecret='';
      newRefresh=false;generation++;pending=null;notify();
    }
    try{restore(root.localStorage.getItem(key));}catch{}
    root.addEventListener?.('storage',e=>{
      if(e.key!==key && e.key!==null)return;
      // Clearing unrelated local storage must not discard memory-only credentials.
      if(!remember && !e.newValue)return;
      try{restore(root.localStorage.getItem(key));}catch{restore(null);}
    });
    function update(next,persist=remember){
      try{
        if(remember && persist && root.localStorage.getItem(key)===null){
          restore(null);throw authError('Данные авторизации изменились. Повторите операцию.');
        }
        if(persist)root.localStorage.setItem(key,JSON.stringify({version:1,...next}));
        else if(remember)root.localStorage.removeItem(key);
      }catch(e){if(e.googleAuth)throw e;throw authError('Не удалось изменить хранение токенов. Проверьте доступ браузера к localStorage.');}
      data=next;remember=persist;notify();
    }
    const status=()=>({remember,hasAccess:!!data.access,hasRefresh:!!data.refresh,hasClient:!!data.client,client:data.client,
      localCopy,hasSecret:!!clientSecret});
    function supersede(next,persist=remember){
      update(next,persist);generation++;pending=null;
    }
    function setRemember(on){
      if(on===remember)return;
      if(!on){clientSecret='';newRefresh=false;}
      supersede(on?{...data}:{...blank(),access:data.access,expires:data.expires},on);
    }
    function enter({access='',refresh='',client,secret=''}){
      access=access.trim();refresh=refresh.trim();secret=secret.trim();
      if(/[\r\n]/.test(access+refresh+secret))throw authError('Проверьте токен: он должен занимать одну строку.');
      const next={...data};
      const replacingAccess=!!access&&access!==data.access;
      if(replacingAccess){
        next.access=access;next.expires=0;
        // A newly pasted access token may belong to another account.
        if(data.bound&&!newRefresh){next.refresh='';next.bound=false;}
      }
      if(remember){
        if(refresh){next.refresh=refresh;next.bound=false;}
        if(next.refresh && next.access)next.bound=true;
        if(client!==undefined)next.client=client.trim();
      }
      if(secret&&(!localCopy||!remember||!next.client))throw authError('Откройте скачанный HTML и укажите Client ID перед вводом Client secret.');
      const nextSecret=secret||(next.client===data.client?clientSecret:'');
      if(Object.keys(next).some(k=>next[k]!==data[k])||nextSecret!==clientSecret){
        supersede(next);
        clientSecret=nextSecret;
        if(replacingAccess)newRefresh=false;
        if(refresh&&!replacingAccess)newRefresh=true;
        notify();
      }
    }
    function guard(epoch){
      if(epoch!==generation)throw authError('Данные авторизации изменились. Повторите операцию.');
    }
    async function renew(epoch){
      guard(epoch);
      if(!remember||!data.refresh)throw authError(expired);
      if(!data.client)throw authError('Для обновления введите Client ID, с которым получен refresh_token, или новый access_token.');
      if(pending)return pending;
      const body=new URLSearchParams({grant_type:'refresh_token',client_id:data.client,refresh_token:data.refresh});
      if(clientSecret)body.set('client_secret',clientSecret);
      const job=(async()=>{
        let res;
        try{res=await root.fetch('https://oauth2.googleapis.com/token',{method:'POST',body,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});}
        catch{throw authError('Не удалось связаться с Google для обновления токена. Повторите попытку.');}
        const payload=await res.json().catch(()=>({}));guard(epoch);
        if(!res.ok){
          if(payload.error==='invalid_grant'){
            throw authError('Google отклонил refresh token (invalid_grant). Проверьте, что его выдал этот OAuth-клиент, или получите новый refresh token.');
          }
          if(payload.error==='invalid_client'||(payload.error==='invalid_request'&&/client.?secret/i.test(payload.error_description||'')))
            throw authError('Google не принял данные клиента. Введите Client ID и Client secret своего клиента. Для стандартного Playground получите новую пару через «Use your own OAuth credentials».');
          if(payload.error==='unauthorized_client')throw authError('Получение access token этим клиентом запрещено (unauthorized_client). Проверьте тип клиента и настройки OAuth.');
          if(payload.error==='invalid_request')throw authError('Google отклонил параметры запроса (invalid_request). Проверьте Client ID и refresh token.');
          throw authError('Google не смог обновить токен. Повторите попытку.');
        }
        if(typeof payload.access_token!=='string'||!payload.access_token.trim()||/[\r\n]/.test(payload.access_token)||
            (payload.token_type&&String(payload.token_type).toLowerCase()!=='bearer'))throw authError('Google вернул некорректный ответ при обновлении токена.');
        const ttl=Number(payload.expires_in);
        newRefresh=false;
        update({...data,access:payload.access_token,bound:true,refresh:typeof payload.refresh_token==='string'&&payload.refresh_token||data.refresh,
          expires:Number.isFinite(ttl)&&ttl>0?Date.now()+ttl*1000:0});
        return data.access;
      })();
      pending=job;
      try{return await job;}finally{if(pending===job)pending=null;}
    }
    function credential(){
      if(!data.access&&!data.refresh)return null;
      const epoch=generation;
      return {async request(url,init={}){
        guard(epoch);
        newRefresh=false;
        const target=new URL(url);
        if(target.origin!=='https://sheets.googleapis.com'||!target.pathname.startsWith('/v4/spreadsheets/')||target.username||target.password)
          throw authError('Недопустимый адрес Google Sheets.');
        const send=token=>root.fetch(target,{...init,headers:{...init.headers,Authorization:'Bearer '+token},
          redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
        let used=data.access;
        if(!used||(data.expires&&Date.now()>=data.expires)){
          if(used)update({...data,access:'',expires:0});
          used=await renew(epoch);
        }
        guard(epoch);
        let res=await send(used);guard(epoch);
        if(res.status!==401)return res;
        if(data.access===used)update({...data,access:'',expires:0});
        used=data.access||await renew(epoch);guard(epoch);
        res=await send(used);guard(epoch);
        if(res.status===401){
          if(data.access===used)update({...data,access:'',expires:0});
          throw authError(expired);
        }
        return res;
      }};
    }
    async function checkRefresh(){await renew(generation);}
    function forget(){clientSecret='';newRefresh=false;supersede(blank(),false);}
    return {status,setRemember,enter,credential,checkRefresh,forget,subscribe:fn=>listeners.add(fn)};
  }
  root.BOT_AUTH={create};
})(globalThis);

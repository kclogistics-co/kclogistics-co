(function(){
try{
 const C=window.KC_CONFIG;
 if(!C||!window.supabase)return;
 const db=window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 db.from('contenido').select('clave,valor').then(function(r){
  if(r.error||!r.data)return;
  const m={};
  r.data.forEach(function(x){m[x.clave]=x.valor});
  document.querySelectorAll('[data-kc]').forEach(function(e){
   const v=m[e.getAttribute('data-kc')];
   if(typeof v==='string'&&v.trim())e.textContent=v;
  });
  document.querySelectorAll('[data-kc-bg]').forEach(function(e){
   const v=m[e.getAttribute('data-kc-bg')];
   if(typeof v==='string'&&v.indexOf(C.SUPABASE_URL)===0){
    e.style.backgroundImage='linear-gradient(90deg,rgba(7,29,73,.92) 0%,rgba(7,29,73,.75) 40%,rgba(7,29,73,.25) 100%),url("'+encodeURI(v)+'")';
    e.style.backgroundSize='cover';
    e.style.backgroundPosition='center';
   }
  });
 document.querySelectorAll('[data-kc-img]').forEach(function(e){
   const v=m[e.getAttribute('data-kc-img')];
   if(typeof v==='string'&&v.indexOf(C.SUPABASE_URL)===0){
    const c=e.classList.contains('v2')?'233,169,0':'7,29,73';
    e.style.backgroundImage='linear-gradient(90deg,rgba('+c+',.92) 0%,rgba('+c+',.7) 45%,rgba('+c+',.15) 100%),url("'+encodeURI(v)+'")';
    e.style.backgroundSize='cover';
    e.style.backgroundPosition='center';
   }
  });
 document.querySelectorAll('[data-kc-cob]').forEach(function(e){
   const v=m[e.getAttribute('data-kc-cob')];
   if(typeof v==='string'&&v.indexOf(C.SUPABASE_URL)===0){
    e.style.backgroundImage='url("'+encodeURI(v)+'")';
    e.classList.add('on');
   }
  });
 }).catch(function(){});
}catch(e){}
})();
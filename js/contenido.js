(function(){
var KEY='kc_contenido_v1';
function fin(){document.documentElement.classList.remove('kc-pre')}
try{
 var C=window.KC_CONFIG;
 if(!C||!window.supabase){fin();return}

 function ok(v){return typeof v==='string'&&v.indexOf(C.SUPABASE_URL)===0}
 function cargarImg(e,u,fn){
  if(e.getAttribute('data-kc-u')===u)return;
  var im=new Image();
  im.onload=function(){e.setAttribute('data-kc-u',u);fn()};
  im.src=encodeURI(u);
 }

 function aplicar(m){
  document.querySelectorAll('[data-kc]').forEach(function(e){
   var v=m[e.getAttribute('data-kc')];
   if(typeof v==='string'&&v.trim()&&e.textContent!==v)e.textContent=v;
  });
  document.querySelectorAll('[data-kc-bg]').forEach(function(e){
   var v=m[e.getAttribute('data-kc-bg')];
   if(!ok(v))return;
   cargarImg(e,v,function(){
    e.style.backgroundImage='linear-gradient(90deg,rgba(7,29,73,.92) 0%,rgba(7,29,73,.75) 40%,rgba(7,29,73,.25) 100%),url("'+encodeURI(v)+'")';
    e.style.backgroundSize='cover';
    e.style.backgroundPosition='center';
   });
  });
  document.querySelectorAll('[data-kc-img]').forEach(function(e){
   var v=m[e.getAttribute('data-kc-img')];
   if(!ok(v))return;
   cargarImg(e,v,function(){
    var c=e.classList.contains('v2')?'233,169,0':'7,29,73';
    e.style.backgroundImage='linear-gradient(90deg,rgba('+c+',.92) 0%,rgba('+c+',.7) 45%,rgba('+c+',.15) 100%),url("'+encodeURI(v)+'")';
    e.style.backgroundSize='cover';
    e.style.backgroundPosition='center';
   });
  });
  document.querySelectorAll('[data-kc-cob]').forEach(function(e){
   var v=m[e.getAttribute('data-kc-cob')];
   if(!ok(v))return;
   cargarImg(e,v,function(){
    e.style.backgroundImage='url("'+encodeURI(v)+'")';
    e.classList.add('on');
   });
  });
 }

 var cache=null;
 try{cache=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}
 if(cache&&typeof cache==='object'){aplicar(cache);fin()}

 var db=window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 db.from('contenido').select('clave,valor').then(function(r){
  if(r.error||!r.data){fin();return}
  var m={};
  r.data.forEach(function(x){m[x.clave]=x.valor});
  try{localStorage.setItem(KEY,JSON.stringify(m))}catch(e){}
  aplicar(m);
  fin();
 }).catch(fin);
}catch(e){fin()}
})();
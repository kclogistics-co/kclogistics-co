(function(){
 function hacer(){
  var i=document.getElementById('codigo');
  if(i&&!i.getAttribute('data-qr')){
   i.setAttribute('data-qr','1');
   i.addEventListener('keydown',function(e){
    if(e.key==='Enter'){e.preventDefault();consultar()}
   });
  }
 }
 function consultar(){
  if(window.KC&&KC.rastrear){KC.rastrear();return}
  var b=document.querySelector('[onclick*="rastrear"]');
  if(b)b.click();
 }
 function desdeEnlace(){
  var c=(new URLSearchParams(location.search).get('codigo')||'').trim().toUpperCase();
  if(!/^KC-[A-Z0-9]{4,12}$/.test(c))return;
  var n=0;
  (function intentar(){
   var i=document.getElementById('codigo');
   var listo=i&&((window.KC&&KC.rastrear)||document.querySelector('[onclick*="rastrear"]'));
   if(!listo){if(n++<40)setTimeout(intentar,150);return}
   i.value=c;
   consultar();
   var t=i.closest('.track')||i;
   if(t.scrollIntoView)t.scrollIntoView({block:'center'});
  })();
 }
 hacer();
 desdeEnlace();
})();
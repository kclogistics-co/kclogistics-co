(function(){
 var app=document.querySelector('.app'),side=document.querySelector('.side'),main=document.querySelector('main');
 if(!app||!side||!main||document.querySelector('.mbar'))return;

 var bar=document.createElement('div');bar.className='mbar';
 var bg=document.createElement('button');
 bg.type='button';bg.className='bg';
 bg.setAttribute('aria-label','Abrir menu');bg.setAttribute('aria-expanded','false');
 for(var i=0;i<3;i++)bg.appendChild(document.createElement('span'));
 var logo=document.createElement('img');logo.src='img/logo.webp';logo.alt='K&C Logistics';
 logo.onerror=function(){logo.style.display='none'};
 var tit=document.createElement('b');tit.textContent='Panel K&C';
 bar.appendChild(bg);bar.appendChild(logo);bar.appendChild(tit);
 app.insertBefore(bar,main);

 var vel=document.createElement('div');vel.className='mvel';
 document.body.appendChild(vel);

 function abrir(si){
  document.body.classList.toggle('menu-abierto',si);
  bg.setAttribute('aria-expanded',si?'true':'false');
  bg.setAttribute('aria-label',si?'Cerrar menu':'Abrir menu');
 }
 bg.addEventListener('click',function(){abrir(!document.body.classList.contains('menu-abierto'))});
 vel.addEventListener('click',function(){abrir(false)});
 document.addEventListener('keydown',function(e){if(e.key==='Escape')abrir(false)});
 side.addEventListener('click',function(e){
  if(e.target.closest('#menu button')||e.target.closest('.sidefoot a'))abrir(false);
 });
 window.addEventListener('resize',function(){if(window.innerWidth>900)abrir(false)});
})();
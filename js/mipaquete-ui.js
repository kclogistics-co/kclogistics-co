(function(){
const C=window.KC_CONFIG;
if(!C||!window.supabase)return;
const db=window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_KEY);
const $=i=>document.getElementById(i);
const money=n=>'$'+Number(n||0).toLocaleString('es-CO');
let admin=false;

function el(t,a,...k){
 const e=document.createElement(t);
 if(a)for(const x in a){
  if(x==='on'){for(const v in a.on)e.addEventListener(v,a.on[v])}
  else if(x==='class')e.className=a[x];
  else e.setAttribute(x,a[x]);
 }
 k.flat(2).forEach(c=>{if(c===null||c===undefined||c===false)return;e.append(c instanceof Node?c:String(c))});
 return e;
}
const aviso=(m,t,ok)=>{m.textContent=t;m.className='msg '+(ok?'ok':'err')};
async function api(c){
 const s=await db.auth.getSession();
 const r=await fetch('/api/mp',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+s.data.session.access_token},body:JSON.stringify(c)});
 let d=null;try{d=await r.json()}catch(e){}
 return {ok:r.ok,data:d||{}};
}
function err(d){
 let t=d.error||'Error desconocido';
 if(d.detalle)t+=' - '+(typeof d.detalle==='string'?d.detalle:JSON.stringify(d.detalle)).slice(0,300);
 return t;
}
function campo(l,n,v,t){
 const i=el('input',{name:n,type:t||'text'});
 i.value=(v===undefined||v===null)?'':v;
 return el('label',null,l,i);
}

function contenido(p,dO,dD,sec){
 const m=el('div',{class:'msg'});
 if(p.mp_code){
  const b=el('button',{class:'btn out',type:'button'},'Actualizar desde mipaquete');
  b.addEventListener('click',async()=>{
   b.disabled=true;
   const r=await api({accion:'sincronizar',pedido_id:p.id});
   b.disabled=false;
   if(!r.ok){aviso(m,err(r.data),false);return}
   if(r.data.encontrado===false){aviso(m,r.data.mensaje,true);return}
   aviso(m,'Estado en mipaquete: '+(r.data.estado_mipaquete||'-')+'. Guía: '+(r.data.guia||'aún no disponible')+'. Cierra y abre el pedido para ver los cambios.',true);
   setTimeout(()=>cargar(sec,p.codigo),600);
  });
  const pdf=/^https:\/\//.test(p.guia_pdf||'')?el('a',{class:'btn',href:p.guia_pdf,target:'_blank',rel:'noopener',style:'text-decoration:none;display:inline-block;margin-right:8px'},'Descargar guía PDF'):null;
  return [el('h3',null,'Mipaquete'),
   el('dl',null,[['Código mipaquete',p.mp_code],['Transportadora',p.transportadora||'-'],['Guía',p.guia||'Aún no disponible']].map(x=>[el('dt',null,x[0]),el('dd',null,x[1])])),
   el('div',{class:'filtros'},pdf,b),m];
 }

 const f=el('form',{class:'fa'});
 const lista=el('div');
 let elegido=null;
 const sel=el('select',{name:'pago'},el('option',{value:'101'},'Pagar con mi saldo de mipaquete'),el('option',{value:'102'},'Descontar el envío del recaudo'));
 const rec=el('input',{type:'checkbox',name:'recoger',style:'width:auto;padding:0;margin:0;flex:none'});
 const bCot=el('button',{class:'btn out',type:'button'},'Cotizar');
 const bCrear=el('button',{class:'btn',type:'button',disabled:'disabled'},'Generar guía');
 f.append(
  el('h3',null,'Generar guía con mipaquete'),
  el('div',{class:'g2'},
   campo('Dirección de recogida (del vendedor)','dir',''),
   campo('Valor declarado ($)','valor',Number(p.recaudo)>0?Number(p.recaudo):50000,'number'),
   campo('Peso (kg)','peso',1,'number'),
   campo('Alto (cm)','alto',10,'number'),
   campo('Ancho (cm)','ancho',10,'number'),
   campo('Largo (cm)','largo',10,'number'),
   campo('Código DANE origen','daneO',dO),
   campo('Código DANE destino','daneD',dD),
   el('label',null,'Forma de pago',sel),
   el('label',{style:'flex-direction:row;align-items:center;gap:8px'},rec,'Solicitar recogida en la dirección del vendedor')),
  el('div',{class:'filtros'},bCot,bCrear),lista,m);
 f.addEventListener('submit',e=>e.preventDefault());

 const datos=()=>{const x=f.elements;return {pedido_id:p.id,daneOrigen:x.daneO.value.trim(),daneDestino:x.daneD.value.trim(),peso:x.peso.value,alto:x.alto.value,ancho:x.ancho.value,largo:x.largo.value,valorDeclarado:x.valor.value,pago:x.pago.value,recoger:x.recoger.checked,direccionRecogida:x.dir.value.trim()}};

 bCot.addEventListener('click',async()=>{
  bCot.disabled=true;elegido=null;bCrear.disabled=true;lista.replaceChildren();m.className='msg';
  const r=await api(Object.assign({accion:'cotizar'},datos()));
  bCot.disabled=false;
  if(!r.ok){aviso(m,err(r.data),false);return}
  const l=(r.data.lista||[]).slice().sort((a,b)=>(a.costo+a.comision)-(b.costo+b.comision));
  if(!l.length){aviso(m,'Mipaquete no tiene transportadoras para esta ruta.',false);return}
  lista.replaceChildren(el('p',{class:'cuenta'},'Elige una opción. El costo para K&C incluye la comisión de recaudo si el pedido es contra entrega.'),
   ...l.map(o=>{
    const r=el('input',{type:'radio',name:'emp',style:'width:auto;padding:0;margin:0;flex:none'});
    r.addEventListener('change',()=>{elegido=o.id;bCrear.disabled=false});
    const dias=Math.max(1,Math.ceil((Number(o.minutos)||1440)/1440));
    return el('label',{style:'flex-direction:row;align-items:center;gap:8px;padding:8px 0'},r,o.empresa+' - '+money(o.costo)+(o.comision?' + recaudo '+money(o.comision):'')+' - '+dias+' día(s) - calificación '+(o.score||'-'));
   }));
 });

 bCrear.addEventListener('click',async()=>{
  if(!elegido)return;
  if(!confirm('Esto crea un envío REAL en mipaquete y puede cobrarte. ¿Continuar?'))return;
  bCrear.disabled=true;
  const r=await api(Object.assign({accion:'crear',empresa:elegido},datos()));
  if(!r.ok){bCrear.disabled=false;aviso(m,err(r.data),false);return}
  aviso(m,'Envío creado. Código mipaquete '+r.data.mp_code+' con '+r.data.transportadora+'. La guía puede tardar unos minutos: abre el pedido y pulsa Actualizar.',true);
  setTimeout(()=>cargar(sec,p.codigo),1500);
 });
 return [f];
}

async function cargar(sec,cod){
 const r=await db.from('pedidos').select('*').eq('codigo',cod).maybeSingle();
 const p=r.data;
 if(!p){sec.remove();return}
 const [o,d]=await Promise.all([db.rpc('dane_de',{p_ciudad:p.origen}),db.rpc('dane_de',{p_ciudad:p.destino})]);
 sec.replaceChildren(...contenido(p,o.data||'',d.data||'',sec));
}

function vigilar(){
 const mb=$('mb');
 if(!mb)return;
 new MutationObserver(()=>{
  if(!admin||mb.querySelector('.mpq'))return;
  const h=mb.querySelector('.dh h2');
  if(!h)return;
  const m=/^KC-[A-Z0-9]+$/i.exec((h.textContent||'').trim());
  if(!m)return;
  const sec=el('section',{class:'caja mpq'},el('p',{class:'cuenta'},'Cargando mipaquete...'));
  mb.append(sec);
  cargar(sec,m[0]);
 }).observe(mb,{childList:true});
}

(async()=>{
 const s=await db.auth.getSession();
 if(!s.data.session)return;
 const r=await db.from('profiles').select('rol').eq('id',s.data.session.user.id).maybeSingle();
 admin=!!(r.data&&r.data.rol==='admin');
 if(admin)vigilar();
})();
})();
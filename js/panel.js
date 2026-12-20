(function(){
const C=window.KC_CONFIG;
const db=window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_KEY);
const $=i=>document.getElementById(i);
const ESTADOS=['Solicitud recibida','Gu\u00eda generada','Pedido recogido','En tránsito','En bodega de destino','En distribución','Entregado','Novedad','Devuelto','Gu\u00eda cancelada'];
const FLUJO=ESTADOS.slice(0,6);
const CLS={'Solicitud recibida':'g','Pedido recogido':'b','En tránsito':'b','En bodega de destino':'b','En distribución':'o','Entregado':'v','Novedad':'r','Devuelto':'r','Gu\u00eda generada':'b','Gu\u00eda cancelada':'r'};
const CERRADOS=['Entregado','Devuelto','Novedad','Gu\u00eda cancelada'];
let user=null,perfil=null,admin=false,pedidos=[],usuarios=[],vista='resumen',filtro={q:'',e:''};

const TRANSP=[
 {n:'Servientrega',u:'https://www.servientrega.com/wps/portal/rastreo-envio/'},
 {n:'Coordinadora'},{n:'Interrapidisimo'},{n:'Envia'},{n:'Deprisa'},{n:'TCC'},{n:'Mipaquete'},{n:'Otra'}
];
async function notificar(id){
 try{
  const s=await db.auth.getSession();
  await fetch('/api/notificar',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+s.data.session.access_token},body:JSON.stringify({pedido_id:id})});
 }catch(e){}
}
function telWa(t){const d=String(t||'').replace(/\D/g,'');return d.length===10?'57'+d:d}
function wa(tel,txt){return 'https://wa.me/'+telWa(tel)+'?text='+encodeURIComponent(txt)}
function campoTransp(p){const i=el('input',{name:'transp',type:'text',list:'lt',autocomplete:'off'});if(p.transportadora)i.value=p.transportadora;return i}
function enlaceGuia(p){
 const t=TRANSP.find(x=>x.n===p.transportadora);
 if(!p.guia||!t||!t.u)return el('span');
 return el('p',{class:'cuenta'},'Rastreo oficial de '+t.n+': ',el('a',{href:t.u,target:'_blank',rel:'noopener'},'abrir página'),' (guía '+p.guia+')');
}
function avisos(p){
 const base='tu pedido '+p.codigo+' de K&C Logistics está: '+p.estado+'.'+(p.guia?' Guía '+(p.transportadora||'')+' '+p.guia+'.':'')+' Consúltalo con tu código en '+location.origin;
 return el('div',{class:'fa'},
  el('h3',null,'Avisos por WhatsApp'),
  el('p',{class:'cuenta'},'Se abre WhatsApp con el mensaje listo, solo pulsas enviar.'),
  el('div',{class:'filtros'},
   el('a',{class:'btn',style:'text-decoration:none',href:wa(p.tel_destino,'Hola '+p.destinatario+', '+base),target:'_blank',rel:'noopener'},'Avisar al destinatario'),
   el('a',{class:'btn',style:'text-decoration:none',href:wa(p.telefono,'Hola '+p.vendedor+', '+base),target:'_blank',rel:'noopener'},'Avisar al vendedor')));
}
async function cajaTarifas(){
 const r=await db.from('tarifas').select('ciudad,costo').order('ciudad');
 const orig=(r.data||[]).map(x=>x.ciudad);
 const ta=el('textarea',{rows:'12',style:'font-family:monospace'});
 ta.value=(r.data||[]).map(x=>x.ciudad+' = '+Number(x.costo)).join('\n');
 const m=el('div',{class:'msg'});
 const f=el('form',{class:'fa'},
  el('p',{class:'cuenta'},'Una ciudad por línea: ciudad = costo que te cobra la transportadora. La línea "otras" aplica a las ciudades que no estén en la lista. Escribe las ciudades sin tildes y los valores sin puntos.'),
  ta,m,el('button',{class:'btn',type:'submit'},'Guardar tarifario'));
 f.addEventListener('submit',async e=>{
  e.preventDefault();
  const rows=[];
  ta.value.split('\n').forEach(l=>{
   const i=l.lastIndexOf('=');
   if(i<1)return;
   const c=l.slice(0,i).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ');
   const v=Number(l.slice(i+1).replace(/[^0-9]/g,''));
   if(c&&v>=0&&!rows.some(x=>x.ciudad===c))rows.push({ciudad:c,costo:v});
  });
  if(!rows.some(x=>x.ciudad==='otras')){m.textContent='Falta la línea "otras = valor".';m.className='msg err';return}
  const u=await db.from('tarifas').upsert(rows);
  if(u.error){m.textContent='No se pudo guardar: '+u.error.message;m.className='msg err';return}
  for(const c of orig.filter(c=>!rows.some(x=>x.ciudad===c))){await db.from('tarifas').delete().eq('ciudad',c)}
  m.textContent='Tarifario guardado. Se aplica a los pedidos nuevos.';m.className='msg ok';
 });
 return caja('Tarifario de fletes por ciudad',f);
}
function vConfig(){
 const z=el('div');
 (async()=>{
  const r=await db.from('config').select('clave,valor');
  const cfg={};(r.data||[]).forEach(x=>{cfg[x.clave]=Number(x.valor)});
  const f=el('form',{class:'fa'});
  const m=el('div',{class:'msg'});
  const c=(l,n)=>{const i=el('input',{name:n,type:'number',step:'0.01',min:'0'});i.value=cfg[n]!==undefined?cfg[n]:0;return el('label',null,l,i)};
  f.append(
   el('div',{class:'g2'},c('Comisión sobre el flete (%)','comision_flete_pct'),c('Comisión fija por pedido ($)','comision_fija'),c('Comisión sobre el recaudo contra entrega (%)','comision_cod_pct')),
   m,el('button',{class:'btn',type:'submit'},'Guardar tarifas'));
  f.addEventListener('submit',async e=>{
   e.preventDefault();
   const x=f.elements;
   const rows=['comision_flete_pct','comision_fija','comision_cod_pct'].map(k=>({clave:k,valor:Number(x[k].value||0)}));
   const u=await db.from('config').upsert(rows);
   m.textContent=u.error?'No se pudo guardar: '+u.error.message:'Tarifas guardadas. Se aplican a los pedidos nuevos y a los que cambien de flete.';
   m.className='msg '+(u.error?'err':'ok');
  });
  z.replaceChildren(caja('Comisión automática por pedido',el('p',{class:'cuenta'},'La comisión de K&C se calcula sola al registrar el pedido y cada vez que cambia el flete. Si la escribes a mano en un pedido, se respeta.'),f),await cajaTarifas());
 })();
 return z;
}
const money=n=>'$'+Number(n||0).toLocaleString('es-CO');
const fecha=d=>new Date(d).toLocaleDateString('es-CO',{day:'2-digit',month:'short',year:'numeric'});
const suma=(a,f)=>a.reduce((s,p)=>s+Number(f(p)||0),0);
const com=p=>{const c=p.comisiones;const m=Array.isArray(c)?(c[0]&&c[0].monto):(c&&c.monto);return Number(m||0)};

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
const badge=e=>el('span',{class:'bd '+(CLS[e]||'g')},e);
const kpi=(l,v,h)=>el('div',{class:'kpi'},el('span',null,l),el('b',null,v),h?el('small',null,h):null);
const caja=(t,...c)=>el('section',{class:'caja'},t?el('h3',null,t):null,...c);

function tabla(lista,cols,alClick){
 if(!lista.length)return el('p',{class:'vacio'},'No hay registros para mostrar.');
 const h=el('tr');
 cols.forEach(c=>h.append(el('th',null,c[0])));
 const b=el('tbody');
 lista.forEach(r=>{
  const tr=el('tr',alClick?{class:'clic',on:{click:()=>alClick(r)}}:null);
  cols.forEach(c=>tr.append(el('td',null,c[1](r))));
  b.append(tr);
 });
 return el('div',{class:'tw'},el('table',null,el('thead',null,h),b));
}

const colsPed=()=>[
 ['Código',p=>el('b',null,p.codigo)],
 ['Fecha',p=>fecha(p.created_at)],
 ...(admin?[['Vendedor',p=>p.vendedor]]:[]),
 ['Destinatario',p=>p.destinatario],
 ['Ruta',p=>p.origen+' a '+p.destino],
 ['Servicio',p=>p.servicio==='Pago contra entrega'?'Contra entrega':'Normal'],
 ['Recaudo',p=>Number(p.recaudo)>0?money(p.recaudo):'-'],
 ...(admin?[['Guía',p=>p.guia||el('span',{class:'mut'},'Pendiente')]]:[]),
 ['Estado',p=>badge(p.estado)]
];

function abrir(nodo){
 $('mb').replaceChildren(el('button',{class:'x','aria-label':'Cerrar',on:{click:cerrar}},'×'),nodo);
 $('modal').classList.add('on');
}
function cerrar(){$('modal').classList.remove('on')}
$('modal').addEventListener('click',e=>{if(e.target===$('modal'))cerrar()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')cerrar()});

function detalle(p){
 const c=el('div');
 c.append(el('div',{class:'dh'},el('div',null,el('h2',null,p.codigo),el('p',{class:'mut'},'Registrado el '+fecha(p.created_at))),badge(p.estado)));
 if(FLUJO.includes(p.estado)){
  const i=FLUJO.indexOf(p.estado);
  c.append(el('ol',{class:'step'},FLUJO.map((e,n)=>el('li',{class:n<=i?'on':''},el('i'),el('span',null,e)))));
 }
 const info=[
  ['Vendedor',p.vendedor+' - '+p.telefono],
  ['Destinatario',p.destinatario+' - '+p.tel_destino],
  ['Dirección',p.direccion+', '+p.destino],
  ['Origen',p.origen],
  ['Servicio',p.servicio],
  ['Valor a recaudar',money(p.recaudo)],
  ['Producto',p.producto||'-'],
  ...(admin?[['Transportadora',p.transportadora||'Por asignar'],['Guía',p.guia||'Por asignar']]:[]),
  
  [admin?'Flete (costo transportadora)':'Costo del envío',money(admin?p.flete:p.precio_envio)]
 ];
 if(p.estado==='Novedad'&&p.novedad_nota)c.append(el('div',{style:'margin:14px 0;padding:12px 14px;border-left:4px solid #c0392b;background:#fdecea;border-radius:8px;color:#16213a'},el('b',null,'Novedad: '),p.novedad_nota));
c.append(el('dl',null,info.map(x=>[el('dt',null,x[0]),el('dd',null,x[1])])));
 if(p.imagen_url)c.append(el('img',{class:'prod',src:p.imagen_url,alt:'Producto'}));
 if(admin){c.append(enlaceGuia(p));c.append(avisos(p));c.append(formAdmin(p))}
  c.append(accionesPedido(p));
 c.append(botonGuia(p));
  abrir(c);
}

function accionesPedido(p){
 const w=el('div');
 const bloqueado=p.estado==='Entregado'||p.recaudo_recibido===true;
 const puedeEditar=admin||p.estado==='Solicitud recibida';
 const puedeBorrar=admin?!bloqueado:p.estado==='Solicitud recibida';
 if(!puedeEditar&&!puedeBorrar)return w;
 const m=el('div',{class:'msg'});
 const err=t=>{m.textContent=t;m.className='msg err'};
 const fila=el('div',{class:'filtros',style:'margin-top:18px'});
 const zona=el('div');
 if(puedeEditar){
  fila.append(el('button',{class:'btn out',type:'button',on:{click:()=>{
   const f=el('form',{class:'fa'});
   const campo=(l,n,v,req)=>{const i=el('input',{name:n,type:'text'});i.value=v||'';if(req)i.required=true;return el('label',null,l,i)};
   const sv=el('select',{name:'servicio'},el('option',null,'Env\u00edo normal'),el('option',null,'Pago contra entrega'));
   sv.value=p.servicio;
   const rc=el('input',{name:'recaudo',type:'number'});rc.min='0';rc.value=p.recaudo||0;
   f.append(
    el('h3',null,'Editar pedido'),
    el('div',{class:'g2'},
     campo('Destinatario','destinatario',p.destinatario,true),
     campo('Tel\u00e9fono del destinatario','tel_destino',p.tel_destino,true),
     campo('Direcci\u00f3n','direccion',p.direccion,true),
     campo('Ciudad de destino','destino',p.destino,true),
     el('label',null,'Servicio',sv),
     el('label',null,'Valor a recaudar ($)',rc),
     el('label',{class:'full'},'Producto',(()=>{const i=el('input',{name:'producto',type:'text'});i.value=p.producto||'';return i})())
    ),
    el('button',{class:'btn',type:'submit'},'Guardar edici\u00f3n')
   );
   f.addEventListener('submit',async e=>{
    e.preventDefault();
    const x=f.elements,b=f.querySelector('button');
    b.disabled=true;
    const cod=x.servicio.value==='Pago contra entrega';
    const r=await db.from('pedidos').update({
     destinatario:x.destinatario.value.trim(),tel_destino:x.tel_destino.value.trim(),
     direccion:x.direccion.value.trim(),destino:x.destino.value.trim(),
     servicio:x.servicio.value,recaudo:cod?Number(x.recaudo.value||0):0,
     producto:x.producto.value.trim()
    }).eq('id',p.id).select('id');
    b.disabled=false;
    if(r.error){err('No se pudo guardar: '+r.error.message);return}
    if(!r.data||!r.data.length){err('No tienes permiso para editar este pedido o ya cambi\u00f3 de estado.');return}
    await cargar();cerrar();render();
   });
   zona.replaceChildren(f);
  }}},'Editar pedido'));
 }
 if(puedeBorrar){
  fila.append(el('button',{class:'btn out',type:'button',style:'border-color:#d92d20;color:#a3241b',on:{click:async()=>{
   if(!confirm('\u00bfEliminar el pedido '+p.codigo+'? Esta acci\u00f3n no se puede deshacer y borra su historial.'))return;
   const r=await db.from('pedidos').delete().eq('id',p.id).select('id');
   if(r.error){err('No se pudo eliminar: '+r.error.message);return}
   if(!r.data||!r.data.length){err('No tienes permiso para eliminar este pedido.');return}
   await cargar();cerrar();render();
  }}},'Eliminar pedido'));
 }
 if(admin&&bloqueado)w.append(el('p',{class:'cuenta'},'Este pedido est\u00e1 entregado o con recaudo recibido y no se puede eliminar.'));
 w.append(fila,m,zona);
 return w;
}
const P128='212222,222122,222221,121223,121322,131222,122213,122312,132212,221213,221312,231212,112232,122132,122231,113222,123122,123221,223211,221132,221231,213212,223112,312131,311222,321122,321221,312212,322112,322211,212123,212321,232121,111323,131123,131321,112313,132113,132311,211313,231113,231311,112133,112331,132131,113123,113321,133121,313121,211331,231131,213113,213311,213131,311123,311321,331121,312113,312311,332111,314111,221411,431111,111224,111422,121124,121421,141122,141221,112214,112412,122114,122411,142112,142211,241211,221114,413111,241112,134111,111242,121142,121241,114212,124112,124211,411212,421112,421211,212141,214121,412121,111143,111341,131141,114113,114311,411113,411311,113141,114131,311141,411131,211412,211214,211232,2331112'.split(',');
function code128(txt){
 const s=String(txt).replace(/[^\x20-\x7e]/g,'');
 const v=[104];
 for(let i=0;i<s.length;i++)v.push(s.charCodeAt(i)-32);
 let sum=104;
 for(let i=1;i<v.length;i++)sum+=v[i]*i;
 v.push(sum%103);v.push(106);
 let x=10,rects='';
 v.forEach(k=>{const pat=P128[k];for(let i=0;i<pat.length;i++){const w=Number(pat[i]);if(i%2===0)rects+='<rect x="'+x+'" y="0" width="'+w+'" height="60"/>';x+=w}});
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(x+10)+' 60" preserveAspectRatio="none" style="width:100%;height:60px"><rect x="0" y="0" width="'+(x+10)+'" height="60" fill="#fff"/>'+rects+'</svg>';
}
const normC=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function esLocal(p){
 const o=normC(p.origen),d=normC(p.destino);
 return o.includes('pereira')&&(d.includes('pereira')||d.includes('dosquebradas'));
}
function urlSeg(c){return location.origin+'/?codigo='+encodeURIComponent(c)}
function qrObj(c){try{if(typeof qrcode!=='function')return null;const q=qrcode(0,'L');q.addData(urlSeg(c));q.make();return q}catch(e){return null}}
function qrHtml(c){const q=qrObj(c);if(!q)return '';return '<div class="qr">'+q.createSvgTag(3,9)+'<small>Escanea para rastrear</small></div>'}
function guiaLocal(p){
 const h=s=>String(s===null||s===undefined?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const zona=String(p.destino||'').trim()||'-';
 const cod=p.servicio==='Pago contra entrega';
 const fg=new Date().toLocaleString('es-CO');
 const caja=(t,v,c)=>'<div class="c '+(c||'')+'"><small>'+t+'</small><b>'+v+'</b></div>';
 const css='@page{size:100mm 150mm;margin:4mm}*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif;font-size:11px;color:#000}.g{border:2px solid #000}.f{display:flex}.c{flex:1;border:1px solid #000;padding:4px 6px;text-align:center}.c small{display:block;font-size:9px;text-transform:uppercase}.c b{display:block;font-size:12px}.l{text-align:left}.mar{background:#071d49;color:#fff;padding:6px 8px;font-weight:700;font-size:16px;flex:1;display:flex;align-items:center;gap:8px}.mar img{height:30px;background:#fff;border-radius:4px}.cod{text-align:center;font-size:18px;font-weight:700;letter-spacing:1px;margin:2px 0 6px}.bc{padding:6px 10px 0;text-align:center}.qr{flex:none;text-align:center}.qr svg{width:74px;height:74px;display:block;margin:0 auto}.qr small{display:block;font-size:7px}';
 const html='<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Gu\u00eda '+h(p.codigo)+'</title><style>'+css+'</style></head><body><div class="g">'
  +'<div class="f"><div class="mar"><img src="'+location.origin+'/img/logo.webp" alt="" onerror="this.style.display=\'none\'">K&amp;C LOGISTICS</div>'+caja('Fecha generaci\u00f3n',h(fg))+'</div>'
  +'<div class="f">'+caja('N\u00ba de gu\u00eda',h(p.codigo))+caja('Zona',h(zona))+'</div>'
  +'<div class="f">'+caja('Remitente',h(p.vendedor))+caja('Total a recaudar',cod?h(money(p.recaudo)):'Sin recaudo')+'</div>'
  +'<div class="f">'+caja('Celular remitente',h(p.telefono))+caja('Ciudad de origen',h(p.origen))+'</div>'
  +'<div class="bc" style="display:flex;align-items:center;gap:8px"><div style="flex:1;min-width:0">'+code128(p.codigo)+'<div class="cod">'+h(p.codigo)+'</div></div>'+qrHtml(p.codigo)+'</div>'
  +'<div class="c l"><small>Destinatario</small><b>'+h(p.destinatario)+'</b></div>'
  +'<div class="f">'+caja('Ciudad',h(p.destino))+caja('Servicio',h(p.servicio))+'</div>'
  +'<div class="c l"><small>Direcci\u00f3n</small><b>'+h(p.direccion)+'</b></div>'
  +'<div class="c l"><small>Tel\u00e9fono</small><b>'+h(p.tel_destino)+'</b></div>'
  +'<div class="c l" style="min-height:60px"><small>Contiene</small><b>'+h(p.producto||'-')+'</b></div>'
  +(p.recoleccion?'<div class="c l"><small>Recolecci\u00f3n</small><b>S\u00ed: '+h(p.direccion_recoleccion)+'</b></div>':'')
  +'<div class="c l" style="min-height:40px"><small>Observaciones</small></div>'
  +'</div></body></html>';
 const w=window.open('','_blank');
 if(!w){alert('El navegador bloque\u00f3 la ventana. Permite las ventanas emergentes para imprimir la gu\u00eda.');return}
 w.document.write(html);w.document.close();
 setTimeout(()=>{w.focus();w.print()},400);
}
function descargarGuia(p){
 const logo=new Image();let listo=false;
 const seguir=()=>{if(listo)return;listo=true;dibujarGuia(p,logo.complete&&logo.naturalWidth>0?logo:null)};
 logo.onload=seguir;logo.onerror=seguir;setTimeout(seguir,2500);
 logo.src='img/logo.webp';
}
function dibujarGuia(p,logo){
 const W=800,H=p.recoleccion?1300:1200,cv=document.createElement('canvas');
 cv.width=W;cv.height=H;
 const g=cv.getContext('2d');
 g.fillStyle='#fff';g.fillRect(0,0,W,H);
 g.strokeStyle='#000';g.lineWidth=3;
 const M=20,IW=W-2*M;
 const txt=(s,x,y,size,bold,color,align)=>{g.font=(bold?'bold ':'')+size+'px Arial';g.fillStyle=color||'#000';g.textAlign=align||'left';g.fillText(s,x,y)};
 const ajusta=(s,max,size,bold)=>{let z=size;g.font=(bold?'bold ':'')+z+'px Arial';while(z>12&&g.measureText(s).width>max){z-=1;g.font=(bold?'bold ':'')+z+'px Arial'}return z};
 const lineas=(s,max,size,bold)=>{g.font=(bold?'bold ':'')+size+'px Arial';const out=[];let l='';String(s||'').split(/\s+/).forEach(w=>{const q=l?l+' '+w:w;if(g.measureText(q).width>max&&l){out.push(l);l=w}else l=q});if(l)out.push(l);return out};
 const celda=(x,y,w,h,label,val,izq)=>{
  g.strokeRect(x,y,w,h);
  const cx=izq?x+12:x+w/2,al=izq?'left':'center';
  txt(String(label).toUpperCase(),cx,y+24,16,false,'#333',al);
  const v=String(val===null||val===undefined?'':val);
  const z=ajusta(v,w-24,26,true);
  txt(v,cx,y+h-16,z,true,'#000',al);
 };
 const bloque=(x,y,w,h,label,val)=>{
  g.strokeRect(x,y,w,h);
  txt(String(label).toUpperCase(),x+12,y+24,16,false,'#333','left');
  lineas(val,w-24,24,true).slice(0,5).forEach((l,i)=>txt(l,x+12,y+56+i*32,24,true,'#000','left'));
 };
 const cod=p.servicio==='Pago contra entrega';
 const zona=String(p.destino||'').trim()||'-';
 const mitad=IW/2;
 let y=M;
 g.fillStyle='#071d49';g.fillRect(M,y,mitad,80);g.strokeRect(M,y,mitad,80);
 if(logo){g.fillStyle='#fff';g.fillRect(M+8,y+8,110,64);const r2=Math.min(110/logo.naturalWidth,64/logo.naturalHeight);const lw=logo.naturalWidth*r2,lh=logo.naturalHeight*r2;g.drawImage(logo,M+8+(110-lw)/2,y+8+(64-lh)/2,lw,lh);txt('K&C LOGISTICS',M+132,y+50,26,true,'#fff','left')}else{txt('K&C LOGISTICS',M+16,y+52,34,true,'#fff','left')}
 celda(M+mitad,y,mitad,80,'Fecha generaci\u00f3n',new Date().toLocaleString('es-CO'));
 y+=80;
 celda(M,y,mitad,80,'N\u00ba de gu\u00eda',p.codigo);celda(M+mitad,y,mitad,80,'Zona',zona);y+=80;
 celda(M,y,mitad,80,'Remitente',p.vendedor);celda(M+mitad,y,mitad,80,'Total a recaudar',cod?money(p.recaudo):'Sin recaudo');y+=80;
 celda(M,y,mitad,80,'Celular remitente',p.telefono);celda(M+mitad,y,mitad,80,'Ciudad de origen',p.origen);y+=80;
 g.strokeRect(M,y,IW,190);
 const v=[104],s=String(p.codigo).replace(/[^\x20-\x7e]/g,'');
 for(let i=0;i<s.length;i++)v.push(s.charCodeAt(i)-32);
 let sum=104;for(let i=1;i<v.length;i++)sum+=v[i]*i;
 v.push(sum%103);v.push(106);
 let tw=20;v.forEach(k=>{String(P128[k]).split('').forEach(d=>{tw+=Number(d)})});
 const esc=(IW-250)/tw;let x=M+30+10*esc;
 g.fillStyle='#000';
 v.forEach(k=>{const pat=String(P128[k]);for(let i=0;i<pat.length;i++){const w=Number(pat[i])*esc;if(i%2===0)g.fillRect(x,y+14,w,120);x+=w}});
 txt(p.codigo,W/2-60,y+174,34,true,'#000','center');
  {const qr=qrObj(p.codigo);if(qr){const n=qr.getModuleCount(),c=Math.max(1,Math.floor(150/n)),sz=c*n,ox=W-M-sz-14,oy=y+14;g.fillStyle='#fff';g.fillRect(ox-6,oy-6,sz+12,sz+12);g.fillStyle='#000';for(let r=0;r<n;r++)for(let k=0;k<n;k++)if(qr.isDark(r,k))g.fillRect(ox+k*c,oy+r*c,c,c);txt('ESCANEA',ox+sz/2,oy+sz+18,14,true,'#000','center')}}
 y+=190;
 bloque(M,y,IW,80,'Destinatario',p.destinatario);y+=80;
 celda(M,y,mitad,80,'Ciudad',p.destino);celda(M+mitad,y,mitad,80,'Servicio',p.servicio);y+=80;
 bloque(M,y,IW,100,'Direcci\u00f3n',p.direccion);y+=100;
 bloque(M,y,IW,80,'Tel\u00e9fono',p.tel_destino);y+=80;
 bloque(M,y,IW,170,'Contiene',p.producto||'-');y+=170;
 if(p.recoleccion){bloque(M,y,IW,100,'Recolecci\u00f3n','S\u00ed: '+(p.direccion_recoleccion||''));y+=100}
  bloque(M,y,IW,130,'Observaciones','');
 cv.toBlob(b=>{
  if(!b){alert('No se pudo generar la imagen de la gu\u00eda.');return}
  const a=document.createElement('a');
  a.href=URL.createObjectURL(b);a.download='guia-'+p.codigo+'.png';
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 },'image/png');
}
function botonGuia(p){
 return el('div',{class:'filtros',style:'margin-top:18px'},
  el('button',{class:'btn',type:'button',on:{click:()=>guiaLocal(p)}},'Imprimir gu\u00eda'),
  el('button',{class:'btn out',type:'button',on:{click:()=>descargarGuia(p)}},'Descargar gu\u00eda'));
}
function formAdmin(p){
 const f=el('form',{class:'fa'});
 const campo=(l,n,t,v)=>{
  const i=el('input',{name:n,type:t});
  if(v!==null&&v!==undefined)i.setAttribute('value',v);
  if(t==='number')i.min='0';
  return el('label',null,l,i);
 };
 const sel=el('select',{name:'estado'},ESTADOS.map(e=>el('option',{value:e},e)));
 sel.value=p.estado;sel.addEventListener('change',function(){var w=document.getElementById('wnov');if(w)w.style.display=sel.value==='Novedad'?'':'none'});
 const m=el('div',{class:'msg'});
 f.append(
  el('h3',null,'Gestión del pedido'),
  el('div',{class:'g2'},
   el('label',null,'Estado',sel),
   el('label',null,'Transportadora',campoTransp(p),el('datalist',{id:'lt'},TRANSP.map(t=>el('option',{value:t.n})))),
   campo('Número de guía','guia','text',p.guia),
   campo('Flete ($)','flete','number',p.flete),
   campo('Comisión K&C ($)','comision','number',com(p)),el('label',{id:'wnov',style:'grid-column:1/-1'+(p.estado==='Novedad'?'':';display:none')},'Nota de la novedad (la ve el vendedor)',el('textarea',{name:'novedad_nota',rows:3,maxlength:500,placeholder:'Escribe que paso con el pedido'},p.novedad_nota||''))
  ),
  m,
  el('button',{class:'btn',type:'submit'},'Guardar cambios')
 );
 f.addEventListener('submit',async e=>{
  e.preventDefault();
  const b=f.querySelector('button'),x=f.elements;
  b.disabled=true;
  const r=await db.from('pedidos').update({
   estado:x.estado.value,
   transportadora:x.transp.value.trim()||null,
   guia:x.guia.value.trim()||null,
   flete:Number(x.flete.value||0),novedad_nota:x.estado.value==='Novedad'?(x.novedad_nota.value.trim()||null):null
  }).eq('id',p.id);
  let err=r.error;
  if(!err){
   const r2=Number(x.comision.value||0)===com(p)?{error:null}:await db.from('comisiones').upsert({pedido_id:p.id,monto:Number(x.comision.value||0)});
   err=r2.error;
  }
  b.disabled=false;
  if(err){m.textContent='No se pudo guardar: '+err.message;m.className='msg err';return}
  if(p.estado!==x.estado.value)notificar(p.id);await cargar();cerrar();render();
 });
 return f;
}

function vResumen(){
 const ent=pedidos.filter(p=>p.estado==='Entregado');
 const proc=pedidos.filter(p=>!CERRADOS.includes(p.estado));
 const k=el('div',{class:'kpis'});
 if(admin){
  k.append(
   kpi('Pedidos totales',pedidos.length,proc.length+' en proceso'),
   kpi('Usuarios registrados',usuarios.length,usuarios.filter(u=>u.rol==='admin').length+' administrador(es)'),
   kpi('Comisiones ganadas',money(suma(ent,com)),'Pedidos entregados'),
   kpi('Comisiones por ganar',money(suma(proc,com)),'Pedidos en proceso'),
   kpi('Recaudo entregado',money(suma(ent,p=>p.recaudo)),'Pago contra entrega')
  );
 }else{
  k.append(
   kpi('Pedidos totales',pedidos.length),
   kpi('En proceso',proc.length),
   kpi('Entregados',ent.length),
   kpi('Recaudo entregado',money(suma(ent,p=>p.recaudo))),
   kpi('Recaudo por cobrar',money(suma(proc,p=>p.recaudo)),'Pedidos en proceso')
  );
 }
 const cuenta=e=>pedidos.filter(p=>p.estado===e).length;
 const mx=Math.max(1,...ESTADOS.map(cuenta));
 return [
  k,
  caja('Pedidos por estado',el('div',{class:'bars'},ESTADOS.map(e=>el('div',{class:'bar'},el('span',null,e),el('div',{class:'tr'},el('i',{style:'width:'+(cuenta(e)/mx*100)+'%'})),el('b',null,cuenta(e)))))),
  caja('Últimos pedidos',tabla(pedidos.slice(0,6),colsPed(),detalle))
 ];
}

function vPedidos(){
 const q=el('input',{type:'search',placeholder:'Buscar por código, destinatario, ciudad o guía'});
 q.value=filtro.q;
 const s=el('select',null,el('option',{value:''},'Todos los estados'),ESTADOS.map(e=>el('option',{value:e},e)));
 s.value=filtro.e;
 const zona=el('div');
 const pintar=()=>{
  filtro.q=q.value;filtro.e=s.value;
  const t=q.value.trim().toLowerCase();
  const l=pedidos.filter(p=>(!s.value||p.estado===s.value)&&(!t||[p.codigo,p.destinatario,p.destino,p.origen,p.guia,p.vendedor].some(x=>(x||'').toLowerCase().includes(t))));
  zona.replaceChildren(el('p',{class:'cuenta'},l.length+(l.length===1?' pedido':' pedidos')),tabla(l,colsPed(),detalle));
 };
 q.addEventListener('input',pintar);
 s.addEventListener('change',pintar);
 pintar();
 return [el('div',{class:'filtros'},q,s),caja(null,zona)];
}

function vNuevo(){
 const f=el('form',{class:'fa'});
 const m=el('div',{class:'msg'});
 const c=(l,n,o)=>{
  o=o||{};
  const i=el(o.area?'textarea':'input',{name:n});
  if(!o.area)i.type=o.t||'text';
  if(o.v!==undefined)i.setAttribute('value',o.v);
  if(o.req)i.required=true;
  if(o.min!==undefined)i.min=o.min;
  return el('label',{class:o.full?'full':''},l,i);
 };
 const sv=el('select',{name:'servicio'},el('option',null,'Envío normal'),el('option',null,'Pago contra entrega'));
 f.append(
  el('div',{class:'g2'},
   c('Nombre del vendedor','vendedor',{req:true,v:perfil.nombre||''}),
   c('Teléfono del vendedor','telefono',{req:true}),
   c('Nombre del destinatario','destinatario',{req:true}),
   c('Teléfono del destinatario','telDestino',{req:true}),
   c('Ciudad de origen','origen',{req:true,v:'Pereira'}),
   c('Ciudad de destino','destino',{req:true}),
   el('label',null,'Servicio',sv),
   c('Valor a recaudar ($)','recaudo',{t:'number',min:'0',v:'0'}),
   (()=>{const cb=el('input',{type:'checkbox',name:'recoleccion'});cb.style.width='auto';const rd=el('input',{name:'direccion_recoleccion',type:'text'});const w=el('label',{class:'full'},'Direcci\u00f3n de recolecci\u00f3n',rd);w.style.display='none';cb.addEventListener('change',()=>{w.style.display=cb.checked?'flex':'none'});const l=el('label',{class:'full',style:'flex-direction:row;align-items:center;gap:8px'},cb,' Solicitar recolecci\u00f3n');return [l,w]})(),
   c('Dirección de entrega','direccion',{req:true,full:true}),
   c('Descripción del producto','producto',{area:true,full:true}),
   c('Imagen del producto (máximo 3 MB)','imagen',{t:'file',full:true})
  ),
  m,
  el('button',{class:'btn',type:'submit'},'Registrar pedido')
 );
 f.elements.imagen.accept='image/*';
 f.addEventListener('submit',async e=>{
  e.preventDefault();
  const x=f.elements,b=f.querySelector('button');
  b.disabled=true;
  let img=null;
  const file=x.imagen.files[0];
  if(file){
   if(file.size>3e6){m.textContent='La imagen supera los 3 MB.';m.className='msg err';b.disabled=false;return}
   const ruta=user.id+'/'+Date.now()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
   const up=await db.storage.from('productos').upload(ruta,file);
   if(!up.error)img=db.storage.from('productos').getPublicUrl(ruta).data.publicUrl;
  }
  const cod=x.servicio.value==='Pago contra entrega';
  const r=await db.from('pedidos').insert({
   user_id:user.id,vendedor:x.vendedor.value,telefono:x.telefono.value,
   destinatario:x.destinatario.value,tel_destino:x.telDestino.value,
   origen:x.origen.value,destino:x.destino.value,servicio:x.servicio.value,
   recaudo:cod?Number(x.recaudo.value||0):0,direccion:x.direccion.value,
   recoleccion:x.recoleccion.checked,direccion_recoleccion:x.recoleccion.checked?x.direccion_recoleccion.value.trim():null,
    producto:x.producto.value,imagen_url:img
  }).select('codigo').single();
  b.disabled=false;
  if(r.error){m.textContent='No se pudo registrar el pedido: '+r.error.message;m.className='msg err';return}
  m.textContent='Pedido registrado. Tu código es '+r.data.codigo+'. Ya puedes verlo en Mis pedidos.';
  m.className='msg ok';
  f.reset();
  await cargar();
 });
 return caja('Datos del envío',f);
}

function vUsuarios(){
 const ped=id=>pedidos.filter(p=>p.user_id===id);
 return caja('Usuarios registrados ('+usuarios.length+')',tabla(usuarios,[
  ['Nombre',u=>el('b',null,u.nombre||'Sin nombre')],
  ['Correo',u=>u.email||'-'],
  ['Rol',u=>el('span',{class:'bd '+(u.rol==='admin'?'o':'g')},u.rol==='admin'?'Administrador':'Vendedor')],
  ['Registro',u=>fecha(u.created_at)],
  ['Pedidos',u=>ped(u.id).length],
  ['Recaudo entregado',u=>money(suma(ped(u.id).filter(p=>p.estado==='Entregado'),p=>p.recaudo))]
 ]));
}

function vComisiones(){
 const ent=pedidos.filter(p=>p.estado==='Entregado');
 const proc=pedidos.filter(p=>!CERRADOS.includes(p.estado));
 const nombre=id=>{const u=usuarios.find(x=>x.id===id);return u?(u.nombre||u.email):'-'};
 const g={};
 ent.forEach(p=>{const r=g[p.user_id]=g[p.user_id]||{id:p.user_id,n:0,c:0,f:0};r.n++;r.c+=com(p);r.f+=Number(p.flete||0)});
 return [
  el('div',{class:'kpis'},
   kpi('Comisiones ganadas',money(suma(ent,com)),ent.length+' pedidos entregados'),
   kpi('Por ganar',money(suma(proc,com)),proc.length+' en proceso'),
   kpi('Fletes entregados',money(suma(ent,p=>p.flete)))
  ),
  caja('Comisiones por vendedor',tabla(Object.values(g),[
   ['Vendedor',r=>nombre(r.id)],['Entregados',r=>r.n],['Fletes',r=>money(r.f)],['Comisión',r=>el('b',null,money(r.c))]
  ])),
  caja('Detalle por pedido entregado',tabla(ent,[
   ['Código',p=>el('b',null,p.codigo)],['Fecha',p=>fecha(p.created_at)],['Vendedor',p=>p.vendedor],
   ['Guía',p=>p.guia||'-'],['Flete',p=>money(p.flete)],['Comisión',p=>el('b',null,money(com(p)))]
  ],detalle))
 ];
}

function vSitio(){
 const CAMPOS=[
  ['hero_etiqueta','Etiqueta del banner','t'],
  ['hero_titulo','T\u00edtulo del banner','t'],
  ['hero_texto','Texto del banner','a'],
  ['hero_imagen','Imagen del banner','i'],
  ['servicios_titulo','T\u00edtulo de servicios','t'],
  ['servicios_texto','Texto de servicios','a'],
  ['paso1_titulo','Servicio 1: t\u00edtulo','t'],
  ['paso2_titulo','Servicio 2: t\u00edtulo','t'],
  ['paso3_titulo','Servicio 3: t\u00edtulo','t'],
  ['cobertura_titulo','T\u00edtulo de cobertura','t'],
  ['cobertura_ciudades','Ciudades de cobertura','t'],
  ['pedido_titulo','T\u00edtulo de crear pedido','t'],
  ['pedido_texto','Texto de crear pedido','a'],
  ['faq_titulo','T\u00edtulo de preguntas frecuentes','t'],
  ['cta_titulo','T\u00edtulo de cierre','t'],
  ['cta_texto','Texto de cierre','a']
 ];
 const zona=el('div',null,el('p',{class:'vacio'},'Cargando contenido...'));
 (async()=>{
  const rc=await db.from('contenido').select('clave,valor');
  let html='';
  try{html=await (await fetch('index.html',{cache:'no-store'})).text()}catch(e){}
  const pagina=new DOMParser().parseFromString(html,'text/html');
  const guardado={};
  (rc.data||[]).forEach(x=>{guardado[x.clave]=x.valor});
  const base=k=>{const n=pagina.querySelector('[data-kc="'+k+'"]');return n?n.textContent.trim():''};
  const actual=k=>guardado[k]!==undefined?guardado[k]:base(k);
  const f=el('form',{class:'fa'});
  const g=el('div',{class:'g2'});
  const ent={};
  CAMPOS.filter(c=>c[2]!=='i').forEach(c=>{
   const i=el(c[2]==='a'?'textarea':'input',{name:c[0]});
   if(c[2]==='a')i.rows=3;
   i.value=actual(c[0]);
   ent[c[0]]=i;
   g.append(el('label',{class:'full'},c[1],i));
  });
  const vista=el('img',{class:'prod',alt:'Imagen del banner',style:'max-width:360px'});
  const url=guardado.hero_imagen||'';
  if(url&&url.indexOf(C.SUPABASE_URL)===0)vista.src=url;else vista.hidden=true;
  const arch=el('input',{type:'file',accept:'image/*',name:'img'});
 const SERV=[['servicio1_imagen','Servicio 1 (azul, 100%)'],['servicio2_imagen','Servicio 2 (dorado, COD)'],['servicio3_imagen','Servicio 3 (azul oscuro, 1:1)'],['cobertura_imagen','Cobertura: mapa (1200 x 1000 px)']];
 const archS={},vistaS={};
 const secS=el('div',null,el('h3',null,'Im\u00e1genes de servicios (m\u00e1ximo 3 MB, horizontal, 1600 x 800 px)'));
 SERV.forEach(function(s){
  const inp=el('input',{type:'file',accept:'image/*'});
  const pv=el('img',{class:'prod',alt:s[1],style:'max-width:260px'});
  const u=guardado[s[0]]||'';
  if(u&&u.indexOf(C.SUPABASE_URL)===0)pv.src=u;else pv.hidden=true;
  const q=el('button',{class:'btn',type:'button',style:'background:#fff;margin-top:8px'},'Quitar imagen');
  q.addEventListener('click',async function(){
   const r=await db.from('contenido').delete().eq('clave',s[0]);
   if(r.error){aviso('No se pudo quitar la imagen: '+r.error.message);return}
   delete guardado[s[0]];pv.hidden=true;inp.value='';
   aviso('Imagen quitada. El bloque vuelve a su dise\u00f1o original.',true);
  });
  archS[s[0]]=inp;vistaS[s[0]]=pv;
  secS.append(el('div',{style:'margin:14px 0'},el('label',null,s[1],inp),pv,q));
 });
  const m=el('div',{class:'msg'});
  const aviso=(t,ok)=>{m.textContent=t;m.className='msg '+(ok?'ok':'err')};
  const guardar=el('button',{class:'btn',type:'submit'},'Guardar cambios');
  const reset=el('button',{class:'btn',type:'button',style:'background:#fff;margin-left:10px'},'Restablecer todo al original');
  f.append(
   el('h3',null,'Textos'),g,
   el('h3',null,'Imagen del banner (m\u00e1ximo 3 MB, horizontal, 2400 x 1000 px)'),
   el('label',null,'Subir o reemplazar imagen',arch),vista,
   secS,m,guardar,reset
  );
  f.addEventListener('submit',async e=>{
   e.preventDefault();
   guardar.disabled=true;
   const filas=[];
   const ahora=new Date().toISOString();
   for(const k in ent){
    const v=ent[k].value.trim();
    if(v&&v!==actual(k))filas.push({clave:k,valor:v,updated_at:ahora});
   }
   const nuevasS=[];
   for(const s of SERV){
    const fs=archS[s[0]].files[0];
    if(!fs)continue;
    if(!fs.type.startsWith('image/')||fs.size>3e6){aviso('La imagen de '+s[1]+' debe ser una imagen de m\u00e1ximo 3 MB.');guardar.disabled=false;return}
    const rt='servicios/'+s[0]+'-'+Date.now()+'-'+fs.name.replace(/[^a-zA-Z0-9._-]/g,'_');
    const us=await db.storage.from('sitio').upload(rt,fs,{contentType:fs.type});
    if(us.error){aviso('No se pudo subir la imagen de '+s[1]+': '+us.error.message);guardar.disabled=false;return}
    const u2=db.storage.from('sitio').getPublicUrl(rt).data.publicUrl;
    filas.push({clave:s[0],valor:u2,updated_at:ahora});
    nuevasS.push([s[0],u2]);
   }
   const file=arch.files[0];
   let nueva='';
   if(file){
    if(!file.type.startsWith('image/')){aviso('El archivo debe ser una imagen.');guardar.disabled=false;return}
    if(file.size>3e6){aviso('La imagen supera los 3 MB.');guardar.disabled=false;return}
    const ruta='banner/'+Date.now()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
    const up=await db.storage.from('sitio').upload(ruta,file,{contentType:file.type});
    if(up.error){aviso('No se pudo subir la imagen: '+up.error.message);guardar.disabled=false;return}
    nueva=db.storage.from('sitio').getPublicUrl(ruta).data.publicUrl;
    filas.push({clave:'hero_imagen',valor:nueva,updated_at:ahora});
   }
   if(!filas.length){aviso('No hay cambios para guardar.',true);guardar.disabled=false;return}
   const r=await db.from('contenido').upsert(filas);
   guardar.disabled=false;
   if(r.error){aviso('No se pudo guardar: '+r.error.message);return}
   filas.forEach(x=>{guardado[x.clave]=x.valor});
   if(nueva){vista.src=nueva;vista.hidden=false;arch.value=''}
   aviso('Cambios guardados. Ya se ven en la p\u00e1gina principal al recargarla.',true);
  });
  reset.addEventListener('click',async()=>{
   if(!confirm('Se borrar\u00e1n todos los cambios y la p\u00e1gina volver\u00e1 a sus textos originales. \u00bfContinuar?'))return;
   const r=await db.from('contenido').delete().neq('clave','');
   if(r.error){aviso('No se pudo restablecer: '+r.error.message);return}
   render();
  });
  zona.replaceChildren(f);
 })();
 return caja('Contenido de la p\u00e1gina principal',zona);
}
const TIT={
 sitio:['Sitio web','Edita los textos y la imagen de la página principal'],
 resumen:['Resumen','Vista general de tu operación'],
 pedidos:['Pedidos','Busca, filtra y revisa cada envío'],
 nuevo:['Nuevo pedido','Registra un envío y recibe tu código de seguimiento'],
 usuarios:['Usuarios','Vendedores y administradores registrados'],
 comisiones:['Comisiones','Lo que ha ganado K&C por pedidos entregados'],config:['Configuración','Tarifas y comisiones automáticas']
};
const VISTAS={sitio:vSitio,resumen:vResumen,pedidos:vPedidos,nuevo:vNuevo,usuarios:vUsuarios,comisiones:vComisiones,config:vConfig};

function items(){const b=itemsBase();if(admin&&!b.some(i=>i[0]==='config'))b.push(['config','Configuración']);return b}
function itemsBase(){
 return admin
  ?[['resumen','Resumen'],['pedidos','Pedidos'],['usuarios','Usuarios'],['comisiones','Comisiones'],['sitio','Sitio web']]
  :[['resumen','Resumen'],['pedidos','Mis pedidos'],['nuevo','Nuevo pedido']];
}

function render(){
 $('menu').replaceChildren(...items().map(i=>el('button',{class:i[0]===vista?'on':'',on:{click:()=>{vista=i[0];render();window.scrollTo(0,0)}}},i[1])));
 const t=TIT[vista];
 $('titulo').textContent=(vista==='pedidos'&&!admin)?'Mis pedidos':t[0];
 $('sub').textContent=t[1];
 $('contenido').replaceChildren(...[].concat(VISTAS[vista]()));
}

async function cargar(){
 const q=admin?db.from('pedidos').select('*, comisiones(monto)'):db.from('pedidos').select('*');
 const r=await q.order('created_at',{ascending:false}).limit(1000);
 if(r.error){$('contenido').replaceChildren(el('div',{class:'msg err'},'No se pudieron cargar los pedidos: '+r.error.message));return false}
 pedidos=r.data||[];
 if(admin){
  const u=await db.from('profiles').select('id,nombre,email,rol,created_at').order('created_at',{ascending:false});
  usuarios=u.data||[];
 }
 return true;
}

async function iniciar(){
 const s=await db.auth.getSession();
 if(!s.data.session){location.replace('index.html');return}
 user=s.data.session.user;
 const r=await db.from('profiles').select('nombre,rol').eq('id',user.id).maybeSingle();
 perfil=r.data||{nombre:'',rol:'vendedor'};
 admin=perfil.rol==='admin';
 $('quien').textContent=perfil.nombre||user.email;
 $('rol').textContent=admin?'Administrador':'Vendedor';
 $('salir').addEventListener('click',async()=>{await db.auth.signOut();location.replace('index.html')});
 $('cargando').hidden=true;
 $('app').hidden=false;
 const ok=await cargar();
 if(ok)render();
}
iniciar();
})();
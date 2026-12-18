(function(){
const C=window.KC_CONFIG;
const db=window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_KEY);
const $=i=>document.getElementById(i);
const money=n=>'$'+Number(n||0).toLocaleString('es-CO');
const fecha=d=>new Date(d).toLocaleDateString('es-CO',{day:'2-digit',month:'short',year:'numeric'});
const suma=(a,f)=>a.reduce((s,x)=>s+Number(f(x)||0),0);
let user=null,perfil=null,admin=false,activo=null;

const DOCS={cedula:'Copia de la cédula',cuenta_bancaria:'Certificación o soporte de la cuenta bancaria',rut:'RUT',camara_comercio:'Cámara de Comercio vigente'};
const REQ={natural:['cedula','cuenta_bancaria'],empresa:['rut','camara_comercio','cuenta_bancaria']};
const BANCOS=['Bancolombia','Davivienda','Banco de Bogotá','BBVA','Banco de Occidente','Banco Popular','AV Villas','Banco Caja Social','Scotiabank Colpatria','Itaú','Nequi','Daviplata','Otro'];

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
const badge=(t,c)=>el('span',{class:'bd '+c},t);
const kpi=(l,v,h)=>el('div',{class:'kpi'},el('span',null,l),el('b',null,v),h?el('small',null,h):null);
const caja=(t,...c)=>el('section',{class:'caja'},t?el('h3',null,t):null,...c);
const aviso=(m,t,ok)=>{m.textContent=t;m.className='msg '+(ok?'ok':'err')};
function tabla(lista,cols){
 if(!lista.length)return el('p',{class:'vacio'},'No hay registros para mostrar.');
 const h=el('tr');cols.forEach(c=>h.append(el('th',null,c[0])));
 const b=el('tbody');
 lista.forEach(r=>{const tr=el('tr');cols.forEach(c=>tr.append(el('td',null,c[1](r))));b.append(tr)});
 return el('div',{class:'tw'},el('table',null,el('thead',null,h),b));
}
function viernes(){
 const d=new Date();const n=(5-d.getDay()+7)%7;d.setDate(d.getDate()+n);
 return d.toLocaleDateString('es-CO',{weekday:'long',day:'numeric',month:'long'})+(n===0?' (hoy)':'');
}
function abrirModal(n){
 $('mb').replaceChildren(el('button',{class:'x','aria-label':'Cerrar',on:{click:cerrarModal}},'×'),n);
 $('modal').classList.add('on');
}
function cerrarModal(){$('modal').classList.remove('on')}
const refrescar=()=>abrirVista(activo);

function politica(){
 return caja('Política de pagos',
  el('p',null,'El dinero se ggira cada viernes. Próximo giro: '+viernes()+'.'.replace('gg','g')),
  el('p',{class:'cuenta'},'Se gira el saldo disponible de los pedidos entregados cuyo recaudo ya recibió K&C de la transportadora, descontado el costo de los envíos y de las devoluciones.'),
  el('p',{class:'cuenta'},'Solo se gira a cuentas verificadas: con datos bancarios y todos los documentos aprobados. Si no los subes, el saldo queda guardado en tu wallet hasta que se verifique.'),
  el('a',{href:'politica-pagos.html',target:'_blank',rel:'noopener'},'Leer la política completa'));
}

async function verDoc(ruta){
 const w=window.open('','_blank');
 const r=await db.storage.from('documentos').createSignedUrl(ruta,300);
 if(r.error||!r.data){if(w)w.close();alert('No se pudo abrir el archivo.');return}
 if(w)w.location.href=r.data.signedUrl;else location.href=r.data.signedUrl;
}
async function subir(tipo,file){
 if(!file)return 'Elige un archivo.';
 if(file.size>5*1024*1024)return 'El archivo supera los 5 MB.';
 const ruta=user.id+'/'+tipo+'-'+Date.now()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
 const up=await db.storage.from('documentos').upload(ruta,file,{contentType:file.type});
 if(up.error)return 'No se pudo subir: '+up.error.message;
 const ins=await db.from('documentos').insert({user_id:user.id,tipo,ruta,nombre:file.name});
 if(ins.error)return 'Se subió pero no se registró: '+ins.error.message;
 return null;
}

async function vAuth(){
 const [p,d]=await Promise.all([
  db.from('profiles').select('*').eq('id',user.id).single(),
  db.from('documentos').select('*').eq('user_id',user.id).order('created_at',{ascending:false})]);
 if(p.error)throw p.error;
 perfil=p.data;
 const docs=d.data||[];
 const tipo=perfil.tipo_verificacion||'natural';
 const req=REQ[tipo];
 const ult=t=>docs.find(x=>x.tipo===t);
 const bancoOk=!!(perfil.banco&&perfil.numero_cuenta&&perfil.titular_cuenta);
 const docsOk=req.every(t=>ult(t));
 let banner;
 if(perfil.verificado)banner=el('div',{class:'msg ok'},'Cuenta verificada. Ya puedes recibir los giros de los viernes.');
 else if(docsOk&&bancoOk)banner=el('div',{class:'msg ok'},'Documentos recibidos. K&C está revisando tu cuenta.');
 else banner=el('div',{class:'msg err'},'Tu cuenta aún no está verificada. Completa los datos bancarios y sube todos los documentos para poder recibir tus pagos.');
 const nota=(!perfil.verificado&&perfil.verificado_nota)?el('div',{class:'msg err'},'Nota de K&C: '+perfil.verificado_nota):null;

 const m1=el('div',{class:'msg'});
 const selTipo=el('select',null,el('option',{value:'natural'},'Persona natural'),el('option',{value:'empresa'},'Empresa'));selTipo.value=tipo;
 const selBanco=el('select',null,el('option',{value:''},'Selecciona'),BANCOS.map(b=>el('option',{value:b},b)));selBanco.value=perfil.banco||'';
 const selCta=el('select',null,['Ahorros','Corriente','Billetera digital'].map(b=>el('option',{value:b},b)));selCta.value=perfil.tipo_cuenta||'Ahorros';
 const inNum=el('input',{type:'text',inputmode:'numeric',autocomplete:'off'});inNum.value=perfil.numero_cuenta||'';
 const inTit=el('input',{type:'text'});inTit.value=perfil.titular_cuenta||'';
 const f=el('form',{class:'fa'},
  el('div',{class:'g2'},
   el('label',null,'Tipo de vendedor',selTipo),
   el('label',null,'Banco o billetera',selBanco),
   el('label',null,'Tipo de cuenta',selCta),
   el('label',null,'Número de cuenta o celular',inNum),
   el('label',{class:'full'},'Titular de la cuenta (debe coincidir con tu documento)',inTit)),
  el('p',{class:'cuenta'},'Si cambias estos datos, tu cuenta vuelve a revisión.'),
  m1,el('button',{class:'btn',type:'submit'},'Guardar datos'));
 f.addEventListener('submit',async e=>{
  e.preventDefault();
  const num=inNum.value.replace(/\s/g,'');
  if(!selBanco.value||!num||!inTit.value.trim()){aviso(m1,'Completa todos los datos bancarios.',false);return}
  const u=await db.from('profiles').update({tipo_verificacion:selTipo.value,banco:selBanco.value,tipo_cuenta:selCta.value,numero_cuenta:num,titular_cuenta:inTit.value.trim()}).eq('id',user.id);
  if(u.error){aviso(m1,'No se pudo guardar: '+u.error.message,false);return}
  refrescar();
 });

 const filas=req.map(t=>{
  const u=ult(t);
  const inp=el('input',{type:'file',accept:'.pdf,image/png,image/jpeg,image/webp'});
  const m=el('div',{class:'msg'});
  const b=el('button',{class:'btn',type:'button'},u?'Reemplazar':'Subir');
  b.addEventListener('click',async()=>{
   b.disabled=true;
   const er=await subir(t,inp.files[0]);
   b.disabled=false;
   if(er){aviso(m,er,false);return}
   refrescar();
  });
  return el('div',{class:'caja'},
   el('div',{class:'dh'},el('div',null,el('h3',null,DOCS[t]),el('p',{class:'cuenta'},u?'Subido el '+fecha(u.created_at)+' ('+u.nombre+')':'Pendiente')),u?badge('Subido','v'):badge('Falta','r')),
   el('div',{class:'filtros'},inp,b),
   u?el('button',{class:'btn out',type:'button',on:{click:()=>verDoc(u.ruta)}},'Ver archivo'):null,
   m);
 });
 return [banner,nota,caja('Datos bancarios',f),el('h3',{style:'color:#071d49'},'Documentos requeridos ('+(tipo==='empresa'?'empresa':'persona natural')+')'),...filas,
  el('p',{class:'cuenta'},'Formatos: PDF, JPG, PNG o WEBP. Máximo 5 MB por archivo. Solo tú y el administrador de K&C pueden verlos.'),
  politica()];
}

async function vWallet(){
 const [w,pe,pg]=await Promise.all([
  db.rpc('mi_wallet'),
  db.from('pedidos').select('*').order('created_at',{ascending:false}).limit(500),
  db.from('pagos').select('*').eq('user_id',user.id).order('created_at',{ascending:false}).limit(100)]);
 if(w.error)throw w.error;
 const x=(w.data&&w.data[0])||{disponible:0,por_liberar:0,en_camino:0,pagado:0,puede_girar:false};
 const costo=p=>Number(p.precio_envio)>0?Number(p.precio_envio):Number(p.flete||0);
 const cod=p=>p.servicio==='Pago contra entrega';
 const movs=(pe.data||[]).filter(p=>p.estado==='Entregado'||p.estado==='Devuelto');
 const banner=x.puede_girar
  ?el('div',{class:'msg ok'},'Tu cuenta está verificada. El saldo disponible se gira el viernes '+viernes()+'.')
  :el('div',{class:'msg err'},'Tu cuenta no está verificada, por eso no se te puede girar el dinero. ',el('button',{class:'btn',type:'button',on:{click:()=>abrirVista('auth')}},'Ir a Autenticación'));
 return [
  banner,
  el('div',{class:'kpis'},
   kpi('Disponible para girar',money(x.disponible),'Próximo giro: viernes'),
   kpi('Por liberar',money(x.por_liberar),'Entregado, esperando recaudo'),
   kpi('En camino',money(x.en_camino),'Recaudos de pedidos en proceso'),
   kpi('Total pagado',money(x.pagado))),
  caja('Movimientos',tabla(movs,[
   ['Pedido',p=>el('b',null,p.codigo)],
   ['Fecha',p=>fecha(p.created_at)],
   ['Concepto',p=>p.estado==='Devuelto'?'Devolución':(cod(p)?'Entrega con recaudo':'Entrega')],
   ['Recaudo',p=>cod(p)&&p.estado==='Entregado'?money(p.recaudo):'-'],
   ['Costo del envío',p=>'-'+money(costo(p))],
   ['Estado',p=>p.estado==='Entregado'&&cod(p)&&!p.recaudo_recibido?badge('Esperando recaudo','o'):badge('Liquidado','v')]])),
  caja('Pagos recibidos',tabla(pg.data||[],[
   ['Fecha',p=>fecha(p.created_at)],['Monto',p=>el('b',null,money(p.monto))],['Referencia',p=>p.referencia||'-'],['Nota',p=>p.nota||'-']])),
  politica()];
}

async function vVerif(){
 const [p,d]=await Promise.all([
  db.from('profiles').select('*').eq('rol','vendedor').order('created_at',{ascending:false}),
  db.from('documentos').select('*').order('created_at',{ascending:false})]);
 if(p.error)throw p.error;
 const docs=d.data||[];
 const est=u=>{
  const req=REQ[u.tipo_verificacion||'natural'];
  const ds=docs.filter(x=>x.user_id===u.id);
  const falta=req.filter(t=>!ds.some(x=>x.tipo===t));
  const banco=!!(u.banco&&u.numero_cuenta&&u.titular_cuenta);
  return {req,ds,falta,banco,ok:falta.length===0&&banco};
 };
 const lista=p.data||[];
 const pend=lista.filter(u=>!u.verificado&&est(u).ok).length;
 return [
  el('div',{class:'kpis'},
   kpi('Vendedores',lista.length),
   kpi('Verificados',lista.filter(u=>u.verificado).length),
   kpi('En revisión',pend,'Documentos completos, falta tu aprobación'),
   kpi('Incompletos',lista.filter(u=>!u.verificado&&!est(u).ok).length)),
  caja('Vendedores',el('p',{class:'cuenta'},'Haz clic en un vendedor para revisar sus documentos.'),
   (()=>{
    if(!lista.length)return el('p',{class:'vacio'},'Aún no hay vendedores.');
    const h=el('tr');['Vendedor','Correo','Tipo','Documentos','Datos bancarios','Estado'].forEach(c=>h.append(el('th',null,c)));
    const b=el('tbody');
    lista.forEach(u=>{
     const s=est(u);
     const tr=el('tr',{class:'clic',on:{click:()=>modalVerif(u,s)}});
     [el('b',null,u.nombre||'Sin nombre'),u.email||'-',u.tipo_verificacion==='empresa'?'Empresa':'Persona natural',(s.req.length-s.falta.length)+'/'+s.req.length,s.banco?'Completos':'Faltan',
      u.verificado?badge('Verificado','v'):(s.ok?badge('En revisión','o'):badge('Incompleto','g'))].forEach(c=>tr.append(el('td',null,c)));
     b.append(tr);
    });
    return el('div',{class:'tw'},el('table',null,el('thead',null,h),b));
   })())];
}

function modalVerif(u,s){
 const c=el('div');
 const m=el('div',{class:'msg'});
 const ta=el('textarea',{rows:'2',placeholder:'Nota para el vendedor (opcional, por ejemplo qué documento corregir)'});
 ta.value=u.verificado_nota||'';
 const act=async ok=>{
  const r=await db.rpc('aprobar_vendedor',{p_user:u.id,p_ok:ok,p_nota:ta.value.trim()||null});
  if(r.error){aviso(m,r.error.message,false);return}
  cerrarModal();refrescar();
 };
 c.append(
  el('div',{class:'dh'},el('div',null,el('h2',null,u.nombre||u.email),el('p',{class:'mut'},u.email||'')),u.verificado?badge('Verificado','v'):badge(s.ok?'En revisión':'Incompleto',s.ok?'o':'g')),
  el('dl',null,[
   ['Tipo',u.tipo_verificacion==='empresa'?'Empresa':'Persona natural'],
   ['Documento de registro',((u.tipo_documento||'-')+' '+(u.numero_documento||'')).trim()],
   ['Banco',u.banco||'-'],['Tipo de cuenta',u.tipo_cuenta||'-'],['Número',u.numero_cuenta||'-'],['Titular',u.titular_cuenta||'-']
  ].map(x=>[el('dt',null,x[0]),el('dd',null,x[1])])),
  el('h3',{style:'color:#071d49;margin:20px 0 8px'},'Documentos'),
  s.req.map(t=>{
   const d=s.ds.find(x=>x.tipo===t);
   return el('div',{class:'dh',style:'margin-bottom:10px'},
    el('div',null,el('b',null,DOCS[t]),el('p',{class:'mut',style:'margin:2px 0 0'},d?'Subido el '+fecha(d.created_at):'No ha subido este documento')),
    d?el('button',{class:'btn out',type:'button',on:{click:()=>verDoc(d.ruta)}},'Ver archivo'):badge('Falta','r'));
  }),
  ta,m,
  el('div',{class:'filtros',style:'margin-top:14px'},
   el('button',Object.assign({class:'btn',type:'button',on:{click:()=>act(true)}},s.ok?{}:{disabled:'disabled'}),'Aprobar cuenta'),
   el('button',{class:'btn out',type:'button',on:{click:()=>act(false)}},'Rechazar o quitar verificación')));
 abrirModal(c);
}

async function vPagos(){
 const [w,pg,pr,pe]=await Promise.all([
  db.rpc('wallets_admin'),
  db.from('pagos').select('*').order('created_at',{ascending:false}).limit(60),
  db.from('profiles').select('id,nombre,email,banco,tipo_cuenta,numero_cuenta,titular_cuenta').eq('rol','vendedor'),
  db.from('pedidos').select('id,codigo,vendedor,user_id,recaudo,destino,created_at').eq('estado','Entregado').eq('servicio','Pago contra entrega').eq('recaudo_recibido',false).order('created_at')]);
 if(w.error)throw w.error;
 const ws=w.data||[],perfs=pr.data||[],pend=pe.data||[];
 const nom=id=>{const u=perfs.find(x=>x.id===id);return u?(u.nombre||u.email):'-'};
 const listo=suma(ws.filter(x=>x.puede_girar&&Number(x.disponible)>0),x=>x.disponible);
 const bloq=suma(ws.filter(x=>!x.puede_girar&&Number(x.disponible)>0),x=>x.disponible);
 const marcar=async ids=>{
  const r=await db.from('pedidos').update({recaudo_recibido:true,recaudo_recibido_at:new Date().toISOString()}).in('id',ids);
  if(r.error){alert('No se pudo actualizar: '+r.error.message);return}
  refrescar();
 };
 return [
  el('div',{class:'kpis'},
   kpi('Listo para girar',money(listo),'Cuentas verificadas'),
   kpi('Bloqueado',money(bloq),'Vendedores sin verificar'),
   kpi('Recaudos por confirmar',money(suma(pend,x=>x.recaudo)),pend.length+' pedidos entregados'),
   kpi('Próximo giro',viernes())),
  caja('Saldos por vendedor',tabla(ws,[
   ['Vendedor',x=>el('b',null,x.nombre||x.email||'-')],
   ['Disponible',x=>money(x.disponible)],['Por liberar',x=>money(x.por_liberar)],['Pagado',x=>money(x.pagado)],
   ['Estado',x=>x.puede_girar?badge('Verificado','v'):badge('Sin verificar','r')],
   ['Acción',x=>(x.puede_girar&&Number(x.disponible)>0)
     ?el('button',{class:'btn',type:'button',on:{click:()=>modalPago(x,perfs.find(u=>u.id===x.user_id)||{})}},'Registrar pago')
     :el('span',{class:'mut'},x.puede_girar?'Sin saldo':'Bloqueado')]])),
  caja('Recaudos por confirmar',
   el('p',{class:'cuenta'},'Marca un pedido cuando la transportadora ya te transfirió el recaudo. Solo entonces el dinero pasa al saldo disponible del vendedor.'),
   pend.length?el('div',{class:'filtros'},el('button',{class:'btn out',type:'button',on:{click:()=>{if(confirm('Marcar los '+pend.length+' recaudos como recibidos?'))marcar(pend.map(x=>x.id))}}},'Marcar todos como recibidos')):null,
   tabla(pend,[['Pedido',x=>el('b',null,x.codigo)],['Vendedor',x=>x.vendedor],['Destino',x=>x.destino],['Fecha',x=>fecha(x.created_at)],['Recaudo',x=>money(x.recaudo)],
    ['Acción',x=>el('button',{class:'btn out',type:'button',on:{click:()=>marcar([x.id])}},'Recaudo recibido')]])),
  caja('Historial de pagos',tabla(pg.data||[],[
   ['Fecha',x=>fecha(x.created_at)],['Vendedor',x=>nom(x.user_id)],['Monto',x=>el('b',null,money(x.monto))],['Referencia',x=>x.referencia||'-'],['Nota',x=>x.nota||'-']]))];
}

function modalPago(w,u){
 const m=el('div',{class:'msg'});
 const monto=el('input',{type:'number',min:'1',step:'1'});monto.value=Math.floor(Number(w.disponible));
 const ref=el('input',{type:'text',placeholder:'Referencia del comprobante de la transferencia'});
 const nota=el('input',{type:'text'});
 const b=el('button',{class:'btn',type:'submit'},'Registrar pago');
 const f=el('form',{class:'fa'},
  el('h2',{style:'color:#071d49'},'Pago a '+(w.nombre||w.email)),
  el('p',{class:'cuenta'},'Haz primero la transferencia desde tu banco y luego registra aquí el pago. Esta página no mueve dinero.'),
  el('dl',null,[['Banco',u.banco||'-'],['Tipo de cuenta',u.tipo_cuenta||'-'],['Número',u.numero_cuenta||'-'],['Titular',u.titular_cuenta||'-'],['Disponible',money(w.disponible)]].map(x=>[el('dt',null,x[0]),el('dd',null,x[1])])),
  el('div',{class:'g2',style:'margin-top:14px'},el('label',null,'Monto a pagar ($)',monto),el('label',null,'Referencia',ref),el('label',{class:'full'},'Nota (opcional)',nota)),
  m,b);
 f.addEventListener('submit',async e=>{
  e.preventDefault();b.disabled=true;
  const r=await db.rpc('registrar_pago',{p_user:w.user_id,p_monto:Number(monto.value),p_ref:ref.value.trim()||null,p_nota:nota.value.trim()||null});
  b.disabled=false;
  if(r.error){aviso(m,r.error.message,false);return}
  cerrarModal();refrescar();
 });
 abrirModal(f);
}

const V={wallet:vWallet,auth:vAuth,verif:vVerif,pagos:vPagos};
const T={wallet:['Wallet','Tu saldo y tus pagos'],auth:['Autenticación','Verifica tu identidad para recibir tus pagos'],verif:['Verificación','Documentos y datos bancarios de los vendedores'],pagos:['Pagos a vendedores','Saldos, recaudos y giros de los viernes']};

async function abrirVista(k){
 activo=k;
 $('menu').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.kc===k));
 $('titulo').textContent=T[k][0];
 $('sub').textContent=T[k][1];
 $('contenido').replaceChildren(el('p',{class:'vacio'},'Cargando...'));
 try{
  const n=await V[k]();
  if(activo===k)$('contenido').replaceChildren(...[].concat(n));
 }catch(e){
  if(activo===k)$('contenido').replaceChildren(el('div',{class:'msg err'},'No se pudo cargar: '+(e.message||e)));
 }
 window.scrollTo(0,0);
}

function inyectar(){
 const m=$('menu');
 if(!m||!perfil)return;
 const items=admin?[['verif','Verificación'],['pagos','Pagos a vendedores']]:[['wallet','Wallet'],['auth','Autenticación']];
 items.forEach(it=>{
  if(m.querySelector('[data-kc="'+it[0]+'"]'))return;
  m.append(el('button',{'data-kc':it[0],class:activo===it[0]?'on':'',on:{click:()=>abrirVista(it[0])}},it[1]));
 });
}
$('menu').addEventListener('click',e=>{if(!e.target.closest('[data-kc]'))activo=null},true);
new MutationObserver(inyectar).observe($('menu'),{childList:true});

(async()=>{
 const s=await db.auth.getSession();
 if(!s.data.session)return;
 user=s.data.session.user;
 const r=await db.from('profiles').select('*').eq('id',user.id).maybeSingle();
 perfil=r.data||{rol:'vendedor'};
 admin=perfil.rol==='admin';
 inyectar();
})();
})();
(function(){
const C=window.KC_CONFIG;
const db=window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_KEY);
const $=i=>document.getElementById(i);
const WA='573000000000';
const ESTADOS=['Solicitud recibida','Pedido recogido','En tránsito','En bodega de destino','En distribución','Entregado','Novedad','Devuelto'];
let user=null,perfil=null,modo='login';

$('wa').href='https://wa.me/'+WA+'?text='+encodeURIComponent('Hola K&C Logistics, quiero información sobre sus envíos.');

function aviso(el,t,ok){el.textContent=t;el.className='note show'+(ok?'':' err')}
function go(id){if(id==='pedido'&&!user){abrir('register');return}$(id).scrollIntoView({behavior:'smooth'})}
function abrir(m){
 modo=m;$('modal').classList.add('on');
 $('tituloModal').textContent=m==='register'?'Crear cuenta':'Ingresar a mi cuenta';
 $('campoNombre').style.display=m==='register'?'flex':'none';
 $('formCuenta').style.display=m==='register'?'none':'block';
 $('formRegistro').style.display=m==='register'?'block':'none';
 document.querySelector('#modal .mb').classList.toggle('ancho',m==='register');
 $('cuentaMsg').className='note';
}
function cerrar(){$('modal').classList.remove('on')}
document.addEventListener('keydown',e=>{if(e.key==='Escape')cerrar()});

$('formCuenta').addEventListener('submit',async e=>{
 e.preventDefault();
 const f=new FormData(e.target),n=$('cuentaMsg'),b=$('btnCuenta');
 b.disabled=true;
 const email=f.get('email'),password=f.get('password');
 if(modo==='register'){
  const {data,error}=await db.auth.signUp({email,password,options:{data:{nombre:f.get('nombre')||''}}});
  if(error)aviso(n,'No se pudo crear la cuenta: '+error.message,false);
  else if(!data.session)aviso(n,'Cuenta creada. Revisa tu correo y confirma tu cuenta para ingresar.',true);
  else{cerrar();e.target.reset();location.href='panel.html'}
 }else{
  const {error}=await db.auth.signInWithPassword({email,password});
  if(error)aviso(n,'Correo o contraseña incorrectos, o falta confirmar el correo.',false);
  else{cerrar();e.target.reset();location.href='panel.html'}
 }
 b.disabled=false;
});

$('formRegistro').addEventListener('submit',async e=>{
 e.preventDefault();
 const f=new FormData(e.target),n=$('cuentaMsg'),b=$('btnRegistro');
 const g=k=>String(f.get(k)||'').trim();
 const email=g('email'),password=String(f.get('password')||''),td=g('tipodoc'),nd=g('numdoc');
 const okDoc=td==='PAS'?/^[A-Za-z0-9]{5,20}$/.test(nd):/^[0-9]{5,15}$/.test(nd);
 if(!f.get('tipo')){aviso(n,'Elige c\u00f3mo te vas a registrar.',false);return}
 if(!okDoc){aviso(n,td==='PAS'?'El pasaporte debe tener entre 5 y 20 letras o n\u00fameros.':'El n\u00famero de documento debe tener solo n\u00fameros (5 a 15 d\u00edgitos).',false);return}
 if(password.length<6){aviso(n,'La contrase\u00f1a debe tener m\u00ednimo 6 caracteres.',false);return}
 if(password!==String(f.get('password2')||'')){aviso(n,'Las contrase\u00f1as no coinciden.',false);return}
 if(!f.get('acepto')){aviso(n,'Debes aceptar las pol\u00edticas y los t\u00e9rminos.',false);return}
 b.disabled=true;
 const nombres=g('nombres'),apellidos=g('apellidos');
 const {data,error}=await db.auth.signUp({email,password,options:{data:{
  nombre:(nombres+' '+apellidos).trim(),apellidos:apellidos,tipo_persona:g('tipo'),
  tipo_documento:td,numero_documento:nd,pais:'Colombia',acepto_politicas:true
 }}});
 b.disabled=false;
 if(error){aviso(n,'No se pudo crear la cuenta: '+error.message,false);return}
 if(!data.session){aviso(n,'Cuenta creada. Revisa tu correo y confirma tu cuenta para ingresar.',true);return}
 cerrar();e.target.reset();location.href='panel.html';
});
async function sesion(s){
 user=s?s.user:null;perfil=null;
 if(user){
  const {data}=await db.from('profiles').select('nombre,rol').eq('id',user.id).maybeSingle();
  perfil=data||{nombre:'',rol:'vendedor'};
 }
 document.body.classList.toggle('in',!!user);
 $('saludo').textContent=user?(perfil.nombre||user.email):'';
 $('panel').classList.toggle('oculto',!user);
 $('pedido').classList.toggle('oculto',!user);
 if(user)cargar();
}
db.auth.getSession().then(({data})=>sesion(data.session));
db.auth.onAuthStateChange((ev,s)=>{if(ev==='SIGNED_IN'||ev==='SIGNED_OUT')setTimeout(()=>sesion(s),0)});
async function salir(){await db.auth.signOut()}

$('imagen').addEventListener('change',e=>{
 const f=e.target.files[0],p=$('preview');
 if(!f){p.style.display='none';return}
 const r=new FileReader();r.onload=()=>{p.src=r.result;p.style.display='block'};r.readAsDataURL(f);
});

$('formPedido').addEventListener('submit',async e=>{
 e.preventDefault();
 const n=$('confirmacion');
 if(!user){aviso(n,'Inicia sesión o crea una cuenta para registrar tu pedido.',false);abrir('login');return}
 const f=new FormData(e.target),b=e.target.querySelector('button');
 b.disabled=true;
 let img=null;const file=$('imagen').files[0];
 if(file){
  if(file.size>3e6){aviso(n,'La imagen supera los 3 MB.',false);b.disabled=false;return}
  const ruta=user.id+'/'+Date.now()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
  const up=await db.storage.from('productos').upload(ruta,file);
  if(!up.error)img=db.storage.from('productos').getPublicUrl(ruta).data.publicUrl;
 }
 const serv=f.get('servicio');
 const {data,error}=await db.from('pedidos').insert({
  user_id:user.id,vendedor:f.get('vendedor'),telefono:f.get('telefono'),
  destinatario:f.get('destinatario'),tel_destino:f.get('telDestino'),
  origen:f.get('origen'),destino:f.get('destino'),servicio:serv,
  recaudo:serv==='Pago contra entrega'?Number(f.get('recaudo')||0):0,
  recoleccion:f.get('recoleccion')==='on',direccion_recoleccion:f.get('recoleccion')==='on'?String(f.get('direccion_recoleccion')||'').trim():null,
  direccion:f.get('direccion'),producto:f.get('producto'),imagen_url:img
 }).select('codigo').single();
 b.disabled=false;
 if(error){aviso(n,'No se pudo registrar el pedido: '+error.message,false);return}
 aviso(n,'Pedido registrado. Tu código es '+data.codigo+'. Guárdalo para consultar su estado.',true);
 $('codigo').value=data.codigo;
 e.target.reset();$('preview').style.display='none';$('recdir').style.display='none';
 cargar();
});

async function rastrear(){
 const c=$('codigo').value.trim(),r=$('resultado');
 r.textContent='';
 if(!c)return;
 const {data,error}=await db.rpc('rastrear_pedido',{p_codigo:c});
 if(error||!data||!data.length){
  const d=document.createElement('div');d.className='res';
  d.textContent='No encontramos ese c\u00f3digo. Revisa que est\u00e9 bien escrito.';
  r.appendChild(d);return;
 }
 const p=data[0];
 const mk=(t,cl,tx)=>{const e=document.createElement(t);if(cl)e.className=cl;if(tx!==undefined&&tx!==null)e.textContent=tx;return e};
 const FL=['Solicitud recibida','Gu\u00eda generada','Pedido recogido','En tr\u00e1nsito','En bodega de destino','En distribuci\u00f3n','Entregado'];
 const hist=Array.isArray(p.historial)?p.historial:[];
 const fe={};
 hist.forEach(h=>{if(!fe[h.estado])fe[h.estado]=h.fecha});
 let idx=FL.indexOf(p.estado);
 const extra=idx<0;
 if(extra){idx=-1;FL.forEach((e,n)=>{if(fe[e])idx=n})}
 const pasos=extra?FL.concat([p.estado]):FL;
 const f1=d=>new Date(d).toLocaleDateString('es-CO',{day:'2-digit',month:'2-digit',year:'numeric'});
 const f2=d=>new Date(d).toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit'});
 const w=mk('div','rastro');
 const cab=mk('div','rcab');
 [['C\u00f3digo',p.codigo],['Estado',p.estado],['Origen',p.origen],['Destino',p.destino]].forEach(a=>{
  const b=mk('div','rdato');b.append(mk('span',null,a[0]),mk('b',null,a[1]));cab.appendChild(b);
 });
 w.appendChild(cab);
 
 w.appendChild(mk('h4','rtit','Seguimiento de tu env\u00edo'));
 const ol=mk('ol','rpasos');
 pasos.forEach((e,n)=>{
  const bad=extra&&n===pasos.length-1;
  const on=bad||n<=idx;
  const li=mk('li',(on?'on':'')+(bad?' bad':'')+(e===p.estado?' now':''));
  li.appendChild(mk('i'));
  li.appendChild(mk('strong',null,e));
  if(fe[e]){li.appendChild(mk('small',null,f1(fe[e])));li.appendChild(mk('small',null,f2(fe[e])))}
  ol.appendChild(li);
 });
 w.appendChild(ol);
 w.appendChild(mk('p','rreg','Registrado el '+f1(p.created_at)));
 r.appendChild(w);
}
async function cargar(){
 const admin=perfil&&perfil.rol==='admin',l=$('lista');
 $('panelTitulo').textContent=admin?'Todos los pedidos':'Mis pedidos';
 const {data,error}=await db.from('pedidos').select('*').order('created_at',{ascending:false}).limit(100);
 l.textContent='';
 if(error){l.textContent='No se pudieron cargar los pedidos.';return}
 if(!data.length){l.textContent='Aún no hay pedidos. Crea el primero en la sección Crear envío.';return}
 data.forEach(p=>{
  const d=document.createElement('div');d.className='ord';
  const h=document.createElement('h4');h.textContent=p.codigo+' - '+p.destinatario;
  const i=document.createElement('p');
  i.textContent=p.origen+' a '+p.destino+' | '+p.servicio
   +(Number(p.recaudo)>0?' | Recaudo $'+Number(p.recaudo).toLocaleString('es-CO'):'')
   +(admin?' | Vendedor: '+p.vendedor+' '+p.telefono:'')
   +' | '+new Date(p.created_at).toLocaleString('es-CO');
  d.append(h,i);
  if(admin){
   const s=document.createElement('select');
   ESTADOS.forEach(x=>{const o=document.createElement('option');o.textContent=x;o.selected=x===p.estado;s.appendChild(o)});
   s.addEventListener('change',async()=>{
    const {error}=await db.from('pedidos').update({estado:s.value}).eq('id',p.id);
    if(error){alert('No se pudo actualizar el estado.');cargar()}
   });
   d.appendChild(s);
  }else{
   const s=document.createElement('span');s.className='est';s.textContent=p.estado;d.appendChild(s);
  }
  l.appendChild(d);
 });
}

window.KC={go,abrir,cerrar,rastrear,salir};
})();
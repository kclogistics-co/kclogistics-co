(function(){
const C=window.KC_CONFIG;
const db=window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_KEY);
const $=i=>document.getElementById(i);
const WA='573000000000';
const ESTADOS=['Solicitud recibida','Pedido recogido','En tránsito','En bodega de destino','En distribución','Entregado','Novedad','Devuelto'];
let user=null,perfil=null,modo='login';

$('wa').href='https://wa.me/'+WA+'?text='+encodeURIComponent('Hola K&C Logistics, quiero información sobre sus envíos.');

function aviso(el,t,ok){el.textContent=t;el.className='note show'+(ok?'':' err')}
function go(id){$(id).scrollIntoView({behavior:'smooth'})}
function abrir(m){
 modo=m;$('modal').classList.add('on');
 $('tituloModal').textContent=m==='register'?'Crear cuenta':'Ingresar a mi cuenta';
 $('campoNombre').style.display=m==='register'?'flex':'none';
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
  else{cerrar();e.target.reset()}
 }else{
  const {error}=await db.auth.signInWithPassword({email,password});
  if(error)aviso(n,'Correo o contraseña incorrectos, o falta confirmar el correo.',false);
  else{cerrar();e.target.reset()}
 }
 b.disabled=false;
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
  direccion:f.get('direccion'),producto:f.get('producto'),imagen_url:img
 }).select('codigo').single();
 b.disabled=false;
 if(error){aviso(n,'No se pudo registrar el pedido: '+error.message,false);return}
 aviso(n,'Pedido registrado. Tu código es '+data.codigo+'. Guárdalo para consultar su estado.',true);
 $('codigo').value=data.codigo;
 e.target.reset();$('preview').style.display='none';
 cargar();
});

async function rastrear(){
 const c=$('codigo').value.trim(),r=$('resultado');
 r.textContent='';
 if(!c)return;
 const {data,error}=await db.rpc('rastrear_pedido',{p_codigo:c});
 const d=document.createElement('div');d.className='res';
 if(error||!data||!data.length){d.textContent='No encontramos ese código. Revisa que esté bien escrito.'}
 else{
  const p=data[0];
  [['Pedido',p.codigo],['Estado',p.estado],['Ruta',p.origen+' a '+p.destino],['Registrado',new Date(p.created_at).toLocaleDateString('es-CO')]].forEach(([k,v])=>{
   const l=document.createElement('div'),s=document.createElement('b');
   s.textContent=k+': ';l.append(s,v);d.appendChild(l);
  });
 }
 r.appendChild(d);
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
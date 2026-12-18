const crypto = require('crypto');
const URL_SB = process.env.SUPABASE_URL || 'https://dlguoyukskizakniphyg.supabase.co';
const KEY = process.env.SUPABASE_SECRET_KEY || '';
const PUB = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_aHirCNM604Bl4womluAohQ_7dKmoWl0';
const ESTADOS = ['Solicitud recibida','Gu\u00eda generada','Pedido recogido','En tránsito','En bodega de destino','En distribución','Entregado','Novedad','Devuelto','Gu\u00eda cancelada'];

async function rest(ruta, o) {
  o = o || {};
  const r = await fetch(URL_SB + '/rest/v1/' + ruta, {
    method: o.method || 'GET',
    headers: Object.assign({ apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=representation' }, o.headers || {}),
    body: o.body ? JSON.stringify(o.body) : undefined
  });
  const t = await r.text();
  let d = null;
  try { d = t ? JSON.parse(t) : null; } catch (e) { d = t; }
  return { ok: r.ok, status: r.status, data: d };
}

async function usuarioDe(req) {
  const tk = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!tk) return null;
  const r = await fetch(URL_SB + '/auth/v1/user', { headers: { apikey: PUB, Authorization: 'Bearer ' + tk } });
  return r.ok ? r.json() : null;
}

async function esAdmin(id) {
  const r = await rest('profiles?id=eq.' + encodeURIComponent(id) + '&select=rol');
  return !!(r.ok && r.data && r.data[0] && r.data[0].rol === 'admin');
}

function igual(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function mapearEstado(t) {
  if (!t) return null;
  const exacto = ESTADOS.find(e => e.toLowerCase() === String(t).toLowerCase());
  if (exacto) return exacto;
  const s = String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/devuel|retorn/.test(s)) return 'Devuelto';
  if (/no entregad|sin entregar|novedad|siniestr|rechaz|ausente|direccion errada|intento/.test(s)) return 'Novedad';
  if (/entregad/.test(s)) return 'Entregado';
  if (/reparto|distribuc|ruta de entrega|en camino/.test(s)) return 'En distribución';
  if (/bodega|centro de distribucion|centro operativo|destino/.test(s)) return 'En bodega de destino';
  if (/transito|transporte|despachad/.test(s)) return 'En tránsito';
  if (/recogid|recolect|admitid|recibido/.test(s)) return 'Pedido recogido';
  return null;
}

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function enviarCorreo(para, asunto, html) {
  if (!process.env.RESEND_API_KEY) return { ok: false, detalle: 'Falta RESEND_API_KEY' };
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM || 'K&C Logistics <onboarding@resend.dev>', to: [para], subject: asunto, html })
  });
  const t = await r.text();
  return { ok: r.ok, detalle: r.ok ? 'Enviado' : t.slice(0, 300) };
}

async function avisarEstado(p, sitio) {
  const pf = await rest('profiles?id=eq.' + encodeURIComponent(p.user_id) + '&select=email,nombre');
  const v = pf.ok && pf.data && pf.data[0];
  let r;
  let destino = null;
  if (!v || !v.email) {
    r = { ok: false, detalle: 'El vendedor no tiene correo registrado' };
  } else {
    destino = v.email;
    const html = '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#16213a">'
      + '<h2 style="color:#071d49">K&amp;C Logistics</h2>'
      + '<p>Hola ' + esc(v.nombre || p.vendedor) + ', tu pedido <b>' + esc(p.codigo) + '</b> cambió de estado.</p>'
      + '<p style="font-size:18px"><b>' + esc(p.estado) + '</b></p>'
      + '<p>Destinatario: ' + esc(p.destinatario) + ' - ' + esc(p.destino) + '</p>'
      + (p.guia ? '<p>Guía ' + esc(p.transportadora || '') + ': <b>' + esc(p.guia) + '</b></p>' : '')
      + '<p><a href="' + esc(sitio) + '/panel.html">Ver mi panel</a></p></div>';
    r = await enviarCorreo(v.email, 'Tu pedido ' + p.codigo + ': ' + p.estado, html);
  }
  await rest('notificaciones', { method: 'POST', body: { pedido_id: p.id, canal: 'correo', destino, estado: p.estado, ok: r.ok, detalle: r.detalle } });
  return r;
}

module.exports = { rest, usuarioDe, esAdmin, igual, mapearEstado, avisarEstado, ESTADOS, KEY };
const crypto = require('crypto');
const L = require('./_lib');
const BASE = process.env.MIPAQUETE_BASE || 'https://api-v2.dev.mpr.mipaquete.com';

async function mp(ruta, metodo, cuerpo) {
  const r = await fetch(BASE + ruta, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', apikey: process.env.MIPAQUETE_API_KEY || '', 'session-tracker': crypto.randomUUID() },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined
  });
  const t = await r.text();
  let d = null;
  try { d = t ? JSON.parse(t) : null; } catch (e) { d = t; }
  return { ok: r.ok, status: r.status, data: d };
}

const ent = (v, min) => Math.max(min === undefined ? 1 : min, Math.round(Number(v) || 0));
const tel = x => String(x || '').replace(/\D/g, '').slice(-10);
const dane = x => /^\d{8}$/.test(String(x || ''));
const esCod = p => p.servicio === 'Pago contra entrega';

function datosCotizar(p, d) {
  return {
    originLocationCode: String(d.daneOrigen),
    destinyLocationCode: String(d.daneDestino),
    height: ent(d.alto), width: ent(d.ancho), length: ent(d.largo), weight: ent(d.peso), quantity: 1,
    declaredValue: ent(d.valorDeclarado, 1000),
    saleValue: esCod(p) ? ent(p.recaudo, 0) : 0
  };
}

async function cotizar(p, d) {
  if (!dane(d.daneOrigen) || !dane(d.daneDestino)) return { error: 'Los códigos DANE deben tener 8 dígitos' };
  const r = await mp('/quoteShipping', 'POST', datosCotizar(p, d));
  if (!r.ok || !Array.isArray(r.data)) return { error: 'Mipaquete no devolvió cotización', detalle: r.data, status: r.status };
  return {
    lista: r.data.map(o => ({
      id: o.deliveryCompanyId,
      empresa: o.deliveryCompanyName,
      costo: Number(o.shippingCost) || 0,
      comision: esCod(p) ? (Number(Number(d.pago) === 102 ? o.collectionCommissionWithRate : o.collectionCommissionWithOutRate) || 0) : 0,
      minutos: o.shippingTime,
      score: o.score
    }))
  };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  if (!L.KEY) return res.status(500).json({ error: 'Falta SUPABASE_SECRET_KEY en Vercel' });
  if (!process.env.MIPAQUETE_API_KEY) return res.status(500).json({ error: 'Falta MIPAQUETE_API_KEY en Vercel' });
  const u = await L.usuarioDe(req);
  if (!u) return res.status(401).json({ error: 'Supabase no reconocio tu sesion. Cierra sesion y vuelve a ingresar.' });
  const ad = await L.rest('profiles?id=eq.' + encodeURIComponent(u.id) + '&select=rol');
  if (!ad.ok) return res.status(500).json({ error: 'Supabase rechazo la clave secreta del servidor (codigo ' + ad.status + ').' });
  if (!(ad.data && ad.data[0] && ad.data[0].rol === 'admin')) return res.status(403).json({ error: 'Esta cuenta no tiene rol de administrador.' });

  const d = req.body || {};
  const id = String(d.pedido_id || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'pedido_id inválido' });
  const q = await L.rest('pedidos?id=eq.' + id + '&select=*');
  const p = q.ok && q.data && q.data[0];
  if (!p) return res.status(404).json({ error: 'Pedido no encontrado' });

  try {
    if (d.accion === 'cotizar') {
      const c = await cotizar(p, d);
      return res.status(c.error ? 502 : 200).json(c);
    }

    if (d.accion === 'crear') {
      if (p.mp_code) return res.status(409).json({ error: 'Este pedido ya tiene un envío en mipaquete (' + p.mp_code + ')' });
      if (!String(d.direccionRecogida || '').trim()) return res.status(400).json({ error: 'Falta la dirección de recogida' });
      const c = await cotizar(p, d);
      if (c.error) return res.status(502).json(c);
      const opt = c.lista.find(o => o.id === d.empresa);
      if (!opt) return res.status(400).json({ error: 'Esa transportadora no está disponible para esta ruta' });

      const pf = await L.rest('profiles?id=eq.' + p.user_id + '&select=nombre,apellidos,email,tipo_documento,numero_documento,tipo_verificacion');
      const v = (pf.ok && pf.data && pf.data[0]) || {};
      const nit = String(v.numero_documento || '').replace(/\D/g, '');
      if (!nit) return res.status(400).json({ error: 'El vendedor no tiene número de documento en su perfil' });
      if (!v.email) return res.status(400).json({ error: 'El vendedor no tiene correo en su perfil' });
      const tipoDoc = /^(CC|NIT|CE|PP|TI)$/i.test(v.tipo_documento || '') ? String(v.tipo_documento).toUpperCase() : (v.tipo_verificacion === 'empresa' ? 'NIT' : 'CC');
      const partes = String(p.destinatario || '').trim().split(/\s+/);
      const cod = esCod(p);

      const cuerpo = {
        sender: { name: v.nombre || p.vendedor, surname: v.apellidos || 'N/A', cellPhone: tel(p.telefono), prefix: '+57', email: v.email, pickupAddress: String(d.direccionRecogida).trim(), nit, nitType: tipoDoc },
        receiver: { name: partes[0] || 'Cliente', surname: partes.slice(1).join(' ') || 'N/A', email: v.email, prefix: '+57', cellPhone: tel(p.tel_destino), destinationAddress: String(p.direccion || '') + ', ' + String(p.destino || '') },
        productInformation: { quantity: 1, width: ent(d.ancho), large: ent(d.largo), height: ent(d.alto), weight: ent(d.peso), forbiddenProduct: true, productReference: String(p.codigo), declaredValue: ent(d.valorDeclarado, 1000) },
        locate: { originDaneCode: String(d.daneOrigen), destinyDaneCode: String(d.daneDestino) },
        channel: 'K&C Logistics',
        deliveryCompany: d.empresa,
        description: String(p.producto || 'Producto').slice(0, 100),
        comments: 'Pedido ' + p.codigo,
        paymentType: Number(d.pago) === 102 ? 102 : 101,
        valueCollection: cod ? ent(p.recaudo, 0) : 0,
        requestPickup: !!d.recoger,
        adminTransactionData: { saleValue: cod ? ent(p.recaudo, 0) : 0 }
      };
      const r = await mp('/createSending', 'POST', cuerpo);
      if (!r.ok || !r.data || !r.data.mpCode) return res.status(502).json({ error: 'Mipaquete rechazó el envío', detalle: r.data });

      const flete = opt.costo + opt.comision;
      await L.rest('pedidos?id=eq.' + id, { method: 'PATCH', body: { mp_code: String(r.data.mpCode), transportadora: opt.empresa, flete } });
      return res.status(200).json({ ok: true, mp_code: r.data.mpCode, transportadora: opt.empresa, flete });
    }

    if (d.accion === 'sincronizar') {
      if (!p.mp_code) return res.status(400).json({ error: 'Este pedido aún no tiene envío en mipaquete' });
      const f = x => x.toISOString().slice(0, 10);
      const r = await mp('/getSendings/1', 'POST', { confirmationDate: { init: f(new Date(Date.now() - 90 * 864e5)), end: f(new Date()) }, pageSize: 50 });
      if (!r.ok) return res.status(502).json({ error: 'Mipaquete no respondió', detalle: r.data });
      const lista = (r.data && r.data.sendings) || [];
      const s = lista.find(x => String(x['Código mipaquete']) === String(p.mp_code));
      if (!s) return res.status(200).json({ ok: true, encontrado: false, mensaje: 'Mipaquete todavía no lista este envío. Intenta en unos minutos.' });

      const parche = {};
      const g = String(s['Número de Guía'] || '');
      if (g && !/no disponible/i.test(g) && g !== p.guia) parche.guia = g;
      const pdfs = Array.isArray(s.pdfGuide) ? s.pdfGuide : [];
      const pdf = pdfs.find(x => /guide|guia|rotulo/i.test(x) && !/relation|relacion/i.test(x)) || pdfs[0];
      if (pdf && pdf !== p.guia_pdf) parche.guia_pdf = pdf;
      const est = L.mapearEstado(s['Estado actual del envío']);
      if (est && est !== p.estado) parche.estado = est;
      if (Object.keys(parche).length) {
        const up = await L.rest('pedidos?id=eq.' + id, { method: 'PATCH', body: parche });
        const np = up.ok && up.data && up.data[0];
        if (np && parche.estado) await L.avisarEstado(np, 'https://' + req.headers.host);
      }
      return res.status(200).json({ ok: true, encontrado: true, guia: g, estado_mipaquete: s['Estado actual del envío'], cambios: parche });
    }

    return res.status(400).json({ error: 'Acción no válida' });
  } catch (e) {
    return res.status(500).json({ error: 'Error interno: ' + e.message });
  }
};
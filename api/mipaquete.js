const L = require('./_lib');

function buscar(o, nombres, n) {
  n = n || 0;
  if (!o || typeof o !== 'object' || n > 6) return undefined;
  for (const k of Object.keys(o)) {
    if (nombres.includes(k.toLowerCase()) && o[k] !== null && typeof o[k] !== 'object') return o[k];
  }
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (v && typeof v === 'object') {
      const r = buscar(v, nombres, n + 1);
      if (r !== undefined) return r;
    }
  }
  return undefined;
}

function ultimoEstado(b) {
  if (Array.isArray(b.tracking) && b.tracking.length) {
    const u = b.tracking[b.tracking.length - 1];
    if (u && u.updateState) return u.updateState;
  }
  return buscar(b, ['updatestate', 'estado actual del envío', 'state', 'status', 'estado']);
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  const clave = process.env.MIPAQUETE_WEBHOOK_KEY;
  const k = req.headers['x-webhook-key'] || (req.query && req.query.k) || '';
  if (!clave || !L.igual(k, clave)) return res.status(401).json({ error: 'No autorizado' });
  if (!L.KEY) return res.status(500).json({ error: 'Falta SUPABASE_SECRET_KEY' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = { texto: b }; } }
  b = b || {};

  const guia = String(buscar(b, ['guidenumber', 'guianumber', 'número de guía', 'numero de guia', 'guide', 'guia', 'trackingnumber']) || '').trim();
  const mpc = String(buscar(b, ['mpcode', 'código mipaquete', 'codigo mipaquete', 'mipaquetecode']) || '').trim();
  const texto = ultimoEstado(b);
  const estado = L.mapearEstado(texto);
  let resultado = 'sin guia ni codigo en el mensaje';

  let ped = null;
  if (guia && !/no disponible/i.test(guia)) {
    const q = await L.rest('pedidos?guia=eq.' + encodeURIComponent(guia) + '&select=id,estado,guia');
    ped = q.ok && q.data && q.data[0];
  }
  if (!ped && mpc) {
    const q = await L.rest('pedidos?mp_code=eq.' + encodeURIComponent(mpc) + '&select=id,estado,guia');
    ped = q.ok && q.data && q.data[0];
  }

  if (guia || mpc) {
    if (!ped) resultado = 'no hay pedido con guia ' + guia + ' ni codigo ' + mpc;
    else {
      const parche = {};
      if (estado && estado !== ped.estado) parche.estado = estado;
      if (guia && !/no disponible/i.test(guia) && !ped.guia) parche.guia = guia;
      if (!Object.keys(parche).length) resultado = estado ? 'sin cambios (' + estado + ')' : 'estado sin cambio en el panel: ' + texto;
      else {
        const up = await L.rest('pedidos?id=eq.' + ped.id, { method: 'PATCH', body: parche });
        const p = up.ok && up.data && up.data[0];
        if (p) {
          if (parche.estado) await L.avisarEstado(p, 'https://' + req.headers.host);
          resultado = 'actualizado: ' + JSON.stringify(parche);
        } else resultado = 'no se pudo actualizar';
      }
    }
  }

  const raw = JSON.stringify(b);
  await L.rest('webhook_log', { method: 'POST', body: { origen: 'mipaquete', payload: raw.length > 20000 ? { recortado: raw.slice(0, 20000) } : b, resultado } });
  return res.status(200).json({ ok: true });
};
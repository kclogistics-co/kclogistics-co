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
  return buscar(b, ['updatestate', 'state', 'status', 'estado']);
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  const clave = process.env.MIPAQUETE_WEBHOOK_KEY;
  const k = (req.query && req.query.k) || '';
  if (!clave || !L.igual(k, clave)) return res.status(401).json({ error: 'No autorizado' });
  if (!L.KEY) return res.status(500).json({ error: 'Falta SUPABASE_SECRET_KEY' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = { texto: b }; } }
  b = b || {};

  const guia = String(buscar(b, ['guidenumber', 'guide', 'guia', 'guianumber', 'trackingnumber']) || '').trim();
  const texto = ultimoEstado(b);
  const estado = L.mapearEstado(texto);
  let resultado = 'sin guia en el mensaje';

  if (guia) {
    const q = await L.rest('pedidos?guia=eq.' + encodeURIComponent(guia) + '&select=id,estado');
    const ped = q.ok && q.data && q.data[0];
    if (!ped) resultado = 'no hay pedido con la guia ' + guia;
    else if (!estado) resultado = 'estado no reconocido: ' + texto;
    else if (ped.estado === estado) resultado = 'sin cambios (' + estado + ')';
    else {
      const up = await L.rest('pedidos?id=eq.' + ped.id, { method: 'PATCH', body: { estado } });
      const p = up.ok && up.data && up.data[0];
      if (p) { await L.avisarEstado(p, 'https://' + req.headers.host); resultado = 'actualizado a ' + estado; }
      else resultado = 'no se pudo actualizar';
    }
  }

  const raw = JSON.stringify(b);
  await L.rest('webhook_log', { method: 'POST', body: { origen: 'mipaquete', payload: raw.length > 20000 ? { recortado: raw.slice(0, 20000) } : b, resultado } });
  return res.status(200).json({ ok: true });
};
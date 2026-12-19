const L = require('./_lib');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
  if (!L.KEY) return res.status(500).json({ error: 'Falta SUPABASE_SECRET_KEY en Vercel' });
  const u = await L.usuarioDe(req);
  if (!u) return res.status(401).json({ error: 'Supabase no reconocio tu sesion. Cierra sesion y vuelve a ingresar.' });
  const ad = await L.rest('profiles?id=eq.' + encodeURIComponent(u.id) + '&select=rol');
  if (!ad.ok) return res.status(500).json({ error: 'Supabase rechazo la clave secreta del servidor (codigo ' + ad.status + ').' });
  if (!(ad.data && ad.data[0] && ad.data[0].rol === 'admin')) return res.status(403).json({ error: 'Esta cuenta no tiene rol de administrador.' });
  const id = String((req.body && req.body.pedido_id) || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'pedido_id inválido' });
  const r = await L.rest('pedidos?id=eq.' + id + '&select=*');
  const p = r.ok && r.data && r.data[0];
  if (!p) return res.status(404).json({ error: 'Pedido no encontrado' });
  const out = await L.avisarEstado(p, 'https://' + req.headers.host);
  return res.status(200).json(out);
};
const express = require('express');
const crypto = require('crypto');
const pool = require('../db/pool');
const { vereisInteken } = require('../auth/session');

const router = express.Router();
const BUCKET = 'projekte';
const MAKS_GREPE = 5 * 1024 * 1024;
const GELDIG_VIR_SEKONDES = 3600;

const TOEGELATE = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

function ontleedDatastring(data) {
  if (typeof data !== 'string') {
    throw new Error("Die lêer moet as 'n datastring gestuur word");
  }
  const pas = /^data:([^;]+);base64,(.+)$/s.exec(data);
  if (!pas) throw new Error("Die lêer se datastring is nie reg nie");
  return { mime: pas[1].toLowerCase(), grepe: Buffer.from(pas[2], 'base64') };
}

async function stoor(gebruikerId, data, voorvoegsel) {
  const { mime, grepe } = ontleedDatastring(data);
  const uitbreiding = TOEGELATE[mime];
  if (!uitbreiding) throw new Error('Net PNG, JPEG, WebP en PDF mag opgelaai word');
  if (grepe.length > MAKS_GREPE) throw new Error('Die lêer mag nie groter as 5 MB wees nie');
  if (grepe.length === 0) throw new Error('Die lêer is leeg');

  const naam = `${voorvoegsel}-${crypto.randomBytes(16).toString('hex')}.${uitbreiding}`;
  const pad = `${gebruikerId}/${naam}`;

  await pool.query(
    `insert into public.projek_lêers (pad, mime, grepe, groote)
     values ($1, $2, $3, $4)`,
    [pad, mime, grepe, grepe.length]
  );

  return pad;
}

function teken(pad, vervalOp) {
  const geheim = process.env.STORAGE_TEKEN_GEHEIM;
  if (!geheim) throw new Error('STORAGE_TEKEN_GEHEIM moet in .env gestel wees');
  return crypto.createHmac('sha256', geheim).update(`${pad}:${vervalOp}`).digest('hex');
}

function maakSkakel(pad) {
  const vervalOp = Math.floor(Date.now() / 1000) + GELDIG_VIR_SEKONDES;
  const params = new URLSearchParams({
    pad, verval: String(vervalOp), handtekening: teken(pad, vervalOp),
  });
  return `/api/projekte/oplaai?${params.toString()}`;
}

router.use(vereisInteken);

router.post('/', async (req, res) => {
  const { soort, data } = req.body ?? {};
  if (soort !== 'logo' && soort !== 'bankbewys') {
    return res.status(400).json({ error: 'soort moet "logo" of "bankbewys" wees' });
  }
  try {
    const pad = await stoor(req.gebruiker.id, data, soort);
    res.status(201).json({ pad, url: maakSkakel(pad) });
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message });
  }
});

router.get('/', async (req, res) => {
  const pad = String(req.query.pad ?? '').trim();
  const verval = Number(req.query.verval);
  const handtekening = String(req.query.handtekening ?? '');

  if (!pad || !verval || !handtekening) {
    return res.status(400).json({ error: 'pad, verval en handtekening is verpligtend' });
  }
  if (!pad.startsWith(`${req.gebruiker.id}/`)) {
    return res.status(403).json({ error: 'Jy mag nie daardie lêer lees nie' });
  }
  if (verval < Math.floor(Date.now() / 1000)) {
    return res.status(410).json({ error: 'Die skakel het verval' });
  }

  const verwag = teken(pad, verval);
  if (handtekening.length !== verwag.length ||
      !crypto.timingSafeEqual(Buffer.from(handtekening), Buffer.from(verwag))) {
    return res.status(403).json({ error: 'Die handtekening is verkeerd' });
  }

  try {
    const r = await pool.query('select mime, grepe from public.projek_lêers where pad = $1', [pad]);
    if (r.rows.length === 0) return res.status(404).json({ error: 'Die lêer bestaan nie' });
    res.setHeader('Content-Type', r.rows[0].mime);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(r.rows[0].grepe);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Kon nie die lêer lees nie' });
  }
});

module.exports = router;

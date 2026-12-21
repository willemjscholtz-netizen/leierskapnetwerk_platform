const express = require('express');
const pool = require('../db/pool');
const { vereisInteken } = require('../auth/session');

const router = express.Router();

// Alles hier vereis 'n ingetekende gebruiker
router.use(vereisInteken);

// ---------------------------------------------------------------
// Hulpfunksies
// ---------------------------------------------------------------

function teksOfNull(waarde) {
  if (waarde === undefined || waarde === null) return null;
  const skoon = String(waarde).trim();
  return skoon === '' ? null : skoon;
}

// 'n Aan/af-skakelaar kom as boolean, of as 'true'/'on' uit 'n vorm.
function isAan(waarde) {
  if (waarde === true || waarde === 'true' || waarde === 'on' || waarde === 1) return true;
  return false;
}

// Die 1500-karakter perk staan ook in die databasis. Ons toets dit
// hier eerste sodat die gebruiker 'n leesbare boodskap kry in
// plaas van 'n databasis-fout.
const MAKS_TEKS = 1500;

function toetsLengte(veld, waarde, foute) {
  if (waarde !== null && waarde.length > MAKS_TEKS) {
    foute.push(`${veld} mag nie meer as ${MAKS_TEKS} karakters wees nie`);
  }
}

// ---------------------------------------------------------------
// GET /api/projekte/katalogus
//
// Die kategorieë en subkategorieë wat die gebruiker in sy
// voorkeure gekies het. Die Skep Projek-bladsy mag net hieruit
// kies - nie uit die hele katalogus nie.
// ---------------------------------------------------------------
router.get('/katalogus', async (req, res) => {
  try {
    const result = await pool.query(
      `select v.id             as kategorie_id,
              v.naam           as kategorie_naam,
              v.volgorde       as kategorie_volgorde,
              b.id             as subkategorie_id,
              b.naam           as subkategorie_naam,
              b.volgorde       as subkategorie_volgorde
         from public."Gebruiker_Belangstellings" gb
         join public."Belangstellings" b     on b.id = gb.belangstelling_id
         join public."Belangstellingsveld" v on v.id = b.belangstellingsveld_id
        where gb.gebruiker_id = $1
          and b.aktief = true
          and v.aktief = true
        order by v.volgorde, v.naam, b.volgorde, b.naam`,
      [req.gebruiker.id]
    );

    // Groepeer die subkategorieë onder hul kategorie
    const kategoriee = [];
    const perId = new Map();

    for (const ry of result.rows) {
      let kat = perId.get(ry.kategorie_id);
      if (!kat) {
        kat = {
          id: ry.kategorie_id,
          naam: ry.kategorie_naam,
          subkategoriee: [],
        };
        perId.set(ry.kategorie_id, kat);
        kategoriee.push(kat);
      }
      kat.subkategoriee.push({
        id: ry.subkategorie_id,
        naam: ry.subkategorie_naam,
      });
    }

    res.json({ kategoriee });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Kon nie die kategorieë lees nie' });
  }
});

// ---------------------------------------------------------------
// GET /api/projekte/gebruikers?soek=
//
// Soekbare kampioen-keuse. Soek oor die voornaam, van en e-pos.
// Ons gee net die minimum terug wat die keuse-lys nodig het -
// geen wagwoord-hashes of sessies nie.
// ---------------------------------------------------------------
router.get('/gebruikers', async (req, res) => {
  const soek = teksOfNull(req.query.soek);

  if (!soek || soek.length < 2) {
    return res.json({ gebruikers: [] });
  }

  try {
    const result = await pool.query(
      `select id,
              first_name,
              last_name,
              email,
              profile_photo
         from public.users
        where first_name ilike $1
           or last_name  ilike $1
           or email      ilike $1
           or (first_name || ' ' || last_name) ilike $1
        order by first_name, last_name
        limit 20`,
      [`%${soek}%`]
    );

    res.json({ gebruikers: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Kon nie gebruikers soek nie' });
  }
});

// ---------------------------------------------------------------
// GET /api/projekte
//
// Die gebruiker se eie projekte: waar hy die skepper of die
// kampioen is.
// ---------------------------------------------------------------
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `select p.id, p.naam, p.opsomming, p.logo_url, p.teikendatum,
              p.area, p.geskep_op, p.bygewerk_op,
              v.naam as kategorie_naam,
              b.naam as subkategorie_naam,
              u.first_name as kampioen_voornaam,
              u.last_name  as kampioen_van
         from public."Projekte" p
         left join public."Belangstellingsveld" v on v.id = p.kategorie_id
         left join public."Belangstellings"     b on b.id = p.subkategorie_id
         join public.users u on u.id = p.kampioen_id
        where p.geskep_deur_id = $1
           or p.kampioen_id = $1
        order by p.geskep_op desc`,
      [req.gebruiker.id]
    );

    res.json({ projekte: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Kon nie die projekte lees nie' });
  }
});

// ---------------------------------------------------------------
// POST /api/projekte
//
// Skep 'n projek met alles in een transaksie. As een stuk
// misluk, bly daar geen halwe projek in die databasis nie.
// ---------------------------------------------------------------
router.post('/', async (req, res) => {
  const b = req.body ?? {};
  const foute = [];

  // --- Projekbesonderhede ------------------------------------
  const naam = teksOfNull(b.naam);
  if (!naam) foute.push('Projeknaam is verpligtend');

  const opsomming = teksOfNull(b.opsomming);
  const logoUrl = teksOfNull(b.logoUrl);
  const area = teksOfNull(b.area);
  const teikendatum = teksOfNull(b.teikendatum);

  if (teikendatum && !/^\d{4}-\d{2}-\d{2}$/.test(teikendatum)) {
    foute.push('Teikendatum moet die vorm yyyy-mm-dd hê');
  }

  // --- Kampioen ----------------------------------------------
  const kampioenId = Number(b.kampioenId);
  if (!Number.isInteger(kampioenId) || kampioenId <= 0) {
    foute.push('Kampioen is verpligtend');
  }

  // --- Kategorie en subkategorie -----------------------------
  // Slegs een kategorie met een subkategorie. Albei of niks.
  const kategorieId = b.kategorieId === null || b.kategorieId === undefined
    ? null : Number(b.kategorieId);
  const subkategorieId = b.subkategorieId === null || b.subkategorieId === undefined
    ? null : Number(b.subkategorieId);

  if ((kategorieId === null) !== (subkategorieId === null)) {
    foute.push('Kies een kategorie met een subkategorie daaronder');
  }

  // --- Projekomskrywing --------------------------------------
  const begunstigdes = teksOfNull(b.begunstigdes);
  const doelwitte = teksOfNull(b.doelwitte);
  toetsLengte('Doelwitte', doelwitte, foute);

  // --- Projekbehoeftes ---------------------------------------
  const blootstellingAan = isAan(b.blootstellingAan);
  const opleidingAan = isAan(b.opleidingAan);
  const vrywilligersAan = isAan(b.vrywilligersAan);
  const monetereAan = isAan(b.monetereAan);
  const toerustingAan = isAan(b.toerustingAan);
  const adviesAan = isAan(b.adviesAan);

  const blootstellingBeskrywing = teksOfNull(b.blootstellingBeskrywing);
  toetsLengte('Blootstelling-beskrywing', blootstellingBeskrywing, foute);

  let vrywilligersAantal = null;
  if (vrywilligersAan) {
    const n = Number(b.vrywilligersAantal);
    if (!Number.isInteger(n) || n < 0 || n > 1000000) {
      foute.push('Aantal vrywilligers moet tussen 0 en 1 000 000 wees');
    } else {
      vrywilligersAantal = n;
    }
  }

  const vrywilligersBeskrywing = teksOfNull(b.vrywilligersBeskrywing);
  if (vrywilligersAan) toetsLengte('Vrywilligers-beskrywing', vrywilligersBeskrywing, foute);

  let monetereBedrag = null;
  if (monetereAan) {
    const n = Number(b.monetereBedrag);
    if (!Number.isFinite(n) || n < 0) {
      foute.push("Bedrag moet 'n geldige randwaarde wees");
    } else {
      monetereBedrag = n;
    }
  }

  const toerustingBeskrywing = teksOfNull(b.toerustingBeskrywing);
  if (toerustingAan) toetsLengte('Toerusting-beskrywing', toerustingBeskrywing, foute);

  const adviesBeskrywing = teksOfNull(b.adviesBeskrywing);
  if (adviesAan) toetsLengte('Advies-beskrywing', adviesBeskrywing, foute);

  // --- Bankbesonderhede --------------------------------------
  // Net nodig as die projek monetêre donasies neem.
  const bankNaam = teksOfNull(b.bankNaam);
  const bankTakkode = teksOfNull(b.bankTakkode);
  const bankTaknaam = teksOfNull(b.bankTaknaam);
  const bankRekeningnaam = teksOfNull(b.bankRekeningnaam);
  const bankRekeningnommer = teksOfNull(b.bankRekeningnommer);
  const bankBewysUrl = teksOfNull(b.bankBewysUrl);

  if (monetereAan) {
    if (!bankNaam) foute.push('Banknaam is verpligtend vir monetêre donasies');
    if (!bankRekeningnaam) foute.push('Rekeningnaam is verpligtend vir monetêre donasies');
    if (!bankRekeningnommer) foute.push('Rekeningnommer is verpligtend vir monetêre donasies');

    if (!bankTakkode && !bankTaknaam) {
      foute.push("Gee óf 'n takkode (6 syfers) óf 'n taknaam");
    }
    if (bankTakkode && bankTaknaam) {
      foute.push('Gee net een van takkode of taknaam, nie albei nie');
    }
    if (bankTakkode && !/^\d{6}$/.test(bankTakkode)) {
      foute.push('Takkode moet presies 6 syfers wees');
    }
  }

  if (foute.length) {
    return res.status(400).json({ error: foute[0], details: foute });
  }

  const kliënt = await pool.connect();
  try {
    await kliënt.query('begin');

    // Kyk dat die kampioen werklik bestaan, anders kry die
    // gebruiker 'n vreemde-sleutel-fout wat niks sê.
    const kampioen = await kliënt.query(
      'select id from public.users where id = $1',
      [kampioenId]
    );
    if (kampioen.rows.length === 0) {
      await kliënt.query('rollback');
      return res.status(400).json({ error: 'Daardie kampioen bestaan nie' });
    }

    // En dat die subkategorie werklik onder die gekose
    // kategorie val. Anders kan 'n mens twee los goed stuur.
    if (kategorieId !== null) {
      const paar = await kliënt.query(
        `select id
           from public."Belangstellings"
          where id = $1 and belangstellingsveld_id = $2`,
        [subkategorieId, kategorieId]
      );
      if (paar.rows.length === 0) {
        await kliënt.query('rollback');
        return res.status(400).json({
          error: 'Die subkategorie val nie onder daardie kategorie nie',
        });
      }
    }

    const result = await kliënt.query(
      `insert into public."Projekte" (
         naam, opsomming, logo_url, teikendatum, area,
         kampioen_id, geskep_deur_id,
         kategorie_id, subkategorie_id,
         begunstigdes, doelwitte,
         blootstelling_aan, blootstelling_beskrywing,
         opleiding_aan,
         vrywilligers_aan, vrywilligers_aantal, vrywilligers_beskrywing,
         monetere_aan, monetere_bedrag,
         toerusting_aan, toerusting_beskrywing,
         advies_aan, advies_beskrywing,
         bank_naam, bank_takkode, bank_taknaam,
         bank_rekeningnaam, bank_rekeningnommer, bank_bewys_url
       ) values (
         $1, $2, $3, $4, $5,
         $6, $7,
         $8, $9,
         $10, $11,
         $12, $13,
         $14,
         $15, $16, $17,
         $18, $19,
         $20, $21,
         $22, $23,
         $24, $25, $26,
         $27, $28, $29
       )
       returning id, naam, geskep_op`,
      [
        naam, opsomming, logoUrl, teikendatum, area,
        kampioenId, req.gebruiker.id,
        kategorieId, subkategorieId,
        begunstigdes, doelwitte,
        blootstellingAan, blootstellingBeskrywing,
        opleidingAan,
        vrywilligersAan, vrywilligersAantal, vrywilligersBeskrywing,
        monetereAan, monetereBedrag,
        toerustingAan, toerustingBeskrywing,
        adviesAan, adviesBeskrywing,
        bankNaam, bankTakkode, bankTaknaam,
        bankRekeningnaam, bankRekeningnommer, bankBewysUrl,
      ]
    );

    await kliënt.query('commit');

    res.status(201).json({ projek: result.rows[0] });
  } catch (err) {
    await kliënt.query('rollback');
    console.error(err);
    res.status(500).json({ error: 'Kon nie die projek skep nie' });
  } finally {
    kliënt.release();
  }
});

module.exports = router;

import { useState, useEffect, useRef } from 'react';
import Kopbalk from '../components/Kopbalk';
import Uitleg from '../components/Uitleg';
import Navigasie from '../components/Navigasie';
import Veld from '../components/Veld';
import Knoppie from '../components/Knoppie';
import PenIkoon from '../components/PenIkoon';
import { PROVINSIES, vindProvinsie } from '../lib/provinsies';
import { api } from '../lib/api';
import './SkepProjek.css';

const MAKS = 1500;

// Die behoeftes met 'n aan/af-skakelaar. Een plek, sodat die
// vorm en die oorsig dieselfde lys gebruik.
const BEHOEFTES = [
  { kode: 'blootstelling', etiket: 'Blootstelling', hetTeks: true },
  { kode: 'opleiding', etiket: 'Opleiding', hetTeks: false },
  { kode: 'vrywilligers', etiket: 'Vrywilligers', hetTeks: true, hetAantal: true },
  { kode: 'monetere', etiket: 'Monetêre donasies', hetTeks: false, hetBedrag: true },
  { kode: 'toerusting', etiket: 'Donasies van toerusting en voorraad', hetTeks: true },
  { kode: 'advies', etiket: 'Advies en/of kundigheid', hetTeks: true },
];

function tekenGetal(waarde) {
  // 1 000 000 met 'n spasie as duisend-skeiding
  return String(waarde).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/**
 * 'n Teksarea met 'n karakterteller wat rooi word as jy oor die
 * 1500-karakter perk gaan.
 */
function Teksarea({ id, etiket, waarde, opVerandering, verpligtend, hulp, rye = 4 }) {
  const oor = waarde.length > MAKS;

  return (
    <div className={`veld${oor ? ' veld--fout' : ''}`}>
      <label className="veld__etiket" htmlFor={id}>
        {etiket}
        {verpligtend && <span className="veld__verpligtend" aria-hidden="true"> *</span>}
      </label>

      {hulp && <p className="veld__hulp">{hulp}</p>}

      <textarea
        id={id}
        className="veld__inset veld__inset--area"
        rows={rye}
        value={waarde}
        onChange={(e) => opVerandering(e.target.value)}
        aria-invalid={oor ? 'true' : undefined}
        aria-describedby={`${id}-teller`}
      />

      <p
        id={`${id}-teller`}
        className={`skep__teller${oor ? ' skep__teller--oor' : ''}`}
        role={oor ? 'alert' : undefined}
      >
        {tekenGetal(waarde.length)} / {tekenGetal(MAKS)}
        {oor && ' — te lank'}
      </p>
    </div>
  );
}

/**
 * Die Skep Projek-bladsy.
 *
 * Vier afdelings, presies soos gespesifiseer:
 *   1. Projekbesonderhede
 *   2. Projekomskrywing
 *   3. Projekbehoeftes (met aan/af skakelaars)
 *   4. Bankbesonderhede (net as monetêre donasies aan is)
 */
export default function SkepProjek({
  gebruiker,
  isEerste,
  opKanselleer,
  opGeskep,
  opTuis,
  opProfiel,
  opUitteken,
}) {
  // --- Projekbesonderhede ---------------------------------------
  const [naam, setNaam] = useState('');
  const [opsomming, setOpsomming] = useState('');
  const [logoData, setLogoData] = useState(null);   // base64
  const [teikendatum, setTeikendatum] = useState('');
  const [provinsie, setProvinsie] = useState('');
  const [dorp, setDorp] = useState('');
  const [dorpSoek, setDorpSoek] = useState('');
  const [kampioen, setKampioen] = useState(gebruiker ?? null);

  // --- Kampioen-soektog -----------------------------------------
  const [soek, setSoek] = useState('');
  const [resultate, setResultate] = useState([]);
  const [soekBesig, setSoekBesig] = useState(false);

  // --- Projekomskrywing -----------------------------------------
  const [katalogus, setKatalogus] = useState([]);
  const [kategorieId, setKategorieId] = useState('');
  const [subkategorieId, setSubkategorieId] = useState('');
  const [begunstigdes, setBegunstigdes] = useState('');
  const [doelwitte, setDoelwitte] = useState('');

  // --- Projekbehoeftes ------------------------------------------
  const [aan, setAan] = useState({
    blootstelling: false,
    opleiding: false,
    vrywilligers: false,
    monetere: false,
    toerusting: false,
    advies: false,
  });
  const [beskrywings, setBeskrywings] = useState({
    blootstelling: '',
    vrywilligers: '',
    toerusting: '',
    advies: '',
  });
  const [vrywilligersAantal, setVrywilligersAantal] = useState('');
  const [monetereBedrag, setMonetereBedrag] = useState('');

  // --- Bankbesonderhede -----------------------------------------
  const [bankNaam, setBankNaam] = useState('');
  const [takKies, setTakKies] = useState('kode');  // 'kode' | 'naam'
  const [bankTakkode, setBankTakkode] = useState('');
  const [bankTaknaam, setBankTaknaam] = useState('');
  const [bankRekeningnaam, setBankRekeningnaam] = useState('');
  const [bankRekeningnommer, setBankRekeningnommer] = useState('');
  const [bankBewys, setBankBewys] = useState(null);  // lêernaam vir wys

  // --- Vorm-toestand --------------------------------------------
  const [besig, setBesig] = useState(false);
  const [fout, setFout] = useState(null);

  const logoRef = useRef(null);
  const bewysRef = useRef(null);

  // --- Laai die gebruiker se kategorieë -------------------------
  useEffect(() => {
    api.projekteKatalogus()
      .then((d) => setKatalogus(d.kategoriee))
      .catch(() => setKatalogus([]));
  }, []);

  // --- Soek gebruikers vir die kampioen -------------------------
  useEffect(() => {
    if (soek.trim().length < 2) {
      setResultate([]);
      return;
    }

    let gekanselleer = false;
    setSoekBesig(true);

    const tyd = setTimeout(async () => {
      try {
        const d = await api.soekGebruikers(soek.trim());
        if (!gekanselleer) setResultate(d.gebruikers);
      } catch {
        if (!gekanselleer) setResultate([]);
      } finally {
        if (!gekanselleer) setSoekBesig(false);
      }
    }, 300);

    return () => {
      gekanselleer = true;
      clearTimeout(tyd);
    };
  }, [soek]);

  const gekoseKategorie = katalogus.find((k) => String(k.id) === String(kategorieId));
  const subkategoriee = gekoseKategorie?.subkategoriee ?? [];

  // --- Area: die provinsie en die dorp --------------------------
  const gekoseProvinsie = vindProvinsie(provinsie);
  const provinsieNaam = gekoseProvinsie?.naam ?? '';
  const dorpLys = gekoseProvinsie?.dorpe ?? [];
  const dorpSoekSkoon = dorpSoek.trim().toLowerCase();
  const gefilterdeDorpe = dorpSoekSkoon
    ? dorpLys.filter((d) => d.toLowerCase().includes(dorpSoekSkoon)).slice(0, 40)
    : dorpLys;

  async function leesLêer(lêer, maksGrootteKB) {
    if (!lêer) return null;
    if (lêer.size > maksGrootteKB * 1024) {
      throw new Error(`Die lêer mag nie groter as ${maksGrootteKB} KB wees nie`);
    }
    return new Promise((resolve, reject) => {
      const leser = new FileReader();
      leser.onload = () => resolve(leser.result);
      leser.onerror = () => reject(new Error('Kon nie die lêer lees nie'));
      leser.readAsDataURL(lêer);
    });
  }

  async function stuur(e) {
    e.preventDefault();
    setFout(null);

    // Vinnige kontroles voor ons die netwerk raak
    if (!naam.trim()) return setFout('Projeknaam is verpligtend');
    if (!kampioen) return setFout('Kies \'n kampioen');
    if (teikendatum && !/^\d{4}-\d{2}-\d{2}$/.test(teikendatum)) {
      return setFout('Teikendatum moet die vorm yyyy-mm-dd hê');
    }
    if (kategorieId && !subkategorieId) {
      return setFout('Kies ook \'n subkategorie onder die gekose kategorie');
    }
    if (aan.monetere) {
      if (!bankNaam.trim()) return setFout('Banknaam is verpligtend vir monetêre donasies');
      if (!bankRekeningnaam.trim()) return setFout('Rekeningnaam is verpligtend');
      if (!bankRekeningnommer.trim()) return setFout('Rekeningnommer is verpligtend');
      if (takKies === 'kode' && !/^\d{6}$/.test(bankTakkode)) {
        return setFout('Takkode moet presies 6 syfers wees');
      }
      if (takKies === 'naam' && !bankTaknaam.trim()) {
        return setFout('Gee \'n taknaam');
      }
    }

    setBesig(true);

    try {
      let logoUrl = null;
      let bankBewysUrl = null;

      // Die logo en die bewys word eers opgelaai. In hierdie
      // weergawe gaan die logo as 'n datastring saam; die
      // bankbewys se oplaai na Storage kom in die volgende stap.
      if (logoRef.current?.files?.[0]) {
        const data = await leesLêer(logoRef.current.files[0], 5000);
        const uitslag = await api.laaiOp('logo', data);
        logoUrl = uitslag.pad;
      }
      if (bewysRef.current?.files?.[0]) {
        const data = await leesLêer(bewysRef.current.files[0], 5000);
        const uitslag = await api.laaiOp('bankbewys', data);
        bankBewysUrl = uitslag.pad;
      }

      const data = {
        naam: naam.trim(),
        opsomming: opsomming.trim() || null,
        logoUrl,
        teikendatum: teikendatum || null,
        area: dorp && provinsieNaam ? `${dorp}, ${provinsieNaam}` : null,
        kampioenId: kampioen.id,

        kategorieId: kategorieId || null,
        subkategorieId: subkategorieId || null,

        begunstigdes: begunstigdes.trim() || null,
        doelwitte: doelwitte.trim() || null,

        blootstellingAan: aan.blootstelling,
        blootstellingBeskrywing: beskrywings.blootstelling.trim() || null,

        opleidingAan: aan.opleiding,

        vrywilligersAan: aan.vrywilligers,
        vrywilligersAantal: aan.vrywilligers ? Number(vrywilligersAantal) : null,
        vrywilligersBeskrywing: beskrywings.vrywilligers.trim() || null,

        monetereAan: aan.monetere,
        monetereBedrag: aan.monetere ? Number(monetereBedrag) : null,

        toerustingAan: aan.toerusting,
        toerustingBeskrywing: beskrywings.toerusting.trim() || null,

        adviesAan: aan.advies,
        adviesBeskrywing: beskrywings.advies.trim() || null,

        bankNaam: aan.monetere ? bankNaam.trim() : null,
        bankTakkode: aan.monetere && takKies === 'kode' ? bankTakkode : null,
        bankTaknaam: aan.monetere && takKies === 'naam' ? bankTaknaam.trim() : null,
        bankRekeningnaam: aan.monetere ? bankRekeningnaam.trim() : null,
        bankRekeningnommer: aan.monetere ? bankRekeningnommer.trim() : null,
        bankBewysUrl,
      };

      await api.skepProjek(data);
      opGeskep();
    } catch (err) {
      setFout(err.message);
    } finally {
      setBesig(false);
    }
  }

  const sybalk = (
    <Navigasie
      skerm="projekte"
      opGaan={(na) => {
        if (na === 'tuis' && opTuis) opTuis();
      }}
    />
  );

  const kop = (
    <Kopbalk
      gebruiker={gebruiker}
      opProfiel={opProfiel}
      opUitteken={opUitteken}
    />
  );

  return (
    <Uitleg header={kop} links={sybalk}>
      <form className="skep" onSubmit={stuur} noValidate>
        <h1 className="skep__titel">
          {isEerste ? 'Skep jou eerste projek' : 'Skep \'n projek'}
        </h1>

        {fout && <p className="skep__fout" role="alert">{fout}</p>}

        {/* ============ 1. Projekbesonderhede ================== */}
        <section className="skep__afdeling">
          <legend className="skep__afdeling-titel">Projekbesonderhede</legend>

          <Veld
            id="naam"
            etiket="Projeknaam"
            verpligtend
            waarde={naam}
            opVerandering={setNaam}
          />

          <Veld
            id="opsomming"
            etiket="Opsomming"
            hulp="Een of twee sinne oor wat die projek doen"
            waarde={opsomming}
            opVerandering={setOpsomming}
          />

          <div className="veld">
            <label className="veld__etiket" htmlFor="logo">
              Projeklogo <span className="veld__hulp-inlyn">(vierkantig)</span>
            </label>
            <input
              id="logo"
              ref={logoRef}
              type="file"
              accept="image/*"
              className="veld__inset"
              onChange={(e) => setLogoData(e.target.files?.[0]?.name ?? null)}
            />
            {logoData && <p className="veld__hulp">Gekies: {logoData}</p>}
          </div>

          <Veld
            id="teikendatum"
            etiket="Teikendatum"
            tipe="date"
            hulp="yyyy-mm-dd"
            waarde={teikendatum}
            opVerandering={setTeikendatum}
          />

          <div className="veld">
            <label className="veld__etiket" htmlFor="provinsie">Area</label>
            <p className="veld__hulp">Kies eers die provinsie, dan die dorp of stad.</p>

            <select
              id="provinsie"
              className="veld__inset"
              value={provinsie}
              onChange={(e) => {
                setProvinsie(e.target.value);
                setDorp('');
                setDorpSoek('');
              }}
            >
              <option value="">— Kies 'n provinsie —</option>
              {PROVINSIES.map((p) => (
                <option key={p.kode} value={p.kode}>{p.naam}</option>
              ))}
            </select>

            {provinsie && (
              <>
                <input
                  id="dorp-soek"
                  type="search"
                  className="veld__inset skep__dorp-soek"
                  value={dorpSoek}
                  onChange={(e) => setDorpSoek(e.target.value)}
                  placeholder="Tik om te soek…"
                  autoComplete="off"
                  aria-label="Soek 'n dorp of stad"
                />

                {gefilterdeDorpe.length > 0 ? (
                  <ul className="skep__resultate" role="listbox" aria-label="Dorpe">
                    {gefilterdeDorpe.map((d) => (
                      <li key={d}>
                        <button
                          type="button"
                          className={`skep__resultaat${dorp === d ? ' skep__resultaat--gekies' : ''}`}
                          aria-selected={dorp === d}
                          onClick={() => {
                            setDorp(d);
                            setDorpSoek('');
                          }}
                        >
                          <span className="skep__resultaat-naam">{d}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="veld__hulp">Geen dorp gevind nie. Tik 'n ander naam.</p>
                )}

                {dorp && (
                  <div className="skep__kampioen">
                    <span className="skep__kampioen-naam">
                      {dorp}, {provinsieNaam}
                    </span>
                    <button
                      type="button"
                      className="skep__kampioen-uit"
                      onClick={() => setDorp('')}
                    >
                      Verander
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="veld">
            <label className="veld__etiket" htmlFor="kampioen-soek">
              Kampioen <span className="veld__verpligtend" aria-hidden="true"> *</span>
            </label>
            <p className="veld__hulp">Die eienaar van die projek. Soek op naam of e-pos.</p>

            {kampioen && (
              <div className="skep__kampioen">
                <span className="skep__kampioen-naam">
                  {[kampioen.first_name, kampioen.last_name].filter(Boolean).join(' ')}
                  {kampioen.email ? ` · ${kampioen.email}` : ''}
                </span>
                <button
                  type="button"
                  className="skep__kampioen-uit"
                  onClick={() => {
                    setKampioen(null);
                    setSoek('');
                    setResultate([]);
                  }}
                >
                  Verander
                </button>
              </div>
            )}

            {!kampioen && (
              <>
                <input
                  id="kampioen-soek"
                  type="search"
                  className="veld__inset"
                  value={soek}
                  onChange={(e) => setSoek(e.target.value)}
                  placeholder="Tik 'n naam of e-pos…"
                  autoComplete="off"
                />
                {soekBesig && <p className="veld__hulp">Soek…</p>}

                {resultate.length > 0 && (
                  <ul className="skep__resultate" role="listbox" aria-label="Gebruikers">
                    {resultate.map((u) => (
                      <li key={u.id}>
                        <button
                          type="button"
                          className="skep__resultaat"
                          onClick={() => {
                            setKampioen(u);
                            setSoek('');
                            setResultate([]);
                          }}
                        >
                          <span className="skep__resultaat-naam">
                            {[u.first_name, u.last_name].filter(Boolean).join(' ')}
                          </span>
                          <span className="skep__resultaat-epos">{u.email}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {!soekBesig && soek.trim().length >= 2 && resultate.length === 0 && (
                  <p className="veld__hulp">Geen gebruikers gevind nie.</p>
                )}
              </>
            )}
          </div>
        </section>

        {/* ============ 2. Projekomskrywing ==================== */}
        <section className="skep__afdeling">
          <legend className="skep__afdeling-titel">Projekomskrywing</legend>

          <div className="veld">
            <label className="veld__etiket" htmlFor="kategorie">Kategorie</label>
            <p className="veld__hulp">
              Net die kategorieë uit jou voorkeure. Kies een.
            </p>
            <select
              id="kategorie"
              className="veld__inset"
              value={kategorieId}
              onChange={(e) => {
                setKategorieId(e.target.value);
                setSubkategorieId('');
              }}
            >
              <option value="">— Kies een —</option>
              {katalogus.map((k) => (
                <option key={k.id} value={k.id}>{k.naam}</option>
              ))}
            </select>
            {katalogus.length === 0 && (
              <p className="veld__hulp">
                Jy het nog geen voorkeure gekies nie. Stel dit eers in op jou profiel.
              </p>
            )}
          </div>

          <div className="veld">
            <label className="veld__etiket" htmlFor="subkategorie">Subkategorie</label>
            <p className="veld__hulp">Een subkategorie onder die gekose kategorie.</p>
            <select
              id="subkategorie"
              className="veld__inset"
              value={subkategorieId}
              onChange={(e) => setSubkategorieId(e.target.value)}
              disabled={!kategorieId}
            >
              <option value="">— Kies een —</option>
              {subkategoriee.map((s) => (
                <option key={s.id} value={s.id}>{s.naam}</option>
              ))}
            </select>
          </div>

          <Teksarea
            id="begunstigdes"
            etiket="Begunstigdes van die projek"
            waarde={begunstigdes}
            opVerandering={setBegunstigdes}
          />

          <Teksarea
            id="doelwitte"
            etiket="Doelwit(te)"
            hulp="'n Opsomming van maksimum 1500 karakters"
            waarde={doelwitte}
            opVerandering={setDoelwitte}
          />
        </section>

        {/* ============ 3. Projekbehoeftes ===================== */}
        <section className="skep__afdeling">
          <legend className="skep__afdeling-titel">Projekbehoeftes</legend>
          <p className="veld__hulp">
            Skakel aan waaroor die projek hulp nodig het.
          </p>

          {BEHOEFTES.map((b) => (
            <div key={b.kode} className="skep__behoefte">
              <label className="skep__skakelaar">
                <input
                  type="checkbox"
                  checked={aan[b.kode]}
                  onChange={(e) => setAan({ ...aan, [b.kode]: e.target.checked })}
                />
                <span className="skep__skakelaar-spoor" aria-hidden="true">
                  <span className="skep__skakelaar-knop" />
                </span>
                <span className="skep__skakelaar-etiket">{b.etiket}</span>
              </label>

              {aan[b.kode] && (
                <div className="skep__behoefte-inhoud">
                  {b.hetTeks && (
                    <Teksarea
                      id={`beskrywing-${b.kode}`}
                      etiket={`Besonderhede: ${b.etiket}`}
                      hulp="Maksimum 1500 karakters"
                      rye={3}
                      waarde={beskrywings[b.kode]}
                      opVerandering={(v) =>
                        setBeskrywings({ ...beskrywings, [b.kode]: v })
                      }
                    />
                  )}

                  {b.hetAantal && (
                    <Veld
                      id="vrywilligers-aantal"
                      etiket="Aantal vrywilligers nodig"
                      tipe="number"
                      waarde={vrywilligersAantal}
                      opVerandering={setVrywilligersAantal}
                      {...{ min: 0, max: 1000000 }}
                    />
                  )}

                  {b.hetBedrag && (
                    <Veld
                      id="monetere-bedrag"
                      etiket="Bedrag (R)"
                      tipe="number"
                      step="0.01"
                      waarde={monetereBedrag}
                      opVerandering={setMonetereBedrag}
                      {...{ min: 0 }}
                    />
                  )}
                </div>
              )}
            </div>
          ))}
        </section>

        {/* ============ 4. Bankbesonderhede ==================== */}
        {aan.monetere && (
          <section className="skep__afdeling">
            <legend className="skep__afdeling-titel">Bankbesonderhede</legend>
            <p className="veld__hulp">
              Nodig omdat die projek monetêre donasies neem.
            </p>

            <Veld
              id="bank-naam"
              etiket="Banknaam"
              verpligtend
              waarde={bankNaam}
              opVerandering={setBankNaam}
            />

            <fieldset className="skep__tak">
              <legend className="veld__etiket">Tak</legend>
              <p className="veld__hulp">Gee óf 'n takkode óf 'n taknaam.</p>

              <div className="skep__tak-keuse">
                <label>
                  <input
                    type="radio"
                    name="tak"
                    value="kode"
                    checked={takKies === 'kode'}
                    onChange={() => setTakKies('kode')}
                  />
                  Takkode
                </label>
                <label>
                  <input
                    type="radio"
                    name="tak"
                    value="naam"
                    checked={takKies === 'naam'}
                    onChange={() => setTakKies('naam')}
                  />
                  Taknaam
                </label>
              </div>

              {takKies === 'kode' ? (
                <Veld
                  id="bank-takkode"
                  etiket="Takkode"
                  hulp="6 syfers"
                  inputMode="numeric"
                  maxLength={6}
                  waarde={bankTakkode}
                  opVerandering={(v) => setBankTakkode(v.replace(/\D/g, '').slice(0, 6))}
                />
              ) : (
                <Veld
                  id="bank-taknaam"
                  etiket="Taknaam"
                  waarde={bankTaknaam}
                  opVerandering={setBankTaknaam}
                />
              )}
            </fieldset>

            <Veld
              id="bank-rekeningnaam"
              etiket="Rekeningnaam"
              verpligtend
              waarde={bankRekeningnaam}
              opVerandering={setBankRekeningnaam}
            />

            <Veld
              id="bank-rekeningnommer"
              etiket="Rekeningnommer"
              verpligtend
              waarde={bankRekeningnommer}
              opVerandering={setBankRekeningnommer}
            />

            <div className="veld">
              <label className="veld__etiket" htmlFor="bank-bewys">
                Bankbrief <span className="veld__hulp-inlyn">(PDF)</span>
              </label>
              <p className="veld__hulp">
                Laai die brief op wat die bankbesonderhede bevestig.
              </p>
              <input
                id="bank-bewys"
                ref={bewysRef}
                type="file"
                accept="application/pdf"
                className="veld__inset"
                onChange={(e) => setBankBewys(e.target.files?.[0]?.name ?? null)}
              />
              {bankBewys && <p className="veld__hulp">Gekies: {bankBewys}</p>}
            </div>
          </section>
        )}

        <div className="skep__knoppies">
          {opKanselleer && (
            <Knoppie variant="sekondere" onClick={opKanselleer}>
              Kanselleer
            </Knoppie>
          )}
          <Knoppie tipe="submit" besig={besig}>
            Skep projek
          </Knoppie>
        </div>
      </form>
    </Uitleg>
  );
}

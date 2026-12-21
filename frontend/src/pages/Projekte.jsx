import { useState, useEffect } from 'react';
import Kopbalk from '../components/Kopbalk';
import Uitleg from '../components/Uitleg';
import Navigasie from '../components/Navigasie';
import Knoppie from '../components/Knoppie';
import SkepProjek from './SkepProjek';
import { api } from '../lib/api';
import './Projekte.css';

/**
 * Die Projekte-bladsy.
 *
 * Twee toestande:
 *   1. Die gebruiker het nog geen projekte nie -> die Skep
 *      Projek-vorm kom dadelik te voorskyn.
 *   2. Daar is projekte -> 'n lys, met 'n knoppie om nog een
 *      te skep.
 */
export default function Projekte({ gebruiker, opTuis, opProfiel, opUitteken }) {
  const [projekte, setProjekte] = useState(null);
  const [fout, setFout] = useState(null);
  const [skep, setSkep] = useState(false);

  async function laai() {
    try {
      const data = await api.projekte();
      setProjekte(data.projekte);
      setFout(null);
    } catch (err) {
      setFout(err.message);
      setProjekte([]);
    }
  }

  useEffect(() => {
    laai();
  }, []);

  const sybalk = (
    <Navigasie
      skerm="projekte"
      opGaan={(na) => {
        if (na === 'tuis') opTuis();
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

  // --- Laai -----------------------------------------------------
  if (projekte === null) {
    return (
      <Uitleg header={kop} links={sybalk}>
        <p>Laai…</p>
      </Uitleg>
    );
  }

  // --- Die skep-vorm --------------------------------------------
  // Kom outomaties as daar nog geen projekte is, of as die
  // gebruiker self op "Skep projek" geklik het.
  if (skep || projekte.length === 0) {
    return (
      <SkepProjek
        gebruiker={gebruiker}
        isEerste={projekte.length === 0}
        opKanselleer={projekte.length === 0 ? null : () => setSkep(false)}
        opGeskep={() => {
          setSkep(false);
          laai();
        }}
      />
    );
  }

  // --- Die lys ---------------------------------------------------
  return (
    <Uitleg header={kop} links={sybalk}>
      <div className="projekte__kop">
        <h1>Projekte</h1>
        <Knoppie onClick={() => setSkep(true)}>Skep projek</Knoppie>
      </div>

      {fout && <p className="projekte__fout" role="alert">{fout}</p>}

      <ul className="projekte__lys">
        {projekte.map((p) => (
          <li key={p.id} className="projekte__kaart">
            {p.logo_url
              ? <img className="projekte__logo" src={p.logo_url} alt="" />
              : <div className="projekte__logo projekte__logo--leeg" aria-hidden="true" />}

            <div className="projekte__teks">
              <h2 className="projekte__naam">{p.naam}</h2>
              {p.opsomming && <p className="projekte__opsomming">{p.opsomming}</p>}
              <p className="projekte__meta">
                {[p.kategorie_naam, p.subkategorie_naam].filter(Boolean).join(' › ')}
                {p.area ? ` · ${p.area}` : ''}
                {p.teikendatum ? ` · teiken ${p.teikendatum}` : ''}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </Uitleg>
  );
}

import './Navigasie.css';

/**
 * Die linkerkantse sybalk se navigasie.
 *
 * skerm:   watter bladsy oop is ('tuis' | 'projekte')
 * opGaan:  (skerm) => ...  roep dit as iemand klik
 *
 * Die aktiewe bladsy kry 'n strepie aan die linkerkant en 'n
 * dowwer agtergrond, sodat 'n mens kan sien waar jy is.
 */
const ITEMS = [
  { kode: 'tuis', etiket: 'Tuis', teken: '⌂' },
  { kode: 'projekte', etiket: 'Projekte', teken: '◈' },
];

export default function Navigasie({ skerm, opGaan }) {
  return (
    <nav className="navigasie" aria-label="Hoofnavigasie">
      <p className="sy-inhoud__titel">Navigasie</p>

      <ul className="navigasie__lys">
        {ITEMS.map((item) => {
          const aktief = skerm === item.kode;
          return (
            <li key={item.kode}>
              <button
                type="button"
                className={`navigasie__item${aktief ? ' navigasie__item--aktief' : ''}`}
                aria-current={aktief ? 'page' : undefined}
                onClick={() => opGaan(item.kode)}
              >
                <span className="navigasie__teken" aria-hidden="true">{item.teken}</span>
                <span className="navigasie__etiket">{item.etiket}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

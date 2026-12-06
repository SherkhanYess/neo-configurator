const C = {
  paper050: '#FAFBFC', paper300: '#DBE2EB',
  ink800: '#0B2040', ink400: '#5B81A1',
};

function Section({ title, children }) {
  return (
    <div style={{ marginBottom: 36 }}>
      <div style={{
        fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.14em',
        textTransform: 'uppercase', color: C.ink400, marginBottom: 14,
      }}>{title}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>{children}</div>
    </div>
  );
}

const note = { fontSize: '0.76rem', color: C.ink400, margin: '4px 0 0', lineHeight: 1.5 };

/**
 * С 06.12.2026 цены общие с витриной taena: каталог и конструктор берут их из
 * её админки (netlify/functions/get-prices.js). Здесь правка больше ни на что
 * не влияла бы — поэтому вместо формы ссылка туда.
 */
export default function PricesTab() {
  return (
    <div style={{ maxWidth: 560 }}>
      <Section title="Цены теперь общие">
        <p style={{ ...note, fontSize: '0.9rem', color: C.ink800 }}>
          Каталог neodiamond.kz и конструктор показывают те же цены, что витрина taena.
          Меняются они в одном месте: админка taena, раздел «Модели и цены».
        </p>
        <a href="https://taena.neodiamond.kz/admin/catalog" target="_blank" rel="noopener noreferrer"
           style={{ display: 'inline-block', marginTop: 14, padding: '10px 18px', borderRadius: 50, background: C.ink800, color: '#fff', textDecoration: 'none', fontSize: '0.9rem' }}>
          Открыть «Модели и цены»
        </a>
      </Section>
    </div>
  );
}

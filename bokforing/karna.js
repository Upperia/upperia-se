/* Bokföring – kärna: anslutning, inloggning, navigering, hjälpfunktioner */
window.A = window.A || {};

A.KONFIG = {
  url: 'https://pxskckkdftnknqcgpbng.supabase.co',
  nyckel: 'sb_publishable_NnyxPDoZv_Fe7nOX39MMbg_eRM9GGDU'
};

A.db = window.supabase.createClient(A.KONFIG.url, A.KONFIG.nyckel);

A.state = { user: null, foretag: null, konton: [], mallar: [], ar: new Date().getFullYear(), vy: 'oversikt' };

/* ---------- hjälpfunktioner ---------- */
A.kr = (n, dec = 2) => (Number(n) || 0).toLocaleString('sv-SE', {
  minimumFractionDigits: dec, maximumFractionDigits: dec
}) + ' kr';
A.kr0 = n => A.kr(n, 0);
A.tal = n => (Number(n) || 0).toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

A.belopp = v => {
  if (v === null || v === undefined) return 0;
  const s = String(v).replace(/\s|kr/gi, '').replace(',', '.');
  const n = parseFloat(s);
  return isNaN(n) ? 0 : Math.round(n * 100) / 100;
};
A.rund = n => Math.round((Number(n) || 0) * 100) / 100;

A.idag = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
A.datum = s => s ? String(s).slice(0, 10) : '';
A.plusDagar = (datumStr, dagar) => {
  const d = new Date(datumStr + 'T12:00:00');
  d.setDate(d.getDate() + Number(dagar || 0));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
A.esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

A.MANADER = ['januari','februari','mars','april','maj','juni','juli','augusti','september','oktober','november','december'];

A.toast = (text, fel = false) => {
  const t = document.getElementById('toast');
  t.textContent = text;
  t.className = 'toast' + (fel ? ' fel' : '');
  clearTimeout(A._toastTimer);
  A._toastTimer = setTimeout(() => t.classList.add('hidden'), fel ? 6000 : 3000);
};

A.modal = (titel, html, efter) => {
  document.getElementById('modal-titel').textContent = titel;
  document.getElementById('modal-innehall').innerHTML = html;
  document.getElementById('modal').classList.remove('hidden');
  if (efter) efter(document.getElementById('modal-innehall'));
};
A.stangModal = () => document.getElementById('modal').classList.add('hidden');

A.fraga = (text, jaText = 'Ja') => new Promise(res => {
  A.modal('Bekräfta', `<p>${A.esc(text)}</p>
    <div class="knapprad" style="margin-top:14px">
      <button class="btn primary" id="f-ja">${A.esc(jaText)}</button>
      <button class="btn" id="f-nej">Avbryt</button>
    </div>`, box => {
    box.querySelector('#f-ja').onclick = () => { A.stangModal(); res(true); };
    box.querySelector('#f-nej').onclick = () => { A.stangModal(); res(false); };
  });
});

A.laddar = () => { document.getElementById('vy').innerHTML = '<div class="laddar">Laddar…</div>'; };

A.felText = e => {
  const m = (e && (e.message || e.error_description || e.msg)) || String(e);
  if (/Invalid login credentials/i.test(m)) return 'Fel e-post eller lösenord.';
  if (/Email not confirmed/i.test(m)) return 'Kontot är inte bekräftat än. Kolla mejlen.';
  if (/User already registered/i.test(m)) return 'Det finns redan ett konto med den adressen.';
  return m;
};

/* ---------- kontoplan ---------- */
A.konto = nr => A.state.konton.find(k => k.konto === Number(nr));
A.kontoNamn = nr => { const k = A.konto(nr); return k ? `${k.konto} ${k.namn}` : String(nr); };
A.kontonAvTyp = typ => typ === 'alla' ? A.state.konton : A.state.konton.filter(k => k.kontotyp === typ);
A.kontoOptions = (typ, vald) => {
  const lista = A.kontonAvTyp(typ || 'alla').filter(k => k.aktiv);
  lista.sort((a, b) => (b.favorit - a.favorit) || (a.konto - b.konto));
  return lista.map(k => `<option value="${k.konto}" ${Number(vald) === k.konto ? 'selected' : ''}>${A.esc(k.konto + ' ' + k.namn)}</option>`).join('');
};

A.BETALSATT = [
  { konto: 1930, namn: 'Företagskonto' },
  { konto: 1910, namn: 'Kassa' },
  { konto: 2018, namn: 'Privat utlägg (egen insättning)' },
  { konto: 2440, namn: 'Obetald leverantörsfaktura' },
  { konto: 1510, namn: 'Obetald kundfaktura' }
];

/* ---------- dataladdning ---------- */
A.laddaGrund = async () => {
  await A.db.rpc('bok_initiera');
  const [f, k, m] = await Promise.all([
    A.db.from('bok_foretag').select('*').maybeSingle(),
    A.db.from('bok_konton').select('*').order('konto'),
    A.db.from('bok_mallar').select('*').eq('aktiv', true).order('sort')
  ]);
  A.state.foretag = f.data || null;
  A.state.konton = k.data || [];
  A.state.mallar = m.data || [];
  if (A.state.foretag) {
    document.getElementById('topp-foretag').textContent = A.state.foretag.namn || '';
  }
};

A.hamtaVerifikat = async (fran, till) => {
  const { data, error } = await A.db
    .from('bok_verifikat')
    .select('*, rader:bok_verifikatsrader(*), bilagor:bok_bilagor(id)')
    .gte('datum', fran).lte('datum', till)
    .order('datum', { ascending: false }).order('nummer', { ascending: false });
  if (error) throw error;
  return data || [];
};

A.arPeriod = ar => [`${ar}-01-01`, `${ar}-12-31`];

/* ---------- navigering ---------- */
A.NAV = [
  { id: 'oversikt', namn: 'Översikt', ikon: '◧', bottom: true },
  { id: 'bokfor', namn: 'Bokför', ikon: '＋', bottom: true },
  { id: 'verifikat', namn: 'Verifikat', ikon: '☰', bottom: true },
  { id: 'fakturor', namn: 'Fakturor', ikon: '✉', bottom: true },
  { id: 'kunder', namn: 'Kunder', ikon: '👤' },
  { id: 'moms', namn: 'Moms', ikon: '％' },
  { id: 'rapporter', namn: 'Rapporter', ikon: '▤' },
  { id: 'import', namn: 'Import', ikon: '⇩' },
  { id: 'export', namn: 'Export', ikon: '⇧' },
  { id: 'installningar', namn: 'Inställningar', ikon: '⚙' }
];

A.ritaNav = () => {
  const sid = document.getElementById('sidnav');
  sid.innerHTML = A.NAV.map(n =>
    `<button data-vy="${n.id}" class="${A.state.vy === n.id ? 'aktiv' : ''}">${A.esc(n.namn)}</button>`).join('');
  const bot = document.getElementById('bottomnav');
  const botItems = A.NAV.filter(n => n.bottom);
  const merAktiv = !botItems.some(n => n.id === A.state.vy);
  bot.innerHTML = botItems.map(n =>
    `<button data-vy="${n.id}" class="${A.state.vy === n.id ? 'aktiv' : ''}">
       <span class="bi">${n.ikon}</span>${A.esc(n.namn)}</button>`).join('') +
    `<button data-mer="1" class="${merAktiv ? 'aktiv' : ''}"><span class="bi">⋯</span>Mer</button>`;

  [sid, bot].forEach(el => el.querySelectorAll('button').forEach(b => {
    b.onclick = () => b.dataset.mer ? A.visaMer() : A.ga(b.dataset.vy);
  }));
};

A.visaMer = () => {
  const extra = A.NAV.filter(n => !n.bottom);
  A.modal('Mer', `<ul class="lista">${extra.map(n =>
    `<li data-vy="${n.id}"><span class="bi" style="width:24px">${n.ikon}</span>
       <div class="hv"><div class="rubrik">${A.esc(n.namn)}</div></div><span class="muted">›</span></li>`).join('')}</ul>`,
    box => box.querySelectorAll('li').forEach(li => li.onclick = () => { A.stangModal(); A.ga(li.dataset.vy); }));
};

A.ga = async (vy) => {
  A.state.vy = vy || 'oversikt';
  A.ritaNav();
  A.laddar();
  window.scrollTo(0, 0);
  try {
    await (A.vyer[A.state.vy] || A.vyer.oversikt)();
  } catch (e) {
    document.getElementById('vy').innerHTML = `<div class="kort"><div class="fel">${A.esc(A.felText(e))}</div></div>`;
  }
};

A.vyer = {};

/* ---------- översikt ---------- */
A.vyer.oversikt = async () => {
  const [fran, till] = A.arPeriod(A.state.ar);
  const [vers, fakt] = await Promise.all([
    A.hamtaVerifikat(fran, till),
    A.db.from('bok_fakturor').select('*').neq('status', 'utkast').order('forfallodatum')
  ]);

  let intakt = 0, kostnad = 0;
  vers.forEach(v => (v.rader || []).forEach(r => {
    const k = A.konto(r.konto);
    if (!k) return;
    if (k.kontotyp === 'intakt') intakt += Number(r.kredit) - Number(r.debet);
    if (k.kontotyp === 'kostnad') kostnad += Number(r.debet) - Number(r.kredit);
  }));
  const resultat = intakt - kostnad;

  const moms = A.momsSummering(vers, A.aktuellPeriod());
  const obetalda = (fakt.data || []).filter(f => f.status !== 'betald' && f.status !== 'krediterad');
  const utestaende = obetalda.reduce((s, f) => s + Number(f.totalt), 0);
  const forfallet = obetalda.filter(f => f.forfallodatum < A.idag()).reduce((s, f) => s + Number(f.totalt), 0);
  const senaste = vers.slice(0, 6);

  document.getElementById('vy').innerHTML = `
    <div class="rutnat" style="margin-bottom:14px">
      <div class="tal"><div class="etikett">Intäkter ${A.state.ar}</div>
        <div class="varde">${A.kr0(intakt)}</div></div>
      <div class="tal"><div class="etikett">Kostnader ${A.state.ar}</div>
        <div class="varde">${A.kr0(kostnad)}</div></div>
      <div class="tal"><div class="etikett">Resultat före skatt</div>
        <div class="varde ${resultat >= 0 ? 'positiv' : 'negativ'}">${A.kr0(resultat)}</div>
        <div class="under">${intakt ? Math.round(resultat / intakt * 100) : 0} % av intäkterna</div></div>
      <div class="tal"><div class="etikett">Moms ${A.periodNamn(A.aktuellPeriod())}</div>
        <div class="varde ${moms.ruta49 > 0 ? 'negativ' : 'positiv'}">${A.kr0(moms.ruta49)}</div>
        <div class="under">${moms.ruta49 > 0 ? 'att betala' : 'att få tillbaka'}</div></div>
      <div class="tal"><div class="etikett">Utestående fakturor</div>
        <div class="varde">${A.kr0(utestaende)}</div>
        <div class="under">${forfallet > 0 ? `varav ${A.kr0(forfallet)} förfallet` : 'inget förfallet'}</div></div>
      <div class="tal"><div class="etikett">Verifikationer i år</div>
        <div class="varde">${vers.length}</div>
        <div class="under">senaste: ${vers[0] ? A.datum(vers[0].datum) : '–'}</div></div>
    </div>

    <div class="kort">
      <div class="kort-topp"><h2>Snabbt</h2></div>
      <div class="knapprad">
        <button class="btn primary" id="sn-bokfor">Bokför utgift</button>
        <button class="btn" id="sn-faktura">Ny faktura</button>
        <button class="btn" id="sn-moms">Momsrapport</button>
      </div>
    </div>

    <div class="kort">
      <div class="kort-topp"><h2>Senaste verifikationerna</h2>
        <button class="btn ghost liten" id="sn-alla">Alla ›</button></div>
      ${senaste.length ? `<ul class="lista">${senaste.map(v => `
        <li data-id="${v.id}">
          <div class="hv">
            <div class="rubrik">${A.esc(v.text)}</div>
            <div class="sub">${v.serie}${v.nummer} · ${A.datum(v.datum)}${v.motpart ? ' · ' + A.esc(v.motpart) : ''}</div>
          </div>
          <div class="belopp">${A.kr0(v.belopp)}</div>
        </li>`).join('')}</ul>` : '<div class="tom">Inga verifikationer ännu. Börja med att bokföra något.</div>'}
    </div>`;

  document.getElementById('sn-bokfor').onclick = () => A.ga('bokfor');
  document.getElementById('sn-faktura').onclick = () => A.ga('fakturor');
  document.getElementById('sn-moms').onclick = () => A.ga('moms');
  document.getElementById('sn-alla').onclick = () => A.ga('verifikat');
  document.querySelectorAll('#vy .lista li').forEach(li =>
    li.onclick = () => A.visaVerifikat(li.dataset.id));
};

/* aktuell momsperiod utifrån inställning */
A.aktuellPeriod = () => {
  const idag = new Date();
  const ar = A.state.ar;
  const period = A.state.foretag?.momsperiod || 'kvartal';
  const m = (idag.getFullYear() === ar) ? idag.getMonth() : 11;
  if (period === 'manad') return { typ: 'manad', ar, nr: m + 1 };
  if (period === 'ar') return { typ: 'ar', ar, nr: 1 };
  return { typ: 'kvartal', ar, nr: Math.floor(m / 3) + 1 };
};
A.periodDatum = p => {
  if (p.typ === 'ar') return [`${p.ar}-01-01`, `${p.ar}-12-31`];
  if (p.typ === 'manad') {
    const sista = new Date(p.ar, p.nr, 0).getDate();
    return [`${p.ar}-${String(p.nr).padStart(2, '0')}-01`, `${p.ar}-${String(p.nr).padStart(2, '0')}-${sista}`];
  }
  const start = (p.nr - 1) * 3 + 1, slut = p.nr * 3;
  const sista = new Date(p.ar, slut, 0).getDate();
  return [`${p.ar}-${String(start).padStart(2, '0')}-01`, `${p.ar}-${String(slut).padStart(2, '0')}-${sista}`];
};
A.periodNamn = p => p.typ === 'ar' ? `${p.ar}` :
  p.typ === 'manad' ? `${A.MANADER[p.nr - 1]} ${p.ar}` : `Q${p.nr} ${p.ar}`;

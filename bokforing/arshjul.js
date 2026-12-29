/* Årshjul: överblick över allt som behöver göras under året */

(() => {
  const TYPER = {
    skatt:  { namn: 'Skatteverket', farg: '#b3541e' },
    google: { namn: 'Google Play',  farg: '#2d6cdf' },
    intern: { namn: 'I appen',      farg: '#1f6f4a' },
    auto:   { namn: 'Automatiskt',  farg: '#7a6f9b' }
  };

  const SKV = {
    ps: 'https://www.skatteverket.se/foretag/moms/deklareramoms/periodisksammanstallning.4.58d555751259e4d661680001093.html',
    moms: 'https://www.skatteverket.se/foretag/moms/deklareramoms/narskajagdeklareramoms.html',
    ink: 'https://skatteverket.se/foretag/inkomstdeklaration/deklareraenskildnaringsverksamhet'
  };

  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // Datum som hamnar på lördag eller söndag flyttas till måndagen
  const vardag = (y, m, d) => {
    const dt = new Date(y, m - 1, d, 12);
    const v = dt.getDay();
    if (v === 6) dt.setDate(dt.getDate() + 2);
    if (v === 0) dt.setDate(dt.getDate() + 1);
    return iso(dt);
  };

  /* Alla händelser för ett kalenderår Y. bekraftad=false betyder att datumet inte är kontrollerat mot Skatteverket. */
  const handelser = Y => {
    const f = Y - 1;
    const lista = [
      { id: `ps-k4-${f}`, datum: vardag(Y, 1, 25), typ: 'skatt',
        rubrik: `Periodisk sammanställning kv 4 ${f}`,
        text: 'Lämnas bara om du sålt tjänster eller varor momsfritt till företag i andra EU-länder (till exempel Google Play). Skickas in med e-legitimation.',
        lank: SKV.ps, lanktext: 'Skatteverket', bekraftad: true },
      { id: `moms-${f}`, datum: vardag(Y, 2, 26), typ: 'skatt',
        rubrik: `Momsdeklaration för ${f}`,
        text: 'Helårsmoms med EU-handel: deklarera och betala senast 26 februari. Momsen ska vara betald samma dag. Se Moms i appen.',
        vy: 'moms', vytext: 'Öppna Moms', lank: SKV.moms, lanktext: 'Skatteverket', bekraftad: true },
      { id: `bokslut-${f}`, datum: `${Y}-03-31`, typ: 'intern',
        rubrik: `Förenklat årsbokslut ${f}`,
        text: 'Kolla att allt är bokfört och stäm av banken. Ta fram NE-underlaget. Årsbokslutet skickas inte in, men ska sparas i 7 år.',
        vy: 'rapporter', vytext: 'Öppna Rapporter', bekraftad: true },
      { id: `ink-${f}`, datum: vardag(Y, 5, 2), typ: 'skatt',
        rubrik: `Inkomstdeklaration med NE-bilaga ${f}`,
        text: 'Här skickas bara NE-bilagan in. Datumet är ungefärligt, bekräfta det på Skatteverket. Du kan ansöka om anstånd.',
        vy: 'rapporter', vytext: 'Öppna NE-underlag', lank: SKV.ink, lanktext: 'Skatteverket', bekraftad: false },
      { id: `ps-k1-${Y}`, datum: vardag(Y, 4, 25), typ: 'skatt',
        rubrik: `Periodisk sammanställning kv 1 ${Y}`,
        text: 'Bara om du sålt momsfritt till EU-företag under januari till mars.',
        lank: SKV.ps, lanktext: 'Skatteverket', bekraftad: true },
      { id: `ps-k2-${Y}`, datum: vardag(Y, 7, 25), typ: 'skatt',
        rubrik: `Periodisk sammanställning kv 2 ${Y}`,
        text: 'Bara om du sålt momsfritt till EU-företag under april till juni.',
        lank: SKV.ps, lanktext: 'Skatteverket', bekraftad: true },
      { id: `ps-k3-${Y}`, datum: vardag(Y, 10, 25), typ: 'skatt',
        rubrik: `Periodisk sammanställning kv 3 ${Y}`,
        text: 'Bara om du sålt momsfritt till EU-företag under juli till september.',
        lank: SKV.ps, lanktext: 'Skatteverket', bekraftad: true },
      { id: `arsskifte-${Y}`, datum: `${Y}-12-31`, typ: 'intern',
        rubrik: `Årsskifte ${Y}`,
        text: 'Stäm av företagskontot mot bokföringen, ladda ner säkerhetskopian med kvittofiler och spara den i Drive.',
        vy: 'verifikat', vytext: 'Öppna Verifikat', bekraftad: true }
    ];
    if (Y === 2027) {
      lista.push({ id: 'google-trader-2027', datum: '2027-02-01', typ: 'google',
        rubrik: 'Google Play: deklaration om näringsidkare',
        text: 'Svara på Googles deklaration om näringsidkarstatus i Play Console.',
        lank: 'https://play.google.com/console', lanktext: 'Play Console', bekraftad: true });
    }
    return lista;
  };

  const MANADSRUTINER = [
    { dag: 3, typ: 'auto', rubrik: 'Kvittosvep', text: 'Jag läser din mejl, bokför och sparar underlag i Drive. Du hör av mig bara om något saknas.' },
    { dag: 4, typ: 'auto', rubrik: 'Säkerhetskopia', text: 'All bokföring sparas som en fil i Drive, mappen Upperia/Bokforing/Backup.' }
  ];

  const KEY = 'arshjul_klart_v1';
  const lasKlart = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  const sparaKlart = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* ignoreras */ } };

  const dagarTill = (datum, idag) =>
    Math.round((new Date(datum + 'T12:00:00') - new Date(idag + 'T12:00:00')) / 86400000);

  const status = (h, klart, idag) => {
    if (klart[h.id]) return { t: 'Klart', k: 'gron' };
    const d = dagarTill(h.datum, idag);
    if (d < 0) return { t: 'Passerat', k: 'rod' };
    if (d === 0) return { t: 'Idag', k: 'rod' };
    if (d <= 14) return { t: d === 1 ? 'Imorgon' : `Om ${d} dagar`, k: 'gul' };
    if (d <= 60) return { t: `Om ${d} dagar`, k: 'gra' };
    return { t: `Om ${Math.round(d / 30)} mån`, k: 'gra' };
  };

  const datumText = s => {
    const [y, m, d] = s.split('-').map(Number);
    return `${d} ${A.MANADER[m - 1]} ${y}`;
  };

  /* Själva hjulet: januari överst, medsols. */
  const hjul = (Y, lista, idag) => {
    const S = 320, c = S / 2, rYtter = 140, rInner = 96, rPunkt = 118;
    const dagIAret = s => {
      const d = new Date(s + 'T12:00:00');
      const start = new Date(d.getFullYear(), 0, 1, 12);
      return Math.round((d - start) / 86400000);
    };
    const langd = ((Y % 4 === 0 && Y % 100 !== 0) || Y % 400 === 0) ? 366 : 365;
    const vinkel = dag => (dag / langd) * 2 * Math.PI - Math.PI / 2;
    const pt = (r, v) => [c + r * Math.cos(v), c + r * Math.sin(v)];
    const bit = (m) => {
      const a0 = vinkel(dagIAret(`${Y}-${pad(m)}-01`));
      const a1 = vinkel(m === 12 ? langd : dagIAret(`${Y}-${pad(m + 1)}-01`));
      const [x0, y0] = pt(rYtter, a0), [x1, y1] = pt(rYtter, a1);
      const [x2, y2] = pt(rInner, a1), [x3, y3] = pt(rInner, a0);
      return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${rYtter} ${rYtter} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)} ` +
             `L${x2.toFixed(1)} ${y2.toFixed(1)} A${rInner} ${rInner} 0 0 0 ${x3.toFixed(1)} ${y3.toFixed(1)}Z`;
    };
    const manadsetikett = m => {
      const mitt = vinkel(dagIAret(`${Y}-${pad(m)}-15`));
      const [x, y] = pt((rYtter + rInner) / 2, mitt);
      return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" dominant-baseline="central" class="aw-man">${A.MANADER[m - 1].slice(0, 3)}</text>`;
    };
    let svg = `<svg viewBox="0 0 ${S} ${S}" class="arshjul-svg" role="img" aria-label="Årshjul ${Y}">`;
    for (let m = 1; m <= 12; m++) {
      svg += `<path d="${bit(m)}" class="aw-bit ${m % 2 ? 'a' : 'b'}"/>`;
    }
    for (let m = 1; m <= 12; m++) svg += manadsetikett(m);
    lista.forEach(h => {
      const [x, y] = pt(rPunkt, vinkel(dagIAret(h.datum)));
      svg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="${TYPER[h.typ].farg}" stroke="#fff" stroke-width="2" class="aw-punkt" data-h="${h.id}"/>`;
    });
    if (idag.startsWith(`${Y}-`)) {
      const v = vinkel(dagIAret(idag));
      const [x1, y1] = pt(rInner - 4, v), [x2, y2] = pt(rYtter + 8, v);
      svg += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="aw-idag"/>`;
    }
    svg += `<text x="${c}" y="${c - 8}" text-anchor="middle" class="aw-ar">${Y}</text>`;
    svg += `<text x="${c}" y="${c + 16}" text-anchor="middle" class="aw-sub">${lista.length} datum</text>`;
    svg += '</svg>';
    return svg;
  };

  A.vyer.arshjul = async () => {
    const idag = A.idag();
    const klart = lasKlart();
    const iAr = Number(idag.slice(0, 4));
    // Hjulet visar ett kalenderår. Från december visas nästa år.
    if (!A.state.arshjulAr) A.state.arshjulAr = Number(idag.slice(5, 7)) === 12 ? iAr + 1 : iAr;
    const Y = A.state.arshjulAr;
    const hjulLista = handelser(Y).sort((a, b) => a.datum.localeCompare(b.datum));

    // Listorna går framåt från idag, över årsskiftet
    const unika = {};
    [iAr - 1, iAr, iAr + 1, iAr + 2].forEach(y => handelser(y).forEach(h => { unika[h.id] = h; }));
    const alla = Object.values(unika).sort((a, b) => a.datum.localeCompare(b.datum));
    const slut = A.plusDagar(idag, 370), start30 = A.plusDagar(idag, -30);
    const kommande = alla.filter(h => h.datum >= idag && h.datum <= slut);
    const nyss = alla.filter(h => h.datum < idag && h.datum >= start30 && !klart[h.id]);
    const nasta = kommande.filter(h => !klart[h.id]).slice(0, 3);

    const rad = h => {
      const s = status(h, klart, idag);
      return `<li class="ah-rad" id="ah-${A.esc(h.id)}">
        <label class="ah-bock"><input type="checkbox" data-klart="${A.esc(h.id)}" ${klart[h.id] ? 'checked' : ''}><span></span></label>
        <div class="ah-text">
          <div class="ah-topp"><span class="ah-pris" style="background:${TYPER[h.typ].farg}"></span>
            <b>${A.esc(h.rubrik)}</b></div>
          <div class="ah-datum">${datumText(h.datum)} <span class="tagg ${s.k}">${s.t}</span>${h.bekraftad ? '' : ' <span class="tagg gra">datum ej bekräftat</span>'}</div>
          <div class="ah-forklaring">${A.esc(h.text)}</div>
          <div class="ah-lank">
            ${h.vy ? `<button class="btn liten" data-vy="${h.vy}">${A.esc(h.vytext)}</button>` : ''}
            ${h.lank ? `<a class="btn liten" href="${h.lank}" target="_blank" rel="noopener">${A.esc(h.lanktext)} ↗</a>` : ''}
          </div>
        </div>
      </li>`;
    };

    const perManad = {};
    kommande.forEach(h => { const k = h.datum.slice(0, 7); (perManad[k] = perManad[k] || []).push(h); });

    document.getElementById('vy').innerHTML = `
      <div class="kort">
        <div class="kort-topp"><h2>Årshjul</h2>
          <div class="knapprad">
            <button class="btn liten" id="ah-bakat" aria-label="Föregående år">‹</button>
            <button class="btn liten" id="ah-fram" aria-label="Nästa år">›</button>
          </div></div>
        <div class="ah-hjulwrap">${hjul(Y, hjulLista, idag)}</div>
        <div class="ah-forklar">
          ${Object.entries(TYPER).map(([k, t]) => `<span><i style="background:${t.farg}"></i>${t.namn}</span>`).join('')}
        </div>
      </div>

      ${nyss.length ? `<div class="kort">
        <div class="kort-topp"><h2>Nyss passerat</h2></div>
        <p class="muted">Bocka av när det är gjort.</p>
        <ul class="ah-lista">${nyss.map(rad).join('')}</ul></div>` : ''}

      ${nasta.length ? `<div class="kort">
        <div class="kort-topp"><h2>Näst på tur</h2></div>
        <ul class="ah-lista">${nasta.map(rad).join('')}</ul></div>` : ''}

      <div class="kort">
        <div class="kort-topp"><h2>Varje månad</h2></div>
        <ul class="ah-lista">${MANADSRUTINER.map(r => `<li class="ah-rad">
          <div class="ah-text"><div class="ah-topp"><span class="ah-pris" style="background:${TYPER[r.typ].farg}"></span><b>${r.rubrik}</b></div>
          <div class="ah-datum">Den ${r.dag}:e varje månad</div>
          <div class="ah-forklaring">${A.esc(r.text)}</div></div></li>`).join('')}</ul>
      </div>

      <div class="kort">
        <div class="kort-topp"><h2>Kommande 12 månader</h2></div>
        ${Object.keys(perManad).sort().map(k => `
          <h3 class="ah-manad">${A.MANADER[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}</h3>
          <ul class="ah-lista">${perManad[k].map(rad).join('')}</ul>`).join('')}
      </div>

      <div class="kort">
        <h3>Bra att veta</h3>
        <p class="muted">Räkenskapsinformation ska sparas i 7 år efter räkenskapsårets slut. Bokföringen och kvittofilerna ligger i säkerhetskopiorna i Drive.
        Datumen följer Skatteverkets regler som jag förstått dem, men det är inte skatterådgivning. Kontrollera datum på Skatteverket innan du lämnar något.
        Datum som hamnar på en helg är flyttade till måndagen.</p>
      </div>`;

    const vy = document.getElementById('vy');
    document.getElementById('ah-bakat').onclick = () => { A.state.arshjulAr = Y - 1; A.vyer.arshjul(); };
    document.getElementById('ah-fram').onclick = () => { A.state.arshjulAr = Y + 1; A.vyer.arshjul(); };
    vy.querySelectorAll('[data-klart]').forEach(cb => cb.onchange = () => {
      const k = lasKlart();
      if (cb.checked) k[cb.dataset.klart] = true; else delete k[cb.dataset.klart];
      sparaKlart(k);
      A.vyer.arshjul();
    });
    vy.querySelectorAll('button[data-vy]').forEach(b => b.onclick = () => A.ga(b.dataset.vy));
    vy.querySelectorAll('.aw-punkt').forEach(p => p.onclick = () => {
      const el = document.getElementById('ah-' + p.dataset.h);
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('ah-blink'); setTimeout(() => el.classList.remove('ah-blink'), 1600); }
    });
  };

  A.NAV.splice(5, 0, { id: 'arshjul', namn: 'Årshjul', ikon: '◔' });
})();

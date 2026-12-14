/* Moms, rapporter, import, export och inställningar */

A.RUTOR = ['05', '10', '11', '12', '20', '21', '22', '30', '39', '40', '48'];
A.RUTNAMN = {
  '05': 'Momspliktig försäljning (underlag)',
  '10': 'Utgående moms 25 %',
  '11': 'Utgående moms 12 %',
  '12': 'Utgående moms 6 %',
  '20': 'Inköp av varor från EU',
  '21': 'Inköp av tjänster från EU',
  '22': 'Inköp av tjänster utanför EU',
  '30': 'Utgående moms på inköp i ruta 20–22',
  '39': 'Försäljning av tjänster till EU',
  '40': 'Övrig försäljning av tjänster utanför Sverige',
  '48': 'Ingående moms att dra av'
};

/* Rutor vars belopp har debet som naturlig riktning: inköp och ingående moms.
   Övriga rutor har kredit som naturlig riktning: försäljning och utgående moms.
   Tecknet måste följa riktningen. Räknas beloppet som absolutvärde adderas
   ett rättelseverifikat i stället för att dras av, och deklarationen blir för hög. */
A.RUTOR_DEBET = ['20', '21', '22', '48'];

A.momsSummering = (vers, period) => {
  const [fran, till] = A.periodDatum(period);
  const rutor = {};
  A.RUTOR.forEach(r => rutor[r] = 0);
  vers.filter(v => v.datum >= fran && v.datum <= till).forEach(v =>
    (v.rader || []).forEach(r => {
      if (!r.momsruta || !(r.momsruta in rutor)) return;
      const d = Number(r.debet), k = Number(r.kredit);
      rutor[r.momsruta] += A.RUTOR_DEBET.includes(r.momsruta) ? (d - k) : (k - d);
    }));
  A.RUTOR.forEach(r => rutor[r] = A.rund(rutor[r]));
  const ruta49 = A.rund(rutor['10'] + rutor['11'] + rutor['12'] + rutor['30'] - rutor['48']);
  return { rutor, ruta49, fran, till };
};

A.vyer.moms = async () => {
  const [fran, till] = A.arPeriod(A.state.ar);
  const vers = await A.hamtaVerifikat(fran, till);
  const typ = A.state.foretag?.momsperiod || 'kvartal';
  const antal = typ === 'manad' ? 12 : typ === 'kvartal' ? 4 : 1;
  const aktuell = A.aktuellPeriod();

  const rita = nr => {
    const period = { typ, ar: A.state.ar, nr };
    const m = A.momsSummering(vers, period);
    document.getElementById('moms-innehall').innerHTML = `
      <div class="tabellwrap"><table>
        <thead><tr><th>Ruta</th><th>Post</th><th class="num">Belopp</th></tr></thead>
        <tbody>
          ${A.RUTOR.map(r => `<tr><td>${r}</td><td>${A.esc(A.RUTNAMN[r])}</td>
            <td class="num">${A.tal(m.rutor[r])}</td></tr>`).join('')}
          <tr class="summa"><td>49</td><td>${m.ruta49 >= 0 ? 'Moms att betala' : 'Moms att få tillbaka'}</td>
            <td class="num">${A.tal(m.ruta49)}</td></tr>
        </tbody></table></div>
      <p class="muted">Perioden ${A.datum(m.fran)} – ${A.datum(m.till)}.</p>
      <div class="knapprad" style="margin-top:12px">
        <button class="btn" id="moms-bokfor">Bokför momsredovisningen</button>
      </div>`;
    document.getElementById('moms-bokfor').onclick = () => A.bokforMoms(vers, period, m);
  };

  document.getElementById('vy').innerHTML = `
    <div class="kort">
      <div class="kort-topp"><h2>Momsdeklaration</h2></div>
      <label>Period<select id="moms-period">
        ${Array.from({ length: antal }, (_, i) => {
          const p = { typ, ar: A.state.ar, nr: i + 1 };
          return `<option value="${i + 1}" ${aktuell.nr === i + 1 ? 'selected' : ''}>${A.periodNamn(p)}</option>`;
        }).join('')}
      </select></label>
      <div id="moms-innehall"></div>
    </div>
    <div class="kort">
      <h2>Att tänka på</h2>
      <p class="muted">Rutorna 20–22 och 30 gäller inköp med omvänd skattskyldighet. Momsen i ruta 30 dras av igen i ruta 48, så nettot blir noll.
      Har du försäljning i ruta 39 ska du också lämna periodisk sammanställning till Skatteverket.</p>
    </div>`;
  document.getElementById('moms-period').onchange = e => rita(Number(e.target.value));
  rita(aktuell.nr);
};

A.bokforMoms = async (vers, period, m) => {
  const [fran, till] = A.periodDatum(period);
  const saldo = {};
  [2611, 2621, 2631, 2614, 2641, 2645].forEach(k => saldo[k] = 0);
  vers.filter(v => v.datum >= fran && v.datum <= till).forEach(v =>
    (v.rader || []).forEach(r => {
      if (r.konto in saldo) saldo[r.konto] += Number(r.kredit) - Number(r.debet);
    }));
  const rader = [];
  [2611, 2621, 2631, 2614].forEach(k => { const s = A.rund(saldo[k]); if (s) rader.push({ konto: k, debet: s, kredit: 0 }); });
  [2641, 2645].forEach(k => { const s = A.rund(-saldo[k]); if (s) rader.push({ konto: k, debet: 0, kredit: s }); });
  const d = rader.reduce((s, r) => s + r.debet, 0), kr = rader.reduce((s, r) => s + r.kredit, 0);
  const diff = A.rund(d - kr);
  if (!rader.length || !diff) { A.toast('Ingen moms att redovisa för perioden.', true); return; }
  rader.push(diff > 0 ? { konto: 2650, debet: 0, kredit: diff } : { konto: 2650, debet: -diff, kredit: 0 });

  A.modal('Bokför momsredovisning', `
    <p class="muted">Momskontona nollställs och saldot flyttas till konto 2650.</p>
    ${A.radTabell(rader)}
    <label style="margin-top:12px">Datum<input type="date" id="mb-datum" value="${till}"></label>
    <div id="mb-fel" class="fel hidden"></div>
    <button class="btn primary wide" id="mb-spara">Bokför</button>`, box => {
    box.querySelector('#mb-spara').onclick = async () => {
      const { data, error } = await A.db.rpc('bok_bokfor', {
        p_datum: box.querySelector('#mb-datum').value,
        p_text: `Momsredovisning ${A.periodNamn(period)}`,
        p_rader: rader, p_mall: 'momsredovisning'
      });
      if (error) {
        box.querySelector('#mb-fel').textContent = A.felText(error);
        box.querySelector('#mb-fel').classList.remove('hidden'); return;
      }
      const ver = Array.isArray(data) ? data[0] : data;
      A.stangModal(); A.toast(`Bokförd som ${ver.serie}${ver.nummer}`); A.ga('moms');
    };
  });
};

/* ---------- rapporter ---------- */
A.vyer.rapporter = async () => {
  document.getElementById('vy').innerHTML = `
    <div class="kort">
      <div class="kort-topp"><h2>Rapporter</h2></div>
      <div class="falt-rad">
        <label>Från<input type="date" id="r-fran" value="${A.state.ar}-01-01"></label>
        <label>Till<input type="date" id="r-till" value="${A.state.ar}-12-31"></label>
      </div>
      <div class="knapprad">
        <button class="btn primary" data-r="resultat">Resultaträkning</button>
        <button class="btn" data-r="balans">Balansräkning</button>
        <button class="btn" data-r="huvudbok">Huvudbok</button>
        <button class="btn" data-r="ne">NE-underlag</button>
      </div>
    </div>
    <div id="r-innehall"></div>`;
  const kor = async typ => {
    const fran = document.getElementById('r-fran').value, till = document.getElementById('r-till').value;
    document.querySelectorAll('[data-r]').forEach(b => b.classList.toggle('primary', b.dataset.r === typ));
    const plats = document.getElementById('r-innehall');
    plats.innerHTML = '<div class="laddar">Räknar…</div>';
    if (typ === 'resultat') plats.innerHTML = await A.rapportResultat(fran, till);
    else if (typ === 'balans') plats.innerHTML = await A.rapportBalans(till);
    else if (typ === 'ne') plats.innerHTML = await A.rapportNE(A.state.ar);
    else await A.rapportHuvudbok(fran, till, plats);
  };
  document.querySelectorAll('[data-r]').forEach(b => b.onclick = () => kor(b.dataset.r));
  kor('resultat');
};

A.kontosaldon = async (fran, till) => {
  const vers = await A.hamtaVerifikat(fran, till);
  const saldo = {};
  vers.forEach(v => (v.rader || []).forEach(r => {
    saldo[r.konto] = A.rund((saldo[r.konto] || 0) + Number(r.debet) - Number(r.kredit));
  }));
  return saldo;
};

A.rapportResultat = async (fran, till) => {
  const saldo = await A.kontosaldon(fran, till);
  const rad = (k, v) => `<tr><td>${A.esc(A.kontoNamn(k))}</td><td class="num">${A.tal(v)}</td></tr>`;
  const intakter = Object.entries(saldo).filter(([k]) => A.konto(k)?.kontotyp === 'intakt');
  const kostnader = Object.entries(saldo).filter(([k]) => A.konto(k)?.kontotyp === 'kostnad');
  const sumI = A.rund(intakter.reduce((s, [, v]) => s - v, 0));
  const sumK = A.rund(kostnader.reduce((s, [, v]) => s + v, 0));
  return `<div class="kort">
    <h2>Resultaträkning</h2>
    <p class="muted">${A.datum(fran)} – ${A.datum(till)}</p>
    <div class="tabellwrap"><table>
      <tbody>
        <tr class="grupp"><td colspan="2">Intäkter</td></tr>
        ${intakter.sort((a, b) => a[0] - b[0]).map(([k, v]) => rad(k, -v)).join('') || '<tr><td colspan="2" class="muted">Inga intäkter</td></tr>'}
        <tr class="summa"><td>Summa intäkter</td><td class="num">${A.tal(sumI)}</td></tr>
        <tr class="grupp"><td colspan="2">Kostnader</td></tr>
        ${kostnader.sort((a, b) => a[0] - b[0]).map(([k, v]) => rad(k, v)).join('') || '<tr><td colspan="2" class="muted">Inga kostnader</td></tr>'}
        <tr class="summa"><td>Summa kostnader</td><td class="num">${A.tal(sumK)}</td></tr>
        <tr class="summa"><td>Resultat före skatt</td><td class="num">${A.tal(sumI - sumK)}</td></tr>
      </tbody></table></div>
    <div class="knapprad" style="margin-top:12px"><button class="btn liten" onclick="window.print()">Skriv ut</button></div>
  </div>`;
};

A.rapportBalans = async (till) => {
  const saldo = await A.kontosaldon('1900-01-01', till);
  const typer = { tillgang: [], skuld: [], eget: [] };
  let resultat = 0;
  Object.entries(saldo).forEach(([k, v]) => {
    const konto = A.konto(k); if (!konto) return;
    if (konto.kontotyp === 'intakt') resultat -= v;
    else if (konto.kontotyp === 'kostnad') resultat -= v;
    else typer[konto.kontotyp]?.push([k, v]);
  });
  const sumT = A.rund(typer.tillgang.reduce((s, [, v]) => s + v, 0));
  const sumS = A.rund(typer.skuld.reduce((s, [, v]) => s - v, 0));
  const sumE = A.rund(typer.eget.reduce((s, [, v]) => s - v, 0) + resultat);
  const diff = A.rund(sumT - sumS - sumE);
  const block = (titel, rader, tecken) => `
    <tr class="grupp"><td colspan="2">${titel}</td></tr>
    ${rader.sort((a, b) => a[0] - b[0]).map(([k, v]) =>
      `<tr><td>${A.esc(A.kontoNamn(k))}</td><td class="num">${A.tal(tecken * v)}</td></tr>`).join('') ||
      '<tr><td colspan="2" class="muted">Inget bokfört</td></tr>'}`;
  return `<div class="kort">
    <h2>Balansräkning</h2>
    <p class="muted">Ställningen per ${A.datum(till)}</p>
    <div class="tabellwrap"><table><tbody>
      ${block('Tillgångar', typer.tillgang, 1)}
      <tr class="summa"><td>Summa tillgångar</td><td class="num">${A.tal(sumT)}</td></tr>
      ${block('Skulder', typer.skuld, -1)}
      <tr class="summa"><td>Summa skulder</td><td class="num">${A.tal(sumS)}</td></tr>
      ${block('Eget kapital', typer.eget, -1)}
      <tr><td>Årets resultat</td><td class="num">${A.tal(resultat)}</td></tr>
      <tr class="summa"><td>Summa eget kapital</td><td class="num">${A.tal(sumE)}</td></tr>
      <tr class="summa"><td>Kontroll (ska vara 0)</td><td class="num">${A.tal(diff)}</td></tr>
    </tbody></table></div>
    ${diff ? '<div class="varning">Balansräkningen går inte ihop. Kontrollera ingående balanser.</div>' : '<div class="ok">Balansräkningen går ihop.</div>'}
    <div class="knapprad" style="margin-top:12px"><button class="btn liten" onclick="window.print()">Skriv ut</button></div>
  </div>`;
};

/* NE-underlag: siffror sorterade så att de går att föra över till NE-bilagans
   räkenskapsschema (förenklat årsbokslut). Rutnumren R1–R11 följer Skatteverkets
   NE-blankett, men kontrollera dem mot blanketten innan inlämning. Belopp i hela kronor. */
A.rapportNE = async ar => {
  const heltal = n => Math.round(Number(n) || 0);
  const saldo = await A.kontosaldon(`${ar}-01-01`, `${ar}-12-31`);
  const alla = await A.kontosaldon('1900-01-01', `${ar}-12-31`);
  const grupp = { R1: 0, R2: 0, R4: 0, R5: 0, R6: 0, R7: 0, R8: 0, R9: 0 };
  Object.entries(saldo).forEach(([k, v]) => {
    const n = Number(k);
    if (n >= 3000 && n < 4000) grupp.R1 -= v;
    else if (n >= 4000 && n < 5000) grupp.R5 += v;
    else if (n >= 5000 && n < 7000) grupp.R6 += v;
    else if (n >= 7000 && n < 7700) grupp.R7 += v;
    else if (n >= 7700 && n < 8000) grupp.R9 += v;
    else if (n >= 8300 && n < 8400) grupp.R4 -= v;
    else if (n >= 8000 && n < 9000) grupp.R8 += v;
  });
  const intakt = grupp.R1 + grupp.R2 + grupp.R4;
  const kost = grupp.R5 + grupp.R6 + grupp.R7 + grupp.R8 + grupp.R9;
  const resultat = A.rund(intakt - kost);
  let tillg = 0, skuld = 0, eget = 0;
  Object.entries(alla).forEach(([k, v]) => {
    const n = Number(k);
    if (n >= 1000 && n < 2000) tillg += v;
    else if (n >= 2000 && n < 2100) eget -= v;
    else if (n >= 2100 && n < 3000) { if (n === 2641 || n === 2645) tillg += v; else skuld -= v; }
  });
  eget = A.rund(eget + resultat);
  const diff = A.rund(tillg - skuld - eget);
  const rad = (ruta, text, v) => `<tr><td>${ruta}</td><td>${A.esc(text)}</td><td class="num">${A.tal(heltal(v))}</td></tr>`;
  return `<div class="kort">
    <h2>NE-underlag ${ar}</h2>
    <p class="muted">Belopp i hela kronor, redo att föras över till NE-bilagan (förenklat årsbokslut). Kontrollera rutnumren mot Skatteverkets blankett innan du lämnar in.</p>
    <div class="tabellwrap"><table>
      <thead><tr><th>Ruta</th><th>Post</th><th class="num">Belopp</th></tr></thead>
      <tbody>
        ${rad('R1', 'Försäljning och utfört arbete (konto 3xxx)', grupp.R1)}
        ${rad('R4', 'Ränteintäkter m.m. (konto 83xx)', grupp.R4)}
        ${rad('R5', 'Varor, material och köpta tjänster (konto 4xxx)', grupp.R5)}
        ${rad('R6', 'Övriga externa kostnader (konto 5xxx–6xxx)', grupp.R6)}
        ${rad('R7', 'Anställd personal (konto 7xxx)', grupp.R7)}
        ${rad('R8', 'Räntekostnader m.m. (konto 84xx–89xx)', grupp.R8)}
        ${rad('R9', 'Avskrivningar (konto 77xx–79xx)', grupp.R9)}
        <tr class="summa"><td>${resultat >= 0 ? 'R10' : 'R11'}</td><td>${resultat >= 0 ? 'Årets resultat, överskott' : 'Årets resultat, underskott'}</td><td class="num">${A.tal(heltal(Math.abs(resultat)))}</td></tr>
        <tr class="grupp"><td colspan="3">Balans per 31 dec ${ar}</td></tr>
        ${rad('', 'Tillgångar (kassa, bank, fordringar, ingående moms)', tillg)}
        ${rad('', 'Skulder (leverantörsskulder, utgående moms m.m.)', skuld)}
        ${rad('B10', 'Eget kapital (inkl. insättningar, uttag och årets resultat)', eget)}
        <tr class="summa"><td></td><td>Kontroll (ska vara 0)</td><td class="num">${A.tal(diff)}</td></tr>
      </tbody></table></div>
    ${diff ? '<div class="varning">Balansen går inte ihop. Kontrollera ingående balanser.</div>' : '<div class="ok">Balansen går ihop.</div>'}
    <h3 style="margin-top:14px">Så går du vidare</h3>
    <p class="muted">Siffrorna ovan förs in i NE-bilagans balans- och resultaträkning. Därefter fyller du i skattemässiga justeringar (R12 Bokfört resultat hämtas från R10/R11), egenavgifter räknas fram i R43 och eventuellt underskott i nystartad verksamhet kan dras av i R45 (högst 100 000 kr per år). Årsbokslutet skickas inte in, bara NE-bilagan. Exportera även en säkerhetskopia när året är bokfört.</p>
    <div class="knapprad" style="margin-top:12px"><button class="btn liten" onclick="window.print()">Skriv ut</button></div>
  </div>`;
};

A.rapportHuvudbok = async (fran, till, plats) => {
  const vers = await A.hamtaVerifikat(fran, till);
  const konton = [...new Set(vers.flatMap(v => (v.rader || []).map(r => r.konto)))].sort((a, b) => a - b);
  plats.innerHTML = `<div class="kort">
    <h2>Huvudbok</h2>
    <label>Konto<select id="hb-konto">${konton.map(k => `<option value="${k}">${A.esc(A.kontoNamn(k))}</option>`).join('')}</select></label>
    <div id="hb-tabell"></div></div>`;
  const rita = konto => {
    let saldo = 0;
    const rader = [];
    vers.slice().sort((a, b) => a.datum.localeCompare(b.datum) || a.nummer - b.nummer).forEach(v =>
      (v.rader || []).filter(r => r.konto === Number(konto)).forEach(r => {
        saldo = A.rund(saldo + Number(r.debet) - Number(r.kredit));
        rader.push({ v, r, saldo });
      }));
    document.getElementById('hb-tabell').innerHTML = rader.length ? `
      <div class="tabellwrap"><table>
        <thead><tr><th>Ver</th><th>Datum</th><th>Text</th><th class="num">Debet</th><th class="num">Kredit</th><th class="num">Saldo</th></tr></thead>
        <tbody>${rader.map(x => `<tr>
          <td>${x.v.serie}${x.v.nummer}</td><td>${A.datum(x.v.datum)}</td><td>${A.esc(x.v.text)}</td>
          <td class="num">${x.r.debet ? A.tal(x.r.debet) : ''}</td>
          <td class="num">${x.r.kredit ? A.tal(x.r.kredit) : ''}</td>
          <td class="num">${A.tal(x.saldo)}</td></tr>`).join('')}</tbody></table></div>`
      : '<div class="tom">Inga poster på kontot.</div>';
  };
  if (konton.length) { document.getElementById('hb-konto').onchange = e => rita(e.target.value); rita(konton[0]); }
  else document.getElementById('hb-tabell').innerHTML = '<div class="tom">Inga verifikationer i perioden.</div>';
};

/* ---------- import ---------- */
A.vyer.import = async () => {
  const { data: handelser } = await A.db.from('bok_bankhandelser').select('*').eq('status', 'ny').order('datum');
  document.getElementById('vy').innerHTML = `
    <div class="kort">
      <h2>Importera kontoutdrag</h2>
      <p class="hjalp">Ladda upp en CSV-fil från banken eller Stripe. Du väljer själv vilka kolumner som är datum, text och belopp.</p>
      <label>CSV-fil<input type="file" id="imp-fil" accept=".csv,text/csv"></label>
      <div id="imp-steg"></div>
    </div>
    <div class="kort">
      <div class="kort-topp"><h2>Att bokföra</h2><span class="muted">${(handelser || []).length} st</span></div>
      ${(handelser || []).length ? `<ul class="lista">${handelser.map(h => `<li data-id="${h.id}">
        <div class="hv"><div class="rubrik">${A.esc(h.text)}</div><div class="sub">${A.datum(h.datum)}</div></div>
        <div class="belopp ${h.belopp < 0 ? 'negativ' : 'positiv'}">${A.kr0(h.belopp)}</div></li>`).join('')}</ul>`
      : '<div class="tom">Inget väntar på bokföring.</div>'}
    </div>`;
  document.getElementById('imp-fil').onchange = e => A.lasCsv(e.target.files[0]);
  document.querySelectorAll('#vy .lista li').forEach(li =>
    li.onclick = () => A.bokforBankhandelse((handelser || []).find(h => h.id === li.dataset.id)));
};

A.parseCsv = text => {
  const avskiljare = (text.split('\n')[0].match(/;/g) || []).length >= (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const rader = [];
  let falt = '', rad = [], iCitat = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (iCitat) {
      if (c === '"' && text[i + 1] === '"') { falt += '"'; i++; }
      else if (c === '"') iCitat = false;
      else falt += c;
    } else if (c === '"') iCitat = true;
    else if (c === avskiljare) { rad.push(falt); falt = ''; }
    else if (c === '\n') { rad.push(falt.replace(/\r$/, '')); rader.push(rad); rad = []; falt = ''; }
    else falt += c;
  }
  if (falt || rad.length) { rad.push(falt); rader.push(rad); }
  return rader.filter(r => r.some(f => String(f).trim() !== ''));
};

A.lasCsv = fil => {
  if (!fil) return;
  const lasare = new FileReader();
  lasare.onload = () => {
    const rader = A.parseCsv(lasare.result);
    if (rader.length < 2) { A.toast('Filen verkar tom.', true); return; }
    const rubriker = rader[0].map((r, i) => r.trim() || `Kolumn ${i + 1}`);
    const data = rader.slice(1);
    const gissa = ord => rubriker.findIndex(r => new RegExp(ord, 'i').test(r));
    document.getElementById('imp-steg').innerHTML = `
      <h3 style="margin-top:14px">Koppla kolumnerna</h3>
      <div class="falt-rad-3">
        <label>Datum<select id="im-datum">${rubriker.map((r, i) => `<option value="${i}" ${i === Math.max(gissa('datum|date'), 0) ? 'selected' : ''}>${A.esc(r)}</option>`).join('')}</select></label>
        <label>Text<select id="im-text">${rubriker.map((r, i) => `<option value="${i}" ${i === Math.max(gissa('text|beskriv|descr|mottagare|narrative'), 1) ? 'selected' : ''}>${A.esc(r)}</option>`).join('')}</select></label>
        <label>Belopp<select id="im-belopp">${rubriker.map((r, i) => `<option value="${i}" ${i === Math.max(gissa('belopp|amount|summa'), 2) ? 'selected' : ''}>${A.esc(r)}</option>`).join('')}</select></label>
      </div>
      <label>Konto i bokföringen<select id="im-konto">${A.kontoOptions('tillgang', 1930)}</select></label>
      <div id="im-forhand"></div>
      <button class="btn primary wide" id="im-spara">Importera ${data.length} rader</button>`;
    const forhand = () => {
      const d = Number(document.getElementById('im-datum').value),
            t = Number(document.getElementById('im-text').value),
            b = Number(document.getElementById('im-belopp').value);
      document.getElementById('im-forhand').innerHTML = `<div class="tabellwrap"><table>
        <thead><tr><th>Datum</th><th>Text</th><th class="num">Belopp</th></tr></thead>
        <tbody>${data.slice(0, 5).map(r => `<tr><td>${A.esc(r[d])}</td><td>${A.esc(r[t])}</td>
          <td class="num">${A.tal(A.belopp(r[b]))}</td></tr>`).join('')}</tbody></table></div>`;
    };
    ['im-datum', 'im-text', 'im-belopp'].forEach(id => document.getElementById(id).onchange = forhand);
    forhand();
    document.getElementById('im-spara').onclick = async () => {
      const d = Number(document.getElementById('im-datum').value),
            t = Number(document.getElementById('im-text').value),
            b = Number(document.getElementById('im-belopp').value),
            konto = Number(document.getElementById('im-konto').value);
      const poster = data.map(r => {
        const datum = String(r[d] || '').trim().slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) return null;
        return { datum, text: String(r[t] || '').trim().slice(0, 200), belopp: A.belopp(r[b]), konto, kalla: 'bank' };
      }).filter(p => p && p.belopp);
      if (!poster.length) { A.toast('Hittade inga rader med giltigt datum (ÅÅÅÅ-MM-DD).', true); return; }
      const { error } = await A.db.from('bok_bankhandelser').insert(poster);
      if (error) { A.toast(A.felText(error), true); return; }
      A.toast(`${poster.length} rader importerade`);
      A.ga('import');
    };
  };
  lasare.readAsText(fil, 'utf-8');
};

A.bokforBankhandelse = h => {
  if (!h) return;
  const utgift = Number(h.belopp) < 0;
  const mallar = A.state.mallar.filter(m => m.grupp === (utgift ? 'Kostnad' : 'Intäkt'));
  A.modal('Bokför bankhändelse', `
    <p><strong>${A.esc(h.text)}</strong><br><span class="muted">${A.datum(h.datum)} · ${A.kr(h.belopp)}</span></p>
    <label>Typ<select id="bh-mall">${mallar.map(m => `<option value="${m.kod}">${A.esc(m.namn)}</option>`).join('')}</select></label>
    <label>Konto<select id="bh-konto"></select></label>
    <label>Beskrivning<input type="text" id="bh-text" value="${A.esc(h.text)}"></label>
    <div id="bh-forhand"></div>
    <div id="bh-fel" class="fel hidden"></div>
    <div class="knapprad"><button class="btn primary" id="bh-spara">Bokför</button>
      <button class="btn" id="bh-skippa">Hoppa över</button></div>`, box => {
    const mall = () => A.state.mallar.find(m => m.kod === box.querySelector('#bh-mall').value);
    const rader = () => A.expandera(mall(), {
      belopp: Math.abs(Number(h.belopp)), sats: mall().default_momssats,
      konto: Number(box.querySelector('#bh-konto').value), betalkonto: h.konto
    });
    const rita = () => {
      box.querySelector('#bh-konto').innerHTML = A.kontoOptions(mall().kontofilter, mall().resultatkonto);
      box.querySelector('#bh-forhand').innerHTML = A.radTabell(rader());
    };
    box.querySelector('#bh-mall').onchange = rita;
    box.querySelector('#bh-konto').onchange = () => box.querySelector('#bh-forhand').innerHTML = A.radTabell(rader());
    rita();
    box.querySelector('#bh-skippa').onclick = async () => {
      await A.db.from('bok_bankhandelser').update({ status: 'ignorerad' }).eq('id', h.id);
      A.stangModal(); A.ga('import');
    };
    box.querySelector('#bh-spara').onclick = async () => {
      const { data, error } = await A.db.rpc('bok_bokfor', {
        p_datum: h.datum, p_text: box.querySelector('#bh-text').value.trim(),
        p_rader: rader(), p_mall: mall().kod
      });
      if (error) {
        box.querySelector('#bh-fel').textContent = A.felText(error);
        box.querySelector('#bh-fel').classList.remove('hidden'); return;
      }
      const ver = Array.isArray(data) ? data[0] : data;
      await A.db.from('bok_bankhandelser').update({ status: 'bokford', verifikat_id: ver.id }).eq('id', h.id);
      A.stangModal(); A.toast(`Bokfört som ${ver.serie}${ver.nummer}`); A.ga('import');
    };
  });
};

/* ---------- export (SIE 4) ---------- */
A.CP437 = { 'Ç':128,'ü':129,'é':130,'â':131,'ä':132,'à':133,'å':134,'ç':135,'ê':136,'ë':137,'è':138,'ï':139,
  'î':140,'ì':141,'Ä':142,'Å':143,'É':144,'æ':145,'Æ':146,'ô':147,'ö':148,'ò':149,'û':150,'ù':151,
  'ÿ':152,'Ö':153,'Ü':154,'ø':155,'£':156,'Ø':157,'×':158,'ƒ':159,'á':160,'í':161,'ó':162,'ú':163,'ñ':164,'Ñ':165 };
A.tillCp437 = text => {
  const ut = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const c = text[i], k = c.charCodeAt(0);
    ut[i] = k < 128 ? k : (A.CP437[c] || 63);
  }
  return ut;
};

A.vyer.export = async () => {
  document.getElementById('vy').innerHTML = `
    <div class="kort">
      <h2>Exportera bokföringen</h2>
      <p class="hjalp">SIE 4 är standardformatet som revisorer och bokföringsprogram läser. Filen innehåller hela ${A.state.ar}.</p>
      <div class="knapprad">
        <button class="btn primary" id="ex-sie">Ladda ner SIE-fil</button>
        <button class="btn" id="ex-csv">Ladda ner CSV med alla rader</button>
      </div>
    </div>
    <div class="kort">
      <h2>Arkivering</h2>
      <p class="muted">Bokföringen ska sparas i sju år och får inte gå att ändra i efterhand. Spara SIE-filen tillsammans med dina kvitton när året är avslutat.</p>
    </div>`;
  document.getElementById('ex-sie').onclick = () => A.exportSie();
  document.getElementById('ex-csv').onclick = () => A.exportCsv();
};

A.KTYP = { tillgang: 'T', skuld: 'S', eget: 'S', intakt: 'I', kostnad: 'K' };

A.exportSie = async () => {
  const ar = A.state.ar;
  const vers = await A.hamtaVerifikat(`${ar}-01-01`, `${ar}-12-31`);
  const f = A.state.foretag;
  const nu = new Date();
  const dstr = d => String(d).replace(/-/g, '');
  const anvanda = [...new Set(vers.flatMap(v => (v.rader || []).map(r => r.konto)))];
  let ut = '';
  ut += '#FLAGGA 0\r\n';
  ut += '#PROGRAM "Upperia Bokforing" 1.0\r\n';
  ut += '#FORMAT PC8\r\n';
  ut += `#GEN ${dstr(A.idag())}\r\n`;
  ut += '#SIETYP 4\r\n';
  ut += `#FNAMN "${(f.namn || '').replace(/"/g, '')}"\r\n`;
  if (f.orgnr) ut += `#ORGNR ${f.orgnr}\r\n`;
  ut += `#RAR 0 ${ar}0101 ${ar}1231\r\n`;
  ut += `#VALUTA SEK\r\n`;
  anvanda.sort((a, b) => a - b).forEach(k => {
    const konto = A.konto(k);
    ut += `#KONTO ${k} "${konto ? konto.namn.replace(/"/g, '') : ''}"\r\n`;
    if (konto) ut += `#KTYP ${k} ${A.KTYP[konto.kontotyp]}\r\n`;
  });
  vers.slice().sort((a, b) => a.nummer - b.nummer).forEach(v => {
    ut += `#VER "${v.serie}" "${v.nummer}" ${dstr(v.datum)} "${String(v.text).replace(/"/g, '')}" ${dstr(A.datum(v.registrerad))}\r\n{\r\n`;
    (v.rader || []).sort((a, b) => a.radnr - b.radnr).forEach(r => {
      const belopp = A.rund(Number(r.debet) - Number(r.kredit));
      ut += `#TRANS ${r.konto} {} ${belopp.toFixed(2)}\r\n`;
    });
    ut += '}\r\n';
  });
  const blob = new Blob([A.tillCp437(ut)], { type: 'application/octet-stream' });
  A.laddaNer(blob, `${(f.namn || 'bokforing').replace(/\s/g, '_')}_${ar}.se`);
  A.toast('SIE-filen är nedladdad');
};

A.exportCsv = async () => {
  const ar = A.state.ar;
  const vers = await A.hamtaVerifikat(`${ar}-01-01`, `${ar}-12-31`);
  const rader = [['Verifikat', 'Datum', 'Text', 'Motpart', 'Konto', 'Kontonamn', 'Debet', 'Kredit', 'Momsruta']];
  vers.slice().sort((a, b) => a.nummer - b.nummer).forEach(v =>
    (v.rader || []).sort((a, b) => a.radnr - b.radnr).forEach(r =>
      rader.push([`${v.serie}${v.nummer}`, A.datum(v.datum), v.text, v.motpart || '', r.konto,
        A.konto(r.konto)?.namn || '', String(r.debet).replace('.', ','), String(r.kredit).replace('.', ','), r.momsruta || ''])));
  const csv = '﻿' + rader.map(r => r.map(f => `"${String(f).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  A.laddaNer(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `bokforing_${ar}.csv`);
};

A.laddaNer = (blob, filnamn) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filnamn; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
};

/* ---------- inställningar ---------- */
A.vyer.installningar = async () => {
  const f = A.state.foretag;
  document.getElementById('vy').innerHTML = `
    <div class="kort">
      <h2>Företagsuppgifter</h2>
      <form id="inst">
        <label>Företagsnamn<input id="i-namn" value="${A.esc(f.namn || '')}"></label>
        <div class="falt-rad">
          <label>Organisationsnummer<input id="i-orgnr" value="${A.esc(f.orgnr || '')}"></label>
          <label>Momsregistreringsnummer<input id="i-momsnr" value="${A.esc(f.momsregnr || '')}"></label>
        </div>
        <label>Adress<input id="i-adress" value="${A.esc(f.adress || '')}"></label>
        <div class="falt-rad">
          <label>Postnummer<input id="i-postnr" value="${A.esc(f.postnr || '')}"></label>
          <label>Ort<input id="i-ort" value="${A.esc(f.ort || '')}"></label>
        </div>
        <div class="falt-rad">
          <label>E-post<input id="i-epost" value="${A.esc(f.epost || '')}"></label>
          <label>Telefon<input id="i-telefon" value="${A.esc(f.telefon || '')}"></label>
        </div>
        <div class="falt-rad">
          <label>Bankgiro<input id="i-bankgiro" value="${A.esc(f.bankgiro || '')}"></label>
          <label>IBAN<input id="i-iban" value="${A.esc(f.iban || '')}"></label>
        </div>
        <div class="falt-rad">
          <label>Momsperiod<select id="i-momsperiod">
            ${[['manad', 'Varje månad'], ['kvartal', 'Varje kvartal'], ['ar', 'En gång om året']].map(([v, n]) =>
              `<option value="${v}" ${f.momsperiod === v ? 'selected' : ''}>${n}</option>`).join('')}
          </select></label>
          <label>Betalningsvillkor (dagar)<input type="number" id="i-villkor" value="${f.betalningsvillkor || 30}"></label>
        </div>
        <div class="falt-rad">
          <label>Nästa fakturanummer<input type="number" id="i-fakturanr" value="${f.nasta_fakturanr || 1}"></label>
          <label>Fakturaprefix <span class="muted">(tomt = årtal)</span><input id="i-prefix" value="${A.esc(f.faktura_prefix || '')}"></label>
        </div>
        <label>Text på fakturan<textarea id="i-fakturatext">${A.esc(f.fakturatext || '')}</textarea></label>
        <button class="btn primary wide" type="submit">Spara</button>
      </form>
    </div>
    <div class="kort">
      <div class="kort-topp"><h2>Kontoplan</h2><button class="btn liten" id="i-nyttkonto">+ Nytt konto</button></div>
      <p class="muted">${A.state.konton.length} konton. Lägg till egna om något saknas.</p>
    </div>`;

  document.getElementById('inst').onsubmit = async ev => {
    ev.preventDefault();
    const v = id => document.getElementById(id).value;
    const post = {
      namn: v('i-namn'), orgnr: v('i-orgnr'), momsregnr: v('i-momsnr'), adress: v('i-adress'),
      postnr: v('i-postnr'), ort: v('i-ort'), epost: v('i-epost'), telefon: v('i-telefon'),
      bankgiro: v('i-bankgiro'), iban: v('i-iban'), momsperiod: v('i-momsperiod'),
      betalningsvillkor: Number(v('i-villkor')), nasta_fakturanr: Number(v('i-fakturanr')),
      faktura_prefix: v('i-prefix'), fakturatext: v('i-fakturatext')
    };
    const { error } = await A.db.from('bok_foretag').update(post).eq('id', f.id);
    if (error) { A.toast(A.felText(error), true); return; }
    Object.assign(A.state.foretag, post);
    document.getElementById('topp-foretag').textContent = post.namn;
    A.toast('Inställningarna sparade');
  };

  document.getElementById('i-nyttkonto').onclick = () => A.modal('Nytt konto', `
    <form id="nk">
      <div class="falt-rad">
        <label>Kontonummer<input type="number" id="nk-nr" required></label>
        <label>Typ<select id="nk-typ">
          <option value="kostnad">Kostnad</option><option value="intakt">Intäkt</option>
          <option value="tillgang">Tillgång</option><option value="skuld">Skuld</option>
          <option value="eget">Eget kapital</option></select></label>
      </div>
      <label>Namn<input id="nk-namn" required></label>
      <button class="btn primary wide" type="submit">Lägg till</button>
    </form>`, box => {
    box.querySelector('#nk').onsubmit = async ev => {
      ev.preventDefault();
      const post = {
        konto: Number(box.querySelector('#nk-nr').value),
        namn: box.querySelector('#nk-namn').value.trim(),
        kontotyp: box.querySelector('#nk-typ').value
      };
      const { error } = await A.db.from('bok_konton').insert(post);
      if (error) { A.toast(A.felText(error), true); return; }
      A.state.konton.push({ ...post, aktiv: true, favorit: false });
      A.stangModal(); A.toast('Kontot tillagt'); A.ga('installningar');
    };
  });
};

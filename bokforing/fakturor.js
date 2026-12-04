/* Fakturering och kundregister */

A.MOMSTYPER = [
  { kod: 'se', namn: 'Svensk moms', sats: 0.25 },
  { kod: 'eu', namn: 'EU-företag, omvänd skattskyldighet', sats: 0 },
  { kod: 'export', namn: 'Kund utanför EU', sats: 0 }
];

A.fakturastatus = f => {
  if (f.status === 'betald') return { text: 'Betald', klass: 'gron' };
  if (f.status === 'krediterad') return { text: 'Krediterad', klass: 'gra' };
  if (f.status === 'utkast') return { text: 'Utkast', klass: 'gra' };
  if (f.forfallodatum < A.idag()) return { text: 'Förfallen', klass: 'rod' };
  return { text: 'Obetald', klass: 'gul' };
};

A.nastaFakturanummer = () => {
  const f = A.state.foretag;
  const nr = f.nasta_fakturanr || 1;
  return f.faktura_prefix ? `${f.faktura_prefix}${nr}` : `${A.state.ar}-${String(nr).padStart(3, '0')}`;
};

/* ---------- vy: fakturor ---------- */
A.vyer.fakturor = async () => {
  const { data } = await A.db.from('bok_fakturor').select('*').order('datum', { ascending: false });
  const fakt = data || [];
  const obetalt = fakt.filter(f => !['betald', 'krediterad', 'utkast'].includes(f.status))
    .reduce((s, f) => s + Number(f.totalt), 0);
  const forfallet = fakt.filter(f => !['betald', 'krediterad', 'utkast'].includes(f.status) && f.forfallodatum < A.idag())
    .reduce((s, f) => s + Number(f.totalt), 0);

  document.getElementById('vy').innerHTML = `
    <div class="rutnat" style="margin-bottom:14px">
      <div class="tal"><div class="etikett">Utestående</div><div class="varde">${A.kr0(obetalt)}</div></div>
      <div class="tal"><div class="etikett">Förfallet</div><div class="varde ${forfallet ? 'negativ' : ''}">${A.kr0(forfallet)}</div></div>
    </div>
    <div class="kort">
      <div class="kort-topp"><h2>Fakturor</h2>
        <button class="btn primary liten" id="f-ny">+ Ny faktura</button></div>
      ${fakt.length ? `<ul class="lista">${fakt.map(f => {
        const s = A.fakturastatus(f);
        return `<li data-id="${f.id}">
          <div class="hv">
            <div class="rubrik">${A.esc(f.kundnamn)} <span class="tagg ${s.klass}">${s.text}</span></div>
            <div class="sub">${A.esc(f.nummer)} · ${A.datum(f.datum)} · förfaller ${A.datum(f.forfallodatum)}</div>
          </div>
          <div class="belopp">${A.kr0(f.totalt)}</div></li>`;
      }).join('')}</ul>` : '<div class="tom">Inga fakturor ännu.</div>'}
    </div>`;
  document.getElementById('f-ny').onclick = () => A.fakturaForm();
  document.querySelectorAll('#vy .lista li').forEach(li => li.onclick = () => A.visaFaktura(li.dataset.id));
};

A.fakturaForm = async (befintlig = null) => {
  const { data: kunder } = await A.db.from('bok_kunder').select('*').order('namn');
  const f = befintlig || {
    nummer: A.nastaFakturanummer(), datum: A.idag(),
    forfallodatum: A.plusDagar(A.idag(), A.state.foretag.betalningsvillkor || 30),
    moms_typ: 'se', kund_id: '', var_referens: '', er_referens: '', noteringar: ''
  };
  const rader = befintlig?.rader?.length ? befintlig.rader :
    [{ beskrivning: '', antal: 1, enhet: 'tim', apris: '', momssats: 0.25, konto: 3011 }];

  document.getElementById('vy').innerHTML = `
    <div class="kort">
      <div class="kort-topp"><h2>${befintlig ? 'Ändra faktura' : 'Ny faktura'}</h2>
        <button class="btn ghost liten" id="fa-tillbaka">Tillbaka</button></div>
      <form id="fakturaform">
        <label>Kund
          <select id="fa-kund" required>
            <option value="">Välj kund…</option>
            ${(kunder || []).map(k => `<option value="${k.id}" ${f.kund_id === k.id ? 'selected' : ''}>${A.esc(k.namn)}</option>`).join('')}
            <option value="__ny">+ Lägg till ny kund…</option>
          </select></label>
        <div class="falt-rad">
          <label>Fakturanummer<input type="text" id="fa-nummer" value="${A.esc(f.nummer)}" required></label>
          <label>Momstyp<select id="fa-momstyp">
            ${A.MOMSTYPER.map(m => `<option value="${m.kod}" ${f.moms_typ === m.kod ? 'selected' : ''}>${A.esc(m.namn)}</option>`).join('')}
          </select></label>
        </div>
        <div class="falt-rad">
          <label>Fakturadatum<input type="date" id="fa-datum" value="${f.datum}" required></label>
          <label>Förfallodatum<input type="date" id="fa-forfall" value="${f.forfallodatum}" required></label>
        </div>
        <div class="falt-rad">
          <label>Vår referens<input type="text" id="fa-var" value="${A.esc(f.var_referens || '')}"></label>
          <label>Er referens<input type="text" id="fa-er" value="${A.esc(f.er_referens || '')}"></label>
        </div>
        <h3 style="margin-top:12px">Rader</h3>
        <div id="fa-rader"></div>
        <button type="button" class="btn liten" id="fa-laggrad">+ Lägg till rad</button>
        <label style="margin-top:12px">Noteringar på fakturan<textarea id="fa-not">${A.esc(f.noteringar || '')}</textarea></label>
        <div id="fa-summa" class="kort" style="background:var(--ljusgron);border:0"></div>
        <div id="fa-fel" class="fel hidden"></div>
        <button class="btn primary wide" type="submit">${befintlig ? 'Spara ändringar' : 'Spara faktura'}</button>
      </form>
    </div>`;

  const q = id => document.getElementById(id);
  const ritaRader = () => {
    q('fa-rader').innerHTML = rader.map((r, i) => `
      <div class="kort" style="padding:12px;margin-bottom:10px" data-i="${i}">
        <label>Beskrivning<input type="text" class="fr-besk" value="${A.esc(r.beskrivning)}" required></label>
        <div class="falt-rad-3">
          <label>Antal<input type="text" inputmode="decimal" class="fr-antal" value="${r.antal}"></label>
          <label>Enhet<input type="text" class="fr-enhet" value="${A.esc(r.enhet || 'st')}"></label>
          <label>À-pris<input type="text" inputmode="decimal" class="fr-apris" value="${r.apris}"></label>
        </div>
        <div class="falt-rad">
          <label>Konto<select class="fr-konto">${A.kontoOptions('intakt', r.konto)}</select></label>
          <label>&nbsp;<button type="button" class="btn liten fara fr-bort" ${rader.length === 1 ? 'disabled' : ''}>Ta bort rad</button></label>
        </div>
      </div>`).join('');
    q('fa-rader').querySelectorAll('[data-i]').forEach(d => {
      const i = Number(d.dataset.i);
      d.querySelectorAll('input,select').forEach(el => el.oninput = el.onchange = las);
      d.querySelector('.fr-bort').onclick = () => { rader.splice(i, 1); ritaRader(); las(); };
    });
  };
  const las = () => {
    q('fa-rader').querySelectorAll('[data-i]').forEach(d => {
      const i = Number(d.dataset.i);
      rader[i] = {
        beskrivning: d.querySelector('.fr-besk').value,
        antal: A.belopp(d.querySelector('.fr-antal').value),
        enhet: d.querySelector('.fr-enhet').value,
        apris: A.belopp(d.querySelector('.fr-apris').value),
        momssats: q('fa-momstyp').value === 'se' ? 0.25 : 0,
        konto: Number(d.querySelector('.fr-konto').value)
      };
    });
    const s = A.fakturaSumma(rader, q('fa-momstyp').value);
    q('fa-summa').innerHTML = `
      <div style="display:flex;justify-content:space-between"><span>Netto</span><strong>${A.kr(s.netto)}</strong></div>
      <div style="display:flex;justify-content:space-between"><span>Moms</span><strong>${A.kr(s.moms)}</strong></div>
      <div style="display:flex;justify-content:space-between;font-size:1.1rem;margin-top:6px"><span>Att betala</span><strong>${A.kr(s.totalt)}</strong></div>`;
  };
  ritaRader(); las();
  q('fa-laggrad').onclick = () => { las(); rader.push({ beskrivning: '', antal: 1, enhet: 'st', apris: '', momssats: 0.25, konto: 3011 }); ritaRader(); las(); };
  q('fa-momstyp').onchange = las;
  q('fa-tillbaka').onclick = () => A.ga('fakturor');
  q('fa-kund').onchange = async e => { if (e.target.value === '__ny') { await A.kundForm(); A.fakturaForm(befintlig); } };

  q('fakturaform').onsubmit = async ev => {
    ev.preventDefault(); las();
    try {
      const kund = (kunder || []).find(k => k.id === q('fa-kund').value);
      if (!kund) throw new Error('Välj en kund.');
      const s = A.fakturaSumma(rader, q('fa-momstyp').value);
      const post = {
        nummer: q('fa-nummer').value.trim(), kund_id: kund.id, kundnamn: kund.namn,
        kundadress: [kund.adress, `${kund.postnr || ''} ${kund.ort || ''}`.trim(), kund.land].filter(Boolean).join('\n'),
        datum: q('fa-datum').value, forfallodatum: q('fa-forfall').value,
        moms_typ: q('fa-momstyp').value, netto: s.netto, moms: s.moms, totalt: s.totalt,
        var_referens: q('fa-var').value, er_referens: q('fa-er').value, noteringar: q('fa-not').value
      };
      let id = befintlig?.id;
      if (id) {
        const { error } = await A.db.from('bok_fakturor').update(post).eq('id', id);
        if (error) throw error;
        await A.db.from('bok_fakturarader').delete().eq('faktura_id', id);
      } else {
        const { data, error } = await A.db.from('bok_fakturor').insert(post).select().single();
        if (error) throw error;
        id = data.id;
        await A.db.from('bok_foretag').update({ nasta_fakturanr: (A.state.foretag.nasta_fakturanr || 1) + 1 })
          .eq('id', A.state.foretag.id);
        A.state.foretag.nasta_fakturanr = (A.state.foretag.nasta_fakturanr || 1) + 1;
      }
      await A.db.from('bok_fakturarader').insert(rader.map((r, i) => ({
        faktura_id: id, radnr: i + 1, beskrivning: r.beskrivning, antal: r.antal,
        enhet: r.enhet, apris: r.apris, momssats: r.momssats, konto: r.konto
      })));
      A.toast('Fakturan sparad');
      A.visaFaktura(id);
    } catch (e) {
      q('fa-fel').textContent = A.felText(e);
      q('fa-fel').classList.remove('hidden');
    }
  };
};

A.fakturaSumma = (rader, momstyp) => {
  let netto = 0, moms = 0;
  rader.forEach(r => {
    const rad = A.rund(Number(r.antal || 0) * Number(r.apris || 0));
    netto += rad;
    if (momstyp === 'se') moms += A.rund(rad * Number(r.momssats || 0));
  });
  netto = A.rund(netto); moms = A.rund(moms);
  return { netto, moms, totalt: A.rund(netto + moms) };
};

A.visaFaktura = async id => {
  const { data: f } = await A.db.from('bok_fakturor')
    .select('*, rader:bok_fakturarader(*), kund:bok_kunder(*)').eq('id', id).single();
  if (!f) return;
  const rader = (f.rader || []).sort((a, b) => a.radnr - b.radnr);
  const s = A.fakturastatus(f);
  document.getElementById('vy').innerHTML = `
    <div class="kort">
      <div class="kort-topp">
        <h2>Faktura ${A.esc(f.nummer)} <span class="tagg ${s.klass}">${s.text}</span></h2>
        <button class="btn ghost liten" id="fv-tillbaka">Tillbaka</button>
      </div>
      <p><strong>${A.esc(f.kundnamn)}</strong><br><span class="muted">${A.esc(f.kundadress || '').replace(/\n/g, '<br>')}</span></p>
      <p class="muted">Fakturadatum ${A.datum(f.datum)} · förfaller ${A.datum(f.forfallodatum)}
        ${f.betald_datum ? ' · betald ' + A.datum(f.betald_datum) : ''}</p>
      <div class="tabellwrap"><table>
        <thead><tr><th>Beskrivning</th><th class="num">Antal</th><th class="num">À-pris</th><th class="num">Belopp</th></tr></thead>
        <tbody>${rader.map(r => `<tr><td>${A.esc(r.beskrivning)}</td>
          <td class="num">${A.tal(r.antal)} ${A.esc(r.enhet || '')}</td>
          <td class="num">${A.tal(r.apris)}</td>
          <td class="num">${A.tal(r.antal * r.apris)}</td></tr>`).join('')}
          <tr><td colspan="3">Netto</td><td class="num">${A.tal(f.netto)}</td></tr>
          <tr><td colspan="3">Moms</td><td class="num">${A.tal(f.moms)}</td></tr>
          <tr class="summa"><td colspan="3">Att betala</td><td class="num">${A.tal(f.totalt)}</td></tr>
        </tbody></table></div>
      ${f.moms_typ === 'eu' ? '<p class="muted">Omvänd betalningsskyldighet enligt artikel 196 i mervärdesskattedirektivet.</p>' : ''}
      ${f.verifikat_id ? '<div class="ok">Betalningen är bokförd.</div>' : ''}
      <div class="knapprad" style="margin-top:14px">
        <button class="btn primary" id="fv-pdf">Ladda ner PDF</button>
        ${f.status === 'utkast' ? '<button class="btn" id="fv-skickad">Markera som skickad</button>' : ''}
        ${!['betald', 'krediterad'].includes(f.status) ? '<button class="btn" id="fv-betald">Registrera betalning</button>' : ''}
        ${f.status === 'utkast' ? '<button class="btn" id="fv-andra">Ändra</button>' : ''}
        ${f.status === 'utkast' ? '<button class="btn fara" id="fv-radera">Radera</button>' : ''}
      </div>
    </div>`;

  const q = id2 => document.getElementById(id2);
  q('fv-tillbaka').onclick = () => A.ga('fakturor');
  q('fv-pdf').onclick = () => A.fakturaPdf(f, rader);
  if (q('fv-andra')) q('fv-andra').onclick = () => A.fakturaForm({ ...f, rader });
  if (q('fv-skickad')) q('fv-skickad').onclick = async () => {
    await A.db.from('bok_fakturor').update({ status: 'skickad' }).eq('id', f.id);
    A.toast('Markerad som skickad'); A.visaFaktura(f.id);
  };
  if (q('fv-radera')) q('fv-radera').onclick = async () => {
    if (!await A.fraga('Radera utkastet? Det går inte att ångra.', 'Radera')) return;
    await A.db.from('bok_fakturor').delete().eq('id', f.id);
    A.toast('Utkastet raderat'); A.ga('fakturor');
  };
  if (q('fv-betald')) q('fv-betald').onclick = () => A.registreraBetalning(f, rader);
};

A.registreraBetalning = (f, rader) => {
  A.modal('Registrera betalning', `
    <p class="muted">Betalningen bokförs som en verifikation enligt kontantmetoden.</p>
    <label>Betaldatum<input type="date" id="bt-datum" value="${A.idag()}"></label>
    <label>Konto pengarna kom in på<select id="bt-konto">${A.kontoOptions('tillgang', 1930)}</select></label>
    <div id="bt-fel" class="fel hidden"></div>
    <button class="btn primary wide" id="bt-spara">Bokför betalningen</button>`, box => {
    box.querySelector('#bt-spara').onclick = async () => {
      const datum = box.querySelector('#bt-datum').value;
      const konto = Number(box.querySelector('#bt-konto').value);
      try {
        const verRader = [{ konto, debet: A.rund(f.totalt), kredit: 0 }];
        const perKonto = {};
        rader.forEach(r => {
          const netto = A.rund(Number(r.antal) * Number(r.apris));
          perKonto[r.konto] = A.rund((perKonto[r.konto] || 0) + netto);
        });
        const ruta = f.moms_typ === 'se' ? '05' : f.moms_typ === 'eu' ? '39' : '40';
        Object.entries(perKonto).forEach(([k, v]) => verRader.push({ konto: Number(k), debet: 0, kredit: v, momsruta: ruta }));
        if (A.rund(f.moms) > 0) verRader.push({ konto: 2611, debet: 0, kredit: A.rund(f.moms), momsruta: '10' });

        const { data, error } = await A.db.rpc('bok_bokfor', {
          p_datum: datum, p_text: `Faktura ${f.nummer} – ${f.kundnamn}`,
          p_rader: verRader, p_motpart: f.kundnamn, p_mall: 'faktura', p_faktura_id: f.id
        });
        if (error) throw error;
        const ver = Array.isArray(data) ? data[0] : data;
        await A.db.from('bok_fakturor').update({
          status: 'betald', betald_datum: datum, betalt_konto: konto, verifikat_id: ver.id
        }).eq('id', f.id);
        A.stangModal();
        A.toast(`Betalning bokförd som ${ver.serie}${ver.nummer}`);
        A.visaFaktura(f.id);
      } catch (e) {
        box.querySelector('#bt-fel').textContent = A.felText(e);
        box.querySelector('#bt-fel').classList.remove('hidden');
      }
    };
  });
};

/* ---------- PDF ---------- */
A.fakturaPdf = (f, rader) => {
  const { jsPDF } = window.jspdf;
  const d = new jsPDF({ unit: 'mm', format: 'a4' });
  const ftg = A.state.foretag;
  const M = 18;
  let y = 22;

  d.setFont('helvetica', 'bold'); d.setFontSize(16);
  d.text(ftg.namn || 'Upperia', M, y);
  d.setFont('helvetica', 'normal'); d.setFontSize(9);
  y += 5;
  [ftg.adress, `${ftg.postnr || ''} ${ftg.ort || ''}`.trim(), ftg.epost, ftg.telefon]
    .filter(Boolean).forEach(rad => { d.text(String(rad), M, y); y += 4; });

  d.setFont('helvetica', 'bold'); d.setFontSize(20);
  d.text('FAKTURA', 210 - M, 24, { align: 'right' });
  d.setFont('helvetica', 'normal'); d.setFontSize(9);
  let hy = 31;
  const hrad = (etikett, varde) => { d.text(etikett, 150, hy); d.text(String(varde), 210 - M, hy, { align: 'right' }); hy += 4.5; };
  hrad('Fakturanummer', f.nummer);
  hrad('Fakturadatum', A.datum(f.datum));
  hrad('Förfallodatum', A.datum(f.forfallodatum));
  if (f.er_referens) hrad('Er referens', f.er_referens);
  if (f.var_referens) hrad('Vår referens', f.var_referens);

  y = Math.max(y, hy) + 8;
  d.setFont('helvetica', 'bold'); d.text('Faktureras', M, y); y += 5;
  d.setFont('helvetica', 'normal');
  d.text(f.kundnamn || '', M, y); y += 4;
  String(f.kundadress || '').split('\n').filter(Boolean).forEach(rad => { d.text(rad, M, y); y += 4; });
  if (f.kund?.momsnr) { d.text('Momsnr: ' + f.kund.momsnr, M, y); y += 4; }

  y += 6;
  d.setFillColor(232, 240, 234); d.rect(M, y - 4.5, 210 - M * 2, 7, 'F');
  d.setFont('helvetica', 'bold'); d.setFontSize(8.5);
  d.text('BESKRIVNING', M + 2, y);
  d.text('ANTAL', 120, y, { align: 'right' });
  d.text('À-PRIS', 150, y, { align: 'right' });
  d.text('BELOPP', 210 - M - 2, y, { align: 'right' });
  y += 7;
  d.setFont('helvetica', 'normal'); d.setFontSize(9.5);
  rader.forEach(r => {
    const text = d.splitTextToSize(String(r.beskrivning || ''), 95);
    d.text(text, M + 2, y);
    d.text(`${A.tal(r.antal)} ${r.enhet || ''}`, 120, y, { align: 'right' });
    d.text(A.tal(r.apris), 150, y, { align: 'right' });
    d.text(A.tal(Number(r.antal) * Number(r.apris)), 210 - M - 2, y, { align: 'right' });
    y += Math.max(text.length * 4.5, 6);
    if (y > 250) { d.addPage(); y = 25; }
  });

  d.setDrawColor(200); d.line(120, y, 210 - M, y); y += 6;
  const rad2 = (etikett, varde, fet) => {
    d.setFont('helvetica', fet ? 'bold' : 'normal');
    d.text(etikett, 150, y, { align: 'right' });
    d.text(varde, 210 - M - 2, y, { align: 'right' });
    y += 5.5;
  };
  rad2('Netto', A.tal(f.netto));
  rad2('Moms', A.tal(f.moms));
  d.setFontSize(11); rad2('ATT BETALA', A.tal(f.totalt) + ' kr', true); d.setFontSize(9.5);

  y += 6;
  d.setFont('helvetica', 'normal'); d.setFontSize(9);
  const noter = [];
  if (ftg.bankgiro) noter.push(`Betalas till bankgiro ${ftg.bankgiro}`);
  if (ftg.iban) noter.push(`IBAN ${ftg.iban}${ftg.bank ? ' (' + ftg.bank + ')' : ''}`);
  noter.push(`Ange fakturanummer ${f.nummer} som referens.`);
  if (f.moms_typ === 'eu') noter.push('Omvänd betalningsskyldighet enligt artikel 196 i mervärdesskattedirektivet.');
  if (f.moms_typ === 'export') noter.push('Omsättning utanför EU. Ingen svensk moms.');
  if (f.noteringar) noter.push(f.noteringar);
  if (ftg.fakturatext) noter.push(ftg.fakturatext);
  if (ftg.drojsmalsranta) noter.push(ftg.drojsmalsranta);
  noter.forEach(n => {
    const t = d.splitTextToSize(String(n), 210 - M * 2);
    d.text(t, M, y); y += t.length * 4.5 + 1.5;
    if (y > 270) { d.addPage(); y = 25; }
  });

  d.setFontSize(8); d.setTextColor(110);
  const fot = [ftg.namn, ftg.orgnr ? 'Org.nr ' + ftg.orgnr : '', ftg.momsregnr ? 'Momsreg.nr ' + ftg.momsregnr : '', 'Godkänd för F-skatt']
    .filter(Boolean).join('  ·  ');
  d.text(fot, 105, 285, { align: 'center' });

  d.save(`Faktura_${f.nummer}.pdf`);
};

/* ---------- kunder ---------- */
A.vyer.kunder = async () => {
  const { data } = await A.db.from('bok_kunder').select('*').order('namn');
  document.getElementById('vy').innerHTML = `
    <div class="kort">
      <div class="kort-topp"><h2>Kunder</h2><button class="btn primary liten" id="k-ny">+ Ny kund</button></div>
      ${(data || []).length ? `<ul class="lista">${data.map(k => `<li data-id="${k.id}">
        <div class="hv"><div class="rubrik">${A.esc(k.namn)}</div>
        <div class="sub">${A.esc([k.ort, k.epost].filter(Boolean).join(' · '))}</div></div>
        <span class="muted">›</span></li>`).join('')}</ul>` : '<div class="tom">Inga kunder ännu.</div>'}
    </div>`;
  document.getElementById('k-ny').onclick = () => A.kundForm().then(() => A.ga('kunder'));
  document.querySelectorAll('#vy .lista li').forEach(li =>
    li.onclick = () => A.kundForm((data || []).find(k => k.id === li.dataset.id)).then(() => A.ga('kunder')));
};

A.kundForm = (k = null) => new Promise(res => {
  A.modal(k ? 'Ändra kund' : 'Ny kund', `
    <form id="kundform">
      <label>Namn<input type="text" id="k-namn" value="${A.esc(k?.namn || '')}" required></label>
      <div class="falt-rad">
        <label>Organisationsnummer<input type="text" id="k-orgnr" value="${A.esc(k?.orgnr || '')}"></label>
        <label>Momsnummer (EU)<input type="text" id="k-momsnr" value="${A.esc(k?.momsnr || '')}"></label>
      </div>
      <label>Kontaktperson<input type="text" id="k-kontakt" value="${A.esc(k?.kontaktperson || '')}"></label>
      <label>E-post<input type="email" id="k-epost" value="${A.esc(k?.epost || '')}"></label>
      <label>Adress<input type="text" id="k-adress" value="${A.esc(k?.adress || '')}"></label>
      <div class="falt-rad">
        <label>Postnummer<input type="text" id="k-postnr" value="${A.esc(k?.postnr || '')}"></label>
        <label>Ort<input type="text" id="k-ort" value="${A.esc(k?.ort || '')}"></label>
      </div>
      <label>Land<input type="text" id="k-land" value="${A.esc(k?.land || 'Sverige')}"></label>
      <button class="btn primary wide" type="submit">Spara</button>
      ${k ? '<button type="button" class="btn fara wide" id="k-bort">Ta bort kund</button>' : ''}
    </form>`, box => {
    box.querySelector('#kundform').onsubmit = async ev => {
      ev.preventDefault();
      const post = {
        namn: box.querySelector('#k-namn').value.trim(), orgnr: box.querySelector('#k-orgnr').value.trim(),
        momsnr: box.querySelector('#k-momsnr').value.trim(), kontaktperson: box.querySelector('#k-kontakt').value.trim(),
        epost: box.querySelector('#k-epost').value.trim(), adress: box.querySelector('#k-adress').value.trim(),
        postnr: box.querySelector('#k-postnr').value.trim(), ort: box.querySelector('#k-ort').value.trim(),
        land: box.querySelector('#k-land').value.trim()
      };
      if (k) await A.db.from('bok_kunder').update(post).eq('id', k.id);
      else await A.db.from('bok_kunder').insert(post);
      A.stangModal(); A.toast('Kunden sparad'); res(true);
    };
    const bort = box.querySelector('#k-bort');
    if (bort) bort.onclick = async () => {
      if (!await A.fraga('Ta bort kunden? Fakturor som redan är skapade påverkas inte.', 'Ta bort')) return;
      await A.db.from('bok_kunder').delete().eq('id', k.id);
      A.stangModal(); A.toast('Kunden borttagen'); res(true);
    };
  });
});

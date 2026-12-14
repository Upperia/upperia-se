/* Bokföring – registrera verifikationer, lista och rätta */

A.MOMSKONTO_UT = { 0.25: 2611, 0.12: 2621, 0.06: 2631 };
A.RUTA_UT = { 0.25: '10', 0.12: '11', 0.06: '12' };

/* Bygger verifikatsraderna utifrån vald mall och inmatning */
A.expandera = (mall, inm) => {
  const B = A.rund(inm.belopp);
  const sats = Number(inm.sats || 0);
  const konto = Number(inm.konto || mall.resultatkonto);
  const bet = Number(inm.betalkonto || mall.motkonto || 1930);
  const rader = [];
  const netto = A.rund(B / (1 + sats));
  const moms = A.rund(B - netto);
  const fiktiv = A.rund(B * sats);

  switch (mall.kod) {
    case 'avskrivning':
      rader.push({ konto: konto, debet: B, kredit: 0 });
      rader.push({ konto: mall.motkonto, debet: 0, kredit: B });
      return rader;
    case 'milersattning':
      rader.push({ konto: konto, debet: B, kredit: 0 });
      rader.push({ konto: 2018, debet: 0, kredit: B });
      return rader;
    case 'eget_uttag':
      rader.push({ konto: 2013, debet: B, kredit: 0 });
      rader.push({ konto: bet, debet: 0, kredit: B });
      return rader;
    case 'egen_insattning':
      rader.push({ konto: bet, debet: B, kredit: 0 });
      rader.push({ konto: 2018, debet: 0, kredit: B });
      return rader;
    case 'egna_skatter':
      rader.push({ konto: 2012, debet: B, kredit: 0 });
      rader.push({ konto: bet, debet: 0, kredit: B });
      return rader;
    case 'moms_betalning':
      rader.push({ konto: 2650, debet: B, kredit: 0 });
      rader.push({ konto: bet, debet: 0, kredit: B });
      return rader;
    case 'investering':
      rader.push({ konto: 1220, debet: netto, kredit: 0 });
      if (moms) rader.push({ konto: 2641, debet: moms, kredit: 0, momsruta: '48' });
      rader.push({ konto: bet, debet: 0, kredit: B });
      return rader;
  }

  if (mall.grupp === 'Intäkt') {
    rader.push({ konto: bet, debet: B, kredit: 0 });
    if (mall.moms_typ === 'se') {
      rader.push({ konto, debet: 0, kredit: netto, momsruta: '05' });
      if (moms) rader.push({ konto: A.MOMSKONTO_UT[sats] || 2611, debet: 0, kredit: moms, momsruta: A.RUTA_UT[sats] || '10' });
    } else {
      rader.push({ konto, debet: 0, kredit: B, momsruta: mall.ruta_underlag });
    }
    return rader;
  }

  /* Kostnad */
  if (mall.moms_typ === 'se') {
    rader.push({ konto, debet: netto, kredit: 0 });
    if (moms) rader.push({ konto: 2641, debet: moms, kredit: 0, momsruta: '48' });
    rader.push({ konto: bet, debet: 0, kredit: B });
  } else if (mall.moms_typ === 'ingen') {
    rader.push({ konto, debet: B, kredit: 0 });
    rader.push({ konto: bet, debet: 0, kredit: B });
  } else {
    /* omvänd skattskyldighet: fiktiv moms både ut och in */
    rader.push({ konto, debet: B, kredit: 0, momsruta: mall.ruta_underlag });
    rader.push({ konto: bet, debet: 0, kredit: B });
    if (fiktiv) {
      rader.push({ konto: 2614, debet: 0, kredit: fiktiv, momsruta: '30' });
      rader.push({ konto: 2645, debet: fiktiv, kredit: 0, momsruta: '48' });
    }
  }
  return rader;
};

A.radTabell = rader => `
  <div class="tabellwrap"><table class="radlista">
    <thead><tr><th>Konto</th><th class="num">Debet</th><th class="num">Kredit</th><th>Ruta</th></tr></thead>
    <tbody>${rader.map(r => `<tr>
      <td>${A.esc(A.kontoNamn(r.konto))}</td>
      <td class="num">${r.debet ? A.tal(r.debet) : ''}</td>
      <td class="num">${r.kredit ? A.tal(r.kredit) : ''}</td>
      <td>${r.momsruta || ''}</td></tr>`).join('')}
      <tr class="summa"><td>Summa</td>
        <td class="num">${A.tal(rader.reduce((s, r) => s + Number(r.debet || 0), 0))}</td>
        <td class="num">${A.tal(rader.reduce((s, r) => s + Number(r.kredit || 0), 0))}</td><td></td></tr>
    </tbody></table></div>`;

/* ---------- vy: bokför ---------- */
A.vyer.bokfor = async () => {
  const grupper = ['Intäkt', 'Kostnad', 'Övrigt'];
  document.getElementById('vy').innerHTML = `
    <div class="kort">
      <h2>Vad har hänt?</h2>
      <p class="hjalp">Välj typ av händelse. Programmet bokför på rätt konton och i rätt momsruta.</p>
      ${grupper.map(g => `
        <div class="mallgrupp">
          <h3>${g}</h3>
          <div class="mallar">
            ${A.state.mallar.filter(m => m.grupp === g).map(m => `
              <button class="mall" data-kod="${m.kod}">
                <span class="mnamn">${A.esc(m.namn)}</span>
                <span class="mbesk">${A.esc(m.beskrivning || '')}</span>
              </button>`).join('')}
          </div>
        </div>`).join('')}
    </div>
    <div id="formplats"></div>`;

  document.querySelectorAll('.mall').forEach(b => b.onclick = () => {
    document.querySelectorAll('.mall').forEach(x => x.classList.remove('vald'));
    b.classList.add('vald');
    A.ritaBokforForm(A.state.mallar.find(m => m.kod === b.dataset.kod));
  });
};

A.ritaBokforForm = (mall, forval = {}) => {
  const plats = document.getElementById('formplats');
  const visaMoms = ['se', 'omvand_eu', 'omvand_ejeu', 'omvand_vara'].includes(mall.moms_typ);
  const visaBetal = !['avskrivning', 'milersattning'].includes(mall.kod);
  const fri = mall.kod === 'fri';

  plats.innerHTML = `
    <div class="kort">
      <div class="kort-topp"><h2>${A.esc(mall.namn)}</h2></div>
      ${mall.moms_typ.startsWith('omvand') && mall.grupp === 'Kostnad' ?
      `<div class="varning">Omvänd skattskyldighet: programmet lägger till utgående moms i ruta 30 och drar av samma belopp i ruta 48. Nettoeffekten blir noll.</div>` : ''}
      <form id="bokform">
        <div class="falt-rad">
          <label>Datum<input type="date" id="b-datum" value="${forval.datum || A.idag()}" required></label>
          <label>Belopp ${mall.moms_typ === 'se' ? 'inkl. moms' : ''}
            <input type="text" inputmode="decimal" id="b-belopp" placeholder="0,00" value="${forval.belopp || ''}" ${fri ? 'disabled' : 'required'}></label>
        </div>
        <label>Beskrivning<input type="text" id="b-text" placeholder="Vad avser det?" value="${A.esc(forval.text || '')}" required></label>
        <label>Motpart <span class="muted">(valfritt)</span><input type="text" id="b-motpart" placeholder="Kund eller leverantör" value="${A.esc(forval.motpart || '')}"></label>
        ${visaMoms ? `<label>Momssats
          <select id="b-sats">
            ${[0.25, 0.12, 0.06, 0].map(s => `<option value="${s}" ${Number(forval.sats ?? mall.default_momssats) === s ? 'selected' : ''}>${s ? s * 100 + ' %' : 'Ingen moms'}</option>`).join('')}
          </select></label>` : ''}
        ${mall.valj_konto && !fri ? `<label>Konto
          <select id="b-konto">${A.kontoOptions(mall.kontofilter, forval.konto || mall.resultatkonto)}</select></label>` : ''}
        ${visaBetal && !fri ? `<label>Betalsätt
          <select id="b-betal">${A.BETALSATT.map(b => `<option value="${b.konto}" ${Number(forval.betalkonto || mall.motkonto || 1930) === b.konto ? 'selected' : ''}>${A.esc(b.namn)}</option>`).join('')}</select></label>` : ''}
        ${fri ? `<div id="frirader"></div>
          <button type="button" class="btn liten" id="b-laggrad">+ Lägg till rad</button>` : ''}
        <label>Kvitto eller underlag <span class="muted">(valfritt)</span>
          <input type="file" id="b-fil" accept="image/*,application/pdf" capture="environment"></label>
        <div id="b-forhand"></div>
        <div id="b-fel" class="fel hidden"></div>
        <button class="btn primary wide" type="submit" id="b-spara">Bokför</button>
        <p class="muted" style="margin-top:8px">När verifikationen är bokförd kan den inte ändras. Rättelser görs med rättelseverifikat.</p>
      </form>
    </div>`;

  const q = id => document.getElementById(id);
  const friRader = [];
  const laggFriRad = (r = {}) => {
    friRader.push(r);
    ritaFri();
  };
  const ritaFri = () => {
    q('frirader').innerHTML = friRader.map((r, i) => `
      <div class="falt-rad-3" data-i="${i}">
        <label>Konto<select class="fr-konto">${A.kontoOptions('alla', r.konto)}</select></label>
        <label>Debet<input type="text" inputmode="decimal" class="fr-debet" value="${r.debet || ''}"></label>
        <label>Kredit<input type="text" inputmode="decimal" class="fr-kredit" value="${r.kredit || ''}"></label>
      </div>`).join('');
    q('frirader').querySelectorAll('input,select').forEach(el => el.oninput = forhand);
  };

  const samla = () => {
    if (fri) {
      const rader = [...q('frirader').querySelectorAll('.falt-rad-3')].map(d => ({
        konto: Number(d.querySelector('.fr-konto').value),
        debet: A.belopp(d.querySelector('.fr-debet').value),
        kredit: A.belopp(d.querySelector('.fr-kredit').value)
      })).filter(r => r.debet || r.kredit);
      return rader;
    }
    return A.expandera(mall, {
      belopp: A.belopp(q('b-belopp').value),
      sats: q('b-sats') ? Number(q('b-sats').value) : 0,
      konto: q('b-konto') ? Number(q('b-konto').value) : mall.resultatkonto,
      betalkonto: q('b-betal') ? Number(q('b-betal').value) : mall.motkonto
    });
  };

  const forhand = () => {
    const rader = samla();
    const d = rader.reduce((s, r) => s + Number(r.debet || 0), 0);
    const k = rader.reduce((s, r) => s + Number(r.kredit || 0), 0);
    q('b-forhand').innerHTML = rader.length ?
      `<h3 style="margin-top:14px;font-size:.8rem;text-transform:uppercase;letter-spacing:.07em;color:var(--ink2)">Så bokförs det</h3>
       ${A.radTabell(rader)}
       ${A.rund(d) !== A.rund(k) ? '<div class="fel">Debet och kredit är inte lika.</div>' : ''}` : '';
  };

  if (fri) { laggFriRad(); laggFriRad(); q('b-laggrad').onclick = () => laggFriRad(); }
  ['b-belopp', 'b-sats', 'b-konto', 'b-betal'].forEach(id => { const el = q(id); if (el) el.oninput = el.onchange = forhand; });
  forhand();

  q('bokform').onsubmit = async ev => {
    ev.preventDefault();
    const knapp = q('b-spara');
    knapp.disabled = true; knapp.textContent = 'Bokför…';
    q('b-fel').classList.add('hidden');
    try {
      const rader = samla();
      const harFil = !!(q('b-fil') && q('b-fil').files[0]);
      if (!harFil && !forval.rattar && !await A.fraga('Du har inte lagt till något kvitto eller någon faktura. Bokföringslagen kräver underlag. Bokför ändå och lägg till underlaget senare?', 'Bokför ändå')) {
        knapp.disabled = false; knapp.textContent = 'Bokför'; return;
      }
      const { data, error } = await A.db.rpc('bok_bokfor', {
        p_datum: q('b-datum').value,
        p_text: q('b-text').value.trim(),
        p_rader: rader,
        p_motpart: q('b-motpart').value.trim(),
        p_mall: mall.kod,
        p_rattar: forval.rattar || null
      });
      if (error) throw error;
      const ver = Array.isArray(data) ? data[0] : data;
      const fil = q('b-fil') && q('b-fil').files[0];
      if (fil) await A.laddaUppBilaga(ver.id, fil);
      A.toast(`Bokfört som ${ver.serie}${ver.nummer}`);
      A.ga('verifikat');
    } catch (e) {
      q('b-fel').textContent = A.felText(e);
      q('b-fel').classList.remove('hidden');
      knapp.disabled = false; knapp.textContent = 'Bokför';
    }
  };
};

A.laddaUppBilaga = async (verifikatId, fil) => {
  const rent = fil.name.replace(/[^a-zA-Z0-9.\-_]/g, '_');
  const sokvag = `${A.state.user.id}/${verifikatId}/${Date.now()}_${rent}`;
  const { error } = await A.db.storage.from('bokforing').upload(sokvag, fil, { upsert: false });
  if (error) { A.toast('Verifikationen bokfördes, men kvittot kunde inte laddas upp.', true); return; }
  await A.db.from('bok_bilagor').insert({
    verifikat_id: verifikatId, filnamn: fil.name, sokvag, mimetyp: fil.type, storlek: fil.size
  });
};

/* ---------- vy: verifikationer ---------- */
A.vyer.verifikat = async () => {
  const [fran, till] = A.arPeriod(A.state.ar);
  const vers = await A.hamtaVerifikat(fran, till);
  A._vers = vers;
  document.getElementById('vy').innerHTML = `
    <div class="kort">
      <div class="kort-topp"><h2>Verifikationer ${A.state.ar}</h2>
        <button class="btn primary liten" id="v-ny">+ Bokför</button></div>
      ${(() => { const n = vers.filter(v => !v.rattar && !(v.bilagor||[]).length).length;
        return n ? `<div class="varning" style="margin-bottom:10px">${n} verifikat saknar underlag. Öppna dem och koppla kvitto eller faktura. Underlag ska sparas i 7 år.</div>` : ''; })()}
      <div class="knapprad" style="margin-bottom:10px"><button class="btn liten" id="v-backup">Ladda ner säkerhetskopia (alla data)</button></div>
      <label style="margin-bottom:8px"><input type="search" id="v-sok" placeholder="Sök text, motpart eller nummer"></label>
      <div id="v-lista"></div>
    </div>`;
  const rita = (filter = '') => {
    const f = filter.toLowerCase();
    const lista = vers.filter(v => !f ||
      v.text.toLowerCase().includes(f) || (v.motpart || '').toLowerCase().includes(f) ||
      (v.serie + v.nummer).toLowerCase().includes(f));
    document.getElementById('v-lista').innerHTML = lista.length ?
      `<ul class="lista">${lista.map(v => `
        <li data-id="${v.id}">
          <div class="hv">
            <div class="rubrik">${A.esc(v.text)} ${v.rattad_av ? '<span class="tagg gul">rättad</span>' : ''}${v.rattar ? '<span class="tagg gra">rättelse</span>' : ''}${(!v.rattar && !(v.bilagor||[]).length) ? '<span class="tagg rod">saknar underlag</span>' : ''}</div>
            <div class="sub">${v.serie}${v.nummer} · ${A.datum(v.datum)}${v.motpart ? ' · ' + A.esc(v.motpart) : ''}</div>
          </div>
          <div class="belopp">${A.kr0(v.belopp)}</div>
        </li>`).join('')}</ul>` : '<div class="tom">Inga träffar.</div>';
    document.querySelectorAll('#v-lista li').forEach(li => li.onclick = () => A.visaVerifikat(li.dataset.id));
  };
  rita();
  document.getElementById('v-sok').oninput = e => rita(e.target.value);
  document.getElementById('v-ny').onclick = () => A.ga('bokfor');
  document.getElementById('v-backup').onclick = A.sakerhetskopia;
};

/* Full säkerhetskopia: alla bok_-tabeller som en JSON-fil + lista över underlagsfiler */
A.sakerhetskopia = async () => {
  try {
    const tabeller = ['bok_foretag', 'bok_konton', 'bok_mallar', 'bok_verifikat', 'bok_verifikatsrader',
      'bok_bilagor', 'bok_kunder', 'bok_fakturor', 'bok_fakturarader', 'bok_bankhandelser'];
    const ut = { skapad: new Date().toISOString(), tabeller: {} };
    for (const t of tabeller) {
      let alla = [], fran = 0;
      for (;;) {
        const { data, error } = await A.db.from(t).select('*').range(fran, fran + 999);
        if (error) throw error;
        alla = alla.concat(data || []);
        if (!data || data.length < 1000) break;
        fran += 1000;
      }
      ut.tabeller[t] = alla;
    }
    const json = JSON.stringify(ut, null, 1);
    const dag = A.idag();
    const filer = ut.tabeller.bok_bilagor || [];
    let blob, namn;
    if (window.JSZip) {
      const zip = new JSZip();
      zip.file(`bokforing-${dag}.json`, json);
      for (const f of filer) {
        const { data } = await A.db.storage.from('bokforing').download(f.sokvag);
        if (data) zip.file(`underlag/${f.verifikat_id}_${f.filnamn}`, data);
      }
      blob = await zip.generateAsync({ type: 'blob' });
      namn = `upperia-bokforing-backup-${dag}.zip`;
    } else {
      blob = new Blob([json], { type: 'application/json' });
      namn = `upperia-bokforing-backup-${dag}.json`;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = namn;
    a.click();
    A.toast('Säkerhetskopian (data och kvittofiler) är nedladdad. Spara den i Drive.');
  } catch (e) { A.toast(A.felText(e), true); }
};

A.visaVerifikat = async id => {
  const { data: v } = await A.db.from('bok_verifikat')
    .select('*, rader:bok_verifikatsrader(*), bilagor:bok_bilagor(*)').eq('id', id).single();
  if (!v) return;
  const rader = (v.rader || []).sort((a, b) => a.radnr - b.radnr);
  A.modal(`${v.serie}${v.nummer} · ${A.datum(v.datum)}`, `
    <p><strong>${A.esc(v.text)}</strong><br>
    <span class="muted">${v.motpart ? A.esc(v.motpart) + ' · ' : ''}registrerad ${A.datum(v.registrerad)}</span></p>
    ${A.radTabell(rader)}
    ${(v.bilagor || []).length ? `<h3 style="margin-top:14px">Underlag</h3>
      <ul class="lista">${v.bilagor.map(b => `<li data-fil="${A.esc(b.sokvag)}">
        <div class="hv"><div class="rubrik">${A.esc(b.filnamn)}</div></div><span class="muted">öppna ›</span></li>`).join('')}</ul>`
      : (v.rattar ? '' : '<div class="varning" style="margin-top:12px">Inget underlag kopplat till verifikationen.</div>')}
    ${v.rattar ? '' : `<label style="margin-top:10px">Lägg till underlag (PDF eller bild)
      <input type="file" id="v-fil" accept="image/*,application/pdf"></label>`}
    ${v.rattad_av ? '<div class="varning" style="margin-top:12px">Den här verifikationen är rättad med ett senare verifikat.</div>' : ''}
    <div class="knapprad" style="margin-top:16px">
      ${!v.rattad_av && !v.rattar ? '<button class="btn fara" id="v-ratta">Rätta med motbokning</button>' : ''}
      <button class="btn" id="v-stang">Stäng</button>
    </div>`, box => {
    box.querySelectorAll('[data-fil]').forEach(li => li.onclick = async () => {
      const { data } = await A.db.storage.from('bokforing').createSignedUrl(li.dataset.fil, 300);
      if (data?.signedUrl) window.open(data.signedUrl, '_blank');
    });
    box.querySelector('#v-stang').onclick = A.stangModal;
    const fi = box.querySelector('#v-fil');
    if (fi) fi.onchange = async () => {
      if (!fi.files[0]) return;
      fi.disabled = true;
      await A.laddaUppBilaga(v.id, fi.files[0]);
      A.stangModal(); A.toast('Underlag kopplat.'); A.ga('verifikat');
    };
    const r = box.querySelector('#v-ratta');
    if (r) r.onclick = async () => {
      if (!await A.fraga('Skapa ett rättelseverifikat som tar bort den här bokföringen? Originalet ligger kvar.', 'Skapa rättelse')) return;
      const motrader = rader.map(x => ({ konto: x.konto, debet: Number(x.kredit), kredit: Number(x.debet), momsruta: x.momsruta }));
      const { data, error } = await A.db.rpc('bok_bokfor', {
        p_datum: A.idag(), p_text: `Rättelse av ${v.serie}${v.nummer}: ${v.text}`,
        p_rader: motrader, p_motpart: v.motpart || '', p_mall: 'rattelse', p_rattar: v.id
      });
      if (error) { A.toast(A.felText(error), true); return; }
      const ny = Array.isArray(data) ? data[0] : data;
      A.stangModal();
      A.toast(`Rättelse bokförd som ${ny.serie}${ny.nummer}`);
      A.ga('verifikat');
    };
  });
};

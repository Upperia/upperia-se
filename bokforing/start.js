/* Start: inloggning och uppstart */

(() => {
  const login = document.getElementById('login');
  const app = document.getElementById('app');
  let laget = 'in'; // 'in', 'ny' eller 'nytt' (nytt lösenord efter återställning)
  let aterstalld = false;

  document.querySelectorAll('[data-stang]').forEach(el => el.onclick = A.stangModal);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') A.stangModal(); });

  const visaFel = text => {
    const f = document.getElementById('login-fel');
    f.textContent = text; f.classList.remove('hidden');
  };

  document.getElementById('login-vaxla').onclick = () => {
    laget = laget === 'in' ? 'ny' : 'in';
    document.getElementById('login-knapp').textContent = laget === 'in' ? 'Logga in' : 'Skapa konto';
    document.getElementById('login-vaxla').textContent = laget === 'in'
      ? 'Skapa konto i stället' : 'Jag har redan ett konto';
    document.getElementById('login-losen').autocomplete = laget === 'in' ? 'current-password' : 'new-password';
    document.getElementById('login-fel').classList.add('hidden');
  };

  document.getElementById('login-glomt').onclick = async () => {
    const epost = document.getElementById('login-epost').value.trim();
    if (!epost) { visaFel('Skriv din e-postadress ovan först.'); return; }
    const { error } = await A.db.auth.resetPasswordForEmail(epost, { redirectTo: location.origin + location.pathname });
    visaFel(error ? A.felText(error) : 'Om adressen har ett konto har en återställningslänk skickats. Kolla din inkorg.');
  };

  const visaNyttLosen = () => {
    laget = 'nytt';
    login.classList.remove('hidden');
    app.classList.add('hidden');
    document.getElementById('login-epost').closest('label').classList.add('hidden');
    document.getElementById('login-epost').required = false;
    ['login-vaxla', 'login-glomt'].forEach(i => document.getElementById(i).classList.add('hidden'));
    document.getElementById('login-losen').autocomplete = 'new-password';
    document.getElementById('login-losen').value = '';
    document.getElementById('login-knapp').textContent = 'Spara nytt lösenord';
    visaFel('Välj ett nytt lösenord (minst 8 tecken).');
  };

  document.getElementById('login-form').onsubmit = async ev => {
    ev.preventDefault();
    if (laget === 'nytt') {
      const { error } = await A.db.auth.updateUser({ password: document.getElementById('login-losen').value });
      if (error) { visaFel(A.felText(error)); return; }
      location.href = location.pathname;
      return;
    }
    const knapp = document.getElementById('login-knapp');
    const epost = document.getElementById('login-epost').value.trim();
    const losen = document.getElementById('login-losen').value;
    knapp.disabled = true; knapp.textContent = 'Ett ögonblick…';
    try {
      if (laget === 'ny') {
        const { data, error } = await A.db.auth.signUp({ email: epost, password: losen });
        if (error) throw error;
        if (!data.session) {
          visaFel('Kontot är skapat. Bekräfta adressen via mejlet och logga sedan in.');
          knapp.disabled = false; knapp.textContent = 'Skapa konto';
          return;
        }
      } else {
        const { error } = await A.db.auth.signInWithPassword({ email: epost, password: losen });
        if (error) throw error;
      }
    } catch (e) {
      visaFel(A.felText(e));
      knapp.disabled = false;
      knapp.textContent = laget === 'in' ? 'Logga in' : 'Skapa konto';
    }
  };

  document.getElementById('logga-ut').onclick = async () => {
    await A.db.auth.signOut();
    location.reload();
  };

  const fyllArval = () => {
    const nu = new Date().getFullYear();
    const ar = [];
    for (let a = nu + 1; a >= nu - 3; a--) ar.push(a);
    const sel = document.getElementById('arval');
    sel.innerHTML = ar.map(a => `<option value="${a}" ${a === A.state.ar ? 'selected' : ''}>${a}</option>`).join('');
    sel.onchange = () => { A.state.ar = Number(sel.value); A.ga(A.state.vy); };
  };

  const starta = async (user) => {
    A.state.user = user;
    login.classList.add('hidden');
    app.classList.remove('hidden');
    A.laddar();
    try {
      await A.laddaGrund();
      if (A.state.foretag?.rakenskapsar) A.state.ar = new Date().getFullYear();
      fyllArval();
      await A.ga('oversikt');
    } catch (e) {
      document.getElementById('vy').innerHTML =
        `<div class="kort"><div class="fel">Kunde inte läsa in: ${A.esc(A.felText(e))}</div></div>`;
    }
  };

  A.db.auth.getSession().then(({ data }) => {
    if (aterstalld || /type=recovery/.test(location.hash)) return;
    if (data.session) starta(data.session.user);
    else login.classList.remove('hidden');
  });

  A.db.auth.onAuthStateChange((handelse, session) => {
    if (handelse === 'PASSWORD_RECOVERY') { aterstalld = true; visaNyttLosen(); return; }
    if (handelse === 'SIGNED_IN' && session && !A.state.user && !aterstalld && !/type=recovery/.test(location.hash)) starta(session.user);
    if (handelse === 'SIGNED_OUT') location.reload();
  });
})();

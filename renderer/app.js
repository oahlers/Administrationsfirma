'use strict';

// ─── Session state ────────────────────────────────────────────────────────────
let currentUser = null; // { role: 'admin'|'beboer', navn: string, id?: string }

function isAdmin() { return currentUser?.role === 'admin'; }
function isBeboer() { return currentUser?.role === 'beboer'; }

// ─── Login ────────────────────────────────────────────────────────────────────

async function initLogin() {
  const { isSetup } = await window.auth.checkSetup();
  if (!isSetup) {
    loginStep('setup');
  } else {
    loginStep('choose');
  }
}

window.loginStep = function(step) {
  document.getElementById('login-step-choose').style.display = step === 'choose' ? '' : 'none';
  document.getElementById('login-step-admin').style.display  = step === 'admin'  ? '' : 'none';
  document.getElementById('login-step-beboer').style.display = step === 'beboer' ? '' : 'none';
  document.getElementById('login-step-setup').style.display  = step === 'setup'  ? '' : 'none';

  const subtitles = {
    choose: 'Log ind for at fortsætte',
    admin:  'Administratorlogin',
    beboer: 'Beboerlogin',
    setup:  'Første opsætning',
  };
  document.getElementById('login-subtitle').textContent = subtitles[step] || '';

  if (step === 'admin') {
    setTimeout(() => document.getElementById('admin-pw')?.focus(), 50);
  }

  if (step === 'beboer') {
    loadBeboerSelect();
  }
};

async function loadBeboerSelect() {
  const beboere = await window.db.getAll('beboere');
  const aktive = beboere.filter(b => b.status === 'aktiv' || b.status === 'kommende');
  const sel = document.getElementById('beboer-select');
  sel.innerHTML = `<option value="">Vælg din bolig…</option>` +
    aktive.map(b => `<option value="${b.id}">${b.navn}${b.enhed ? ` — ${b.enhed}` : ''}</option>`).join('');
}

window.submitAdminLogin = async function() {
  const pw = document.getElementById('admin-pw').value;
  const ok = await window.auth.loginAdmin(pw);
  if (!ok) {
    document.getElementById('login-error').classList.remove('hidden');
    return;
  }
  document.getElementById('login-error').classList.add('hidden');
  document.getElementById('admin-pw').value = '';
  enterApp({ role: 'admin', navn: 'Administrator' });
};

window.submitBeboerLogin = async function() {
  const id = document.getElementById('beboer-select').value;
  const pin = document.getElementById('beboer-pin').value;
  if (!id) { alert('Vælg din bolig'); return; }
  const hasPin = await window.auth.hasBeboerPin(id);
  if (!hasPin) {
    document.getElementById('login-error-b').textContent = 'Ingen PIN oprettet for denne beboer. Kontakt administrator.';
    document.getElementById('login-error-b').classList.remove('hidden');
    return;
  }
  const ok = await window.auth.loginBeboer(id, pin);
  if (!ok) {
    document.getElementById('login-error-b').textContent = 'Forkert PIN-kode';
    document.getElementById('login-error-b').classList.remove('hidden');
    return;
  }
  document.getElementById('login-error-b').classList.add('hidden');
  document.getElementById('beboer-pin').value = '';
  const beboere = await window.db.getAll('beboere');
  const b = beboere.find(x => x.id === id);
  enterApp({ role: 'beboer', navn: b?.navn || 'Beboer', id });
};

window.submitSetup = async function() {
  const pw1 = document.getElementById('setup-pw1').value;
  const pw2 = document.getElementById('setup-pw2').value;
  const errEl = document.getElementById('setup-error');
  if (pw1.length < 4) { errEl.textContent = 'Adgangskoden skal være mindst 4 tegn'; errEl.classList.remove('hidden'); return; }
  if (pw1 !== pw2) { errEl.textContent = 'Adgangskoderne er ikke ens'; errEl.classList.remove('hidden'); return; }
  await window.auth.setup(pw1);
  errEl.classList.add('hidden');
  enterApp({ role: 'admin', navn: 'Administrator' });
};

function enterApp(user) {
  currentUser = user;
  document.getElementById('login-overlay').classList.add('hidden');

  // Rolle-baseret body-klasse
  document.body.classList.remove('role-admin', 'role-beboer');
  document.body.classList.add(`role-${user.role}`);

  // Vis bruger i sidebar
  const sidebarUser = document.getElementById('sidebar-user');
  const col = user.role === 'admin' ? '#4A6FA5' : '#2E7D52';
  const ini = user.navn.split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();
  sidebarUser.innerHTML = `
    <div class="sidebar-user-avatar" style="background:${col}">${ini}</div>
    <div class="sidebar-user-info">
      <div class="sidebar-user-name">${user.navn}</div>
      <div class="sidebar-user-role">${user.role === 'admin' ? 'Administrator' : 'Beboer'}</div>
    </div>
    <button class="sidebar-logout" onclick="logOut()" title="Log ud">⏻</button>
  `;

  // Vis skift-kode-knap for admin
  const footerAdmin = document.getElementById('sidebar-footer-admin');
  if (footerAdmin) footerAdmin.style.display = user.role === 'admin' ? '' : 'none';

  // Beboere ser kun Overblik, Dokumenter og Kommunikation
  if (user.role === 'beboer') {
    document.querySelectorAll('.nav-item').forEach(btn => {
      const p = btn.dataset.page;
      if (!['dashboard','dokumenter','kommunikation'].includes(p)) {
        btn.style.display = 'none';
      }
    });
  }

  renderDashboard();
  opdaterUlaestBadge();
}

window.logOut = function() {
  currentUser = null;
  document.body.classList.remove('role-admin','role-beboer');
  document.getElementById('login-overlay').classList.remove('hidden');
  document.getElementById('sidebar-user').innerHTML = '';
  document.querySelectorAll('.nav-item').forEach(btn => btn.style.display = '');
  loginStep('choose');
};

// ─── Utilities ───────────────────────────────────────────────────────────────

function toast(msg, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('da-DK', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatAmount(n) {
  if (n == null || n === '') return '—';
  return Number(n).toLocaleString('da-DK', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' kr.';
}

function confirm(msg) {
  return window.confirm(msg);
}

// ─── Modal ───────────────────────────────────────────────────────────────────

const modalOverlay = document.getElementById('modal-overlay');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');
const modalClose = document.getElementById('modal-close');

function openModal(title, html) {
  modalTitle.textContent = title;
  modalBody.innerHTML = html;
  modalOverlay.classList.remove('hidden');
}

function closeModal() {
  modalOverlay.classList.add('hidden');
  modalBody.innerHTML = '';
}

modalClose.addEventListener('click', closeModal);
modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) closeModal(); });

// ─── Navigation ──────────────────────────────────────────────────────────────

const navItems = document.querySelectorAll('.nav-item');
const pages = document.querySelectorAll('.page');

const pageRenderers = {
  dashboard: renderDashboard,
  beboere: renderBeboere,
  oekonomi: renderOekonomi,
  drift: renderDrift,
  generalforsamlinger: renderGeneralforsamlinger,
  kommunikation: renderKommunikation,
  dokumenter: renderDokumenter,
  indstillinger: renderIndstillinger,
};

navItems.forEach(btn => {
  btn.addEventListener('click', () => {
    const page = btn.dataset.page;
    navItems.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    pages.forEach(p => p.classList.remove('active'));
    document.getElementById(`page-${page}`).classList.add('active');
    if (pageRenderers[page]) pageRenderers[page]();
  });
});

// ─── DASHBOARD ───────────────────────────────────────────────────────────────

async function renderDashboard() {
  const el = document.getElementById('page-dashboard');

  const [beboere, transaktioner, opgaver, moeder] = await Promise.all([
    window.db.getAll('beboere'),
    window.db.getAll('transaktioner'),
    window.db.getAll('opgaver'),
    window.db.getAll('moeder'),
  ]);

  const aktiveBeboere = beboere.filter(b => b.status === 'aktiv');
  const ubetaltHusleje = transaktioner.filter(t => t.type === 'husleje' && t.status === 'ubetalt');
  const aabneOpgaver = opgaver.filter(o => o.status !== 'afsluttet');
  const kommendeMoeder = moeder.filter(m => new Date(m.dato) >= new Date()).sort((a,b) => new Date(a.dato)-new Date(b.dato));
  const totalHusleje = transaktioner.filter(t => t.type === 'husleje' && t.status === 'betalt').reduce((s,t) => s + Number(t.beloeb||0), 0);

  el.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Overblik</h1>
        <p>Velkommen – her er status på din ejendomsadministration</p>
      </div>
    </div>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Aktive beboere</div>
        <div class="stat-value">${aktiveBeboere.length}</div>
        <div class="stat-sub">${beboere.length} registreret i alt</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Ubetalt husleje</div>
        <div class="stat-value" style="color: ${ubetaltHusleje.length > 0 ? 'var(--danger)' : 'var(--success)'}">${ubetaltHusleje.length}</div>
        <div class="stat-sub">${ubetaltHusleje.length === 0 ? 'Alt betalt ✓' : 'Afventende opkrævninger'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Åbne opgaver</div>
        <div class="stat-value">${aabneOpgaver.length}</div>
        <div class="stat-sub">Drift & vedligehold</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Indkommet husleje</div>
        <div class="stat-value" style="font-size:20px">${formatAmount(totalHusleje)}</div>
        <div class="stat-sub">Betalte huslejer</div>
      </div>
    </div>

    ${ubetaltHusleje.length > 0 ? `
    <div class="section-title">⚠ Ubetalt husleje</div>
    <div class="card mb-16">
      <table>
        <thead><tr><th>Beboer</th><th>Periode</th><th>Beløb</th></tr></thead>
        <tbody>
          ${ubetaltHusleje.map(t => `
            <tr>
              <td>${t.beboerNavn || '—'}</td>
              <td>${t.periode || '—'}</td>
              <td class="text-danger fw-600">${formatAmount(t.beloeb)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>` : ''}

    <div class="two-col">
      <div>
        <div class="section-title">Kommende møder</div>
        <div class="card">
          ${kommendeMoeder.length === 0
            ? '<div class="empty-state"><p>Ingen kommende møder</p></div>'
            : `<table><thead><tr><th>Møde</th><th>Dato</th></tr></thead><tbody>
                ${kommendeMoeder.slice(0,5).map(m => `
                  <tr><td>${m.titel}</td><td>${formatDate(m.dato)}</td></tr>
                `).join('')}
               </tbody></table>`}
        </div>
      </div>
      <div>
        <div class="section-title">Prioriterede opgaver</div>
        <div class="card">
          ${aabneOpgaver.length === 0
            ? '<div class="empty-state"><p>Ingen åbne opgaver</p></div>'
            : `<table><thead><tr><th>Opgave</th><th>Prioritet</th></tr></thead><tbody>
                ${aabneOpgaver.sort((a,b)=>({hoj:0,middel:1,lav:2}[a.prioritet]||1)-({hoj:0,middel:1,lav:2}[b.prioritet]||1)).slice(0,5).map(o => `
                  <tr>
                    <td>${o.titel}</td>
                    <td><span class="priority-dot priority-${o.prioritet}"></span>${{hoj:'Høj',middel:'Middel',lav:'Lav'}[o.prioritet]||'—'}</td>
                  </tr>
                `).join('')}
               </tbody></table>`}
        </div>
      </div>
    </div>
  `;
}

// ─── BEBOERE ─────────────────────────────────────────────────────────────────

async function renderBeboere() {
  const el = document.getElementById('page-beboere');
  const beboere = await window.db.getAll('beboere');

  el.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Beboere</h1>
        <p>Registrering af lejere og beboere</p>
      </div>
      <button class="btn btn-primary" id="btn-add-beboer">+ Tilføj beboer</button>
    </div>
    <div class="card">
      <div class="card-header">
        <h2>Alle beboere (${beboere.length})</h2>
        <div class="card-toolbar">
          <input type="text" class="search-input" id="search-beboer" placeholder="Søg…" />
        </div>
      </div>
      <table id="beboer-table">
        <thead>
          <tr>
            <th>Navn</th>
            <th>Enhed / Lejemål</th>
            <th>Telefon</th>
            <th>Indflytning</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody id="beboer-tbody"></tbody>
      </table>
    </div>
  `;

  renderBeboerRows(beboere);

  document.getElementById('btn-add-beboer').addEventListener('click', () => openBeboerModal());
  document.getElementById('search-beboer').addEventListener('input', async (e) => {
    const all = await window.db.getAll('beboere');
    const q = e.target.value.toLowerCase();
    renderBeboerRows(all.filter(b => b.navn.toLowerCase().includes(q) || (b.enhed||'').toLowerCase().includes(q)));
  });
}

function renderBeboerRows(beboere) {
  const tbody = document.getElementById('beboer-tbody');
  if (!tbody) return;
  if (beboere.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state">
      <svg viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
      <p>Ingen beboere registreret endnu</p></div></td></tr>`;
    return;
  }
  tbody.innerHTML = beboere.map(b => `
    <tr>
      <td><strong>${b.navn}</strong><div class="text-muted" style="font-size:12px">${b.email||''}</div></td>
      <td>${b.enhed || '—'}</td>
      <td>${b.telefon || '—'}</td>
      <td>${formatDate(b.indflytning)}</td>
      <td><span class="badge ${b.status==='aktiv'?'badge-green':b.status==='udflyttet'?'badge-gray':'badge-yellow'}">${b.status==='aktiv'?'Aktiv':b.status==='udflyttet'?'Udflyttet':'Kommende'}</span></td>
      <td class="text-right">
        <button class="btn btn-secondary btn-sm admin-only" onclick="openSætPinModal('${b.id}','${b.navn.replace(/'/g,"\\'")}')">PIN</button>
        <button class="btn btn-secondary btn-sm admin-only" onclick="openBeboerModal('${b.id}')">Rediger</button>
        <button class="btn btn-danger btn-sm admin-only" onclick="deleteBeboer('${b.id}')">Slet</button>
      </td>
    </tr>
  `).join('');
}

async function openBeboerModal(id = null) {
  const b = id ? await window.db.getById('beboere', id) : null;
  openModal(id ? 'Rediger beboer' : 'Tilføj beboer', `
    <div class="form-row">
      <div class="form-group"><label>Fulde navn *</label><input id="f-navn" value="${b?.navn||''}" placeholder="Fx. Peter Hansen" /></div>
      <div class="form-group"><label>Enhed / Lejemål</label><input id="f-enhed" value="${b?.enhed||''}" placeholder="Fx. Apt. 2B" /></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>E-mail</label><input id="f-email" type="email" value="${b?.email||''}" /></div>
      <div class="form-group"><label>Telefon</label><input id="f-telefon" value="${b?.telefon||''}" /></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Indflytningsdato</label><input id="f-indflytning" type="date" value="${b?.indflytning||''}" /></div>
      <div class="form-group"><label>Udflytningsdato</label><input id="f-udflytning" type="date" value="${b?.udflytning||''}" /></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Månedlig husleje (kr.)</label><input id="f-husleje" type="number" value="${b?.husleje||''}" placeholder="0" /></div>
      <div class="form-group"><label>Status</label>
        <select id="f-status">
          <option value="aktiv" ${(b?.status||'aktiv')==='aktiv'?'selected':''}>Aktiv</option>
          <option value="kommende" ${b?.status==='kommende'?'selected':''}>Kommende</option>
          <option value="udflyttet" ${b?.status==='udflyttet'?'selected':''}>Udflyttet</option>
        </select>
      </div>
    </div>
    <div class="form-group"><label>Noter</label><textarea id="f-noter" placeholder="Eventuelle noter...">${b?.noter||''}</textarea></div>
    <div class="form-actions">
      <button class="btn btn-secondary" onclick="closeModal()">Annuller</button>
      <button class="btn btn-primary" onclick="saveBeboer('${id||''}')">Gem</button>
    </div>
  `);
}

window.openBeboerModal = openBeboerModal;

window.saveBeboer = async function(id) {
  const navn = document.getElementById('f-navn').value.trim();
  if (!navn) { alert('Navn er påkrævet'); return; }
  const data = {
    navn,
    enhed: document.getElementById('f-enhed').value.trim(),
    email: document.getElementById('f-email').value.trim(),
    telefon: document.getElementById('f-telefon').value.trim(),
    indflytning: document.getElementById('f-indflytning').value,
    udflytning: document.getElementById('f-udflytning').value,
    husleje: document.getElementById('f-husleje').value,
    status: document.getElementById('f-status').value,
    noter: document.getElementById('f-noter').value.trim(),
  };
  if (id) {
    await window.db.update('beboere', id, data);
    toast('Beboer opdateret');
  } else {
    await window.db.add('beboere', data);
    toast('Beboer tilføjet');
  }
  closeModal();
  renderBeboere();
};

window.deleteBeboer = async function(id) {
  if (!confirm('Slet denne beboer?')) return;
  await window.db.delete('beboere', id);
  toast('Beboer slettet', 'error');
  renderBeboere();
};

// ─── ØKONOMI ─────────────────────────────────────────────────────────────────

async function renderOekonomi() {
  const el = document.getElementById('page-oekonomi');

  el.innerHTML = `
    <div class="page-header">
      <div><h1>Økonomi</h1><p>Huslejeindtægter, udgifter og regnskab</p></div>
    </div>
    <div class="tab-bar">
      <button class="tab-btn active" data-tab="husleje">Husleje</button>
      <button class="tab-btn" data-tab="udgifter">Udgifter</button>
      <button class="tab-btn" data-tab="oversigt">Oversigt</button>
    </div>
    <div id="tab-husleje" class="tab-panel active"></div>
    <div id="tab-udgifter" class="tab-panel"></div>
    <div id="tab-oversigt" class="tab-panel"></div>
  `;

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
      if (btn.dataset.tab === 'husleje') renderHuslejeTab();
      if (btn.dataset.tab === 'udgifter') renderUdgifterTab();
      if (btn.dataset.tab === 'oversigt') renderOekonomiOversigt();
    });
  });

  renderHuslejeTab();
}

async function renderHuslejeTab() {
  const el = document.getElementById('tab-husleje');
  const transaktioner = await window.db.getAll('transaktioner');
  const huslejer = transaktioner.filter(t => t.type === 'husleje');

  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h2>Huslejebetalinger</h2>
        <div class="card-toolbar">
          <button class="btn btn-primary btn-sm" onclick="openHuslejeModal()">+ Ny opkrævning</button>
        </div>
      </div>
      <table>
        <thead><tr><th>Beboer</th><th>Periode</th><th>Beløb</th><th>Forfaldsdato</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${huslejer.length === 0 ? `<tr><td colspan="6"><div class="empty-state"><p>Ingen huslejeregistreringer</p></div></td></tr>` :
            huslejer.sort((a,b) => (b.createdAt||'').localeCompare(a.createdAt||'')).map(t => `
              <tr>
                <td>${t.beboerNavn||'—'}</td>
                <td>${t.periode||'—'}</td>
                <td class="fw-600">${formatAmount(t.beloeb)}</td>
                <td>${formatDate(t.forfaldsdato)}</td>
                <td>
                  <span class="badge ${t.status==='betalt'?'badge-green':'badge-red'}">
                    ${t.status==='betalt'?'Betalt':'Ubetalt'}
                  </span>
                </td>
                <td class="text-right">
                  ${t.status==='ubetalt' ? `<button class="btn btn-success btn-sm" onclick="markerBetalt('${t.id}')">Marker betalt</button>` : ''}
                  <button class="btn btn-danger btn-sm" onclick="deleteTransaktion('${t.id}')">Slet</button>
                </td>
              </tr>
            `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

window.openHuslejeModal = async function() {
  const beboere = await window.db.getAll('beboere');
  const aktiveBeboere = beboere.filter(b => b.status === 'aktiv');
  openModal('Ny huslejeopkrævning', `
    <div class="form-group"><label>Beboer *</label>
      <select id="f-beboer-id">
        <option value="">Vælg beboer...</option>
        ${aktiveBeboere.map(b => `<option value="${b.id}" data-husleje="${b.husleje||0}">${b.navn} – ${b.enhed||'?'}</option>`).join('')}
      </select>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Periode</label><input id="f-periode" placeholder="Fx. Januar 2025" /></div>
      <div class="form-group"><label>Beløb (kr.) *</label><input id="f-beloeb" type="number" placeholder="0" /></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Forfaldsdato</label><input id="f-forfald" type="date" /></div>
      <div class="form-group"><label>Status</label>
        <select id="f-hstatus">
          <option value="ubetalt">Ubetalt</option>
          <option value="betalt">Betalt</option>
        </select>
      </div>
    </div>
    <div class="form-actions">
      <button class="btn btn-secondary" onclick="closeModal()">Annuller</button>
      <button class="btn btn-primary" onclick="saveHusleje()">Gem</button>
    </div>
  `);

  document.getElementById('f-beboer-id').addEventListener('change', (e) => {
    const opt = e.target.options[e.target.selectedIndex];
    const h = opt.dataset.husleje;
    if (h) document.getElementById('f-beloeb').value = h;
  });
};

window.saveHusleje = async function() {
  const beboerEl = document.getElementById('f-beboer-id');
  const beboerId = beboerEl.value;
  const beboerNavn = beboerEl.options[beboerEl.selectedIndex]?.text?.split('–')[0]?.trim() || '';
  const beloeb = document.getElementById('f-beloeb').value;
  if (!beboerId || !beloeb) { alert('Vælg beboer og angiv beløb'); return; }
  await window.db.add('transaktioner', {
    type: 'husleje',
    beboerId, beboerNavn,
    periode: document.getElementById('f-periode').value,
    beloeb: Number(beloeb),
    forfaldsdato: document.getElementById('f-forfald').value,
    status: document.getElementById('f-hstatus').value,
  });
  toast('Husleje registreret');
  closeModal();
  renderHuslejeTab();
};

window.markerBetalt = async function(id) {
  await window.db.update('transaktioner', id, { status: 'betalt', betalingsdato: new Date().toISOString().split('T')[0] });
  toast('Markeret som betalt');
  renderHuslejeTab();
};

window.deleteTransaktion = async function(id) {
  if (!confirm('Slet denne post?')) return;
  await window.db.delete('transaktioner', id);
  toast('Slettet', 'error');
  renderHuslejeTab();
};

async function renderUdgifterTab() {
  const el = document.getElementById('tab-udgifter');
  const transaktioner = await window.db.getAll('transaktioner');
  const udgifter = transaktioner.filter(t => t.type === 'udgift');

  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h2>Udgifter</h2>
        <div class="card-toolbar">
          <button class="btn btn-primary btn-sm" onclick="openUdgiftModal()">+ Tilføj udgift</button>
        </div>
      </div>
      <table>
        <thead><tr><th>Beskrivelse</th><th>Kategori</th><th>Beløb</th><th>Dato</th><th></th></tr></thead>
        <tbody>
          ${udgifter.length === 0 ? `<tr><td colspan="5"><div class="empty-state"><p>Ingen udgifter registreret</p></div></td></tr>` :
            udgifter.sort((a,b) => (b.dato||'').localeCompare(a.dato||'')).map(u => `
              <tr>
                <td>${u.beskrivelse||'—'}</td>
                <td><span class="badge badge-gray">${u.kategori||'Andet'}</span></td>
                <td class="text-danger fw-600">–${formatAmount(u.beloeb)}</td>
                <td>${formatDate(u.dato)}</td>
                <td class="text-right">
                  <button class="btn btn-danger btn-sm" onclick="deleteUdgift('${u.id}')">Slet</button>
                </td>
              </tr>
            `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

window.openUdgiftModal = function() {
  openModal('Tilføj udgift', `
    <div class="form-group"><label>Beskrivelse *</label><input id="f-besk" placeholder="Fx. Vicevært service" /></div>
    <div class="form-row">
      <div class="form-group"><label>Beløb (kr.) *</label><input id="f-ubeloeb" type="number" placeholder="0" /></div>
      <div class="form-group"><label>Dato</label><input id="f-udato" type="date" value="${new Date().toISOString().split('T')[0]}" /></div>
    </div>
    <div class="form-group"><label>Kategori</label>
      <select id="f-kat">
        <option>Vicevært</option>
        <option>Håndværker</option>
        <option>Forsyning</option>
        <option>Forsikring</option>
        <option>Renovation</option>
        <option>Administration</option>
        <option>Andet</option>
      </select>
    </div>
    <div class="form-group"><label>Noter</label><textarea id="f-unot" placeholder="Valgfrit..."></textarea></div>
    <div class="form-actions">
      <button class="btn btn-secondary" onclick="closeModal()">Annuller</button>
      <button class="btn btn-primary" onclick="saveUdgift()">Gem</button>
    </div>
  `);
};

window.saveUdgift = async function() {
  const besk = document.getElementById('f-besk').value.trim();
  const beloeb = document.getElementById('f-ubeloeb').value;
  if (!besk || !beloeb) { alert('Beskrivelse og beløb er påkrævet'); return; }
  await window.db.add('transaktioner', {
    type: 'udgift',
    beskrivelse: besk,
    beloeb: Number(beloeb),
    dato: document.getElementById('f-udato').value,
    kategori: document.getElementById('f-kat').value,
    noter: document.getElementById('f-unot').value.trim(),
  });
  toast('Udgift gemt');
  closeModal();
  renderUdgifterTab();
};

window.deleteUdgift = async function(id) {
  if (!confirm('Slet denne udgift?')) return;
  await window.db.delete('transaktioner', id);
  toast('Slettet', 'error');
  renderUdgifterTab();
};

async function renderOekonomiOversigt() {
  const el = document.getElementById('tab-oversigt');
  const transaktioner = await window.db.getAll('transaktioner');

  const huslejerBetalt = transaktioner.filter(t => t.type === 'husleje' && t.status === 'betalt').reduce((s,t) => s+Number(t.beloeb||0), 0);
  const huslejerUbetalt = transaktioner.filter(t => t.type === 'husleje' && t.status === 'ubetalt').reduce((s,t) => s+Number(t.beloeb||0), 0);
  const udgifterTotal = transaktioner.filter(t => t.type === 'udgift').reduce((s,t) => s+Number(t.beloeb||0), 0);
  const netto = huslejerBetalt - udgifterTotal;

  // Udgifter pr. kategori
  const katMap = {};
  transaktioner.filter(t => t.type === 'udgift').forEach(t => {
    katMap[t.kategori||'Andet'] = (katMap[t.kategori||'Andet']||0) + Number(t.beloeb||0);
  });

  el.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Huslejeindtægter</div>
        <div class="stat-value text-success" style="font-size:22px">${formatAmount(huslejerBetalt)}</div>
        <div class="stat-sub">Ubetalt: ${formatAmount(huslejerUbetalt)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Samlede udgifter</div>
        <div class="stat-value text-danger" style="font-size:22px">${formatAmount(udgifterTotal)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Nettoresultat</div>
        <div class="stat-value" style="font-size:22px; color:${netto>=0?'var(--success)':'var(--danger)'}">${formatAmount(netto)}</div>
      </div>
    </div>

    ${Object.keys(katMap).length > 0 ? `
    <div class="card">
      <div class="card-header"><h2>Udgifter pr. kategori</h2></div>
      <table>
        <thead><tr><th>Kategori</th><th class="text-right">Beløb</th></tr></thead>
        <tbody>
          ${Object.entries(katMap).sort((a,b)=>b[1]-a[1]).map(([kat,sum]) => `
            <tr>
              <td><span class="badge badge-gray">${kat}</span></td>
              <td class="text-right fw-600">${formatAmount(sum)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>` : ''}
  `;
}

// ─── DRIFT & VEDLIGEHOLD ──────────────────────────────────────────────────────

async function renderDrift() {
  const el = document.getElementById('page-drift');
  const opgaver = await window.db.getAll('opgaver');

  const aktive = opgaver.filter(o => o.status !== 'afsluttet');
  const afsluttede = opgaver.filter(o => o.status === 'afsluttet');

  el.innerHTML = `
    <div class="page-header">
      <div><h1>Drift & Vedligehold</h1><p>Opgaver, håndværkere og renoveringsprojekter</p></div>
      <button class="btn btn-primary" onclick="openOpgaveModal()">+ Ny opgave</button>
    </div>
    <div class="card">
      <div class="card-header">
        <h2>Aktive opgaver (${aktive.length})</h2>
        <div class="card-toolbar">
          <select id="filter-prioritet" class="search-input" style="width:140px">
            <option value="">Alle prioriteter</option>
            <option value="hoj">Høj</option>
            <option value="middel">Middel</option>
            <option value="lav">Lav</option>
          </select>
        </div>
      </div>
      <table>
        <thead><tr><th>Opgave</th><th>Lokation</th><th>Ansvarlig</th><th>Prioritet</th><th>Status</th><th></th></tr></thead>
        <tbody id="opgave-tbody"></tbody>
      </table>
    </div>
    ${afsluttede.length > 0 ? `
    <div class="section-title" style="margin-top:24px">Afsluttede opgaver (${afsluttede.length})</div>
    <div class="card">
      <table>
        <thead><tr><th>Opgave</th><th>Afsluttet</th><th></th></tr></thead>
        <tbody>
          ${afsluttede.map(o => `
            <tr>
              <td>${o.titel}</td>
              <td>${formatDate(o.updatedAt)}</td>
              <td class="text-right"><button class="btn btn-danger btn-sm" onclick="deleteOpgave('${o.id}')">Slet</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>` : ''}
  `;

  renderOpgaveRows(aktive);

  document.getElementById('filter-prioritet').addEventListener('change', async (e) => {
    const all = await window.db.getAll('opgaver');
    let aktive = all.filter(o => o.status !== 'afsluttet');
    if (e.target.value) aktive = aktive.filter(o => o.prioritet === e.target.value);
    renderOpgaveRows(aktive);
  });
}

function renderOpgaveRows(opgaver) {
  const tbody = document.getElementById('opgave-tbody');
  if (!tbody) return;
  if (opgaver.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><p>Ingen aktive opgaver</p></div></td></tr>`;
    return;
  }
  const prioritetSort = { hoj: 0, middel: 1, lav: 2 };
  tbody.innerHTML = opgaver
    .sort((a,b) => (prioritetSort[a.prioritet]||1) - (prioritetSort[b.prioritet]||1))
    .map(o => `
      <tr>
        <td><strong>${o.titel}</strong>${o.beskrivelse?`<div class="text-muted" style="font-size:12px">${o.beskrivelse}</div>`:''}</td>
        <td>${o.lokation||'—'}</td>
        <td>${o.ansvarlig||'—'}</td>
        <td><span class="priority-dot priority-${o.prioritet}"></span>${{hoj:'Høj',middel:'Middel',lav:'Lav'}[o.prioritet]||'—'}</td>
        <td>
          <span class="badge ${o.status==='igangvaerende'?'badge-yellow':o.status==='afventer'?'badge-blue':'badge-gray'}">
            ${{ny:'Ny',igangvaerende:'Igangværende',afventer:'Afventer',afsluttet:'Afsluttet'}[o.status]||o.status}
          </span>
        </td>
        <td class="text-right">
          <button class="btn btn-secondary btn-sm" onclick="openOpgaveModal('${o.id}')">Rediger</button>
          <button class="btn btn-success btn-sm" onclick="afslutOpgave('${o.id}')">Afslut</button>
          <button class="btn btn-danger btn-sm" onclick="deleteOpgave('${o.id}')">Slet</button>
        </td>
      </tr>
    `).join('');
}

window.openOpgaveModal = async function(id = null) {
  const o = id ? await window.db.getById('opgaver', id) : null;
  openModal(id ? 'Rediger opgave' : 'Ny opgave', `
    <div class="form-group"><label>Titel *</label><input id="f-titel" value="${o?.titel||''}" placeholder="Fx. Skift vandhane i 3B" /></div>
    <div class="form-group"><label>Beskrivelse</label><textarea id="f-besk" placeholder="Detaljeret beskrivelse...">${o?.beskrivelse||''}</textarea></div>
    <div class="form-row">
      <div class="form-group"><label>Lokation</label><input id="f-lok" value="${o?.lokation||''}" placeholder="Fx. Apt. 3B, kælder..." /></div>
      <div class="form-group"><label>Ansvarlig / Håndværker</label><input id="f-ansv" value="${o?.ansvarlig||''}" placeholder="Navn eller firma" /></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Prioritet</label>
        <select id="f-prio">
          <option value="hoj" ${(o?.prioritet||'middel')==='hoj'?'selected':''}>Høj</option>
          <option value="middel" ${(o?.prioritet||'middel')==='middel'?'selected':''}>Middel</option>
          <option value="lav" ${o?.prioritet==='lav'?'selected':''}>Lav</option>
        </select>
      </div>
      <div class="form-group"><label>Status</label>
        <select id="f-ostatus">
          <option value="ny" ${(o?.status||'ny')==='ny'?'selected':''}>Ny</option>
          <option value="igangvaerende" ${o?.status==='igangvaerende'?'selected':''}>Igangværende</option>
          <option value="afventer" ${o?.status==='afventer'?'selected':''}>Afventer</option>
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Estimeret omkostning (kr.)</label><input id="f-omk" type="number" value="${o?.omkostning||''}" placeholder="0" /></div>
      <div class="form-group"><label>Frist</label><input id="f-frist" type="date" value="${o?.frist||''}" /></div>
    </div>
    <div class="form-actions">
      <button class="btn btn-secondary" onclick="closeModal()">Annuller</button>
      <button class="btn btn-primary" onclick="saveOpgave('${id||''}')">Gem</button>
    </div>
  `);
};

window.saveOpgave = async function(id) {
  const titel = document.getElementById('f-titel').value.trim();
  if (!titel) { alert('Titel er påkrævet'); return; }
  const data = {
    titel,
    beskrivelse: document.getElementById('f-besk').value.trim(),
    lokation: document.getElementById('f-lok').value.trim(),
    ansvarlig: document.getElementById('f-ansv').value.trim(),
    prioritet: document.getElementById('f-prio').value,
    status: document.getElementById('f-ostatus').value,
    omkostning: document.getElementById('f-omk').value,
    frist: document.getElementById('f-frist').value,
  };
  if (id) { await window.db.update('opgaver', id, data); toast('Opgave opdateret'); }
  else { await window.db.add('opgaver', data); toast('Opgave oprettet'); }
  closeModal();
  renderDrift();
};

window.afslutOpgave = async function(id) {
  await window.db.update('opgaver', id, { status: 'afsluttet' });
  toast('Opgave afsluttet');
  renderDrift();
};

window.deleteOpgave = async function(id) {
  if (!confirm('Slet denne opgave?')) return;
  await window.db.delete('opgaver', id);
  toast('Slettet', 'error');
  renderDrift();
};

// ─── GENERALFORSAMLINGER ─────────────────────────────────────────────────────

async function renderGeneralforsamlinger() {
  const el = document.getElementById('page-generalforsamlinger');
  const moeder = await window.db.getAll('moeder');

  const nu = new Date();
  const kommende = moeder.filter(m => new Date(m.dato) >= nu).sort((a,b) => new Date(a.dato)-new Date(b.dato));
  const afholdte = moeder.filter(m => new Date(m.dato) < nu).sort((a,b) => new Date(b.dato)-new Date(a.dato));

  el.innerHTML = `
    <div class="page-header">
      <div><h1>Generalforsamlinger</h1><p>Møder, dagsordener og referater</p></div>
      <button class="btn btn-primary" onclick="openMoedeModal()">+ Planlæg møde</button>
    </div>

    ${kommende.length > 0 ? `
    <div class="section-title">Kommende møder</div>
    <div class="card mb-16">
      <table>
        <thead><tr><th>Titel</th><th>Dato</th><th>Lokation</th><th>Type</th><th></th></tr></thead>
        <tbody>
          ${kommende.map(m => `
            <tr>
              <td><strong>${m.titel}</strong></td>
              <td>${formatDate(m.dato)}</td>
              <td>${m.lokation||'—'}</td>
              <td><span class="badge badge-blue">${m.type||'Generalforsamling'}</span></td>
              <td class="text-right">
                <button class="btn btn-secondary btn-sm" onclick="openMoedeDetalje('${m.id}')">Vis</button>
                <button class="btn btn-secondary btn-sm" onclick="openMoedeModal('${m.id}')">Rediger</button>
                <button class="btn btn-danger btn-sm" onclick="deleteMoede('${m.id}')">Slet</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>` : ''}

    <div class="section-title">Afholdte møder (${afholdte.length})</div>
    <div class="card">
      ${afholdte.length === 0
        ? '<div class="empty-state"><p>Ingen møder registreret endnu</p></div>'
        : `<table>
            <thead><tr><th>Titel</th><th>Dato</th><th>Deltagere</th><th>Referat</th><th></th></tr></thead>
            <tbody>
              ${afholdte.map(m => `
                <tr>
                  <td><strong>${m.titel}</strong></td>
                  <td>${formatDate(m.dato)}</td>
                  <td>${m.deltagere||'—'}</td>
                  <td><span class="badge ${m.referat?'badge-green':'badge-gray'}">${m.referat?'Skrevet':'Mangler'}</span></td>
                  <td class="text-right">
                    <button class="btn btn-secondary btn-sm" onclick="openMoedeDetalje('${m.id}')">Vis</button>
                    <button class="btn btn-secondary btn-sm" onclick="openMoedeModal('${m.id}')">Rediger</button>
                    <button class="btn btn-danger btn-sm" onclick="deleteMoede('${m.id}')">Slet</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>`}
    </div>
  `;
}

window.openMoedeModal = async function(id = null) {
  const m = id ? await window.db.getById('moeder', id) : null;
  openModal(id ? 'Rediger møde' : 'Planlæg møde', `
    <div class="form-group"><label>Titel *</label><input id="f-mtitel" value="${m?.titel||''}" placeholder="Fx. Ordinær generalforsamling 2025" /></div>
    <div class="form-row">
      <div class="form-group"><label>Type</label>
        <select id="f-mtype">
          <option value="Generalforsamling" ${(m?.type||'Generalforsamling')==='Generalforsamling'?'selected':''}>Generalforsamling</option>
          <option value="Bestyrelsesmøde" ${m?.type==='Bestyrelsesmøde'?'selected':''}>Bestyrelsesmøde</option>
          <option value="Informationsmøde" ${m?.type==='Informationsmøde'?'selected':''}>Informationsmøde</option>
          <option value="Andet" ${m?.type==='Andet'?'selected':''}>Andet</option>
        </select>
      </div>
      <div class="form-group"><label>Dato *</label><input id="f-mdato" type="date" value="${m?.dato||''}" /></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Tidspunkt</label><input id="f-mtid" value="${m?.tidspunkt||''}" placeholder="Fx. 19:00" /></div>
      <div class="form-group"><label>Lokation</label><input id="f-mlok" value="${m?.lokation||''}" placeholder="Fx. Fællesrummet" /></div>
    </div>
    <div class="form-group"><label>Antal deltagere</label><input id="f-mdelt" type="number" value="${m?.deltagere||''}" placeholder="0" /></div>
    <div class="form-group"><label>Dagsorden</label><textarea id="f-mdag" rows="4" placeholder="1. Valg af dirigent&#10;2. Bestyrelsens beretning&#10;3. ...">${m?.dagsorden||''}</textarea></div>
    <div class="form-group"><label>Referat</label><textarea id="f-mref" rows="4" placeholder="Skriv referatet her...">${m?.referat||''}</textarea></div>
    <div class="form-actions">
      <button class="btn btn-secondary" onclick="closeModal()">Annuller</button>
      <button class="btn btn-primary" onclick="saveMoede('${id||''}')">Gem</button>
    </div>
  `);
};

window.saveMoede = async function(id) {
  const titel = document.getElementById('f-mtitel').value.trim();
  const dato = document.getElementById('f-mdato').value;
  if (!titel || !dato) { alert('Titel og dato er påkrævet'); return; }
  const data = {
    titel,
    type: document.getElementById('f-mtype').value,
    dato,
    tidspunkt: document.getElementById('f-mtid').value,
    lokation: document.getElementById('f-mlok').value.trim(),
    deltagere: document.getElementById('f-mdelt').value,
    dagsorden: document.getElementById('f-mdag').value.trim(),
    referat: document.getElementById('f-mref').value.trim(),
  };
  if (id) { await window.db.update('moeder', id, data); toast('Møde opdateret'); }
  else { await window.db.add('moeder', data); toast('Møde gemt'); }
  closeModal();
  renderGeneralforsamlinger();
};

window.openMoedeDetalje = async function(id) {
  const m = await window.db.getById('moeder', id);
  if (!m) return;
  openModal(m.titel, `
    <div style="display:grid;gap:14px">
      <div><strong>Type:</strong> ${m.type||'—'} &nbsp;|&nbsp; <strong>Dato:</strong> ${formatDate(m.dato)} ${m.tidspunkt?`kl. ${m.tidspunkt}`:''}</div>
      ${m.lokation ? `<div><strong>Lokation:</strong> ${m.lokation}</div>` : ''}
      ${m.deltagere ? `<div><strong>Antal deltagere:</strong> ${m.deltagere}</div>` : ''}
      ${m.dagsorden ? `
        <div>
          <div style="font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.3px;color:var(--text-secondary);margin-bottom:6px">Dagsorden</div>
          <div style="background:var(--surface-2);padding:14px;border-radius:var(--radius-sm);white-space:pre-line;font-size:13.5px">${m.dagsorden}</div>
        </div>` : ''}
      ${m.referat ? `
        <div>
          <div style="font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.3px;color:var(--text-secondary);margin-bottom:6px">Referat</div>
          <div style="background:var(--surface-2);padding:14px;border-radius:var(--radius-sm);white-space:pre-line;font-size:13.5px">${m.referat}</div>
        </div>` : '<div class="badge badge-yellow">Referat ikke skrevet endnu</div>'}
    </div>
    <div class="form-actions">
      <button class="btn btn-secondary" onclick="closeModal()">Luk</button>
      <button class="btn btn-primary" onclick="closeModal();openMoedeModal('${id}')">Rediger</button>
    </div>
  `);
};

window.deleteMoede = async function(id) {
  if (!confirm('Slet dette møde?')) return;
  await window.db.delete('moeder', id);
  toast('Møde slettet', 'error');
  renderGeneralforsamlinger();
};

// ─── KOMMUNIKATION ───────────────────────────────────────────────────────────

// Farvepalette til avatar-baggrunde
const AVATAR_COLORS = ['#4A6FA5','#2E7D52','#B45309','#7C3AED','#0891B2','#BE185D','#065F46','#9333EA'];
function avatarColor(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = str.charCodeAt(i) + ((h << 5) - h);
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
}
function initials(navn) {
  return (navn||'?').split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();
}

async function renderKommunikation() {
  const el = document.getElementById('page-kommunikation');

  el.innerHTML = `
    <div class="page-header">
      <div><h1>Kommunikation</h1><p>Beskeder, opslag, henvendelser og grupper</p></div>
      <button class="btn btn-primary" onclick="openNyBeskedModal()">✉ Ny besked</button>
    </div>
    <div class="tab-bar">
      <button class="tab-btn active" data-ktab="historik">Historik</button>
      <button class="tab-btn" data-ktab="henvendelser">Henvendelser</button>
      <button class="tab-btn" data-ktab="opslag">Opslag</button>
      <button class="tab-btn" data-ktab="grupper">Grupper</button>
    </div>
    <div id="ktab-historik" class="tab-panel active"></div>
    <div id="ktab-henvendelser" class="tab-panel"></div>
    <div id="ktab-opslag" class="tab-panel"></div>
    <div id="ktab-grupper" class="tab-panel"></div>
  `;

  document.querySelectorAll('[data-ktab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-ktab]').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('[data-ktab]').forEach(b => {
        document.getElementById(`ktab-${b.dataset.ktab}`)?.classList.remove('active');
      });
      btn.classList.add('active');
      document.getElementById(`ktab-${btn.dataset.ktab}`).classList.add('active');
      if (btn.dataset.ktab === 'historik') renderHistorik();
      if (btn.dataset.ktab === 'henvendelser') renderHenvendelser();
      if (btn.dataset.ktab === 'opslag') renderOpslag();
      if (btn.dataset.ktab === 'grupper') renderGrupper();
    });
  });

  renderHistorik();
  opdaterUlaestBadge();
}

async function opdaterUlaestBadge() {
  const beskeder = await window.db.getAll('beskeder');
  const ulæst = beskeder.filter(b => b.type === 'indgående' && b.status === 'ulæst').length;
  const badge = document.getElementById('badge-ulæst');
  if (!badge) return;
  if (ulæst > 0) {
    badge.textContent = ulæst;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }
}

// ── Historik ──────────────────────────────────────────────────────────────────

async function renderHistorik() {
  const el = document.getElementById('ktab-historik');
  const beskeder = await window.db.getAll('beskeder');
  const sorted = [...beskeder].sort((a,b) => (b.createdAt||'').localeCompare(a.createdAt||''));

  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h2>Alle beskeder (${beskeder.length})</h2>
        <div class="card-toolbar">
          <select id="filter-type" class="search-input" style="width:150px">
            <option value="">Alle typer</option>
            <option value="udgående">Udgående</option>
            <option value="indgående">Indgående</option>
          </select>
          <input type="text" class="search-input" id="search-besked" placeholder="Søg…" />
        </div>
      </div>
      <div class="msg-list" id="msg-list">
        ${sorted.length === 0
          ? `<div class="empty-state"><p>Ingen beskeder endnu</p></div>`
          : sorted.map(b => msgRowHTML(b)).join('')}
      </div>
    </div>
  `;

  document.getElementById('search-besked')?.addEventListener('input', async (e) => {
    filterBeskeder();
  });
  document.getElementById('filter-type')?.addEventListener('change', async () => {
    filterBeskeder();
  });
}

async function filterBeskeder() {
  const q = document.getElementById('search-besked')?.value.toLowerCase() || '';
  const type = document.getElementById('filter-type')?.value || '';
  const alle = await window.db.getAll('beskeder');
  let filtered = alle;
  if (type) filtered = filtered.filter(b => b.type === type);
  if (q) filtered = filtered.filter(b =>
    (b.emne||'').toLowerCase().includes(q) ||
    (b.modtager||'').toLowerCase().includes(q) ||
    (b.afsender||'').toLowerCase().includes(q) ||
    (b.indhold||'').toLowerCase().includes(q)
  );
  filtered.sort((a,b) => (b.createdAt||'').localeCompare(a.createdAt||''));
  const list = document.getElementById('msg-list');
  if (list) list.innerHTML = filtered.length === 0
    ? `<div class="empty-state"><p>Ingen resultater</p></div>`
    : filtered.map(b => msgRowHTML(b)).join('');
}

function msgRowHTML(b) {
  const navn = b.type === 'udgående' ? (b.modtager||'Alle') : (b.afsender||'Beboer');
  const col = avatarColor(navn);
  return `
    <div class="msg-row ${b.status==='ulæst'?'ulæst':''}" onclick="visBesked('${b.id}')">
      <div class="msg-avatar" style="background:${col}">${initials(navn)}</div>
      <div class="msg-content">
        <div class="msg-header">
          <span class="msg-fra">${navn}</span>
          <span class="msg-dato">${formatDate(b.createdAt)}</span>
        </div>
        <div class="msg-emne">${b.emne||'(Ingen emne)'}</div>
        <div class="msg-preview">${(b.indhold||'').substring(0,90)}${(b.indhold||'').length>90?'…':''}</div>
      </div>
      <span class="badge ${b.type==='udgående'?'badge-blue':'badge-green'}" style="margin-left:8px;white-space:nowrap">
        ${b.type==='udgående'?'↑ Sendt':'↓ Modtaget'}
      </span>
    </div>
  `;
}

window.visBesked = async function(id) {
  const b = await window.db.getById('beskeder', id);
  if (!b) return;
  // Marker som læst
  if (b.status === 'ulæst') {
    await window.db.update('beskeder', id, { status: 'læst' });
    opdaterUlaestBadge();
  }
  openModal(b.emne || '(Ingen emne)', `
    <div style="display:grid;gap:12px">
      <div style="display:flex;gap:20px;font-size:13px">
        <div><span style="color:var(--text-muted)">Type:</span> <span class="badge ${b.type==='udgående'?'badge-blue':'badge-green'}">${b.type==='udgående'?'↑ Udgående':'↓ Indgående'}</span></div>
        <div><span style="color:var(--text-muted)">${b.type==='udgående'?'Til:':'Fra:'}</span> <strong>${b.type==='udgående'?(b.modtager||'—'):(b.afsender||'—')}</strong></div>
        <div><span style="color:var(--text-muted)">Dato:</span> ${formatDate(b.createdAt)}</div>
      </div>
      <div style="background:var(--surface-2);padding:16px;border-radius:var(--radius-sm);white-space:pre-line;font-size:13.5px;line-height:1.7">${b.indhold||'(Tomt)'}</div>
      ${b.gruppe ? `<div><span style="color:var(--text-muted);font-size:12px">Gruppe:</span> <span class="badge badge-blue">${b.gruppe}</span></div>` : ''}
    </div>
    <div class="form-actions">
      <button class="btn btn-danger" onclick="deleteBesked('${id}');closeModal()">Slet</button>
      <button class="btn btn-secondary" onclick="closeModal()">Luk</button>
      ${b.type==='indgående' ? `<button class="btn btn-primary" onclick="closeModal();openNyBeskedModal(null,'${(b.afsender||'').replace(/'/g,"\\'")}','Re: ${(b.emne||'').replace(/'/g,"\\'")}')">Svar</button>` : ''}
    </div>
  `);
};

window.deleteBesked = async function(id) {
  await window.db.delete('beskeder', id);
  toast('Besked slettet', 'error');
  renderHistorik();
  opdaterUlaestBadge();
};

// ── Ny besked modal ────────────────────────────────────────────────────────────

window.openNyBeskedModal = async function(gruppeId = null, forudEmail = '', forudEmne = '') {
  const [beboere, grupper] = await Promise.all([
    window.db.getAll('beboere'),
    window.db.getAll('grupper'),
  ]);
  const aktiveBeboere = beboere.filter(b => b.status === 'aktiv');

  openModal('Ny besked', `
    <div class="form-group"><label>Modtager *</label>
      <select id="f-modtype" onchange="opdaterModtagerFelt()">
        <option value="enkelt">Én beboer</option>
        <option value="gruppe" ${gruppeId?'selected':''}>Gruppe</option>
        <option value="alle">Alle beboere</option>
      </select>
    </div>
    <div id="modtager-enkelt-wrap" class="form-group">
      <label>Vælg beboer *</label>
      <select id="f-modtager-id">
        <option value="">Vælg…</option>
        ${aktiveBeboere.map(b => `<option value="${b.id}" data-email="${b.email||''}" data-navn="${b.navn}" ${forudEmail&&b.email===forudEmail?'selected':''}>${b.navn}${b.email?` — ${b.email}`:' (ingen e-mail)'}</option>`).join('')}
      </select>
    </div>
    <div id="modtager-gruppe-wrap" class="form-group" style="display:none">
      <label>Vælg gruppe *</label>
      <select id="f-gruppe-id">
        <option value="">Vælg…</option>
        ${grupper.map(g => `<option value="${g.id}" ${gruppeId===g.id?'selected':''}>${g.navn} (${(g.beboerIds||[]).length} medlemmer)</option>`).join('')}
      </select>
    </div>
    <div class="form-group"><label>Emne *</label><input id="f-emne" value="${forudEmne}" placeholder="Fx. Vigtig information om vandaflukning" /></div>
    <div class="form-group"><label>Besked *</label><textarea id="f-indhold" rows="6" placeholder="Skriv din besked her..."></textarea></div>
    <div style="background:var(--accent-light);border-radius:var(--radius-sm);padding:10px 14px;font-size:12.5px;color:var(--accent);margin-top:4px">
      ✉ Klik "Send" for at åbne din Mail-app med beskeden klar. Beskeden gemmes automatisk i historikken.
    </div>
    <div class="form-actions">
      <button class="btn btn-secondary" onclick="closeModal()">Annuller</button>
      <button class="btn btn-secondary" onclick="gemKladde()">Gem som kladde</button>
      <button class="btn btn-primary" onclick="sendBesked()">Send via Mail ↗</button>
    </div>
  `);

  if (gruppeId) {
    document.getElementById('f-modtype').value = 'gruppe';
    opdaterModtagerFelt();
    document.getElementById('f-gruppe-id').value = gruppeId;
  }
};

window.opdaterModtagerFelt = function() {
  const v = document.getElementById('f-modtype')?.value;
  document.getElementById('modtager-enkelt-wrap').style.display = v === 'enkelt' ? '' : 'none';
  document.getElementById('modtager-gruppe-wrap').style.display = v === 'gruppe' ? '' : 'none';
};

window.sendBesked = async function() {
  const modtype = document.getElementById('f-modtype').value;
  const emne = document.getElementById('f-emne').value.trim();
  const indhold = document.getElementById('f-indhold').value.trim();
  if (!emne || !indhold) { alert('Emne og besked er påkrævet'); return; }

  let emails = [], modtagerNavn = '';

  if (modtype === 'enkelt') {
    const sel = document.getElementById('f-modtager-id');
    const opt = sel.options[sel.selectedIndex];
    if (!sel.value) { alert('Vælg en beboer'); return; }
    emails = [opt.dataset.email].filter(Boolean);
    modtagerNavn = opt.dataset.navn;
    if (!emails.length) { alert(`${modtagerNavn} har ingen e-mail registreret`); return; }

  } else if (modtype === 'gruppe') {
    const gruppeId = document.getElementById('f-gruppe-id').value;
    if (!gruppeId) { alert('Vælg en gruppe'); return; }
    const gruppe = await window.db.getById('grupper', gruppeId);
    const alleBeboere = await window.db.getAll('beboere');
    const membres = alleBeboere.filter(b => (gruppe.beboerIds||[]).includes(b.id));
    emails = membres.map(b => b.email).filter(Boolean);
    modtagerNavn = gruppe?.navn || 'Gruppe';
    if (!emails.length) { alert('Ingen i gruppen har e-mail registreret'); return; }

  } else {
    const alleBeboere = await window.db.getAll('beboere');
    emails = alleBeboere.filter(b => b.status==='aktiv').map(b => b.email).filter(Boolean);
    modtagerNavn = 'Alle beboere';
    if (!emails.length) { alert('Ingen aktive beboere har e-mail registreret'); return; }
  }

  // Gem i historik
  await window.db.add('beskeder', {
    type: 'udgående',
    modtager: modtagerNavn,
    emails: emails.join(', '),
    emne,
    indhold,
    status: 'sendt',
    gruppe: modtype === 'gruppe' ? document.getElementById('f-gruppe-id')?.options[document.getElementById('f-gruppe-id').selectedIndex]?.text : null,
  });

  // Åbn mail-app
  const bcc = emails.join(',');
  const mailto = `mailto:?bcc=${encodeURIComponent(bcc)}&subject=${encodeURIComponent(emne)}&body=${encodeURIComponent(indhold)}`;
  window.location.href = mailto;

  toast(`Besked klar til afsendelse til ${modtagerNavn}`);
  closeModal();
  renderHistorik();
  opdaterUlaestBadge();
};

window.gemKladde = async function() {
  const emne = document.getElementById('f-emne').value.trim();
  const indhold = document.getElementById('f-indhold').value.trim();
  if (!emne) { alert('Angiv emne'); return; }
  await window.db.add('beskeder', {
    type: 'udgående',
    modtager: 'Kladde',
    emne, indhold,
    status: 'kladde',
  });
  toast('Gemt som kladde');
  closeModal();
  renderHistorik();
};

// ── Henvendelser ───────────────────────────────────────────────────────────────

async function renderHenvendelser() {
  const el = document.getElementById('ktab-henvendelser');
  const henvendelser = (await window.db.getAll('beskeder')).filter(b => b.type === 'indgående');

  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h2>Indgående henvendelser (${henvendelser.length})</h2>
        <div class="card-toolbar">
          <button class="btn btn-primary btn-sm" onclick="openHenvendelseModal()">+ Log henvendelse</button>
        </div>
      </div>
      <table>
        <thead><tr><th>Fra</th><th>Emne</th><th>Dato</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${henvendelser.length === 0
            ? `<tr><td colspan="5"><div class="empty-state"><p>Ingen indgående henvendelser</p></div></td></tr>`
            : henvendelser.sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||'')).map(h => `
              <tr>
                <td><strong>${h.afsender||'Ukendt'}</strong></td>
                <td>${h.emne||'(Ingen emne)'}</td>
                <td>${formatDate(h.createdAt)}</td>
                <td><span class="badge ${h.status==='ulæst'?'badge-red':h.status==='besvaret'?'badge-green':'badge-gray'}">
                  ${{ulæst:'Ulæst',læst:'Læst',besvaret:'Besvaret'}[h.status]||h.status}
                </span></td>
                <td class="text-right">
                  <button class="btn btn-secondary btn-sm" onclick="visBesked('${h.id}')">Åbn</button>
                  <button class="btn btn-success btn-sm" onclick="markerBesvaret('${h.id}')">Marker besvaret</button>
                  <button class="btn btn-danger btn-sm" onclick="deleteBesked('${h.id}');renderHenvendelser()">Slet</button>
                </td>
              </tr>
            `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

window.openHenvendelseModal = async function() {
  const beboere = await window.db.getAll('beboere');
  openModal('Log henvendelse', `
    <div class="form-group"><label>Fra (beboer eller navn)</label>
      <select id="f-fra-id" onchange="udfyldFraNavn()">
        <option value="">Vælg beboer eller skriv manuelt…</option>
        ${beboere.map(b => `<option value="${b.navn}">${b.navn}${b.enhed?` – ${b.enhed}`:''}</option>`).join('')}
      </select>
    </div>
    <div class="form-group"><label>Afsenders navn *</label><input id="f-afsender" placeholder="Navn…" /></div>
    <div class="form-group"><label>Emne *</label><input id="f-hemne" placeholder="Fx. Klage over støj" /></div>
    <div class="form-group"><label>Beskrivelse</label><textarea id="f-hindhold" rows="4" placeholder="Beskriv henvendelsen..."></textarea></div>
    <div class="form-row">
      <div class="form-group"><label>Modtaget dato</label><input id="f-hdato" type="date" value="${new Date().toISOString().split('T')[0]}" /></div>
      <div class="form-group"><label>Status</label>
        <select id="f-henstatus">
          <option value="ulæst">Ulæst</option>
          <option value="læst">Læst</option>
          <option value="besvaret">Besvaret</option>
        </select>
      </div>
    </div>
    <div class="form-actions">
      <button class="btn btn-secondary" onclick="closeModal()">Annuller</button>
      <button class="btn btn-primary" onclick="saveHenvendelse()">Gem</button>
    </div>
  `);
};

window.udfyldFraNavn = function() {
  const val = document.getElementById('f-fra-id').value;
  if (val) document.getElementById('f-afsender').value = val;
};

window.saveHenvendelse = async function() {
  const afsender = document.getElementById('f-afsender').value.trim();
  const emne = document.getElementById('f-hemne').value.trim();
  if (!afsender || !emne) { alert('Afsender og emne er påkrævet'); return; }
  await window.db.add('beskeder', {
    type: 'indgående',
    afsender,
    emne,
    indhold: document.getElementById('f-hindhold').value.trim(),
    status: document.getElementById('f-henstatus').value,
  });
  toast('Henvendelse gemt');
  closeModal();
  renderHenvendelser();
  opdaterUlaestBadge();
};

window.markerBesvaret = async function(id) {
  await window.db.update('beskeder', id, { status: 'besvaret' });
  toast('Markeret som besvaret');
  renderHenvendelser();
  opdaterUlaestBadge();
};

// ── Opslag ─────────────────────────────────────────────────────────────────────

async function renderOpslag() {
  const el = document.getElementById('ktab-opslag');
  const opslag = await window.db.getAll('opslag');
  const sorted = [...opslag].sort((a,b) => (b.createdAt||'').localeCompare(a.createdAt||''));

  el.innerHTML = `
    <div style="display:flex;justify-content:flex-end;margin-bottom:14px">
      <button class="btn btn-primary" onclick="openOpslagModal()">+ Nyt opslag</button>
    </div>
    ${sorted.length === 0
      ? `<div class="empty-state"><p>Ingen opslag endnu</p></div>`
      : sorted.map(o => `
          <div class="opslag-card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start">
              <h3>${o.titel}</h3>
              <span class="badge ${o.type==='vigtigt'?'badge-red':o.type==='info'?'badge-blue':'badge-gray'}">
                ${{vigtigt:'⚠ Vigtigt',info:'ℹ Info',general:'Generelt'}[o.type]||o.type}
              </span>
            </div>
            <p>${o.indhold||''}</p>
            <div class="opslag-meta">
              <span>${formatDate(o.createdAt)}</span>
              ${o.udloeber ? `<span>Udløber: ${formatDate(o.udloeber)}</span>` : ''}
              <button class="btn btn-secondary btn-sm" onclick="openOpslagModal('${o.id}')">Rediger</button>
              <button class="btn btn-danger btn-sm" onclick="deleteOpslag('${o.id}')">Slet</button>
            </div>
          </div>
        `).join('')}
  `;
}

window.openOpslagModal = async function(id = null) {
  const o = id ? await window.db.getById('opslag', id) : null;
  openModal(id ? 'Rediger opslag' : 'Nyt opslag', `
    <div class="form-group"><label>Titel *</label><input id="f-otitel" value="${o?.titel||''}" placeholder="Fx. Vandaflukning d. 15. marts" /></div>
    <div class="form-group"><label>Type</label>
      <select id="f-otype">
        <option value="general" ${(o?.type||'general')==='general'?'selected':''}>Generelt</option>
        <option value="info" ${o?.type==='info'?'selected':''}>Information</option>
        <option value="vigtigt" ${o?.type==='vigtigt'?'selected':''}>Vigtigt</option>
      </select>
    </div>
    <div class="form-group"><label>Indhold *</label><textarea id="f-oindhold" rows="5" placeholder="Skriv opslaget her...">${o?.indhold||''}</textarea></div>
    <div class="form-group"><label>Udløbsdato (valgfri)</label><input id="f-oudlob" type="date" value="${o?.udloeber||''}" /></div>
    <div class="form-actions">
      <button class="btn btn-secondary" onclick="closeModal()">Annuller</button>
      <button class="btn btn-primary" onclick="saveOpslag('${id||''}')">Gem</button>
    </div>
  `);
};

window.saveOpslag = async function(id) {
  const titel = document.getElementById('f-otitel').value.trim();
  const indhold = document.getElementById('f-oindhold').value.trim();
  if (!titel || !indhold) { alert('Titel og indhold er påkrævet'); return; }
  const data = {
    titel, indhold,
    type: document.getElementById('f-otype').value,
    udloeber: document.getElementById('f-oudlob').value,
  };
  if (id) { await window.db.update('opslag', id, data); toast('Opslag opdateret'); }
  else { await window.db.add('opslag', data); toast('Opslag oprettet'); }
  closeModal();
  renderOpslag();
};

window.deleteOpslag = async function(id) {
  if (!confirm('Slet dette opslag?')) return;
  await window.db.delete('opslag', id);
  toast('Opslag slettet', 'error');
  renderOpslag();
};

// ── Grupper ────────────────────────────────────────────────────────────────────

async function renderGrupper() {
  const el = document.getElementById('ktab-grupper');
  const [grupper, beboere] = await Promise.all([
    window.db.getAll('grupper'),
    window.db.getAll('beboere'),
  ]);

  el.innerHTML = `
    <div style="display:flex;justify-content:flex-end;margin-bottom:14px">
      <button class="btn btn-primary" onclick="openGruppeModal()">+ Opret gruppe</button>
    </div>
    ${grupper.length === 0
      ? `<div class="empty-state"><p>Ingen grupper oprettet endnu. Grupper giver dig mulighed for at sende beskeder til udvalgte beboere.</p></div>`
      : grupper.map(g => {
          const membres = beboere.filter(b => (g.beboerIds||[]).includes(b.id));
          return `
            <div class="opslag-card">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <h3>${g.navn}</h3>
                <div style="display:flex;gap:8px">
                  <button class="btn btn-primary btn-sm" onclick="openNyBeskedModal('${g.id}')">✉ Send besked</button>
                  <button class="btn btn-secondary btn-sm" onclick="openGruppeModal('${g.id}')">Rediger</button>
                  <button class="btn btn-danger btn-sm" onclick="deleteGruppe('${g.id}')">Slet</button>
                </div>
              </div>
              <div style="margin-top:10px;display:flex;flex-wrap:wrap">
                ${membres.length === 0
                  ? '<span class="text-muted" style="font-size:13px">Ingen medlemmer</span>'
                  : membres.map(b => `<span class="gruppe-chip">${b.navn}${b.enhed?` · ${b.enhed}`:''}</span>`).join('')}
              </div>
              ${g.beskrivelse ? `<p style="margin-top:10px;font-size:13px;color:var(--text-secondary)">${g.beskrivelse}</p>` : ''}
            </div>
          `;
        }).join('')}
  `;
}

window.openGruppeModal = async function(id = null) {
  const [g, beboere] = await Promise.all([
    id ? window.db.getById('grupper', id) : Promise.resolve(null),
    window.db.getAll('beboere'),
  ]);
  const valgte = g?.beboerIds || [];

  openModal(id ? 'Rediger gruppe' : 'Opret gruppe', `
    <div class="form-group"><label>Gruppenavn *</label><input id="f-gnavn" value="${g?.navn||''}" placeholder="Fx. Bestyrelse, Stueetage, Blok A…" /></div>
    <div class="form-group"><label>Beskrivelse</label><input id="f-gbesk" value="${g?.beskrivelse||''}" placeholder="Valgfri beskrivelse" /></div>
    <div class="form-group">
      <label>Vælg medlemmer</label>
      <div class="checkbox-list">
        ${beboere.length === 0
          ? '<span class="text-muted" style="font-size:13px">Ingen beboere registreret</span>'
          : beboere.map(b => `
              <label>
                <input type="checkbox" name="gruppe-beboer" value="${b.id}" ${valgte.includes(b.id)?'checked':''} />
                ${b.navn}${b.enhed?` — ${b.enhed}`:''}${b.email?` <span style="color:var(--text-muted);font-size:12px">${b.email}</span>`:''}
              </label>
            `).join('')}
      </div>
    </div>
    <div class="form-actions">
      <button class="btn btn-secondary" onclick="closeModal()">Annuller</button>
      <button class="btn btn-primary" onclick="saveGruppe('${id||''}')">Gem</button>
    </div>
  `);
};

window.saveGruppe = async function(id) {
  const navn = document.getElementById('f-gnavn').value.trim();
  if (!navn) { alert('Gruppenavn er påkrævet'); return; }
  const checkboxes = document.querySelectorAll('input[name="gruppe-beboer"]:checked');
  const beboerIds = [...checkboxes].map(c => c.value);
  const data = {
    navn,
    beskrivelse: document.getElementById('f-gbesk').value.trim(),
    beboerIds,
  };
  if (id) { await window.db.update('grupper', id, data); toast('Gruppe opdateret'); }
  else { await window.db.add('grupper', data); toast('Gruppe oprettet'); }
  closeModal();
  renderGrupper();
};

window.deleteGruppe = async function(id) {
  if (!confirm('Slet denne gruppe?')) return;
  await window.db.delete('grupper', id);
  toast('Gruppe slettet', 'error');
  renderGrupper();
};

// ─── DOKUMENTARKIV ───────────────────────────────────────────────────────────

const DOK_IKONER = {
  pdf:  { emoji: '📄', bg: '#FEE2E2', color: '#B91C1C' },
  docx: { emoji: '📝', bg: '#DBEAFE', color: '#1D4ED8' },
  doc:  { emoji: '📝', bg: '#DBEAFE', color: '#1D4ED8' },
  xlsx: { emoji: '📊', bg: '#D1FAE5', color: '#065F46' },
  xls:  { emoji: '📊', bg: '#D1FAE5', color: '#065F46' },
  pptx: { emoji: '📋', bg: '#FEF3C7', color: '#92400E' },
  ppt:  { emoji: '📋', bg: '#FEF3C7', color: '#92400E' },
  png:  { emoji: '🖼', bg: '#EDE9FE', color: '#5B21B6' },
  jpg:  { emoji: '🖼', bg: '#EDE9FE', color: '#5B21B6' },
  jpeg: { emoji: '🖼', bg: '#EDE9FE', color: '#5B21B6' },
  txt:  { emoji: '📃', bg: '#F3F4F6', color: '#374151' },
};

function dokIkon(ext) {
  const e = (ext||'').replace('.','').toLowerCase();
  return DOK_IKONER[e] || { emoji: '📎', bg: '#F3F4F6', color: '#6B7280' };
}

function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024*1024) return (bytes/1024).toFixed(0) + ' KB';
  return (bytes/1024/1024).toFixed(1) + ' MB';
}

async function renderDokumenter() {
  const el = document.getElementById('page-dokumenter');
  const dokumenter = await window.db.getAll('dokumenter');

  const kategorier = [...new Set(dokumenter.map(d => d.kategori).filter(Boolean))];
  const filterKat = el.dataset.filterKat || '';
  const søgning = el.dataset.søgning || '';

  let vist = [...dokumenter].sort((a,b) => (b.createdAt||'').localeCompare(a.createdAt||''));
  if (filterKat) vist = vist.filter(d => d.kategori === filterKat);
  if (søgning) vist = vist.filter(d =>
    (d.navn||'').toLowerCase().includes(søgning) ||
    (d.beskrivelse||'').toLowerCase().includes(søgning)
  );

  el.innerHTML = `
    <div class="page-header">
      <div><h1>Dokumentarkiv</h1><p>Fælles dokumenter og arkiverede filer</p></div>
      ${isAdmin() ? `<button class="btn btn-primary admin-only" onclick="uploadDokument()">↑ Upload fil</button>` : ''}
    </div>
    <div style="display:flex;gap:10px;margin-bottom:20px;flex-wrap:wrap">
      <input type="text" class="search-input" placeholder="Søg i dokumenter…" style="width:220px"
        value="${søgning}"
        oninput="document.getElementById('page-dokumenter').dataset.søgning=this.value;renderDokumenter()" />
      <select class="search-input" style="width:180px"
        onchange="document.getElementById('page-dokumenter').dataset.filterKat=this.value;renderDokumenter()">
        <option value="">Alle kategorier</option>
        ${kategorier.map(k => `<option value="${k}" ${filterKat===k?'selected':''}>${k}</option>`).join('')}
      </select>
    </div>
    ${vist.length === 0
      ? `<div class="empty-state">
          <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/></svg>
          <p>${dokumenter.length === 0 ? 'Ingen dokumenter uploadet endnu' : 'Ingen dokumenter matcher søgningen'}</p>
         </div>`
      : `<div class="dok-grid">
          ${vist.map(d => {
            const ikon = dokIkon(d.ext);
            return `
              <div class="dok-card">
                <div style="display:flex;align-items:center;gap:10px">
                  <div class="dok-icon" style="background:${ikon.bg};color:${ikon.color}">${ikon.emoji}</div>
                  <span class="badge badge-gray">${d.kategori||'Generelt'}</span>
                </div>
                <div class="dok-name">${d.navn||d.originalName}</div>
                ${d.beskrivelse ? `<div class="dok-meta">${d.beskrivelse}</div>` : ''}
                <div class="dok-meta">${formatFileSize(d.size)} · ${formatDate(d.createdAt)}</div>
                <div class="dok-actions">
                  <button class="btn btn-primary btn-sm" onclick="aabDokument('${d.id}')">Åbn</button>
                  ${isAdmin() ? `<button class="btn btn-danger btn-sm admin-only" onclick="deleteDokument('${d.id}')">Slet</button>` : ''}
                </div>
              </div>
            `;
          }).join('')}
         </div>`}
  `;
}

window.uploadDokument = async function() {
  const filer = await window.dok.upload();
  if (!filer || !filer.length) return;

  // Vis metadata-modal for hvert uploadet fil
  const fil = filer[0]; // Håndter én ad gangen
  const ikon = dokIkon(fil.ext);
  openModal('Tilføj dokumentoplysninger', `
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;padding:12px;background:var(--surface-2);border-radius:var(--radius-sm)">
      <div class="dok-icon" style="background:${ikon.bg};color:${ikon.color}">${ikon.emoji}</div>
      <div>
        <div style="font-weight:600;font-size:13.5px">${fil.originalName}</div>
        <div style="font-size:12px;color:var(--text-muted)">${formatFileSize(fil.size)}</div>
      </div>
    </div>
    <div class="form-group"><label>Vis-navn</label>
      <input id="f-doknavn" value="${fil.originalName}" />
    </div>
    <div class="form-group"><label>Kategori</label>
      <select id="f-dokkat">
        <option>Generelt</option>
        <option>Lejekontrakter</option>
        <option>Regnskab</option>
        <option>Vedtægter</option>
        <option>Generalforsamling</option>
        <option>Vedligehold</option>
        <option>Forsikring</option>
        <option>Korrespondance</option>
        <option>Andet</option>
      </select>
    </div>
    <div class="form-group"><label>Beskrivelse (valgfri)</label>
      <input id="f-dokbesk" placeholder="Fx. Årsregnskab 2024…" />
    </div>
    ${filer.length > 1 ? `<div style="font-size:12.5px;color:var(--text-muted)">${filer.length-1} yderligere fil(er) gemmes med standardindstillinger.</div>` : ''}
    <div class="form-actions">
      <button class="btn btn-secondary" onclick="closeModal()">Annuller</button>
      <button class="btn btn-primary" onclick="saveDokumentMeta(${JSON.stringify(filer).replace(/"/g,'&quot;')})">Gem</button>
    </div>
  `);
};

window.saveDokumentMeta = async function(filerStr) {
  const filer = typeof filerStr === 'string' ? JSON.parse(filerStr.replace(/&quot;/g,'"')) : filerStr;
  const navn = document.getElementById('f-doknavn').value.trim();
  const kategori = document.getElementById('f-dokkat').value;
  const beskrivelse = document.getElementById('f-dokbesk').value.trim();

  // Første fil med brugerdefineret navn
  await window.db.add('dokumenter', {
    navn: navn || filer[0].originalName,
    originalName: filer[0].originalName,
    storedName: filer[0].storedName,
    ext: filer[0].ext,
    size: filer[0].size,
    kategori, beskrivelse,
    uploadetAf: currentUser?.navn || 'Administrator',
  });

  // Øvrige filer med standardindstillinger
  for (let i = 1; i < filer.length; i++) {
    await window.db.add('dokumenter', {
      navn: filer[i].originalName,
      originalName: filer[i].originalName,
      storedName: filer[i].storedName,
      ext: filer[i].ext,
      size: filer[i].size,
      kategori,
      uploadetAf: currentUser?.navn || 'Administrator',
    });
  }

  toast(`${filer.length} fil${filer.length>1?'er':''} uploadet`);
  closeModal();
  renderDokumenter();
};

window.aabDokument = async function(id) {
  const d = await window.db.getById('dokumenter', id);
  if (!d) return;
  await window.dok.open(d.storedName);
};

window.deleteDokument = async function(id) {
  if (!confirm('Slet dette dokument permanent?')) return;
  const d = await window.db.getById('dokumenter', id);
  if (d) await window.dok.deleteFile(d.storedName);
  await window.db.delete('dokumenter', id);
  toast('Dokument slettet', 'error');
  renderDokumenter();
};

// Admin: opret beboer-PIN fra beboer-siden
window.openSætPinModal = async function(beboerId, beboerNavn) {
  openModal(`Sæt PIN for ${beboerNavn}`, `
    <p style="font-size:13.5px;color:var(--text-secondary);margin-bottom:16px">
      PIN-koden bruges af beboeren til at logge ind i systemet.
    </p>
    <div class="form-group"><label>PIN-kode (4-6 cifre) *</label>
      <input type="password" id="f-pin1" placeholder="Fx. 1234" maxlength="6" />
    </div>
    <div class="form-group"><label>Gentag PIN</label>
      <input type="password" id="f-pin2" placeholder="Gentag PIN" maxlength="6" />
    </div>
    <div class="form-actions">
      <button class="btn btn-secondary" onclick="closeModal()">Annuller</button>
      <button class="btn btn-primary" onclick="gemPin('${beboerId}','${beboerNavn}')">Gem PIN</button>
    </div>
  `);
};

window.gemPin = async function(id, navn) {
  const p1 = document.getElementById('f-pin1').value;
  const p2 = document.getElementById('f-pin2').value;
  if (p1.length < 4) { alert('PIN skal være mindst 4 cifre'); return; }
  if (p1 !== p2) { alert('PIN-koderne er ikke ens'); return; }
  await window.auth.setBeboerPin(id, p1);
  toast(`PIN oprettet for ${navn}`);
  closeModal();
};

// ─── Skift adgangskode modal ─────────────────────────────────────────────────

window.openSkiftKodeModal = function() {
  openModal('Skift administratoradgangskode', `
    <div class="form-group"><label>Nuværende adgangskode</label>
      <input type="password" id="f-old-pw" />
    </div>
    <div class="form-group"><label>Ny adgangskode</label>
      <input type="password" id="f-new-pw" />
    </div>
    <div class="form-group"><label>Gentag ny adgangskode</label>
      <input type="password" id="f-new-pw2" />
    </div>
    <div id="skift-error" class="login-error hidden"></div>
    <div class="form-actions">
      <button class="btn btn-secondary" onclick="closeModal()">Annuller</button>
      <button class="btn btn-primary" onclick="submitSkiftKode()">Skift kode</button>
    </div>
  `);
};

window.submitSkiftKode = async function() {
  const old = document.getElementById('f-old-pw').value;
  const nw  = document.getElementById('f-new-pw').value;
  const nw2 = document.getElementById('f-new-pw2').value;
  const err = document.getElementById('skift-error');
  if (nw.length < 4) { err.textContent = 'Min. 4 tegn'; err.classList.remove('hidden'); return; }
  if (nw !== nw2)    { err.textContent = 'Adgangskoderne er ikke ens'; err.classList.remove('hidden'); return; }
  const ok = await window.auth.changePassword(old, nw);
  if (!ok) { err.textContent = 'Nuværende adgangskode er forkert'; err.classList.remove('hidden'); return; }
  toast('Adgangskode skiftet');
  closeModal();
};

// ─── INDSTILLINGER ────────────────────────────────────────────────────────────

async function renderIndstillinger() {
  const el = document.getElementById('page-indstillinger');
  const config = await window.supabaseConfig.get();
  const erAktiv = erSupabaseAktiveret();

  el.innerHTML = `
    <div class="page-header">
      <div><h1>Indstillinger</h1><p>Konfiguration og cloud-tilslutning</p></div>
    </div>

    <!-- Supabase status -->
    <div class="card mb-16">
      <div class="card-header">
        <h2>Supabase Cloud</h2>
        <span class="badge ${erAktiv ? 'badge-green' : 'badge-gray'}">
          ${erAktiv ? '● Forbundet' : '○ Lokal tilstand'}
        </span>
      </div>
      <div style="padding:20px 24px">
        ${erAktiv ? `
          <div style="background:var(--success-light);border-radius:var(--radius-sm);padding:14px 16px;margin-bottom:16px;font-size:13.5px;color:var(--success)">
            ✓ Data synkroniseres med Supabase Cloud.<br>
            Projekt-URL: <strong>${config?.url || '—'}</strong>
          </div>
          <button class="btn btn-danger" onclick="frakoblSupabase()">Frakobl Supabase (skift til lokal)</button>
        ` : `
          <p style="font-size:13.5px;color:var(--text-secondary);margin-bottom:20px">
            Tilslut Supabase for at synkronisere data på tværs af enheder.
            Gratis op til 500 MB database og 1 GB filer.
          </p>
          <div style="background:var(--accent-light);border-radius:var(--radius-sm);padding:14px 16px;margin-bottom:20px;font-size:13px;color:var(--accent)">
            <strong>Trin 1:</strong> Gå til <a href="#" onclick="window.open('https://supabase.com','_blank');return false" style="color:var(--accent)">supabase.com</a> og opret et gratis projekt.<br>
            <strong>Trin 2:</strong> Gå til <em>Project Settings → API</em> og kopiér URL og Service Role Key.<br>
            <strong>Trin 3:</strong> Gå til <em>SQL Editor</em>, indsæt indholdet af <code>supabase-schema.sql</code> og klik Run.<br>
            <strong>Trin 4:</strong> Gå til <em>Storage → New bucket</em>, navngiv det <code>dokumenter</code> og sæt det til Public.<br>
            <strong>Trin 5:</strong> Indsæt URL og Service Role Key nedenfor og klik Forbind.
          </div>
          <div class="form-group"><label>Supabase Projekt-URL *</label>
            <input id="f-sb-url" value="${config?.url||''}" placeholder="https://xxxxxxxxxxxx.supabase.co" style="font-family:monospace;font-size:13px" />
          </div>
          <div class="form-group"><label>Service Role Key (Secret Key) *</label>
            <input id="f-sb-key" type="password" value="${config?.serviceKey||''}" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." style="font-family:monospace;font-size:12px" />
            <div style="font-size:11.5px;color:var(--text-muted);margin-top:4px">Gem aldrig denne nøgle offentligt – den gemmes kun lokalt på din Mac.</div>
          </div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-primary" onclick="testOgForbindSupabase()">Test forbindelse og forbind</button>
          </div>
          <div id="sb-status" style="margin-top:12px"></div>
        `}
      </div>
    </div>

    <!-- Adgangskode -->
    <div class="card mb-16">
      <div class="card-header"><h2>Administrator-adgangskode</h2></div>
      <div style="padding:20px 24px">
        <button class="btn btn-secondary" onclick="openSkiftKodeModal()">Skift adgangskode</button>
      </div>
    </div>

    <!-- Om appen -->
    <div class="card">
      <div class="card-header"><h2>Om appen</h2></div>
      <div style="padding:20px 24px;font-size:13.5px;color:var(--text-secondary);display:grid;gap:6px">
        <div>Version: <strong>1.0.0</strong></div>
        <div>Lager: <strong>${erAktiv ? 'Supabase Cloud' : 'Lokal (JSON-filer på denne Mac)'}</strong></div>
        <div>Data-mappe: <strong>~/Library/Application Support/Administrationsfirma/data/</strong></div>
      </div>
    </div>
  `;
}

window.testOgForbindSupabase = async function() {
  const url = document.getElementById('f-sb-url')?.value.trim();
  const key = document.getElementById('f-sb-key')?.value.trim();
  const statusEl = document.getElementById('sb-status');

  if (!url || !key) {
    statusEl.innerHTML = `<div class="login-error" style="display:block">Udfyld både URL og Service Role Key</div>`;
    return;
  }

  statusEl.innerHTML = `<div style="font-size:13px;color:var(--text-muted)">Tester forbindelse…</div>`;

  try {
    // Test: hent beboere-tabel (tom returner tom array, ikke fejl)
    const testRes = await fetch(`${url}/rest/v1/beboere?select=id&limit=1`, {
      headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
    });

    if (!testRes.ok) {
      const msg = await testRes.text();
      throw new Error(`HTTP ${testRes.status}: ${msg}`);
    }

    // Gem config
    await window.supabaseConfig.set({ url, serviceKey: key });

    // Aktiver adapteren
    aktiverSupabase(url, key);

    statusEl.innerHTML = `<div style="background:var(--success-light);color:var(--success);padding:10px 14px;border-radius:var(--radius-sm);font-size:13px">✓ Forbundet! Genindlæser indstillinger…</div>`;
    toast('Supabase tilsluttet – data synkroniseres nu fra cloud');
    setTimeout(() => renderIndstillinger(), 1200);

  } catch (err) {
    statusEl.innerHTML = `<div class="login-error" style="display:block">
      Kunne ikke forbinde: ${err.message}<br>
      <span style="font-size:12px">Tjek at URL og Service Role Key er korrekte, og at SQL-schema er kørt.</span>
    </div>`;
  }
};

window.frakoblSupabase = async function() {
  if (!confirm('Frakobl Supabase og skift til lokal datalagring?\nData i Supabase slettes IKKE.')) return;
  await window.supabaseConfig.clear();
  // Genindlæs siden for at nulstille adapteren
  location.reload();
};

// ─── Init ─────────────────────────────────────────────────────────────────────

async function initApp() {
  // Forsøg at aktivere Supabase hvis config er gemt
  const config = await window.supabaseConfig.get();
  if (config?.url && config?.serviceKey) {
    try {
      aktiverSupabase(config.url, config.serviceKey);
      console.info('[Init] Supabase aktiveret fra gemt config');
    } catch (e) {
      console.warn('[Init] Supabase aktivering fejlede, bruger lokal storage:', e);
    }
  }

  // Vis login-skærm
  initLogin();
}

initApp();

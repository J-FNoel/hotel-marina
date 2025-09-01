// app.js (renderer)
const $ = (sel, el=document) => el.querySelector(sel);
const $$ = (sel, el=document) => Array.from(el.querySelectorAll(sel));

const state = {
  rooms: [], slips: [], clients: [], reservations: [], invoices: [], settings: null
};

const fmt = new Intl.NumberFormat('fr-CA', { style: 'currency', currency: 'CAD' });

function daysBetween(start, end) {
  const a = new Date(start), b = new Date(end);
  const diff = (b - a) / (1000*60*60*24);
  return Math.max(0, Math.round(diff));
}

function computeReservationTotal(res) {
  const s = state.settings?.taxes || { TPS: 5.0, TVQ: 9.975 };
  const qty = daysBetween(res.startDate, res.endDate) || 1;
  const base = (res.price || 0) * qty;
  const tps = base * (s.TPS/100);
  const tvq = (base + tps) * (s.TVQ/100);
  const total = base + tps + tvq;
  return { qty, base, tps, tvq, total };
}

function resourceLabel(res) {
  if (res.type === 'room') {
    const r = state.rooms.find(r => r.id === res.resourceId);
    return r ? `Chambre ${r.number}` : 'Chambre ?';
  } else {
    const q = state.slips.find(s => s.id === res.resourceId);
    return q ? `Quai ${q.code}` : 'Quai ?';
  }
}

function clientName(id) {
  const c = state.clients.find(c => c.id === id);
  return c ? c.name : 'Client ?';
}

function refreshStats() {
  const today = new Date().toISOString().slice(0,10);
  const occRooms = state.reservations.filter(r => r.type==='room' && r.status!=='Annulée' && r.startDate<=today && r.endDate>today).length;
  const occSlips = state.reservations.filter(r => r.type==='slip' && r.status!=='Annulée' && r.startDate<=today && r.endDate>today).length;
  $('#stats').innerHTML = `
    <div class="row" style="gap:20px; flex-wrap: wrap;">
      <div class="card"><strong>Chambres occupées</strong><div>${occRooms} / 24</div></div>
      <div class="card"><strong>Quais occupés</strong><div>${occSlips} / 70</div></div>
      <div class="card"><strong>Total clients</strong><div>${state.clients.length}</div></div>
      <div class="card"><strong>Réservations actives</strong><div>${state.reservations.filter(r => r.status!=='Annulée').length}</div></div>
    </div>
  `;
}

async function loadAll() {
  const [rooms, slips, clients, reservations, invoices, settings] = await Promise.all([
    api.getAll('rooms'),
    api.getAll('slips'),
    api.getAll('clients'),
    api.getAll('reservations'),
    api.getAll('invoices'),
    api.getAll('settings'),
  ]);
  state.rooms = rooms; state.slips = slips; state.clients = clients;
  state.reservations = reservations; state.invoices = invoices;
  state.settings = settings[0];
  renderAll();
}

function renderAll() {
  refreshStats();
  renderReservations();
  renderClients();
  renderRooms();
  renderSlips();
  renderInvoices();
  renderSettings();
}

// -------- Tabs ----------
$$('#header nav button');
$$('.header nav button');
$$('header nav button').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('header nav button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const tab = btn.getAttribute('data-tab');
    $$('.tab').forEach(sec => sec.classList.remove('active'));
    $('#'+tab).classList.add('active');
  });
});

// Dashboard quick actions
$('#newResBtn').addEventListener('click', () => openReservationModal());
$('#newClientBtn').addEventListener('click', () => openClientModal());
$('#exportJSON').addEventListener('click', async () => {
  const res = await api.exportJSON();
  if (!res.canceled) alert('Sauvegarde exportée: '+res.path);
});

// ---------- Reservations ----------
$('#addReservation').addEventListener('click', () => openReservationModal());
$('#resSearch').addEventListener('input', renderReservations);
$('#resType').addEventListener('change', renderReservations);
$('#resStatus').addEventListener('change', renderReservations);

function renderReservations() {
  const q = $('#resSearch').value.toLowerCase().trim();
  const t = $('#resType').value;
  const s = $('#resStatus').value;
  const tbody = $('#resTable tbody');
  tbody.innerHTML = '';
  state.reservations
    .filter(r => !t || r.type===t)
    .filter(r => !s || r.status===s)
    .filter(r => {
      if (!q) return true;
      const client = clientName(r.clientId).toLowerCase();
      const resLabel = resourceLabel(r).toLowerCase();
      return client.includes(q) || resLabel.includes(q);
    })
    .sort((a,b)=> new Date(a.startDate)-new Date(b.startDate))
    .forEach(r => {
      const totals = computeReservationTotal(r);
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${r.type==='room'?'Hôtel':'Marina'}</td>
        <td>${resourceLabel(r)}</td>
        <td>${clientName(r.clientId)}</td>
        <td>${r.startDate}</td>
        <td>${r.endDate}</td>
        <td>${fmt.format(totals.total)}</td>
        <td>${r.status}</td>
        <td class="row">
          <button class="secondary" data-act="edit" data-id="${r.id}">Éditer</button>
          <button class="secondary" data-act="invoice" data-id="${r.id}">Facturer</button>
          <button class="danger" data-act="del" data-id="${r.id}">Supprimer</button>
        </td>
      `;
      tbody.appendChild(tr);
    });

  tbody.querySelectorAll('button').forEach(btn => {
    const id = btn.getAttribute('data-id');
    const act = btn.getAttribute('data-act');
    btn.addEventListener('click', () => {
      const res = state.reservations.find(x => x.id===id);
      if (act==='edit') openReservationModal(res);
      if (act==='invoice') createInvoiceFromReservation(res);
      if (act==='del') {
        if (confirm('Supprimer cette réservation ?')) {
          api.remove('reservations', id).then(loadAll);
        }
      }
    });
  });
}

function overlapping(aStart, aEnd, bStart, bEnd) {
  return (new Date(aStart) < new Date(bEnd)) && (new Date(bStart) < new Date(aEnd));
}

function isResourceAvailable(type, resourceId, start, end, ignoreId=null) {
  return !state.reservations.some(r => r.type===type && r.resourceId===resourceId && r.status!=='Annulée' && r.id!==ignoreId && overlapping(r.startDate, r.endDate, start, end));
}

function openReservationModal(existing=null) {
  $('#modalTitle').textContent = existing ? 'Modifier la réservation' : 'Nouvelle réservation';
  const body = $('#modalBody');
  const isRoom = !existing ? true : existing.type==='room';
  const roomOptions = state.rooms.map(r => `<option value="${r.id}">${r.number} (${r.type}) — ${fmt.format(r.rate)}</option>`).join('');
  const slipOptions = state.slips.map(s => `<option value="${s.id}">${s.code} (${s.length} pi) — ${fmt.format(s.rate)}</option>`).join('');
  const clientOptions = state.clients.map(c => `<option value="${c.id}">${c.name}</option>`).join('');

  body.innerHTML = `
    <form id="resForm" class="form">
      <label>Type
        <select name="type">
          <option value="room" ${existing && existing.type==='room' ? 'selected':''}>Hôtel</option>
          <option value="slip" ${existing && existing.type==='slip' ? 'selected':''}>Marina</option>
        </select>
      </label>
      <label>Ressource
        <select name="resourceId">${isRoom?roomOptions:slipOptions}</select>
      </label>
      <label>Client
        <select name="clientId">${clientOptions}</select>
      </label>
      <div class="row">
        <label>Arrivée <input type="date" name="startDate" value="${existing?existing.startDate:''}" required></label>
        <label>Départ <input type="date" name="endDate" value="${existing?existing.endDate:''}" required></label>
      </div>
      <div class="row">
        <label>Tarif (par nuit/jour) <input type="number" step="0.01" name="price" value="${existing?existing.price:''}" placeholder="Auto (selon ressource)"></label>
        <label>Statut
          <select name="status">
            <option ${!existing || existing.status==='Confirmée'?'selected':''}>Confirmée</option>
            <option ${existing && existing.status==='Check-in'?'selected':''}>Check-in</option>
            <option ${existing && existing.status==='Check-out'?'selected':''}>Check-out</option>
            <option ${existing && existing.status==='Annulée'?'selected':''}>Annulée</option>
          </select>
        </label>
      </div>
      <label>Notes <input name="notes" value="${existing? (existing.notes||'') : ''}"></label>
      <div class="row between">
        <div id="resAvailability" style="color:#9ca3af;">Disponibilité…</div>
        <div class="row">
          <button type="button" class="secondary" id="cancelModal">Annuler</button>
          <button type="submit">${existing?'Enregistrer':'Créer'}</button>
        </div>
      </div>
    </form>
  `;
  showModal();

  const form = $('#resForm');
  const typeSel = form.type;
  const resSel = form.resourceId;
  function syncResources() {
    if (typeSel.value==='room') {
      resSel.innerHTML = roomOptions;
      if (existing && existing.type==='room') resSel.value = existing.resourceId;
    } else {
      resSel.innerHTML = slipOptions;
      if (existing && existing.type==='slip') resSel.value = existing.resourceId;
    }
    // auto price
    const sel = (typeSel.value==='room' ? state.rooms.find(r=>r.id===resSel.value) : state.slips.find(s=>s.id===resSel.value));
    if (sel) form.price.placeholder = sel ? sel.rate : '';
  }
  syncResources();
  typeSel.addEventListener('change', syncResources);

  function checkAvail() {
    const ok = isResourceAvailable(typeSel.value, resSel.value, form.startDate.value, form.endDate.value, existing?.id || null);
    $('#resAvailability').textContent = ok ? 'Disponible ✓' : 'Conflit: déjà réservé ✗';
    $('#resAvailability').style.color = ok ? '#34d399' : '#ef4444';
    return ok;
  }
  ['change','input'].forEach(ev => {
    form.startDate.addEventListener(ev, checkAvail);
    form.endDate.addEventListener(ev, checkAvail);
    resSel.addEventListener(ev, checkAvail);
    typeSel.addEventListener(ev, checkAvail);
  });
  checkAvail();

  $('#cancelModal').addEventListener('click', hideModal);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!checkAvail()) { alert('La ressource n’est pas disponible pour ces dates.'); return; }
    const val = Object.fromEntries(new FormData(form).entries());
    const resource = (val.type==='room' ? state.rooms.find(r=>r.id===val.resourceId) : state.slips.find(s=>s.id===val.resourceId));
    const price = parseFloat(val.price || (resource?.rate || 0));
    const payload = {
      type: val.type, resourceId: val.resourceId, clientId: val.clientId,
      startDate: val.startDate, endDate: val.endDate, price, status: val.status, notes: val.notes || ''
    };
    if (existing) await api.update('reservations', existing.id, payload);
    else await api.insert('reservations', payload);
    hideModal(); loadAll();
  });
}

// ---------- Clients ----------
$('#addClient').addEventListener('click', () => openClientModal());

function renderClients() {
  const tbody = $('#clientsTable tbody');
  tbody.innerHTML = '';
  state.clients.forEach(c => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${c.name}</td>
      <td>${c.phone||''}</td>
      <td>${c.email||''}</td>
      <td class="row">
        <button class="secondary" data-act="edit" data-id="${c.id}">Éditer</button>
        <button class="danger" data-act="del" data-id="${c.id}">Supprimer</button>
      </td>`;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll('button').forEach(btn => {
    const id = btn.getAttribute('data-id'); const act = btn.getAttribute('data-act');
    btn.addEventListener('click', () => {
      const c = state.clients.find(x=>x.id===id);
      if (act==='edit') openClientModal(c);
      if (act==='del') { if (confirm('Supprimer ce client ?')) api.remove('clients', id).then(loadAll); }
    });
  });
}

function openClientModal(existing=null) {
  $('#modalTitle').textContent = existing ? 'Modifier le client' : 'Nouveau client';
  $('#modalBody').innerHTML = `
    <form id="clientForm" class="form">
      <label>Nom <input name="name" value="${existing?existing.name:''}" required></label>
      <div class="row">
        <label>Téléphone <input name="phone" value="${existing?existing.phone||'':''}"></label>
        <label>Courriel <input name="email" value="${existing?existing.email||'':''}"></label>
      </div>
      <label>Adresse <input name="address" value="${existing?existing.address||'':''}"></label>
      <div class="row between">
        <button type="button" class="secondary" id="cancelModal">Annuler</button>
        <button type="submit">${existing?'Enregistrer':'Créer'}</button>
      </div>
    </form>`;
  showModal();
  $('#cancelModal').addEventListener('click', hideModal);
  $('#clientForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = Object.fromEntries(new FormData(e.target).entries());
    if (existing) await api.update('clients', existing.id, val);
    else await api.insert('clients', val);
    hideModal(); loadAll();
  });
}

// ---------- Rooms ----------
$('#addRoom').addEventListener('click', () => openRoomModal());

function renderRooms() {
  const tbody = $('#roomsTable tbody'); tbody.innerHTML = '';
  state.rooms.sort((a,b)=>a.number.localeCompare(b.number)).forEach(r => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${r.number}</td><td>${r.type}</td><td>${fmt.format(r.rate)}</td><td>${r.status}</td>
      <td class="row">
        <button class="secondary" data-act="edit" data-id="${r.id}">Éditer</button>
        <button class="danger" data-act="del" data-id="${r.id}">Supprimer</button>
      </td>`;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll('button').forEach(b => {
    const id = b.getAttribute('data-id'); const act = b.getAttribute('data-act');
    b.addEventListener('click', () => {
      const r = state.rooms.find(x=>x.id===id);
      if (act==='edit') openRoomModal(r);
      if (act==='del') { if (confirm('Supprimer cette chambre ?')) api.remove('rooms', id).then(loadAll); }
    });
  });
}

function openRoomModal(existing=null) {
  $('#modalTitle').textContent = existing ? 'Modifier la chambre' : 'Nouvelle chambre';
  $('#modalBody').innerHTML = `
    <form id="roomForm" class="form">
      <div class="row">
        <label># <input name="number" value="${existing?existing.number:''}" required></label>
        <label>Type <input name="type" value="${existing?existing.type||'Double':''}" required></label>
        <label>Tarif/nuit <input type="number" step="0.01" name="rate" value="${existing?existing.rate||''}" required></label>
        <label>Statut
          <select name="status">
            <option ${!existing || existing.status==='Disponible'?'selected':''}>Disponible</option>
            <option ${existing && existing.status==='Hors service'?'selected':''}>Hors service</option>
          </select>
        </label>
      </div>
      <div class="row between">
        <button type="button" class="secondary" id="cancelModal">Annuler</button>
        <button type="submit">${existing?'Enregistrer':'Créer'}</button>
      </div>
    </form>`;
  showModal();
  $('#cancelModal').addEventListener('click', hideModal);
  $('#roomForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = Object.fromEntries(new FormData(e.target).entries());
    val.rate = parseFloat(val.rate);
    if (existing) await api.update('rooms', existing.id, val); else await api.insert('rooms', val);
    hideModal(); loadAll();
  });
}

// ---------- Slips (Quais) ----------
$('#addSlip').addEventListener('click', () => openSlipModal());

function renderSlips() {
  const tbody = $('#slipsTable tbody'); tbody.innerHTML = '';
  state.slips.sort((a,b)=>a.code.localeCompare(b.code)).forEach(s => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${s.code}</td><td>${s.length}</td><td>${fmt.format(s.rate)}</td><td>${s.status}</td>
      <td class="row">
        <button class="secondary" data-act="edit" data-id="${s.id}">Éditer</button>
        <button class="danger" data-act="del" data-id="${s.id}">Supprimer</button>
      </td>`;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll('button').forEach(b => {
    const id = b.getAttribute('data-id'); const act = b.getAttribute('data-act');
    b.addEventListener('click', () => {
      const s = state.slips.find(x=>x.id===id);
      if (act==='edit') openSlipModal(s);
      if (act==='del') { if (confirm('Supprimer ce quai ?')) api.remove('slips', id).then(loadAll); }
    });
  });
}

function openSlipModal(existing=null) {
  $('#modalTitle').textContent = existing ? 'Modifier le quai' : 'Nouveau quai';
  $('#modalBody').innerHTML = `
    <form id="slipForm" class="form">
      <div class="row">
        <label>Code <input name="code" value="${existing?existing.code:''}" required></label>
        <label>Longueur (pi) <input type="number" step="1" name="length" value="${existing?existing.length||''}" required></label>
        <label>Tarif/jour <input type="number" step="0.01" name="rate" value="${existing?existing.rate||''}" required></label>
        <label>Statut
          <select name="status">
            <option ${!existing || existing.status==='Disponible'?'selected':''}>Disponible</option>
            <option ${existing && existing.status==='Hors service'?'selected':''}>Hors service</option>
          </select>
        </label>
      </div>
      <div class="row between">
        <button type="button" class="secondary" id="cancelModal">Annuler</button>
        <button type="submit">${existing?'Enregistrer':'Créer'}</button>
      </div>
    </form>`;
  showModal();
  $('#cancelModal').addEventListener('click', hideModal);
  $('#slipForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = Object.fromEntries(new FormData(e.target).entries());
    val.length = parseInt(val.length,10); val.rate = parseFloat(val.rate);
    if (existing) await api.update('slips', existing.id, val); else await api.insert('slips', val);
    hideModal(); loadAll();
  });
}

// ---------- Invoices ----------
$('#addInvoice').addEventListener('click', () => openInvoiceModal());

function renderInvoices() {
  const tbody = $('#invTable tbody'); tbody.innerHTML = '';
  state.invoices.sort((a,b)=> (b.number||'').localeCompare(a.number||'')).forEach(inv => {
    const client = state.clients.find(c=>c.id===inv.clientId);
    const tr = document.createElement('tr');
    const amount = inv.total || 0;
    tr.innerHTML = `
      <td>${inv.number||'-'}</td>
      <td>${client?client.name:'?'}</td>
      <td>${inv.date?.slice(0,10) || ''}</td>
      <td>${fmt.format(amount)}</td>
      <td>${inv.paid?'Oui':'Non'}</td>
      <td class="row">
        <button class="secondary" data-act="view" data-id="${inv.id}">Voir</button>
        <button class="secondary" data-act="edit" data-id="${inv.id}">Éditer</button>
        <button class="danger" data-act="del" data-id="${inv.id}">Supprimer</button>
      </td>`;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll('button').forEach(b => {
    const id = b.getAttribute('data-id'); const act = b.getAttribute('data-act');
    b.addEventListener('click', () => {
      const inv = state.invoices.find(x=>x.id===id);
      if (act==='view') showInvoice(inv);
      if (act==='edit') openInvoiceModal(inv);
      if (act==='del') { if (confirm('Supprimer cette facture ?')) api.remove('invoices', id).then(loadAll); }
    });
  });
}

function nextInvoiceNumber() {
  const s = state.settings;
  const n = s.prochainNumeroFacture || 1;
  s.prochainNumeroFacture = n + 1;
  api.update('settings', s.id, { prochainNumeroFacture: s.prochainNumeroFacture });
  return 'F-' + String(n).padStart(5, '0');
}

function createInvoiceFromReservation(res) {
  const totals = computeReservationTotal(res);
  const inv = {
    number: nextInvoiceNumber(),
    clientId: res.clientId,
    date: new Date().toISOString(),
    lines: [{
      label: (res.type==='room' ? 'Hébergement (hôtel)' : 'Amarrage (marina)') + ` — ${resourceLabel(res)} du ${res.startDate} au ${res.endDate}`,
      qty: totals.qty,
      unit: 'nuit/jour',
      unitPrice: res.price,
    }],
    taxes: state.settings.taxes,
    total: totals.total,
    paid: false,
    relatedReservationId: res.id
  };
  api.insert('invoices', inv).then(loadAll);
  alert('Facture créée: '+inv.number);
}

function openInvoiceModal(existing=null) {
  $('#modalTitle').textContent = existing ? 'Modifier la facture' : 'Nouvelle facture';
  const clientOptions = state.clients.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  const lines = existing?.lines || [{label:'Ligne', qty:1, unit:'u', unitPrice:0}];
  $('#modalBody').innerHTML = `
    <form id="invForm" class="form">
      <div class="row">
        <label>Numéro <input name="number" value="${existing?existing.number:''}" placeholder="Auto si vide"></label>
        <label>Date <input type="date" name="date" value="${existing? (existing.date||'').slice(0,10):''}"></label>
        <label>Client
          <select name="clientId">${clientOptions}</select>
        </label>
        <label>Payée
          <select name="paid">
            <option value="false" ${!existing || !existing.paid ? 'selected':''}>Non</option>
            <option value="true" ${existing && existing.paid ? 'selected':''}>Oui</option>
          </select>
        </label>
      </div>
      <div id="invLines"></div>
      <div class="row">
        <button type="button" id="addLine" class="secondary">+ Ligne</button>
        <div style="flex:1"></div>
        <button type="button" class="secondary" id="cancelModal">Annuler</button>
        <button type="submit">${existing?'Enregistrer':'Créer'}</button>
      </div>
    </form>`;
  showModal();
  const linesEl = $('#invLines');
  function renderLine(l, i) {
    const div = document.createElement('div');
    div.className = 'card';
    div.innerHTML = `
      <div class="row">
        <label style="flex:1">Description <input name="label-${i}" value="${l.label||''}"></label>
        <label>Qté <input type="number" step="1" name="qty-${i}" value="${l.qty||1}"></label>
        <label>Unité <input name="unit-${i}" value="${l.unit||'u'}"></label>
        <label>PU <input type="number" step="0.01" name="price-${i}" value="${l.unitPrice||0}"></label>
        <button type="button" data-i="${i}" class="danger removeLine">Suppr.</button>
      </div>`;
    linesEl.appendChild(div);
  }
  linesEl.innerHTML='';
  lines.forEach(renderLine);
  $('#addLine').addEventListener('click', () => {
    renderLine({label:'', qty:1, unit:'u', unitPrice:0}, linesEl.children.length);
  });
  linesEl.addEventListener('click', (e) => {
    if (e.target.classList.contains('removeLine')) {
      const i = parseInt(e.target.getAttribute('data-i'),10);
      linesEl.removeChild(linesEl.children[i]);
    }
  });

  $('#cancelModal').addEventListener('click', hideModal);
  $('#invForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const vals = Object.fromEntries(f.entries());
    const lineCount = linesEl.children.length;
    const lines = [];
    for (let i=0;i<lineCount;i++) {
      const row = linesEl.children[i];
      lines.push({
        label: row.querySelector(`[name="label-${i}"]`).value,
        qty: parseFloat(row.querySelector(`[name="qty-${i}"]`).value||'1'),
        unit: row.querySelector(`[name="unit-${i}"]`).value||'u',
        unitPrice: parseFloat(row.querySelector(`[name="price-${i}"]`).value||'0')
      });
    }
    const sub = lines.reduce((s,l)=> s + (l.qty*l.unitPrice), 0);
    const tps = sub * (state.settings.taxes.TPS/100);
    const tvq = (sub + tps) * (state.settings.taxes.TVQ/100);
    const total = sub + tps + tvq;
    const payload = {
      number: vals.number || nextInvoiceNumber(),
      date: vals.date ? new Date(vals.date).toISOString() : new Date().toISOString(),
      clientId: vals.clientId,
      lines, taxes: state.settings.taxes, applyTSH, total, paid: vals.paid==='true'
    };
    if (existing) await api.update('invoices', existing.id, payload);
    else await api.insert('invoices', payload);
    hideModal(); loadAll();
  });
}

function showInvoice(inv) {
  const tpl = $('#invoice-template').content.cloneNode(true);
  const s = state.settings;
  tpl.querySelector('#inv-est-name').textContent = s.etablissment.nom;
  tpl.querySelector('#inv-est-addr').textContent = s.etablissment.adresse;
  tpl.querySelector('#inv-est-phone').textContent = s.etablissment.telephone;
  tpl.querySelector('#inv-est-email').textContent = s.etablissment.courriel;
  tpl.querySelector('#inv-number').textContent = inv.number;
  tpl.querySelector('#inv-date').textContent = inv.date.slice(0,10);
  const c = state.clients.find(x=>x.id===inv.clientId);
  tpl.querySelector('#inv-client-name').textContent = c?c.name:'';
  tpl.querySelector('#inv-client-contact').textContent = [c?.phone, c?.email, c?.address].filter(Boolean).join(' • ');
  const tbody = tpl.querySelector('#inv-lines');
  let sub = 0;
  inv.lines.forEach(l => {
    const tr = document.createElement('tr');
    const total = (l.qty||0) * (l.unitPrice||0);
    sub += total;
    tr.innerHTML = `<td>${l.label}</td><td>${l.qty}</td><td>${fmt.format(l.unitPrice)}</td><td>${fmt.format(total)}</td>`;
    tbody.appendChild(tr);
  });
  const tps = sub * (s.taxes.TPS/100);
  const tvq = (sub + tps) * (s.taxes.TVQ/100);
  tpl.querySelector('#inv-sub').textContent = fmt.format(sub);
  tpl.querySelector('#inv-tps').textContent = fmt.format(tps);
  tpl.querySelector('#inv-tvq').textContent = fmt.format(tvq);
  tpl.querySelector('#inv-total').textContent = fmt.format(sub + tps + tvq);

  const box = document.createElement('div');
  box.className = 'card';
  box.appendChild(tpl);
  const modalBody = $('#modalBody');
  $('#modalTitle').textContent = 'Facture ' + inv.number;
  modalBody.innerHTML = '';
  modalBody.appendChild(box);
  showModal();
  $('#printInvoice').addEventListener('click', () => {
    window.print();
    // Alternatively: api.printCurrent();
  });
}

// ---------- Settings ----------
function renderSettings() {
  const s = state.settings;
  const form = $('#settingsForm');
  form.nom.value = s.etablissment.nom;
  form.adresse.value = s.etablissment.adresse;
  form.telephone.value = s.etablissment.telephone;
  form.courriel.value = s.etablissment.courriel;
  form.TPS.value = s.taxes.TPS;
  form.TVQ.value = s.taxes.TVQ;
  form.devise.value = state.settings.devise || 'CAD';
}
$('#settingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const upd = {
    etablissment: {
      nom: f.nom.value, adresse: f.adresse.value, telephone: f.telephone.value, courriel: f.courriel.value
    },
    taxes: { TPS: parseFloat(f.TPS.value||'5'), TVQ: parseFloat(f.TVQ.value||'9.975'), TSH: parseFloat(f.TSH.value||'3.5') },
    devise: f.devise.value || 'CAD'
  };
  await api.update('settings', state.settings.id, upd);
  loadAll();
});

// ---------- Modal helpers ----------
function showModal() { $('#modal').classList.remove('hidden'); }
function hideModal() { $('#modal').classList.add('hidden'); }

$('#modalClose').addEventListener('click', hideModal);
$('#modal').addEventListener('click', (e) => { if (e.target.id==='modal') hideModal(); });

// Start
loadAll();

/* ===============================
   Prototipo SPA sin backend
   Guardado en localStorage
   IDs autoincrementales por tipo
   =============================== */

const LS_KEY = 'hospital-prototipo';

/* ===============================
   FUNCIONES DE UTILIDAD
   =============================== */

// Generador autoincremental persistente
function nextId(type) {
  const key = `seq_${type}`;
  let current = Number(localStorage.getItem(key) || 0);
  current += 1;
  localStorage.setItem(key, current);
  return current;
}

// Cargar o crear estado inicial
function loadState() {
  try { return JSON.parse(localStorage.getItem(LS_KEY)); }
  catch { return null; }
}

function saveState() {
  localStorage.setItem(LS_KEY, JSON.stringify(state));
}

/* ===============================
   ESTADO INICIAL Y SEED
   =============================== */

const state = loadState() || seedState();
saveState();

function seedState() {
  const meds = [
    { id: nextId('med'), code: 'ATC-A10BA02', system: 'ATC', name: 'Metformin 850 mg', form: 'tableta', isActive: true },
    { id: nextId('med'), code: 'ATC-C09AA05', system: 'ATC', name: 'Enalapril 10 mg', form: 'tableta', isActive: true },
    { id: nextId('med'), code: 'LOCAL-ABX-001', system: 'LOCAL', name: 'Amoxicilina 500 mg', form: 'cápsula', isActive: true }
  ];

  const inventory = [
    { id: nextId('inv'), medicationCodeId: meds[0].id, quantity: 120, updatedAt: new Date().toISOString() },
    { id: nextId('inv'), medicationCodeId: meds[1].id, quantity: 60, updatedAt: new Date().toISOString() },
    { id: nextId('inv'), medicationCodeId: meds[2].id, quantity: 30, updatedAt: new Date().toISOString() }
  ];

  return {
    patients: [],
    labOrders: [],
    labResults: [],
    meds,
    inventory,
    dispenses: [],
    claims: [],
    claimItems: []
  };
}

/* ===============================
   UTILIDADES DE INTERFAZ
   =============================== */
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const $ = (sel, root = document) => root.querySelector(sel);

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  el.classList.add('show');
  setTimeout(() => {
    el.classList.remove('show');
    el.classList.add('hidden');
  }, 1800);
}

// Mapa de títulos en español para las rutas
const TITLE_MAP = {
  dashboard: "Dashboard",
  his: "HISTORIA (Pacientes)",
  lab: "Laboratorio",
  pharmacy: "Farmacia",
  billing: "Facturación"
};

// setTitle acepta el nombre de la ruta y escribe el título traducido
function setTitle(routeName) {
  const title = TITLE_MAP[routeName] || routeName || '';
  $('#view-title').textContent = title;
}

function routeTo(name) {
  $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.route === name));
  $$('.view').forEach(v => v.classList.add('hidden'));
  $(`#view-${name}`).classList.remove('hidden');
  setTitle(name);
  if (name === 'dashboard') renderDashboard();
  if (name === 'his') renderHISList();
  if (name === 'lab') renderLabOrders();
  if (name === 'pharmacy') { renderMeds(); renderInventory(); fillDispenseSelect(); }
  if (name === 'billing') renderBillingActive();
}

/* ===============================
   DASHBOARD
   =============================== */
function renderDashboard() {
  $('#m-patients').textContent = state.patients.length;
  $('#m-laborders').textContent = state.labOrders.length;
  $('#m-claims').textContent = state.claims.length;

  const tbody = $('#tbl-low-inventory tbody');
  tbody.innerHTML = '';
  const low = state.inventory.filter(i => i.quantity <= 30);
  low.forEach(i => {
    const m = state.meds.find(x => x.id === i.medicationCodeId);
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${m?.name || '?'}</td><td>${m?.code || ''}</td><td>${i.quantity}</td>`;
    tbody.appendChild(tr);
  });
}

/* ===============================
   HIS – PACIENTES
   =============================== */
function normalizeName(s) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function mpiMatch(input) {
  // Buscar por documento
  if (input.nationalId) {
    const hit = state.patients.find(p => p.nationalId && p.nationalId === input.nationalId);
    if (hit) return hit;
  }
  // Buscar por nombre+apellido+fecha
  return state.patients.find(p =>
    normalizeName(p.firstName) === normalizeName(input.firstName) &&
    normalizeName(p.lastName) === normalizeName(input.lastName) &&
    (p.birthDate || '') === (input.birthDate || '')
  );
}

function renderHISList() {
  const q = $('#his-q').value.trim().toLowerCase();
  const rows = state.patients
    .filter(p => !q || [p.firstName, p.lastName, p.nationalId, p.mrn]
      .some(v => (v || '').toLowerCase().includes(q)))
    .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
    .slice(0, 100);

  const tbody = $('#his-table tbody');
  tbody.innerHTML = '';
  rows.forEach(p => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${p.lastName || ''}</td><td>${p.firstName || ''}</td>
                    <td>${p.nationalId || ''}</td><td>${p.birthDate || ''}</td>`;
    tbody.appendChild(tr);
  });
}

$('#his-btn-search').addEventListener('click', renderHISList);

$('#his-form').addEventListener('submit', e => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const input = Object.fromEntries(fd.entries());
  const m = mpiMatch(input);

  if (m) {
    toast('Paciente existente (MPI – sin duplicar)');
  } else {
    const p = { id: nextId('patient'), createdAt: new Date().toISOString(), ...input };
    state.patients.push(p);
    saveState();
    toast('Paciente creado con ID ' + p.id);
  }
  e.target.reset();
  renderHISList();
  renderDashboard();
});

/* ===============================
   LABORATORIO
   =============================== */
function renderLabOrders() {
  const pid = $('#lab-pid').value.trim();
  const rows = state.labOrders
    .filter(o => !pid || o.patientId == pid)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 100);
  const tbody = $('#lab-table tbody');
  tbody.innerHTML = '';
  rows.forEach(o => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${o.createdAt.slice(0, 16).replace('T', ' ')}</td>
                    <td>${o.code}</td><td>${o.display}</td><td>${o.status}</td>`;
    tbody.appendChild(tr);
  });
}

$('#lab-btn-list').addEventListener('click', renderLabOrders);

$('#lab-form-order').addEventListener('submit', e => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const o = Object.fromEntries(fd.entries());
  const order = { id: nextId('labOrder'), createdAt: new Date().toISOString(), status: 'ordered', ...o };
  state.labOrders.push(order);
  saveState();
  toast(`Orden #${order.id} creada`);
  e.target.reset();
  renderLabOrders();
  renderDashboard();
});

$('#lab-form-result').addEventListener('submit', e => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const r = Object.fromEntries(fd.entries());
  const result = { id: nextId('labResult'), observedAt: new Date().toISOString(), status: 'final', ...r };
  state.labResults.push(result);
  const o = state.labOrders.find(x => x.id == result.labOrderId);
  if (o) o.status = 'final';
  saveState();
  toast('Resultado agregado (Orden ' + result.labOrderId + ')');
  e.target.reset();
  renderLabOrders();
  renderDashboard();
});

/* ===============================
   FARMACIA
   =============================== */
function medById(id) { return state.meds.find(m => m.id == id); }

function renderMeds() {
  const tbody = $('#pharm-meds tbody');
  tbody.innerHTML = '';
  state.meds.filter(m => m.isActive).forEach(m => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${m.name}</td><td>${m.code}</td><td>${m.form}</td>`;
    tbody.appendChild(tr);
  });
}

function renderInventory() {
  const tbody = $('#pharm-inventory tbody');
  tbody.innerHTML = '';
  state.inventory.forEach(i => {
    const m = medById(i.medicationCodeId);
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${m?.name || '?'}</td><td>${m?.code || ''}</td><td>${i.quantity}</td>`;
    tbody.appendChild(tr);
  });
}

function fillDispenseSelect() {
  const sel = $('#pharm-dispense select[name="medicationCodeId"]');
  if (!sel) return;
  sel.innerHTML = `<option value="">-- Medicamento --</option>`;
  state.meds.filter(m => m.isActive).forEach(m => {
    const opt = document.createElement('option');
    opt.value = m.id;
    opt.textContent = m.name;
    sel.appendChild(opt);
  });
}

$('#pharm-dispense').addEventListener('submit', e => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const body = Object.fromEntries(fd.entries());
  body.quantity = Number(body.quantity || 0);

  const inv = state.inventory.find(i => i.medicationCodeId == body.medicationCodeId);
  if (!inv || inv.quantity < body.quantity) {
    toast('Stock insuficiente');
    return;
  }

  inv.quantity -= body.quantity;
  inv.updatedAt = new Date().toISOString();
  state.dispenses.push({ id: nextId('disp'), ...body, when: new Date().toISOString() });
  saveState();
  toast('Dispensación registrada');
  e.target.reset();
  renderInventory();
  renderDashboard();
});

/* ===============================
   FACTURACIÓN
   =============================== */
let activeClaimId = null;

function fmt(n) {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' }).format(n);
}

function renderBillingActive() {
  const info = $('#bill-active');
  const form = $('#bill-item');
  const table = $('#bill-table');
  const tfoot = $('#bill-total');
  const btnSubmit = $('#bill-submit');

  if (!activeClaimId) {
    info.textContent = 'No hay reclamación activa.';
    form.classList.add('hidden');
    table.classList.add('hidden');
    btnSubmit.classList.add('hidden');
    return;
  }

  const claim = state.claims.find(c => c.id == activeClaimId);
  info.textContent = `ID: ${claim.id} — Estado: ${claim.status} — Paciente: ${claim.patientId}`;
  form.classList.remove('hidden');
  table.classList.remove('hidden');
  btnSubmit.classList.remove('hidden');

  const tbody = table.querySelector('tbody');
  tbody.innerHTML = '';
  const items = state.claimItems.filter(i => i.claimId == activeClaimId);
  const total = items.reduce((s, i) => s + i.qty * i.unitPrice, 0);
  items.forEach(i => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${i.code}</td><td>${i.description}</td>
                    <td>${i.qty}</td><td>${fmt(i.unitPrice)}</td><td>${fmt(i.qty * i.unitPrice)}</td>`;
    tbody.appendChild(tr);
  });
  tfoot.textContent = fmt(total);
}

$('#bill-new').addEventListener('submit', e => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const { patientId } = Object.fromEntries(fd.entries());
  const claim = { id: nextId('claim'), patientId, status: 'draft', total: 0, createdAt: new Date().toISOString() };
  state.claims.push(claim);
  activeClaimId = claim.id;
  saveState();
  toast('Reclamación #' + claim.id + ' creada');
  e.target.reset();
  renderBillingActive();
  renderDashboard();
});

$('#bill-item').addEventListener('submit', e => {
  e.preventDefault();
  if (!activeClaimId) return;
  const fd = new FormData(e.target);
  const body = Object.fromEntries(fd.entries());
  const item = {
    id: nextId('claimItem'),
    claimId: activeClaimId,
    code: body.code,
    description: body.description,
    qty: Number(body.qty || 1),
    unitPrice: Number(body.unitPrice || 0)
  };
  state.claimItems.push(item);
  saveState();
  e.target.reset();
  toast('Ítem agregado');
  renderBillingActive();
  renderDashboard();
});

$('#bill-submit').addEventListener('click', () => {
  if (!activeClaimId) return;
  const c = state.claims.find(x => x.id == activeClaimId);
  c.status = 'submitted';
  saveState();
  toast('Reclamación enviada');
  renderBillingActive();
  renderDashboard();
});

/* ===============================
   NAVEGACIÓN Y RESET
   =============================== */
$$('.nav-item[data-route]').forEach(btn => {
  btn.addEventListener('click', () => routeTo(btn.dataset.route));
});

$('#btn-reset').addEventListener('click', () => {
  if (confirm('Esto borrará todos los datos locales y reiniciará los IDs. ¿Continuar?')) {
    localStorage.clear();
    location.reload();
  }
});

routeTo('dashboard');
renderDashboard();


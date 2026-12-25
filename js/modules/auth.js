// ============================================================
// AUTH — Login, logout, change PIN, employee management, account modal
// ============================================================

import * as api from '../core/api.js';
import * as state from '../core/state.js';
import { emit, on } from '../core/events.js';
import { renderIcon } from '../components/icon.js';
import { escapeHtml } from '../core/utils.js';
import { toastError, toastSuccess } from '../components/toast.js';
import { openModal, closeModal } from '../components/modal.js';
import { confirm } from '../components/confirm.js';

const DEFAULT_EMPLOYEES = ['Santi', 'Tinna'];
let selectedRole = 'karyawan';

// ============================================================
// INIT
// ============================================================

export function init() {
  document.getElementById('loginForm')?.addEventListener('submit', handleSubmit);
  document.getElementById('roleBtnKaryawan')?.addEventListener('click', () => setRole('karyawan'));
  document.getElementById('roleBtnAdmin')?.addEventListener('click', () => setRole('admin'));
  document.getElementById('loginEmployeeSelect')?.addEventListener('change', handleEmployeeChange);

  document.getElementById('roleBadgeBtn')?.addEventListener('click', openAccountModal);
  document.getElementById('logoutBtn')?.addEventListener('click', logout);

  populateEmployees();
  updateRoleBadge();

  // Update role badge when session changes
  on('auth:login-success', updateRoleBadge);
  on('auth:logout', updateRoleBadge);
}

// ============================================================
// LOGIN SCREEN
// ============================================================

function getEmployees() {
  const cached = state.get('employees');
  if (Array.isArray(cached) && cached.length > 0) return cached;
  return DEFAULT_EMPLOYEES;
}

function populateEmployees() {
  const select = document.getElementById('loginEmployeeSelect');
  if (!select) return;
  const employees = getEmployees();
  select.innerHTML = [
    ...employees.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`),
    '<option value="__other__">Lainnya...</option>'
  ].join('');
  handleEmployeeChange();
}

function handleEmployeeChange() {
  const select = document.getElementById('loginEmployeeSelect');
  const otherGroup = document.getElementById('loginOtherEmployeeGroup');
  const otherInput = document.getElementById('loginOtherEmployeeInput');
  if (!select || !otherGroup) return;

  const isOther = select.value === '__other__';
  otherGroup.hidden = !isOther;
  if (otherInput) {
    otherInput.required = isOther;
    if (!isOther) otherInput.value = '';
  }
}

function setRole(role) {
  selectedRole = role === 'admin' ? 'admin' : 'karyawan';
  document.getElementById('roleBtnKaryawan')?.classList.toggle('active', selectedRole === 'karyawan');
  document.getElementById('roleBtnAdmin')?.classList.toggle('active', selectedRole === 'admin');
  document.getElementById('roleBtnKaryawan')?.setAttribute('aria-selected', String(selectedRole === 'karyawan'));
  document.getElementById('roleBtnAdmin')?.setAttribute('aria-selected', String(selectedRole === 'admin'));

  const empGroup = document.getElementById('loginEmployeeGroup');
  const pinLabel = document.getElementById('loginPinLabel');
  const pinInput = document.getElementById('loginPinInput');
  const errEl = document.getElementById('loginError');

  if (empGroup) empGroup.style.display = selectedRole === 'karyawan' ? 'block' : 'none';
  if (pinLabel) pinLabel.textContent = selectedRole === 'admin' ? 'PIN Admin' : 'PIN Karyawan';
  if (pinInput) pinInput.value = '';
  if (errEl) errEl.textContent = '';

  setTimeout(() => pinInput?.focus(), 50);
}

async function handleSubmit(e) {
  e.preventDefault();
  const pinInput = document.getElementById('loginPinInput');
  const errEl = document.getElementById('loginError');
  const submitBtn = document.getElementById('loginSubmitBtn');
  const pin = pinInput.value.trim();

  if (!pin) {
    if (errEl) errEl.textContent = 'PIN wajib diisi';
    return;
  }

  let name = '';
  if (selectedRole === 'karyawan') {
    const select = document.getElementById('loginEmployeeSelect');
    const otherInput = document.getElementById('loginOtherEmployeeInput');
    if (select.value === '__other__') {
      name = otherInput.value.trim();
      if (!name) {
        if (errEl) errEl.textContent = 'Nama petugas wajib diisi';
        otherInput.focus();
        return;
      }
    } else {
      name = select.value;
    }
  }

  if (errEl) errEl.textContent = '';
  submitBtn.disabled = true;
  const originalHtml = submitBtn.innerHTML;
  submitBtn.innerHTML = `<span class="icon-slot">${renderIcon('loader', { size: 18 })}</span><span>Memuat...</span>`;

  try {
    const result = await api.auth.login(selectedRole, pin, name);

    state.set('session', {
      token: result.token,
      user: result.user,
      expiresAt: result.expiresAt,
      loginAt: new Date().toISOString()
    });

    // Sinkronkan daftar karyawan terbaru dari server
    if (Array.isArray(result.employees) && result.employees.length > 0) {
      state.set('employees', result.employees);
      populateEmployees();
    } else if (selectedRole === 'karyawan' && name) {
      const cached = getEmployees();
      if (!cached.some(n => n.toLowerCase() === name.toLowerCase())) {
        state.set('employees', [...cached, name]);
      }
    }

    pinInput.value = '';
    toastSuccess(`Selamat datang, ${result.user.name}`);
    emit('auth:login-success', result.user);
  } catch (err) {
    if (errEl) errEl.textContent = err.message || 'Login gagal. Periksa PIN dan koneksi.';
    pinInput.select();
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = originalHtml;
  }
}

// ============================================================
// LOGOUT
// ============================================================

export async function logout() {
  try {
    await api.auth.logout();
  } catch (e) {
    console.warn('[auth] logout API error (diabaikan):', e);
  }
  state.clear('session');
  emit('auth:logout');
  showLoginScreen();
  toastSuccess('Anda telah keluar');
}

export function showLoginScreen() {
  const loginEl = document.getElementById('loginOverlay');
  const appEl = document.getElementById('appShell');
  if (loginEl) loginEl.hidden = false;
  if (appEl) appEl.hidden = true;
  const pinInput = document.getElementById('loginPinInput');
  if (pinInput) pinInput.value = '';
  const errEl = document.getElementById('loginError');
  if (errEl) errEl.textContent = '';
  setRole('karyawan');
}

export function showAppShell() {
  const loginEl = document.getElementById('loginOverlay');
  const appEl = document.getElementById('appShell');
  if (loginEl) loginEl.hidden = true;
  if (appEl) appEl.hidden = false;
}

// ============================================================
// ROLE BADGE
// ============================================================

function updateRoleBadge() {
  const badge = document.getElementById('roleBadgeBtn');
  const textEl = document.getElementById('roleBadgeText');
  if (!badge || !textEl) return;

  const session = state.get('session');
  if (!session) {
    badge.classList.remove('is-admin');
    textEl.textContent = 'Karyawan';
    return;
  }

  const isAdmin = session.user?.role === 'admin';
  badge.classList.toggle('is-admin', isAdmin);
  textEl.textContent = session.user?.name || 'User';
}

// ============================================================
// ACCOUNT MODAL — Change PIN, employee management
// ============================================================

export function openAccountModal() {
  const session = state.get('session');
  if (!session) return;

  const isAdmin = session.user?.role === 'admin';
  const roleLabel = isAdmin ? 'Admin (Pengatur Data Penuh)' : 'Karyawan (Kasir & Operasional)';

  const adminSectionHtml = isAdmin ? `
    <hr style="margin:16px 0;">
    <h4 style="font-size:0.9375rem; margin-bottom:12px;">Ganti PIN</h4>
    <div class="form-field">
      <label for="settingAdminPin">PIN Admin Baru (kosongkan jika tetap)</label>
      <input type="password" inputmode="numeric" id="settingAdminPin" placeholder="4–8 digit angka">
    </div>
    <div class="form-field">
      <label for="settingKaryawanPin">PIN Karyawan Baru (kosongkan jika tetap)</label>
      <input type="password" inputmode="numeric" id="settingKaryawanPin" placeholder="4–8 digit angka">
    </div>
    <button type="button" class="btn btn-secondary btn-full" id="savePinBtn">
      <span class="icon-slot">${renderIcon('save', { size: 16 })}</span>
      <span>Simpan Perubahan PIN</span>
    </button>

    <hr style="margin:16px 0;">
    <h4 style="font-size:0.9375rem; margin-bottom:12px;">Daftar Karyawan</h4>
    <div class="form-field" style="display:flex; gap:8px; align-items:flex-end;">
      <div style="flex:1;">
        <label for="newEmployeeInput">Tambah nama kasir</label>
        <input type="text" id="newEmployeeInput" placeholder="Nama karyawan">
      </div>
      <button type="button" class="btn btn-primary" id="addEmployeeBtn" style="padding:10px 16px;">Tambah</button>
    </div>
    <div id="employeeListManager" style="display:flex; flex-wrap:wrap; gap:6px; margin-top:8px;"></div>
  ` : '';

  const content = `
    <div style="padding:12px; background:var(--surface-2); border-radius:10px; margin-bottom:16px;">
      <div class="flex-between" style="margin-bottom:6px;">
        <span class="text-secondary">Petugas Aktif</span>
        <strong>${escapeHtml(session.user?.name || '-')}</strong>
      </div>
      <div class="flex-between">
        <span class="text-secondary">Hak Akses</span>
        <strong>${roleLabel}</strong>
      </div>
    </div>
    ${adminSectionHtml}
  `;

  const modal = openModal({
    title: 'Akun & Hak Akses',
    content,
    dismissible: true,
    actions: [
      { label: 'Tutup', variant: 'outline', onClick: () => {} },
      { label: 'Keluar / Ganti Akun', variant: 'danger', onClick: () => logout() }
    ]
  });

  if (!modal) return;

  if (isAdmin) {
    modal.querySelector('#savePinBtn')?.addEventListener('click', () => savePinSettings(modal));
    modal.querySelector('#addEmployeeBtn')?.addEventListener('click', () => addEmployee(modal));
    renderEmployeeManager(modal);
  }
}

async function savePinSettings(modal) {
  const adminPinInput = modal.querySelector('#settingAdminPin');
  const karyawanPinInput = modal.querySelector('#settingKaryawanPin');
  const newAdminPin = adminPinInput?.value.trim() || '';
  const newKaryawanPin = karyawanPinInput?.value.trim() || '';

  if (!newAdminPin && !newKaryawanPin) {
    toastError('Isi minimal satu kolom PIN baru');
    return;
  }
  if (newAdminPin && !/^\d{4,8}$/.test(newAdminPin)) {
    toastError('PIN Admin harus 4–8 digit angka');
    return;
  }
  if (newKaryawanPin && !/^\d{4,8}$/.test(newKaryawanPin)) {
    toastError('PIN Karyawan harus 4–8 digit angka');
    return;
  }

  try {
    if (newAdminPin) await api.auth.changePin('admin', newAdminPin);
    if (newKaryawanPin) await api.auth.changePin('karyawan', newKaryawanPin);
    toastSuccess('PIN berhasil diperbarui');
    closeModal();
  } catch (e) {
    toastError(`Gagal ubah PIN: ${e.message || e}`);
  }
}

function renderEmployeeManager(modal) {
  const container = modal.querySelector('#employeeListManager');
  if (!container) return;
  const employees = getEmployees();

  container.innerHTML = employees.map(name => `
    <span class="emp-chip" style="
      display: inline-flex; align-items: center; gap: 6px;
      padding: 4px 10px; border-radius: 999px;
      background: var(--surface-2); border: 1px solid var(--border);
      font-size: 0.8125rem;
    ">
      ${escapeHtml(name)}
      ${employees.length > 1 ? `
        <button type="button" data-remove-emp="${escapeHtml(name)}" style="
          color: var(--danger); font-weight: bold; cursor: pointer;
          background: none; border: none; padding: 0; font-size: 0.875rem;
        " aria-label="Hapus ${escapeHtml(name)}">×</button>
      ` : ''}
    </span>
  `).join('');

  container.querySelectorAll('[data-remove-emp]').forEach(btn => {
    btn.addEventListener('click', () => removeEmployee(modal, btn.dataset.removeEmp));
  });
}

async function addEmployee(modal) {
  const input = modal.querySelector('#newEmployeeInput');
  const name = input?.value.trim();
  if (!name) {
    toastError('Nama karyawan tidak boleh kosong');
    return;
  }
  try {
    const res = await api.auth.addEmployee(name);
    const next = Array.isArray(res?.employees) ? res.employees : [...getEmployees(), name];
    state.set('employees', next);
    input.value = '';
    renderEmployeeManager(modal);
    populateEmployees();
    toastSuccess(`Karyawan "${name}" ditambahkan`);
  } catch (e) {
    toastError(`Gagal tambah karyawan: ${e.message || e}`);
  }
}

async function removeEmployee(modal, name) {
  const ok = await confirm({
    title: 'Hapus Karyawan',
    message: `Hapus "${name}" dari daftar karyawan?`,
    confirmLabel: 'Hapus',
    danger: true
  });
  if (!ok) return;

  try {
    await api.auth.removeEmployee(name);
    const cached = getEmployees().filter(n => n !== name);
    state.set('employees', cached);
    renderEmployeeManager(modal);
    populateEmployees();
    toastSuccess(`Karyawan "${name}" dihapus`);
  } catch (e) {
    toastError(`Gagal hapus karyawan: ${e.message || e}`);
  }
}
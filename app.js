const API_URL = https://script.google.com/macros/s/AKfycbx-Ee_dFBDnGsX9oda_-KmaKUmn64YD_Rx7VzRL37VLH7nsWfKy00fIkJFQrZ-HxSJU/exec;

let SESSION = JSON.parse(localStorage.getItem('mutabaah_session') || 'null');
let INDIKATOR_LIST = [];
let CHECKED_IDS = new Set();

async function apiCall(action, payload = {}) {
  const body = { action, token: SESSION ? SESSION.token : '', ...payload };
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body)
  });
  return await res.json();
}

function showView(id) {
  ['view-login', 'view-change-pass', 'view-dashboard'].forEach(v => {
    document.getElementById(v).classList.toggle('hidden', v !== id);
  });
}

document.getElementById('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('login-msg');
  msg.textContent = 'Memeriksa akun...';
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;

  try {
    const res = await apiCall('login', { username, password });
    if (!res.ok) { msg.textContent = res.error || 'Login gagal.'; return; }
    SESSION = res;
    localStorage.setItem('mutabaah_session', JSON.stringify(SESSION));
    msg.textContent = '';
    if (res.wajib_ganti_password) showView('view-change-pass');
    else initDashboard();
  } catch (err) {
    msg.textContent = 'Gagal terhubung ke server. Pastikan URL Web App sudah benar.';
  }
});

document.getElementById('form-change-pass').addEventListener('submit', async (e) => {
  e.preventDefault();
  const newPassword = document.getElementById('new-password').value;
  const res = await apiCall('changePassword', { new_password: newPassword });
  if (!res.ok) { document.getElementById('changepass-msg').textContent = res.error; return; }
  SESSION.wajib_ganti_password = false;
  localStorage.setItem('mutabaah_session', JSON.stringify(SESSION));
  initDashboard();
});

document.getElementById('btn-logout').addEventListener('click', () => {
  localStorage.removeItem('mutabaah_session');
  SESSION = null;
  showView('view-login');
});

async function initDashboard() {
  showView('view-dashboard');
  const u = SESSION.user;
  document.getElementById('user-badge').textContent = `${u.nama} (${u.role.toUpperCase()})`;
  ['panel-santri', 'panel-ortu', 'panel-musyrif', 'panel-admin'].forEach(p => document.getElementById(p).classList.add('hidden'));

  if (u.role === 'santri') {
    document.getElementById('panel-santri').classList.remove('hidden');
    document.getElementById('santri-greeting').textContent = `Assalamu'alaikum, ${u.nama}`;
    document.getElementById('santri-date').textContent = new Date().toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    const res = await apiCall('getSantriDashboard');
    if (res.ok) {
      INDIKATOR_LIST = res.indikator || [];
      CHECKED_IDS = new Set((res.logs_hari_ini || []).map(l => l.indikator_id));
      renderSantriCards();
    }
  } else if (u.role === 'ortu') {
    document.getElementById('panel-ortu').classList.remove('hidden');
    const res = await apiCall('getRingkasanOrtu');
    if (res.ok) {
      document.getElementById('ortu-anak-nama').textContent = `Ringkasan Ibadah: ${res.anak.nama}`;
      document.getElementById('ortu-anak-info').textContent = `Kelas ${res.anak.kelas} • Total Poin Pekan Ini: ${res.total_poin_pekan}`;
      renderOrtuChart(res.grafik || []);
    }
  } else if (u.role === 'musyrif') {
    document.getElementById('panel-musyrif').classList.remove('hidden');
    const res = await apiCall('getBinaan');
    if (res.ok) {
      const box = document.getElementById('musyrif-santri-list');
      box.innerHTML = (res.santri || []).map(s => `
        <div class="list-row">
          <div><strong>${s.nama}</strong> <small>(Kelas ${s.kelas})</small></div>
          <button class="btn-outline" style="color:#0f766e;border-color:#0f766e" onclick="verifikasiSantri('${s.siswa_id}')">Verifikasi Hari Ini</button>
        </div>`).join('');
    }
  } else if (u.role === 'admin') {
    document.getElementById('panel-admin').classList.remove('hidden');
    loadAdminIndikator();
  }
}

function renderSantriCards() {
  const grid = document.getElementById('santri-indikator-list');
  grid.innerHTML = '';
  INDIKATOR_LIST.forEach(ind => {
    const checked = CHECKED_IDS.has(ind.indikator_id);
    const card = document.createElement('div');
    card.className = `ind-card ${checked ? 'checked' : ''}`;
    card.innerHTML = `<div><strong>${ind.nama}</strong><br><small style="color:#64748b">${ind.kategori} • +${ind.poin} poin</small></div><div class="ind-check-circle">${checked ? '✓' : ''}</div>`;
    card.onclick = () => {
      if (CHECKED_IDS.has(ind.indikator_id)) CHECKED_IDS.delete(ind.indikator_id);
      else CHECKED_IDS.add(ind.indikator_id);
      renderSantriCards();
    };
    grid.appendChild(card);
  });
}

document.getElementById('btn-simpan-mutabaah').addEventListener('click', async () => {
  const msg = document.getElementById('santri-status-msg');
  msg.textContent = 'Menyimpan...';
  const res = await apiCall('simpanMutabaah', {
    indikator_ids: Array.from(CHECKED_IDS),
    catatan: document.getElementById('santri-catatan').value
  });
  msg.textContent = res.ok ? 'Alhamdulillah, mutaba\'ah hari ini tersimpan!' : (res.error || 'Gagal menyimpan.');
});

function renderOrtuChart(grafik) {
  new Chart(document.getElementById('chart-ortu'), {
    type: 'bar',
    data: {
      labels: grafik.map(g => g.tanggal),
      datasets: [{ label: 'Poin Harian', data: grafik.map(g => g.poin), backgroundColor: '#0f766e', borderRadius: 6 }]
    },
    options: { scales: { y: { beginAtZero: true } } }
  });
}

async function verifikasiSantri(siswa_id) {
  const res = await apiCall('verifikasi', { siswa_id, status_verifikasi: 'Terverifikasi' });
  alert(res.ok ? 'Berhasil diverifikasi!' : res.error);
}

async function loadAdminIndikator() {
  const res = await apiCall('getIndikator');
  if (!res.ok) return;
  document.getElementById('admin-indikator-list').innerHTML = res.indikator.map(i => `
    <div class="list-row">
      <div><strong>${i.nama}</strong> <small>(${i.kategori} • ${i.poin} poin)</small></div>
      <span>${i.aktif === 'Ya' ? '✅ Aktif' : '⏸️ Nonaktif'}</span>
    </div>`).join('');
}

document.getElementById('form-tambah-indikator').addEventListener('submit', async (e) => {
  e.preventDefault();
  await apiCall('adminKelolaIndikator', {
    sub_action: 'tambah',
    nama: document.getElementById('ind-nama').value,
    kategori: document.getElementById('ind-kategori').value,
    poin: Number(document.getElementById('ind-poin').value)
  });
  e.target.reset();
  loadAdminIndikator();
});

if (SESSION && SESSION.token) {
  if (SESSION.wajib_ganti_password) showView('view-change-pass');
  else initDashboard();
}

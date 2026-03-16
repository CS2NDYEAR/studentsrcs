// ============================================================
// ADMIN DASHBOARD — JS
// ============================================================
import supabaseClient from './supabase-config.js';
import { requireAdmin, getUserProfile, formatDate, statusBadge, typeIcon, showToast, sanitize } from './utils.js';

let session, profile;

// ---- Charts ----
function renderTypeChart(data) {
  const ctx = document.getElementById('chart-by-type')?.getContext('2d');
  if (!ctx) return;
  const types   = ['Concern', 'Appointment', 'Inquiry'];
  const counts  = types.map(t => data.filter(r => r.type === t).length);
  new Chart(ctx, {
    type: 'bar',
    data: {
      labels: types,
      datasets: [{
        label: 'Requests',
        data: counts,
        backgroundColor: ['rgba(0,86,179,0.82)', 'rgba(0,86,179,0.55)', 'rgba(0,86,179,0.35)'],
        borderColor:     ['#0056B3', '#0056B3', '#0056B3'],
        borderWidth: 2,
        borderRadius: 5,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false } },
        y: { grid: { color: '#F1F3F5' }, beginAtZero: true, ticks: { stepSize: 1 } }
      }
    }
  });
}

function renderTimeChart(data) {
  const ctx = document.getElementById('chart-over-time')?.getContext('2d');
  if (!ctx) return;

  // Build last 30 days labels
  const days = [];
  const dayCounts = {};
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    days.push(key);
    dayCounts[key] = 0;
  }
  data.forEach(r => {
    const key = r.created_at?.slice(0, 10);
    if (key && dayCounts[key] !== undefined) dayCounts[key]++;
  });

  const labels = days.map(d => { const dt = new Date(d + 'T00:00:00'); return `${dt.getMonth()+1}/${dt.getDate()}`; });
  const counts = days.map(d => dayCounts[d]);

  new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Requests',
        data: counts,
        borderColor: '#0056B3',
        backgroundColor: 'rgba(0,86,179,0.08)',
        borderWidth: 2,
        tension: 0.4,
        fill: true,
        pointRadius: 3,
        pointBackgroundColor: '#0056B3',
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { maxTicksLimit: 10 } },
        y: { grid: { color: '#F1F3F5' }, beginAtZero: true, ticks: { stepSize: 1 } }
      }
    }
  });
}

// ---- Notification Dropdown ----
function renderRecent(requests) {
  const list = document.getElementById('notif-list');
  const badge = document.getElementById('notif-badge');

  const recent = requests.slice(0, 10);
  if (badge) {
    const newCount = requests.filter(r => {
      const d = new Date(r.created_at);
      return (Date.now() - d.getTime()) < 24 * 60 * 60 * 1000;
    }).length;
    if (newCount > 0) {
      badge.textContent = newCount > 9 ? '9+' : newCount;
      badge.style.display = 'flex';
    }
  }

  if (!recent.length) {
    list.innerHTML = `<div class="notif-empty">No recent activity.</div>`;
    return;
  }

  list.innerHTML = recent.map(r => `
    <a class="notif-item" href="admin-request-detail.html?id=${r.id}">
      <div class="notif-icon-wrap">${typeIcon(r.type)}</div>
      <div class="notif-item-body">
        <div class="notif-item-subject">${sanitize(r.subject)}</div>
        <div class="notif-item-meta">
          ${sanitize(r.user_profiles?.full_name || 'Unknown')} &middot; ${statusBadge(r.status)}
        </div>
        <div class="notif-item-time">${formatDate(r.created_at)}</div>
      </div>
    </a>`).join('');
}

// ---- Init ----
document.addEventListener('DOMContentLoaded', async () => {
  session = await requireAdmin();
  if (!session) return;

  profile = await getUserProfile(session.user.id);
  const name = profile?.full_name || session.user.email;
  document.getElementById('sidebar-name').textContent = name;
  document.getElementById('sidebar-avatar').textContent = name.charAt(0).toUpperCase();

  // Date label
  const now = new Date();
  document.getElementById('dashboard-date').textContent =
    now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  // Fetch all non-deleted requests (no date filter for stats, last 30 days for chart)
  const thirtyAgo = new Date(); thirtyAgo.setDate(thirtyAgo.getDate() - 30);
  const today = new Date().toISOString().slice(0, 10);

  const [{ data: allRequests }, { data: recentData }] = await Promise.all([
    supabaseClient.from('requests').select('*').is('deleted_at', null).gte('created_at', thirtyAgo.toISOString()),
    supabaseClient.from('requests').select('*').is('deleted_at', null).order('created_at', { ascending: false }).limit(50),
  ]);

  const requests = allRequests || [];
  let all = recentData || [];

  // Fetch user profiles separately and merge
  if (all.length) {
    const userIds = [...new Set(all.map(r => r.user_id))];
    const { data: profiles } = await supabaseClient
      .from('user_profiles').select('id, full_name, student_id').in('id', userIds);
    const profileMap = Object.fromEntries((profiles || []).map(p => [p.id, p]));
    all = all.map(r => ({ ...r, user_profiles: profileMap[r.user_id] || null }));
  }

  // Stats
  const count = (status) => all.filter(r => r.status === status).length;
  document.getElementById('stat-pending').textContent     = all.filter(r => r.status === 'Pending').length;
  document.getElementById('stat-inprogress').textContent  = all.filter(r => r.status === 'In Progress').length;
  document.getElementById('stat-resolved').textContent    = all.filter(r => r.status === 'Resolved').length;
  document.getElementById('stat-rejected').textContent    = all.filter(r => r.status === 'Rejected').length;
  document.getElementById('stat-today').textContent   = all.filter(r => r.created_at?.startsWith(today)).length;
  document.getElementById('stat-total').textContent   = all.filter(r => ['Pending','In Progress','Draft'].includes(r.status)).length;
  document.getElementById('stat-concerns').textContent    = all.filter(r => r.type === 'Concern').length;
  document.getElementById('stat-appointments').textContent = all.filter(r => r.type === 'Appointment').length;

  renderTypeChart(requests);
  renderTimeChart(requests);
  renderRecent(all);

  // Bell toggle
  const bell = document.getElementById('notif-bell');
  const dropdown = document.getElementById('notif-dropdown');
  bell?.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = dropdown.style.display === 'none' ? 'block' : 'none';
    dropdown.style.display = open;
  });
  document.addEventListener('click', (e) => {
    if (!dropdown?.contains(e.target) && e.target !== bell) {
      if (dropdown) dropdown.style.display = 'none';
    }
  });
  document.getElementById('dash-loading').style.display  = 'none';
  document.getElementById('dash-content').style.display  = 'block';

  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    await supabaseClient.auth.signOut();
    window.location.href = 'index.html';
  });
});

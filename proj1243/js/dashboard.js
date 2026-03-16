// ============================================================
// STUDENT DASHBOARD — My Requests
// ============================================================
import supabaseClient from './supabase-config.js';
import { requireAuth, getUserProfile, formatDate, statusBadge, typeIcon, showToast, debounce, sanitize } from './utils.js';

const PAGE_SIZE = 10;
let currentPage = 1;
let totalCount   = 0;
let allRequests  = [];
let session, profile;

// ---- Render Helpers ----
function renderTable(requests) {
  const tbody = document.getElementById('requests-tbody');
  if (!requests.length) {
    document.getElementById('requests-table-wrapper').style.display = 'none';
    document.getElementById('requests-empty').style.display = 'flex';
    document.getElementById('pagination').innerHTML = '';
    return;
  }
  document.getElementById('requests-empty').style.display = 'none';
  document.getElementById('requests-table-wrapper').style.display = 'block';

  tbody.innerHTML = requests.map(r => `
    <tr class="row-link" data-id="${r.id}" style="cursor:pointer;">
      <td>${typeIcon(r.type)}</td>
      <td>
        <div style="font-weight:500; color:var(--color-text);">${sanitize(r.subject)}</div>
        <div style="font-size:var(--text-xs); color:var(--color-text-muted);">#${sanitize(r.id.slice(0,8).toUpperCase())}</div>
      </td>
      <td><span class="text-sm text-secondary">${sanitize(r.category || '—')}</span></td>
      <td>${statusBadge(r.status)}</td>
      <td><span class="text-sm text-secondary">${formatDate(r.created_at)}</span></td>
      <td><span class="text-sm text-secondary">${formatDate(r.updated_at)}</span></td>
      <td>
        <a href="view-request.html?id=${r.id}" class="btn btn-ghost btn-sm btn-icon" title="View details"
           onclick="event.stopPropagation()">
          <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
        </a>
      </td>
    </tr>
  `).join('');

  // Row click → view
  tbody.querySelectorAll('tr.row-link').forEach(row => {
    row.addEventListener('click', () => {
      window.location.href = `view-request.html?id=${row.dataset.id}`;
    });
  });
}

function renderPagination() {
  const total = Math.ceil(totalCount / PAGE_SIZE);
  const el = document.getElementById('pagination');
  if (total <= 1) { el.innerHTML = ''; return; }

  let html = `<button class="page-btn" id="prev-btn" ${currentPage === 1 ? 'disabled' : ''}>
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
  </button>`;

  for (let i = 1; i <= total; i++) {
    if (i === 1 || i === total || (i >= currentPage - 1 && i <= currentPage + 1)) {
      html += `<button class="page-btn ${i === currentPage ? 'active' : ''}" data-page="${i}">${i}</button>`;
    } else if (i === currentPage - 2 || i === currentPage + 2) {
      html += `<span style="padding:0 4px; color:var(--color-text-muted);">…</span>`;
    }
  }

  html += `<button class="page-btn" id="next-btn" ${currentPage === total ? 'disabled' : ''}>
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>
  </button>`;

  el.innerHTML = html;

  document.getElementById('prev-btn')?.addEventListener('click', () => { currentPage--; fetchRequests(); });
  document.getElementById('next-btn')?.addEventListener('click', () => { currentPage++; fetchRequests(); });
  el.querySelectorAll('button[data-page]').forEach(btn => {
    btn.addEventListener('click', () => { currentPage = parseInt(btn.dataset.page); fetchRequests(); });
  });
}

// ---- Fetch from Supabase ----
async function fetchRequests() {
  document.getElementById('requests-loading').style.display = 'flex';
  document.getElementById('requests-table-wrapper').style.display = 'none';
  document.getElementById('requests-empty').style.display = 'none';

  const search     = document.getElementById('search-input').value.trim();
  const filterStatus = document.getElementById('filter-status').value;
  const filterType   = document.getElementById('filter-type').value;
  const sortOrder    = document.getElementById('sort-order').value;
  const dateFrom     = document.getElementById('filter-date-from').value;
  const dateTo       = document.getElementById('filter-date-to').value;

  let query = supabaseClient
    .from('requests')
    .select('*', { count: 'exact' })
    .eq('user_id', session.user.id)
    .is('deleted_at', null)
    .order('created_at', { ascending: sortOrder === 'asc' })
    .range((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE - 1);

  if (search) query = query.or(`subject.ilike.%${search}%`);
  if (filterStatus) query = query.eq('status', filterStatus);
  if (filterType)   query = query.eq('type', filterType);
  if (dateFrom) query = query.gte('created_at', dateFrom);
  if (dateTo)   query = query.lte('created_at', dateTo + 'T23:59:59');

  const { data, count, error } = await query;
  document.getElementById('requests-loading').style.display = 'none';

  if (error) { showToast('Failed to load requests.', 'error'); return; }
  allRequests = data || [];
  totalCount  = count || 0;
  renderTable(allRequests);
  renderPagination();
}

// ---- Init ----
document.addEventListener('DOMContentLoaded', async () => {
  session = await requireAuth();
  if (!session) return;

  profile = await getUserProfile(session.user.id);
  if (profile) {
    const name = profile.full_name || session.user.email;
    document.getElementById('sidebar-name').textContent = name;
    document.getElementById('sidebar-id').textContent   = profile.student_id || 'Student';
    document.getElementById('sidebar-avatar').textContent = name.charAt(0).toUpperCase();
  }

  // Fetch
  await fetchRequests();

  // Filters
  const onFilter = debounce(() => { currentPage = 1; fetchRequests(); }, 350);
  document.getElementById('search-input').addEventListener('input', onFilter);
  document.getElementById('filter-status').addEventListener('change', () => { currentPage = 1; fetchRequests(); });
  document.getElementById('filter-type').addEventListener('change', () => { currentPage = 1; fetchRequests(); });
  document.getElementById('sort-order').addEventListener('change', () => { currentPage = 1; fetchRequests(); });
  document.getElementById('filter-date-from').addEventListener('change', () => { currentPage = 1; fetchRequests(); });
  document.getElementById('filter-date-to').addEventListener('change', () => { currentPage = 1; fetchRequests(); });

  // Logout
  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    await supabaseClient.auth.signOut();
    window.location.href = 'index.html';
  });
});

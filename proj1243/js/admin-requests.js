// ============================================================
// ADMIN REQUESTS INBOX — JS
// ============================================================
import supabaseClient from './supabase-config.js';
import { requireAdmin, getUserProfile, formatDate, statusBadge, typeIcon, showToast, exportToCSV, sanitize, debounce } from './utils.js';

const PAGE_SIZE = 20;
let currentPage = 1;
let totalCount   = 0;
let selectedIds  = new Set();
let allFiltered  = [];

const $ = id => document.getElementById(id);

// ---- Helpers ------------------------------------------------
function getFilters() {
  return {
    search:   $('search-input').value.trim(),
    status:   $('filter-status').value,
    type:     $('filter-type').value,
    year:     $('filter-year').value,
    dateFrom: $('filter-date-from').value,
    dateTo:   $('filter-date-to').value,
    sort:     $('sort-select').value,
  };
}

// ---- Fetch --------------------------------------------------
async function fetchRequests() {
  $('table-loading').style.display = 'block';
  $('table-wrapper').style.display = 'none';
  $('table-empty').style.display    = 'none';

  const f = getFilters();
  const [col, dir] = f.sort.split('-');

  let query = supabaseClient
    .from('requests')
    .select('*', { count: 'exact' })
    .is('deleted_at', null)
    .order(col, { ascending: dir === 'asc' });

  if (f.status) query = query.eq('status', f.status);
  if (f.type)   query = query.eq('type', f.type);
  if (f.dateFrom) query = query.gte('created_at', f.dateFrom + 'T00:00:00');
  if (f.dateTo)   query = query.lte('created_at', f.dateTo   + 'T23:59:59');
  if (f.search)   query = query.ilike('subject', `%${f.search}%`);

  const from = (currentPage - 1) * PAGE_SIZE;
  query = query.range(from, from + PAGE_SIZE - 1);

  const { data, count, error } = await query;

  $('table-loading').style.display = 'none';

  if (error) { showToast('Failed to load requests.', 'error'); return; }

  let rows = data || [];

  // Fetch user profiles separately and merge
  if (rows.length) {
    const userIds = [...new Set(rows.map(r => r.user_id))];
    const { data: profiles } = await supabaseClient
      .from('user_profiles')
      .select('id, full_name, student_id, year_level')
      .in('id', userIds);
    const profileMap = Object.fromEntries((profiles || []).map(p => [p.id, p]));
    rows = rows.map(r => ({ ...r, user_profiles: profileMap[r.user_id] || null }));
  }

  if (f.year) rows = rows.filter(r => r.user_profiles?.year_level === f.year);

  allFiltered = rows;
  totalCount  = count || 0;
  selectedIds = new Set();
  updateBulkBar();

  renderTable(rows);
  renderPagination();
}

// ---- Render -------------------------------------------------
function renderTable(rows) {
  if (!rows.length) {
    $('table-empty').style.display   = 'block';
    $('table-wrapper').style.display = 'none';
    return;
  }
  $('table-wrapper').style.display = 'block';

  $('requests-tbody').innerHTML = rows.map(r => {
    const profile = r.user_profiles || {};
    return `
    <tr data-id="${r.id}" class="row-link">
      <td style="padding-left:var(--space-4);" onclick="event.stopPropagation()">
        <input type="checkbox" class="row-check" data-id="${r.id}" ${selectedIds.has(r.id) ? 'checked' : ''} />
      </td>
      <td>
        <span class="text-mono text-sm">#${r.id.slice(0,8).toUpperCase()}</span>
      </td>
      <td>
        <div class="font-medium">${sanitize(profile.full_name || '—')}</div>
        <div class="text-sm text-secondary">${sanitize(profile.student_id || '')}</div>
      </td>
      <td><span class="text-sm">${sanitize(profile.year_level || '—')}</span></td>
      <td>${typeIcon(r.type)}</td>
      <td>
        <div class="font-medium" style="max-width:260px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${sanitize(r.subject)}</div>
        <div class="text-sm text-secondary">${sanitize(r.category || '')}</div>
      </td>
      <td>${statusBadge(r.status)}</td>
      <td><span class="text-sm text-secondary">${formatDate(r.created_at)}</span></td>
    </tr>`;
  }).join('');

  // Row click → detail page
  $('requests-tbody').querySelectorAll('tr').forEach(row => {
    row.addEventListener('click', () => {
      window.location.href = `admin-request-detail.html?id=${row.dataset.id}`;
    });
  });

  // Checkbox logic
  $('requests-tbody').querySelectorAll('.row-check').forEach(cb => {
    cb.addEventListener('change', e => {
      const id = e.target.dataset.id;
      e.target.checked ? selectedIds.add(id) : selectedIds.delete(id);
      updateBulkBar();
      $('select-all').checked = selectedIds.size === rows.length;
    });
  });
}

function renderPagination() {
  const total = Math.ceil(totalCount / PAGE_SIZE);
  const container = $('pagination-container');
  if (total <= 1) { container.innerHTML = ''; return; }

  const pages = [];
  for (let p = 1; p <= total; p++) {
    if (p === 1 || p === total || Math.abs(p - currentPage) <= 2) {
      pages.push(p);
    } else if (pages[pages.length - 1] !== '...') {
      pages.push('...');
    }
  }

  container.innerHTML = `
    <div class="pagination">
      <button class="page-btn" ${currentPage===1?'disabled':''} id="page-prev">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
      </button>
      ${pages.map(p => p === '...'
        ? `<span class="page-ellipsis">…</span>`
        : `<button class="page-btn ${p===currentPage?'active':''}" data-page="${p}">${p}</button>`
      ).join('')}
      <button class="page-btn" ${currentPage===total?'disabled':''} id="page-next">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
      </button>
    </div>`;

  $('page-prev')?.addEventListener('click', () => { if (currentPage > 1) { currentPage--; fetchRequests(); } });
  $('page-next')?.addEventListener('click', () => { if (currentPage < total) { currentPage++; fetchRequests(); } });
  container.querySelectorAll('.page-btn[data-page]').forEach(btn => {
    btn.addEventListener('click', () => { currentPage = parseInt(btn.dataset.page); fetchRequests(); });
  });
}

// ---- Bulk Bar -----------------------------------------------
function updateBulkBar() {
  const n = selectedIds.size;
  const bar = $('bulk-bar');
  bar.style.display = n > 0 ? 'flex' : 'none';
  $('bulk-count-num').textContent = n;
}

async function bulkUpdateStatus(status) {
  if (!selectedIds.size) return;
  const ids = [...selectedIds];
  const { error } = await supabaseClient.from('requests').update({ status, updated_at: new Date().toISOString() }).in('id', ids);
  if (error) { showToast('Bulk update failed.', 'error'); return; }
  showToast(`${ids.length} request${ids.length > 1 ? 's' : ''} updated to "${status}".`, 'success');
  currentPage = 1;
  fetchRequests();
}

// ---- Export -------------------------------------------------
async function handleExport() {
  const f = getFilters();
  const [col, dir] = f.sort.split('-');

  let query = supabaseClient
    .from('requests')
    .select('id, type, subject, category, status, created_at, user_id')
    .is('deleted_at', null)
    .order(col, { ascending: dir === 'asc' });

  if (f.status) query = query.eq('status', f.status);
  if (f.type)   query = query.eq('type', f.type);
  if (f.dateFrom) query = query.gte('created_at', f.dateFrom + 'T00:00:00');
  if (f.dateTo)   query = query.lte('created_at', f.dateTo   + 'T23:59:59');
  if (f.search)   query = query.ilike('subject', `%${f.search}%`);

  const { data } = await query;
  if (!data?.length) { showToast('No data to export.', 'info'); return; }

  // Fetch profiles separately
  const userIds = [...new Set(data.map(r => r.user_id))];
  const { data: profiles } = await supabaseClient
    .from('user_profiles').select('id, full_name, student_id, year_level').in('id', userIds);
  const profileMap = Object.fromEntries((profiles || []).map(p => [p.id, p]));

  const rows = data.map(r => {
    const p = profileMap[r.user_id] || {};
    return {
      'Request ID': r.id,
      'Type': r.type,
      'Subject': r.subject,
      'Category': r.category || '',
      'Status': r.status,
      'Student Name': p.full_name || '',
      'Student ID': p.student_id || '',
      'Year Level': p.year_level || '',
      'Created At': formatDate(r.created_at),
    };
  });
  exportToCSV(rows, `requests-export-${new Date().toISOString().slice(0,10)}.csv`);
}

// ---- Init ---------------------------------------------------
document.addEventListener('DOMContentLoaded', async () => {
  const session = await requireAdmin();
  if (!session) return;

  const profile = await getUserProfile(session.user.id);
  const name = profile?.full_name || session.user.email;
  $('sidebar-name').textContent = name;
  $('sidebar-avatar').textContent = name.charAt(0).toUpperCase();

  fetchRequests();

  const debouncedFetch = debounce(() => { currentPage = 1; fetchRequests(); }, 350);
  $('search-input').addEventListener('input', debouncedFetch);
  $('filter-status').addEventListener('change', () => {
    currentPage = 1; fetchRequests();
    $('filter-status').classList.toggle('active-filter', !!$('filter-status').value);
  });
  $('filter-type').addEventListener('change',   () => {
    currentPage = 1; fetchRequests();
    $('filter-type').classList.toggle('active-filter', !!$('filter-type').value);
  });
  $('filter-year').addEventListener('change',   () => {
    currentPage = 1; fetchRequests();
    $('filter-year').classList.toggle('active-filter', !!$('filter-year').value);
  });
  $('filter-date-from').addEventListener('change', () => { currentPage = 1; fetchRequests(); });
  $('filter-date-to').addEventListener('change',   () => { currentPage = 1; fetchRequests(); });
  $('sort-select').addEventListener('change',   () => { currentPage = 1; fetchRequests(); });

  $('select-all').addEventListener('change', e => {
    const checked = e.target.checked;
    $('requests-tbody').querySelectorAll('.row-check').forEach(cb => {
      cb.checked = checked;
      checked ? selectedIds.add(cb.dataset.id) : selectedIds.delete(cb.dataset.id);
    });
    updateBulkBar();
  });

  $('bulk-inprogress').addEventListener('click', () => bulkUpdateStatus('In Progress'));
  $('bulk-resolve').addEventListener('click',    () => bulkUpdateStatus('Resolved'));
  $('bulk-reject').addEventListener('click',     () => bulkUpdateStatus('Rejected'));
  $('bulk-clear').addEventListener('click', () => {
    selectedIds.clear();
    $('requests-tbody').querySelectorAll('.row-check').forEach(cb => cb.checked = false);
    $('select-all').checked = false;
    updateBulkBar();
  });

  $('export-btn').addEventListener('click', handleExport);

  $('logout-btn').addEventListener('click', async () => {
    await supabaseClient.auth.signOut();
    window.location.href = 'index.html';
  });
});

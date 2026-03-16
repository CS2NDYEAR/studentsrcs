// ============================================================
// ADMIN REQUEST DETAIL — JS
// ============================================================
import supabaseClient from './supabase-config.js';
import { requireAdmin, getUserProfile, formatDate, statusBadge, typeIcon, showToast, sanitize } from './utils.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(window.location.search);
const requestId = params.get('id');

let request = null;
let adminSession = null;

// ---- Render -------------------------------------------------
function renderRequest(r) {
  document.title = `${sanitize(r.subject)} — Admin | Student Services`;
  $('detail-subject').textContent = sanitize(r.subject);
  $('detail-meta').innerHTML = `${typeIcon(r.type)} &nbsp;#${r.id.slice(0,8).toUpperCase()} &nbsp;&bull;&nbsp; ${sanitize(r.category || '')}`;

  // Student
  const p = r.user_profiles || {};
  $('s-name').textContent  = sanitize(p.full_name   || '—');
  $('s-id').textContent    = sanitize(p.student_id  || '—');
  $('s-year').textContent  = sanitize(p.year_level  || '—');
  $('s-email').textContent = sanitize(p.email       || '—');

  // Student card header
  $('s-card-avatar').textContent = p.full_name ? p.full_name.charAt(0).toUpperCase() : '?';
  $('s-card-name').textContent   = sanitize(p.full_name || '—');
  $('s-card-meta').textContent   = p.student_id ? `ID: ${p.student_id}` : (p.email || '');

  // Request
  $('r-id').textContent      = r.id.toUpperCase();
  $('r-type').innerHTML      = typeIcon(r.type);
  $('r-category').textContent = sanitize(r.category || '—');
  $('r-status').innerHTML     = statusBadge(r.status);
  $('r-created').textContent  = formatDate(r.created_at);
  $('r-updated').textContent  = formatDate(r.updated_at);

  // Description
  $('r-description').textContent = r.description || '';

  // Appointment
  if (r.type === 'Appointment') {
    $('r-appt-block').style.display = 'block';
    $('r-appt-date').textContent = r.preferred_date ? r.preferred_date : '—';
    $('r-appt-time').textContent = sanitize(r.time_window || '—');
    $('r-appt-mode').textContent = sanitize(r.mode || '—');
  }

  // Attachments
  const urls = r.attachment_urls || [];
  if (urls.length) {
    $('attachments-card').style.display = 'block';
    $('attachments-list').innerHTML = urls.map(url => {
      const filename = decodeURIComponent(url.split('/').pop().split('?')[0]);
      return `
        <a href="${url}" target="_blank" rel="noopener noreferrer" class="attachment-link">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
          ${sanitize(filename)}
        </a>`;
    }).join('');
  }

  // Status select default
  $('status-select').value = r.status;

  // Admin note
  $('admin-note-input').value = r.admin_note || '';

  // Lock panel if already rejected
  if (r.status === 'Rejected') {
    lockActionsPanel();
  } else {
    unlockActionsPanel();
  }
}

// ---- Lock / unlock admin actions panel ---------------------
function lockActionsPanel() {
  const panel = document.querySelector('.admin-tools-panel');
  if (!panel) return;
  panel.classList.add('panel-locked');

  // Disable all controls
  ['status-select', 'admin-note-input', 'template-select',
   'save-action-btn', 'quick-inprogress', 'quick-resolve', 'quick-reject'
  ].forEach(id => {
    const el = $(id);
    if (el) el.disabled = true;
  });

  // Show locked notice if not already present
  if (!$('locked-notice')) {
    const notice = document.createElement('div');
    notice.id = 'locked-notice';
    notice.className = 'locked-notice';
    notice.textContent = 'This request has been rejected and cannot be edited.';
    panel.insertBefore(notice, panel.firstChild);
  }
}

function unlockActionsPanel() {
  const panel = document.querySelector('.admin-tools-panel');
  if (!panel) return;
  panel.classList.remove('panel-locked');

  ['status-select', 'admin-note-input', 'template-select',
   'save-action-btn', 'quick-inprogress', 'quick-resolve', 'quick-reject'
  ].forEach(id => {
    const el = $(id);
    if (el) el.disabled = false;
  });

  const notice = $('locked-notice');
  if (notice) notice.remove();
}

// ---- Audit log ----------------------------------------------
async function loadAuditLog() {
  const { data, error } = await supabaseClient
    .from('audit_logs')
    .select('*')
    .eq('request_id', requestId)
    .order('created_at', { ascending: false });

  if (error || !data?.length) {
    $('audit-log').innerHTML = `<p class="text-secondary text-sm">No audit entries yet.</p>`;
    return;
  }

  // Fetch admin names separately
  const adminIds = [...new Set(data.filter(l => l.admin_id).map(l => l.admin_id))];
  const adminMap = {};
  if (adminIds.length) {
    const { data: admins } = await supabaseClient
      .from('user_profiles').select('id, full_name').in('id', adminIds);
    (admins || []).forEach(a => { adminMap[a.id] = a.full_name; });
  }

  $('audit-log').innerHTML = data.map(log => `
    <div class="audit-entry"${log.new_status ? ` data-status="${log.new_status}"` : ''}>
      <div class="audit-entry-header">
        <span class="audit-actor">${sanitize(adminMap[log.admin_id] || 'System')}</span>
        <span class="audit-time">${formatDate(log.created_at)}</span>
      </div>
      <div class="audit-action-text">
        ${sanitize(log.action)}
        ${log.old_status ? `<span class="audit-status-change"> &mdash; ${sanitize(log.old_status)} &rarr; ${sanitize(log.new_status)}</span>` : ''}
      </div>
      ${log.note ? `<div class="audit-note">${sanitize(log.note)}</div>` : ''}
    </div>`).join('');
}

// ---- Load templates -----------------------------------------
async function loadTemplates() {
  const { data } = await supabaseClient.from('response_templates').select('id, title, content').order('title');
  if (!data?.length) return;
  const sel = $('template-select');
  data.forEach(t => {
    const opt = document.createElement('option');
    opt.value   = t.content;
    opt.textContent = t.title;
    sel.appendChild(opt);
  });
}

// ---- Save action --------------------------------------------
async function saveAction() {
  // Guard: rejected requests cannot be edited
  if (request?.status === 'Rejected') {
    showToast('This request has been rejected and cannot be edited.', 'error');
    return;
  }

  const status      = $('status-select').value;
  const admin_note  = $('admin-note-input').value.trim();

  if (status === 'Rejected' && !admin_note) {
    showToast('An admin note is required when rejecting.', 'error');
    return;
  }

  const oldStatus = request.status;

  const { error } = await supabaseClient
    .from('requests')
    .update({ status, admin_note, updated_at: new Date().toISOString() })
    .eq('id', requestId);

  if (error) { showToast('Failed to save changes.', 'error'); return; }

  // Insert audit log
  await supabaseClient.from('audit_logs').insert({
    request_id: requestId,
    admin_id:   adminSession.user.id,
    action:     status !== oldStatus ? 'Status updated' : 'Admin note updated',
    old_status: oldStatus,
    new_status: status,
    note:       admin_note || null,
  });

  showToast('Changes saved.', 'success');
  // Reload
  const { data: refreshed } = await supabaseClient
    .from('requests')
    .select('*')
    .eq('id', requestId)
    .single();
  if (refreshed) {
    const { data: refreshedProfile } = await supabaseClient
      .from('user_profiles')
      .select('full_name, student_id, year_level, email')
      .eq('id', refreshed.user_id)
      .single();
    request = { ...refreshed, user_profiles: refreshedProfile || null };
    renderRequest(request);
  }
  loadAuditLog();
}

// ---- Quick actions ------------------------------------------
async function quickAction(status) {
  $('status-select').value = status;
  if (status === 'Rejected' && !$('admin-note-input').value.trim()) {
    $('admin-note-input').focus();
    showToast('Add an admin note before rejecting.', 'info');
    return;
  }
  await saveAction();
}

// ---- Delete -------------------------------------------------
function openDeleteModal()  { $('delete-overlay').style.display = 'flex'; $('delete-confirm-input').value = ''; }
function closeDeleteModal() { $('delete-overlay').style.display = 'none'; }

async function confirmDelete() {
  const reason = $('delete-reason').value;
  const { error } = await supabaseClient
    .from('requests')
    .update({ deleted_at: new Date().toISOString(), deletion_reason: reason })
    .eq('id', requestId);

  if (error) { showToast('Delete failed.', 'error'); return; }

  await supabaseClient.from('audit_logs').insert({
    request_id: requestId,
    admin_id:   adminSession.user.id,
    action:     `Request deleted (${reason})`,
    old_status: request.status,
    new_status: 'Deleted',
    note:       reason,
  });

  showToast('Request deleted.', 'success');
  setTimeout(() => window.location.href = 'admin-requests.html', 1200);
}

// ---- Required note badge for rejection ----------------------
function handleStatusChange() {
  const status = $('status-select').value;
  $('note-required-badge').style.display = status === 'Rejected' ? 'inline-flex' : 'none';
}

// ---- Init ---------------------------------------------------
document.addEventListener('DOMContentLoaded', async () => {
  adminSession = await requireAdmin();
  if (!adminSession) return;

  if (!requestId) { showToast('No request ID provided.', 'error'); window.location.href = 'admin-requests.html'; return; }

  const profile = await getUserProfile(adminSession.user.id);
  const name = profile?.full_name || adminSession.user.email;
  $('sidebar-name').textContent  = name;
  $('sidebar-avatar').textContent = name.charAt(0).toUpperCase();

  const { data, error } = await supabaseClient
    .from('requests')
    .select('*')
    .eq('id', requestId)
    .single();

  if (error || !data) { showToast('Request not found.', 'error'); window.location.href = 'admin-requests.html'; return; }

  // Fetch user profile separately
  const { data: userProfile } = await supabaseClient
    .from('user_profiles')
    .select('full_name, student_id, year_level, email')
    .eq('id', data.user_id)
    .single();

  request = { ...data, user_profiles: userProfile || null };
  renderRequest(request);
  loadAuditLog();
  loadTemplates();

  $('page-loading').style.display = 'none';
  $('page-content').style.display = 'block';

  // Events
  $('status-select').addEventListener('change', handleStatusChange);
  $('save-action-btn').addEventListener('click', saveAction);
  $('quick-inprogress').addEventListener('click', () => quickAction('In Progress'));
  $('quick-resolve').addEventListener('click',    () => quickAction('Resolved'));
  $('quick-reject').addEventListener('click',     () => quickAction('Rejected'));

  $('template-select').addEventListener('change', e => {
    if (!e.target.value) return;
    const ta = $('admin-note-input');
    ta.value = ta.value ? ta.value + '\n\n' + e.target.value : e.target.value;
    e.target.value = '';
    ta.focus();
  });

  $('delete-btn').addEventListener('click', openDeleteModal);
  $('delete-modal-close').addEventListener('click', closeDeleteModal);
  $('delete-modal-cancel').addEventListener('click', closeDeleteModal);
  $('delete-overlay').addEventListener('click', e => { if (e.target === $('delete-overlay')) closeDeleteModal(); });

  $('delete-confirm-input').addEventListener('input', e => {
    $('delete-confirm-btn').disabled = e.target.value !== 'DELETE';
  });
  $('delete-confirm-btn').addEventListener('click', confirmDelete);

  $('logout-btn').addEventListener('click', async () => {
    await supabaseClient.auth.signOut();
    window.location.href = 'index.html';
  });
});

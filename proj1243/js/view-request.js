// ============================================================
// VIEW / EDIT REQUEST — JS
// ============================================================
import supabaseClient from './supabase-config.js';
import { requireAuth, getUserProfile, formatDate, formatDateShort, statusBadge, showToast, sanitize } from './utils.js';

let session, profile, request;

// ---- Timeline HTML ----
function buildTimeline(status, createdAt, updatedAt) {
  const steps = [
    { key: 'Draft',      label: 'Draft',       icon: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>` },
    { key: 'Pending',    label: 'Submitted',   icon: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>` },
    { key: 'In Progress',label: 'In Progress', icon: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>` },
    { key: 'Resolved',   label: 'Resolved',    icon: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>` },
  ];

  if (status === 'Rejected') {
    steps[3] = { key: 'Rejected', label: 'Rejected', icon: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>` };
  }

  const order = ['Draft', 'Pending', 'In Progress', (status === 'Rejected' ? 'Rejected' : 'Resolved')];
  const currentIdx = order.indexOf(status);

  return steps.map((step, i) => {
    const done   = i < currentIdx;
    const active = i === currentIdx;
    const dotClass = done ? 'done' : (active ? 'active' : '');
    const dotStyle = active && status === 'Rejected' ? ' style="border-color:var(--color-rejected); background:var(--color-rejected-bg);"' : '';
    const labelStyle = active ? `style="color:${status === 'Rejected' ? 'var(--color-rejected)' : 'var(--color-primary)'}; font-weight:600;"` : '';
    const dateStr = i === 0 ? formatDate(createdAt) : (active ? formatDate(updatedAt) : (done ? '' : ''));
    return `
      <div class="timeline-step">
        <div class="timeline-dot ${dotClass}"${dotStyle}>${done || active ? step.icon : ''}</div>
        <div class="timeline-content">
          <div class="timeline-label" ${labelStyle}>${step.label}</div>
          ${dateStr ? `<div class="timeline-date">${dateStr}</div>` : ''}
        </div>
      </div>`;
  }).join('');
}

// ---- Render Request ----
function renderRequest(r) {
  document.getElementById('page-title').textContent    = r.subject;
  document.getElementById('page-subtitle').textContent = `Request #${r.id.slice(0,8).toUpperCase()} · ${r.type}`;
  document.getElementById('detail-subject').textContent = r.subject;
  document.getElementById('detail-status-badge').innerHTML = statusBadge(r.status);
  document.getElementById('detail-type').textContent     = r.type;
  document.getElementById('detail-category').textContent  = r.category || '—';
  document.getElementById('detail-created').textContent   = formatDate(r.created_at);
  document.getElementById('detail-updated').textContent   = formatDate(r.updated_at);
  document.getElementById('detail-description').textContent = r.description || '—';

  // Appointment extras
  if (r.type === 'Appointment' && r.preferred_date) {
    document.getElementById('appt-detail-row').style.display = 'block';
    document.getElementById('detail-appt-date').textContent  = formatDateShort(r.preferred_date);
    document.getElementById('detail-appt-time').textContent  = r.time_window || '—';
    document.getElementById('detail-appt-mode').textContent  = r.mode || '—';
  }

  // Attachments
  if (r.attachment_urls && r.attachment_urls.length) {
    document.getElementById('attachments-section').style.display = 'block';
    document.getElementById('attachments-list').innerHTML = r.attachment_urls.map((url, i) => {
      const name = url.split('/').pop().replace(/\d+_[a-z0-9]+\./, '') || `Attachment ${i+1}`;
      return `
        <a href="${url}" target="_blank" rel="noopener noreferrer" class="file-item" style="text-decoration:none; color:inherit;">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
          <span class="file-name">${sanitize(name)}</span>
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
        </a>`;
    }).join('');
  }

  // Admin note
  if (r.admin_note) {
    document.getElementById('admin-note-card').style.display = 'block';
    document.getElementById('admin-note-text').textContent = r.admin_note;
  }

  // Timeline
  document.getElementById('status-timeline').innerHTML = buildTimeline(r.status, r.created_at, r.updated_at);

  // Edit/Delete visibility
  const canEdit = r.status === 'Pending' || r.status === 'Draft';
  document.getElementById('edit-btn').style.display = canEdit ? 'inline-flex' : 'none';
}

// ---- Load Categories for Edit ----
async function loadEditCategories(currentCat) {
  const sel = document.getElementById('edit-category');
  sel.innerHTML = '';
  const { data } = await supabaseClient.from('categories').select('*').order('name');
  const cats = (data && data.length) ? data.map(c => c.name) : ['Academic','Financial','Scholarship','Enrollment','Graduation','Discipline','Health & Wellness','Other'];
  cats.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c; opt.textContent = c;
    if (c === currentCat) opt.selected = true;
    sel.appendChild(opt);
  });
}

// ---- Populate Edit Form ----
function populateEditForm(r) {
  document.getElementById('edit-subject').value     = r.subject || '';
  document.getElementById('edit-description').value = r.description || '';
  const counter = document.getElementById('edit-desc-counter');
  counter.textContent = `${(r.description || '').length} / 1000`;

  if (r.type === 'Appointment') {
    document.getElementById('edit-appt-extras').style.display = 'block';
    if (r.preferred_date) document.getElementById('edit-appt-date').value = r.preferred_date;
    if (r.time_window)    document.getElementById('edit-appt-time').value = r.time_window;
    const modeEl = document.querySelector(`input[name="edit-mode"][value="${r.mode}"]`);
    if (modeEl) modeEl.checked = true;
  }
}

// ---- Save Edit ----
async function saveEdit() {
  const subject      = document.getElementById('edit-subject').value.trim();
  const category     = document.getElementById('edit-category').value;
  const description  = document.getElementById('edit-description').value.trim();
  if (!subject || !category || !description) { showToast('Please fill in all required fields.', 'error'); return; }

  const payload = { subject, category, description, updated_at: new Date().toISOString() };
  if (request.type === 'Appointment') {
    payload.preferred_date = document.getElementById('edit-appt-date').value || null;
    payload.time_window    = document.getElementById('edit-appt-time').value || null;
    payload.mode           = document.querySelector('input[name="edit-mode"]:checked')?.value || 'In-person';
  }

  document.getElementById('save-edit-text').style.display    = 'none';
  document.getElementById('save-edit-spinner').style.display = 'inline-block';
  document.getElementById('save-edit-btn').disabled = true;

  const { error } = await supabaseClient.from('requests').update(payload).eq('id', request.id);

  document.getElementById('save-edit-text').style.display    = 'inline';
  document.getElementById('save-edit-spinner').style.display = 'none';
  document.getElementById('save-edit-btn').disabled = false;

  if (error) { showToast('Failed to save changes.', 'error'); return; }
  showToast('Changes saved.', 'success');
  window.location.reload();
}

// ---- Delete ----
function openDeleteModal() {
  document.getElementById('delete-modal-subject').textContent = request.subject;
  document.getElementById('delete-confirm-input').value = '';
  document.getElementById('delete-confirm-btn').disabled = true;
  document.getElementById('delete-modal-overlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}
function closeDeleteModal() {
  document.getElementById('delete-modal-overlay').classList.add('hidden');
  document.body.style.overflow = '';
}

document.getElementById('delete-confirm-input')?.addEventListener('input', (e) => {
  document.getElementById('delete-confirm-btn').disabled = e.target.value.trim() !== 'DELETE';
});

// ---- Init ----
document.addEventListener('DOMContentLoaded', async () => {
  session = await requireAuth();
  if (!session) return;

  const params = new URLSearchParams(window.location.search);
  const requestId = params.get('id');
  if (!requestId) { window.location.href = 'dashboard.html'; return; }

  profile = await getUserProfile(session.user.id);
  if (profile) {
    const name = profile.full_name || session.user.email;
    document.getElementById('sidebar-name').textContent = name;
    document.getElementById('sidebar-id').textContent   = profile.student_id || 'Student';
    document.getElementById('sidebar-avatar').textContent = name.charAt(0).toUpperCase();
  }

  // Fetch request
  const { data, error } = await supabaseClient
    .from('requests')
    .select('*')
    .eq('id', requestId)
    .eq('user_id', session.user.id)
    .is('deleted_at', null)
    .single();

  document.getElementById('view-loading').style.display = 'none';

  if (error || !data) { showToast('Request not found.', 'error'); window.location.href = 'dashboard.html'; return; }
  request = data;
  renderRequest(request);
  document.getElementById('view-content').style.display = 'block';

  // Edit button
  document.getElementById('edit-btn')?.addEventListener('click', async () => {
    if (request.status !== 'Pending' && request.status !== 'Draft') {
      document.getElementById('not-pending-overlay').classList.remove('hidden');
      document.body.style.overflow = 'hidden';
      return;
    }
    await loadEditCategories(request.category);
    populateEditForm(request);
    document.getElementById('edit-form-container').style.display = 'block';
    document.getElementById('edit-form-container').scrollIntoView({ behavior: 'smooth' });
  });

  document.getElementById('cancel-edit-btn')?.addEventListener('click', () => {
    document.getElementById('edit-form-container').style.display = 'none';
  });

  document.getElementById('edit-form')?.addEventListener('submit', (e) => { e.preventDefault(); saveEdit(); });

  document.getElementById('edit-description')?.addEventListener('input', (e) => {
    document.getElementById('edit-desc-counter').textContent = `${e.target.value.length} / 1000`;
  });

  // Delete
  document.getElementById('delete-btn')?.addEventListener('click', openDeleteModal);
  document.getElementById('delete-modal-close')?.addEventListener('click', closeDeleteModal);
  document.getElementById('delete-cancel-btn')?.addEventListener('click', closeDeleteModal);

  document.getElementById('delete-confirm-btn')?.addEventListener('click', async () => {
    document.getElementById('del-btn-text').style.display    = 'none';
    document.getElementById('del-btn-spinner').style.display = 'inline-block';
    document.getElementById('delete-confirm-btn').disabled   = true;

    const { error } = await supabaseClient
      .from('requests')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', request.id);

    if (error) {
      document.getElementById('del-btn-text').style.display    = 'inline';
      document.getElementById('del-btn-spinner').style.display = 'none';
      document.getElementById('delete-confirm-btn').disabled   = false;
      showToast('Failed to delete request.', 'error');
    } else {
      showToast('Request deleted.', 'success');
      setTimeout(() => window.location.href = 'dashboard.html', 700);
    }
  });

  // Not pending modal
  document.getElementById('not-pending-close')?.addEventListener('click', () => {
    document.getElementById('not-pending-overlay').classList.add('hidden');
    document.body.style.overflow = '';
  });
  document.getElementById('not-pending-ok')?.addEventListener('click', () => {
    document.getElementById('not-pending-overlay').classList.add('hidden');
    document.body.style.overflow = '';
  });

  // Logout
  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    await supabaseClient.auth.signOut();
    window.location.href = 'index.html';
  });
});

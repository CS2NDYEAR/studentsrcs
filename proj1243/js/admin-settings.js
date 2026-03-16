// ============================================================
// ADMIN SETTINGS — JS
// ============================================================
import supabaseClient from './supabase-config.js';
import { requireAdmin, getUserProfile, showToast, sanitize, formatDate } from './utils.js';

const $ = id => document.getElementById(id);

// ================================================================
// CATEGORIES
// ================================================================
async function loadCategories() {
  const { data, error } = await supabaseClient.from('categories').select('*').order('name');
  const list = $('categories-list');
  if (error || !data?.length) {
    list.innerHTML = `<p class="text-secondary text-sm" style="padding:var(--space-3) 0;">No categories yet.</p>`;
    return;
  }
  list.innerHTML = data.map(c => `
    <div class="item-row" data-id="${c.id}">
      <span>${sanitize(c.name)}</span>
      <button class="btn btn-ghost btn-sm delete-category" data-id="${c.id}" title="Delete category">
        <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
      </button>
    </div>`).join('');

  list.querySelectorAll('.delete-category').forEach(btn => {
    btn.addEventListener('click', () => deleteCategory(btn.dataset.id));
  });
}

async function addCategory() {
  const name = $('new-category-input').value.trim();
  if (!name) { showToast('Enter a category name.', 'error'); return; }
  const { error } = await supabaseClient.from('categories').insert({ name });
  if (error) { showToast(error.message, 'error'); return; }
  $('new-category-input').value = '';
  showToast('Category added.', 'success');
  loadCategories();
}

async function deleteCategory(id) {
  if (!confirm('Delete this category? Existing requests will keep their assigned category.')) return;
  const { error } = await supabaseClient.from('categories').delete().eq('id', id);
  if (error) { showToast(error.message, 'error'); return; }
  showToast('Category deleted.', 'success');
  loadCategories();
}

// ================================================================
// RESPONSE TEMPLATES
// ================================================================
async function loadTemplates() {
  const { data, error } = await supabaseClient.from('response_templates').select('*').order('title');
  const list = $('templates-list');
  if (error || !data?.length) {
    list.innerHTML = `<p class="text-secondary text-sm" style="padding:var(--space-3) 0;">No templates yet.</p>`;
    return;
  }
  list.innerHTML = data.map(t => `
    <div class="template-card" data-id="${t.id}">
      <div class="template-card-header">
        <span class="font-medium">${sanitize(t.title)}</span>
        <div style="display:flex;gap:var(--space-1);">
          <button class="btn btn-ghost btn-sm edit-template" data-id="${t.id}" data-title="${sanitize(t.title)}" data-content="${encodeURIComponent(t.content)}" title="Edit">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="btn btn-ghost btn-sm delete-template" data-id="${t.id}" title="Delete">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/></svg>
          </button>
        </div>
      </div>
      <div class="template-card-preview">${sanitize(t.content)}</div>
    </div>`).join('');

  list.querySelectorAll('.edit-template').forEach(btn => {
    btn.addEventListener('click', () => openTemplateModal(btn.dataset.id, btn.dataset.title, decodeURIComponent(btn.dataset.content)));
  });
  list.querySelectorAll('.delete-template').forEach(btn => {
    btn.addEventListener('click', () => deleteTemplate(btn.dataset.id));
  });
}

function openTemplateModal(id = null, title = '', content = '') {
  $('template-edit-id').value    = id || '';
  $('template-title-input').value   = title;
  $('template-content-input').value = content;
  $('template-modal-title').textContent = id ? 'Edit Template' : 'New Template';
  $('template-overlay').style.display = 'flex';
}

function closeTemplateModal() { $('template-overlay').style.display = 'none'; }

async function saveTemplate() {
  const id      = $('template-edit-id').value;
  const title   = $('template-title-input').value.trim();
  const content = $('template-content-input').value.trim();
  if (!title || !content) { showToast('Title and content are required.', 'error'); return; }

  const record = { title, content };
  let error;
  if (id) {
    ({ error } = await supabaseClient.from('response_templates').update(record).eq('id', id));
  } else {
    ({ error } = await supabaseClient.from('response_templates').insert(record));
  }
  if (error) { showToast(error.message, 'error'); return; }
  showToast(id ? 'Template updated.' : 'Template created.', 'success');
  closeTemplateModal();
  loadTemplates();
}

async function deleteTemplate(id) {
  if (!confirm('Delete this template?')) return;
  const { error } = await supabaseClient.from('response_templates').delete().eq('id', id);
  if (error) { showToast(error.message, 'error'); return; }
  showToast('Template deleted.', 'success');
  loadTemplates();
}

// ================================================================
// APPOINTMENT SLOTS
// ================================================================
async function loadSlots() {
  const { data, error } = await supabaseClient.from('appointment_slots').select('*').order('date', { ascending: true });
  const list = $('slots-list');
  if (error || !data?.length) {
    list.innerHTML = `<p class="text-secondary text-sm" style="padding:var(--space-3) 0;">No appointment slots yet.</p>`;
    return;
  }
  list.innerHTML = data.map(s => {
    const isPast = new Date(s.date + 'T23:59:59') < new Date();
    return `
    <div class="item-row ${isPast ? 'item-row--muted' : ''}">
      <div>
        <span class="font-medium">${sanitize(s.date)}</span>
        <span class="text-secondary" style="margin-left:var(--space-2);font-size:var(--text-sm);">${sanitize(s.time_window)}</span>
        <span class="text-secondary" style="margin-left:var(--space-2);font-size:var(--text-sm);">— Capacity: ${s.max_capacity}</span>
        ${isPast ? '<span class="badge badge-default" style="margin-left:var(--space-2);">Past</span>' : ''}
      </div>
      <button class="btn btn-ghost btn-sm delete-slot" data-id="${s.id}" title="Delete slot">
        <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/></svg>
      </button>
    </div>`}).join('');

  list.querySelectorAll('.delete-slot').forEach(btn => {
    btn.addEventListener('click', () => deleteSlot(btn.dataset.id));
  });
}

async function addSlot() {
  const date     = $('new-slot-date').value;
  const time_window = $('new-slot-time').value;
  const max_capacity = parseInt($('new-slot-capacity').value) || 10;
  if (!date) { showToast('Select a date.', 'error'); return; }
  const { error } = await supabaseClient.from('appointment_slots').insert({ date, time_window, max_capacity });
  if (error) { showToast(error.message, 'error'); return; }
  $('new-slot-date').value = '';
  showToast('Slot added.', 'success');
  loadSlots();
}

async function deleteSlot(id) {
  if (!confirm('Remove this appointment slot?')) return;
  const { error } = await supabaseClient.from('appointment_slots').delete().eq('id', id);
  if (error) { showToast(error.message, 'error'); return; }
  showToast('Slot removed.', 'success');
  loadSlots();
}

// ================================================================
// ADMIN ACCOUNTS
// ================================================================
async function loadAdmins() {
  const { data, error } = await supabaseClient.from('user_profiles').select('id, full_name, student_id, email, created_at').eq('role', 'admin').order('full_name');
  const list = $('admins-list');
  if (error || !data?.length) {
    list.innerHTML = `<p class="text-secondary text-sm" style="padding:var(--space-3) 0;">No admin accounts found.</p>`;
    return;
  }
  list.innerHTML = data.map(a => `
    <div class="item-row">
      <div>
        <span class="font-medium">${sanitize(a.full_name || 'Unknown')}</span>
        <span class="text-secondary" style="margin-left:var(--space-2);font-size:var(--text-sm);">${sanitize(a.email || a.student_id || '')}</span>
      </div>
      <button class="btn btn-ghost btn-sm revoke-admin" data-id="${a.id}" title="Revoke admin access">
        Revoke
      </button>
    </div>`).join('');

  list.querySelectorAll('.revoke-admin').forEach(btn => {
    btn.addEventListener('click', () => revokeAdmin(btn.dataset.id));
  });
}

async function promoteToAdmin() {
  const email = $('new-admin-email').value.trim().toLowerCase();
  if (!email) { showToast('Enter an email address.', 'error'); return; }
  const { data, error } = await supabaseClient.from('user_profiles').update({ role: 'admin' }).eq('email', email).select();
  if (error) { showToast(error.message, 'error'); return; }
  if (!data?.length) { showToast('No account found with that email.', 'error'); return; }
  $('new-admin-email').value = '';
  showToast(`${email} promoted to admin.`, 'success');
  loadAdmins();
}

async function revokeAdmin(id) {
  if (!confirm('Revoke admin access? This user will become a regular student account.')) return;
  const { error } = await supabaseClient.from('user_profiles').update({ role: 'student' }).eq('id', id);
  if (error) { showToast(error.message, 'error'); return; }
  showToast('Admin access revoked.', 'success');
  loadAdmins();
}

// ================================================================
// INIT
// ================================================================
document.addEventListener('DOMContentLoaded', async () => {
  const session = await requireAdmin();
  if (!session) return;

  const profile = await getUserProfile(session.user.id);
  const name = profile?.full_name || session.user.email;
  $('sidebar-name').textContent  = name;
  $('sidebar-avatar').textContent = name.charAt(0).toUpperCase();

  // Load all sections
  loadCategories();
  loadTemplates();
  loadSlots();
  loadAdmins();

  // Category
  $('add-category-btn').addEventListener('click', addCategory);
  $('new-category-input').addEventListener('keydown', e => { if (e.key === 'Enter') addCategory(); });

  // Templates
  $('add-template-btn').addEventListener('click', () => openTemplateModal());
  $('template-modal-close').addEventListener('click', closeTemplateModal);
  $('template-modal-cancel').addEventListener('click', closeTemplateModal);
  $('template-overlay').addEventListener('click', e => { if (e.target === $('template-overlay')) closeTemplateModal(); });
  $('template-save-btn').addEventListener('click', saveTemplate);

  // Slots
  $('add-slot-btn').addEventListener('click', addSlot);

  // Admins
  $('add-admin-btn').addEventListener('click', promoteToAdmin);
  $('new-admin-email').addEventListener('keydown', e => { if (e.key === 'Enter') promoteToAdmin(); });

  // Logout
  $('logout-btn').addEventListener('click', async () => {
    await supabaseClient.auth.signOut();
    window.location.href = 'index.html';
  });
});

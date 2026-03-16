// ============================================================
// CREATE REQUEST — JS
// ============================================================
import supabaseClient from './supabase-config.js';
import { requireAuth, getUserProfile, showToast, uploadAttachment, sanitize } from './utils.js';

let session, profile;
let selectedType   = 'Concern';
let uploadedFiles  = []; // { file, url }

// ---- Sidebar ----
function setupSidebar() {
  const name = profile?.full_name || session.user.email;
  document.getElementById('sidebar-name').textContent = name;
  document.getElementById('sidebar-id').textContent   = profile?.student_id || 'Student';
  document.getElementById('sidebar-avatar').textContent = name.charAt(0).toUpperCase();
}

// ---- Type Segment Control ----
function setupTypeControl() {
  document.querySelectorAll('#type-control .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#type-control .seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedType = btn.dataset.type;
      document.getElementById('appointment-extras').style.display =
        selectedType === 'Appointment' ? 'block' : 'none';
    });
  });
}

// ---- Load Categories ----
async function loadCategories() {
  const sel = document.getElementById('req-category');
  const { data } = await supabaseClient.from('categories').select('*').order('name');
  if (!data || !data.length) {
    // Fallback default categories
    const defaults = ['Academic', 'Financial', 'Scholarship', 'Enrollment', 'Graduation', 'Discipline', 'Health & Wellness', 'Other'];
    defaults.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c; opt.textContent = c;
      sel.appendChild(opt);
    });
    return;
  }
  data.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c.name; opt.textContent = c.name;
    sel.appendChild(opt);
  });
}

// ---- Description Counter ----
function setupDescCounter() {
  const textarea = document.getElementById('req-description');
  const counter  = document.getElementById('desc-counter');
  textarea.addEventListener('input', () => {
    const len = textarea.value.length;
    counter.textContent = `${len} / 1000`;
    counter.style.color = len > 900 ? 'var(--color-warning)' : 'var(--color-text-muted)';
  });
}

// ---- File Upload ----
function setupFileUpload() {
  const dropZone  = document.getElementById('file-drop-zone');
  const fileInput = document.getElementById('file-input');
  const trigger   = document.getElementById('file-browse-trigger');

  trigger.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('click', (e) => { if (e.target !== trigger) fileInput.click(); });

  fileInput.addEventListener('change', () => handleFiles(Array.from(fileInput.files)));
  dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault(); dropZone.classList.remove('dragover');
    handleFiles(Array.from(e.dataTransfer.files));
  });
}

function handleFiles(files) {
  const allowed = ['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/jpeg','image/png'];
  files.forEach(file => {
    if (!allowed.includes(file.type)) { showToast(`File type not allowed: ${file.name}`, 'error'); return; }
    if (file.size > 10 * 1024 * 1024) { showToast(`File too large (max 10 MB): ${file.name}`, 'error'); return; }
    if (uploadedFiles.find(f => f.file.name === file.name)) return;
    uploadedFiles.push({ file, url: null });
    renderFileList();
  });
}

function renderFileList() {
  const list = document.getElementById('file-list');
  list.innerHTML = uploadedFiles.map((entry, i) => `
    <div class="file-item" data-index="${i}">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
      <span class="file-name">${sanitize(entry.file.name)}</span>
      <span class="text-xs text-muted">${(entry.file.size / 1024).toFixed(0)} KB</span>
      <button type="button" class="file-remove" data-index="${i}" aria-label="Remove file">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
    </div>
  `).join('');
  list.querySelectorAll('.file-remove').forEach(btn => {
    btn.addEventListener('click', () => {
      uploadedFiles.splice(parseInt(btn.dataset.index), 1);
      renderFileList();
    });
  });
}

// ---- Form Validation ----
function validateForm(isDraft) {
  let valid = true;
  document.querySelectorAll('.form-error').forEach(e => e.classList.remove('visible'));
  document.querySelectorAll('.form-input.error, .form-select.error, .form-textarea.error').forEach(e => e.classList.remove('error'));

  if (!isDraft) {
    const subject = document.getElementById('req-subject').value.trim();
    if (!subject) {
      document.getElementById('req-subject').classList.add('error');
      document.getElementById('req-subject-err').classList.add('visible');
      valid = false;
    }
    const category = document.getElementById('req-category').value;
    if (!category) {
      document.getElementById('req-category').classList.add('error');
      document.getElementById('req-category-err').classList.add('visible');
      valid = false;
    }
    const desc = document.getElementById('req-description').value.trim();
    if (!desc) {
      document.getElementById('req-description').classList.add('error');
      document.getElementById('req-description-err').classList.add('visible');
      valid = false;
    }
    if (selectedType === 'Appointment') {
      if (!document.getElementById('appt-date').value) {
        document.getElementById('appt-date').classList.add('error');
        document.getElementById('appt-date-err').classList.add('visible');
        valid = false;
      }
      if (!document.getElementById('appt-time').value) {
        document.getElementById('appt-time').classList.add('error');
        document.getElementById('appt-time-err').classList.add('visible');
        valid = false;
      }
    }
  }
  return valid;
}

// ---- Submit Handler ----
async function submitRequest(status) {
  const isDraft = status === 'Draft';
  if (!validateForm(isDraft)) return;

  const submitBtn = document.getElementById('submit-btn');
  const draftBtn  = document.getElementById('save-draft-btn');
  document.getElementById('submit-btn-text').style.display    = 'none';
  document.getElementById('submit-btn-spinner').style.display = 'inline-block';
  submitBtn.disabled = true; draftBtn.disabled = true;

  try {
    // Upload attachments
    const attachmentUrls = [];
    for (const entry of uploadedFiles) {
      if (!entry.url) {
        const url = await uploadAttachment(entry.file, session.user.id);
        entry.url = url;
      }
      attachmentUrls.push(entry.url);
    }

    const subject     = document.getElementById('req-subject').value.trim();
    const category    = document.getElementById('req-category').value;
    const description = document.getElementById('req-description').value.trim();
    const apptDate    = selectedType === 'Appointment' ? document.getElementById('appt-date').value : null;
    const apptTime    = selectedType === 'Appointment' ? document.getElementById('appt-time').value : null;
    const apptMode    = selectedType === 'Appointment'
      ? document.querySelector('input[name="appt-mode"]:checked')?.value || 'In-person'
      : null;

    const payload = {
      user_id:          session.user.id,
      type:             selectedType,
      subject,
      category,
      description,
      status,
      attachment_urls:  attachmentUrls,
      preferred_date:   apptDate,
      time_window:      apptTime,
      mode:             apptMode,
    };

    const { data, error } = await supabaseClient.from('requests').insert([payload]).select().single();
    if (error) throw error;

    showToast(isDraft ? 'Draft saved.' : 'Request submitted successfully.', 'success');
    setTimeout(() => window.location.href = `view-request.html?id=${data.id}`, 800);

  } catch (err) {
    showToast(err.message || 'Failed to submit request.', 'error');
    document.getElementById('submit-btn-text').style.display    = 'inline';
    document.getElementById('submit-btn-spinner').style.display = 'none';
    submitBtn.disabled = false; draftBtn.disabled = false;
  }
}

// ---- Init ----
document.addEventListener('DOMContentLoaded', async () => {
  session = await requireAuth();
  if (!session) return;

  profile = await getUserProfile(session.user.id);
  setupSidebar();
  setupTypeControl();
  setupDescCounter();
  setupFileUpload();
  await loadCategories();

  document.getElementById('request-form').addEventListener('submit', (e) => {
    e.preventDefault();
    submitRequest('Pending');
  });
  document.getElementById('save-draft-btn').addEventListener('click', () => submitRequest('Draft'));
  document.getElementById('cancel-btn').addEventListener('click', () => window.location.href = 'dashboard.html');

  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    await supabaseClient.auth.signOut();
    window.location.href = 'index.html';
  });
});

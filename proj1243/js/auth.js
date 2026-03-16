// ============================================================
// AUTH MODULE — Handles Login, Register, Forgot Password
// ============================================================

import supabaseClient from './supabase-config.js';
import { showToast } from './utils.js';

// ---- Modal State Manager ----
const states = {
  login:    document.getElementById('modal-login'),
  register: document.getElementById('modal-register'),
  forgot:   document.getElementById('modal-forgot'),
};

const overlay = document.getElementById('auth-modal-overlay');

export function openModal(state = 'login') {
  Object.values(states).forEach(s => s && (s.style.display = 'none'));
  if (states[state]) states[state].style.display = 'block';
  overlay.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

export function closeModal() {
  overlay.classList.add('hidden');
  document.body.style.overflow = '';
  clearErrors();
}

function clearErrors() {
  document.querySelectorAll('.alert-error').forEach(el => el.classList.add('hidden'));
  document.querySelectorAll('.form-error').forEach(el => el.classList.remove('visible'));
  document.querySelectorAll('.form-input.error, .form-select.error').forEach(el => el.classList.remove('error'));
}

function showError(bannerId, textId, message) {
  const banner = document.getElementById(bannerId);
  const text   = document.getElementById(textId);
  if (banner && text) { text.textContent = message; banner.classList.remove('hidden'); }
}

function fieldError(fieldId, errId) {
  const f = document.getElementById(fieldId);
  const e = document.getElementById(errId);
  if (f) f.classList.add('error');
  if (e) e.classList.add('visible');
}

function clearFieldError(fieldId, errId) {
  const f = document.getElementById(fieldId);
  const e = document.getElementById(errId);
  if (f) f.classList.remove('error');
  if (e) e.classList.remove('visible');
}

// ---- Spinner helpers ----
function setBtnLoading(textId, spinnerId, loading) {
  const t = document.getElementById(textId);
  const s = document.getElementById(spinnerId);
  if (t) t.style.display = loading ? 'none' : 'inline';
  if (s) s.style.display = loading ? 'inline-block' : 'none';
}

// ---- Password visibility toggle ----
function setupPwToggle(toggleBtnId, inputId, eyeIconId) {
  const btn   = document.getElementById(toggleBtnId);
  const input = document.getElementById(inputId);
  if (!btn || !input) return;
  btn.addEventListener('click', () => {
    const visible = input.type === 'text';
    input.type = visible ? 'password' : 'text';
    document.getElementById(eyeIconId).innerHTML = visible
      ? `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`
      : `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
         <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
         <line x1="1" y1="1" x2="23" y2="23"/>`;
  });
}

// ---- Email Validation ----
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ============================================================
// LOGIN
// ============================================================
export function initLogin() {
  const form = document.getElementById('login-form');
  if (!form) return;

  setupPwToggle('login-pw-toggle', 'login-password', 'login-eye-icon');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();

    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    let valid = true;

    if (!isValidEmail(email)) { fieldError('login-email', 'login-email-err'); valid = false; }
    if (!password) { fieldError('login-password', 'login-password-err'); valid = false; }
    if (!valid) return;

    setBtnLoading('login-btn-text', 'login-btn-spinner', true);
    document.getElementById('login-submit-btn').disabled = true;

    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });

    setBtnLoading('login-btn-text', 'login-btn-spinner', false);
    document.getElementById('login-submit-btn').disabled = false;

    if (error) {
      showError('login-error', 'login-error-text', 'Invalid email or password. Please try again.');
    } else {
      // Check role — admins go to admin portal, students go to dashboard
      const { data: { user } } = await supabaseClient.auth.getUser();
      const { data: profile } = await supabaseClient
        .from('user_profiles')
        .select('role')
        .eq('id', user.id)
        .single();
      closeModal();
      window.location.href = profile?.role === 'admin' ? 'admin-dashboard.html' : 'dashboard.html';
    }
  });

  // Real-time clear on valid
  document.getElementById('login-email')?.addEventListener('input', () => clearFieldError('login-email', 'login-email-err'));
  document.getElementById('login-password')?.addEventListener('input', () => clearFieldError('login-password', 'login-password-err'));
}

// ============================================================
// REGISTER
// ============================================================
export function initRegister() {
  const form = document.getElementById('register-form');
  if (!form) return;

  setupPwToggle('reg-pw-toggle', 'reg-password', 'reg-eye-icon');
  setupPwToggle('reg-cpw-toggle', 'reg-confirm-password', 'reg-ceye-icon');

  // ---- Password strength meter ----
  const pwInput    = document.getElementById('reg-password');
  const pwStrength = document.getElementById('pw-strength');
  const pwFill     = document.getElementById('pw-strength-fill');
  const pwLabel    = document.getElementById('pw-strength-label');

  function scorePassword(pw) {
    if (!pw) return 0;
    let score = 0;
    if (pw.length >= 8)  score++;
    if (pw.length >= 12) score++;
    if (/[A-Z]/.test(pw)) score++;
    if (/[0-9]/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    return score; // 0 – 5
  }

  const strengthLabels = ['', 'Very Weak', 'Weak', 'Fair', 'Strong', 'Very Strong'];

  pwInput?.addEventListener('input', () => {
    const val   = pwInput.value;
    const level = scorePassword(val);
    if (!val) {
      pwStrength.style.display = 'none';
    } else {
      pwStrength.style.display = 'flex';
      pwFill.setAttribute('data-level',  level);
      pwLabel.setAttribute('data-level', level);
      pwLabel.textContent = strengthLabels[level];
    }
    updateMatchIndicator();
  });

  // ---- Live password-match indicator ----
  const confirmInput  = document.getElementById('reg-confirm-password');
  const matchStatus   = document.getElementById('pw-match-status');

  const MATCH_ICON    = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
  const MISMATCH_ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;

  function updateMatchIndicator() {
    const pw  = pwInput?.value    || '';
    const cpw = confirmInput?.value || '';
    if (!cpw) {
      matchStatus.className = 'pw-match-status';
      matchStatus.innerHTML = '';
      confirmInput.classList.remove('input-match', 'input-mismatch');
      return;
    }
    if (pw === cpw) {
      matchStatus.className = 'pw-match-status visible';
      matchStatus.setAttribute('data-state', 'match');
      matchStatus.innerHTML = MATCH_ICON + 'Passwords match';
      confirmInput.classList.add('input-match');
      confirmInput.classList.remove('input-mismatch');
    } else {
      matchStatus.className = 'pw-match-status visible';
      matchStatus.setAttribute('data-state', 'mismatch');
      matchStatus.innerHTML = MISMATCH_ICON + 'Passwords do not match';
      confirmInput.classList.add('input-mismatch');
      confirmInput.classList.remove('input-match');
    }
  }

  confirmInput?.addEventListener('input', updateMatchIndicator);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();

    const studentId    = document.getElementById('reg-student-id').value.trim();
    const yearLevel    = document.getElementById('reg-year-level').value;
    const fullName     = document.getElementById('reg-name').value.trim();
    const email        = document.getElementById('reg-email').value.trim();
    const password     = document.getElementById('reg-password').value;
    const confirmPw    = document.getElementById('reg-confirm-password').value;
    let valid = true;

    if (!studentId) { fieldError('reg-student-id', 'reg-student-id-err'); valid = false; }
    if (!yearLevel)  { fieldError('reg-year-level', 'reg-year-err'); valid = false; }
    if (!fullName)   { fieldError('reg-name', 'reg-name-err'); valid = false; }
    if (!isValidEmail(email)) { fieldError('reg-email', 'reg-email-err'); valid = false; }
    if (password.length < 8) { fieldError('reg-password', 'reg-password-err'); valid = false; }
    if (password !== confirmPw) {
      fieldError('reg-confirm-password', 'reg-confirm-err');
      document.getElementById('reg-confirm-err').textContent = 'Passwords do not match.';
      valid = false;
    }
    if (!valid) return;

    setBtnLoading('register-btn-text', 'register-btn-spinner', true);
    document.getElementById('register-submit-btn').disabled = true;

    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name:  fullName,
          student_id: studentId,
          year_level: yearLevel,
          role:       'student',
        }
      }
    });

    if (error) {
      setBtnLoading('register-btn-text', 'register-btn-spinner', false);
      document.getElementById('register-submit-btn').disabled = false;
      showError('register-error', 'register-error-text',
        error.message.includes('already registered')
          ? 'This email is already registered. Please sign in instead.'
          : error.message || 'Registration failed. Please try again.');
      return;
    }

    // Insert user_profile row
    if (data.user) {
      await supabaseClient.from('user_profiles').upsert({
        id:         data.user.id,
        student_id: studentId,
        full_name:  fullName,
        year_level: yearLevel,
        email:      email,
        role:       'student',
      });
    }

    setBtnLoading('register-btn-text', 'register-btn-spinner', false);
    document.getElementById('register-submit-btn').disabled = false;
    closeModal();
    window.location.href = 'dashboard.html';
  });
}

// ============================================================
// FORGOT PASSWORD
// ============================================================
export function initForgot() {
  const form = document.getElementById('forgot-form');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();

    const email = document.getElementById('forgot-email').value.trim();
    if (!isValidEmail(email)) {
      fieldError('forgot-email', 'forgot-email-err');
      return;
    }

    setBtnLoading('forgot-btn-text', 'forgot-btn-spinner', true);
    document.getElementById('forgot-submit-btn').disabled = true;

    const redirectTo = `${window.location.origin}/reset-password.html`;
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo });

    setBtnLoading('forgot-btn-text', 'forgot-btn-spinner', false);
    document.getElementById('forgot-submit-btn').disabled = false;

    if (error) {
      showError('forgot-error', 'forgot-error-text', 'Could not send reset link. Please try again.');
    } else {
      document.getElementById('forgot-form-view').style.display = 'none';
      document.getElementById('forgot-success-view').style.display = 'block';
    }
  });
}

// ============================================================
// MODAL NAVIGATION WIRES
// ============================================================
export function initModalNav() {
  const closeIds  = ['auth-modal-close', 'auth-modal-close-2', 'auth-modal-close-3'];
  closeIds.forEach(id => document.getElementById(id)?.addEventListener('click', closeModal));

  overlay?.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });

  document.getElementById('goto-register')?.addEventListener('click', () => openModal('register'));
  document.getElementById('goto-login')?.addEventListener('click', () => openModal('login'));
  document.getElementById('goto-forgot')?.addEventListener('click', () => openModal('forgot'));
  document.getElementById('goto-login-from-forgot')?.addEventListener('click', () => openModal('login'));
  document.getElementById('back-to-login-after-reset')?.addEventListener('click', () => {
    document.getElementById('forgot-form-view').style.display = 'block';
    document.getElementById('forgot-success-view').style.display = 'none';
    openModal('login');
  });

  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
}

// ============================================================
// SESSION CHECK (redirect if already logged in)
// ============================================================
export async function checkSessionOnLanding() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session) window.location.href = 'dashboard.html';
}

// ============================================================
// INIT
// ============================================================
export function initAuth() {
  initModalNav();
  initLogin();
  initRegister();
  initForgot();
}

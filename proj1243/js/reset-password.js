// ============================================================
// RESET PASSWORD PAGE — JS
// ============================================================
import supabaseClient from './supabase-config.js';

function isValidEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email); }

function togglePw(btnId, inputId, iconId) {
  const btn = document.getElementById(btnId);
  const input = document.getElementById(inputId);
  if (!btn || !input) return;
  btn.addEventListener('click', () => {
    const visible = input.type === 'text';
    input.type = visible ? 'password' : 'text';
    document.getElementById(iconId).innerHTML = visible
      ? `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`
      : `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
         <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
         <line x1="1" y1="1" x2="23" y2="23"/>`;
  });
}

function passwordStrength(password) {
  let score = 0;
  if (password.length >= 8)  score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  const labels = ['', 'Weak', 'Fair', 'Good', 'Strong', 'Very Strong'];
  const colors = ['', 'var(--color-rejected)', 'var(--color-pending)', 'var(--color-primary-muted)', 'var(--color-resolved)', 'var(--color-resolved)'];
  return { label: labels[score] || '', color: colors[score] || '' };
}

document.addEventListener('DOMContentLoaded', async () => {
  togglePw('new-pw-toggle', 'new-password', 'new-eye-icon');
  togglePw('confirm-pw-toggle', 'confirm-new-password', 'confirm-eye-icon');

  // Password strength indicator
  document.getElementById('new-password')?.addEventListener('input', (e) => {
    const pw = e.target.value;
    const s  = passwordStrength(pw);
    const el = document.getElementById('password-strength');
    el.textContent = pw ? `Strength: ${s.label}` : '';
    el.style.color = s.color;
  });

  // Check for hash token from Supabase
  const hash = window.location.hash;
  const params = new URLSearchParams(hash.replace('#', '?'));
  const accessToken  = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  const type         = params.get('type');

  if (!accessToken || type !== 'recovery') {
    document.getElementById('reset-form-view').style.display = 'none';
    document.getElementById('reset-invalid-view').style.display = 'block';
    return;
  }

  // Set session from URL tokens
  const { error: sessionError } = await supabaseClient.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
  if (sessionError) {
    document.getElementById('reset-form-view').style.display = 'none';
    document.getElementById('reset-invalid-view').style.display = 'block';
    return;
  }

  // Handle form submit
  const form = document.getElementById('reset-password-form');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();

    // Clear errors
    document.querySelectorAll('.form-error').forEach(el => el.classList.remove('visible'));
    document.querySelectorAll('.form-input.error').forEach(el => el.classList.remove('error'));
    document.getElementById('reset-error').classList.add('hidden');

    const newPw  = document.getElementById('new-password').value;
    const confPw = document.getElementById('confirm-new-password').value;
    let valid = true;

    if (newPw.length < 8) {
      document.getElementById('new-password').classList.add('error');
      document.getElementById('new-password-err').classList.add('visible');
      valid = false;
    }
    if (newPw !== confPw) {
      document.getElementById('confirm-new-password').classList.add('error');
      document.getElementById('confirm-new-password-err').classList.add('visible');
      valid = false;
    }
    if (!valid) return;

    document.getElementById('reset-btn-text').style.display = 'none';
    document.getElementById('reset-btn-spinner').style.display = 'inline-block';
    document.getElementById('reset-submit-btn').disabled = true;

    const { error } = await supabaseClient.auth.updateUser({ password: newPw });

    document.getElementById('reset-btn-text').style.display = 'inline';
    document.getElementById('reset-btn-spinner').style.display = 'none';
    document.getElementById('reset-submit-btn').disabled = false;

    if (error) {
      document.getElementById('reset-error-text').textContent = error.message || 'Could not update password.';
      document.getElementById('reset-error').classList.remove('hidden');
    } else {
      await supabaseClient.auth.signOut();
      document.getElementById('reset-form-view').style.display = 'none';
      document.getElementById('reset-success-view').style.display = 'block';
    }
  });
});

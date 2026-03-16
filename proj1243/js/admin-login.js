// ============================================================
// ADMIN LOGIN PAGE — JS
// ============================================================
import supabaseClient from './supabase-config.js';

function isValidEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email); }

document.addEventListener('DOMContentLoaded', async () => {
  // Check if already logged in as admin
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session) {
    const { data: profile } = await supabaseClient.from('user_profiles').select('role').eq('id', session.user.id).single();
    if (profile?.role === 'admin') { window.location.href = 'admin-dashboard.html'; return; }
  }

  // Show unauthorized banner
  const params = new URLSearchParams(window.location.search);
  if (params.get('error') === 'unauthorized') {
    document.getElementById('unauthorized-banner').classList.remove('hidden');
  }

  // Password toggle
  const pwBtn   = document.getElementById('admin-pw-toggle');
  const pwInput = document.getElementById('admin-password');
  pwBtn?.addEventListener('click', () => {
    const visible = pwInput.type === 'text';
    pwInput.type  = visible ? 'password' : 'text';
    document.getElementById('admin-eye-icon').innerHTML = visible
      ? `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`
      : `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
         <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
         <line x1="1" y1="1" x2="23" y2="23"/>`;
  });

  // Form submit
  document.getElementById('admin-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    document.querySelectorAll('.form-error').forEach(el => el.classList.remove('visible'));
    document.querySelectorAll('.form-input.error').forEach(el => el.classList.remove('error'));
    document.getElementById('admin-login-error').classList.add('hidden');

    const email    = document.getElementById('admin-email').value.trim();
    const password = document.getElementById('admin-password').value;
    let valid = true;

    if (!isValidEmail(email)) {
      document.getElementById('admin-email').classList.add('error');
      document.getElementById('admin-email-err').classList.add('visible');
      valid = false;
    }
    if (!password) {
      document.getElementById('admin-password').classList.add('error');
      document.getElementById('admin-password-err').classList.add('visible');
      valid = false;
    }
    if (!valid) return;

    document.getElementById('admin-login-text').style.display    = 'none';
    document.getElementById('admin-login-spinner').style.display = 'inline-block';
    document.getElementById('admin-login-btn').disabled = true;

    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });

    if (error) {
      document.getElementById('admin-login-text').style.display    = 'inline';
      document.getElementById('admin-login-spinner').style.display = 'none';
      document.getElementById('admin-login-btn').disabled = false;
      document.getElementById('admin-login-error-text').textContent = 'Invalid email or password.';
      document.getElementById('admin-login-error').classList.remove('hidden');
      return;
    }

    // Check admin role
    const { data: profile } = await supabaseClient.from('user_profiles').select('role').eq('id', data.user.id).single();
    if (!profile || profile.role !== 'admin') {
      await supabaseClient.auth.signOut();
      document.getElementById('admin-login-text').style.display    = 'inline';
      document.getElementById('admin-login-spinner').style.display = 'none';
      document.getElementById('admin-login-btn').disabled = false;
      document.getElementById('admin-login-error-text').textContent = 'Access denied. You do not have admin privileges.';
      document.getElementById('admin-login-error').classList.remove('hidden');
      return;
    }

    window.location.href = 'admin-dashboard.html';
  });
});

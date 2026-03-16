// ============================================================
// LANDING PAGE — JS
// ============================================================
import { initAuth, openModal, checkSessionOnLanding } from './auth.js';

document.addEventListener('DOMContentLoaded', async () => {
  await checkSessionOnLanding();
  initAuth();

  // Header buttons
  document.getElementById('header-login-btn')?.addEventListener('click', () => openModal('login'));
  document.getElementById('header-register-btn')?.addEventListener('click', () => openModal('register'));

  // Hero buttons
  document.getElementById('hero-login-btn')?.addEventListener('click', () => openModal('login'));
  document.getElementById('hero-register-btn')?.addEventListener('click', () => openModal('register'));

  // Action cards — open register to get started
  ['card-concern', 'card-appointment', 'card-inquiry'].forEach(id => {
    document.getElementById(id)?.addEventListener('click', () => openModal('register'));
  });

  // Handle ?auth=required query param
  const params = new URLSearchParams(window.location.search);
  if (params.get('auth') === 'required') openModal('login');
});

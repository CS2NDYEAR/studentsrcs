// ============================================================
// SUPABASE CONFIGURATION
// Replace these values with your own Supabase project credentials.
// Found in: Supabase Dashboard > Project Settings > API
// ============================================================

const SUPABASE_URL = 'https://indmshqtgjwoylkrxnjs.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImluZG1zaHF0Z2p3b3lsa3J4bmpzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIyNzIwNjQsImV4cCI6MjA4Nzg0ODA2NH0.8ZWV_JfPL9sWoOzYOb69LmwiUwmKE2AXoWWD7Xoh9ao';

const { createClient } = supabase;
const supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export default supabaseClient;

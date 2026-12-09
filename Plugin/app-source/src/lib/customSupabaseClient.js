import { createClient } from '@supabase/supabase-js';
const config = window.CZ_ATTENDANCE_CONFIG;
const customSupabaseClient = createClient(config.supabaseUrl, config.supabaseKey, {
  auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, storageKey: 'cz-wordpress-attendance-auth' }
});
export default customSupabaseClient;
export { customSupabaseClient, customSupabaseClient as supabase };

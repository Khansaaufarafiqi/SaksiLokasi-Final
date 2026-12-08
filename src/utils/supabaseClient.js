import { createClient } from '@supabase/supabase-js';

const projectRef = 'zuwomonoykrwjzckbcxu';
const supabaseUrl = 'https://' + projectRef + '.supabase.co';
const supabaseAnonKey = 'sb_publishable_r1UG5tRK_d6bK-8Lqy3XCA_8RSoeawk';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false },
    })
  : null;

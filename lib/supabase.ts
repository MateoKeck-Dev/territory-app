import { AppState } from 'react-native';
import AsyncStorage from 'expo-sqlite/kv-store';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/**
 * The Supabase client, or null when the app has no Supabase config. Walks,
 * the den and quests all work without it: only friends need the server, and
 * the Friends tab says so instead of crashing.
 */
export const supabase: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          storage: AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          // No URL-based session handoff on native.
          detectSessionInUrl: false,
        },
      })
    : null;

if (!supabase) {
  console.warn(
    '[territory-app] No Supabase config: friends are off. Set EXPO_PUBLIC_SUPABASE_URL and ' +
      'EXPO_PUBLIC_SUPABASE_ANON_KEY in your .env, then restart Expo with `expo start -c`.',
  );
}

// Supabase's token auto-refresh runs on a timer; pause it when the app is
// backgrounded and resume on foreground so we don't burn refreshes.
AppState.addEventListener('change', (state) => {
  if (!supabase) return;
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});

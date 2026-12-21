import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const config = window.SUPABASE_CONFIG;
(async () => {
  if (!config || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(config.url) ||
      !config.publishableKey || config.publishableKey.includes("YOUR_")) {
    throw new Error("supabase-config.js dosyasına Project URL ve publishable key girilmelidir.");
  }
  const client = createClient(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { "x-application-name": "sekil-ciz-demo" } }
  });
  window.supabaseClient = client;
  window.__resolveSupabaseReady(client);
})().catch(error => window.__rejectSupabaseReady(error));

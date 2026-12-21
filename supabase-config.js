"use strict";
// Supabase Dashboard > Project Settings > API bölümündeki değerleri buraya girin.
// Yalnızca publishable (sb_publishable_...) anahtarı kullanın. service_role/secret key kullanmayın.
window.supabaseReady = new Promise((resolve, reject) => {
  window.__resolveSupabaseReady = resolve;
  window.__rejectSupabaseReady = reject;
});
window.SUPABASE_CONFIG = Object.freeze({
  url: "https://cwuddzdkyzepajnunjtj.supabase.co",
  publishableKey: "sb_publishable_-_f6F1IzSnzWExjVKrkHeQ_Way0e9xE"
});

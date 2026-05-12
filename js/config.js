// ============================================================
// CONFIG — these are PUBLIC keys, safe to commit
// Fill these in after creating your Supabase project + Cloudinary account
// See README.md for step-by-step setup
// ============================================================

window.APP_CONFIG = {
  // Supabase — get from Project Settings → API
  supabaseUrl: "YOUR_SUPABASE_URL",            // e.g. https://abcdefghijk.supabase.co
  supabaseAnonKey: "YOUR_SUPABASE_ANON_KEY",   // the long "anon public" key (safe to expose)

  // Cloudinary — get from Dashboard
  cloudinaryCloudName: "YOUR_CLOUD_NAME",      // shown on the Cloudinary dashboard
  cloudinaryUploadPreset: "protect_animals",   // unsigned upload preset name you create (see README)

  // Recording
  maxRecordSeconds: 60,                        // hard cap for a single recording

  // Netlify Function path for secure deletes (do not change unless you move the function)
  deleteFunctionPath: "/.netlify/functions/delete-video",
};

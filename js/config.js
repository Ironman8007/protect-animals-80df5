// ============================================================
// CONFIG — these are PUBLIC keys, safe to commit
// Fill these in after creating your Supabase project + Cloudinary account
// See README.md for step-by-step setup
// ============================================================

window.APP_CONFIG = {
  // Supabase — get from Project Settings → API
  supabaseUrl: "https://wjszvxbiqewrsrxjskar.supabase.co",
  supabaseAnonKey: "sb_publishable_EDEu8ajygy5ldZFhF8ufUw_7WnoeBkv",

  // Cloudinary — get from Dashboard
  cloudinaryCloudName: "YOUR_CLOUD_NAME",      // shown on the Cloudinary dashboard
  cloudinaryUploadPreset: "protect_animals",   // unsigned upload preset name you create (see README)

  // Recording
  maxRecordSeconds: 60,                        // hard cap for a single recording

  // Netlify Function path for secure deletes (do not change unless you move the function)
  deleteFunctionPath: "/.netlify/functions/delete-video",
};

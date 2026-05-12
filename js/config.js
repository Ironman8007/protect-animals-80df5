// ============================================================
// CONFIG — these are PUBLIC keys, safe to commit
// Fill these in after creating your Supabase project + Cloudinary account
// See README.md for step-by-step setup
// ============================================================

window.APP_CONFIG = {
  // Supabase — get from Project Settings → API
  supabaseUrl: "https://wjszvxbiqewrsrxjskar.supabase.co",
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indqc3p2eGJpcWV3cnNyeGpza2FyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg1NDU0MDIsImV4cCI6MjA5NDEyMTQwMn0.gsXJ3e0rbm1njSUkHrP6aB1IgWa2BAs2Z5EVNnVdZRE",

  // Cloudinary — get from Dashboard
  cloudinaryCloudName: "YOUR_CLOUD_NAME",      // shown on the Cloudinary dashboard
  cloudinaryUploadPreset: "protect_animals",   // unsigned upload preset name you create (see README)

  // Recording
  maxRecordSeconds: 60,                        // hard cap for a single recording

  // Netlify Function path for secure deletes (do not change unless you move the function)
  deleteFunctionPath: "/.netlify/functions/delete-video",
};

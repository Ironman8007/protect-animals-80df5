// Netlify Function: delete a report (DB row + Cloudinary video)
// Auth model: caller sends their Supabase JWT in the Authorization header.
// We attempt the DB delete with that JWT — Supabase RLS only allows it if the
// user is in the `admins` table. If the delete returns 0 rows, we abort.
//
// Required env vars (set in Netlify dashboard → Site settings → Environment variables):
//   SUPABASE_URL
//   SUPABASE_ANON_KEY
//   CLOUDINARY_CLOUD_NAME
//   CLOUDINARY_API_KEY
//   CLOUDINARY_API_SECRET

const crypto = require("crypto");

exports.handler = async (event) => {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: cors };
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers: cors, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  const authHeader = event.headers.authorization || event.headers.Authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return { statusCode: 401, headers: cors, body: JSON.stringify({ error: "Missing auth token" }) };
  }
  const userJwt = authHeader.slice(7);

  let payload;
  try { payload = JSON.parse(event.body || "{}"); }
  catch { return { statusCode: 400, headers: cors, body: JSON.stringify({ error: "Invalid JSON" }) }; }

  const { id, cloudinary_public_id } = payload;
  if (!id) {
    return { statusCode: 400, headers: cors, body: JSON.stringify({ error: "Missing report id" }) };
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    return { statusCode: 500, headers: cors, body: JSON.stringify({ error: "Server not configured (Supabase env)" }) };
  }

  // 1) Delete the DB row using the user's JWT. RLS will block if not an admin.
  let deleted;
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/reports?id=eq.${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: {
        "apikey": supabaseAnonKey,
        "Authorization": `Bearer ${userJwt}`,
        "Prefer": "return=representation",
        "Content-Type": "application/json",
      },
    });
    if (!res.ok) {
      const t = await res.text();
      return { statusCode: res.status, headers: cors, body: JSON.stringify({ error: `Supabase error: ${t}` }) };
    }
    deleted = await res.json();
  } catch (err) {
    return { statusCode: 502, headers: cors, body: JSON.stringify({ error: "Supabase call failed: " + err.message }) };
  }

  if (!Array.isArray(deleted) || deleted.length === 0) {
    // RLS silently filtered the row → caller is not an admin or row doesn't exist
    return { statusCode: 403, headers: cors, body: JSON.stringify({ error: "Not authorized to delete this report." }) };
  }

  // 2) DB delete succeeded — now delete the Cloudinary asset (best-effort).
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (cloudinary_public_id && cloudName && apiKey && apiSecret) {
    try {
      await destroyCloudinaryVideo({
        publicId: cloudinary_public_id,
        cloudName, apiKey, apiSecret,
      });
    } catch (err) {
      // Don't fail the whole request — DB row is already gone.
      console.warn("Cloudinary destroy failed:", err.message);
    }
  }

  return { statusCode: 200, headers: cors, body: JSON.stringify({ ok: true }) };
};

async function destroyCloudinaryVideo({ publicId, cloudName, apiKey, apiSecret }) {
  const timestamp = Math.floor(Date.now() / 1000);
  // Sign: alphabetically sorted params + api_secret, SHA-1 hex.
  const toSign = `public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash("sha1").update(toSign).digest("hex");

  const form = new URLSearchParams();
  form.append("public_id", publicId);
  form.append("timestamp", String(timestamp));
  form.append("api_key", apiKey);
  form.append("signature", signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/video/destroy`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`HTTP ${res.status}: ${text}`);
  }
  return res.json();
}

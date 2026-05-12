(() => {
  "use strict";

  const cfg = window.APP_CONFIG;
  const supabase = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);

  const $ = (id) => document.getElementById(id);
  const loginSection = $("loginSection");
  const adminSection = $("adminSection");
  const loginForm = $("loginForm");
  const emailInput = $("emailInput");
  const passwordInput = $("passwordInput");
  const loginBtn = $("loginBtn");
  const loginError = $("loginError");
  const logoutBtn = $("logoutBtn");
  const adminGrid = $("adminGrid");
  const adminMeta = $("adminMeta");
  const adminEmpty = $("adminEmpty");
  const confirmModal = $("confirmModal");
  const confirmDeleteBtn = $("confirmDeleteBtn");
  const playerModal = $("playerModal");
  const playerVideo = $("playerVideo");
  const playerMeta = $("playerMeta");

  let pendingDelete = null;
  let session = null;

  // ---------- Auth ----------
  async function checkSession() {
    const { data } = await supabase.auth.getSession();
    session = data.session;
    if (session) showAdmin();
    else showLogin();
  }

  function showLogin() {
    loginSection.classList.remove("hidden");
    adminSection.classList.add("hidden");
    logoutBtn.classList.add("hidden");
  }

  function showAdmin() {
    loginSection.classList.add("hidden");
    adminSection.classList.remove("hidden");
    logoutBtn.classList.remove("hidden");
    loadAllReports();
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.classList.add("hidden");
    loginBtn.disabled = true;
    loginBtn.textContent = "Signing in…";
    const { data, error } = await supabase.auth.signInWithPassword({
      email: emailInput.value.trim(),
      password: passwordInput.value,
    });
    loginBtn.disabled = false;
    loginBtn.textContent = "Sign in";
    if (error) {
      loginError.textContent = error.message;
      loginError.classList.remove("hidden");
      return;
    }
    session = data.session;
    showAdmin();
  });

  logoutBtn.addEventListener("click", async () => {
    await supabase.auth.signOut();
    session = null;
    showLogin();
  });

  // ---------- Reports ----------
  async function loadAllReports() {
    adminMeta.textContent = "Loading…";
    const { data, error, count } = await supabase
      .from("reports")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false });
    if (error) {
      console.error(error);
      adminMeta.textContent = "Failed to load.";
      return;
    }
    adminGrid.innerHTML = "";
    if (!data || data.length === 0) {
      adminEmpty.classList.remove("hidden");
      adminMeta.textContent = "0 reports";
      return;
    }
    adminEmpty.classList.add("hidden");
    adminMeta.textContent = `${count ?? data.length} report${count === 1 ? "" : "s"} · admin view`;
    data.forEach((row, i) => {
      const card = renderAdminCard(row);
      card.style.animationDelay = Math.min(i, 8) * 30 + "ms";
      adminGrid.appendChild(card);
    });
  }

  function renderAdminCard(row) {
    const card = document.createElement("article");
    card.className = "report-card";

    const thumb = document.createElement("div");
    thumb.className = "card-thumb";
    thumb.style.cursor = "pointer";
    thumb.addEventListener("click", () => openPlayer(row));
    const img = document.createElement("img");
    img.alt = "Report thumbnail";
    img.loading = "lazy";
    img.src = thumbnailFor(row);
    thumb.appendChild(img);
    const playOverlay = document.createElement("div");
    playOverlay.className = "card-play";
    const playIcon = document.createElement("div");
    playIcon.className = "card-play-icon";
    playOverlay.appendChild(playIcon);
    thumb.appendChild(playOverlay);
    card.appendChild(thumb);

    const body = document.createElement("div");
    body.className = "card-body";
    const loc = document.createElement("div");
    loc.className = "card-location";
    loc.textContent = row.location ? `📍 ${row.location}` : "📍 Location unknown";
    body.appendChild(loc);
    if (row.description) {
      const desc = document.createElement("div");
      desc.className = "card-description";
      desc.textContent = row.description;
      body.appendChild(desc);
    }
    const footer = document.createElement("div");
    footer.className = "card-footer";
    const left = document.createElement("span");
    left.className = "card-reporter";
    left.textContent = `${row.reporter_name || "Anonymous"} · ${timeAgo(row.created_at)}`;
    const delBtn = document.createElement("button");
    delBtn.className = "delete-btn";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      promptDelete(row);
    });
    footer.appendChild(left);
    footer.appendChild(delBtn);
    body.appendChild(footer);
    card.appendChild(body);
    return card;
  }

  function thumbnailFor(row) {
    if (!row.cloudinary_public_id) return "";
    return `https://res.cloudinary.com/${cfg.cloudinaryCloudName}/video/upload/so_2,w_640,h_360,c_fill,q_auto,f_jpg/${row.cloudinary_public_id}.jpg`;
  }

  // ---------- Delete ----------
  function promptDelete(row) {
    pendingDelete = row;
    confirmModal.classList.remove("hidden");
  }

  confirmModal.querySelectorAll("[data-cancel]").forEach((el) =>
    el.addEventListener("click", () => {
      confirmModal.classList.add("hidden");
      pendingDelete = null;
    })
  );

  confirmDeleteBtn.addEventListener("click", async () => {
    if (!pendingDelete) return;
    const row = pendingDelete;
    confirmDeleteBtn.disabled = true;
    confirmDeleteBtn.textContent = "Deleting…";
    try {
      const res = await fetch(cfg.deleteFunctionPath, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          id: row.id,
          cloudinary_public_id: row.cloudinary_public_id,
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `Delete failed (${res.status})`);
      }
      confirmModal.classList.add("hidden");
      pendingDelete = null;
      await loadAllReports();
    } catch (err) {
      console.error(err);
      alert("Delete failed: " + err.message);
    } finally {
      confirmDeleteBtn.disabled = false;
      confirmDeleteBtn.textContent = "Delete permanently";
    }
  });

  // ---------- Player ----------
  function openPlayer(row) {
    playerVideo.src = row.video_url;
    playerVideo.load();
    playerVideo.play().catch(() => {});
    const parts = [];
    if (row.location) parts.push(`📍 ${row.location}`);
    if (row.reporter_name) parts.push(`👤 ${row.reporter_name}`);
    parts.push(`🕒 ${timeAgo(row.created_at)}`);
    playerMeta.innerHTML = `
      <div style="padding: 1rem 1.25rem; color: var(--text);">
        <div style="display:flex; flex-wrap:wrap; gap:.75rem; font-size:.85rem; color:var(--text-muted); margin-bottom:.5rem;">${parts.join(" · ")}</div>
        ${row.description ? `<p>${escapeHtml(row.description)}</p>` : ""}
      </div>
    `;
    playerModal.classList.remove("hidden");
  }

  playerModal.querySelectorAll("[data-close-player]").forEach((el) =>
    el.addEventListener("click", () => {
      playerVideo.pause();
      playerVideo.src = "";
      playerModal.classList.add("hidden");
    })
  );

  // ---------- Helpers ----------
  function timeAgo(iso) {
    const d = new Date(iso);
    const diff = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diff < 60) return "just now";
    if (diff < 3600) return Math.floor(diff / 60) + "m ago";
    if (diff < 86400) return Math.floor(diff / 3600) + "h ago";
    if (diff < 604800) return Math.floor(diff / 86400) + "d ago";
    return d.toLocaleDateString();
  }
  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  checkSession();
})();

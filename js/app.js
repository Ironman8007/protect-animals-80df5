(() => {
  "use strict";

  const cfg = window.APP_CONFIG;
  if (!cfg || cfg.supabaseUrl.startsWith("YOUR_")) {
    console.warn("APP_CONFIG not set — fill in js/config.js. See README.md.");
  }

  const supabase = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: false },
  });

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const reportBtn = $("reportBtn");
  const modal = $("recordModal");
  const stages = modal.querySelectorAll(".record-stage");
  const startCameraBtn = $("startCameraBtn");
  const permissionError = $("permissionError");
  const liveVideo = $("liveVideo");
  const flipCamBtn = $("flipCamBtn");
  const recIndicator = $("recIndicator");
  const recTimer = $("recTimer");
  const recordToggleBtn = $("recordToggleBtn");
  const recordHint = $("recordHint");
  const previewVideo = $("previewVideo");
  const reportForm = $("reportForm");
  const retakeBtn = $("retakeBtn");
  const submitBtn = $("submitBtn");
  const progressFill = $("progressFill");
  const uploadStatus = $("uploadStatus");
  const doneBtn = $("doneBtn");
  const errorText = $("errorText");
  const errorRetryBtn = $("errorRetryBtn");
  const feedGrid = $("feedGrid");
  const feedMeta = $("feedMeta");
  const feedEmpty = $("feedEmpty");
  const playerModal = $("playerModal");
  const playerVideo = $("playerVideo");
  const playerMeta = $("playerMeta");

  // ---------- State ----------
  let mediaStream = null;
  let mediaRecorder = null;
  let recordedChunks = [];
  let recordedBlob = null;
  let recordingTimer = null;
  let recordStartTime = 0;
  let currentFacing = "environment";

  // ---------- Stage transitions ----------
  function showStage(name) {
    stages.forEach((s) => s.classList.toggle("hidden", s.dataset.stage !== name));
  }

  function openModal() {
    modal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    showStage("permission");
    permissionError.classList.add("hidden");
  }

  function closeModal() {
    modal.classList.add("hidden");
    document.body.style.overflow = "";
    stopStream();
    resetRecording();
  }

  modal.querySelectorAll("[data-close]").forEach((el) => el.addEventListener("click", closeModal));

  reportBtn.addEventListener("click", openModal);

  // ---------- Camera ----------
  async function startCamera(facing = currentFacing) {
    permissionError.classList.add("hidden");
    try {
      if (mediaStream) stopStream();
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      });
      liveVideo.srcObject = mediaStream;
      currentFacing = facing;
      showStage("recording");
    } catch (err) {
      console.error("getUserMedia failed:", err);
      permissionError.textContent =
        err.name === "NotAllowedError"
          ? "Camera permission denied. Please enable it in your browser settings and try again."
          : "Could not access camera: " + (err.message || err.name);
      permissionError.classList.remove("hidden");
    }
  }

  function stopStream() {
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
      mediaStream = null;
    }
    liveVideo.srcObject = null;
  }

  startCameraBtn.addEventListener("click", () => startCamera());

  flipCamBtn.addEventListener("click", async () => {
    if (mediaRecorder && mediaRecorder.state === "recording") return;
    const next = currentFacing === "environment" ? "user" : "environment";
    await startCamera(next);
  });

  // ---------- Recording ----------
  function pickMimeType() {
    const candidates = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
      "video/mp4",
    ];
    for (const m of candidates) {
      if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m;
    }
    return "";
  }

  function startRecording() {
    if (!mediaStream) return;
    recordedChunks = [];
    const mimeType = pickMimeType();
    try {
      mediaRecorder = new MediaRecorder(mediaStream, mimeType ? { mimeType } : undefined);
    } catch (err) {
      showError("Recording not supported on this browser. Try Chrome on Android or Safari iOS 14.3+.");
      return;
    }
    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) recordedChunks.push(e.data);
    };
    mediaRecorder.onstop = onRecordingStopped;
    mediaRecorder.start();
    recordStartTime = Date.now();
    recIndicator.classList.remove("hidden");
    recordToggleBtn.classList.add("is-recording");
    recordToggleBtn.setAttribute("aria-label", "Stop recording");
    recordHint.textContent = "Tap again to stop";

    recordingTimer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - recordStartTime) / 1000);
      recTimer.textContent = formatTime(elapsed);
      if (elapsed >= cfg.maxRecordSeconds) stopRecording();
    }, 250);
  }

  function stopRecording() {
    if (mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.stop();
    }
    clearInterval(recordingTimer);
    recordingTimer = null;
    recordToggleBtn.classList.remove("is-recording");
    recordToggleBtn.setAttribute("aria-label", "Start recording");
    recIndicator.classList.add("hidden");
  }

  function onRecordingStopped() {
    const mimeType = mediaRecorder.mimeType || "video/webm";
    recordedBlob = new Blob(recordedChunks, { type: mimeType });
    if (recordedBlob.size === 0) {
      showError("No video recorded. Please try again.");
      return;
    }
    const url = URL.createObjectURL(recordedBlob);
    previewVideo.src = url;
    stopStream();
    showStage("preview");
  }

  recordToggleBtn.addEventListener("click", () => {
    if (mediaRecorder && mediaRecorder.state === "recording") {
      stopRecording();
    } else {
      startRecording();
    }
  });

  retakeBtn.addEventListener("click", async () => {
    resetRecording();
    await startCamera();
  });

  function resetRecording() {
    if (mediaRecorder && mediaRecorder.state === "recording") {
      try { mediaRecorder.stop(); } catch {}
    }
    mediaRecorder = null;
    recordedChunks = [];
    if (previewVideo.src) {
      URL.revokeObjectURL(previewVideo.src);
      previewVideo.src = "";
    }
    recordedBlob = null;
    recordToggleBtn.classList.remove("is-recording");
    recIndicator.classList.add("hidden");
    recTimer.textContent = "0:00";
    recordHint.textContent = `Tap to start recording (max ${cfg.maxRecordSeconds}s)`;
    if (recordingTimer) { clearInterval(recordingTimer); recordingTimer = null; }
    reportForm.reset();
  }

  function formatTime(s) {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r.toString().padStart(2, "0")}`;
  }

  // ---------- Submit ----------
  reportForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!recordedBlob) return;
    const location = $("locationInput").value.trim() || null;
    const description = $("descriptionInput").value.trim() || null;
    const reporter = $("reporterInput").value.trim() || null;

    showStage("uploading");
    progressFill.style.width = "0%";
    uploadStatus.textContent = "Uploading evidence…";

    try {
      const cloudResult = await uploadToCloudinary(recordedBlob, (pct) => {
        progressFill.style.width = pct + "%";
      });
      uploadStatus.textContent = "Saving report…";
      progressFill.style.width = "100%";

      const { error } = await supabase.from("reports").insert({
        video_url: cloudResult.secure_url,
        cloudinary_public_id: cloudResult.public_id,
        duration: Math.round(cloudResult.duration || 0),
        location,
        description,
        reporter_name: reporter,
      });
      if (error) throw error;

      showStage("success");
      await loadFeed();
    } catch (err) {
      console.error("Submit failed:", err);
      showError(err.message || "Upload failed. Please check your connection and try again.");
    }
  });

  function uploadToCloudinary(blob, onProgress) {
    return new Promise((resolve, reject) => {
      const url = `https://api.cloudinary.com/v1_1/${cfg.cloudinaryCloudName}/video/upload`;
      const form = new FormData();
      const ext = (blob.type.includes("mp4")) ? "mp4" : "webm";
      form.append("file", blob, `report-${Date.now()}.${ext}`);
      form.append("upload_preset", cfg.cloudinaryUploadPreset);

      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try { resolve(JSON.parse(xhr.responseText)); }
          catch (e) { reject(new Error("Invalid response from CDN.")); }
        } else {
          let msg = `Upload failed (${xhr.status})`;
          try {
            const parsed = JSON.parse(xhr.responseText);
            if (parsed.error && parsed.error.message) msg = parsed.error.message;
          } catch {}
          reject(new Error(msg));
        }
      };
      xhr.onerror = () => reject(new Error("Network error during upload."));
      xhr.send(form);
    });
  }

  function showError(msg) {
    errorText.textContent = msg;
    showStage("error");
  }

  errorRetryBtn.addEventListener("click", () => {
    if (recordedBlob) {
      showStage("preview");
    } else {
      showStage("permission");
    }
  });

  doneBtn.addEventListener("click", closeModal);

  // ---------- Feed ----------
  async function loadFeed() {
    feedMeta.textContent = "Loading…";
    const { data, error, count } = await supabase
      .from("reports")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .limit(60);
    if (error) {
      console.error(error);
      feedMeta.textContent = "Could not load reports.";
      return;
    }
    feedGrid.innerHTML = "";
    if (!data || data.length === 0) {
      feedEmpty.classList.remove("hidden");
      feedMeta.textContent = "0 reports";
      return;
    }
    feedEmpty.classList.add("hidden");
    feedMeta.textContent = `${count ?? data.length} report${count === 1 ? "" : "s"}`;
    data.forEach((row, i) => {
      const card = renderCard(row);
      card.style.animationDelay = Math.min(i, 8) * 30 + "ms";
      feedGrid.appendChild(card);
    });
  }

  function renderCard(row) {
    const card = document.createElement("article");
    card.className = "report-card";
    card.addEventListener("click", () => openPlayer(row));

    const thumb = document.createElement("div");
    thumb.className = "card-thumb";
    const img = document.createElement("img");
    img.alt = "Report thumbnail";
    img.loading = "lazy";
    img.src = thumbnailFor(row);
    img.onerror = () => { img.replaceWith(makeVideoThumb(row)); };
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
    const reporter = document.createElement("span");
    reporter.className = "card-reporter";
    reporter.textContent = row.reporter_name || "Anonymous";
    const time = document.createElement("span");
    time.textContent = timeAgo(row.created_at);
    footer.appendChild(reporter);
    footer.appendChild(time);
    body.appendChild(footer);
    card.appendChild(body);
    return card;
  }

  function thumbnailFor(row) {
    if (!row.cloudinary_public_id) return "";
    // Cloudinary auto-generated poster frame from the video
    return `https://res.cloudinary.com/${cfg.cloudinaryCloudName}/video/upload/so_2,w_640,h_360,c_fill,q_auto,f_jpg/${row.cloudinary_public_id}.jpg`;
  }

  function makeVideoThumb(row) {
    const v = document.createElement("video");
    v.src = row.video_url;
    v.muted = true;
    v.playsInline = true;
    v.preload = "metadata";
    return v;
  }

  function timeAgo(iso) {
    const d = new Date(iso);
    const diff = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diff < 60) return "just now";
    if (diff < 3600) return Math.floor(diff / 60) + "m ago";
    if (diff < 86400) return Math.floor(diff / 3600) + "h ago";
    if (diff < 604800) return Math.floor(diff / 86400) + "d ago";
    return d.toLocaleDateString();
  }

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
    document.body.style.overflow = "hidden";
  }

  function closePlayer() {
    playerVideo.pause();
    playerVideo.src = "";
    playerModal.classList.add("hidden");
    document.body.style.overflow = "";
  }

  playerModal.querySelectorAll("[data-close-player]").forEach((el) =>
    el.addEventListener("click", closePlayer)
  );

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // ---------- Realtime updates ----------
  supabase
    .channel("reports-feed")
    .on("postgres_changes", { event: "*", schema: "public", table: "reports" }, () => {
      loadFeed();
    })
    .subscribe();

  // ---------- Boot ----------
  loadFeed();
})();

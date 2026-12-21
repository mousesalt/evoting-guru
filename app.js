(function () {
  const RECEIPT_PREFIX = "evoting_sida_receipt_";
  const DONUT_COLORS = ["#0f766e", "#d97706", "#0284c7", "#7c3aed", "#dc2626", "#16a34a"];

  let state = null;          // State terakhir dari API getState()
  let activeTab = "";        // Tab aktif
  let reportSubTab = "all";  // "all" | "voted" | "not_voted"
  let countdownTimer = null;
  let refreshTimer = null;
  let modalOnConfirm = null;

  // ---- Utilities ----
  const $ = (id) => document.getElementById(id);

  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function initials(name) {
    const cleaned = String(name || "?")
      .replace(/,.*$/, "")
      .replace(/^(Drs\.|Dra\.|Tgk\.|H\.|Hj\.)\s*/i, "")
      .trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function fmtDateTime(iso) {
    if (!iso) return "-";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "-";
    return d.toLocaleString("id-ID", {
      day: "2-digit", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit"
    }) + " WIB";
  }

  function fmtDateLong(iso) {
    const d = iso ? new Date(iso) : new Date();
    return d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
  }

  function toLocalInputValue(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function parseLines(text) {
    return String(text || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  }

  function logoSvgHtml(size) {
    return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="4" y="4" width="56" height="56" rx="14" fill="#0f766e" stroke="#fbbf24" stroke-width="3"/>
      <path d="M18 40 L32 16 L46 40 Z" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
      <text x="32" y="49" text-anchor="middle" fill="#fef3c7" font-family="Arial, sans-serif" font-weight="800" font-size="14">SH</text>
    </svg>`;
  }

  function applyBrandLogo(container, size) {
    if (!container) return;
    const path = (window.EVOTING_CONFIG && window.EVOTING_CONFIG.LOGO_PATH) || "";
    container.innerHTML = logoSvgHtml(size);
    if (path) {
      const img = new Image();
      img.alt = "Logo Sekolah";
      img.onload = () => {
        container.innerHTML = "";
        container.appendChild(img);
      };
      img.src = path;
    }
  }

  function toast(message, type) {
    const wrap = $("toast-container");
    const el = document.createElement("div");
    el.className = "toast " + (type || "");
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateX(14px)";
      el.style.transition = "all 0.2s ease";
      setTimeout(() => el.remove(), 220);
    }, 3400);
  }

  function votingPhase(pengaturan) {
    const now = Date.now();
    const start = new Date(pengaturan.waktu_mulai).getTime();
    const end = new Date(pengaturan.waktu_selesai).getTime();
    if (!pengaturan.status_aktif) return { key: "closed", label: "Ditutup Panitia", badge: "badge-danger" };
    if (now < start) return { key: "upcoming", label: "Belum Dibuka", badge: "badge-warn" };
    if (now > end) return { key: "ended", label: "Waktu Berakhir", badge: "badge-gray" };
    return { key: "open", label: "Voting Berlangsung", badge: "badge-success" };
  }

  // ---- Modal helpers ----
  function openModal(title, bodyHtml, footHtml, small) {
    $("modal-title").textContent = title;
    $("modal-body").innerHTML = bodyHtml;
    $("modal-foot").innerHTML = footHtml || `<button type="button" class="btn btn-secondary" data-modal-close>Tutup</button>`;
    $("modal-box").classList.toggle("modal-sm", Boolean(small));
    $("modal-backdrop").classList.remove("hidden");
    document.querySelectorAll("[data-modal-close]").forEach(btn => {
      btn.onclick = closeModal;
    });
  }

  function closeModal() {
    $("modal-backdrop").classList.add("hidden");
    modalOnConfirm = null;
  }

  function getStoredReceipt(userId) {
    try { return JSON.parse(localStorage.getItem(RECEIPT_PREFIX + userId) || "null"); } catch (_) { return null; }
  }
  function saveReceipt(userId, obj) {
    try { localStorage.setItem(RECEIPT_PREFIX + userId, JSON.stringify(obj)); } catch (_) {}
  }

  // ---- Mode Banner ----
  function renderModeBanner() {
    const banner = $("mode-banner");
    const txt = $("mode-banner-text");
    const acts = $("mode-banner-actions");
    if (window.EvotingAPI.isLive()) {
      banner.classList.add("hidden");
      return;
      txt.innerHTML = "<strong>Terhubung ke Supabase Live</strong> — Data tersimpan aman di PostgreSQL dengan RLS &amp; RPC.";
      acts.innerHTML = "";
    } else {
      banner.classList.remove("live");
      txt.innerHTML = "<strong>Mode Simulasi Lokal</strong> — Isi <code>SUPABASE_URL</code> &amp; <code>SUPABASE_ANON_KEY</code> di <code>config.js</code> untuk mengaktifkan database online.";
      acts.innerHTML = `<button type="button" id="reset-demo-storage-btn">Reset Data Simulasi</button>`;
      $("reset-demo-storage-btn").onclick = () => {
        if (confirm("Reset seluruh data simulasi lokal ke kondisi awal?")) {
          window.EvotingAPI.resetDemoStorage();
          toast("Data simulasi lokal telah direset.", "success");
          showLogin();
        }
      };
    }
  }

  // ---- Login View ----
  async function showLogin() {
    stopTimers();
    state = null;
    $("app-view").classList.add("hidden");
    $("login-view").classList.remove("hidden");
    $("login-error").classList.add("hidden");

    const cfg = window.EVOTING_CONFIG || {};
    applyBrandLogo($("login-logo-box"), 40);
    $("login-school-name").textContent = cfg.SCHOOL_NAME || "SMKS BP Sirajul Huda Al-Aziziyah";
    $("login-school-npsn").textContent = `NPSN: ${cfg.SCHOOL_NPSN || "-"} • Kabupaten Pidie, Aceh`;
    $("login-footer-address").textContent = cfg.SCHOOL_ADDRESS || "";

    const infoRes = await window.EvotingAPI.getPublicInfo();
    if (infoRes && infoRes.ok && infoRes.data) {
      const d = infoRes.data;
      $("login-school-name").textContent = d.nama_sekolah || cfg.SCHOOL_NAME;
      $("login-school-npsn").textContent = `NPSN: ${d.npsn || cfg.SCHOOL_NPSN} • TA ${d.tahun_pelajaran || cfg.ACADEMIC_YEAR}`;
      $("login-election-title").textContent = `E-Voting ${d.judul_pemilihan || "Pemilihan Guru Bahasa Indonesia"}`;
      $("login-election-period").textContent = `${d.periode_label || ""} — Pemungutan suara elektronik langsung, umum, bebas, rahasia, jujur, dan adil (LUBER JURDIL).`;
      $("login-stat-kandidat").textContent = d.total_kandidat != null ? d.total_kandidat : "2";
      $("login-stat-pemilih").textContent = d.total_pemilih != null ? d.total_pemilih : "5";
      $("login-footer-address").textContent = d.alamat_sekolah || cfg.SCHOOL_ADDRESS;
    } else if (infoRes && infoRes.error && window.EvotingAPI.isLive()) {
      $("login-error").textContent = "Koneksi Supabase bermasalah: " + infoRes.error;
      $("login-error").classList.remove("hidden");
    }
  }

  // ---- Load State & Launch App ----
  async function loadApp(keepTab) {
    const res = await window.EvotingAPI.getState();
    if (!res || !res.ok) {
      if (res && res.unauthorized) {
        showLogin();
        return;
      }
      toast((res && res.error) || "Gagal memuat data.", "error");
      return;
    }
    state = res;
    $("login-view").classList.add("hidden");
    $("app-view").classList.remove("hidden");

    applyBrandLogo($("sidebar-logo-box"), 32);
    $("sidebar-school-name").textContent = state.pengaturan.nama_sekolah || "SMKS BP Sirajul Huda";
    $("user-display-name").textContent = state.user.nama_lengkap;
    $("user-display-role").textContent = state.user.role === "admin" ? "Admin Panitia" : (state.user.jabatan || "Pemilih");
    $("user-avatar").textContent = initials(state.user.nama_lengkap);
    $("app-footer-text").textContent = `Sistem E-Voting ${state.pengaturan.judul_pemilihan} • ${state.pengaturan.nama_sekolah} (NPSN: ${state.pengaturan.npsn})`;

    const phase = votingPhase(state.pengaturan);
    const badge = $("topbar-status-badge");
    badge.className = "badge " + phase.badge;
    badge.textContent = phase.label;

    if (!keepTab || !activeTab) {
      activeTab = state.user.role === "admin" ? "admin_dashboard" : "voter_ballot";
    }
    // Pastikan pemilih tidak bisa masuk tab admin
    if (state.user.role !== "admin" && activeTab.startsWith("admin_")) {
      activeTab = "voter_ballot";
    }

    renderSidebar();
    renderActiveTab();
    setupAutoRefresh();
  }

  function setupAutoRefresh() {
    if (refreshTimer) clearInterval(refreshTimer);
    const ms = (window.EVOTING_CONFIG && window.EVOTING_CONFIG.AUTO_REFRESH_MS) || 0;
    if (ms > 0 && state && state.user.role === "admin" && (activeTab === "admin_quickcount" || activeTab === "admin_dashboard" || activeTab === "admin_ballotbox")) {
      refreshTimer = setInterval(() => {
        if (document.body.contains($("app-view")) && !$("app-view").classList.contains("hidden") && $("modal-backdrop").classList.contains("hidden")) {
          silentRefresh();
        }
      }, ms);
    }
  }

  async function silentRefresh() {
    const res = await window.EvotingAPI.getState();
    if (res && res.ok) {
      state = res;
      const phase = votingPhase(state.pengaturan);
      $("topbar-status-badge").className = "badge " + phase.badge;
      $("topbar-status-badge").textContent = phase.label;
      renderActiveTab(true);
    }
  }

  function stopTimers() {
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
  }

  // ---- Sidebar Navigation ----
  function renderSidebar() {
    const nav = $("sidebar-nav");
    const isAdmin = state.user.role === "admin";
    let html = "";

    if (isAdmin) {
      html += `
        <div class="nav-section">Utama</div>
        ${navItem("admin_dashboard", "&#128202;", "Dashboard")}
        <div class="nav-section">Master Data</div>
        ${navItem("admin_kandidat", "&#128105;&#8205;&#127979;", "Data Kandidat")}
        ${navItem("admin_pemilih", "&#128101;", "Data Pemilih")}
        ${navItem("admin_jadwal", "&#128197;", "Data Daftar Vote &amp; Jadwal")}
        <div class="nav-section">Pemungutan Suara</div>
        ${navItem("admin_ballotbox", "&#128499;", "Kotak Suara")}
        ${navItem("admin_mt_jadwal", "&#128197;", "Jadwal Micro Teaching")}
        ${navItem("micro", "&#127891;", "Rekap Micro Teaching")}
        ${navItem("admin_quickcount", "&#128200;", "Hitung Cepat")}
        <div class="nav-section">Laporan &amp; Ekspor</div>
        ${navItem("admin_laporan", "&#128196;", "Laporan &amp; Berita Acara")}
      `;
    } else {
      html += `
        <div class="nav-section">Menu Pemilih</div>
        ${navItem("voter_ballot", "&#128499;", "Bilik Pemilihan")}
        ${navItem("micro", "&#127891;", "Nilai Micro Teaching")}
        ${navItem("voter_candidates", "&#128105;&#8205;&#127979;", "Profil &amp; Data Kandidat")}
        ${state.can_see_results ? navItem("voter_results", "&#128200;", "Hasil Perolehan Suara") : ""}
      `;
    }

    nav.innerHTML = html;
    nav.querySelectorAll(".nav-item").forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        closeMobileSidebar();
        renderSidebar();
        renderActiveTab();
        setupAutoRefresh();
      };
    });
  }

  function navItem(tab, icon, label) {
    return `<button type="button" class="nav-item ${activeTab === tab ? "active" : ""}" data-tab="${tab}">
      <span class="nav-icon">${icon}</span><span>${label}</span>
    </button>`;
  }

  function closeMobileSidebar() {
    $("sidebar").classList.remove("open");
    $("sidebar-backdrop").classList.remove("open");
  }

  // ---- Countdown ----
  function startCountdown() {
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    const update = () => {
      const box = $("cd-boxes");
      if (!box || !state) return;
      const now = Date.now();
      const start = new Date(state.pengaturan.waktu_mulai).getTime();
      const end = new Date(state.pengaturan.waktu_selesai).getTime();
      let target = end;
      let labelEl = $("cd-label");
      if (!state.pengaturan.status_aktif) {
        if (labelEl) labelEl.textContent = "Pemungutan suara sedang ditutup oleh panitia.";
        box.innerHTML = cdBox("00", "Hari") + cdBox("00", "Jam") + cdBox("00", "Menit") + cdBox("00", "Detik");
        return;
      }
      if (now < start) {
        target = start;
        if (labelEl) labelEl.textContent = "Pemungutan suara akan dibuka dalam:";
      } else if (now <= end) {
        target = end;
        if (labelEl) labelEl.textContent = `Batas waktu: ${fmtDateTime(state.pengaturan.waktu_selesai)}`;
      } else {
        if (labelEl) labelEl.textContent = "Waktu pemungutan suara telah berakhir.";
        box.innerHTML = cdBox("00", "Hari") + cdBox("00", "Jam") + cdBox("00", "Menit") + cdBox("00", "Detik");
        return;
      }
      const diff = Math.max(0, target - now);
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      const pad = (n) => String(n).padStart(2, "0");
      box.innerHTML = cdBox(pad(d), "Hari") + cdBox(pad(h), "Jam") + cdBox(pad(m), "Menit") + cdBox(pad(s), "Detik");
    };
    update();
    countdownTimer = setInterval(update, 1000);
  }

  function cdBox(num, label) {
    return `<div class="cd-box"><strong>${num}</strong><span>${label}</span></div>`;
  }

  // ---- Chart Renderers (Zero-Dependency SVG/CSS) ----
  function renderResultsBars() {
    const hasil = state.hasil || [];
    const total = state.statistik.total_suara || 0;
    if (hasil.length === 0) {
      return `<div class="alert-box alert-info">Belum ada data kandidat atau hasil belum dapat ditampilkan.</div>`;
    }
    const maxVotes = Math.max(1, ...hasil.map(h => h.jumlah_suara));
    return hasil.map((h, i) => {
      const pct = total > 0 ? ((h.jumlah_suara / total) * 100).toFixed(1) : "0.0";
      const width = total > 0 ? Math.max(h.jumlah_suara > 0 ? 12 : 0, (h.jumlah_suara / maxVotes) * 100) : 0;
      const cls = i === 0 ? "" : (i === 1 ? "alt1" : (i === 2 ? "alt2" : "alt3"));
      return `<div class="bar-row">
        <div class="bar-label">
          <span><strong>0${esc(h.no_urut)} — ${esc(h.nama_lengkap)}</strong></span>
          <span><strong>${h.jumlah_suara} suara</strong> (${pct}%)</span>
        </div>
        <div class="bar-track">
          <div class="bar-fill ${cls}" style="width:${width}%;">${h.jumlah_suara > 0 ? pct + "%" : ""}</div>
        </div>
      </div>`;
    }).join("");
  }

  function renderDonutSvg(items, totalLabel, totalVal) {
    const size = 180;
    const stroke = 26;
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const sum = items.reduce((a, b) => a + b.value, 0);
    let offset = 0;
    let arcs = "";
    if (sum === 0) {
      arcs = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#e2e8f0" stroke-width="${stroke}"/>`;
    } else {
      items.forEach((it, idx) => {
        if (it.value <= 0) return;
        const len = (it.value / sum) * c;
        arcs += `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${it.color || DONUT_COLORS[idx % DONUT_COLORS.length]}" stroke-width="${stroke}" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${size / 2} ${size / 2})"/>`;
        offset += len;
      });
    }
    const legend = items.map((it, idx) => `
      <div class="legend-item">
        <span class="legend-dot" style="background:${it.color || DONUT_COLORS[idx % DONUT_COLORS.length]};"></span>
        <span>${esc(it.label)}: <strong>${it.value}</strong></span>
      </div>
    `).join("");

    return `<div class="donut-wrap">
      <svg viewBox="0 0 ${size} ${size}" width="175" height="175" role="img" aria-label="Grafik Donut">
        ${arcs}
        <text x="50%" y="48%" text-anchor="middle" font-size="24" font-weight="800" fill="#0f172a">${esc(totalVal)}</text>
        <text x="50%" y="61%" text-anchor="middle" font-size="11" fill="#64748b">${esc(totalLabel)}</text>
      </svg>
      <div class="donut-legend">${legend}</div>
    </div>`;
  }

  function determineLeaderSummary() {
    const hasil = state.hasil || [];
    const st = state.statistik;
    if (st.total_suara === 0) return `<div class="alert-box alert-info">Belum ada suara yang masuk.</div>`;
    const sorted = [...hasil].sort((a, b) => b.jumlah_suara - a.jumlah_suara);
    if (sorted.length >= 2 && sorted[0].jumlah_suara === sorted[1].jumlah_suara) {
      return `<div class="alert-box alert-warn"><strong>Sementara Seri (${sorted[0].jumlah_suara} – ${sorted[1].jumlah_suara}).</strong> Masih tersisa <strong>${st.belum_memilih}</strong> hak suara pimpinan (total ganjil: ${st.total_pemilih}) yang akan menentukan pemenang.</div>`;
    }
    const diff = sorted.length >= 2 ? sorted[0].jumlah_suara - sorted[1].jumlah_suara : sorted[0].jumlah_suara;
    const finalText = st.belum_memilih === 0 ? "Hasil Akhir" : "Unggul Sementara";
    return `<div class="alert-box alert-info"><strong>${finalText}:</strong> ${esc(sorted[0].nama_lengkap)} (${sorted[0].jumlah_suara} suara / ${sorted[0].persentase}%, selisih +${diff} suara). Total masuk: <strong>${st.total_suara}/${st.total_pemilih}</strong> suara (${st.partisipasi_persen}%).</div>`;
  }

  // ---- Route Renderer ----
  function renderActiveTab(isSilent) {
    const main = $("main-content");
    const sub = `${state.pengaturan.nama_sekolah} • TA ${state.pengaturan.tahun_pelajaran}`;
    $("topbar-subtitle").textContent = sub;

    if (!isSilent && countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }

    switch (activeTab) {
      case "admin_mt_jadwal":
        $("topbar-title").textContent = "Jadwal Micro Teaching";
        window.JadwalMicro.render(main, state, toast);
        break;
      case "micro":
        $("topbar-title").textContent = "Micro Teaching Guru Baru";
        window.MicroTeaching.render(main, state, toast);
        break;
      case "voter_ballot":
        $("topbar-title").textContent = "Bilik Pemilihan";
        main.innerHTML = viewVoterBallot();
        bindVoterActions();
        startCountdown();
        break;
      case "voter_candidates":
        $("topbar-title").textContent = "Profil & Data Lengkap Kandidat";
        main.innerHTML = viewVoterCandidatesTable();
        bindVoterActions();
        break;
      case "voter_results":
        $("topbar-title").textContent = "Hasil Perolehan Suara";
        main.innerHTML = viewQuickCount(false);
        break;
      case "admin_dashboard":
        $("topbar-title").textContent = "Dashboard Admin Panitia";
        main.innerHTML = viewAdminDashboard();
        bindDashboardQuickNav();
        break;
      case "admin_kandidat":
        $("topbar-title").textContent = "Master Data — Kandidat Guru";
        main.innerHTML = viewAdminKandidat();
        bindAdminKandidatActions();
        break;
      case "admin_pemilih":
        $("topbar-title").textContent = "Master Data — Pemilih Pimpinan";
        main.innerHTML = viewAdminPemilih();
        bindAdminPemilihActions();
        break;
      case "admin_jadwal":
        $("topbar-title").textContent = "Data Daftar Vote & Jadwal Pemilihan";
        main.innerHTML = viewAdminJadwal();
        bindAdminJadwalActions();
        startCountdown();
        break;
      case "admin_ballotbox":
        $("topbar-title").textContent = "Kotak Suara (Rahasia)";
        main.innerHTML = viewAdminBallotBox();
        break;
      case "admin_quickcount":
        $("topbar-title").textContent = "Hitung Cepat (Quick Count)";
        main.innerHTML = viewQuickCount(true);
        break;
      case "admin_laporan":
        $("topbar-title").textContent = "Laporan & Berita Acara";
        main.innerHTML = viewAdminLaporan();
        bindAdminLaporanActions();
        break;
    }
  }

  // ---- Candidate Photo HTML ----
  function candPhotoHtml(k, cls) {
    if (k.foto_url) {
      return `<div class="${cls || "cand-photo"}"><img src="${esc(k.foto_url)}" alt="${esc(k.nama_lengkap)}" onerror="this.remove(); this.parentNode.textContent='${esc(initials(k.nama_lengkap))}'" /></div>`;
    }
    return `<div class="${cls || "cand-photo"}">${esc(initials(k.nama_lengkap))}</div>`;
  }

  // ---- Views: Voter ----
  function viewVoterBallot() {
    const u = state.user;
    const p = state.pengaturan;
    const phase = votingPhase(p);
    const canVote = !u.sudah_memilih && phase.key === "open";
    const receipt = getStoredReceipt(u.id);

    let receiptHtml = "";
    if (u.sudah_memilih) {
      receiptHtml = `<div class="receipt-card">
        <div class="receipt-icon">&#10003;</div>
        <h2 style="margin:0 0 6px;color:#065f46;">Terima Kasih, Suara Anda Telah Tercatat!</h2>
        <p style="margin:0;color:#047857;font-size:0.9rem;">Hak suara atas nama <strong>${esc(u.nama_lengkap)}</strong> (${esc(u.jabatan)}) digunakan pada <strong>${fmtDateTime(u.waktu_memilih)}</strong>. Pilihan Anda disimpan secara anonim dan rahasia.</p>
        ${receipt && receipt.kode_bukti ? `<div style="margin-top:10px;font-size:0.78rem;color:#475569;">Kode Bukti Anonim (hanya di perangkat Anda):</div><div class="receipt-code">${esc(receipt.kode_bukti)}</div>` : ""}
      </div>`;
    } else if (phase.key !== "open") {
      receiptHtml = `<div class="alert-box alert-warn"><strong>Status Pemungutan Suara: ${phase.label}.</strong> Anda tetap dapat meninjau profil lengkap setiap kandidat di bawah ini.</div>`;
    }

    const cards = state.kandidat.map(k => {
      const noPad = String(k.no_urut).padStart(2, "0");
      return `<article class="cand-card">
        <div class="cand-top">
          <div class="cand-number">${noPad}</div>
          ${candPhotoHtml(k)}
          <div class="cand-head-info">
            <h3 class="cand-name">${esc(k.nama_lengkap)}</h3>
            <div class="cand-role">Guru ${esc(k.mata_pelajaran || "Bahasa Indonesia")}</div>
            <span class="badge badge-teal">${esc(k.status_kepegawaian || "Non-PNS")}</span>
          </div>
        </div>
        <div class="cand-body">
          <div class="cand-meta-grid">
            <div class="meta-pill"><span>Pendidikan</span><strong>${esc(k.pendidikan_terakhir || "-")}${k.tahun_lulus ? " (" + esc(k.tahun_lulus) + ")" : ""}</strong></div>
            <div class="meta-pill"><span>Beban Mengajar</span><strong>${k.beban_mengajar_jjm ? k.beban_mengajar_jjm + " JP/mgg" : "-"}</strong></div>
            <div class="meta-pill"><span>Sertifikasi</span><strong>${esc(k.sertifikasi_pendidik || "-")}</strong></div>
            <div class="meta-pill"><span>Tugas Tambahan</span><strong>${esc(k.tugas_tambahan || "-")}</strong></div>
          </div>
          ${k.visi ? `<div class="cand-visi"><strong>Visi:</strong> ${esc(k.visi)}</div>` : ""}
        </div>
        <div class="cand-actions">
          <button type="button" class="btn btn-secondary" data-detail-id="${esc(k.id)}">Lihat Detail</button>
          <button type="button" class="btn btn-primary" data-vote-id="${esc(k.id)}" ${canVote ? "" : "disabled"}>
            ${u.sudah_memilih ? "Sudah Memilih" : "Pilih Kandidat " + noPad}
          </button>
        </div>
      </article>`;
    }).join("");

    return `
      <div class="countdown-banner">
        <div class="countdown-info">
          <h2>${esc(p.judul_pemilihan)} — ${esc(p.periode_label || p.tahun_pelajaran)}</h2>
          <p id="cd-label">Memuat hitung mundur...</p>
          <p style="margin-top:4px;font-size:0.8rem;opacity:0.9;">Pemilih: <strong>${esc(u.nama_lengkap)}</strong> (${esc(u.jabatan)}) • Total Pemilih: <strong>${state.statistik.total_pemilih} orang ${state.statistik.jumlah_ganjil ? "(Ganjil ✓)" : ""}</strong></p>
        </div>
        <div id="cd-boxes" class="countdown-boxes"></div>
      </div>
      ${receiptHtml}
      <div class="candidates-grid">${cards || '<div class="card">Belum ada kandidat terdaftar.</div>'}</div>
    `;
  }

  function viewVoterCandidatesTable() {
    const rows = state.kandidat.map(k => `<tr>
      <td style="text-align:center;font-weight:800;">${String(k.no_urut).padStart(2, "0")}</td>
      <td><strong>${esc(k.nama_lengkap)}</strong><div style="font-size:0.78rem;color:#64748b;">${esc(k.domisili || "-")}</div></td>
      <td>${esc(k.pendidikan_terakhir || "-")}${k.tahun_lulus ? " (" + esc(k.tahun_lulus) + ")" : ""}</td>
      <td>${esc(k.status_kepegawaian || "-")}<div style="font-size:0.76rem;color:#64748b;">${esc(k.status_tugas || "")}</div></td>
      <td style="text-align:center;">${k.beban_mengajar_jjm || 0} JP</td>
      <td>${esc(k.tugas_tambahan || "-")}</td>
      <td>${esc(k.terdata_dapodik || "-")}</td>
      <td><button type="button" class="btn btn-secondary btn-sm" data-detail-id="${esc(k.id)}">Detail Lengkap</button></td>
    </tr>`).join("");

    return `<div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Perbandingan Data Kandidat Guru Bahasa Indonesia</h2>
          <p class="card-subtitle">Tinjau kualifikasi akademik, status kepegawaian, beban mengajar, dan data tambahan sebelum menentukan pilihan.</p>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr>
            <th style="text-align:center;">No</th><th>Nama Kandidat &amp; Domisili</th><th>Pendidikan</th>
            <th>Status</th><th>JJM</th><th>Tugas Tambahan</th><th>Dapodik Sejak</th><th>Aksi</th>
          </tr></thead>
          <tbody>${rows || '<tr><td colspan="8">Belum ada data kandidat.</td></tr>'}</tbody>
        </table>
      </div>
    </div>`;
  }

  function openCandidateDetail(id) {
    const k = state.kandidat.find(x => x.id === id);
    if (!k) return;
    const noPad = String(k.no_urut).padStart(2, "0");
    const misi = parseLines(k.misi);
    const proker = parseLines(k.program_kerja);
    const exp = parseLines(k.pengalaman);
    const extra = Array.isArray(k.data_tambahan) ? k.data_tambahan.filter(e => e && (e.label || e.nilai)) : [];

    const html = `
      <div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;padding-bottom:14px;border-bottom:1px solid #e2e8f0;">
        ${candPhotoHtml(k)}
        <div>
          <span class="badge badge-teal" style="margin-bottom:5px;">Nomor Urut ${noPad}</span>
          <h2 style="margin:0;color:#134e4a;font-size:1.25rem;">${esc(k.nama_lengkap)}</h2>
          <div style="font-size:0.86rem;color:#475569;">Guru Mata Pelajaran ${esc(k.mata_pelajaran || "Bahasa Indonesia")}</div>
        </div>
      </div>

      <div class="detail-section">
        <h4>Identitas &amp; Data Kepegawaian</h4>
        <div class="detail-kv">
          <div class="kv-item"><span>Pendidikan Terakhir</span><strong>${esc(k.pendidikan_terakhir || "-")}${k.tahun_lulus ? " (Lulus " + esc(k.tahun_lulus) + ")" : ""}</strong></div>
          <div class="kv-item"><span>NUPTK</span><strong>${esc(k.nuptk || "Belum Tercatat / -")}</strong></div>
          <div class="kv-item"><span>Status Kepegawaian</span><strong>${esc(k.status_kepegawaian || "-")}</strong></div>
          <div class="kv-item"><span>Status Tugas</span><strong>${esc(k.status_tugas || "-")}</strong></div>
          <div class="kv-item"><span>Sertifikasi Pendidik</span><strong>${esc(k.sertifikasi_pendidik || "-")}</strong></div>
          <div class="kv-item"><span>Beban Mengajar</span><strong>${k.beban_mengajar_jjm ? k.beban_mengajar_jjm + " JP / minggu" : "-"}</strong></div>
          <div class="kv-item"><span>TMT Mulai Mengajar</span><strong>${esc(k.tmt_mulai || "-")}</strong></div>
          <div class="kv-item"><span>Terdata Dapodik / UKG</span><strong>${esc(k.terdata_dapodik || "-")} ${k.tahun_ukg ? " / UKG " + esc(k.tahun_ukg) : ""}</strong></div>
          <div class="kv-item"><span>Tugas Tambahan</span><strong>${esc(k.tugas_tambahan || "-")}</strong></div>
          <div class="kv-item"><span>Domisili</span><strong>${esc(k.domisili || "-")}</strong></div>
          ${k.skor_observasi != null && k.skor_observasi !== "" ? `<div class="kv-item"><span>Skor Observasi / Microteaching</span><strong>${esc(k.skor_observasi)}</strong></div>` : ""}
        </div>
      </div>

      ${k.visi ? `<div class="detail-section"><h4>Visi</h4><p style="margin:0;font-size:0.9rem;color:#334155;">${esc(k.visi)}</p></div>` : ""}
      ${misi.length ? `<div class="detail-section"><h4>Misi</h4><ul class="detail-list">${misi.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
      ${proker.length ? `<div class="detail-section"><h4>Program Kerja Unggulan</h4><ul class="detail-list">${proker.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
      ${exp.length ? `<div class="detail-section"><h4>Pengalaman &amp; Riwayat Mengajar</h4><ul class="detail-list">${exp.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}

      ${extra.length ? `<div class="detail-section">
        <h4>Data Tambahan</h4>
        <div class="detail-kv">
          ${extra.map(it => `<div class="kv-item"><span>${esc(it.label)}</span><strong>${esc(it.nilai)}</strong></div>`).join("")}
        </div>
      </div>` : ""}

      ${k.catatan_admin ? `<div class="alert-box alert-info" style="margin-bottom:0;"><strong>Catatan Panitia:</strong> ${esc(k.catatan_admin)}</div>` : ""}
    `;

    const canVote = state.user.role === "pemilih" && !state.user.sudah_memilih && votingPhase(state.pengaturan).key === "open";
    const foot = canVote
      ? `<button type="button" class="btn btn-secondary" data-modal-close>Tutup</button><button type="button" class="btn btn-primary" id="modal-vote-now-btn">Pilih Kandidat ${noPad}</button>`
      : `<button type="button" class="btn btn-secondary" data-modal-close>Tutup</button>`;
    openModal(`Profil Lengkap — ${k.nama_lengkap}`, html, foot, false);
    if (canVote) {
      $("modal-vote-now-btn").onclick = () => openVoteConfirm(k.id);
    }
  }

  function openVoteConfirm(id) {
    const k = state.kandidat.find(x => x.id === id);
    if (!k) return;
    const noPad = String(k.no_urut).padStart(2, "0");
    openModal(
      "Konfirmasi Pilihan Anda",
      `<div style="text-align:center;padding:6px 0;">
        <div style="display:flex;justify-content:center;margin-bottom:10px;">${candPhotoHtml(k)}</div>
        <div class="badge badge-teal" style="margin-bottom:6px;">Nomor Urut ${noPad}</div>
        <h3 style="margin:0 0 6px;color:#0f172a;">${esc(k.nama_lengkap)}</h3>
        <p style="margin:0 0 12px;font-size:0.88rem;color:#475569;">Apakah Anda yakin ingin memberikan hak suara kepada kandidat di atas?</p>
        <div class="alert-box alert-warn" style="text-align:left;margin-bottom:0;">
          <strong>Penting:</strong> Setiap pemilih hanya memiliki <strong>1 kali kesempatan memilih</strong>. Setelah dikirim, pilihan tidak dapat diubah dan disimpan secara rahasia.
        </div>
      </div>`,
      `<button type="button" class="btn btn-secondary" data-modal-close>Batal</button>
       <button type="button" class="btn btn-primary" id="confirm-cast-vote-btn">Ya, Kirim Suara Saya</button>`,
      true
    );

    $("confirm-cast-vote-btn").onclick = async () => {
      const btn = $("confirm-cast-vote-btn");
      btn.disabled = true;
      btn.textContent = "Menyimpan...";
      const res = await window.EvotingAPI.castVote(id);
      if (res && res.ok) {
        saveReceipt(state.user.id, { kode_bukti: res.kode_bukti, waktu_memilih: res.waktu_memilih });
        closeModal();
        toast("Suara Anda berhasil direkam secara rahasia!", "success");
        await loadApp(true);
      } else {
        btn.disabled = false;
        btn.textContent = "Ya, Kirim Suara Saya";
        toast((res && res.error) || "Gagal menyimpan suara.", "error");
        if (res && res.unauthorized) { closeModal(); showLogin(); }
      }
    };
  }

  function bindVoterActions() {
    document.querySelectorAll("[data-detail-id]").forEach(btn => {
      btn.onclick = () => openCandidateDetail(btn.dataset.detailId);
    });
    document.querySelectorAll("[data-vote-id]").forEach(btn => {
      btn.onclick = () => openVoteConfirm(btn.dataset.voteId);
    });
  }

  // ---- Views: Admin Dashboard ----
  function viewAdminDashboard() {
    const st = state.statistik;
    const p = state.pengaturan;
    const voterRows = (state.pemilih || []).filter(u => u.role === "pemilih");
    return `
      <div class="stats-grid">
        <div class="stat-card">
          <div>
            <div class="stat-label">Total Pemilih</div>
            <div class="stat-value">${st.total_pemilih}</div>
            <div class="stat-foot">${st.jumlah_ganjil ? "Jumlah ganjil ✓ (anti-seri)" : "Jumlah genap"}</div>
          </div>
          <div class="stat-icon">&#128101;</div>
        </div>
        <div class="stat-card amber">
          <div>
            <div class="stat-label">Total Kandidat</div>
            <div class="stat-value">${st.total_kandidat}</div>
            <div class="stat-foot">Guru Bahasa Indonesia</div>
          </div>
          <div class="stat-icon">&#128105;&#8205;&#127979;</div>
        </div>
        <div class="stat-card green">
          <div>
            <div class="stat-label">Sudah Memilih</div>
            <div class="stat-value">${st.sudah_memilih}</div>
            <div class="stat-foot">Partisipasi ${st.partisipasi_persen}%</div>
          </div>
          <div class="stat-icon">&#9989;</div>
        </div>
        <div class="stat-card red">
          <div>
            <div class="stat-label">Belum Memilih</div>
            <div class="stat-value">${st.belum_memilih}</div>
            <div class="stat-foot">Menunggu suara masuk</div>
          </div>
          <div class="stat-icon">&#9203;</div>
        </div>
      </div>

      <div class="two-col">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Ringkasan Perolehan Suara</h2>
              <p class="card-subtitle">${esc(p.judul_pemilihan)} • ${esc(p.periode_label || p.tahun_pelajaran)}</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-goto-tab="admin_quickcount">Hitung Cepat</button>
          </div>
          ${determineLeaderSummary()}
          ${renderResultsBars()}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Partisipasi Pimpinan</h2>
              <p class="card-subtitle">Status kehadiran suara (${st.sudah_memilih}/${st.total_pemilih})</p>
            </div>
          </div>
          ${renderDonutSvg([
            { label: "Sudah Memilih", value: st.sudah_memilih, color: "#0f766e" },
            { label: "Belum Memilih", value: st.belum_memilih, color: "#cbd5e1" }
          ], "Partisipasi", st.partisipasi_persen + "%")}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Status Pemilih Pimpinan (1 Kepala Sekolah + Wakil Kepala Sekolah)</h2>
            <p class="card-subtitle">Pilihan masing-masing pimpinan dirahasiakan dan tidak ditampilkan pada daftar pemilih.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-goto-tab="admin_laporan">Buka Laporan &amp; Ekspor</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>No</th><th>Nama Lengkap</th><th>Jabatan</th><th>Status</th><th>Waktu Memilih</th></tr></thead>
            <tbody>
              ${voterRows.map((v, i) => `<tr>
                <td>${i + 1}</td>
                <td><strong>${esc(v.nama_lengkap)}</strong></td>
                <td>${esc(v.jabatan)}</td>
                <td>${v.sudah_memilih ? '<span class="badge badge-success">Sudah Memilih</span>' : '<span class="badge badge-warn">Belum Memilih</span>'}</td>
                <td>${v.waktu_memilih ? fmtDateTime(v.waktu_memilih) : "-"}</td>
              </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function bindDashboardQuickNav() {
    document.querySelectorAll("[data-goto-tab]").forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.gotoTab;
        renderSidebar();
        renderActiveTab();
        setupAutoRefresh();
      };
    });
  }

  // ---- Views: Admin Kandidat CRUD ----
  function viewAdminKandidat() {
    const rows = state.kandidat.map(k => `<tr>
      <td style="text-align:center;font-weight:800;">${String(k.no_urut).padStart(2, "0")}</td>
      <td>
        <div style="display:flex;align-items:center;gap:10px;">
          ${candPhotoHtml(k, "photo-preview")}
          <div>
            <strong>${esc(k.nama_lengkap)}</strong>
            <div style="font-size:0.76rem;color:#64748b;">${esc(k.domisili || "-")}</div>
          </div>
        </div>
      </td>
      <td>${esc(k.pendidikan_terakhir || "-")}${k.tahun_lulus ? " (" + esc(k.tahun_lulus) + ")" : ""}</td>
      <td>${esc(k.status_kepegawaian || "-")}<div style="font-size:0.75rem;color:#64748b;">${esc(k.status_tugas || "")}</div></td>
      <td style="text-align:center;">${k.beban_mengajar_jjm || 0} JP</td>
      <td>${esc(k.nuptk || "-")}</td>
      <td>${esc((Array.isArray(k.data_tambahan) ? k.data_tambahan.length : 0) + " item")}</td>
      <td>
        <div class="td-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-k-detail="${esc(k.id)}">Detail</button>
          <button type="button" class="btn btn-primary btn-sm" data-k-edit="${esc(k.id)}">Edit</button>
          <button type="button" class="btn btn-danger btn-sm" data-k-del="${esc(k.id)}">Hapus</button>
        </div>
      </td>
    </tr>`).join("");

    return `<div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Daftar Kandidat Guru Bahasa Indonesia</h2>
          <p class="card-subtitle">Kelola profil, foto, kualifikasi akademik, beban mengajar, visi-misi, dan data tambahan dinamis setiap guru.</p>
        </div>
        <button type="button" id="add-kandidat-btn" class="btn btn-primary">+ Tambah Kandidat</button>
      </div>
      <div class="alert-box alert-info">
        <strong>Catatan Data:</strong> Dua kandidat bawaan diambil dari arsip SK &amp; Profil Guru TA 2022/2023–2023/2024 (<strong>Yusrina Wati, S.Pd.</strong> &amp; <strong>Rimayanti, S.Pd.</strong>). Jika Anda juga ingin mengikutsertakan <strong>Ismail, S.Pd.</strong> (data PTK aktif Desember 2026, NUPTK 8938762663130382), klik <strong>+ Tambah Kandidat</strong> atau aktifkan baris komentar SQL pada <code>supabase_schema.sql</code>.
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr>
            <th style="text-align:center;">No</th><th>Kandidat</th><th>Pendidikan</th><th>Status</th>
            <th>JJM</th><th>NUPTK</th><th>Data Extra</th><th>Aksi</th>
          </tr></thead>
          <tbody>${rows || '<tr><td colspan="8">Belum ada kandidat.</td></tr>'}</tbody>
        </table>
      </div>
    </div>`;
  }

  function bindAdminKandidatActions() {
    $("add-kandidat-btn").onclick = () => openKandidatForm(null);
    document.querySelectorAll("[data-k-detail]").forEach(b => b.onclick = () => openCandidateDetail(b.dataset.kDetail));
    document.querySelectorAll("[data-k-edit]").forEach(b => {
      b.onclick = () => openKandidatForm(state.kandidat.find(x => x.id === b.dataset.kEdit));
    });
    document.querySelectorAll("[data-k-del]").forEach(b => {
      b.onclick = async () => {
        const k = state.kandidat.find(x => x.id === b.dataset.kDel);
        if (!k) return;
        if (!confirm(`Hapus kandidat "${k.nama_lengkap}"?`)) return;
        const res = await window.EvotingAPI.deleteKandidat(k.id);
        if (res && res.ok) { toast("Kandidat dihapus.", "success"); await loadApp(true); }
        else toast((res && res.error) || "Gagal menghapus kandidat.", "error");
      };
    });
  }

  function openKandidatForm(existing) {
    const k = existing || {
      id: "",
      no_urut: (state.kandidat.length ? Math.max(...state.kandidat.map(x => Number(x.no_urut))) + 1 : 1),
      nama_lengkap: "", foto_url: "", mata_pelajaran: "Bahasa Indonesia",
      pendidikan_terakhir: "S-1 Pendidikan Bahasa Indonesia", tahun_lulus: "",
      nuptk: "", tmt_mulai: "", terdata_dapodik: "", tahun_ukg: "",
      status_kepegawaian: "Non-PNS", status_tugas: "Induk",
      sertifikasi_pendidik: "Belum Sertifikasi", beban_mengajar_jjm: 20,
      tugas_tambahan: "", domisili: "", visi: "", misi: "",
      program_kerja: "", pengalaman: "", skor_observasi: "", catatan_admin: "",
      data_tambahan: []
    };
    const extraList = Array.isArray(k.data_tambahan) ? JSON.parse(JSON.stringify(k.data_tambahan)) : [];

    const html = `
      <form id="kandidat-form">
        <div class="form-grid">
          <div class="form-group">
            <label for="kf-no">Nomor Urut *</label>
            <input id="kf-no" type="number" min="1" class="form-control" value="${esc(k.no_urut)}" required />
          </div>
          <div class="form-group">
            <label for="kf-mapel">Mata Pelajaran</label>
            <input id="kf-mapel" type="text" class="form-control" value="${esc(k.mata_pelajaran)}" />
          </div>
          <div class="form-group full">
            <label for="kf-nama">Nama Lengkap (beserta gelar) *</label>
            <input id="kf-nama" type="text" class="form-control" value="${esc(k.nama_lengkap)}" placeholder="Contoh: Ismail, S.Pd." required />
          </div>

          <div class="form-group full">
            <label>Foto Kandidat (Upload Otomatis Kompres atau URL)</label>
            <div class="photo-upload-box">
              <div class="photo-preview" id="kf-photo-prev">${k.foto_url ? `<img src="${esc(k.foto_url)}" alt="preview"/>` : esc(initials(k.nama_lengkap || "G"))}</div>
              <div style="flex:1;min-width:0;">
                <input id="kf-foto-file" type="file" accept="image/*" style="font-size:0.8rem;margin-bottom:6px;max-width:100%;" />
                <input id="kf-foto-url" type="text" class="form-control" value="${esc(k.foto_url)}" placeholder="Atau tempel URL foto https://... (kosong = inisial)" />
              </div>
            </div>
          </div>

          <div class="form-group">
            <label for="kf-pend">Pendidikan Terakhir</label>
            <input id="kf-pend" type="text" class="form-control" value="${esc(k.pendidikan_terakhir)}" />
          </div>
          <div class="form-group">
            <label for="kf-lulus">Tahun Lulus</label>
            <input id="kf-lulus" type="text" class="form-control" value="${esc(k.tahun_lulus)}" placeholder="Mis. 2013" />
          </div>
          <div class="form-group">
            <label for="kf-nuptk">NUPTK</label>
            <input id="kf-nuptk" type="text" class="form-control" value="${esc(k.nuptk)}" />
          </div>
          <div class="form-group">
            <label for="kf-tmt">TMT Mulai Mengajar</label>
            <input id="kf-tmt" type="text" class="form-control" value="${esc(k.tmt_mulai)}" placeholder="Mis. 2017-01-01" />
          </div>
          <div class="form-group">
            <label for="kf-status">Status Kepegawaian</label>
            <select id="kf-status" class="form-control">
              ${["Non-PNS", "GTY/PTY", "PNS", "PPPK", "Honorer Sekolah"].map(opt => `<option ${k.status_kepegawaian === opt ? "selected" : ""}>${opt}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label for="kf-tugas-status">Status Tugas (Induk/Non-Induk)</label>
            <input id="kf-tugas-status" type="text" class="form-control" value="${esc(k.status_tugas)}" />
          </div>
          <div class="form-group">
            <label for="kf-sertif">Sertifikasi Pendidik</label>
            <select id="kf-sertif" class="form-control">
              ${["Belum Sertifikasi", "Sudah Sertifikasi"].map(opt => `<option ${k.sertifikasi_pendidik === opt ? "selected" : ""}>${opt}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label for="kf-jjm">Beban Mengajar (JP / minggu)</label>
            <input id="kf-jjm" type="number" min="0" class="form-control" value="${esc(k.beban_mengajar_jjm)}" />
          </div>
          <div class="form-group">
            <label for="kf-dapodik">Terdata Dapodik Sejak</label>
            <input id="kf-dapodik" type="text" class="form-control" value="${esc(k.terdata_dapodik)}" placeholder="Mis. 2018" />
          </div>
          <div class="form-group">
            <label for="kf-ukg">Tahun UKG</label>
            <input id="kf-ukg" type="text" class="form-control" value="${esc(k.tahun_ukg)}" placeholder="Mis. 2018" />
          </div>
          <div class="form-group">
            <label for="kf-tambah">Tugas Tambahan</label>
            <input id="kf-tambah" type="text" class="form-control" value="${esc(k.tugas_tambahan)}" placeholder="Mis. Wali Kelas XI TB" />
          </div>
          <div class="form-group">
            <label for="kf-skor">Skor Observasi / Microteaching (opsional)</label>
            <input id="kf-skor" type="number" step="0.01" min="0" max="100" class="form-control" value="${esc(k.skor_observasi == null ? "" : k.skor_observasi)}" placeholder="0 - 100" />
          </div>
          <div class="form-group full">
            <label for="kf-domisili">Domisili (Kecamatan / Kabupaten — hindari alamat sensitif di repo publik)</label>
            <input id="kf-domisili" type="text" class="form-control" value="${esc(k.domisili)}" />
          </div>
          <div class="form-group full">
            <label for="kf-visi">Visi</label>
            <textarea id="kf-visi" class="form-control">${esc(k.visi)}</textarea>
          </div>
          <div class="form-group full">
            <label for="kf-misi">Misi (1 poin per baris)</label>
            <textarea id="kf-misi" class="form-control">${esc(k.misi)}</textarea>
          </div>
          <div class="form-group full">
            <label for="kf-proker">Program Kerja Unggulan (1 poin per baris)</label>
            <textarea id="kf-proker" class="form-control">${esc(k.program_kerja)}</textarea>
          </div>
          <div class="form-group full">
            <label for="kf-exp">Pengalaman &amp; Riwayat Mengajar (1 poin per baris)</label>
            <textarea id="kf-exp" class="form-control">${esc(k.pengalaman)}</textarea>
          </div>
          <div class="form-group full">
            <label for="kf-catatan">Catatan Panitia / Tim Penilai</label>
            <textarea id="kf-catatan" class="form-control" style="min-height:58px;">${esc(k.catatan_admin)}</textarea>
          </div>

          <div class="form-group full">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
              <label style="margin:0;">Data Tambahan Dinamis (bebas tambah atribut)</label>
              <button type="button" id="add-extra-row-btn" class="btn btn-secondary btn-sm">+ Baris Data</button>
            </div>
            <div id="extra-fields-container"></div>
          </div>
        </div>
      </form>
    `;

    openModal(
      existing ? `Edit Kandidat — ${k.nama_lengkap}` : "Tambah Kandidat Guru Baru",
      html,
      `<button type="button" class="btn btn-secondary" data-modal-close>Batal</button>
       <button type="button" class="btn btn-primary" id="save-kandidat-btn">Simpan Kandidat</button>`,
      false
    );

    const renderExtra = () => {
      const box = $("extra-fields-container");
      if (extraList.length === 0) {
        box.innerHTML = `<div style="font-size:0.8rem;color:#64748b;">Belum ada baris tambahan. Klik "+ Baris Data" untuk menambah (mis. Pelatihan, Kehadiran %, Prestasi, Nilai Tes).</div>`;
        return;
      }
      box.innerHTML = extraList.map((row, idx) => `
        <div class="custom-field-row">
          <input type="text" class="form-control" data-ex-label="${idx}" value="${esc(row.label)}" placeholder="Label (mis. Kehadiran)" />
          <input type="text" class="form-control" data-ex-nilai="${idx}" value="${esc(row.nilai)}" placeholder="Nilai (mis. 96%)" />
          <button type="button" class="btn btn-danger btn-sm" data-ex-del="${idx}">&times;</button>
        </div>
      `).join("");
      box.querySelectorAll("[data-ex-label]").forEach(inp => inp.oninput = () => extraList[Number(inp.dataset.exLabel)].label = inp.value);
      box.querySelectorAll("[data-ex-nilai]").forEach(inp => inp.oninput = () => extraList[Number(inp.dataset.exNilai)].nilai = inp.value);
      box.querySelectorAll("[data-ex-del]").forEach(btn => btn.onclick = () => { extraList.splice(Number(btn.dataset.exDel), 1); renderExtra(); });
    };
    renderExtra();
    $("add-extra-row-btn").onclick = () => { extraList.push({ label: "", nilai: "" }); renderExtra(); };

    // Resize uploaded image client-side to small JPEG dataURL so it stays lightweight in Supabase
    $("kf-foto-file").onchange = (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxSide = 320;
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
          $("kf-foto-url").value = dataUrl;
          $("kf-photo-prev").innerHTML = `<img src="${dataUrl}" alt="preview"/>`;
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    };

    $("kf-foto-url").oninput = () => {
      const v = $("kf-foto-url").value.trim();
      $("kf-photo-prev").innerHTML = v ? `<img src="${esc(v)}" alt="preview"/>` : esc(initials($("kf-nama").value || "G"));
    };

    $("save-kandidat-btn").onclick = async () => {
      const btn = $("save-kandidat-btn");
      btn.disabled = true;
      btn.textContent = "Menyimpan...";
      const payload = {
        id: k.id || "",
        no_urut: $("kf-no").value,
        mata_pelajaran: $("kf-mapel").value,
        nama_lengkap: $("kf-nama").value,
        foto_url: $("kf-foto-url").value.trim(),
        pendidikan_terakhir: $("kf-pend").value,
        tahun_lulus: $("kf-lulus").value,
        nuptk: $("kf-nuptk").value,
        tmt_mulai: $("kf-tmt").value,
        status_kepegawaian: $("kf-status").value,
        status_tugas: $("kf-tugas-status").value,
        sertifikasi_pendidik: $("kf-sertif").value,
        beban_mengajar_jjm: $("kf-jjm").value,
        terdata_dapodik: $("kf-dapodik").value,
        tahun_ukg: $("kf-ukg").value,
        tugas_tambahan: $("kf-tambah").value,
        skor_observasi: $("kf-skor").value,
        domisili: $("kf-domisili").value,
        visi: $("kf-visi").value,
        misi: $("kf-misi").value,
        program_kerja: $("kf-proker").value,
        pengalaman: $("kf-exp").value,
        catatan_admin: $("kf-catatan").value,
        data_tambahan: extraList.filter(e => (e.label || "").trim() || (e.nilai || "").trim())
      };
      const res = await window.EvotingAPI.saveKandidat(payload);
      if (res && res.ok) {
        closeModal();
        toast("Data kandidat berhasil disimpan.", "success");
        await loadApp(true);
      } else {
        btn.disabled = false;
        btn.textContent = "Simpan Kandidat";
        toast((res && res.error) || "Gagal menyimpan kandidat.", "error");
      }
    };
  }

  // ---- Views: Admin Pemilih CRUD ----
  function viewAdminPemilih() {
    const votersOnly = (state.pemilih || []).filter(u => u.role === "pemilih" && u.aktif !== false);
    const isOdd = votersOnly.length % 2 === 1;
    const rows = (state.pemilih || []).map((u, i) => `<tr>
      <td>${i + 1}</td>
      <td><code>${esc(u.username)}</code></td>
      <td><strong>${esc(u.nama_lengkap)}</strong><div style="font-size:0.75rem;color:#64748b;">${esc(u.nuptk_nip || "")}</div></td>
      <td>${esc(u.jabatan || "-")}<div style="font-size:0.74rem;color:#64748b;">${esc(u.kategori || "")}</div></td>
      <td>${u.role === "admin" ? '<span class="badge badge-info">Admin</span>' : '<span class="badge badge-teal">Pemilih</span>'}</td>
      <td>${u.role === "admin" ? "-" : (u.sudah_memilih ? '<span class="badge badge-success">Sudah Memilih</span>' : '<span class="badge badge-warn">Belum Memilih</span>')}</td>
      <td>${u.aktif !== false ? '<span class="badge badge-success">Aktif</span>' : '<span class="badge badge-gray">Nonaktif</span>'}</td>
      <td>
        <div class="td-actions">
          <button type="button" class="btn btn-primary btn-sm" data-p-edit="${esc(u.id)}">Edit / Sandi</button>
          ${u.id !== state.user.id ? `<button type="button" class="btn btn-danger btn-sm" data-p-del="${esc(u.id)}">Hapus</button>` : ""}
        </div>
      </td>
    </tr>`).join("");

    return `<div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Daftar Pemilih &amp; Akun Admin</h2>
          <p class="card-subtitle">Total pemilih aktif: <strong>${votersOnly.length} orang</strong> ${isOdd ? "(Ganjil ✓ — meminimalkan risiko seri)" : "(Genap — disarankan ganjil)"}</p>
        </div>
        <button type="button" id="add-pemilih-btn" class="btn btn-primary">+ Tambah Pemilih / Admin</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr>
            <th>No</th><th>Username</th><th>Nama Lengkap</th><th>Jabatan</th>
            <th>Peran</th><th>Status Vote</th><th>Akun</th><th>Aksi</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
  }

  function bindAdminPemilihActions() {
    $("add-pemilih-btn").onclick = () => openPemilihForm(null);
    document.querySelectorAll("[data-p-edit]").forEach(b => {
      b.onclick = () => openPemilihForm(state.pemilih.find(x => x.id === b.dataset.pEdit));
    });
    document.querySelectorAll("[data-p-del]").forEach(b => {
      b.onclick = async () => {
        const u = state.pemilih.find(x => x.id === b.dataset.pDel);
        if (!u) return;
        if (!confirm(`Hapus akun "${u.nama_lengkap}" (${u.username})?`)) return;
        const res = await window.EvotingAPI.deletePemilih(u.id);
        if (res && res.ok) { toast("Akun berhasil dihapus.", "success"); await loadApp(true); }
        else toast((res && res.error) || "Gagal menghapus akun.", "error");
      };
    });
  }

  function openPemilihForm(existing) {
    const u = existing || {
      id: "", username: "", nama_lengkap: "", jabatan: "",
      kategori: "Wakil Kepala Sekolah", nuptk_nip: "", role: "pemilih", aktif: true
    };
    const html = `
      <form id="pemilih-form">
        <div class="form-grid">
          <div class="form-group">
            <label for="pf-user">Username *</label>
            <input id="pf-user" type="text" class="form-control" value="${esc(u.username)}" placeholder="tanpa spasi, huruf kecil" required />
          </div>
          <div class="form-group">
            <label for="pf-pass">${existing ? "Password Baru (kosongkan jika tetap)" : "Password * (min. 4 karakter)"}</label>
            <input id="pf-pass" type="text" class="form-control" placeholder="${existing ? "Kosongkan bila tidak diganti" : "Masukkan password unik"}" />
          </div>
          <div class="form-group full">
            <label for="pf-nama">Nama Lengkap *</label>
            <input id="pf-nama" type="text" class="form-control" value="${esc(u.nama_lengkap)}" required />
          </div>
          <div class="form-group">
            <label for="pf-jabatan">Jabatan</label>
            <input id="pf-jabatan" type="text" class="form-control" value="${esc(u.jabatan)}" placeholder="Mis. Wakil Kepala Sekolah Bidang Kurikulum" />
          </div>
          <div class="form-group">
            <label for="pf-kategori">Kategori Unsur</label>
            <select id="pf-kategori" class="form-control">
              ${["Kepala Sekolah", "Wakil Kepala Sekolah", "Admin", "Panitia / Lainnya"].map(o => `<option ${u.kategori === o ? "selected" : ""}>${o}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label for="pf-nuptk">NUPTK / NIP Yayasan (opsional)</label>
            <input id="pf-nuptk" type="text" class="form-control" value="${esc(u.nuptk_nip)}" />
          </div>
          <div class="form-group">
            <label for="pf-role">Hak Akses</label>
            <select id="pf-role" class="form-control">
              <option value="pemilih" ${u.role === "pemilih" ? "selected" : ""}>Pemilih (memiliki hak 1 suara)</option>
              <option value="admin" ${u.role === "admin" ? "selected" : ""}>Admin Panitia (tanpa hak suara)</option>
            </select>
          </div>
          <div class="form-group full">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input id="pf-aktif" type="checkbox" ${u.aktif !== false ? "checked" : ""} />
              <span>Akun Aktif (dapat login ke sistem)</span>
            </label>
          </div>
        </div>
      </form>
    `;
    openModal(
      existing ? `Edit Akun — ${u.username}` : "Tambah Pemilih / Admin",
      html,
      `<button type="button" class="btn btn-secondary" data-modal-close>Batal</button>
       <button type="button" class="btn btn-primary" id="save-pemilih-btn">Simpan Akun</button>`,
      false
    );
    $("save-pemilih-btn").onclick = async () => {
      const btn = $("save-pemilih-btn");
      btn.disabled = true;
      btn.textContent = "Menyimpan...";
      const res = await window.EvotingAPI.savePemilih({
        id: u.id || "",
        username: $("pf-user").value,
        password: $("pf-pass").value,
        nama_lengkap: $("pf-nama").value,
        jabatan: $("pf-jabatan").value,
        kategori: $("pf-kategori").value,
        nuptk_nip: $("pf-nuptk").value,
        role: $("pf-role").value,
        aktif: $("pf-aktif").checked
      });
      if (res && res.ok) {
        closeModal();
        toast("Data akun berhasil disimpan.", "success");
        await loadApp(true);
      } else {
        btn.disabled = false;
        btn.textContent = "Simpan Akun";
        toast((res && res.error) || "Gagal menyimpan akun.", "error");
      }
    };
  }

  // ---- Views: Admin Jadwal / Daftar Vote ----
  function viewAdminJadwal() {
    const p = state.pengaturan;
    return `
      <div class="countdown-banner">
        <div class="countdown-info">
          <h2>Pratinjau Hitung Mundur Pemilihan</h2>
          <p id="cd-label">Memuat...</p>
        </div>
        <div id="cd-boxes" class="countdown-boxes"></div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Pengaturan Sesi Pemilihan &amp; Identitas Sekolah</h2>
            <p class="card-subtitle">Perubahan akan langsung diterapkan pada halaman login, bilik suara, countdown, dan kop berita acara cetak PDF.</p>
          </div>
        </div>
        <form id="settings-form">
          <div class="form-grid">
            <div class="form-group">
              <label for="st-judul">Judul Pemilihan</label>
              <input id="st-judul" type="text" class="form-control" value="${esc(p.judul_pemilihan)}" />
            </div>
            <div class="form-group">
              <label for="st-periode">Label Periode / Semester</label>
              <input id="st-periode" type="text" class="form-control" value="${esc(p.periode_label)}" />
            </div>
            <div class="form-group">
              <label for="st-sekolah">Nama Sekolah</label>
              <input id="st-sekolah" type="text" class="form-control" value="${esc(p.nama_sekolah)}" />
            </div>
            <div class="form-group">
              <label for="st-npsn">NPSN</label>
              <input id="st-npsn" type="text" class="form-control" value="${esc(p.npsn)}" />
            </div>
            <div class="form-group full">
              <label for="st-alamat">Alamat Sekolah (Kop Surat)</label>
              <input id="st-alamat" type="text" class="form-control" value="${esc(p.alamat_sekolah)}" />
            </div>
            <div class="form-group">
              <label for="st-ta">Tahun Pelajaran</label>
              <input id="st-ta" type="text" class="form-control" value="${esc(p.tahun_pelajaran)}" />
            </div>
            <div class="form-group">
              <label for="st-kota">Kota Tanda Tangan Berita Acara</label>
              <input id="st-kota" type="text" class="form-control" value="${esc(p.kota_ttd)}" />
            </div>
            <div class="form-group">
              <label for="st-mulai">Waktu Mulai Voting</label>
              <input id="st-mulai" type="datetime-local" class="form-control" value="${toLocalInputValue(p.waktu_mulai)}" />
            </div>
            <div class="form-group">
              <label for="st-selesai">Waktu Selesai Voting</label>
              <input id="st-selesai" type="datetime-local" class="form-control" value="${toLocalInputValue(p.waktu_selesai)}" />
            </div>
            <div class="form-group">
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                <input id="st-aktif" type="checkbox" ${p.status_aktif ? "checked" : ""} />
                <span><strong>Status Aktif</strong> (buka bilik pemilihan sesuai jadwal)</span>
              </label>
            </div>
            <div class="form-group">
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                <input id="st-show-result" type="checkbox" ${p.tampilkan_hasil_pemilih ? "checked" : ""} />
                <span><strong>Tampilkan Hitung Cepat ke Pemilih</strong> sebelum waktu berakhir</span>
              </label>
            </div>
          </div>
          <div style="margin-top:16px;display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary" id="save-settings-btn">Simpan Pengaturan</button>
          </div>
        </form>
      </div>

      <div class="card" style="border-color:#fecaca;">
        <div class="card-header">
          <div>
            <h2 class="card-title" style="color:#991b1b;">Zona Simulasi / Reset Suara</h2>
            <p class="card-subtitle">Gunakan hanya sebelum pemilihan resmi (misalnya selesai uji coba) untuk mengosongkan kotak suara dan mereset status memilih seluruh pimpinan.</p>
          </div>
        </div>
        <button type="button" id="reset-votes-btn" class="btn btn-danger">Reset Semua Suara Simulasi</button>
      </div>
    `;
  }

  function bindAdminJadwalActions() {
    $("settings-form").onsubmit = async (e) => {
      e.preventDefault();
      const mVal = $("st-mulai").value;
      const sVal = $("st-selesai").value;
      if (mVal && sVal && new Date(sVal) <= new Date(mVal)) {
        toast("Waktu selesai harus lebih akhir dari waktu mulai.", "error");
        return;
      }
      const btn = $("save-settings-btn");
      btn.disabled = true;
      btn.textContent = "Menyimpan...";
      const res = await window.EvotingAPI.updateSettings({
        judul_pemilihan: $("st-judul").value,
        periode_label: $("st-periode").value,
        nama_sekolah: $("st-sekolah").value,
        npsn: $("st-npsn").value,
        alamat_sekolah: $("st-alamat").value,
        tahun_pelajaran: $("st-ta").value,
        kota_ttd: $("st-kota").value,
        waktu_mulai: mVal ? new Date(mVal).toISOString() : state.pengaturan.waktu_mulai,
        waktu_selesai: sVal ? new Date(sVal).toISOString() : state.pengaturan.waktu_selesai,
        status_aktif: $("st-aktif").checked,
        tampilkan_hasil_pemilih: $("st-show-result").checked
      });
      if (res && res.ok) {
        toast("Pengaturan pemilihan berhasil diperbarui.", "success");
        await loadApp(true);
      } else {
        btn.disabled = false;
        btn.textContent = "Simpan Pengaturan";
        toast((res && res.error) || "Gagal menyimpan pengaturan.", "error");
      }
    };

    $("reset-votes-btn").onclick = () => {
      openModal(
        "Konfirmasi Reset Semua Suara",
        `<p style="margin-top:0;">Tindakan ini akan <strong>menghapus seluruh isi Kotak Suara</strong> dan mengembalikan status seluruh pemilih menjadi <strong>Belum Memilih</strong>.</p>
         <div class="form-group">
           <label for="reset-confirm-input">Ketik <code>RESET</code> untuk melanjutkan:</label>
           <input id="reset-confirm-input" type="text" class="form-control" placeholder="RESET" />
         </div>`,
        `<button type="button" class="btn btn-secondary" data-modal-close>Batal</button>
         <button type="button" class="btn btn-danger" id="exec-reset-votes-btn">Konfirmasi Reset</button>`,
        true
      );
      $("exec-reset-votes-btn").onclick = async () => {
        const val = $("reset-confirm-input").value;
        const res = await window.EvotingAPI.resetAllVotes(val);
        if (res && res.ok) {
          closeModal();
          toast("Seluruh suara berhasil direset.", "success");
          await loadApp(true);
        } else {
          toast((res && res.error) || "Ketik RESET dengan benar.", "error");
        }
      };
    };
  }

  // ---- Views: Admin Kotak Suara ----
  function viewAdminBallotBox() {
    const kotak = state.kotak_suara || [];
    const rows = kotak.map((s, idx) => `<tr>
      <td>${kotak.length - idx}</td>
      <td><code>${esc(s.kode_bukti)}</code></td>
      <td><span class="badge badge-teal">No. ${String(s.no_urut).padStart(2, "0")}</span> ${esc(s.nama_kandidat)}</td>
      <td>${fmtDateTime(s.created_at)}</td>
    </tr>`).join("");

    return `<div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Kotak Suara Elektronik (Rahasia)</h2>
          <p class="card-subtitle">Total suara sah tersimpan: <strong>${kotak.length}</strong> suara. Identitas pemilih dipisahkan dari pilihan untuk menjaga asas LUBER JURDIL.</p>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>#</th><th>Kode Bukti Anonim</th><th>Suara Masuk untuk Kandidat</th><th>Waktu Masuk</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="4" style="text-align:center;color:#64748b;padding:24px;">Kotak suara masih kosong.</td></tr>'}</tbody>
        </table>
      </div>
    </div>`;
  }

  // ---- Views: Hitung Cepat (Admin & Voter if allowed) ----
  function viewQuickCount(isAdmin) {
    const st = state.statistik;
    const hasil = state.hasil || [];
    const donutItems = hasil.map((h, i) => ({
      label: `No. 0${h.no_urut}`,
      value: h.jumlah_suara,
      color: DONUT_COLORS[i % DONUT_COLORS.length]
    }));

    return `
      <div class="stats-grid">
        <div class="stat-card"><div><div class="stat-label">Suara Masuk</div><div class="stat-value">${st.total_suara}</div><div class="stat-foot">dari ${st.total_pemilih} hak suara</div></div><div class="stat-icon">&#128499;</div></div>
        <div class="stat-card green"><div><div class="stat-label">Partisipasi</div><div class="stat-value">${st.partisipasi_persen}%</div><div class="stat-foot">${st.sudah_memilih} sudah memilih</div></div><div class="stat-icon">&#9989;</div></div>
        <div class="stat-card amber"><div><div class="stat-label">Sisa Suara</div><div class="stat-value">${st.belum_memilih}</div><div class="stat-foot">belum memilih</div></div><div class="stat-icon">&#9203;</div></div>
        <div class="stat-card blue"><div><div class="stat-label">Komposisi Pemilih</div><div class="stat-value">${st.jumlah_ganjil ? "Ganjil" : "Genap"}</div><div class="stat-foot">${st.total_pemilih} pimpinan aktif</div></div><div class="stat-icon">&#9878;</div></div>
      </div>

      <div class="two-col">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Grafik Perolehan Suara Real-Time</h2>
              <p class="card-subtitle">${isAdmin ? "Auto-refresh aktif setiap 10 detik." : "Hasil resmi / terbuka dari panitia."}</p>
            </div>
          </div>
          ${determineLeaderSummary()}
          ${renderResultsBars()}
        </div>
        <div class="card">
          <div class="card-header"><h2 class="card-title">Proporsi Suara</h2></div>
          ${renderDonutSvg(donutItems, "Total Suara", st.total_suara)}
        </div>
      </div>
    `;
  }

  // ---- Views: Admin Laporan & Berita Acara (3 Sub-Tab persis PDF + Export .xlsx / CSV / Print A4) ----
  function viewAdminLaporan() {
    const p = state.pengaturan;
    const st = state.statistik;
    const voters = (state.pemilih || []).filter(u => u.role === "pemilih");
    const voted = voters.filter(u => u.sudah_memilih);
    const notVoted = voters.filter(u => !u.sudah_memilih);
    const list = reportSubTab === "voted" ? voted : (reportSubTab === "not_voted" ? notVoted : voters);
    const subTitleMap = {
      all: "LAPORAN DAFTAR VOTING & REKAPITULASI HASIL",
      voted: "LAPORAN DAFTAR PIMPINAN YANG SUDAH MEMILIH",
      not_voted: "LAPORAN DAFTAR PIMPINAN YANG BELUM MEMILIH"
    };
    const kepsek = voters.find(v => v.kategori === "Kepala Sekolah") || { nama_lengkap: "Syamsuddin, S.Pd., M.Pd." };

    const hasilRows = (state.hasil || []).map((h, i) => `<tr>
      <td style="text-align:center;">${i + 1}</td>
      <td style="text-align:center;font-weight:700;">0${esc(h.no_urut)}</td>
      <td><strong>${esc(h.nama_lengkap)}</strong></td>
      <td style="text-align:center;font-weight:700;">${h.jumlah_suara}</td>
      <td style="text-align:center;">${h.persentase}%</td>
    </tr>`).join("");

    const voterRows = list.map((v, i) => `<tr>
      <td style="text-align:center;">${i + 1}</td>
      <td><strong>${esc(v.nama_lengkap)}</strong></td>
      <td>${esc(v.jabatan)}</td>
      <td>${esc(v.nuptk_nip || "-")}</td>
      <td style="text-align:center;">${v.sudah_memilih ? '<span class="badge badge-success">Sudah Memilih</span>' : '<span class="badge badge-warn">Belum Memilih</span>'}</td>
      <td>${v.waktu_memilih ? fmtDateTime(v.waktu_memilih) : "-"}</td>
    </tr>`).join("");

    return `
      <div class="card no-print">
        <div class="card-header" style="margin-bottom:8px;">
          <div>
            <h2 class="card-title">Laporan &amp; Ekspor Berita Acara</h2>
            <p class="card-subtitle">Pilih kategori laporan, ekspor ke Microsoft Excel (.xlsx) atau CSV (;), atau cetak PDF A4 resmi ber-Kop Surat.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" id="btn-export-xlsx" class="btn btn-primary btn-sm">Export Excel (.xlsx)</button>
            <button type="button" id="btn-export-csv" class="btn btn-secondary btn-sm">Export CSV (;)</button>
            <button type="button" id="btn-print-pdf" class="btn btn-accent btn-sm">Cetak PDF A4</button>
          </div>
        </div>
        <div class="tabs" style="margin-bottom:0;">
          <button type="button" class="tab-btn ${reportSubTab === "all" ? "active" : ""}" data-rsub="all">Daftar Voting (${voters.length})</button>
          <button type="button" class="tab-btn ${reportSubTab === "voted" ? "active" : ""}" data-rsub="voted">Sudah Memilih (${voted.length})</button>
          <button type="button" class="tab-btn ${reportSubTab === "not_voted" ? "active" : ""}" data-rsub="not_voted">Belum Memilih (${notVoted.length})</button>
        </div>
      </div>

      <div class="card">
        <!-- Kop Surat hanya tampil saat Cetak PDF -->
        <div class="print-only">
          <div class="kop-surat">
            <div class="kop-logo" id="print-logo-box">${logoSvgHtml(56)}</div>
            <div class="kop-text">
              <div class="kop-gov">Pemerintah Aceh • Dinas Pendidikan</div>
              <div class="kop-school">${esc(p.nama_sekolah)}</div>
              <div class="kop-addr">NPSN: ${esc(p.npsn)} • ${esc(p.alamat_sekolah)}</div>
            </div>
          </div>
          <div style="text-align:center;margin-bottom:14px;">
            <div style="font-size:12pt;font-weight:800;text-decoration:underline;">${subTitleMap[reportSubTab]}</div>
            <div style="font-size:10pt;">${esc(p.judul_pemilihan)} — ${esc(p.periode_label || p.tahun_pelajaran)}</div>
          </div>
        </div>

        ${reportSubTab === "all" ? `
          <h3 style="margin:0 0 10px;font-size:0.98rem;">A. Rekapitulasi Perolehan Suara</h3>
          <div class="table-wrap" style="margin-bottom:20px;">
            <table>
              <thead><tr><th style="text-align:center;">No</th><th style="text-align:center;">No. Urut</th><th>Nama Kandidat Guru</th><th style="text-align:center;">Jumlah Suara</th><th style="text-align:center;">Persentase</th></tr></thead>
              <tbody>
                ${hasilRows}
                <tr style="background:#f0fdfa;font-weight:700;">
                  <td colspan="3">Total Suara Sah Masuk (dari ${st.total_pemilih} pemilih)</td>
                  <td style="text-align:center;">${st.total_suara}</td>
                  <td style="text-align:center;">${st.partisipasi_persen}%</td>
                </tr>
              </tbody>
            </table>
          </div>
          <h3 style="margin:0 0 10px;font-size:0.98rem;">B. Daftar Pemilih Pimpinan</h3>
        ` : `<h3 style="margin:0 0 10px;font-size:0.98rem;">${subTitleMap[reportSubTab]}</h3>`}

        <div class="table-wrap">
          <table>
            <thead><tr>
              <th style="text-align:center;">No</th><th>Nama Lengkap</th><th>Jabatan</th>
              <th>NUPTK / NIP</th><th style="text-align:center;">Status Voting</th><th>Waktu Memilih</th>
            </tr></thead>
            <tbody>${voterRows || '<tr><td colspan="6" style="text-align:center;padding:18px;color:#64748b;">Tidak ada data pada kategori ini.</td></tr>'}</tbody>
          </table>
        </div>

        <!-- Blok Tanda Tangan hanya saat Cetak PDF -->
        <div class="print-only">
          <div class="sig-row">
            <div class="sig-box">
              <div>Mengetahui,</div>
              <div>Kepala Sekolah</div>
              <div class="sig-space"></div>
              <div style="font-weight:800;text-decoration:underline;">${esc(kepsek.nama_lengkap)}</div>
              <div style="font-size:9pt;">${esc(kepsek.nuptk_nip || "")}</div>
            </div>
            <div class="sig-box">
              <div>${esc(p.kota_ttd || "Utue")}, ${fmtDateLong()}</div>
              <div>Ketua / Operator Panitia E-Voting</div>
              <div class="sig-space"></div>
              <div style="font-weight:800;text-decoration:underline;">Administrator Panitia</div>
              <div style="font-size:9pt;">${esc(p.nama_sekolah)}</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function bindAdminLaporanActions() {
    applyBrandLogo($("print-logo-box"), 56);
    document.querySelectorAll("[data-rsub]").forEach(btn => {
      btn.onclick = () => { reportSubTab = btn.dataset.rsub; renderActiveTab(); };
    });
    $("btn-print-pdf").onclick = () => window.print();
    $("btn-export-xlsx").onclick = exportReportXlsx;
    $("btn-export-csv").onclick = exportReportCsv;
  }

  function exportReportXlsx() {
    const p = state.pengaturan;
    const st = state.statistik;
    const voters = (state.pemilih || []).filter(u => u.role === "pemilih");
    const hasil = state.hasil || [];

    const sheetRekap = {
      name: "Rekapitulasi Suara",
      colWidths: [6, 12, 34, 16, 16],
      merges: ["A1:E1", "A2:E2", "A3:E3"],
      rows: [
        { _height: 24, cells: [{ v: p.nama_sekolah.toUpperCase(), s: 1 }, "", "", "", ""] },
        [{ v: `${p.judul_pemilihan} — ${p.periode_label || p.tahun_pelajaran}`, s: 5 }, "", "", "", ""],
        [{ v: `NPSN: ${p.npsn} | Diekspor: ${fmtDateTime(new Date().toISOString())}`, s: 5 }, "", "", "", ""],
        ["", "", "", "", ""],
        { _height: 22, cells: [{ v: "No", s: 2 }, { v: "No. Urut", s: 2 }, { v: "Nama Kandidat Guru", s: 2 }, { v: "Jumlah Suara", s: 2 }, { v: "Persentase (%)", s: 2 }] },
        ...hasil.map((h, i) => [
          { v: i + 1, s: 4 },
          { v: "0" + h.no_urut, s: 4 },
          { v: h.nama_lengkap, s: 3 },
          { v: Number(h.jumlah_suara), s: 4 },
          { v: Number(h.persentase), s: 4 }
        ]),
        [{ v: "", s: 6 }, { v: "", s: 6 }, { v: `Total Suara Masuk (dari ${st.total_pemilih} pemilih)`, s: 6 }, { v: Number(st.total_suara), s: 6 }, { v: Number(st.partisipasi_persen), s: 6 }]
      ]
    };

    const sheetPemilih = {
      name: "Daftar Pemilih",
      colWidths: [6, 30, 38, 28, 18, 22],
      merges: ["A1:F1", "A2:F2"],
      rows: [
        { _height: 24, cells: [{ v: "DAFTAR PEMILIH PIMPINAN", s: 1 }, "", "", "", "", ""] },
        [{ v: `${p.nama_sekolah} (${st.total_pemilih} orang — ${st.jumlah_ganjil ? "Ganjil" : "Genap"})`, s: 5 }, "", "", "", "", ""],
        ["", "", "", "", "", ""],
        { _height: 22, cells: [{ v: "No", s: 2 }, { v: "Nama Lengkap", s: 2 }, { v: "Jabatan", s: 2 }, { v: "NUPTK / NIP", s: 2 }, { v: "Status", s: 2 }, { v: "Waktu Memilih", s: 2 }] },
        ...voters.map((v, i) => [
          { v: i + 1, s: 4 },
          { v: v.nama_lengkap, s: 3 },
          { v: v.jabatan, s: 3 },
          { v: v.nuptk_nip || "-", s: 3 },
          { v: v.sudah_memilih ? "Sudah Memilih" : "Belum Memilih", s: 4 },
          { v: v.waktu_memilih ? fmtDateTime(v.waktu_memilih) : "-", s: 3 }
        ])
      ]
    };

    const sheetKandidat = {
      name: "Data Kandidat Guru",
      colWidths: [9, 28, 30, 12, 20, 16, 18, 10, 26, 28, 30],
      merges: ["A1:K1"],
      rows: [
        { _height: 24, cells: [{ v: "PROFIL & DATA TAMBAHAN KANDIDAT GURU BAHASA INDONESIA", s: 1 }, "", "", "", "", "", "", "", "", "", ""] },
        ["", "", "", "", "", "", "", "", "", "", ""],
        { _height: 24, cells: [
          { v: "No. Urut", s: 2 }, { v: "Nama Lengkap", s: 2 }, { v: "Pendidikan Terakhir", s: 2 },
          { v: "Thn Lulus", s: 2 }, { v: "NUPTK", s: 2 }, { v: "Status", s: 2 },
          { v: "Sertifikasi", s: 2 }, { v: "JJM", s: 2 }, { v: "Tugas Tambahan", s: 2 },
          { v: "Domisili", s: 2 }, { v: "Data Tambahan Lain", s: 2 }
        ]},
        ...state.kandidat.map(k => {
          const extraStr = (Array.isArray(k.data_tambahan) ? k.data_tambahan : [])
            .map(e => `${e.label}: ${e.nilai}`).join(" | ");
          return [
            { v: "0" + k.no_urut, s: 4 },
            { v: k.nama_lengkap, s: 3 },
            { v: k.pendidikan_terakhir || "-", s: 3 },
            { v: k.tahun_lulus || "-", s: 4 },
            { v: k.nuptk || "-", s: 3 },
            { v: k.status_kepegawaian || "-", s: 4 },
            { v: k.sertifikasi_pendidik || "-", s: 4 },
            { v: Number(k.beban_mengajar_jjm || 0), s: 4 },
            { v: k.tugas_tambahan || "-", s: 3 },
            { v: k.domisili || "-", s: 3 },
            { v: extraStr || "-", s: 3 }
          ];
        })
      ]
    };

    const fname = `Laporan_EVoting_Guru_BI_${(p.tahun_pelajaran || "2026").replace(/\W+/g, "-")}.xlsx`;
    window.exportXlsxWorkbook(fname, [sheetRekap, sheetPemilih, sheetKandidat]);
    toast("File Excel (.xlsx) berhasil diunduh!", "success");
  }

  function exportReportCsv() {
    const voters = (state.pemilih || []).filter(u => u.role === "pemilih");
    const list = reportSubTab === "voted"
      ? voters.filter(u => u.sudah_memilih)
      : (reportSubTab === "not_voted" ? voters.filter(u => !u.sudah_memilih) : voters);
    const headers = ["No", "Nama Lengkap", "Jabatan", "NUPTK/NIP", "Status Voting", "Waktu Memilih"];
    const rows = list.map((v, i) => [
      i + 1, v.nama_lengkap, v.jabatan, v.nuptk_nip || "-",
      v.sudah_memilih ? "Sudah Memilih" : "Belum Memilih",
      v.waktu_memilih ? fmtDateTime(v.waktu_memilih) : "-"
    ]);
    window.exportCsvSemicolon(`Laporan_Pemilih_${reportSubTab}.csv`, headers, rows);
    toast("File CSV (pemisah ;) berhasil diunduh!", "success");
  }

  // ---- Bootstrap ----
  function initEvents() {
    $("toggle-pw-btn").onclick = () => {
      const inp = $("login-password");
      const show = inp.type === "password";
      inp.type = show ? "text" : "password";
      $("toggle-pw-btn").textContent = show ? "Sembunyi" : "Lihat";
    };

    $("login-form").onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $("login-error");
      errBox.classList.add("hidden");
      const submitBtn = $("login-submit-btn");
      submitBtn.disabled = true;
      submitBtn.textContent = "Memverifikasi...";

      const res = await window.EvotingAPI.login($("login-username").value, $("login-password").value);
      submitBtn.disabled = false;
      submitBtn.textContent = "Masuk ke Sistem";

      if (res && res.ok) {
        $("login-password").value = "";
        toast(`Selamat datang, ${res.user.nama_lengkap}!`, "success");
        await loadApp(false);
      } else {
        errBox.textContent = (res && res.error) || "Login gagal.";
        errBox.classList.remove("hidden");
      }
    };

    $("logout-btn").onclick = async () => {
      await window.EvotingAPI.logout();
      toast("Anda telah keluar dari sistem.", "");
      showLogin();
    };

    $("refresh-btn").onclick = () => loadApp(true);
    $("hamburger-btn").onclick = () => {
      $("sidebar").classList.add("open");
      $("sidebar-backdrop").classList.add("open");
    };
    $("sidebar-backdrop").onclick = closeMobileSidebar;
    $("modal-close-btn").onclick = closeModal;
    $("modal-backdrop").onclick = (e) => { if (e.target === $("modal-backdrop")) closeModal(); };
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });
  }

  document.addEventListener("DOMContentLoaded", () => {
    renderModeBanner();
    initEvents();
    if (window.EvotingAPI.getToken()) {
      loadApp(false);
    } else {
      showLogin();
    }
  });
})();

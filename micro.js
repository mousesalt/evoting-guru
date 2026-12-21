/* Penilaian Micro Teaching: 8 keterampilan dasar mengajar, skala 1-4 */
(function () {
  const A = [
    ["a1","Membuka dan menutup pelajaran","Menarik perhatian, memotivasi, memberi acuan; menyimpulkan, mengevaluasi, memberi tugas"],
    ["a2","Menjelaskan","Jelas, runtut, ada contoh, memberi penekanan, mengecek pemahaman"],
    ["a3","Bertanya","Pertanyaan jelas, ada waktu berpikir, giliran merata, menggali jawaban"],
    ["a4","Memberi penguatan","Verbal dan nonverbal, hangat, segera, bervariasi"],
    ["a5","Membimbing diskusi kelompok kecil","Memusatkan perhatian, meratakan partisipasi, menutup diskusi",1],
    ["a6","Mengelola kelas","Tanggap, membagi perhatian, petunjuk jelas, mengatasi gangguan"],
    ["a7","Mengadakan variasi","Suara, kontak pandang, gerak, media, pola interaksi"],
    ["a8","Mengajar kelompok kecil dan perorangan","Pendekatan pribadi, membimbing, memudahkan belajar",1]
  ];
  const e = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const nilai = r => avg(Object.values(r.skor).map(Number)) * 25;
  const pred = n => n >= 86 ? "Sangat baik" : n >= 71 ? "Baik" : n >= 56 ? "Cukup" : "Kurang";
  let pick = null;

  async function call(fn, ...args) {
    try { return await window.EvotingAPI[fn](...args); }
    catch (_) { return { ok: false, error: "Tidak dapat terhubung. Periksa internet lalu coba lagi." }; }
  }

  async function render(main, state, toast) {
    main.innerHTML = '<div class="card">Memuat penilaian…</div>';
    const mark = main.firstChild;
    const res = await call("micro");
    if (!mark.isConnected) return;
    if (!res || !res.ok) { mark.textContent = (res && res.error) || "Gagal memuat."; return; }
    if (state.user.role === "admin") rekap(main, state, toast, res.rows);
    else form(main, state, toast, res.rows);
  }

  function form(main, state, toast, rows) {
    const gurus = state.kandidat;
    if (!gurus.length) { main.innerHTML = '<div class="card">Belum ada guru untuk dinilai.</div>'; return; }
    const g = gurus.find(k => k.id === pick) || gurus[0];
    const saved = rows.find(r => r.guru_id === g.id);
    const key = `mt_draft_${state.user.id}_${g.id}`;
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(key)); } catch (_) {}
    const val = draft || saved || { skor: {}, catatan: "" };
    main.innerHTML = `<div class="mt">
      <div class="mt-pick">${gurus.map(k => `<button type="button" data-g="${e(k.id)}" class="btn ${k.id === g.id ? "btn-primary" : "btn-secondary"}">${e(k.nama_lengkap)}${rows.some(r => r.guru_id === k.id) ? " ✓" : ""}</button>`).join("")}</div>
      <p>Micro teaching 10–15 menit. Skor: 1 kurang, 2 cukup, 3 baik, 4 sangat baik. Pilih “–” bila tidak tampak.</p>
      <form>${A.map(([id, t, d, opt]) => `<fieldset class="card"><legend>${t}</legend><small>${d}</small>
        <div class="mt-score">${(opt ? [1,2,3,4,0] : [1,2,3,4]).map(n => `<label><input type="radio" name="${id}" value="${n}" ${Number(val.skor[id] || 0) === n && (n || saved || draft) ? "checked" : ""} ${opt ? "" : "required"}><span>${n || "–"}</span></label>`).join("")}</div></fieldset>`).join("")}
        <textarea class="form-control" name="catatan" rows="3" placeholder="Catatan atau saran (opsional)">${e(val.catatan)}</textarea>
        <div class="mt-bar"><strong></strong><button class="btn btn-primary">${saved ? "Perbarui nilai" : "Simpan nilai"}</button></div>
      </form></div>`;
    const f = main.querySelector("form"), out = f.querySelector("strong");
    const read = () => {
      const skor = {};
      A.forEach(([id]) => { const v = Number(f.elements[id].value); if (v) skor[id] = v; });
      return { skor, catatan: f.elements.catatan.value };
    };
    const total = () => { const r = read(); out.textContent = Object.keys(r.skor).length ? `Nilai ${nilai(r).toFixed(1)} (${pred(nilai(r))})` : "Belum dinilai"; };
    total();
    f.oninput = () => { total(); try { localStorage.setItem(key, JSON.stringify(read())); } catch (_) {} };
    f.onsubmit = async ev => {
      ev.preventDefault();
      const btn = f.querySelector(".mt-bar button"), r = read();
      btn.disabled = true;
      const res = await call("micro", g.id, r.skor, r.catatan);
      btn.disabled = false;
      if (!res || !res.ok) return toast((res && res.error) || "Gagal menyimpan.", "error");
      localStorage.removeItem(key);
      toast("Nilai tersimpan.", "success");
      if (f.isConnected) form(main, state, toast, res.rows);
    };
    main.querySelectorAll("[data-g]").forEach(b => b.onclick = () => { pick = b.dataset.g; form(main, state, toast, rows); });
  }

  function rekap(main, state, toast, rows) {
    const penilai = state.pemilih.filter(u => u.role === "pemilih" && u.aktif);
    const data = state.kandidat.map(g => {
      const r = rows.filter(x => x.guru_id === g.id && penilai.some(p => p.id === x.penilai_id));
      return { g, r, n: avg(r.map(nilai)) };
    }).sort((a, b) => b.n - a.n);
    main.innerHTML = `<div class="mt"><div class="mt-tools no-print"><button type="button" class="btn btn-secondary" data-print>Cetak rekap</button><button type="button" class="btn btn-danger" data-reset ${rows.length ? "" : "disabled"}>Reset semua nilai</button></div>${data.map(({ g, r, n }) => `
      <div class="card"><h3>${e(g.nama_lengkap)}</h3>
      <p><strong>${r.length ? `${n.toFixed(1)} (${pred(n)})` : "Belum dinilai"}</strong><br>${r.length} dari ${penilai.length} penilai${r.length < penilai.length ? " (sementara)" : ""}</p>
      ${penilai.map(p => { const x = r.find(y => y.penilai_id === p.id); return `<div class="mt-row"><span>${e(p.nama_lengkap)}${x && x.catatan ? `<small>${e(x.catatan)}</small>` : ""}</span><span class="mt-act"><b>${x ? nilai(x).toFixed(1) : "–"}</b>${x ? `<button type="button" class="btn btn-secondary btn-sm no-print" data-reset data-p="${e(p.id)}" data-g="${e(g.id)}">Reset</button>` : ""}</span></div>`; }).join("")}
      <details><summary>Rata-rata per keterampilan (skala 4)</summary>${A.map(([id, t]) => { const v = r.map(x => Number(x.skor[id])).filter(Boolean); return `<div class="mt-row"><span>${t}</span><b>${v.length ? avg(v).toFixed(2) : "–"}</b></div>`; }).join("")}</details>${r.length ? `<button type="button" class="btn btn-secondary btn-sm no-print" data-reset data-g="${e(g.id)}">Reset nilai guru ini</button>` : ""}</div>`).join("")}</div>`;
    main.querySelector("[data-print]").onclick = () => { main.querySelectorAll("details").forEach(d => d.open = true); window.print(); };
    const nama = (list, id) => (list.find(x => x.id === id) || {}).nama_lengkap;
    main.querySelectorAll("[data-reset]").forEach(b => b.onclick = async () => {
      const { p, g } = b.dataset;
      if (!g) {
        const ketik = prompt("SEMUA nilai micro teaching akan dihapus permanen. Ketik RESET untuk melanjutkan.");
        if ((ketik || "").trim().toUpperCase() !== "RESET") return;
      } else if (!confirm(`Hapus permanen ${p ? "nilai dari " + nama(penilai, p) : "semua nilai"} untuk ${nama(state.kandidat, g)}?`)) return;
      b.disabled = true;
      const res = await call("microReset", p, g);
      if (!res || !res.ok) { b.disabled = false; return toast((res && res.error) || "Gagal mereset.", "error"); }
      toast(`${res.jumlah} penilaian dihapus.`, "success");
      if (b.isConnected) render(main, state, toast);
    });
  }

  window.MicroTeaching = { render };
})();

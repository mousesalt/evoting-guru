(function () {
  const KEY = "mt_jadwal_v1";
  const e = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
  const tgl = (v, gaya) => v ? new Intl.DateTimeFormat("id-ID", { dateStyle: gaya || "full" }).format(new Date(v + "T00:00")) : "..........";
  const jam = x => String(Math.floor(x / 60) % 24).padStart(2, "0") + "." + String(x % 60).padStart(2, "0");

  function render(main, state, toast) {
    const cfg = window.EVOTING_CONFIG || {}, s = state.pengaturan;
    const sekolah = s.nama_sekolah || cfg.SCHOOL_NAME;
    const penilai = state.pemilih.filter(u => u.role === "pemilih" && u.aktif);
    const kepsek = (penilai.find(u => u.kategori === "Kepala Sekolah") || {}).nama_lengkap || "..........";
    const d = { nomor: "", tglSurat: "", tanggal: "", mulai: "09:00", durasi: 15, lokasi: "", catatan: "Guru menyiapkan RPP singkat dan media ajar. Hadir 15 menit sebelum jadwal." };
    try { Object.assign(d, JSON.parse(localStorage.getItem(KEY))); } catch (_) {}
    const slot = i => {
      const [h, m] = (d.mulai || "09:00").split(":").map(Number), dur = Number(d.durasi) || 15;
      const a = h * 60 + m + i * (dur + 5);
      return `${jam(a)}–${jam(a + dur)} WIB`;
    };
    const teks = () => [
      "*JADWAL MICRO TEACHING*", sekolah, "", "Assalamu’alaikum Wr. Wb.",
      `Hari/Tanggal: ${tgl(d.tanggal)}`, `Lokasi: ${d.lokasi || ".........."}`, "",
      ...state.kandidat.map((g, i) => `${i + 1}. ${slot(i)}: ${g.nama_lengkap}`), "",
      "Tim penilai:", ...penilai.map(p => `- ${p.nama_lengkap}`), "",
      d.catatan, "", "Terima kasih.", "Wassalamu’alaikum Wr. Wb."
    ].join("\n");
    const surat = () => `
      <header class="kop"><img src="${e(cfg.LOGO_PATH)}" alt="" onerror="this.remove()"><div>
        <h2>${e(sekolah)}</h2><p>NPSN: ${e(s.npsn)}<br>${e(s.alamat_sekolah)}<br>Email: ${e(cfg.SCHOOL_EMAIL)}</p></div></header>
      <div class="surat-atas"><div>Nomor: ${e(d.nomor || "..........")}<br>Lampiran: -<br>Perihal: <b>Jadwal Micro Teaching</b></div>
        <div>${e(s.kota_ttd)}, ${tgl(d.tglSurat || new Date().toLocaleDateString("en-CA"), "long")}</div></div>
      <p>Kepada Yth.<br>Tim Penilai dan Guru Peserta Micro Teaching<br>di Tempat</p>
      <p>Assalamu’alaikum Warahmatullahi Wabarakatuh.</p>
      <p>Dengan hormat, sehubungan dengan ${e(s.judul_pemilihan)}, kami mengundang Bapak/Ibu mengikuti kegiatan micro teaching pada:</p>
      <p>Hari/Tanggal: ${tgl(d.tanggal)}<br>Tempat: ${e(d.lokasi || "..........")}</p>
      <table class="surat-tabel"><tr><th>No.</th><th>Waktu</th><th>Nama guru</th></tr>${state.kandidat.map((g, i) => `<tr><td>${i + 1}</td><td>${slot(i)}</td><td>${e(g.nama_lengkap)}</td></tr>`).join("")}</table>
      <p>Tim penilai:</p><ol>${penilai.map(p => `<li>${e(p.nama_lengkap)} (${e(p.jabatan)})</li>`).join("")}</ol>
      <p>${e(d.catatan)}</p>
      <p>Demikian surat ini disampaikan. Atas perhatian Bapak/Ibu, kami ucapkan terima kasih.</p>
      <p>Wassalamu’alaikum Warahmatullahi Wabarakatuh.</p>
      <div class="ttd">Kepala Sekolah,<br><br><br><br><b><u>${e(kepsek)}</u></b></div>`;

    const input = (k, label, type) => `<label>${label}<input class="form-control" type="${type}" name="${k}" value="${e(d[k])}"></label>`;
    main.innerHTML = `<div class="jw">
      <form class="card no-print jw-form">
        ${input("tanggal", "Tanggal kegiatan", "date")}${input("mulai", "Jam mulai", "time")}${input("durasi", "Menit per guru (jeda 5 menit)", "number")}
        ${input("lokasi", "Lokasi", "text")}${input("nomor", "Nomor surat", "text")}${input("tglSurat", "Tanggal surat", "date")}
        <label class="jw-penuh">Catatan<textarea class="form-control" name="catatan" rows="2">${e(d.catatan)}</textarea></label>
      </form>
      <div class="jw-aksi no-print"><button type="button" class="btn btn-primary" data-a="wa">Kirim ke WhatsApp</button><button type="button" class="btn btn-secondary" data-a="salin">Salin teks</button><button type="button" class="btn btn-secondary" data-a="cetak">Cetak surat / PDF</button></div>
      <article class="surat">${surat()}</article></div>`;
    const form = main.querySelector("form");
    form.onsubmit = ev => ev.preventDefault();
    form.oninput = () => {
      Object.assign(d, Object.fromEntries(new FormData(form)));
      try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (_) {}
      main.querySelector(".surat").innerHTML = surat();
    };
    main.querySelectorAll("[data-a]").forEach(b => b.onclick = async () => {
      if (!d.tanggal || !d.lokasi) return toast("Isi tanggal kegiatan dan lokasi dulu.", "error");
      if (b.dataset.a === "cetak") return window.print();
      if (b.dataset.a === "wa") return window.open("https://wa.me/?text=" + encodeURIComponent(teks()), "_blank", "noopener");
      try { await navigator.clipboard.writeText(teks()); toast("Teks jadwal disalin.", "success"); }
      catch (_) { prompt("Salin teks berikut:", teks()); }
    });
  }

  window.JadwalMicro = { render };
})();

/**
 * Data awal untuk Mode Simulasi Lokal (localStorage).
 * Catatan keamanan: NIK, No. HP, email pribadi, dan nomor rekening sengaja
 * TIDAK dicantumkan agar aman jika repositori GitHub bersifat publik.
 *
 * Akun uji coba MODE SIMULASI (hanya berlaku di mode simulasi lokal, BUKAN Supabase):
 * - Admin            : username `admin`          | password `admin`
 * - Kepala Sekolah   : username `kepsek`         | password `vote123`
 * - Waka Kurikulum   : username `waka_kurikulum` | password `vote123`
 * - Waka Kesiswaan   : username `waka_kesiswaan` | password `vote123`
 * - Waka Sarpras     : username `waka_sarpras`   | password `vote123`
 * - Waka Humas       : username `waka_humas`     | password `vote123`
 */
window.EVOTING_DEMO_SEED = {
  pengaturan: {
    id: 1,
    judul_pemilihan: "Pemilihan Guru Bahasa Indonesia",
    nama_sekolah: "SMKS BP Sirajul Huda Al-Aziziyah",
    npsn: "69978381",
    alamat_sekolah: "Jl. Tibang – Krueng Raya Km. 1,6, Gampong Seukeumbrok – Utue, Kec. Pidie, Kab. Pidie, Aceh 24151",
    tahun_pelajaran: "2026/2027",
    periode_label: "Semester Genap 2026/2027",
    kota_ttd: "Utue",
    waktu_mulai: new Date(Date.now() - 3600 * 1000).toISOString(),
    waktu_selesai: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
    status_aktif: true,
    tampilkan_hasil_pemilih: false,
    batas_suara_per_pemilih: 1,
    updated_at: new Date().toISOString()
  },

  kandidat: [
    {
      id: "cand-01",
      no_urut: 1,
      nama_lengkap: "Yusrina Wati, S.Pd.",
      foto_url: "",
      mata_pelajaran: "Bahasa Indonesia",
      pendidikan_terakhir: "S-1 FKIP Bahasa Indonesia",
      tahun_lulus: "2013",
      nuptk: "",
      tmt_mulai: "",
      terdata_dapodik: "",
      tahun_ukg: "",
      status_kepegawaian: "Non-PNS",
      status_tugas: "Non-Induk",
      sertifikasi_pendidik: "Belum Sertifikasi",
      beban_mengajar_jjm: 16,
      tugas_tambahan: "Wali Kelas XI TB / XII TB-2 (arsip)",
      domisili: "Gampong Pasi Rawa, Kec. Kota Sigli, Kab. Pidie",
      visi: "Mewujudkan pembelajaran Bahasa Indonesia yang komunikatif, berkarakter Islami, dan adaptif terhadap kebutuhan literasi vokasi siswa SMK.",
      misi: "Mengintegrasikan teks kejuruan (Tata Busana & DKV) dalam pembelajaran Bahasa Indonesia.
Meningkatkan budaya literasi membaca, menulis, dan berbicara profesional siswa.
Melaksanakan asesmen berbasis pemahaman inferensial dan evaluasi kritis.",
      program_kerja: "Program Pojok Literasi & Jurnal Karya Siswa Bulanan.
Klinik Penulisan Laporan PKL dan Surat Resmi Dunia Kerja.
Pembinaan Debat, Pidato, dan Jurnalistik Sekolah.",
      pengalaman: "Guru Bahasa Indonesia SMKS BP Sirajul Huda Al-Aziziyah (arsip TA 2021/2022–2023/2024).
Pengampu kelas XII TB-1, XII TB-2, dan XII MT (UAS Genap 2023/2024).
Wali Kelas XII TB-2 (TA 2022/2023) dan XI TB (SK Ganjil 2023/2024).",
      skor_observasi: null,
      catatan_admin: "Data bersumber dari arsip SK Pembagian Tugas & Profil Guru TA 2022/2023–2023/2024. Beban mengajar 16 JP pada SK Genap 2021/2022; silakan perbarui nilai terbaru melalui panel Admin.",
      data_tambahan: [
        { label: "Sumber Data Awal", nilai: "SK & Profil Guru TA 2022/2023–2023/2024" },
        { label: "Rombel Diampu (Arsip)", nilai: "XII TB-1, XII TB-2, XII MT" },
        { label: "Kualifikasi Linier", nilai: "Linier (FKIP Bahasa Indonesia)" }
      ]
    },
    {
      id: "cand-02",
      no_urut: 2,
      nama_lengkap: "Rimayanti, S.Pd.",
      foto_url: "",
      mata_pelajaran: "Bahasa Indonesia",
      pendidikan_terakhir: "S-1 FKIP Bahasa, Sastra Indonesia dan Daerah",
      tahun_lulus: "2012",
      nuptk: "",
      tmt_mulai: "",
      terdata_dapodik: "2018",
      tahun_ukg: "2018",
      status_kepegawaian: "Non-PNS",
      status_tugas: "Induk (SK Ganjil 2023) / Non-Induk (SK Genap 2024)",
      sertifikasi_pendidik: "Belum Sertifikasi",
      beban_mengajar_jjm: 20,
      tugas_tambahan: "Wali Kelas XI TB (arsip Des 2023)",
      domisili: "Gampong Pukat, Kec. Pidie, Kab. Pidie",
      visi: "Membangun generasi SMK yang cakap berbahasa, beretika dalam berkomunikasi, serta mampu menghasilkan karya sastra dan laporan ilmiah yang bermutu.",
      misi: "Menyelaraskan capaian pembelajaran Bahasa Indonesia dengan kompetensi TKA dan dunia industri.
Menghidupkan pembelajaran kontekstual berbasis proyek teks prosedur dan laporan observasi.
Memberikan pendampingan intensif bagi peserta didik dalam literasi dan tata bahasa baku.",
      program_kerja: "Pelatihan Penulisan Teks Prosedur & Laporan Hasil Observasi Berbasis Jurusan.
Antologi Puisi dan Cerpen Karya Peserta Didik Tahunan.
Bank Soal & Latihan Terstandar Persiapan TKA Bahasa Indonesia.",
      pengalaman: "Guru Bahasa Indonesia SMKS BP Sirajul Huda Al-Aziziyah (terdata Dapodik sejak 2018).
Mengampu seluruh rombel kelas X–XII TB dan MT dengan beban 20 JP/minggu (SK Ganjil 2023/2024).
Terdaftar pada pengajuan Honorarium Provinsi Form G2 (2023) dengan 24 JP/minggu.",
      skor_observasi: null,
      catatan_admin: "Data bersumber dari arsip SK Ganjil/Genap 2023/2024 & Form G2 Honor Provinsi 2023. Silakan lengkapi skor wawancara/microteaching melalui panel Admin.",
      data_tambahan: [
        { label: "Sumber Data Awal", nilai: "SK 2023/2024 & Form G2 Provinsi 2023" },
        { label: "Rombel Diampu (Arsip)", nilai: "X TB, XI TB, XII TB 1–2, X–XII MT" },
        { label: "Kualifikasi Linier", nilai: "Linier (Pend. Bahasa & Sastra Indonesia)" }
      ]
    }
  ],

  pemilih: [
    {
      id: "user-admin",
      username: "admin",
      password_demo: "admin",
      nama_lengkap: "Administrator Panitia",
      jabatan: "Panitia Pemilihan / Operator Sekolah",
      kategori: "Admin",
      nuptk_nip: "-",
      role: "admin",
      sudah_memilih: false,
      waktu_memilih: null,
      aktif: true
    },
    {
      id: "voter-01",
      username: "kepsek",
      password_demo: "vote123",
      nama_lengkap: "Syamsuddin, S.Pd., M.Pd.",
      jabatan: "Kepala Sekolah",
      kategori: "Kepala Sekolah",
      nuptk_nip: "NIP Yayasan: 1107193112600020",
      role: "pemilih",
      sudah_memilih: false,
      waktu_memilih: null,
      aktif: true
    },
    {
      id: "voter-02",
      username: "waka_kurikulum",
      password_demo: "vote123",
      nama_lengkap: "Faridzoel Mossal, S.T., Gr.",
      jabatan: "Wakil Kepala Sekolah Bidang Kurikulum",
      kategori: "Wakil Kepala Sekolah",
      nuptk_nip: "NUPTK: 7137777678130103",
      role: "pemilih",
      sudah_memilih: false,
      waktu_memilih: null,
      aktif: true
    },
    {
      id: "voter-03",
      username: "waka_kesiswaan",
      password_demo: "vote123",
      nama_lengkap: "Desi Caisaria, S.Pd.",
      jabatan: "Wakil Kepala Sekolah Bidang Kesiswaan",
      kategori: "Wakil Kepala Sekolah",
      nuptk_nip: "NUPTK: 0533764665300063",
      role: "pemilih",
      sudah_memilih: false,
      waktu_memilih: null,
      aktif: true
    },
    {
      id: "voter-04",
      username: "waka_sarpras",
      password_demo: "vote123",
      nama_lengkap: "Rasidan, S.Pd.",
      jabatan: "Wakil Kepala Sekolah Bidang Sarana & Prasarana",
      kategori: "Wakil Kepala Sekolah",
      nuptk_nip: "NUPTK: 7135767668130243",
      role: "pemilih",
      sudah_memilih: false,
      waktu_memilih: null,
      aktif: true
    },
    {
      id: "voter-05",
      username: "waka_humas",
      password_demo: "vote123",
      nama_lengkap: "Nisrina, S.Pd.",
      jabatan: "Wakil Kepala Sekolah Bidang Humas",
      kategori: "Wakil Kepala Sekolah",
      nuptk_nip: "NUPTK: 8840776677230152",
      role: "pemilih",
      sudah_memilih: false,
      waktu_memilih: null,
      aktif: true
    }
  ],

  kotak_suara: []
};

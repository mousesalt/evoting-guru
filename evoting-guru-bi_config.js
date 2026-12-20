/**
 * Konfigurasi Sistem E-Voting Pemilihan Guru Bahasa Indonesia
 * SMKS BP Sirajul Huda Al-Aziziyah (NPSN: 69978381)
 *
 * CARA MENGAKTIFKAN SUPABASE:
 * 1. Buka Dashboard Supabase > Project Settings > API.
 * 2. Salin "Project URL" ke SUPABASE_URL.
 * 3. Salin "anon" / "public" key (JANGAN pernah gunakan service_role key!)
 *    ke SUPABASE_ANON_KEY.
 *
 * Selama kedua nilai di bawah masih kosong / placeholder, aplikasi akan
 * otomatis berjalan dalam MODE SIMULASI LOKAL (data disimpan di localStorage
 * browser) agar Anda dapat mencoba seluruh fitur sebelum hosting.
 */
window.EVOTING_CONFIG = {
  SUPABASE_URL: "https://bopahgaytntmmupzxdsu.supabase.co/rest/v1/", 
  SUPABASE_ANON_KEY: "sb_publishable_3PCXsqqy0dV_YYtYnT6rZw_kmorHwCo",

  // Identitas default sekolah (dapat diubah juga melalui menu Pengaturan Admin)
  SCHOOL_NAME: "SMKS BP Sirajul Huda Al-Aziziyah",
  SCHOOL_SUBTITLE: "Pemilihan Guru Mata Pelajaran Bahasa Indonesia",
  SCHOOL_NPSN: "69978381",
  SCHOOL_ADDRESS: "Jl. Tibang – Krueng Raya Km. 1,6, Gampong Seukeumbrok – Utue, Kec. Pidie, Kab. Pidie, Aceh 24151",
  SCHOOL_EMAIL: "smksbpsida@gmail.com",
  SCHOOL_CITY: "Utue, Pidie",
  ACADEMIC_YEAR: "2026/2027",

  // Taruh file logo resmi sekolah di ./assets/logo-sekolah.png jika ingin dipakai.
  // Jika file tidak ada, aplikasi otomatis menampilkan emblem SVG monogram.
  LOGO_PATH: "./assets/logo-sekolah.png",

  // Interval refresh otomatis halaman Hitung Cepat (milidetik). 0 = nonaktif.
  AUTO_REFRESH_MS: 10000
};

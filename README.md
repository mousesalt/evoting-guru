# E-Voting dan Penilaian Micro Teaching Guru

Aplikasi web SMKS BP Sirajul Huda Al-Aziziyah untuk pemilihan guru. Dibuat dengan HTML, CSS, JavaScript, dan Supabase.

Pengembang: **FARIDZOEL MOSSAL, S.T., Gr.** ([@mousesalt](https://github.com/mousesalt))

## Fitur
- Pemungutan suara rahasia, hitung cepat, dan berita acara.
- Penilaian micro teaching (8 keterampilan dasar mengajar) oleh pimpinan sekolah.
- Rekap, cetak, dan reset nilai oleh admin.
- Jadwal micro teaching: kirim ke WhatsApp, salin teks, dan surat resmi A4.

## Pemasangan
1. Siapkan database Supabase, lalu jalankan skrip utama, `micro-teaching.sql`, dan `micro-reset.sql` secara berurutan.
2. Isi `SUPABASE_URL` dan kunci publik (anon/publishable) di `config.js`. Jangan pernah memakai kunci `service_role`.
3. Terbitkan lewat GitHub Pages (Settings > Pages).

## Keamanan
- Ganti semua password awal sebelum dipakai.
- Jangan commit password atau kunci rahasia ke repo.

## Lisensi
Kode berlisensi [MIT](LICENSE). Identitas sekolah dan data pribadi guru tidak termasuk dalam lisensi.

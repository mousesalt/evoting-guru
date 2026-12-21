/**
 * Layer API E-Voting:
 * - Jika EVOTING_CONFIG.SUPABASE_URL dan SUPABASE_ANON_KEY terisi, semua
 *   permintaan diarahkan ke RPC Functions Supabase melalui fetch() murni.
 * - Jika kosong, otomatis berjalan di MODE SIMULASI LOKAL (localStorage).
 */
(function () {
  const DEMO_STORAGE_KEY = "evoting_sida_demo_db_v1";
  const SESSION_KEY = "evoting_sida_session_token_v1";

  function cfg() {
    return window.EVOTING_CONFIG || {};
  }

  function isSupabaseConfigured() {
    const c = cfg();
    const url = String(c.SUPABASE_URL || "").trim();
    const key = String(c.SUPABASE_ANON_KEY || "").trim();
    return Boolean(
      url && key &&
      url.startsWith("https://") &&
      !url.includes("YOUR_PROJECT") &&
      !key.includes("YOUR_ANON_KEY")
    );
  }

  function getToken() {
    return sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY) || "";
  }

  function setToken(token) {
    if (token) {
      sessionStorage.setItem(SESSION_KEY, token);
      localStorage.setItem(SESSION_KEY, token);
    } else {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);
    }
  }

// ---- Supabase RPC helper ----
  async function rpc(fnName, params) {
    const base = String(cfg().SUPABASE_URL || "")
      .trim()
      .replace(/\/rest\/v1(\/.*)?$/i, "")
      .replace(/\/+$/, "");
    const key = String(cfg().SUPABASE_ANON_KEY || "").trim();
    const cleanFn = String(fnName || "").trim().replace(/^\/+/, "");
    const url = `${base}/rest/v1/rpc/${cleanFn}`;

    const headers = {
      "Content-Type": "application/json",
      "apikey": key,
      "Prefer": "return=representation"
    };
    // Publishable key (sb_publishable_...) bukan JWT; cukup lewat header apikey.
    if (key && !key.startsWith("sb_publishable_")) {
      headers["Authorization"] = `Bearer ${key}`;
    }

    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(params || {})
    });

    if (!res.ok) {
      let msg = `Kesalahan server (${res.status})`;
      try {
        const err = await res.json();
        msg = err.message || err.hint || err.details || msg;
        if (err.code === "PGRST125") {
          msg = `${msg} (URL: ${url})`;
        }
      } catch (_) {}
      return { ok: false, error: msg };
    }
    const data = await res.json();
    return data;
  }

  // ---- Demo localStorage helpers ----
  function loadDemoDb() {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    const fresh = JSON.parse(JSON.stringify(window.EVOTING_DEMO_SEED));
    saveDemoDb(fresh);
    return fresh;
  }

  function saveDemoDb(db) {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(db));
  }

  function publicUser(u) {
    if (!u) return null;
    return {
      id: u.id,
      username: u.username,
      nama_lengkap: u.nama_lengkap,
      jabatan: u.jabatan,
      kategori: u.kategori,
      nuptk_nip: u.nuptk_nip,
      role: u.role,
      sudah_memilih: Boolean(u.sudah_memilih),
      waktu_memilih: u.waktu_memilih || null,
      aktif: u.aktif !== false
    };
  }

  function demoFindSessionUser(db, token) {
    if (!token || !token.startsWith("demo:")) return null;
    const uid = token.slice(5);
    const u = db.pemilih.find(x => x.id === uid && x.aktif !== false);
    return u || null;
  }

  function genId(prefix) {
    const rnd = Math.random().toString(16).slice(2, 10) + Date.now().toString(16).slice(-4);
    return `${prefix}-${rnd}`;
  }

  // ---- Unified API ----
  window.EvotingAPI = {
    isLive: isSupabaseConfigured,
    getToken,
    setToken,

    resetDemoStorage() {
      const fresh = JSON.parse(JSON.stringify(window.EVOTING_DEMO_SEED));
      saveDemoDb(fresh);
      setToken("");
    },

    async getPublicInfo() {
      if (isSupabaseConfigured()) {
        try {
          const data = await rpc("get_public_info", {});
          if (data && typeof data === "object" && !data.error) return { ok: true, data };
          return { ok: false, error: data.error || "Gagal memuat info publik." };
        } catch (e) {
          return { ok: false, error: "Tidak dapat terhubung ke Supabase. Periksa URL/Anon Key & koneksi internet." };
        }
      }
      const db = loadDemoDb();
      const activeVoters = db.pemilih.filter(u => u.role === "pemilih" && u.aktif !== false);
      return {
        ok: true,
        data: {
          ...db.pengaturan,
          total_kandidat: db.kandidat.length,
          total_pemilih: activeVoters.length
        }
      };
    },

    async login(username, password) {
      const u = String(username || "").trim();
      const p = String(password || "");
      if (!u && !p) return { ok: false, error: "Username dan password tidak boleh kosong." };
      if (!u) return { ok: false, error: "Username tidak boleh kosong." };
      if (!p) return { ok: false, error: "Password tidak boleh kosong." };

      if (isSupabaseConfigured()) {
        const res = await rpc("login_user", { p_username: u, p_password: p });
        if (res && res.ok && res.token) setToken(res.token);
        return res;
      }

      const db = loadDemoDb();
      const found = db.pemilih.find(x => x.username.toLowerCase() === u.toLowerCase() && x.aktif !== false);
      if (!found || found.password_demo !== p) {
        return { ok: false, error: "Username atau password tidak terdaftar / salah." };
      }
      const token = "demo:" + found.id;
      setToken(token);
      return { ok: true, token, user: publicUser(found) };
    },

    async logout() {
      const token = getToken();
      if (isSupabaseConfigured() && token) {
        try { await rpc("logout_user", { p_token: token }); } catch (_) {}
      }
      setToken("");
      return { ok: true };
    },

    async getState() {
      const token = getToken();
      if (!token) return { ok: false, unauthorized: true, error: "Belum login." };

      if (isSupabaseConfigured()) {
        const res = await rpc("get_app_state", { p_token: token });
        if (res && res.unauthorized) setToken("");
        return res;
      }

      const db = loadDemoDb();
      const user = demoFindSessionUser(db, token);
      if (!user) {
        setToken("");
        return { ok: false, unauthorized: true, error: "Sesi berakhir. Silakan login kembali." };
      }

      const nowMs = Date.now();
      const endMs = new Date(db.pengaturan.waktu_selesai).getTime();
      const activeVoters = db.pemilih.filter(x => x.role === "pemilih" && x.aktif !== false);
      const votedCount = activeVoters.filter(x => x.sudah_memilih).length;
      const totalVotes = db.kotak_suara.length;
      const canSee = (user.role === "admin") || Boolean(db.pengaturan.tampilkan_hasil_pemilih) || (nowMs > endMs);

      const sortedCand = [...db.kandidat].sort((a, b) => Number(a.no_urut) - Number(b.no_urut));
      const hasil = canSee ? sortedCand.map(k => {
        const cnt = db.kotak_suara.filter(s => s.kandidat_id === k.id).length;
        return {
          kandidat_id: k.id,
          no_urut: k.no_urut,
          nama_lengkap: k.nama_lengkap,
          jumlah_suara: cnt,
          persentase: totalVotes > 0 ? Math.round((cnt / totalVotes) * 1000) / 10 : 0
        };
      }) : [];

      const pemilihList = user.role === "admin"
        ? [...db.pemilih].sort((a, b) => {
            const rank = (x) => x.role === "admin" ? 0 : (x.kategori === "Kepala Sekolah" ? 1 : 2);
            return rank(a) - rank(b) || a.nama_lengkap.localeCompare(b.nama_lengkap);
          }).map(publicUser)
        : [];

      const kotakList = user.role === "admin"
        ? [...db.kotak_suara].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map(s => {
            const k = db.kandidat.find(c => c.id === s.kandidat_id);
            return {
              id: s.id,
              kandidat_id: s.kandidat_id,
              no_urut: k ? k.no_urut : 0,
              nama_kandidat: k ? k.nama_lengkap : "(Kandidat Dihapus)",
              kode_bukti: s.kode_bukti,
              created_at: s.created_at
            };
          })
        : [];

      return {
        ok: true,
        server_time: new Date().toISOString(),
        user: publicUser(user),
        pengaturan: db.pengaturan,
        kandidat: sortedCand,
        statistik: {
          total_kandidat: sortedCand.length,
          total_pemilih: activeVoters.length,
          sudah_memilih: votedCount,
          belum_memilih: Math.max(activeVoters.length - votedCount, 0),
          total_suara: totalVotes,
          partisipasi_persen: activeVoters.length > 0 ? Math.round((votedCount / activeVoters.length) * 1000) / 10 : 0,
          jumlah_ganjil: activeVoters.length % 2 === 1
        },
        can_see_results: canSee,
        hasil,
        pemilih: pemilihList,
        kotak_suara: kotakList
      };
    },

    async castVote(kandidatId) {
      const token = getToken();
      if (isSupabaseConfigured()) {
        return await rpc("cast_vote", { p_token: token, p_kandidat_id: kandidatId });
      }
      const db = loadDemoDb();
      const user = demoFindSessionUser(db, token);
      if (!user) return { ok: false, unauthorized: true, error: "Sesi berakhir." };
      if (user.role !== "pemilih") return { ok: false, error: "Akun Admin tidak memiliki hak suara." };
      if (!db.pengaturan.status_aktif) return { ok: false, error: "Pemungutan suara sedang ditutup oleh panitia." };
      const nowMs = Date.now();
      if (nowMs < new Date(db.pengaturan.waktu_mulai).getTime()) return { ok: false, error: "Pemungutan suara belum dibuka." };
      if (nowMs > new Date(db.pengaturan.waktu_selesai).getTime()) return { ok: false, error: "Waktu pemungutan suara telah berakhir." };
      if (user.sudah_memilih) return { ok: false, error: "Anda sudah menggunakan hak suara sebelumnya." };
      const cand = db.kandidat.find(k => k.id === kandidatId);
      if (!cand) return { ok: false, error: "Kandidat tidak ditemukan." };

      const kode = "VOTE-" + Math.random().toString(16).slice(2, 10).toUpperCase();
      const nowIso = new Date().toISOString();
      user.sudah_memilih = true;
      user.waktu_memilih = nowIso;
      db.kotak_suara.push({
        id: db.kotak_suara.length + 1,
        kandidat_id: kandidatId,
        kode_bukti: kode,
        created_at: nowIso
      });
      saveDemoDb(db);
      return { ok: true, kode_bukti: kode, waktu_memilih: nowIso, message: "Suara Anda berhasil disimpan secara rahasia." };
    },

    async micro(guru, skor, catatan) {
      if (isSupabaseConfigured()) {
        return rpc("mt_micro", { p_token: getToken(), p_guru: guru || null, p_skor: skor || null, p_catatan: catatan || null });
      }
      const db = loadDemoDb();
      const u = demoFindSessionUser(db, getToken());
      if (!u) return { ok: false, error: "Sesi berakhir." };
      db.micro = db.micro || [];
      if (guru) {
        db.micro = db.micro.filter(r => !(r.penilai_id === u.id && r.guru_id === guru));
        db.micro.push({ penilai_id: u.id, guru_id: guru, skor, catatan });
        saveDemoDb(db);
      }
      return { ok: true, rows: db.micro.filter(r => u.role === "admin" || r.penilai_id === u.id) };
    },

    async microReset(penilai, guru) {
      if (isSupabaseConfigured()) {
        return rpc("mt_reset", { p_token: getToken(), p_penilai: penilai || null, p_guru: guru || null });
      }
      const db = loadDemoDb();
      const u = demoFindSessionUser(db, getToken());
      if (!u || u.role !== "admin") return { ok: false, error: "Akses ditolak." };
      const lama = db.micro || [];
      db.micro = lama.filter(r => (penilai && r.penilai_id !== penilai) || (guru && r.guru_id !== guru));
      saveDemoDb(db);
      return { ok: true, jumlah: lama.length - db.micro.length };
    },

    async saveKandidat(payload) {
      const token = getToken();
      if (isSupabaseConfigured()) {
        return await rpc("admin_save_kandidat", { p_token: token, p_payload: payload });
      }
      const db = loadDemoDb();
      const user = demoFindSessionUser(db, token);
      if (!user || user.role !== "admin") return { ok: false, error: "Akses ditolak." };
      const noUrut = parseInt(payload.no_urut, 10);
      if (!payload.nama_lengkap || !noUrut || noUrut < 1) {
        return { ok: false, error: "Nomor urut (>0) dan nama lengkap wajib diisi." };
      }
      const clash = db.kandidat.find(k => Number(k.no_urut) === noUrut && k.id !== payload.id);
      if (clash) return { ok: false, error: "Nomor urut kandidat sudah digunakan." };

      const rec = {
        id: payload.id || genId("cand"),
        no_urut: noUrut,
        nama_lengkap: payload.nama_lengkap.trim(),
        foto_url: payload.foto_url || "",
        mata_pelajaran: payload.mata_pelajaran || "Bahasa Indonesia",
        pendidikan_terakhir: payload.pendidikan_terakhir || "",
        tahun_lulus: payload.tahun_lulus || "",
        nuptk: payload.nuptk || "",
        tmt_mulai: payload.tmt_mulai || "",
        terdata_dapodik: payload.terdata_dapodik || "",
        tahun_ukg: payload.tahun_ukg || "",
        status_kepegawaian: payload.status_kepegawaian || "Non-PNS",
        status_tugas: payload.status_tugas || "",
        sertifikasi_pendidik: payload.sertifikasi_pendidik || "Belum Sertifikasi",
        beban_mengajar_jjm: parseInt(payload.beban_mengajar_jjm, 10) || 0,
        tugas_tambahan: payload.tugas_tambahan || "",
        domisili: payload.domisili || "",
        visi: payload.visi || "",
        misi: payload.misi || "",
        program_kerja: payload.program_kerja || "",
        pengalaman: payload.pengalaman || "",
        skor_observasi: (payload.skor_observasi === "" || payload.skor_observasi == null) ? null : Number(payload.skor_observasi),
        catatan_admin: payload.catatan_admin || "",
        data_tambahan: Array.isArray(payload.data_tambahan) ? payload.data_tambahan : []
      };

      const idx = db.kandidat.findIndex(k => k.id === rec.id);
      if (idx >= 0) db.kandidat[idx] = rec;
      else db.kandidat.push(rec);
      saveDemoDb(db);
      return { ok: true, id: rec.id };
    },

    async deleteKandidat(id) {
      const token = getToken();
      if (isSupabaseConfigured()) {
        return await rpc("admin_delete_kandidat", { p_token: token, p_id: id });
      }
      const db = loadDemoDb();
      const user = demoFindSessionUser(db, token);
      if (!user || user.role !== "admin") return { ok: false, error: "Akses ditolak." };
      if (db.kotak_suara.some(s => s.kandidat_id === id)) {
        return { ok: false, error: "Kandidat tidak dapat dihapus karena sudah memiliki suara masuk." };
      }
      db.kandidat = db.kandidat.filter(k => k.id !== id);
      saveDemoDb(db);
      return { ok: true };
    },

    async savePemilih(payload) {
      const token = getToken();
      if (isSupabaseConfigured()) {
        return await rpc("admin_save_pemilih", { p_token: token, p_payload: payload });
      }
      const db = loadDemoDb();
      const user = demoFindSessionUser(db, token);
      if (!user || user.role !== "admin") return { ok: false, error: "Akses ditolak." };
      const uname = String(payload.username || "").trim().toLowerCase();
      const nama = String(payload.nama_lengkap || "").trim();
      if (!uname || !nama) return { ok: false, error: "Username dan nama lengkap wajib diisi." };
      const clash = db.pemilih.find(x => x.username.toLowerCase() === uname && x.id !== payload.id);
      if (clash) return { ok: false, error: "Username sudah terdaftar." };

      if (!payload.id) {
        if (!payload.password || payload.password.length < 4) {
          return { ok: false, error: "Password minimal 4 karakter untuk akun baru." };
        }
        const rec = {
          id: genId("voter"),
          username: uname,
          password_demo: payload.password,
          nama_lengkap: nama,
          jabatan: payload.jabatan || "",
          kategori: payload.kategori || (payload.role === "admin" ? "Admin" : "Wakil Kepala Sekolah"),
          nuptk_nip: payload.nuptk_nip || "",
          role: payload.role === "admin" ? "admin" : "pemilih",
          sudah_memilih: false,
          waktu_memilih: null,
          aktif: payload.aktif !== false
        };
        db.pemilih.push(rec);
        saveDemoDb(db);
        return { ok: true, id: rec.id };
      } else {
        const idx = db.pemilih.findIndex(x => x.id === payload.id);
        if (idx < 0) return { ok: false, error: "Data pemilih tidak ditemukan." };
        const old = db.pemilih[idx];
        db.pemilih[idx] = {
          ...old,
          username: uname,
          nama_lengkap: nama,
          jabatan: payload.jabatan || "",
          kategori: payload.kategori || old.kategori,
          nuptk_nip: payload.nuptk_nip || "",
          role: payload.role === "admin" ? "admin" : "pemilih",
          aktif: payload.aktif !== false,
          password_demo: (payload.password && payload.password.length >= 4) ? payload.password : old.password_demo
        };
        saveDemoDb(db);
        return { ok: true, id: old.id };
      }
    },

    async deletePemilih(id) {
      const token = getToken();
      if (isSupabaseConfigured()) {
        return await rpc("admin_delete_pemilih", { p_token: token, p_id: id });
      }
      const db = loadDemoDb();
      const user = demoFindSessionUser(db, token);
      if (!user || user.role !== "admin") return { ok: false, error: "Akses ditolak." };
      if (user.id === id) return { ok: false, error: "Tidak dapat menghapus akun admin yang sedang login." };
      db.pemilih = db.pemilih.filter(x => x.id !== id);
      saveDemoDb(db);
      return { ok: true };
    },

    async updateSettings(payload) {
      const token = getToken();
      if (isSupabaseConfigured()) {
        return await rpc("admin_update_settings", { p_token: token, p_payload: payload });
      }
      const db = loadDemoDb();
      const user = demoFindSessionUser(db, token);
      if (!user || user.role !== "admin") return { ok: false, error: "Akses ditolak." };
      db.pengaturan = {
        ...db.pengaturan,
        ...payload,
        updated_at: new Date().toISOString()
      };
      saveDemoDb(db);
      return { ok: true };
    },

    async resetAllVotes(confirmText) {
      const token = getToken();
      if (isSupabaseConfigured()) {
        return await rpc("admin_reset_all_votes", { p_token: token, p_confirm: confirmText });
      }
      const db = loadDemoDb();
      const user = demoFindSessionUser(db, token);
      if (!user || user.role !== "admin") return { ok: false, error: "Akses ditolak." };
      if (String(confirmText || "").trim().toUpperCase() !== "RESET") {
        return { ok: false, error: "Konfirmasi reset tidak valid." };
      }
      db.kotak_suara = [];
      db.pemilih = db.pemilih.map(x => ({ ...x, sudah_memilih: false, waktu_memilih: null }));
      saveDemoDb(db);
      return { ok: true, message: "Seluruh suara simulasi telah direset." };
    }
  };
})();

const el = (id) => document.getElementById(id);

const kanvas = el("kanvas");
const video = el("video");
const WARNA = { helm: "#08764a", tanpa_helm: "#c92a1e", lain: "#4b5558" };
const KAMERA_MACET = ["AbortError", "NotReadableError"];
const LABEL = { helm: "Helm", tanpa_helm: "Tanpa helm" };

const TEKS = {
  foto: {
    judul: "Taruh foto di sini",
    teks: "Bisa beberapa foto sekaligus, format JPG, PNG, atau WebP.",
    tombol: "Pilih foto",
    ganti: "Tambah foto",
    terima: "image/*",
  },
  video: {
    judul: "Taruh video di sini",
    teks: "Video dianalisis bertahap, lalu tiap momennya bisa dilihat ulang.",
    tombol: "Pilih video",
    ganti: "Ganti video",
    terima: "video/*",
  },
  kamera: {
    judul: "Deteksi langsung",
    teks: "Gambar kamera hanya diproses di komputer ini.",
    tombol: "Nyalakan kamera",
    ganti: "Nyalakan lagi",
  },
};

const MODE = {
  standar: "Ukuran input sama dengan saat training. Mulai dari sini.",
  kecil: "Untuk objek kecil atau jauh. Input diperbesar ke 1280. Coba kalau pengendaranya tampak kecil.",
  teliti: "Lebih lambat. Gambar diperiksa dalam beberapa ukuran, lalu hasilnya digabung.",
};

let tab = "foto";
let siap = false;
let tunda = { tombol: "Memuat model…", saran: "" };
let sesi = 0; // berubah tiap proses dihentikan
let foto = [];
let momen = [];
let aktif = null; // { gambar, hasil }
let aliran = null;
let cermin = true; // kamera tampil seperti cermin, deteksi tetap memakai gambar asli
let hasilTampil = null; // hasil terakhir yang angkanya sudah dianimasikan
let animasi = 0;
let cekLagi = 0;

const batas = () => Number(el("skor").value) / 100;
const mode = () => document.querySelector("input[name=mode]:checked").value;
const batasIou = () => Number(el("iou").value) / 100;
const hitung = (objek, jenis) => objek.filter((o) => o.jenis === jenis).length;
const persen = (n) => Math.round(n * 100) + "%";

function iou(a, b) {
  const [ax, ay, aw, ah] = a.kotak;
  const [bx, by, bw, bh] = b.kotak;
  const lebar = Math.max(0, Math.min(ax + aw, bx + bw) - Math.max(ax, bx));
  const tinggi = Math.max(0, Math.min(ay + ah, by + bh) - Math.max(ay, by));
  const irisan = lebar * tinggi;
  return irisan / (aw * ah + bw * bh - irisan) || 0;
}

// Objek dari server sudah urut dari skor tertinggi. Kotak yang terlalu
// bertumpuk dengan kotak berskor lebih tinggi dibuang (NMS).
// LANGKAH 6a: buang kotak yang tidak lolos slider. Tidak memanggil server.
function saring(hasil) {
  const lolos = [];
  if (!hasil) return lolos;

  for (const o of hasil.objek) {
    if (o.skor < batas()) continue;
    if (lolos.every((l) => iou(l, o) <= batasIou())) lolos.push(o);
  }

  return lolos;
}

function galat(pesan) {
  el("galat").textContent = pesan || "";
  el("galat").hidden = !pesan;
}

/* ---------- Status model ---------- */

function tombolMulai() {
  el("mulai").disabled = !siap;
  el("mulai").textContent = siap ? TEKS[tab].tombol : tunda.tombol;
  el("saran").textContent = tunda.saran;
  el("saran").hidden = siap || !tunda.saran;
}

function daftarModel(s) {
  if (el("model").options.length !== s.pilihan.length) {
    el("model").replaceChildren(
      ...s.pilihan.map((m) => new Option(`${m.nama} (${m.file})`, m.file))
    );
    el("model").value = s.model;
  }
  el("pilih-model").hidden = s.pilihan.length < 2;
}

async function cekStatus() {
  const model = el("model").value;

  try {
    const alamat = model ? `/api/status?model=${encodeURIComponent(model)}` : "/api/status";
    const s = await (await fetch(alamat)).json();
    if (model !== el("model").value) return; // model sudah diganti lagi
    daftarModel(s);
    siap = s.siap;
    el("status").dataset.siap = siap ? "ya" : "tidak";
    el("status").textContent = siap
      ? `Model siap (${s.perangkat}, ${s.ukuran_mb} MB)`
      : s.pesan;
    tunda = {
      tombol: "Menunggu model",
      saran: `${s.pesan} Halaman ini siap sendiri setelah file yang benar ditempel.`,
    };
    el("peringatan").textContent = s.peringatan || "";
    el("peringatan").hidden = !s.peringatan;
  } catch {
    siap = false;
    el("status").dataset.siap = "tidak";
    el("status").textContent = "Server tidak merespons";
    tunda = { tombol: "Menunggu server", saran: "Jalankan lagi jalankan.bat, lalu tunggu sebentar." };
  }

  tombolMulai();
  clearTimeout(cekLagi);
  cekLagi = setTimeout(cekStatus, siap ? 15000 : 3000);
}

/* ---------- Deteksi dan gambar ---------- */

async function deteksi(berkas) {
  const data = new FormData();
  data.append("gambar", berkas, "gambar.jpg");
  // LANGKAH 2: kirim foto beserta nama mode, misalnya "kecil", ke app.py
  data.append("mode", mode());
  if (el("model").value) data.append("model", el("model").value);

  let jawab;

  try {
    jawab = await fetch("/api/deteksi", { method: "POST", body: data });
  } catch {
    throw new Error("Server tidak merespons. Pastikan app.py masih berjalan.");
  }

  const isi = await jawab.json().catch(() => ({}));
  if (!jawab.ok) throw new Error(isi.pesan || "Deteksi gagal. Lihat pesan di terminal.");
  return isi;
}

// LANGKAH 6b: gambar foto, kotak, dan skornya di layar
function lukis(tujuan, gambar, objek) {
  const lebar = gambar.videoWidth || gambar.naturalWidth || gambar.width;
  const tinggi = gambar.videoHeight || gambar.naturalHeight || gambar.height;
  tujuan.width = lebar;
  tujuan.height = tinggi;

  const c = tujuan.getContext("2d");
  const balik = tab === "kamera" && cermin;
  c.save();
  if (balik) {
    c.translate(lebar, 0);
    c.scale(-1, 1);
  }
  c.drawImage(gambar, 0, 0, lebar, tinggi);
  c.restore();

  const sisi = Math.max(lebar, tinggi);
  const garis = Math.max(2, sisi / 380);
  const huruf = Math.max(12, sisi / 62);
  c.font = `600 ${huruf}px Barlow, sans-serif`;
  c.textBaseline = "middle";

  // Skor tertinggi digambar terakhir supaya labelnya di atas
  for (const o of [...objek].reverse()) {
    const [x, y, w, h] = o.kotak;
    const kx = (balik ? 1 - x - w : x) * lebar;
    const ky = y * tinggi;
    c.strokeStyle = c.fillStyle = WARNA[o.jenis];
    c.lineWidth = garis;
    c.strokeRect(kx, ky, w * lebar, h * tinggi);

    const teks = `${LABEL[o.jenis] || o.nama} ${persen(o.skor)}`;
    const lt = c.measureText(teks).width + huruf * 0.8;
    const tt = huruf * 1.45;
    const tx = Math.max(0, Math.min(kx - garis / 2, lebar - lt));
    const ty = ky - tt < 0 ? ky : ky - tt;
    c.fillRect(tx, ty, lt, tt);
    c.fillStyle = "#fff";
    c.fillText(teks, tx + huruf * 0.4, ty + tt / 2);
  }
}

function isiAngka(tanpa, pakai, naik) {
  cancelAnimationFrame(animasi);
  const mulai = performance.now();

  const langkah = (kini) => {
    const p = naik ? Math.min(1, Math.max(0, kini - mulai) / 450) : 1;
    el("n-tanpa").textContent = Math.round(tanpa * p);
    el("n-pakai").textContent = Math.round(pakai * p);
    if (p < 1) animasi = requestAnimationFrame(langkah);
  };

  langkah(mulai);
}

function tampilkanHitungan(hasil, tanpa, pakai) {
  const total = tanpa + pakai;
  el("hitungan").classList.toggle("belum", !hasil);
  el("bar").hidden = !hasil || total === 0;
  el("bar-pakai").style.width = total ? (pakai / total) * 100 + "%" : "0";

  if (hasil) {
    const tenang = matchMedia("(prefers-reduced-motion: reduce)").matches;
    isiAngka(tanpa, pakai, tab === "foto" && hasil !== hasilTampil && !tenang);
  } else {
    cancelAnimationFrame(animasi);
    el("n-tanpa").textContent = el("n-pakai").textContent = "–";
  }

  hasilTampil = hasil;
}

function perbarui() {
  const ada = aktif !== null;
  kanvas.hidden = !ada;
  el("kosong").hidden = ada;
  el("layar").classList.toggle("terisi", ada);
  el("aksi").hidden = !ada;
  el("hapus").hidden = tab !== "foto";
  el("cermin").hidden = tab !== "kamera";

  const objek = ada ? saring(aktif.hasil) : [];
  const punyaHasil = ada && aktif.hasil;

  if (ada) lukis(kanvas, aktif.gambar, objek);

  const tanpa = hitung(objek, "tanpa_helm");
  const pakai = hitung(objek, "helm");
  tampilkanHitungan(punyaHasil || null, tanpa, pakai);

  el("ringkas").textContent = !punyaHasil
    ? "Hasil muncul setelah ada gambar."
    : tanpa + pakai === 0
      ? "Tidak ada yang terdeteksi. Coba turunkan batas keyakinan."
      : `${persen(pakai / (tanpa + pakai))} dari ${tanpa + pakai} yang terdeteksi memakai helm.`;

  el("objek").replaceChildren(
    ...objek.map((o) => {
      const li = document.createElement("li");
      const nama = document.createElement("span");
      const skor = document.createElement("b");
      nama.className = o.jenis;
      nama.textContent = LABEL[o.jenis] || o.nama;
      skor.textContent = persen(o.skor);
      li.append(nama, skor);
      return li;
    })
  );

  el("rincian").hidden = !punyaHasil;
  el("waktu").textContent = punyaHasil ? `Waktu deteksi ${aktif.hasil.ms} ms` : "";
  daftarFoto();
  linimasa();
}

/* ---------- Foto ---------- */

function daftarFoto() {
  const wadah = el("daftar-foto");
  wadah.hidden = tab !== "foto" || foto.length < 2;
  if (wadah.hidden) return;

  wadah.replaceChildren(
    ...foto.map((f, i) => {
      const n = hitung(saring(f.hasil), "tanpa_helm");
      const tombol = document.createElement("button");
      const img = document.createElement("img");
      const teks = document.createElement("span");
      img.src = f.gambar.src;
      img.alt = "";
      teks.textContent = f.gagal ? "Gagal" : !f.hasil ? "Menunggu" : n ? `${n} tanpa helm` : "0 tanpa helm";
      teks.className = n ? "ada" : "";
      tombol.setAttribute("aria-current", f === aktif);
      tombol.setAttribute("aria-label", `Foto ${i + 1}, ${teks.textContent}`);
      tombol.append(img, teks);
      tombol.onclick = () => {
        aktif = f;
        perbarui();
      };
      return tombol;
    })
  );
}

function muatGambar(berkas) {
  return new Promise((ya, tidak) => {
    const img = new Image();
    img.onload = () => ya(img);
    img.onerror = () => tidak(new Error(`${berkas.name} tidak bisa dibuka sebagai gambar.`));
    img.src = URL.createObjectURL(berkas);
  });
}

async function prosesFoto(antrean) {
  const id = ++sesi;
  el("sibuk").hidden = false;

  for (const f of antrean) {
    if (!foto.includes(f)) continue; // sudah dihapus
    try {
      const hasil = await deteksi(f.berkas);
      if (id !== sesi) return;
      f.hasil = hasil;
      f.gagal = false;
    } catch (e) {
      if (id !== sesi) return;
      if (!foto.includes(f)) continue;
      f.gagal = true;
      galat(e.message);
    }
    perbarui();
  }

  el("sibuk").hidden = true;
}

async function tambahFoto(berkas) {
  galat("");
  let pertama = null;

  for (const b of berkas) {
    try {
      const f = { berkas: b, gambar: await muatGambar(b), hasil: null };
      foto.push(f);
      pertama = pertama || f;
    } catch (e) {
      galat(e.message);
    }
  }

  if (tab !== "foto" || !pertama) return;
  aktif = pertama;
  perbarui();
  prosesFoto(foto.filter((f) => !f.hasil));
}

function hapusFoto() {
  const i = foto.indexOf(aktif);
  if (i < 0) return;

  URL.revokeObjectURL(aktif.gambar.src);
  foto.splice(i, 1);
  aktif = foto[i] || foto[i - 1] || null;
  galat("");
  if (!foto.length) hentikan(false);
  perbarui();
}

/* ---------- Video dan kamera ---------- */

function ambilFrame() {
  const skala = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
  const k = document.createElement("canvas");
  k.width = Math.round(video.videoWidth * skala);
  k.height = Math.round(video.videoHeight * skala);
  k.getContext("2d").drawImage(video, 0, 0, k.width, k.height);
  return k;
}

const keBerkas = (k) => new Promise((ya) => k.toBlob(ya, "image/jpeg", 0.92));

function tunggu(kejadian) {
  return new Promise((ya, tidak) => {
    video.addEventListener(kejadian, ya, { once: true });
    video.addEventListener("error", () => tidak(new Error("Video tidak bisa diputar di browser ini. Coba format MP4 (H.264).")), { once: true });
  });
}

async function lompatKe(detik) {
  if (Math.abs(video.currentTime - detik) < 0.001) return;
  const selesai = tunggu("seeked");
  video.currentTime = detik;
  await selesai;
}

function linimasa() {
  el("linimasa").hidden = tab !== "video" || momen.length === 0;
  if (el("linimasa").hidden) return;

  const jumlah = momen.map((m) => hitung(saring(m.hasil), "tanpa_helm"));
  const puncak = Math.max(1, ...jumlah);
  const kena = jumlah.filter((n) => n > 0).length;

  el("batang").replaceChildren(
    ...momen.map((m, i) => {
      const tombol = document.createElement("button");
      const isi = document.createElement("i");
      isi.style.height = (jumlah[i] / puncak) * 100 + "%";
      tombol.className = jumlah[i] ? "ada" : "";
      tombol.title = `Detik ${m.detik.toFixed(1)}: ${jumlah[i]} tanpa helm`;
      tombol.setAttribute("aria-label", tombol.title);
      tombol.setAttribute("aria-current", aktif && aktif.detik === m.detik);
      tombol.append(isi);
      tombol.onclick = () => lihatMomen(m);
      return tombol;
    })
  );

  el("linimasa-teks").textContent =
    `${kena} dari ${momen.length} momen memuat pengendara tanpa helm, ` +
    `paling banyak ${Math.max(...jumlah)} sekaligus. Klik batang untuk melihatnya.`;
}

async function lihatMomen(m) {
  hentikan(false);
  const id = sesi;
  try {
    await lompatKe(m.detik);
    if (id !== sesi) return;
    aktif = { gambar: ambilFrame(), hasil: m.hasil, detik: m.detik };
    perbarui();
  } catch (e) {
    galat(e.message);
  }
}

async function analisisVideo() {
  const id = ++sesi;
  momen = [];
  el("sibuk").hidden = false;
  el("henti").hidden = false;

  try {
    // Empat momen per detik, paling banyak 240 momen
    const jarak = Math.max(0.25, video.duration / 240);

    for (let t = 0; t < video.duration; t += jarak) {
      await lompatKe(t);
      if (id !== sesi) return;
      const gambar = ambilFrame();
      const hasil = await deteksi(await keBerkas(gambar));
      if (id !== sesi) return;
      momen.push({ detik: t, hasil });
      aktif = { gambar, hasil, detik: t };
      el("sibuk").textContent = `Menganalisis ${persen(t / video.duration)}`;
      perbarui();
    }
  } catch (e) {
    if (id === sesi) galat(e.message);
  }

  if (id === sesi) hentikan(false);
}

async function bukaVideo(berkas) {
  galat("");
  hentikan(false);
  URL.revokeObjectURL(video.src);
  const siapPutar = tunggu("loadeddata");
  video.src = URL.createObjectURL(berkas);

  try {
    await siapPutar;
    if (!Number.isFinite(video.duration)) throw new Error("Durasi video tidak terbaca. Coba format MP4.");
    if (tab === "video") analisisVideo();
  } catch (e) {
    galat(e.message);
  }
}

// Nama kamera baru bisa dibaca setelah izin kamera diberikan
async function daftarKamera() {
  const semua = (await navigator.mediaDevices?.enumerateDevices()) || [];
  const kamera = semua.filter((d) => d.kind === "videoinput" && d.deviceId);
  const pilihan = el("kamera").value;

  el("kamera").replaceChildren(
    new Option("Otomatis", ""),
    ...kamera.map((d, i) => new Option(d.label || `Kamera ${i + 1}`, d.deviceId))
  );
  el("kamera").value = kamera.some((d) => d.deviceId === pilihan) ? pilihan : "";
  el("pilih-kamera").hidden = tab !== "kamera" || kamera.length < 2;
}

async function bukaKamera(id) {
  const media = navigator.mediaDevices;
  const pilihan = el("kamera").value;
  const sumber = pilihan ? { deviceId: { exact: pilihan } } : { facingMode: "environment" };

  try {
    return await media.getUserMedia({ video: { ...sumber, width: { ideal: 1280 } } });
  } catch (e) {
    if (id !== sesi || !KAMERA_MACET.includes(e.name)) throw e;
    return media.getUserMedia({ video: pilihan ? sumber : true }); // coba resolusi bawaan kamera
  }
}

// Gambar kamera tampil terus, kotaknya memakai hasil deteksi terakhir
function siaran(id) {
  if (id !== sesi) return;
  lukis(kanvas, video, saring(aktif.hasil));
  requestAnimationFrame(() => siaran(id));
}

async function nyalakanKamera() {
  galat("");
  hentikan(true);
  const id = sesi;
  el("sibuk").textContent = "Membuka kamera…";
  el("sibuk").hidden = false;

  try {
    const baru = await bukaKamera(id).finally(daftarKamera);

    if (id !== sesi) {
      baru.getTracks().forEach((t) => t.stop());
      return;
    }

    aliran = baru;
    video.srcObject = aliran;
    await video.play();
    if (id !== sesi) return;
    el("sibuk").hidden = true;
    el("henti").hidden = false;
    aktif = { gambar: ambilFrame(), hasil: null };
    perbarui();
    siaran(id);

    while (id === sesi) {
      const gambar = ambilFrame();
      const hasil = await deteksi(await keBerkas(gambar));
      if (id !== sesi) return;
      aktif = { gambar, hasil };
      perbarui();
    }
  } catch (e) {
    if (id !== sesi) return;
    hentikan(true);
    perbarui();
    galat(
      e.name === "NotAllowedError"
        ? "Izin kamera ditolak. Izinkan lewat ikon di bilah alamat browser."
        : ["NotFoundError", "OverconstrainedError"].includes(e.name)
          ? "Kamera tidak ditemukan."
          : KAMERA_MACET.includes(e.name)
            ? "Kamera tidak mengirim gambar. Buka penutup kamera, tutup aplikasi lain yang memakainya, lalu coba lagi."
            : e.message
    );
  }
}

function hentikan(matikanKamera) {
  sesi++;
  el("sibuk").hidden = true;
  el("sibuk").textContent = "Mendeteksi…";
  el("henti").hidden = true;

  if (matikanKamera && aliran) {
    aliran.getTracks().forEach((t) => t.stop());
    aliran = null;
    video.srcObject = null;
  }
}

/* ---------- Kontrol ---------- */

function pindahTab(baru) {
  hentikan(true);
  galat("");
  tab = baru;
  momen = [];
  video.removeAttribute("src");
  aktif = tab === "foto" ? foto[0] || null : null;

  document.querySelectorAll("nav button").forEach((b) => {
    b.setAttribute("aria-selected", b.dataset.tab === tab);
  });

  const t = TEKS[tab];
  el("kosong-judul").textContent = t.judul;
  el("kosong-teks").textContent = t.teks;
  tombolMulai();
  el("layar").dataset.tab = tab;
  el("ganti").textContent = t.ganti;
  perbarui();
  daftarKamera();

  const sisa = foto.filter((f) => !f.hasil);
  if (tab === "foto" && sisa.length) prosesFoto(sisa);
}

function pilih() {
  if (tab === "kamera") return nyalakanKamera();
  el("berkas").accept = TEKS[tab].terima;
  el("berkas").multiple = tab === "foto";
  el("berkas").click();
}

function terima(daftar) {
  const berkas = [...daftar];
  if (!berkas.length) return;
  if (!siap) return galat("Model belum siap. Tempel file model di folder model dulu.");

  if (berkas[0].type.startsWith("video/")) {
    if (tab !== "video") pindahTab("video");
    bukaVideo(berkas[0]);
  } else {
    if (tab !== "foto") pindahTab("foto");
    tambahFoto(berkas);
  }
}

document.querySelectorAll("nav button").forEach((b) => {
  b.onclick = () => pindahTab(b.dataset.tab);
});

el("mulai").onclick = pilih;
el("ganti").onclick = pilih;
el("henti").onclick = () => {
  hentikan(true);
  perbarui();
};

el("kamera").onchange = () => {
  const jalan = aliran || !el("sibuk").hidden;
  if (jalan) nyalakanKamera();
};
navigator.mediaDevices?.addEventListener("devicechange", daftarKamera);

el("berkas").onchange = (e) => {
  terima(e.target.files);
  e.target.value = "";
};

el("skor").oninput = () => {
  el("skor-teks").textContent = el("skor").value + "%";
  perbarui();
};

el("iou").oninput = () => {
  el("iou-teks").textContent = el("iou").value + "%";
  perbarui();
};

function ulangiDeteksi() {
  galat("");

  if (tab === "foto" && foto.length) {
    foto.forEach((f) => (f.hasil = null));
    perbarui();
    prosesFoto([...foto]);
  } else if (tab === "video" && momen.length) {
    analisisVideo();
  }
}

// Ganti mode berarti foto dideteksi ulang di server
el("mode").onchange = () => {
  el("mode-teks").textContent = MODE[mode()];
  ulangiDeteksi();
};

el("model").onchange = () => {
  el("status").dataset.siap = "memuat";
  el("status").textContent = "Memuat model…";
  if (tab !== "foto") foto.forEach((f) => (f.hasil = null));
  ulangiDeteksi();
  cekStatus();
};

el("hapus").onclick = hapusFoto;

el("cermin").onclick = () => {
  cermin = !cermin;
  perbarui();
};

el("unduh").onclick = () => {
  const k = document.createElement("canvas");
  lukis(k, aktif.gambar, saring(aktif.hasil));
  k.toBlob((b) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = "hasil_deteksi.jpg";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, "image/jpeg", 0.95);
};

for (const jenis of ["dragover", "dragleave", "drop"]) {
  document.addEventListener(jenis, (e) => {
    e.preventDefault();
    el("layar").classList.toggle("seret", jenis === "dragover");
    if (jenis === "drop") terima(e.dataTransfer.files);
  });
}

el("mode-teks").textContent = MODE.standar;
document.fonts.load("600 16px Barlow").then(() => pindahTab("foto"));
cekStatus();

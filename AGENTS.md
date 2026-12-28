# Panduan untuk agen AI

Baca file ini sebelum mengubah kode. Jawab pengguna dalam bahasa Indonesia.

## Tentang project

Aplikasi web untuk mendeteksi pengendara sepeda motor yang memakai helm dan
tanpa helm pada foto, video, dan kamera. Ini project mata kuliah Pengolahan
Citra Digital, dikerjakan tiga mahasiswa Teknik Informatika STT Wastukancana.

Training model dilakukan terpisah di Google Colab dengan Ultralytics YOLO11.
Aplikasi ini hanya memakai hasilnya, yaitu file di `model/`. Aplikasi berjalan
di laptop pengguna (Windows), sering tanpa GPU dan kadang tanpa internet.

## Teknologi

- Backend: Python, Flask, Ultralytics, OpenCV, Pillow
- Frontend: HTML, CSS, dan JavaScript biasa, tanpa framework dan tanpa build
- Tidak ada database, login, PHP, Laragon, atau Node.js

## Menjalankan

```
python -m venv venv
venv\Scripts\python -m pip install -r requirements.txt
venv\Scripts\python app.py
```

Buka http://localhost:5000. `jalankan.bat` melakukan langkah yang sama.
Setelah mengubah file `.py`, hentikan dengan Ctrl+C lalu jalankan lagi.
Setelah mengubah CSS atau JavaScript, cukup muat ulang halaman (Ctrl+F5).

## Struktur

| File | Tanggung jawab |
|---|---|
| `app.py` | Rute Flask dan pesan error API |
| `detektor.py` | Memuat model, mengenali kelas, menjalankan deteksi |
| `config.py` | Semua pengaturan: lokasi model, kelas, NMS, mode, port |
| `templates/index.html` | Kerangka halaman |
| `static/app.js` | Semua interaksi, menggambar kotak, video, kamera |
| `static/style.css` | Tampilan, warna ada di `:root` |
| `static/font/` | Font lokal supaya jalan tanpa internet |
| `model/yolo11s_v*.pt` | Bobot model, `v` diikuti versi dataset. Ditempel sendiri oleh pengguna |
| `model/yolo11s_semotor.pt` | Model lama (dulu `best.pt`), kotaknya pengendara dan motor |

## Alur deteksi

1. Browser mengirim satu gambar ke `POST /api/deteksi`.
2. Server menjalankan YOLO dengan skor terendah 0,05 dan IoU longgar 0,9,
   lalu mengirim semua kotak, urut dari skor tertinggi.
3. Browser menyaring kotak memakai slider "Confidence Threshold" dan "IoU Threshold"
   (NMS), lalu menggambarnya.

Karena penyaringan ada di browser, menggeser slider tidak memanggil server.
Video dan kamera juga dikirim sebagai gambar satu per satu.

## API

`GET /api/status?model=yolo11s_v7.pt` (`model` boleh dikosongkan)

```json
{
  "model": "yolo11s_v7.pt",
  "pilihan": [{"file": "yolo11s_v7.pt", "nama": "Versi 7"}],
  "siap": true,
  "peringatan": "",
  "perangkat": "CPU",
  "ukuran_mb": 5.3,
  "kelas": [{"nama": "helmet", "jenis": "helm"}]
}
```

Kalau model belum ada: `{"siap": false, "pesan": "..."}`.

`POST /api/deteksi`, form-data `gambar` (file) dan `mode`
(`standar`, `kecil`, atau `teliti`), serta `model` (nama file di
`config.MODEL`, boleh dikosongkan)

```json
{
  "lebar": 1280,
  "tinggi": 720,
  "ms": 85,
  "objek": [
    {"nama": "helmet", "jenis": "helm", "skor": 0.91,
     "kotak": [0.1, 0.2, 0.05, 0.08]}
  ]
}
```

`kotak` berisi x kiri, y atas, lebar, dan tinggi, semuanya 0 sampai 1 terhadap
ukuran gambar. Error dikirim sebagai `{"pesan": "..."}` dengan kode 400, 413,
atau 503.

## Aturan yang tidak boleh dilanggar

1. **Warna harus BGR.** Ultralytics membaca array NumPy sebagai BGR, sedangkan
   Pillow menghasilkan RGB. Jangan hapus `cv2.COLOR_RGB2BGR` di `detektor.py`.
   Versi lama aplikasi pernah salah di sini: warna gambar tertukar sebelum
   masuk ke model.
2. **Kelas dikenali dari nama, bukan nomor.** Urutan kelas bisa berubah setiap
   ganti dataset. Pakai `jenis` (`helm`, `tanpa_helm`, `lain`). Kelas `lain`,
   misalnya plat nomor, tetap digambar tetapi tidak dihitung.
3. **Pemakaian model harus di dalam `self.kunci` dan lewat `PEKERJA`.** Flask
   berjalan dengan banyak thread. Menjalankan model langsung di thread Flask
   membuat memori bocor sekitar 60 MB per gambar.
4. **Jangan pakai CDN atau font online.** Aplikasi harus bisa didemokan
   tanpa internet.
5. **Jangan mengarang hasil.** Jangan menulis angka akurasi di tampilan atau
   README kecuali pengguna memberikannya dari hasil evaluasi model yang sama.
6. **Jangan mengganti, menghapus, atau membuat file model.** Kalau belum ada,
   minta pengguna menempelkannya.
7. **Jangan menulis API key di kode.** Key Roboflow hanya untuk notebook
   training dan tidak dibutuhkan aplikasi ini.
8. **Nama kelas ditampilkan dengan `textContent`**, bukan `innerHTML`.

## Gaya kode

- Nama variabel, komentar, dan teks tampilan dalam bahasa Indonesia
- Baris pendek, komentar secukupnya, satu fungsi satu tugas
- Ubah seperlunya, jangan menulis ulang file yang tidak terkait permintaan
- Jangan menambah library atau framework tanpa bertanya dulu
- Pengaturan baru diletakkan di `config.py`

## Kalau hasil deteksi kurang bagus

Periksa berurutan sebelum menyimpulkan modelnya yang salah:

1. Apakah nama kelas dan jenisnya benar di `/api/status`?
   Kalau terbalik, isi `JENIS_KELAS` di `config.py`.
2. Apakah objek muncul saat batas keyakinan diturunkan?
3. Apakah mode "Objek kecil atau jauh" atau "Teliti" membantu?
4. Apakah fotonya mirip data training dalam jarak, sudut, dan cahaya?

Kalau tetap gagal, perbaikannya ada di dataset dan training, bukan di web.
Sampaikan itu apa adanya.

Arti kotak bergantung pada dataset modelnya. Pada HELMET-DATASET, kotak
membungkus pengendara beserta motornya. Pada dataset lain bisa hanya kepala
atau helm. Tanyakan ke pengguna dataset mana yang dipakai kalau berpengaruh.

## Keterbatasan yang sudah diketahui

- Hitungan video adalah jumlah per momen, bukan jumlah orang unik,
  karena tidak ada pelacakan objek.
- Video diambil paling rapat empat momen per detik dan paling banyak
  sekitar 240 momen.
- Format video bergantung pada browser. MP4 (H.264) paling aman.
- Kamera hanya berjalan lewat `localhost` atau HTTPS.

## Pemeriksaan setelah mengubah kode

- [ ] `venv\Scripts\python -m py_compile app.py detektor.py config.py`
- [ ] Halaman terbuka tanpa error di Console browser
- [ ] Foto berwarna normal dan kotaknya pas pada objek
- [ ] Slider mengubah jumlah tanpa menunggu server
- [ ] Tab Video dan Kamera masih berjalan, dan tombol Berhenti berfungsi
- [ ] File yang bukan gambar menghasilkan pesan yang jelas
- [ ] Tampilan tetap rapi di lebar layar HP

Laporkan pemeriksaan yang benar-benar dijalankan, dan sebutkan yang tidak.

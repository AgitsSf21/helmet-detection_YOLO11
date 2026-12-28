# Panduan Membaca Kode Deteksi Helm

Panduan ini menjelaskan tugas tiap file dan library, serta cara YOLO membaca
gambar sampai muncul kotak di layar.

Nomor baris bisa bergeser kalau kodenya diubah. Kalau tidak cocok, cari nama
fungsinya dengan Ctrl+F.

**Isi**

1. [Gambaran umum](#1-gambaran-umum)
2. [Tugas tiap file](#2-tugas-tiap-file)
3. [Fungsi tiap library](#3-fungsi-tiap-library)
4. [Cara YOLO membaca gambar](#4-cara-yolo-membaca-gambar)
5. [Dari hasil YOLO ke kotak di layar](#5-dari-hasil-yolo-ke-kotak-di-layar)
6. [Mode deteksi](#6-mode-deteksi)
7. [Mengganti model](#7-mengganti-model)
8. [Istilah penting](#8-istilah-penting)
9. [Pertanyaan yang mungkin muncul](#9-pertanyaan-yang-mungkin-muncul)
10. [Cari cepat: fitur ini kodenya di mana?](#10-cari-cepat-fitur-ini-kodenya-di-mana)

---

## 1. Gambaran umum

```
BROWSER (front end)                     SERVER (back end)

1. Pengguna memilih foto
2. app.js mengirim foto  ───────────>   3. app.py menerima foto
                                        4. detektor.py membaca foto
                                        5. YOLO11 mencari helm
7. app.js menyaring kotak  <─────────   6. app.py mengirim hasil (JSON)
8. app.js menggambar kotak
```

Video dan kamera memakai alur yang sama. Keduanya dikirim sebagai gambar satu
per satu, bukan sebagai file video utuh.

### Dari membuka web sampai kotak tampil

**Tahap A: halaman dibuka**

| No | Yang terjadi | Lokasi |
|---|---|---|
| 1 | `python app.py` menyalakan server Flask | [app.py:78](../app.py#L78) |
| 2 | Browser membuka `localhost:5000`, Flask mengirim `index.html` | [app.py:17-19](../app.py#L17-L19) |
| 3 | `index.html` memanggil `style.css` dan `app.js` | [index.html:8](../templates/index.html#L8) dan [106](../templates/index.html#L106) |
| 4 | `app.js` menanyakan apakah model siap, lalu server memuat YOLO | [app.js:710](../static/app.js#L710), [detektor.py:86](../detektor.py#L86) |

**Tahap B: foto dikirim**

| No | Yang terjadi | Lokasi |
|---|---|---|
| 5 | Pengguna memilih foto, `app.js` menangkapnya | [app.js:640](../static/app.js#L640) |
| 6 | Foto langsung tampil, tetapi belum ada kotaknya | [app.js:336](../static/app.js#L336) `tambahFoto` |
| 7 | Foto, mode, dan nama model dikirim ke server | [app.js:148](../static/app.js#L148) `fetch` |

**Tahap C: server mendeteksi**

| No | Yang terjadi | Lokasi |
|---|---|---|
| 8 | Flask menerima dan mengecek kiriman | [app.py:42](../app.py#L42) `deteksi` |
| 9 | Foto dijadikan angka, urutan warnanya ditukar ke BGR | [detektor.py:150-153](../detektor.py#L150-L153) |
| 10 | YOLO mencari helm | [detektor.py:164](../detektor.py#L164) `predict` |
| 11 | Hasilnya dikirim balik sebagai JSON | [app.py:63](../app.py#L63) `jsonify` |

**Tahap D: hasil ditampilkan**

| No | Yang terjadi | Lokasi |
|---|---|---|
| 12 | `app.js` menerima hasil | [app.js:320](../static/app.js#L320) `prosesFoto` |
| 13 | Kotak disaring sesuai slider | [app.js:69](../static/app.js#L69) `saring` |
| 14 | Foto dan kotak digambar di `<canvas>` | [app.js:159](../static/app.js#L159) `lukis` |

Server hanya mengirim **posisi kotak dan skor**, bukan foto yang sudah digambari.
Fotonya sudah ada di browser sejak tahap B.

---

## 2. Tugas tiap file

| File | Bagian | Tugas |
|---|---|---|
| [app.py](../app.py) | Back end | Menerima permintaan dari browser dan mengirim jawaban |
| [detektor.py](../detektor.py) | Back end | Membaca gambar dan menjalankan YOLO |
| [config.py](../config.py) | Back end | Pengaturan: daftar model, IoU, mode, port |
| [templates/index.html](../templates/index.html) | Front end | Kerangka halaman: tombol, slider, tab |
| [static/style.css](../static/style.css) | Front end | Warna dan tata letak |
| [static/app.js](../static/app.js) | Front end | Mengirim gambar, menyaring, dan menggambar kotak |
| `model/*.pt` | Model | Hasil training dari Google Colab |

Front end dan back end terhubung lewat alamat yang sama:

```js
// app.js: mengirim
fetch("/api/deteksi", { method: "POST", body: data })
```

```python
# app.py: menerima
@app.post("/api/deteksi")
```

JavaScript tidak membaca isi file Python. `fetch` hanya mengirim ke sebuah
alamat, lalu Flask mencari fungsi yang terdaftar untuk alamat itu. Yang harus
sama adalah **alamat** dan **metodenya** (POST), bukan nama fungsinya.

### Arti `data.append`

[app.js:139-143](../static/app.js#L139-L143), fungsi `deteksi`

`FormData` ibarat amplop kosong, dan `data.append(nama, isi)` memasukkan satu
barang berlabel ke dalamnya. Amplop itu lalu dikirim dengan `fetch`.

| Di `app.js` | Isinya | Diambil di `app.py` dengan |
|---|---|---|
| `data.append("gambar", berkas, "gambar.jpg")` | Fotonya, diberi nama file `gambar.jpg` | `request.files.get("gambar")` |
| `data.append("mode", mode())` | Mode yang dipilih, misalnya `kecil` | `request.form.get("mode", "standar")` |
| `data.append("model", el("model").value)` | Nama file model | `request.form.get("model", MODEL_UTAMA)` |

Label di kedua sisi harus sama. File diambil dengan `request.files`, sedangkan
teks biasa dengan `request.form`.

### Penghubung antar file

| Dari | Ke | Penghubung |
|---|---|---|
| `index.html` | `style.css` | `class` atau `id` |
| `index.html` | `app.js` | `id` |
| `app.js` | `app.py` | Alamat `/api/deteksi` dan `/api/status` |
| `app.py` | `detektor.py` | `from detektor import Detektor` |
| `app.py`, `detektor.py` | `config.py` | `import config` |

### Siapa memanggil siapa

Hanya ada **satu class**, yaitu `Detektor` di [detektor.py:49](../detektor.py#L49). Yang lain
adalah fungsi biasa.

```
app.js       tambahFoto → prosesFoto → deteksi
                                          │  fetch("/api/deteksi")
app.py                                 deteksi
                                          │  detektor[nama].deteksi(...)
detektor.py                    Detektor.deteksi → baca_gambar → model.predict
                                          │  return hasil
app.js       prosesFoto → perbarui → saring → lukis
```

| No | Pemanggil | Yang dipanggil | Lokasi |
|---|---|---|---|
| 1 | `tambahFoto` | `prosesFoto` | [app.js:353](../static/app.js#L353) |
| 2 | `prosesFoto` | `deteksi` (app.js) | [app.js:320](../static/app.js#L320) |
| 3 | `deteksi` (app.js) | `deteksi` (app.py), lewat `fetch` | [app.js:148](../static/app.js#L148) |
| 4 | `deteksi` (app.py) | `siapkan`, memuat model kalau belum | [app.py:59](../app.py#L59) |
| 5 | `deteksi` (app.py) | `Detektor.deteksi` | [app.py:63](../app.py#L63) |
| 6 | `Detektor.deteksi` | `baca_gambar` | [detektor.py:150](../detektor.py#L150) |
| 7 | `Detektor.deteksi` | `self.model.predict` (YOLO) | [detektor.py:165](../detektor.py#L165) |
| 8 | `prosesFoto` | `perbarui`, setelah hasil diterima | [app.js:330](../static/app.js#L330) |
| 9 | `perbarui` | `saring` | [app.js:241](../static/app.js#L241) |
| 10 | `perbarui` | `lukis` | [app.js:244](../static/app.js#L244) |

**Class dan objek.** Class adalah cetakan, objek adalah hasil cetakannya. Di
[app.py:13](../app.py#L13), class `Detektor` dipakai untuk membuat satu
objek bagi setiap model di `config.py`. `self` di dalam class berarti "objek ini
sendiri", jadi `self.model` adalah model milik objek itu.

### Dari mana `berkas` berasal

`berkas` bukan class, melainkan **variabel** yang berisi file foto. Isinya
diteruskan dari satu fungsi ke fungsi berikutnya:

| No | Yang terjadi | Lokasi |
|---|---|---|
| 1 | Tombol pilih file di halaman | [index.html:69](../templates/index.html#L69) |
| 2 | Foto yang dipilih disimpan sebagai `f.berkas` | [app.js:342](../static/app.js#L342) |
| 3 | Dikirim dengan label `"gambar"` | [app.js:140](../static/app.js#L140) |
| 4 | Diterima dan disimpan ke variabel `berkas` | [app.py:43](../app.py#L43) |
| 5 | Isinya (`berkas.stream`) diberikan ke `Detektor` | [app.py:63](../app.py#L63) |
| 6 | Diterima sebagai parameter `berkas` | [detektor.py:149](../detektor.py#L149) |
| 7 | Dibuka menjadi gambar | [detektor.py:43](../detektor.py#L43) |

### Tiga fungsi bernama `deteksi`

| Lokasi | Tugas |
|---|---|
| [app.js:138](../static/app.js#L138) | Front end: mengirim gambar ke server |
| [app.py:42](../app.py#L42) | Back end: menerima gambar dan mengecek isinya |
| [detektor.py:149](../detektor.py#L149) | Back end: **menjalankan YOLO** |

Urutannya: `app.js` → `app.py` → `detektor.py` → `app.py` → `app.js`.

### Yang dicek `app.py` sebelum mendeteksi

[app.py:49-60](../app.py#L49-L60), fungsi `deteksi`

| Pemeriksaan | Kalau gagal |
|---|---|
| Ada gambar yang dikirim? | Kode 400, "Tidak ada gambar yang dikirim." |
| Mode dikenal? | Kode 400, "Mode tidak dikenal." |
| Model terdaftar di `config.py`? | Kode 400, "Model tidak dikenal." |
| File model bisa dimuat? | Kode 503, beserta penyebabnya |

---

## 3. Fungsi tiap library

Diurutkan sesuai perjalanan sebuah foto.

| No | Library | Fungsi | Lokasi |
|---|---|---|---|
| 1 | Flask | Menerima foto dari browser | [app.py:41](../app.py#L41) |
| 2 | Pillow | Membuka foto dan membetulkan arah putarnya | [detektor.py:43](../detektor.py#L43) |
| 3 | NumPy | Mengubah foto menjadi matriks angka | [detektor.py:44](../detektor.py#L44) |
| 4 | OpenCV | Mengubah urutan warna RGB ke BGR | [detektor.py:153](../detektor.py#L153) |
| 5 | Ultralytics | Memuat dan menjalankan YOLO11 | [detektor.py:86](../detektor.py#L86) dan [164](../detektor.py#L164) |
| 6 | PyTorch | Mesin hitung di dalam Ultralytics | Dipanggil langsung hanya untuk mengecek GPU, [detektor.py:134](../detektor.py#L134) |
| 7 | Flask | Mengirim hasil sebagai JSON | [app.py:63](../app.py#L63) |

PyTorch tidak tertulis di `requirements.txt` karena ikut terpasang bersama
Ultralytics.

**Bawaan Python, tidak perlu dipasang**

| Library | Fungsi |
|---|---|
| `threading`, `concurrent.futures` | Membuat deteksi berjalan bergantian supaya memori tidak bocor |
| `time` | Menghitung lama deteksi |
| `re` | Merapikan nama kelas, misalnya `no_helmet` menjadi `nohelmet` |
| `pathlib` | Mengatur lokasi file |
| `webbrowser` | Membuka browser otomatis |

---

## 4. Cara YOLO membaca gambar

Angka di bagian ini diambil dari satu foto sungguhan,
`foto_uji/03_helm_ojek_salatiga_2022.jpg`, dengan model v6 dan mode Standar.

### Langkah 1: foto menjadi angka

[detektor.py:43-44](../detektor.py#L43-L44), fungsi `baca_gambar`

```python
gambar = ImageOps.exif_transpose(Image.open(berkas))
return np.array(gambar.convert("RGB"))
```

Hasilnya matriks berukuran **1707 × 1280 × 3**: tinggi, lebar, dan 3 warna.
Tiap angka bernilai 0 (gelap) sampai 255 (terang).

Contoh satu piksel: `[119, 104, 111]`, artinya merah 119, hijau 104, biru 111.

### Langkah 2: urutan warna ditukar

[detektor.py:153](../detektor.py#L153), fungsi `deteksi`

```python
bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
```

Piksel tadi menjadi `[111, 104, 119]`. Warnanya tetap sama, hanya urutannya
yang berubah.

Ini perlu karena Pillow menghasilkan RGB, sedangkan Ultralytics menganggap
matriks yang diterimanya berurutan BGR. Tanpa baris ini, merah dan biru
tertukar.

### Langkah 3: YOLO dijalankan

[detektor.py:164-173](../detektor.py#L164-L173), fungsi `deteksi`

```python
hasil = PEKERJA.submit(
    self.model.predict,              # jalankan YOLO
    bgr,                             # gambarnya
    conf=config.SKOR_TERENDAH,       # buang skor di bawah 0,05
    iou=config.IOU_TERTINGGI,        # batas tumpang tindih 0,9
    max_det=1000,                    # paling banyak 1000 kotak
    agnostic_nms=True,               # kotak beda kelas ikut dibandingkan
    verbose=False,                   # tidak mencetak ke terminal
    **config.MODE[mode]              # ukuran gambar sesuai mode
).result()[0]
```

**Di sinilah gambar dibaca oleh YOLO.** Langkah 4 sampai 6 terjadi di dalam
`predict`, jadi tidak terlihat di kode kita.

### Langkah 4: gambar disiapkan (otomatis oleh Ultralytics)

1. **Ukuran diperkecil** dari 1707 × 1280 menjadi 640 × 480. Perbandingan sisinya
   dijaga supaya helm tidak menjadi gepeng. Kalau perlu, tepinya ditambah
   bidang abu-abu. Proses ini disebut *letterbox*.
2. **Warna dikembalikan ke RGB**, karena model dilatih dengan RGB.
3. **Nilai 0–255 diubah menjadi 0–1.** Ini disebut *normalisasi*.

Hasilnya *tensor* berukuran **1 × 3 × 640 × 480**: 1 gambar, 3 warna, tinggi 640,
lebar 480.

**Kenapa ukurannya harus diubah?**

- **Sama dengan saat training.** Model dilatih dengan gambar ukuran 640, jadi
  paling cocok membaca helm pada ukuran yang mirip.
- **Lebih cepat.** Makin sedikit piksel, makin sedikit yang dihitung.
- **Seragam.** Ukuran foto dari HP, kamera, dan video berbeda-beda.

Ukuran tujuannya ditentukan oleh mode deteksi lewat `imgsz`:

| | Foto asli | Standar | Kecil/jauh |
|---|---|---|---|
| Ukuran (tinggi × lebar) | 1707 × 1280 | 640 × 480 | 1280 × 960 |
| Lebar helm biru di belakang | 92 piksel | 35 piksel | 69 piksel |

Makin banyak piksel pada helm, makin banyak detail yang bisa dibaca model. Karena
itu Kecil/jauh membantu untuk objek kecil, tetapi lebih lambat.

Resize tidak mengubah foto asli. Kotak hasilnya tetap digambar di atas foto
ukuran penuh.

### Langkah 5: warna dan bentuk dikenali

Tensor dilewatkan ke 24 lapisan YOLO11s, bernomor 0 sampai 23:

| Bagian | Lapisan | Tugas |
|---|---|---|
| **Backbone** | 0–10 | Mengambil ciri gambar |
| **Neck** | 11–22 | Menggabungkan ciri dari objek kecil, sedang, dan besar |
| **Head** | 23 | Menebak posisi kotak dan kelas |

Secara umum, lapisan awal menangkap tepi, garis, dan perubahan warna. Lapisan
yang lebih dalam menggabungkannya menjadi pola yang lebih utuh, misalnya kepala
yang memakai helm.

Tidak ada aturan "helm itu bulat" yang ditulis manual. Polanya dipelajari saat
training dan disimpan sebagai sekitar **9,4 juta angka** (bobot) di file `.pt`.

### Langkah 6: YOLO mengeluarkan tebakan

Gambar dibagi menjadi tiga petak, dari yang rapat sampai yang renggang:

| Petak | Jumlah tebakan | Terutama untuk |
|---|---|---|
| 80 × 60 | 4.800 | Objek kecil |
| 40 × 30 | 1.200 | Objek sedang |
| 20 × 15 | 300 | Objek besar |
| **Total** | **6.300** | |

Setiap tebakan berisi 6 angka: 4 untuk posisi kotak, 1 skor `helmet`, dan 1 skor
`nohelmet`.

Tebakan dengan skor di bawah 0,05 dan kotak yang hampir sama persis dibuang. Dari
**6.300 tebakan tersisa 4 kotak**.

---

## 5. Dari hasil YOLO ke kotak di layar

### Langkah 7: hasil dirapikan

[detektor.py:181-190](../detektor.py#L181-L190), fungsi `deteksi`

```python
objek.append({
    "nama": nama[i],                        # helmet atau nohelmet
    "jenis": jenis.get(i, "lain"),          # helm atau tanpa_helm
    "skor": round(float(kotak.conf), 4),    # keyakinan 0 sampai 1
    "kotak": [x1, y1, x2 - x1, y2 - y1],    # x kiri, y atas, lebar, tinggi
})
```

Posisi kotak ditulis 0 sampai 1. Misalnya x = 0,5 berarti tepat di tengah lebar
gambar. Dengan begitu kotaknya tetap pas di ukuran layar apa pun.

### Langkah 8: hasil dikirim

[app.py:63](../app.py#L63), dengan `jsonify`. Bentuknya kira-kira begini
(angka hanya contoh):

```json
{
  "lebar": 1280,
  "tinggi": 1707,
  "ms": 150,
  "objek": [
    {"nama": "helmet", "jenis": "helm", "skor": 0.87, "kotak": [0.62, 0.30, 0.11, 0.10]}
  ]
}
```

### Langkah 9: kotak disaring di browser

[app.js:69](../static/app.js#L69), fungsi `saring`

```js
if (o.skor < batas()) continue;
if (lolos.every((l) => iou(l, o) <= batasIou())) lolos.push(o);
```

- Baris pertama membuang kotak yang skornya di bawah slider
  **Confidence Threshold (Batas Keyakinan)**.
- Baris kedua membuang kotak yang terlalu bertumpuk, sesuai slider
  **IoU Threshold (Batas Tumpang Tindih)**.

Dengan pengaturan awal (25% dan 60%), 4 kotak tadi menjadi **3 helm**.

Karena penyaringan ada di browser, menggeser slider tidak menjalankan YOLO lagi.

### Langkah 10: kotak digambar

[app.js:159](../static/app.js#L159), fungsi `lukis`

```js
c.drawImage(gambar, 0, 0, lebar, tinggi);            // gambar fotonya
c.strokeRect(kx, ky, w * lebar, h * tinggi);         // gambar kotaknya
c.fillText(teks, tx + huruf * 0.4, ty + tt / 2);     // tulis label dan skor
```

### Ringkasan angkanya

```
Foto 1707 × 1280 × 3
  → tensor 1 × 3 × 640 × 480
  → 6.300 tebakan
  → 4 kotak dari server
  → 3 helm di layar
```

---

## 6. Mode deteksi

Mode menentukan **cara gambar diperiksa**. Modelnya tetap sama.

Secara sederhana, seperti orang yang memeriksa foto:

- **Standar**: melihat sekilas. Cepat.
- **Kecil/jauh**: melihat dengan kaca pembesar. Helm kecil lebih jelas, tetapi lama.
- **Teliti**: melihat tiga kali, lalu menggabungkan hasilnya.

| Mode | Pengaturan | Cocok untuk |
|---|---|---|
| Standar | `imgsz` 640 | Pengendara dekat, video, kamera |
| Kecil/jauh | `imgsz` 1280 | Jalan ramai, pengendara jauh. Sekitar 4 kali lebih lambat |
| Teliti | `imgsz` 640, `augment` | Foto yang sulit. Foto diperiksa 3 kali. Sekitar 2 kali lebih lambat |

`imgsz` adalah ukuran gambar yang masuk ke model. Mode yang lebih berat tidak
selalu lebih benar. Untuk foto dekat, Standar kadang justru lebih baik karena
ukurannya sama dengan saat training.

### Yang terjadi di sistem

Contoh foto ojek Salatiga (1707 × 1280) dengan model versi 6:

| | Standar | Kecil/jauh | Teliti |
|---|---|---|---|
| Ukuran yang dibaca | 640 × 480 | 1280 × 960 | 640 × 480, 544 × 416, 448 × 352 |
| Berapa kali dibaca | 1 | 1 | 3 |
| Jumlah tebakan awal | 6.300 | 25.200 | 11.411 |
| Kotak yang dikirim ke browser | 4 | 12 | 11 |

Kotak yang dikirim masih mencakup skor rendah (mulai 0,05), lalu disaring slider
di browser. Jadi kotak lebih banyak belum tentu lebih benar.

### Arti `augment`

`augment=True` berarti citra yang sama dibaca **3 kali** dengan variasi, lalu
semua hasilnya digabung:

| Pembacaan | Ukuran | Dibalik kiri-kanan? |
|---|---|---|
| 1 | 100% | Tidak |
| 2 | 83% | Ya |
| 3 | 67% | Tidak |

Posisi kotak dari pembacaan 2 dan 3 dikembalikan ke posisi semula, lalu kotak
gandanya dibuang dengan NMS. Istilah resminya *Test Time Augmentation* (TTA).
Kalau `augment=False`, citra hanya dibaca satu kali.

Ini berbeda dari augmentasi saat training. Augmentasi training memperbanyak
variasi foto supaya model **belajar** lebih baik. TTA tidak mengubah model, hanya
membaca citra beberapa kali saat **deteksi**.

### Alur mode dari front end ke back end

| No | Bagian | Lokasi | Kode |
|---|---|---|---|
| 1 | Front end: tombol pilihan | [index.html:99-101](../templates/index.html#L99-L101) | `<input type="radio" name="mode" value="kecil">` |
| 2 | Front end: dikirim | [app.js:142](../static/app.js#L142) | `data.append("mode", mode())` |
| 3 | Back end: diterima | [app.py:46](../app.py#L46) | `request.form.get("mode", "standar")` |
| 4 | Back end: arti tiap mode | [config.py:40-44](../config.py#L40-L44) | `"kecil": {"imgsz": 1280, "augment": False}` |
| 5 | Back end: dipakai YOLO | [detektor.py:172](../detektor.py#L172) | `**config.MODE[mode]` |

Di kode, tiap langkah ini diberi komentar `LANGKAH 1` sampai `LANGKAH 6`. Cari dengan
Ctrl+Shift+F, ketik `LANGKAH`.

Contoh: kalau pengguna memilih Kecil/jauh, kode nomor 5 sama artinya dengan
`imgsz=1280, augment=False`.

Kata di `value="kecil"` harus sama dengan `"kecil"` di `config.py`.

---

## 7. Mengganti model

1. Beri nama `yolo11s_v` ditambah versi dataset, misalnya `yolo11s_v7.pt`, lalu
   paste ke folder `model/`.
2. Tambahkan satu baris paling atas di `MODEL`, [config.py](../config.py):

   ```python
   MODEL = {
       "nama_file.pt": "Keterangan yang muncul di web",
   ```

   Nama file harus **sama persis** dengan yang ada di folder `model/`.
3. Tekan Ctrl+C di terminal server lama, lalu jalankan lagi:

   ```
   venv\Scripts\python app.py
   ```

4. Tekan Ctrl+F5 di browser.

**Kalau model tidak muncul di pilihan**

| Penyebab | Cara mengatasi |
|---|---|
| Nama di `config.py` tidak sama persis dengan nama filenya | Samakan, termasuk `.pt` |
| Server belum dijalankan ulang | Ctrl+C, lalu jalankan `app.py` lagi |
| Server lama masih menyala, jadi ada dua server | Lihat langkah di bawah |
| `SyntaxError` di terminal | Ada tanda kutip atau koma yang kurang di `config.py` |

Mengecek apakah ada dua server:

```
netstat -ano | findstr :5000 | findstr LISTENING
```

Normalnya hanya satu baris. Kalau lebih, matikan semuanya memakai angka di ujung
kanan barisnya, lalu jalankan `app.py` sekali saja:

```
taskkill /F /PID angkanya
```

**Mengecek isi file model**, supaya tidak tertukar versi:

```
venv\Scripts\python -c "from ultralytics import YOLO; print(YOLO('model/nama_file.pt').ckpt['train_args']['name'])"
```

### Bagaimana model baru dilatih

Aplikasi web **tidak melatih model**, hanya memakainya. Training dilakukan di
Google Colab dengan
[YOLO11s_deteksi_helm.ipynb](../training/YOLO11s_deteksi_helm.ipynb), memakai
dataset berlabel dari Roboflow.

| Data (versi 6) | Jumlah gambar | Fungsi |
|---|---|---|
| Train | 4.998 | Dipelajari model |
| Valid | 1.330 | Mengecek model selama training |
| Test | 340 | Ujian akhir |

Yang diulang di setiap *epoch*:

1. Model menebak kotak pada foto train.
2. Tebakannya dibandingkan dengan label buatan manusia.
3. Bobotnya diperbaiki sedikit supaya kesalahannya berkurang.
4. Model dicek dengan foto valid. Bobot terbaik disimpan sebagai `best.pt`.

**Folder `foto_uji/` tidak dipakai untuk training.** Isinya hanya 8 foto tanpa
label, untuk mencoba model yang sudah jadi. Kalau ikut dilatih, foto itu tidak
bisa lagi dipakai menguji secara adil, karena model sudah pernah melihatnya.

Untuk melatih dengan foto baru:

1. Unggah foto ke Roboflow, lalu beri kotak `helmet` atau `nohelmet` di setiap
   kepala.
2. Bagi ke train, valid, dan test, lalu buat versi dataset baru, misalnya 7.
3. Di notebook, ubah `VERSI = 6` menjadi `VERSI = 7`, lalu jalankan semua sel.
4. Pasang `best.pt` hasilnya dengan langkah di awal bagian ini.

---

## 8. Istilah penting

| Istilah | Arti |
|---|---|
| **Bounding box** | Kotak yang menandai posisi objek |
| **Skor keyakinan** (*confidence score*) | Seberapa yakin model terhadap satu tebakan, 0 sampai 1. Bukan akurasi model |
| **IoU** | Luas irisan dua kotak dibagi luas gabungannya. 0 = tidak bersentuhan, 1 = sama persis |
| **NMS** | Membuang kotak ganda dan menyisakan yang skornya tertinggi |
| **CNN** | Jaringan saraf yang mengenali gambar lewat lapisan konvolusi |
| **Konvolusi** | Menggeser filter kecil di atas gambar untuk menemukan pola |
| **Tensor** | Matriks yang bisa punya banyak dimensi |
| **Bobot** | Angka hasil training yang disimpan di file `.pt` |
| **Epoch** | Satu putaran belajar melewati semua foto training |
| **mAP50** | Ukuran ketepatan deteksi. Kotak dianggap benar kalau IoU-nya minimal 0,5 |

---

## 9. Pertanyaan yang mungkin muncul

**Di mana gambar dibaca oleh YOLO?**
Di `self.model.predict`, [detektor.py:164-173](../detektor.py#L164-L173).

**Bagaimana YOLO tahu itu helm?**
Dari pola warna dan bentuk yang dipelajari saat training pada foto berlabel
`helmet` dan `nohelmet`.

**Bagian mana yang termasuk pengolahan citra?**
Membaca citra menjadi matriks, konversi ruang warna, mengubah ukuran, normalisasi,
dan konvolusi di dalam CNN.

**Apa beda filter YOLO dengan filter biasa seperti Sobel?**
Sama-sama konvolusi. Isi filter Sobel ditentukan manusia, sedangkan isi filter
YOLO dipelajari dari data.

**Kenapa di `app.py` hanya ada kata `standar`?**
Itu nilai cadangan, [app.py:46](../app.py#L46). Kalau browser tidak mengirim
mode, dipakai `standar`. Daftar ketiga mode ada di [config.py:40](../config.py#L40),
dan `app.py` mengeceknya lewat `config.MODE` di [app.py:53](../app.py#L53).

**Apa arti `conf=config.SKOR_TERENDAH`?**
Batas skor terendah yang diterima dari YOLO, nilainya 0,05 atau 5%
([config.py:27](../config.py#L27)). Kotak di bawah itu langsung dibuang di server.
Sengaja dibuat rendah, karena penyaringan sebenarnya memakai slider Confidence
Threshold di browser. Kotak yang sudah dibuang server tidak bisa dimunculkan
lagi oleh slider.

**Resize itu fungsinya untuk apa, dan di mana kodenya?**
Menyesuaikan ukuran foto dengan ukuran yang dibaca model. Ukurannya diatur
`imgsz` di [config.py:40-44](../config.py#L40-L44), dan resize-nya dikerjakan
otomatis oleh Ultralytics di dalam `predict`. Penjelasannya ada di Langkah 4.

**Siapa yang me-resize, mode deteksi, Ultralytics, atau model?**
Ultralytics. Mode deteksi hanya menentukan ukurannya, Ultralytics yang mengubah
ukuran citranya, lalu model menerima citra yang sudah di-resize.

```
Mode deteksi (pilih ukuran) → Ultralytics (resize) → model YOLO11 (deteksi)
```

**Kenapa warna harus ditukar ke BGR?**
Karena Ultralytics menganggap matriks yang diterimanya berurutan BGR.

**Kenapa penyaringan kotak dilakukan di browser?**
Supaya hasilnya langsung berubah saat slider digeser, tanpa menunggu server.

**Kenapa masih ada yang salah deteksi?**
Hasil model bergantung pada foto training. Kondisi yang jarang ada di dataset,
misalnya helm dari samping, topi, atau kerudung, lebih mudah salah. Perbaikannya
dengan menambah foto seperti itu, lalu training ulang.

**Apakah hitungan di video adalah jumlah orang?**
Bukan. Itu jumlah per momen, karena aplikasi tidak melacak orang yang sama dari
satu gambar ke gambar berikutnya.

**Kalau `app.js` tidak ada, apa yang terjadi?**
Halaman tetap tampil, tetapi tombolnya tidak bereaksi. Hanya `app.js` yang
mengirim foto dan menerima hasilnya.

---

## 10. Cari cepat: fitur ini kodenya di mana?

| Fitur di halaman | Front end | Back end |
|---|---|---|
| **Deteksi helm** | [app.js:138](../static/app.js#L138) `deteksi` | [detektor.py:164](../detektor.py#L164) `predict` |
| **Mode deteksi** | [index.html:97-102](../templates/index.html#L97-L102), [app.js:668](../static/app.js#L668) | [config.py:40](../config.py#L40), [detektor.py:172](../detektor.py#L172) |
| **Pilihan model** | [app.js:95](../static/app.js#L95) `daftarModel` | [config.py:10](../config.py#L10), [app.py:33-37](../app.py#L33-L37) |
| **Status "Model siap"** | [app.js:105](../static/app.js#L105) `cekStatus` | [app.py:26](../app.py#L26), [detektor.py:128](../detektor.py#L128) |
| **Confidence Threshold (Batas Keyakinan)** | [app.js:645](../static/app.js#L645), [app.js:69](../static/app.js#L69) `saring` | Tidak ada, disaring di browser |
| **IoU Threshold (Batas Tumpang Tindih)** | [app.js:650](../static/app.js#L650), [app.js:57](../static/app.js#L57) `iou` | Hanya nilai awalnya, [config.py:30](../config.py#L30) |
| **Menggambar kotak** | [app.js:159](../static/app.js#L159) `lukis` | Tidak ada |
| **Jumlah helm dan tanpa helm** | [app.js:215](../static/app.js#L215) `tampilkanHitungan` | Tidak ada, dihitung di browser |
| **Daftar objek terdeteksi** (di bawah foto) | [index.html:63](../templates/index.html#L63), [app.js:256](../static/app.js#L256) `perbarui` | Tidak ada, datanya dari hasil deteksi |
| **Unggah foto** | [app.js:336](../static/app.js#L336) `tambahFoto` | [app.py:41](../app.py#L41) |
| **Hapus foto** | [app.js:356](../static/app.js#L356) `hapusFoto` | Tidak ada, foto tidak disimpan di server |
| **Video** | [app.js:436](../static/app.js#L436) `analisisVideo` | [app.py:41](../app.py#L41), satu gambar tiap kali |
| **Kamera** | [app.js:514](../static/app.js#L514) `nyalakanKamera` | [app.py:41](../app.py#L41), satu gambar tiap kali |
| **Menentukan helm atau tanpa helm dari nama kelas** | Tidak ada | [detektor.py:28](../detektor.py#L28) `tebak_jenis` |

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

### Penghubung antar file

| Dari | Ke | Penghubung |
|---|---|---|
| `index.html` | `style.css` | `class` atau `id` |
| `index.html` | `app.js` | `id` |
| `app.js` | `app.py` | Alamat `/api/deteksi` dan `/api/status` |
| `app.py` | `detektor.py` | `from detektor import Detektor` |
| `app.py`, `detektor.py` | `config.py` | `import config` |

### Tiga fungsi bernama `deteksi`

| Lokasi | Tugas |
|---|---|
| [app.js:137](../static/app.js#L137) | Front end: mengirim gambar ke server |
| [app.py:42](../app.py#L42) | Back end: menerima gambar dan mengecek isinya |
| [detektor.py:149](../detektor.py#L149) | Back end: **menjalankan YOLO** |

Urutannya: `app.js` → `app.py` → `detektor.py` → `app.py` → `app.js`.

### Yang dicek `app.py` sebelum mendeteksi

[app.py:47-57](../app.py#L47-L57), fungsi `deteksi`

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
| 5 | Ultralytics | Memuat dan menjalankan YOLO11 | [detektor.py:86](../detektor.py#L86) dan [162](../detektor.py#L162) |
| 6 | PyTorch | Mesin hitung di dalam Ultralytics | Dipanggil langsung hanya untuk mengecek GPU, [detektor.py:134](../detektor.py#L134) |
| 7 | Flask | Mengirim hasil sebagai JSON | [app.py:60](../app.py#L60) |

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

[detektor.py:162-171](../detektor.py#L162-L171), fungsi `deteksi`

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

[detektor.py:179-188](../detektor.py#L179-L188), fungsi `deteksi`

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

[app.py:60](../app.py#L60), dengan `jsonify`. Bentuknya kira-kira begini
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

[app.js:68](../static/app.js#L68), fungsi `saring`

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

[app.js:156](../static/app.js#L156), fungsi `lukis`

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
| 1 | Front end: tombol pilihan | [index.html:98-100](../templates/index.html#L98-L100) | `<input type="radio" name="mode" value="kecil">` |
| 2 | Front end: dikirim | [app.js:140](../static/app.js#L140) | `data.append("mode", mode())` |
| 3 | Back end: diterima | [app.py:44](../app.py#L44) | `request.form.get("mode", "standar")` |
| 4 | Back end: arti tiap mode | [config.py:37-41](../config.py#L37-L41) | `"kecil": {"imgsz": 1280, "augment": False}` |
| 5 | Back end: dipakai YOLO | [detektor.py:170](../detektor.py#L170) | `**config.MODE[mode]` |

Contoh: kalau pengguna memilih Kecil/jauh, baris 170 sama artinya dengan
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

---

## 8. Istilah penting

| Istilah | Arti |
|---|---|
| **Bounding box** | Kotak yang menandai posisi objek |
| **Skor keyakinan** | Seberapa yakin model terhadap tebakannya, 0 sampai 1 |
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
Di `self.model.predict`, [detektor.py:162-171](../detektor.py#L162-L171).

**Bagaimana YOLO tahu itu helm?**
Dari pola warna dan bentuk yang dipelajari saat training pada foto berlabel
`helmet` dan `nohelmet`.

**Bagian mana yang termasuk pengolahan citra?**
Membaca citra menjadi matriks, konversi ruang warna, mengubah ukuran, normalisasi,
dan konvolusi di dalam CNN.

**Apa beda filter YOLO dengan filter biasa seperti Sobel?**
Sama-sama konvolusi. Isi filter Sobel ditentukan manusia, sedangkan isi filter
YOLO dipelajari dari data.

**Resize itu fungsinya untuk apa, dan di mana kodenya?**
Menyesuaikan ukuran foto dengan ukuran yang dibaca model. Ukurannya diatur
`imgsz` di [config.py:37-41](../config.py#L37-L41), dan resize-nya dikerjakan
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
| **Deteksi helm** | [app.js:137](../static/app.js#L137) `deteksi` | [detektor.py:162](../detektor.py#L162) `predict` |
| **Mode deteksi** | [index.html:96-101](../templates/index.html#L96-L101), [app.js:664](../static/app.js#L664) | [config.py:37](../config.py#L37), [detektor.py:170](../detektor.py#L170) |
| **Pilihan model** | [app.js:94](../static/app.js#L94) `daftarModel` | [config.py:10](../config.py#L10), [app.py:33-37](../app.py#L33-L37) |
| **Status "Model siap"** | [app.js:104](../static/app.js#L104) `cekStatus` | [app.py:26](../app.py#L26), [detektor.py:128](../detektor.py#L128) |
| **Confidence Threshold (Batas Keyakinan)** | [app.js:642](../static/app.js#L642), [app.js:68](../static/app.js#L68) `saring` | Tidak ada, disaring di browser |
| **IoU Threshold (Batas Tumpang Tindih)** | [app.js:647](../static/app.js#L647), [app.js:57](../static/app.js#L57) `iou` | Hanya nilai awalnya, [config.py:30](../config.py#L30) |
| **Menggambar kotak** | [app.js:156](../static/app.js#L156) `lukis` | Tidak ada |
| **Jumlah helm dan tanpa helm** | [app.js:212](../static/app.js#L212) `tampilkanHitungan` | Tidak ada, dihitung di browser |
| **Daftar objek terdeteksi** (di bawah foto) | [index.html:63](../templates/index.html#L63), [app.js:253](../static/app.js#L253) `perbarui` | Tidak ada, datanya dari hasil deteksi |
| **Unggah foto** | [app.js:333](../static/app.js#L333) `tambahFoto` | [app.py:41](../app.py#L41) |
| **Hapus foto** | [app.js:353](../static/app.js#L353) `hapusFoto` | Tidak ada, foto tidak disimpan di server |
| **Video** | [app.js:433](../static/app.js#L433) `analisisVideo` | [app.py:41](../app.py#L41), satu gambar tiap kali |
| **Kamera** | [app.js:511](../static/app.js#L511) `nyalakanKamera` | [app.py:41](../app.py#L41), satu gambar tiap kali |
| **Menentukan helm atau tanpa helm dari nama kelas** | Tidak ada | [detektor.py:28](../detektor.py#L28) `tebak_jenis` |

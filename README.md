# Deteksi Helm Pengendara Sepeda Motor

Aplikasi web untuk mendeteksi pengendara yang memakai helm dan tanpa helm
pada foto, video, atau kamera. Dibuat dengan Python, Flask, dan YOLO11.

Project mata kuliah Pengolahan Citra Digital, Teknik Informatika,
Sekolah Tinggi Teknologi Wastukancana Purwakarta.

| Nama | NIM |
|---|---|
| Agits Syuhada Firdaus | 231351007 |
| Aria Permana Zidane | 231351027 |
| Andry Rizky Gunawan | 231351023 |

## Cara menjalankan

1. Pastikan `model/yolo11s_v6.pt` ada. File ini sudah ikut di repo.
2. Di Windows, klik dua kali `jalankan.bat`.
3. Buka http://localhost:5000 kalau browser tidak terbuka sendiri.

Saat pertama dijalankan, library diunduh dulu sehingga butuh internet.
Setelah itu aplikasi bisa dipakai tanpa internet.

Cara manual:

```
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

## Isi folder

| File | Fungsi |
|---|---|
| `app.py` | Server web dan API |
| `detektor.py` | Memuat model dan menjalankan deteksi |
| `config.py` | Pengaturan model, kelas, dan port |
| `model/` | Model hasil training, bawaannya `yolo11s_v6.pt` |
| `templates/`, `static/` | Tampilan halaman |

## Kalau kelasnya terbalik

Isi `JENIS_KELAS` di `config.py`, lalu jalankan ulang aplikasi:

```python
JENIS_KELAS = {0: "helm", 1: "tanpa_helm"}
```

## Dataset

Model bawaan, `yolo11s_v6.pt`, dilatih dengan dataset berikut:

| | |
|---|---|
| Nama | Helmet Detection and License Plate Recognition |
| Versi | 6 |
| Workspace | agitss-workspace (Roboflow) |
| Kelas | `helmet`, `nohelmet` |
| Lisensi | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Pembuat asli | FPT University |
| Sumber asli | [Roboflow Universe](https://universe.roboflow.com/fpt-university-9oa0t/helmet-detection-and-license-plate-recognition-zfenu) |
| Perubahan | Dipakai 2 kelas, ditambah 106 gambar yang dilabeli tim |
| Versi tim | [Roboflow](https://app.roboflow.com/agitss-workspace/helmet-detection-and-license-plate-recognition-zfenu-sgymt/6) (perlu login) |

Foto di `foto_uji/` berasal dari Wikimedia Commons. Pembuat dan lisensinya ada
di [foto_uji/SUMBER.txt](foto_uji/SUMBER.txt).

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

1. Tempel file bobot hasil training ke `model/best.pt`.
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
| `model/` | Tempat `best.pt` |
| `templates/`, `static/` | Tampilan halaman |

## Kalau kelasnya terbalik

Isi `JENIS_KELAS` di `config.py`, lalu jalankan ulang aplikasi:

```python
JENIS_KELAS = {0: "helm", 1: "tanpa_helm"}
```

## Dataset

Tulis nama, pembuat, link, dan lisensi dataset yang dipakai untuk training.

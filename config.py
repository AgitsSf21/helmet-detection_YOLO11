from pathlib import Path

FOLDER = Path(__file__).resolve().parent

# Tempat file bobot hasil training
FOLDER_MODEL = FOLDER / "model"

# Model yang bisa dipilih di halaman web: nama file dan keterangannya.
# Baris pertama dipakai saat halaman dibuka. File yang tidak ada dilewati.
MODEL = {
    "yolo6.pt": "Terbaru (dataset v6), kotak kepala/helm",
    "YOLO11s_(V5).pt": "Terbaru (dataset v5), kotak kepala/helm",
    "best_3333.pt": "Dataset v4, kotak kepala/helm",
    "terbaru11.pt": "Dataset v1, kotak kepala/helm",
    "best.pt": "Kotak semotor",
    "best_yolo11s_cadangan.pt": "Kotak kepala/helm",
}

# Biarkan kosong kalau nama kelas di best.pt sudah benar.
# Isi hanya kalau aplikasi salah mengenali kelas. Pilihan jenis:
# "helm", "tanpa_helm", atau "lain" (digambar tapi tidak dihitung).
# Berlaku untuk semua model di atas.
# Contoh: JENIS_KELAS = {0: "helm", 1: "tanpa_helm"}
JENIS_KELAS = {}

# Skor terendah yang dikirim ke halaman web.
# Penyaringan sebenarnya memakai slider di halaman.
SKOR_TERENDAH = 0.05

# Batas tumpang tindih kotak (NMS), nilai awal slider di halaman
IOU = 0.6

# Batas longgar di server dan nilai tertinggi slider.
# Penyaringan sebenarnya memakai slider di halaman.
IOU_TERTINGGI = 0.9

# Ukuran input tiap mode. 640 sama dengan ukuran saat training.
MODE = {
    "standar": {"imgsz": 640, "augment": False},
    "kecil": {"imgsz": 1280, "augment": False},
    "teliti": {"imgsz": 640, "augment": True},
}

ALAMAT = "127.0.0.1"
PORT = 5000

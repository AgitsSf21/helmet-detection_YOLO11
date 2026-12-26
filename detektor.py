import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np
from PIL import Image, ImageOps

import config

# Flask membuat thread baru tiap permintaan, dan PyTorch meninggalkan memori
# di setiap thread itu. Karena itu semua deteksi memakai satu thread tetap.
PEKERJA = ThreadPoolExecutor(max_workers=1)

TANPA_HELM = {
    "nohelmet", "nohelm", "withouthelmet", "withouthelm",
    "nothelmet", "nonhelmet", "tanpahelm", "tidakpakaihelm",
    "tidakmemakaihelm", "violation", "head", "ridernohelmet",
}

PAKAI_HELM = {
    "helmet", "helm", "withhelmet", "withhelm", "pakaihelm",
    "memakaihelm", "noviolation", "riderhelmet",
}


def tebak_jenis(nama):
    kunci = re.sub(r"[^a-z]", "", str(nama).lower())

    if kunci in TANPA_HELM:
        return "tanpa_helm"

    if kunci in PAKAI_HELM:
        return "helm"

    return "lain"


def baca_gambar(berkas):
    try:
        # Foto HP sering menyimpan arah putar di EXIF
        gambar = ImageOps.exif_transpose(Image.open(berkas))
        return np.array(gambar.convert("RGB"))
    except Exception as e:
        raise ValueError("File ini bukan gambar yang valid.") from e


class Detektor:
    def __init__(self, lokasi):
        self.lokasi = lokasi
        self.kunci = threading.Lock()
        self.model = None
        self.jejak = None
        self.jenis = {}
        self.peringatan = ""
        self.galat = ""

    def _jejak_file(self):
        try:
            info = self.lokasi.stat()
        except FileNotFoundError:
            return None

        return info.st_mtime_ns, info.st_size

    def siapkan(self):
        """Muat model, atau muat ulang kalau filenya diganti."""
        with self.kunci:
            jejak = self._jejak_file()

            if jejak is None:
                self.model = None
                self.jejak = None
                self.galat = f"{self.lokasi.name} belum ada di folder model."
                return False

            if jejak == self.jejak:
                return self.model is not None

            self.model = None

            try:
                from ultralytics import YOLO

                model = YOLO(str(self.lokasi))

                if model.task != "detect":
                    raise ValueError("bukan model deteksi objek")

                self._atur_kelas(model.names)
                self.model = model
                self.galat = ""
            except Exception as e:
                self.galat = f"{self.lokasi.name} tidak bisa dibuka: {e}"

            self.jejak = jejak
            return self.model is not None

    def _atur_kelas(self, nama):
        self.peringatan = ""
        self.jenis = {i: tebak_jenis(n) for i, n in nama.items()}

        if config.JENIS_KELAS:
            self.jenis.update(config.JENIS_KELAS)
            return

        dikenal = set(self.jenis.values())

        if {"helm", "tanpa_helm"} <= dikenal:
            return

        # Model lama sempat tersimpan dengan nama kelas "..."
        if len(nama) == 2 and not dikenal & {"helm", "tanpa_helm"}:
            self.jenis = {0: "helm", 1: "tanpa_helm"}
            self.peringatan = (
                f"Nama kelas di {self.lokasi.name} tidak dikenali. Kelas 0 dianggap "
                "memakai helm dan kelas 1 tanpa helm. Periksa hasilnya, "
                "lalu atur JENIS_KELAS di config.py kalau terbalik."
            )
            return

        self.peringatan = (
            f"Kelas helm atau tanpa helm tidak lengkap di {self.lokasi.name}. "
            "Atur JENIS_KELAS di config.py."
        )

    def status(self):
        siap = self.siapkan()

        if not siap:
            return {"siap": False, "pesan": self.galat}

        import torch

        ukuran = self.lokasi.stat().st_size / 1024 ** 2

        return {
            "siap": True,
            "peringatan": self.peringatan,
            "perangkat": "GPU" if torch.cuda.is_available() else "CPU",
            "ukuran_mb": round(ukuran, 1),
            "kelas": [
                {"nama": n, "jenis": self.jenis.get(i, "lain")}
                for i, n in self.model.names.items()
            ],
        }

    def deteksi(self, berkas, mode):
        rgb = baca_gambar(berkas)

        # Ultralytics membaca array sebagai BGR
        bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
        tinggi, lebar = bgr.shape[:2]

        with self.kunci:
            if self.model is None:
                raise RuntimeError("Model belum siap.")

            mulai = time.perf_counter()

            # LANGKAH 5: jalankan YOLO. config.MODE[mode] mengisi
            # imgsz dan augment sesuai mode yang dipilih.
            hasil = PEKERJA.submit(
                self.model.predict,
                bgr,
                conf=config.SKOR_TERENDAH,
                iou=config.IOU_TERTINGGI,
                max_det=1000,
                agnostic_nms=True,
                verbose=False,
                **config.MODE[mode]
            ).result()[0]

            waktu = (time.perf_counter() - mulai) * 1000
            nama = self.model.names
            jenis = self.jenis

        objek = []

        for kotak in hasil.boxes:
            i = int(kotak.cls)
            x1, y1, x2, y2 = kotak.xyxyn[0].tolist()

            objek.append({
                "nama": nama[i],
                "jenis": jenis.get(i, "lain"),
                "skor": round(float(kotak.conf), 4),
                "kotak": [x1, y1, x2 - x1, y2 - y1],
            })

        return {
            "lebar": lebar,
            "tinggi": tinggi,
            "ms": round(waktu),
            "objek": objek,
        }

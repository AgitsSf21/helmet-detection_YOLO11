import tempfile
import threading
from pathlib import Path

import cv2
import imageio_ffmpeg
import numpy as np
import onnxruntime as ort
import streamlit as st
from PIL import Image, ImageOps

FOLDER = Path(__file__).resolve().parent
MODEL = FOLDER / "yolo11s_v6.onnx"
FOTO_CONTOH = FOLDER.parent / "foto_uji"

UKURAN = 640          # sama dengan ukuran saat training
DETIK_VIDEO = 10      # video yang diproses paling lama 10 detik
FPS_VIDEO = 5         # jumlah frame yang diproses tiap detik

# Urutan kelas dari training: 0 = helmet, 1 = nohelmet
NAMA = {0: "Helm", 1: "Tanpa helm"}
WARNA = {0: (8, 118, 74), 1: (201, 42, 30)}

GITHUB = "https://github.com/AgitsSf21/helmet-detection_YOLO11"


# Model cukup dimuat sekali untuk semua pengunjung
@st.cache_resource(show_spinner="Memuat model...")
def muat_model():
    atur = ort.SessionOptions()
    atur.intra_op_num_threads = 2
    model = ort.InferenceSession(str(MODEL), atur, providers=["CPUExecutionProvider"])
    return model, threading.Lock()


# Jalankan YOLO pada satu gambar RGB
def deteksi(rgb):
    tinggi, lebar = rgb.shape[:2]
    skala = UKURAN / max(tinggi, lebar)
    w, h = round(lebar * skala), round(tinggi * skala)
    kiri, atas = (UKURAN - w) // 2, (UKURAN - h) // 2

    # Gambar diperkecil, sisanya diisi abu-abu supaya jadi 640x640
    kanvas = np.full((UKURAN, UKURAN, 3), 114, np.uint8)
    kanvas[atas:atas + h, kiri:kiri + w] = cv2.resize(rgb, (w, h))
    masuk = kanvas.transpose(2, 0, 1)[None].astype(np.float32) / 255

    model, kunci = muat_model()
    with kunci:
        hasil = model.run(None, {"images": masuk})[0][0]

    objek = []
    for x1, y1, x2, y2, skor, kelas in hasil:
        if skor <= 0:
            continue
        # Kembalikan posisi kotak ke ukuran gambar asli
        x1, x2 = np.clip([(x1 - kiri) / skala, (x2 - kiri) / skala], 0, lebar)
        y1, y2 = np.clip([(y1 - atas) / skala, (y2 - atas) / skala], 0, tinggi)
        objek.append((int(kelas), float(skor), int(x1), int(y1), int(x2), int(y2)))
    return objek


def gambar_kotak(rgb, objek):
    rgb = rgb.copy()
    tebal = max(2, round(max(rgb.shape[:2]) / 450))
    huruf = max(0.45, max(rgb.shape[:2]) / 1700)

    for kelas, skor, x1, y1, x2, y2 in objek:
        teks = f"{NAMA[kelas]} {skor:.0%}"
        (w, h), _ = cv2.getTextSize(teks, cv2.FONT_HERSHEY_SIMPLEX, huruf, tebal // 2 + 1)
        x = max(0, min(x1, rgb.shape[1] - w - 8))
        y = max(h + 10, y1)

        cv2.rectangle(rgb, (x1, y1), (x2, y2), WARNA[kelas], tebal)
        cv2.rectangle(rgb, (x, y - h - 10), (x + w + 8, y), WARNA[kelas], -1)
        cv2.putText(rgb, teks, (x + 4, y - 5), cv2.FONT_HERSHEY_SIMPLEX, huruf,
                    (255, 255, 255), tebal // 2 + 1, cv2.LINE_AA)
    return rgb


def saring(objek, batas):
    return [o for o in objek if o[1] >= batas]


def hitung(objek):
    return sum(o[0] == 0 for o in objek), sum(o[0] == 1 for o in objek)


def baca_foto(berkas):
    try:
        # Foto HP sering menyimpan arah putar di EXIF
        foto = ImageOps.exif_transpose(Image.open(berkas)).convert("RGB")
    except Exception:
        st.error("File ini bukan gambar yang valid.")
        st.stop()
    foto.thumbnail((1920, 1920))
    return np.array(foto)


def tampilkan_foto(berkas, batas, tab):
    rgb = baca_foto(berkas)
    with st.spinner("Mendeteksi..."):
        objek = saring(deteksi(rgb), batas)

    helm, tanpa = hitung(objek)
    a, b = st.columns(2)
    a.metric("Memakai helm", helm)
    b.metric("Tanpa helm", tanpa)

    hasil = gambar_kotak(rgb, objek)
    st.image(hasil, width="stretch")

    if not objek:
        st.info("Tidak ada yang terdeteksi. Coba turunkan batas keyakinan.")

    _, png = cv2.imencode(".jpg", cv2.cvtColor(hasil, cv2.COLOR_RGB2BGR))
    st.download_button("Unduh hasil", png.tobytes(), "hasil_deteksi.jpg", "image/jpeg",
                       key=f"unduh_{tab}")


def proses_video(isi, batas):
    with tempfile.TemporaryDirectory() as folder:
        asal, tujuan = f"{folder}/asal.mp4", f"{folder}/hasil.mp4"
        Path(asal).write_bytes(isi)

        video = cv2.VideoCapture(asal)
        fps = video.get(cv2.CAP_PROP_FPS)
        fps = fps if 1 <= fps <= 240 else 25
        jumlah = DETIK_VIDEO * FPS_VIDEO
        bar = st.progress(0.0, "Memproses video...")
        tulis, terbanyak, nomor, selesai = None, 0, 0, 0

        while selesai < jumlah and video.grab():
            # Ambil hanya 5 frame tiap detik supaya cepat
            if nomor / fps >= selesai / FPS_VIDEO:
                ada, bgr = video.retrieve()
                if not ada:
                    break
                kecil = min(1, 960 / max(bgr.shape[:2]))
                w, h = (round(n * kecil) // 2 * 2 for n in bgr.shape[1::-1])
                rgb = cv2.cvtColor(cv2.resize(bgr, (w, h)), cv2.COLOR_BGR2RGB)
                objek = saring(deteksi(rgb), batas)
                terbanyak = max(terbanyak, hitung(objek)[1])

                if tulis is None:
                    tulis = imageio_ffmpeg.write_frames(
                        tujuan, (w, h), fps=FPS_VIDEO, codec="libx264",
                        macro_block_size=2)
                    tulis.send(None)
                tulis.send(gambar_kotak(rgb, objek).tobytes())
                selesai += 1
                bar.progress(selesai / jumlah, "Memproses video...")
            nomor += 1

        video.release()
        bar.empty()
        if tulis is None:
            return None
        tulis.close()
        return Path(tujuan).read_bytes(), terbanyak


# ---------- Tampilan ----------
st.set_page_config(page_title="Deteksi Helm", page_icon="🪖", layout="centered")
st.title("Deteksi Helm Pengendara Motor")
st.write("Unggah foto atau video, lalu YOLO11s menandai siapa yang memakai helm dan siapa yang tidak.")

batas = st.slider("Batas keyakinan (%)", 5, 95, 25,
                  help="Makin tinggi, makin sedikit kotak yang ditampilkan.") / 100

foto, contoh, kamera, video = st.tabs(["Foto", "Foto contoh", "Kamera", "Video"])

with foto:
    berkas = st.file_uploader("Pilih foto", type=["jpg", "jpeg", "png", "webp"])
    if berkas:
        tampilkan_foto(berkas, batas, "foto")

with contoh:
    daftar = sorted(FOTO_CONTOH.glob("*.jpg"))
    pilih = st.selectbox("Pilih foto contoh", daftar, index=None,
                         format_func=lambda f: f.stem[3:].replace("_", " ").capitalize(),
                         placeholder="Belum dipilih")
    if pilih:
        tampilkan_foto(pilih, batas, "contoh")
        st.caption(f"Sumber: Wikimedia Commons, [daftar pembuat dan lisensi]({GITHUB}/blob/main/foto_uji/SUMBER.txt)")

with kamera:
    if st.toggle("Nyalakan kamera"):
        jepret = st.camera_input("Ambil foto")
        if jepret:
            tampilkan_foto(jepret, batas, "kamera")

with video:
    st.caption(f"Hanya {DETIK_VIDEO} detik pertama yang diproses.")
    klip = st.file_uploader("Pilih video", type=["mp4", "mov", "avi", "mkv"])
    if klip and st.button("Proses video", type="primary"):
        st.session_state.video = (klip.file_id, proses_video(klip.getvalue(), batas))

    simpan = st.session_state.get("video")
    if klip and simpan and simpan[0] == klip.file_id:
        if simpan[1] is None:
            st.error("Video tidak bisa dibaca.")
        else:
            isi, terbanyak = simpan[1]
            st.metric("Tanpa helm terbanyak dalam satu frame", terbanyak)
            st.video(isi)
            st.download_button("Unduh video", isi, "hasil_deteksi.mp4", "video/mp4")

st.divider()
st.caption("Hasil deteksi bisa salah, terutama untuk objek kecil atau jauh. "
           "Aplikasi ini tidak menyimpan foto dan video yang diunggah.")
st.caption(f"Project Pengolahan Citra Digital, Teknik Informatika, STT Wastukancana Purwakarta. [Kode di GitHub]({GITHUB})")

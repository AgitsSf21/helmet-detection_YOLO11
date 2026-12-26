import threading
import webbrowser

from flask import Flask, jsonify, render_template, request

import config
from detektor import Detektor

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 25 * 1024 * 1024

# Tiap model baru dimuat saat pertama dipakai
detektor = {n: Detektor(config.FOLDER_MODEL / n) for n in config.MODEL}
MODEL_UTAMA = next(iter(config.MODEL))


@app.get("/")
def beranda():
    return render_template(
        "index.html",
        iou=round(config.IOU * 100),
        iou_tertinggi=round(config.IOU_TERTINGGI * 100),
    )


@app.get("/api/status")
def status():
    nama = request.args.get("model", MODEL_UTAMA)

    if nama not in detektor:
        return jsonify(pesan="Model tidak dikenal."), 400

    pilihan = [
        {"file": n, "nama": keterangan}
        for n, keterangan in config.MODEL.items()
        if detektor[n].lokasi.exists()
    ]
    return jsonify(**detektor[nama].status(), model=nama, pilihan=pilihan)


@app.post("/api/deteksi")
def deteksi():
    berkas = request.files.get("gambar")
    # LANGKAH 3: ambil mode yang dikirim browser.
    # "standar" hanya cadangan kalau browser tidak mengirim mode.
    mode = request.form.get("mode", "standar")
    nama = request.form.get("model", MODEL_UTAMA)

    if berkas is None:
        return jsonify(pesan="Tidak ada gambar yang dikirim."), 400

    # Cek apakah mode itu ada di daftar MODE di config.py
    if mode not in config.MODE:
        return jsonify(pesan="Mode tidak dikenal."), 400

    if nama not in detektor:
        return jsonify(pesan="Model tidak dikenal."), 400

    if not detektor[nama].siapkan():
        return jsonify(pesan=detektor[nama].galat), 503

    try:
        return jsonify(detektor[nama].deteksi(berkas.stream, mode))
    except ValueError as e:
        return jsonify(pesan=str(e)), 400


@app.errorhandler(413)
def terlalu_besar(_):
    return jsonify(pesan="Ukuran gambar maksimal 25 MB."), 413


if __name__ == "__main__":
    alamat = f"http://localhost:{config.PORT}"
    print("Buka", alamat)

    threading.Timer(1.5, webbrowser.open, [alamat]).start()
    app.run(host=config.ALAMAT, port=config.PORT, threaded=True)

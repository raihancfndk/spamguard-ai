# File app.py : aplikasi web Flask SPAMGUARD AI
# Model TIDAK dilatih ulang di sini, hanya dimuat dan dipakai untuk prediksi.
import os
from flask import Flask, render_template, request, jsonify
from detektor import DetektorSpam

app = Flask(__name__)

# Path model dihitung dari lokasi file ini, sehingga bisa dijalankan dari folder mana pun
folder_app = os.path.dirname(os.path.abspath(__file__))
path_model = os.path.join(folder_app, "model", "sms_spam_model.joblib")

# Model dimuat SATU kali saat server dinyalakan (bukan setiap ada permintaan)
detektor = None
error_model = None
try:
    detektor = DetektorSpam(path_model)
except Exception as e:                      # file hilang, preprocessing.py hilang, versi library beda
    error_model = f"{type(e).__name__}: {e}"


# Fungsi bantu: bentuk respons JSON error dengan format yang selalu sama
def respons_error(pesan, kode):
    return jsonify({"success": False, "error": pesan}), kode


# Halaman utama (landing page)
@app.route("/")
def index():
    info = detektor.get_info_model() if detektor else None
    return render_template(
        "index.html",
        info=info,
        batas=DetektorSpam.batas_karakter,
        error_model=error_model,
    )


# Endpoint prediksi: menerima JSON {"message": "..."} lalu mengembalikan JSON hasil
@app.route("/predict", methods=["POST"])
def predict():
    if detektor is None:
        return respons_error("The model is not available on the server.", 503)

    data = request.get_json(silent=True)
    if not isinstance(data, dict) or "message" not in data:
        return respons_error('Invalid request. Send JSON like {"message": "..."}.', 400)

    pesan = data["message"]
    kesalahan = DetektorSpam.validasi_teks(pesan)
    if kesalahan:
        return respons_error(kesalahan, 400)

    try:
        hasil = detektor.prediksi(pesan)
    except ValueError as e:                 # teks bersih kosong
        return respons_error(str(e), 422)
    except Exception:                       # kesalahan tak terduga
        app.logger.exception("Prediction failed")
        return respons_error("Something went wrong while analyzing the message.", 500)

    return jsonify({
        "success": True,
        "prediction": hasil["label"].lower(),
        "label": hasil["label"],
        "confidence": hasil["keyakinan"],
        "probabilities": {"spam": round(hasil["p_spam"], 4), "ham": round(hasil["p_ham"], 4)},
        "message": hasil["teks_asli"],
        "cleaned_text": hasil["teks_bersih"],
    })


# Penanganan error halaman
@app.errorhandler(404)
def halaman_tidak_ada(e):
    return render_template("error.html", kode=404,
                           judul="Page not found",
                           pesan="The page you asked for does not exist."), 404


@app.errorhandler(405)
def metode_salah(e):
    return respons_error("Method not allowed for this address.", 405)


@app.errorhandler(500)
def kesalahan_server(e):
    return respons_error("Internal server error.", 500)


if __name__ == "__main__":
    app.run(debug=True)

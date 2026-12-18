# File detektor.py : class DetektorSpam yang membungkus model Machine Learning
# Dipisahkan dari app.py agar tanggung jawabnya jelas (Modular Programming, Bab 9):
#   - detektor.py = logika model dan prediksi
#   - app.py      = routing web Flask
import re
import joblib


class DetektorSpam:

    # Class attribute (Bab 3.5): batas panjang pesan yang diterima
    batas_karakter = 1000

    # Constructor (Bab 2.7): memuat model SATU kali saat objek dibuat
    def __init__(self, path_model):
        # Private attribute (Bab 5.5): tidak boleh diubah dari luar class
        self.__path_model = path_model
        self.__model = joblib.load(path_model)       # seluruh Pipeline: preprocessing -> tfidf -> model
        # Protected attribute (Bab 5.4): dipakai di dalam class ini saja
        self._preprocessor = self.__model.named_steps["preprocessing"]

    # Getter (Bab 5.6)
    def get_path_model(self):
        return self.__path_model

    # Mengembalikan informasi model yang SEBENARNYA tersimpan (dibaca dari Pipeline)
    def get_info_model(self):
        tfidf = self.__model.named_steps["tfidf"]
        algoritma = self.__model.named_steps["model"]
        nama = type(algoritma).__name__                           # contoh: LogisticRegression
        return {
            "algoritma": nama,
            "nama_algoritma": re.sub(r"(?<!^)(?=[A-Z])", " ", nama),  # contoh: Logistic Regression
            "jumlah_fitur": len(tfidf.vocabulary_),
            "langkah": list(self.__model.named_steps.keys()),
        }

    # Static method (Bab 3.6): validasi tidak butuh data objek
    # Mengembalikan None jika valid, atau string pesan kesalahan jika tidak valid
    @staticmethod
    def validasi_teks(teks):
        if not isinstance(teks, str):
            return "Message must be text."
        if teks.strip() == "":
            return "Message is empty. Type or paste an SMS to analyze."
        if len(teks) > DetektorSpam.batas_karakter:
            return f"Message is too long. The limit is {DetektorSpam.batas_karakter} characters."
        return None

    # Instance method: prediksi SATU pesan
    # Pipeline menerima teks MENTAH, jadi preprocessing dan TF-IDF tidak dilakukan dua kali.
    def prediksi(self, teks):
        teks_bersih = self._preprocessor.bersihkan_teks(teks)   # hanya untuk ditampilkan
        if teks_bersih == "":
            # Tidak ada fitur tersisa (misal hanya emotikon): hasil model tidak bermakna
            raise ValueError(
                "No readable words left after cleaning (for example, only emoticons or symbols). "
                "Add some text to analyze."
            )
        p_ham, p_spam = self.__model.predict_proba([teks])[0]
        kelas = int(self.__model.predict([teks])[0])             # 1 = spam, 0 = ham
        label = "SPAM" if kelas == 1 else "HAM"
        p_label = p_spam if kelas == 1 else p_ham
        return {
            "label": label,
            "p_spam": float(p_spam),
            "p_ham": float(p_ham),
            "keyakinan": round(float(p_label) * 100, 1),         # persen untuk kelas yang diprediksi
            "teks_asli": teks,
            "teks_bersih": teks_bersih,
        }

    def __str__(self):
        info = self.get_info_model()
        return f"DetektorSpam({info['algoritma']}, {info['jumlah_fitur']} fitur)"

    def __repr__(self):
        return f"DetektorSpam(path_model={self.__path_model!r})"

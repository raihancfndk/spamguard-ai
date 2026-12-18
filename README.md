# SPAMGUARD AI

**Your Messages. Your Security.**

**SMS Spam Detection: Klasifikasi Pesan SMS Spam dan Ham Menggunakan Machine Learning Berbasis Flask**

Proyek UAS Pemrograman Berorientasi Objek (INF-1316), S1 Informatika, Universitas Pignatelli Triputra.
Mahasiswa: Raihan Cahya Fandika (NIM 253016018). Dosen: Very Dwi Setiawan, S.T., M.Cs.

---

## 1. Deskripsi

SPAMGUARD AI adalah aplikasi web berbasis **Python Flask** yang mengklasifikasikan pesan SMS menjadi **Spam** atau **Ham** (pesan normal).
Pengguna menempelkan pesan ke halaman web, lalu aplikasi memuat model Machine Learning yang sudah dilatih di Google Colab dan menampilkan hasil prediksi beserta tingkat keyakinan model.
Model **tidak dilatih ulang** di Flask. Aplikasi hanya memuat file `.joblib` dan memakainya untuk prediksi.

## 2. Tujuan

- Menerapkan klasifikasi teks biner (spam / ham) dengan Machine Learning.
- Mengintegrasikan model yang sudah disimpan ke dalam aplikasi web Flask.
- Menerapkan konsep Pemrograman Berorientasi Objek: class dan object, encapsulation, inheritance, static method, class attribute, exception handling, dan modular programming.

## 3. Dataset

**SMS Spam Collection** dari UCI Machine Learning Repository: 5.574 pesan berbahasa Inggris (4.827 ham, 747 spam).
Setelah pembersihan (penghapusan duplikat dan pesan yang menjadi identik setelah normalisasi) tersisa 5.107 pesan.
Sumber: https://archive.ics.uci.edu/dataset/228/sms+spam+collection

## 4. Algoritma dan Pipeline

Model disimpan sebagai **satu `Pipeline` scikit-learn** dengan tiga langkah:

| Langkah | Objek | Fungsi |
|---|---|---|
| `preprocessing` | `PreprocessorTeks` (`preprocessing.py`) | membersihkan teks |
| `tfidf` | `TfidfVectorizer` (n-gram 1-2, `min_df=2`, `sublinear_tf=True`) | mengubah teks menjadi 9.682 fitur |
| `model` | `LogisticRegression` (`C=100`, `class_weight="balanced"`) | memprediksi spam atau ham |

Logistic Regression dipilih lewat validasi silang 5-fold (metrik utama: F1 kelas spam) dari tiga kandidat: Naive Bayes, Logistic Regression, dan Linear SVM.
Pipeline menerima **teks mentah**, sehingga aplikasi Flask tidak melakukan preprocessing atau TF-IDF kedua kali.

## 5. Preprocessing

Dilakukan oleh `PreprocessorTeks.bersihkan_teks()`:

1. Mengubah entitas HTML (`&lt;` menjadi `<`) dan huruf menjadi huruf kecil.
2. Membuang penanda anonimisasi korpus seperti `<#>`.
3. Mengganti URL dengan token `urltoken`.
4. Mengganti simbol mata uang (`£ $ €`) dengan token `simbolmata`.
5. Mengganti angka 5 digit atau lebih (nomor telepon, kode) dengan token `angkapanjang`.
6. Membuang tanda baca dan karakter non-ASCII, lalu merapikan spasi.

Penghapusan stopword dan stemming sempat diuji (varian V2 dan V3), tetapi tidak meningkatkan F1 spam pada validasi silang, sehingga model memakai normalisasi dasar (V1).

## 6. Hasil Evaluasi

Dihitung di Google Colab pada data uji yang tidak dipakai saat training (1.022 pesan, 121 di antaranya spam):

| Metrik | Nilai |
|---|---|
| Accuracy | 99,02% |
| Precision (spam) | 98,26% |
| Recall (spam) | 93,39% |
| F1-score (spam) | 95,76% |

Dari 121 pesan spam pada data uji, 113 terdeteksi dan 8 lolos; dari 901 pesan ham, 2 salah ditandai spam. Persyaratan UAS (Accuracy minimal 80%) terpenuhi.
Jumlah data uji kecil, jadi angka ini sebaiknya dibaca sebagai perkiraan. Rincian lengkap ada di notebook `google_colab/UAS_PBO_SMS_SPAM.ipynb`.

## 7. Struktur Folder

```text
SPAMGUARD_AI/
├── app.py                  # aplikasi Flask: route "/" dan "/predict"
├── detektor.py             # class DetektorSpam (memuat model dan memprediksi)
├── preprocessing.py        # class PreprocessorTeks (WAJIB satu folder dengan app.py)
├── requirements.txt        # versi library sama dengan Google Colab
├── model/
│   └── sms_spam_model.joblib
├── templates/
│   ├── index.html          # landing page + Detection Workspace
│   └── error.html          # halaman 404
├── static/
│   ├── css/app.css         # hanya @font-face Nunito lokal + offset anchor
│   ├── js/script.js        # interaksi dan Fetch API
│   ├── images/
│   └── vendor/             # Bootswatch Morph (Bootstrap 6 alpha), Bootstrap Icons, font Nunito (lokal)
├── tests/
│   └── test_app.py         # 15 pengujian backend
└── README.md
```

Seluruh aset (Bootstrap, ikon, font) tersimpan di folder `static/vendor/`, sehingga aplikasi **berjalan tanpa internet**.

## 8. Penerapan Konsep PBO

| Konsep | Lokasi |
|---|---|
| Class dan Object | `DetektorSpam` dibuat sebagai objek `detektor` di `app.py`; `PreprocessorTeks` di dalam Pipeline |
| Constructor | `DetektorSpam.__init__(path_model)` memuat model satu kali |
| Encapsulation | `__path_model` dan `__model` (private), `_preprocessor` (protected), `get_path_model()` (getter) |
| Inheritance | `PreprocessorTeks(BaseEstimator, TransformerMixin)` |
| Class attribute | `DetektorSpam.batas_karakter = 1000` |
| Static method | `DetektorSpam.validasi_teks()` |
| Method | `prediksi()`, `get_info_model()`, `bersihkan_teks()` |
| `__str__` dan `__repr__` | `DetektorSpam` |
| Exception handling | `try/except` saat memuat model dan memprediksi; `ValueError` untuk teks tanpa kata |
| Modular programming | `app.py` (routing), `detektor.py` (model), `preprocessing.py` (teks) |

## 9. Instalasi

Prasyarat: **Python 3.11 atau lebih baru** (dibutuhkan numpy 2.4 dan scipy 1.16).

```bash
# 1. masuk ke folder proyek
cd SPAMGUARD_AI

# 2. buat dan aktifkan virtual environment
python -m venv venv
venv\Scripts\activate          # Windows
source venv/bin/activate       # macOS / Linux

# 3. pasang dependensi
pip install -r requirements.txt
```

> **Penting:** `sms_spam_model.joblib` peka terhadap versi library. Gunakan versi pada `requirements.txt` (sama dengan Google Colab saat training), terutama `scikit-learn==1.6.1`. Versi lain bisa menimbulkan peringatan atau kegagalan memuat model.

## 10. Menjalankan Aplikasi

```bash
python app.py
```

Buka http://127.0.0.1:5000 di browser. Hentikan server dengan `Ctrl + C`.

## 11. Cara Memakai

1. Buka halaman, lalu klik **Start Detection** atau menu **Detection**.
2. Ketik atau tempel pesan SMS (maksimal 1.000 karakter), atau klik salah satu contoh.
3. Klik **Analyze Message** (atau tekan `Ctrl + Enter`).
4. Baca hasil: **Spam Detected** (merah) atau **Safe Message** (hijau), tingkat keyakinan model, pesan yang dianalisis, dan teks setelah dibersihkan.
5. Klik **Clear** untuk mengulang.

### API

`POST /predict` dengan isi JSON `{"message": "isi pesan"}`.

Respons sukses (HTTP 200):

```json
{
  "success": true,
  "prediction": "spam",
  "label": "SPAM",
  "confidence": 95.9,
  "probabilities": {"spam": 0.9594, "ham": 0.0406},
  "message": "isi pesan",
  "cleaned_text": "teks setelah dibersihkan"
}
```

Respons gagal selalu berbentuk `{"success": false, "error": "..."}` dengan kode 400 (input tidak valid), 422 (tidak ada kata yang bisa dianalisis), 500 atau 503.

Nilai `confidence` adalah probabilitas untuk kelas yang diprediksi (`predict_proba`), bukan jaminan kebenaran. Pada antarmuka, nilai di atas 99,95% ditampilkan sebagai "99.9+".

## 12. Pengujian

### Pengujian otomatis

```bash
python -m unittest tests.test_app -v
```

15 pengujian backend: model termuat, pipeline lengkap, halaman utama, 404, pesan ham dan spam, probabilitas valid, input kosong, terlalu panjang, tipe data salah, JSON tidak valid, pesan hanya emotikon, karakter khusus.

Pengujian antarmuka dilakukan di browser Chromium (Playwright) terhadap server Flask yang berjalan: 44 pemeriksaan, seluruhnya lulus. Cakupannya: halaman termuat tanpa error console dan tanpa permintaan jaringan eksternal, navbar sticky dan menu aktif, tombol Start Detection dan Explore Features, validasi input kosong, contoh pesan, penghitung karakter, animasi loading, hasil spam dan ham sesuai respons backend, tombol Clear, karakter khusus dan upaya XSS, error server (500, jaringan putus, respons bukan JSON), tanpa scroll horizontal pada lebar 1366, 820, dan 375 px, menu hamburger.

### Tabel pengujian aplikasi

Hasil diambil dari aplikasi yang berjalan (`POST /predict`). Harapan ditetapkan sebelum pengujian dijalankan.

| No | Jenis pesan | Contoh pesan | Harapan | Hasil aplikasi | Keyakinan | Sesuai |
|---|---|---|---|---|---|---|
| 1 | Pesan normal | Hey, are we still meeting for lunch tomorrow? Let me know what time works for you. | Ham | HAM | 99,9% | Ya |
| 2 | Promosi | Limited offer! Get 50% off all items this weekend only. Reply YES to subscribe to our deals. | Spam | **HAM** | 52,8% | **Tidak** |
| 3 | Hadiah | Congratulations! You have won a £1000 cash prize. Call 09061701461 now to claim. Offer valid 24 hours only. | Spam | SPAM | 99,9+% | Ya |
| 4 | Minta klik tautan | URGENT! Your account has been suspended. Click http://secure-login.example/verify to restore access now. | Spam | SPAM | 95,9% | Ya |
| 5 | Bahasa informal | lol u coming 2nite? bring ur charger pls, mine died | Ham | HAM | 98,9% | Ya |
| 6 | Angka dan simbol | WIN £500!!! Text 88888 now >>> 100% FREE $$$ | Spam | SPAM | 99,9+% | Ya |

Kasus nomor 2 adalah kasus perbatasan: peluang spam 47,2% sehingga jatuh sedikit di bawah batas 50%. Ini sejalan dengan Recall spam 93,39% pada data uji (sebagian pesan spam tidak terdeteksi), terutama promosi yang tidak memuat tautan, nomor panjang, atau simbol uang. Contoh bergaya promosi lain, "FreeMsg: Text WIN to 80082 to enter our weekly draw for a £250 gift voucher. Std charges apply. 18+ only.", terdeteksi sebagai SPAM.

### Kasus input tidak valid

| Input | Respons |
|---|---|
| Kosong atau hanya spasi | Ditolak (400): "Message is empty..." |
| Lebih dari 1.000 karakter | Ditolak (400): "Message is too long..." |
| Hanya emotikon, misalnya `:)` | Ditolak (422): "No readable words left after cleaning..." |
| Berisi `<script>` atau `<img onerror>` | Diproses; ditampilkan sebagai teks biasa, skrip tidak berjalan |

## 13. Keterbatasan

- Model dilatih pada SMS **berbahasa Inggris**. Pesan berbahasa lain (termasuk Indonesia) bisa dinilai keliru, dan hasilnya tidak dapat diandalkan.
- Recall spam 93,39% berarti sebagian spam, terutama yang bergaya percakapan atau tanpa tautan dan nomor panjang, dapat lolos sebagai ham.
- Aplikasi ini adalah proyek pembelajaran, bukan pengganti filter spam operator seluler.
- Keyakinan model berasal dari probabilitas Logistic Regression dan tidak dikalibrasi secara khusus.

## 14. Teknologi

Python, Flask, Scikit-learn, Joblib, NLTK (Porter Stemmer, dipakai oleh `PreprocessorTeks`), HTML5, CSS3, JavaScript Vanilla, Bootswatch v6.0.0-alpha.2 tema Morph, Bootstrap Icons 1.11.3, font Nunito.

© 2026 SPAMGUARD AI. Dibuat untuk proyek UAS Pemrograman Berorientasi Objek.

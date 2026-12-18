# File preprocessing.py : dipakai oleh Google Colab (training) dan Flask (prediksi)
import re
import html
from nltk.stem import PorterStemmer
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS


# Class PreprocessorTeks mewarisi dua class dari scikit-learn (inheritance, Bab 6)
# supaya objeknya bisa dimasukkan ke dalam Pipeline.
class PreprocessorTeks(BaseEstimator, TransformerMixin):

    # Class attribute (Bab 3.5): kata yang tetap dipertahankan walaupun termasuk stopword
    kata_dipertahankan = {"call", "your", "now", "only", "no", "not"}

    # Constructor (Bab 2.7)
    def __init__(self, hapus_stopword=False, stemming=False):
        # Public attribute: harus public karena dibaca oleh scikit-learn
        self.hapus_stopword = hapus_stopword
        self.stemming = stemming
        # Protected attribute (Bab 5.4): hanya dipakai di dalam class
        self._stopword = set(ENGLISH_STOP_WORDS) - self.kata_dipertahankan
        # Private attribute (Bab 5.5): alat stemming, tidak diakses dari luar class
        self.__stemmer = PorterStemmer()

    # Instance method (Bab 3.3): membersihkan SATU teks, mengembalikan teks bersih (return)
    def bersihkan_teks(self, teks):
        teks = html.unescape(str(teks)).lower()                        # &lt; menjadi <, lalu huruf kecil
        teks = re.sub(r"<[a-z#]{1,10}>", " ", teks)                    # penanda anonimisasi korpus: <#>, <decimal>, dst.
        teks = re.sub(r"(https?://\S+|www\.\S+)", " urltoken ", teks)   # URL
        teks = re.sub(r"[£$€]", " simbolmata ", teks)                  # simbol mata uang
        teks = re.sub(r"\d{5,}", " angkapanjang ", teks)               # nomor telepon / kode panjang
        teks = re.sub(r"[^a-z0-9\s]", " ", teks)                       # buang tanda baca dan karakter non-ASCII
        teks = re.sub(r"\s+", " ", teks).strip()                       # rapikan spasi

        kata = teks.split()
        if self.hapus_stopword:
            kata = [k for k in kata if k not in self._stopword]
        if self.stemming:
            kata = [self.__stemmer.stem(k) for k in kata]
        return " ".join(kata)

    # Dua method di bawah dibutuhkan agar class bisa dipakai di dalam Pipeline
    def fit(self, X, y=None):
        return self                    # tidak ada yang dipelajari dari data, jadi tidak ada data leakage

    def transform(self, X):
        return [self.bersihkan_teks(teks) for teks in X]

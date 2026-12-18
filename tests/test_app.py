# tests/test_app.py : pengujian backend SPAMGUARD AI
# Jalankan dari folder proyek:  python -m unittest tests.test_app -v
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import app as modul_app                      # noqa: E402
from detektor import DetektorSpam            # noqa: E402


class TestModel(unittest.TestCase):
    def test_model_berhasil_dimuat(self):
        self.assertIsNone(modul_app.error_model)
        self.assertIsInstance(modul_app.detektor, DetektorSpam)

    def test_pipeline_lengkap(self):
        info = modul_app.detektor.get_info_model()
        self.assertEqual(info["langkah"], ["preprocessing", "tfidf", "model"])


class TestHalaman(unittest.TestCase):
    def setUp(self):
        self.client = modul_app.app.test_client()

    def test_halaman_utama(self):
        r = self.client.get("/")
        self.assertEqual(r.status_code, 200)
        self.assertIn(b"SPAMGUARD", r.data)
        self.assertIn(b"Analyze Message", r.data)

    def test_halaman_tidak_ada(self):
        self.assertEqual(self.client.get("/tidak-ada").status_code, 404)

    def test_predict_get_ditolak(self):
        self.assertEqual(self.client.get("/predict").status_code, 405)


class TestPredict(unittest.TestCase):
    def setUp(self):
        self.client = modul_app.app.test_client()

    def kirim(self, pesan):
        return self.client.post("/predict", json={"message": pesan})

    def test_pesan_normal_ham(self):
        r = self.kirim("Hey, are we still meeting for lunch tomorrow?")
        d = r.get_json()
        self.assertEqual(r.status_code, 200)
        self.assertTrue(d["success"])
        self.assertEqual(d["prediction"], "ham")
        self.assertEqual(d["label"], "HAM")

    def test_pesan_spam(self):
        d = self.kirim("WINNER! You have won a £1000 prize. Call 09061701461 now to claim.").get_json()
        self.assertEqual(d["prediction"], "spam")

    def test_probabilitas_valid(self):
        d = self.kirim("Free entry to win a cash prize, text WIN to 80082 now").get_json()
        self.assertAlmostEqual(d["probabilities"]["spam"] + d["probabilities"]["ham"], 1.0, places=3)
        self.assertTrue(50.0 <= d["confidence"] <= 100.0)

    def test_hasil_sama_dengan_model_langsung(self):
        teks = "Congratulations! Claim your free gift voucher now"
        d = self.kirim(teks).get_json()
        langsung = modul_app.detektor.prediksi(teks)
        self.assertEqual(d["label"], langsung["label"])

    def test_input_kosong(self):
        for pesan in ["", "   ", "\n\t "]:
            r = self.kirim(pesan)
            self.assertEqual(r.status_code, 400)
            self.assertFalse(r.get_json()["success"])

    def test_terlalu_panjang(self):
        r = self.kirim("a" * (DetektorSpam.batas_karakter + 1))
        self.assertEqual(r.status_code, 400)

    def test_tipe_salah(self):
        for isi in [123, None, ["a"], {"x": 1}]:
            self.assertEqual(self.kirim(isi).status_code, 400)

    def test_json_tidak_valid(self):
        r = self.client.post("/predict", data="bukan json", content_type="text/plain")
        self.assertEqual(r.status_code, 400)
        r = self.client.post("/predict", json={"teks": "salah kunci"})
        self.assertEqual(r.status_code, 400)

    def test_hanya_emotikon_ditolak(self):
        r = self.kirim(":)")
        self.assertEqual(r.status_code, 422)
        self.assertFalse(r.get_json()["success"])

    def test_karakter_khusus(self):
        for pesan in ["<script>alert('x')</script> free prize call now", "Ünïcödé 😀 café ??? !!! $$$ 100% free",
                      "line1\nline2\ttab \"quote\" 'single' \\ back", "&lt;#&gt; see you at 5"]:
            r = self.kirim(pesan)
            self.assertIn(r.status_code, (200, 422))
            if r.status_code == 200:
                self.assertEqual(r.get_json()["message"], pesan)     # teks dikembalikan apa adanya (di-escape oleh frontend)


if __name__ == "__main__":
    unittest.main()

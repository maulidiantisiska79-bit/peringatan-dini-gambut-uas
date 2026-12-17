# Sistem Informasi Peringatan Dini Kebakaran Lahan Gambut (Proyeksi 4 Langkah)

Proyek UAS Mata Kuliah **Sistem Informasi Kehutanan**  
Program Studi **Teknologi Rekayasa Perangkat Lunak**, Politeknik Pertanian Negeri Samarinda

- **Konsep Tampilan:** Nomor 1 — *Peringatan Dini 4 Langkah* (berdasarkan digit terakhir NIM: `1`)
- **Pengguna Sasaran:** Pengelola / BPBD
- **Dataset:** `sabangau_sample.csv` (192 pengamatan harian lahan gambut Sabangau, Kalimantan Tengah)
- **URL Aplikasi (Vercel):** `https://<nama-proyek-anda>.vercel.app`
- **URL Repositori (GitHub):** `https://github.com/<username>/<nama-repo>`

---

## Deskripsi Singkat

Aplikasi web statis berbasis peramban (*client-side*, tanpa backend/database/login) yang mengolah data sensor harian lahan gambut yang memiliki kekosongan alami menjadi informasi peringatan dini risiko kebakaran 4 langkah ke depan (`h+1` s.d. `h+4`), lengkap dengan banner peringatan per level risiko dan rekomendasi tindakan untuk pengelola/BPBD.

---

## Fitur Utama (W1–W6)

- **W1 — Data dan Grafik:** Memuat dataset `sabangau_sample.csv`, menampilkannya dalam tabel dan grafik deret waktu interaktif, serta menandai titik data yang hilang dengan warna merah.
- **W2 — Imputasi Data Hilang:** Mengimplementasikan **Interpolasi Linier** (wajib) dan **Rata-rata Bergerak (*Moving Average*, k=3)**, lengkap dengan perbandingan visual data asli vs hasil imputasi.
- **W3 — Evaluasi Imputasi:** Menyembunyikan secara acak sekitar 10% nilai valid yang diketahui, menjalankan kedua metode imputasi pada posisi data tersembunyi yang sama, lalu menghitung **RMSE** dan **MAPE** untuk perbandingan akurasi.
- **W4 — Proyeksi Sederhana (h = 4):** Memproyeksikan muka air tanah 4 langkah ke depan menggunakan **Regresi Linier dari N = 14 titik terakhir** disertai penjelasan alasan pemilihannya.
- **W5 — Klasifikasi Risiko:** Membagi risiko menjadi 4 kelas (**Rendah, Sedang, Tinggi, Ekstrem**) berbasis ambang muka air tanah kritis **-0,4 m** (PP No. 57 Tahun 2016) dengan aturan transparan dan 1 rekomendasi tindakan per kelas.
- **W6 — Metodologi dan Keterbatasan:** Menjelaskan sumber data, metode, asumsi, dan pernyataan bahwa aplikasi ini bukan alat peringatan dini resmi.

---

## Tangkapan Layar

> ![Tangkapan Layar 1](<Screenshot 2026-12-18 003447.png>)

![Tangkapan Layar 2](<Screenshot 2026-12-18 004958.png>)

![Tangkapan Layar 3](<Screenshot 2026-12-18 011324.png>)

<!-- ![Tangkapan Layar Aplikasi](screenshot.png) -->

---

## Cara Menjalankan di Lokal

1. Pastikan seluruh file (`index.html`, `style.css`, `app.js`, `sabangau_sample.csv`, `README.md`) berada dalam satu folder yang sama.
2. Buka folder tersebut di **Visual Studio Code**.
3. Jalankan `index.html` menggunakan ekstensi **Live Server** (karena `fetch("sabangau_sample.csv")` membutuhkan server HTTP lokal agar tidak diblokir browser).
4. Aplikasi akan terbuka otomatis di browser.

---

## Ringkasan Satu Halaman

### 1. Evaluasi & Metode Imputasi Terbaik (W3)
Evaluasi dilakukan dengan menyembunyikan secara acak ±10% data valid yang diketahui pada indeks yang sama untuk kedua metode.

Variabel	Metode	Jumlah Uji (n)	RMSE	MAPE (%)	Status
Water Table	Interpolasi Linier	19	0.0125	1.38%	Terbaik (RMSE terendah)
Water Table	Rata-rata Bergerak (k=3)	19	0.0390	3.48%	Pembanding
Soil Moisture	Interpolasi Linier	19	2.4395	1.61%	Terbaik (RMSE terendah)
Soil Moisture	Rata-rata Bergerak (k=3)	19	2.5785	2.15%	Pembanding
Rainfall	Interpolasi Linier	19	0.0230	634.77%	Pembanding
Rainfall	Rata-rata Bergerak (k=3)	19	0.0115	257.92%	Terbaik (RMSE terendah)
Temperature	Interpolasi Linier	19	0.9100	2.05%	Pembanding
Temperature	Rata-rata Bergerak (k=3)	19	0.7541	1.78%	Terbaik (RMSE terendah)

### 2. Aturan Klasifikasi Risiko (W5)
Berbasis ambang muka air tanah kritis **-0,4 m** (PP No. 57 Tahun 2016):

- **Rendah:** `Water Table > -0,4 m` — *Tindakan:* Jalankan pemantauan sensor rutin dan pemeliharaan berkala infrastruktur tata air lahan gambut.
- **Sedang:** `-0,6 m < Water Table ≤ -0,4 m` — *Tindakan:* Lakukan pemantauan harian intensif, pantau curah hujan lokal, dan pastikan kesiapan posko serta sekat air.
- **Tinggi:** `-0,8 m < Water Table ≤ -0,6 m`, **atau** (`-0,6 m < Water Table ≤ -0,4 m` dan `Soil Moisture < 35`) — *Tindakan:* Tingkatkan frekuensi patroli darat/udara, periksa sekat kanal, dan siagakan pompa serta peralatan pemadaman.
- **Ekstrem:** `Water Table ≤ -0,8 m`, **atau** (`Water Table ≤ -0,65 m`, `Soil Moisture < 30`, dan `Rainfall = 0`) — *Tindakan:* Terbitkan status siaga darurat, kerahkan tim siaga penuh, dan koordinasikan operasi penanggulangan bersama BPBD.

### 3. Keterbatasan
- Dataset terbatas pada 192 pengamatan harian dari satu lokasi sampel (Sabangau).
- Metode imputasi dan proyeksi merupakan versi sederhana untuk pembelajaran, bukan model deret waktu lanjut (ARIMA/LSTM/GRU) maupun indeks PFVI penuh.
- **Bukan Alat Resmi:** Aplikasi ini adalah prototipe akademik dan **bukan** sistem peringatan dini resmi dari instansi berwenang.

---

## Sumber Data, Acuan, dan Pustaka

- **Dataset:** `sabangau_sample.csv` — 192 pengamatan harian lahan gambut Sabangau, Kalimantan Tengah (dibagikan oleh dosen pengampu).
- **Regulasi:** Peraturan Pemerintah No. 57 Tahun 2016 (ambang muka air tanah kritis -0,4 m).
- **Baseline Keilmuan:** Paket R `peatfr` (`github.com/mellygsIn/peatfr`); Mahdiyasa et al. (2025), *Ecological Informatics*, `doi:10.1016/j.ecoinf.2025.103532`; Taufik et al. (2022), *Agricultural and Forest Meteorology*.
- **Modul Acuan:** Syam'ani (2025), *Pemrosesan Citra Penginderaan Jauh Berbasis Python dan Google Earth Engine, Vol. 1: Fundamentals* (ULM Press).
- **Pustaka Web:** [Chart.js](https://www.chartjs.org/) (via CDN) untuk visualisasi grafik deret waktu interaktif.

# Kira · Backlog rewrite

**Draf 0.2** · [Persyaratan produk](KIRA-PRD.md) · Backlog awal. Lihat [fase implementasi](PHASES.md) untuk progres di branch `rewrite/solo`.

**Cara membaca.** S1–S6 merujuk pada cerita pengguna dalam PRD. Angka di kolom dependensi merujuk pada nomor tiket Kira. M0 dan M1 membuktikan alur inti, M2 menandai kesiapan pemakaian pribadi, M3 menyiapkan v1.0. Urutan ditentukan oleh dependensi dan risiko. Estimasi waktu menunggu keputusan teknis awal.

**Mulai dari K01.** Setelah K02, kerjakan eksperimen editor K06 dengan gambar sintetis. Uji render lokal untuk Apply sebelum menghubungkan penyimpanan. Jika hasil solid redaction tidak lolos pengujian piksel, tunda integrasi unggahan dan ekspor.

## M0 · Fondasi instalasi solo

| ID | Pekerjaan | Perlu | Selesai jika |
|---|---|---|---|
| K01 | Isolasi rewrite dan catat keputusan teknis · S1 | — | Lokasi implementasi, versi Node.js dan pnpm, penyimpanan, auth, serta strategi rollback tercatat. Volume dan kredensial lama tidak digunakan. |
| K02 | Bootstrap Next.js + TypeScript + Tailwind CSS + shadcn/ui · S1 | 01 | Proyek baru memakai pnpm dengan satu lockfile, packageManager dipatok, dan halaman lokal memuat komponen shadcn/ui. Instalasi bersih lulus lint, typecheck, tes, dan build di CI. |
| K03 | Jalankan aplikasi self-hosted · S1 | 02 | Docker Compose menggunakan pnpm dan frozen lockfile saat build. Aplikasi dapat dimulai ulang tanpa kehilangan data, hanya mendengarkan di loopback secara default, dan berjalan tanpa akses internet setelah instalasi. |
| K04 | Buat akun pemilik dan lindungi akses · S1 | 03 | Hanya akun pertama yang dapat dibuat. Logout membatalkan sesi. Uji akses tanpa sesi mencakup halaman, data, gambar, dan unduhan. |
| K05 | Simpan dokumen dan berkas secara privat · S1, S3 | 04 | Skema berversi dan volume privat tersedia. Server menolak format palsu, ukuran berlebih, dan akses tanpa izin. Berkas tidak mempunyai URL publik. Log bebas konten. |

**Uji kelulusan M0.** Mulai dari volume kosong, buat akun, simpan data sintetis, mulai ulang, lalu bandingkan data. Ulangi permintaan privat setelah logout. Periksa juga akses ketika setup telah selesai. Ulangi pengujian akses K04 setiap kali jalur privat diperkenalkan.

## M1 · Satu temuan lengkap dengan gambar tersensor

| ID | Pekerjaan | Perlu | Selesai jika |
|---|---|---|---|
| K06 | Impor screenshot di memori browser · S3 | 02 | Clipboard, drag and drop, pemilih berkas, dan paste ke editor menggunakan jalur lokal yang sama. Terapkan orientasi gambar. Tolak format dan ukuran di luar batas yang terukur. |
| K07 | Navigasi kanvas dan riwayat lokal · S3 | 06 | Zoom, pan, fit, ukuran asli, pilih, pindah, hapus, undo, redo, dan Cancel bekerja. Shortcut tidak mengambil alih saat mengetik. Fokus kembali ke pemicu saat editor ditutup. |
| K08 | Anotasi bergaya Shottr · S3 | 07 | Highlight, coretan bebas, panah, nomor urut, dan rectangle dapat diedit. Perubahan warna atau ketebalan tampak pada pratinjau dan hasil PNG. |
| K09 | Pixelate dan solid redaction · S3 | 07 | Ukuran blok pixelate dapat diatur. Peringatan keterbacaan terlihat. Penutup solid menggunakan warna pilihan dengan opasitas terkunci dan tetap menutup area pada semua urutan operasi. |
| K10 | Render Apply dan verifikasi privasi · S3 | 08, 09 | PNG opak dengan nama baru dapat diperiksa sebelum unggah. Tidak ada sumber, thumbnail, lapisan, atau metadata lama. Uji E01–E05 di bawah lulus. |
| K11 | Buat engagement, aset, dan temuan · S2 | 05 | Satu klien dan engagement dapat berisi beberapa aset serta temuan ber-ID stabil. Dampak, rekomendasi, bukti, dan urutan dapat disimpan. Isolasi antar-engagement teruji. |
| K12 | Autosave dan pemulihan draf · S2 | 11 | Indikator simpan akurat. Refresh mengembalikan draf terbaru. Kegagalan simpan dan konflik dua tab terlihat. Draf tidak membawa sumber gambar, base64, atau URL objek lokal. |
| K13 | Hubungkan Apply ke temuan · S2, S3 | 10, 12 | Unggah hanya setelah Apply. Retry idempoten. Keterangan dan urutan tersimpan. Setelah dibuka ulang hanya PNG hasil edit yang tersedia. Uji E06–E08 lulus. |
| K14 | Pratinjau dan PDF draf · S3, S4 | 13 | Satu temuan menghasilkan PDF berlabel Draf dengan aset, dampak, rekomendasi, dan bukti bernomor yang sama seperti pratinjau. Pemeriksaan E09 lulus untuk PDF. |

**Uji kelulusan M1.** Tempel screenshot sintetis, sorot baris, tambah panah dan kotak, tutup teks rahasia dengan solid, lalu Apply. Tutup tab, buka ulang, dan unduh PDF. Periksa isi lampiran serta media yang diekstrak dari PDF. Ulangi dengan Cancel dan koneksi terputus.

### Matriks pengujian editor bukti

Gunakan PNG dan JPEG sintetis berisi pola kontras, teks unik, metadata penanda, dan nama berkas yang mudah dilacak. Jalankan pada browser desktop termasuk mesin berbasis Chromium dan WebKit. Catat hasil dan batas ukuran teruji untuk tiap mesin.

| Uji | Tindakan | Hasil yang wajib diperiksa |
|---|---|---|
| E01 | Tempel, seret, atau pilih gambar. Tunggu autosave, lalu Cancel. | Tidak ada byte gambar atau nama sumber pada permintaan jaringan, penyimpanan persisten browser, server, atau draf. Cancel tidak membuat bukti. |
| E02 | Tambahkan highlight, coretan, panah, nomor, dan rectangle, atur warna, pindah, resize, undo, dan redo. | Tanda berada pada koordinat sumber yang sama setelah zoom. Nomor langkah dan transparansi highlight sesuai pratinjau. |
| E03 | Sensor tepat di tepi gambar dan pada gambar berorientasi EXIF. Uji zoom 50%, 100%, 200% dengan rasio piksel perangkat 1 dan 2. | Seluruh piksel seleksi tertutup opak, termasuk batas seleksi. Tidak ada garis tipis yang mengungkap sumber. |
| E04 | Beri dua gambar identik teks berbeda di dalam area solid. Terapkan pixelate yang melintasi perbatasan solid dalam dua urutan edit. | Untuk urutan edit yang sama, seluruh piksel akhir kedua gambar identik. Peringatan pixelate tetap terlihat. |
| E05 | Apply pada gambar bermetadata, bertanda, dan sebagian transparan. Periksa struktur PNG hasil. | Satu raster opak, bebas thumbnail dan metadata sumber. Tidak ada lapisan yang dapat dilepas. Dimensi sesuai orientasi. |
| E06 | Putus koneksi ketika Apply, lakukan Retry dua kali, lalu buka kembali. | Tepat satu lampiran tersimpan. Editor tidak melaporkan sukses sebelum server mengonfirmasi. Retry hanya memakai hasil render. |
| E07 | Edit ulang bukti tersimpan lalu Cancel. Ulangi dengan Apply. | Cancel mempertahankan bukti sebelumnya. Apply membuat hasil baru. Undo tidak dapat mengembalikan data di balik penutup solid lama. |
| E08 | Uji paste melalui rich text dan gambar terlalu besar. Periksa draf, thumbnail, log, serta backup. | Tidak ada jalur pintas untuk unggahan sumber. Penolakan tidak menghilangkan teks. Thumbnail hanya dibuat dari hasil Apply. |
| E09 | Ekstrak media PDF, DOCX, dan paket Markdown saat masing-masing tersedia. | Hanya gambar yang disertakan dan sudah diterapkan yang ditemukan. Tidak ada gambar asli, teks tersembunyi dari sumber, URL internal, atau media dari engagement lain. |

## M2 · Pemakaian pribadi

| ID | Pekerjaan | Perlu | Selesai jika |
|---|---|---|---|
| K15 | Lengkapi editor dan penilaian · S2 | 12 | Daftar, judul, kode, tautan, tabel, dan referensi bertahan setelah reload. CVSS 3.1 memakai contoh uji acuan. Skor nol, belum dinilai, dan informasional dibedakan. |
| K16 | Susun laporan pentest · S4 | 14, 15 | Seluruh bagian templat awal PRD tersedia. Pilih dan urutkan temuan. Uji laporan kosong, tabel panjang, gambar tinggi, karakter Indonesia, dan 5 temuan dengan 10 gambar. Hitungan, nomor halaman, dan rujukan cocok. |
| K17 | Buat mode bounty dan ekspor Markdown · S5 | 13, 15 | Mulai tanpa klien. Teks salinan dan .md cocok. Daftar lampiran sesuai dengan ZIP. Uji E09 lulus untuk paket Markdown. |
| K18 | Pemeriksaan kualitas per mode · S3, S4, S5 | 16, 17 | Kesalahan memblokir finalisasi dan menautkan ke kolomnya. Peringatan dapat ditinjau. Mengubah bukti membatalkan status tinjauan sebelumnya. Draf tetap dapat disimpan. |
| K19 | Finalisasi dan revisi · S4, S6 | 18 | Status Draf → Tinjau Sendiri → Final teruji. Gangguan saat ekspor tidak membuat versi parsial. Edit profil, templat, atau bukti menghasilkan revisi baru tanpa mengubah hash berkas final lama. |
| K20 | Backup, restore, dan panduan operasi · S1, S6 | 19 | Pulihkan cadangan terenkripsi ke instalasi kosong. Cocokkan jumlah, relasi, dan hash berkas. Uji E08 pada backup. Dokumentasikan retensi, akses jaringan, pemulihan akses, dan respons jika data sensitif lolos sensor. |

**Uji kelulusan M2.** Selesaikan satu laporan klien dan satu laporan bounty dalam keadaan offline dari internet. Buat revisi baru, pulihkan cadangan ke instalasi kosong, lalu cocokkan unduhan lama. Jangan memakai bukti klien sungguhan selama pengujian ini.

## M3 · v1.0 untuk penggunaan pribadi

| ID | Pekerjaan | Perlu | Selesai jika |
|---|---|---|---|
| K21 | Pustaka temuan dan branding · S2, S4 | 19 | Pengguna dapat memakai ulang templat tanpa membawa aset, keterangan privat, atau gambar klien. Logo, warna, header, dan footer bisa diatur. Uji isolasi revisi lulus. |
| K22 | CVSS 4.0 dan prioritas program · S2, S5 | 15, 18 | Vektor tervalidasi terhadap contoh acuan per versi. Prioritas program dan risiko bisnis memiliki dasar sendiri. Tidak ada konversi otomatis dari CVSS ke prioritas bounty. |
| K23 | Ekspor DOCX · S4 | 21, 22 | PDF dan DOCX untuk revisi yang sama memuat temuan, skor, caption, dan bukti yang konsisten. Dokumen dibuka di pengolah kata. Uji E09 lulus untuk DOCX. |
| K24 | Riwayat retest · S6 | 19 | Versi awal dan hasil verifikasi berikutnya dapat dibandingkan per ID. Retest kedua tidak menghapus catatan pertama. Status penerimaan risiko terpisah. |
| K25 | Siapkan instalasi privat · S1 | 20, 23, 24 | Lisensi dependensi diperiksa. Panduan instalasi pnpm serta Docker, upgrade dan rollback diuji dari checkout bersih. Contoh hanya berisi data sintetis. |

**Uji kelulusan M3.** Jalankan instalasi dari dokumentasi, buat laporan dari templat, unduh kedua format, jalankan retest, dan periksa bahwa versi awal tetap utuh. Penerbitan rilis dan integrasi situs pribadi memerlukan keputusan terpisah.

## Aturan penyelesaian tiket

- Sertakan pengujian yang membuktikan kriteria tiket. Untuk perubahan UI, periksa keyboard, kondisi kosong, gagal, dan pemulihan.
- Gunakan pnpm di lokal, CI, dan Docker. Jalankan pemeriksaan yang relevan dari skrip proyek. Catat hasil dan batas pengujian.
- Untuk perubahan data, dokumentasikan backup dan rollback. Hindari data klien, token nyata, dan screenshot asli dalam fixture, log CI, atau rekaman pengujian.
- Sebelum menutup milestone, catat versi yang diuji, platform, hasil uji kelulusan, dan masalah tersisa. Tandai cakupan yang belum diuji secara eksplisit.

## Keputusan yang masih terbuka

| Kapan | Keputusan | Pertimbangan |
|---|---|---|
| K01 | Database dan autentikasi lokal | Bandingkan kesederhanaan instalasi solo, backup konsisten, pemulihan akses, dan biaya pemeliharaan. |
| K06 | Pustaka kanvas dan batas gambar | Nilai akurasi koordinat, memori pada screenshot panjang, dukungan WebKit, aksesibilitas, dan lisensi. |
| K14–K15 | Renderer dan format isi editor | Uji gambar lintas halaman, tabel, font lokal, sanitasi, dan kemampuan memakai struktur yang sama untuk DOCX serta Markdown. |
| Jika pemilik memilih rilis publik | Lisensi open-source | Tunda pemilihan lisensi dan kebijakan kontribusi sampai rilis resmi. Jangan mengasumsikan izin dari visibilitas repo. |

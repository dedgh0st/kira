# Kira · Persyaratan produk

**Draf 0.2** · Rewrite untuk pengguna solo · [Backlog pengembangan](KIRA-BACKLOG.md)

## 1. Ringkasan eksekutif

Seorang pentester perlu merangkai catatan, tangkapan layar, dampak, dan rekomendasi menjadi laporan yang bisa ditindaklanjuti. Saat menyunting bukti di aplikasi terpisah, mudah sekali melampirkan berkas yang salah atau melewatkan data sensitif.

Kira menyatukan penulisan temuan, penyuntingan bukti, pemeriksaan kualitas, dan ekspor dalam satu aplikasi yang dijalankan sendiri. Pengguna pertama adalah pemilik instance. Pengujian pertama menggunakan data sintetis.

| Keputusan pemilik | Implikasi untuk pengembangan |
|---|---|
| Instalasi privat | Kode rewrite dikembangkan di repo publik untuk instalasi privat. Tunda lisensi open-source dan publikasi sampai pemilik memutuskan untuk merilisnya. |
| Self-hosted dan solo | Satu pemilik per instalasi. Semua fungsi inti berjalan tanpa akun layanan pihak ketiga. |
| Rewrite | Buat implementasi baru di jalur terpisah. Pertahankan aplikasi lama dan datanya sampai ada keputusan migrasi. |
| Stack tetap | Gunakan pnpm, Next.js, TypeScript, Tailwind CSS, dan shadcn/ui sepanjang rewrite. |
| Editor bukti bawaan | Gambar sumber hanya diproses di perangkat. Saat Apply, hanya hasil edit yang boleh dikirim dan disimpan. |
| Penggunaan pribadi dahulu | Publikasi di situs pribadi, hosting publik, dan promosi ditunda. |

### Ukuran keberhasilan yang diusulkan

| Skenario uji | Target penerimaan |
|---|---|
| Instalasi bersih | Dengan image tersedia, satu pemilik dapat masuk dan membuat laporan pertama tanpa koneksi internet atau API key eksternal. |
| Sesi penulisan | Setelah indikator Tersimpan, 10 dari 10 uji tutup dan buka kembali mengembalikan isi, urutan temuan, dan bukti yang sudah diterapkan. |
| Privasi bukti | Pada seluruh kasus uji editor, tidak ada unggahan sebelum Apply. Berkas sumber, riwayat edit, dan metadata sumber tidak ditemukan pada server atau paket ekspor. |
| Laporan klien | Dalam contoh 5 temuan dan 10 gambar, seluruh dampak, rekomendasi, aset, skor yang diisi, dan keterangan gambar sesuai dengan pratinjau. |
| Bug bounty | Satu temuan dapat disalin sebagai Markdown beserta daftar lampiran yang cocok tanpa memasukkan data klien atau membuat engagement pentest. |

## 2. Pengalaman pengguna dan fungsi

### Alur utama

**Pentest.** Buat engagement → isi klien, periode, cakupan, dan batasan → tulis temuan → sunting bukti → periksa kualitas → tinjau PDF → finalisasi versi → catat retest.

**Bug bounty.** Pilih program atau mulai tanpa program → tulis satu temuan → sunting bukti → tinjau Markdown → salin teks dan unduh lampiran. Pengiriman ke program tetap dilakukan oleh pengguna.

Kedua mode menggunakan struktur temuan dan editor yang sama. Satu laporan dapat memilih sebagian temuan dalam satu engagement. Penggabungan data lintas engagement tidak tersedia.

### S1 · Instalasi pribadi

Sebagai pemilik, saya ingin mengelola instalasi dan cadangan sendiri agar data klien tetap berada dalam kendali saya.

- Instalasi pertama membentuk satu akun pemilik. Pendaftaran umum ditutup. Hanya pemilik yang sudah masuk dapat membaca, mengubah, atau mengekspor data.
- Pemilik dapat mencadangkan dan memulihkan data, lampiran, serta versi final ke instalasi kosong. Panduan menjelaskan lokasi data dan pemulihan akses.
- Kira tidak melakukan lookup DNS target, telemetri, pemuatan font eksternal, atau pengiriman isi laporan ke layanan lain secara otomatis.

### S2 · Penulisan temuan

Sebagai pentester, saya ingin mencatat satu temuan beserta aset dan konteksnya agar pembaca memahami dampak dan tindakan perbaikan.

- Setiap temuan memiliki ID stabil, judul, deskripsi, aset terdampak, langkah verifikasi, dampak, rekomendasi, referensi, serta bukti berurutan. Satu aset dapat dipakai oleh beberapa temuan. IP dan port bersifat opsional.
- Editor mendukung judul bagian, daftar, tautan, blok kode, tabel, dan gambar dengan keterangan. Perubahan teks disimpan otomatis. Status Menyimpan, Tersimpan, dan Gagal terlihat. Konflik antar-tab tidak boleh menimpa perubahan tanpa pemberitahuan.
- Jika memakai CVSS, simpan versi, vektor, skor, dan label yang konsisten. Bedakan skor nol, belum dinilai, dan informasional. Risiko bisnis serta prioritas perbaikan memiliki alasan tersendiri.
- Pustaka menyimpan templat generik. Saat dipakai, isi disalin ke temuan. Perubahan pustaka tidak mengubah laporan lama. Data klien dan lampiran tidak ikut masuk ke pustaka.

### S3 · Editor bukti bergaya Shottr

Sebagai penulis, saya ingin menempelkan screenshot, menandai area penting, menutup bagian sensitif, dan menempatkan hasilnya langsung di temuan.

**Interaksi.** Tempel dari clipboard, seret berkas, atau pilih PNG/JPEG → buka editor lokal → tandai area → periksa pada ukuran asli → pilih Apply → tambahkan keterangan dan urutkan di temuan. Gunakan data sintetis untuk contoh dan pengujian.

| Alat | Perilaku yang harus terlihat |
|---|---|
| Highlight | Sapuan atau blok transparan berwarna. Teks di bawahnya tetap terbaca. |
| Mark | Coretan bebas, panah penunjuk, dan nomor langkah. Warna serta ketebalan dapat diubah. |
| Rectangle | Kotak berbingkai dengan area tengah transparan. Bisa dipindah dan diubah ukurannya. |
| Pixelate | Pilih area dan ukuran blok piksel. Tampilkan peringatan bahwa pola atau teks mungkin masih dikenali. |
| Solid redaction | Tutup area dengan warna pilihan, hitam secara default, dengan opasitas tetap 100%. Gunakan untuk token, identitas, atau data rahasia. |
| Navigasi | Zoom, pan, ukuran asli, sesuaikan layar, pilih, pindah, hapus, undo, redo, dan batal. Kontrol memiliki nama yang dapat dibaca pembaca layar dan fokus keyboard yang terlihat. |

**Aturan Apply dan Cancel**

1. Sebelum Apply, sumber dan riwayat operasi berada di memori tab. Kira tidak menyimpannya ke draf, cache aplikasi, IndexedDB, log, server, atau clipboard secara otomatis. Ingatkan pengguna jika hendak meninggalkan editor dengan perubahan yang belum diterapkan.
2. Semua koordinat mengacu pada piksel asli setelah orientasi dikoreksi. Tampilkan pratinjau hasil akhir, termasuk tepi seleksi. Area solid selalu menutup lapisan lain. Terapkan penutupan sebelum efek yang mengambil sampel piksel di sekitarnya agar area rahasia tidak memengaruhi piksel di luar penutup.
3. Untuk pratinjau dan Apply, render ulang ke satu gambar PNG datar dengan latar opak. Buang EXIF, thumbnail tertanam, nama sumber, riwayat, dan lapisan edit. Saat Apply, unggah hanya gambar hasil render dengan ID baru. Jika tidak ada sensor, isi visual yang terlihat tetap utuh. Pengguna bertanggung jawab memeriksa seluruh gambar.
4. Saat gagal, pertahankan sesi edit lokal untuk Retry atau Cancel. Jangan tandai sebagai tersimpan. Saat berhasil atau dibatalkan, lepaskan referensi gambar, URL objek, dan riwayat lokal. Berkas atau clipboard milik pengguna di luar Kira tetap berada di perangkat.
5. Buka ulang hanya memuat hasil Apply. Sensor yang sudah diterapkan tidak bisa di-undo. Tampilkan konsekuensi ini sebelum Apply. Pengeditan ulang membuat turunan dari hasil terakhir. Jangan timpa bukti di laporan final.
6. Jika ada bagian sensitif yang lolos pada Apply terdahulu, beri tahu bahwa penyuntingan baru tidak menghapus salinan lama dari versi final, cadangan, atau berkas yang sudah dibagikan. Sediakan panduan penanganan insiden.

**Kriteria uji utama.** Ulangi seleksi di tepi gambar pada zoom 50%, 100%, dan 200%, termasuk layar HiDPI. Dua gambar yang hanya berbeda di dalam area solid harus menghasilkan piksel akhir identik untuk operasi yang sama, termasuk ketika pixelate bertumpang tindih. Periksa juga gambar hasil ekstraksi dari setiap format ekspor.

### S4 · Laporan pentest siap kirim

Sebagai konsultan, saya ingin menghasilkan dokumen yang memberi manajemen ringkasan risiko dan memberi tim teknis rincian perbaikan.

- Templat awal memuat sampul dan klasifikasi, riwayat versi, daftar isi, ringkasan eksekutif, cakupan dan pengecualian, periode, metodologi, keterbatasan, metode penilaian, ringkasan temuan, detail per temuan, rencana perbaikan, retest, dan lampiran. Bagian opsional dapat diurutkan atau disembunyikan.
- Nomor gambar dan hitungan severity dihitung dari temuan yang dipilih. Identitas klien, logo, tanggal terbit, dan versi sama pada pratinjau dan dokumen final. Laporan tanpa temuan sah bila ringkasan menjelaskan hasil dan batasan.
- Pemeriksaan sebelum finalisasi menautkan masalah ke kolom terkait. Blokir finalisasi jika kolom wajib sesuai mode (termasuk aset, dampak, dan rekomendasi pada pentest) atau lampiran wajib hilang, vektor tidak valid, atau masih ada placeholder wajib. Beri peringatan untuk keterangan gambar kosong, dugaan data sensitif, dan pixelate. Pemilik meninjau gambar dan mengakui peringatan sebelum finalisasi.
- Ekspor PDF tersedia lebih dahulu. DOCX menggunakan data versi yang sama. Keduanya hanya menyertakan gambar hasil Apply. Catatan internal, path penyimpanan, dan tautan sementara tidak ikut keluar.

### S5 · Laporan bug bounty

Sebagai peneliti solo, saya ingin menyalin temuan ke formulir program dengan pekerjaan manual sesedikit mungkin.

- Mulai dari temuan mandiri. Profil generik mencakup judul, ringkasan, aset, klasifikasi, prasyarat, langkah verifikasi, hasil yang diharapkan dan aktual, dampak, serta bukti. Skor dan rekomendasi mengikuti pilihan program.
- Tampilkan pratinjau Markdown, tombol salin, unduhan .md, dan paket lampiran. Nama lampiran stabil, berurutan, dan cocok dengan referensi teks. Sertakan petunjuk unggah manual jika platform memerlukan ID lampiran sendiri.
- Pemeriksaan mode ini tidak menuntut klien, sampul, atau ringkasan eksekutif. Pengguna perlu menyesuaikan draf dengan aturan program sebelum mengirimkannya.

### S6 · Versi final dan retest

Sebagai pemilik laporan, saya ingin melacak perubahan setelah penyerahan agar hasil retest dapat dibandingkan dengan versi awal.

- Alur solo bergerak dari Draf ke Tinjau Sendiri lalu Final. Pemilik dapat kembali ke Draf sebelum finalisasi. Setiap revisi berikutnya memperoleh nomor baru.
- Versi final membekukan data, identitas, urutan, templat, lampiran, dan berkas hasil ekspor. Mengunduh ulang versi lama mengembalikan artefak yang sama. Perubahan klien atau templat tidak mengubahnya.
- Retest menambah catatan bertanggal untuk ID temuan yang sama. Pilihan hasil meliputi diperbaiki, sebagian diperbaiki, belum diperbaiki, dan belum dapat diverifikasi. Penerimaan risiko dicatat terpisah dari hasil verifikasi.

### Batas rilis pribadi

Fokus pada browser desktop dan satu pemilik. Kolaborasi tim, hak akses per peran, SaaS, pengiriman otomatis ke platform bounty, pemindaian target, impor basis data lama, dan integrasi situs pribadi berada di luar rilis ini. Dukungan bahasa tambahan, templat DOCX kustom, preset platform bounty, dan pelacakan submission dapat dinilai setelah pemakaian pribadi.

## 3. Kebutuhan AI

Tidak ada komponen AI dalam lingkup rilis pribadi. Pemeriksaan kualitas memakai aturan yang dapat diuji secara lokal. Hasil pemeriksaan hanya membantu peninjauan dan tidak menjamin semua data sensitif terdeteksi.

## 4. Spesifikasi teknis

### Stack yang diputuskan

| Area | Keputusan | Bukti penerimaan |
|---|---|---|
| Pengelolaan paket | pnpm | Satu `pnpm-lock.yaml` di root rewrite, versi pnpm dipatok melalui `packageManager`. Instalasi bersih, CI, dan build Docker memakai `pnpm install --frozen-lockfile`. |
| Aplikasi | Next.js dan TypeScript | Usulan App Router dan TypeScript strict. Pisahkan komponen interaktif editor di browser dari akses data dan otorisasi di server. |
| Antarmuka | Tailwind CSS dan shadcn/ui | Gunakan token warna dan komponen bersama untuk formulir, dialog, toolbar, status simpan, dan navigasi keyboard. |
| Alur pengembang | pnpm di seluruh dokumentasi dan otomasi | Sediakan skrip `pnpm dev`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e`, `pnpm build`, dan `pnpm start`. |

Versi Node.js, versi framework, basis data, autentikasi, mesin editor teks, pustaka gambar, renderer dokumen, dan lisensi proyek masih perlu dipilih. Catat keputusan teknis singkat sebelum mengunci dependensi. Periksa lisensi seluruh komponen yang didistribusikan ulang.

### Arsitektur yang diusulkan

Mulai dari satu aplikasi Next.js yang dijalankan melalui Docker Compose, dengan penyimpanan persisten di host. Evaluasi SQLite dan direktori berkas privat untuk instalasi solo, serta PostgreSQL lokal bila kebutuhan transaksi atau backup membenarkannya. Tidak ada ketergantungan wajib pada Supabase Cloud. Simpan isi dokumen dalam struktur berversi agar PDF, DOCX, dan Markdown bisa berbagi data.

| Entitas | Relasi dan batasan |
|---|---|
| Owner, Profile | Satu pemilik dan profil branding per instalasi. |
| Client, Program, Engagement | Setiap engagement bertipe pentest atau bounty. Pentest memerlukan klien saat finalisasi. Bounty dapat memilih program dan membuat konteks secara otomatis. |
| Asset, Finding, FindingAsset | Relasi banyak-ke-banyak dalam satu engagement. ID temuan stabil walau urutan berubah. |
| Evidence | Milik satu temuan. Simpan ID objek privat, ukuran, dimensi, hash integritas, urutan, keterangan, dan hasil tinjauan. Hanya gambar hasil Apply yang menjadi objek. |
| FindingTemplate, ReportTemplate | Versi templat disalin saat digunakan. Pisahkan konten generik dari data engagement. |
| Report, ReportFinding, Revision | Satu engagement dapat memiliki beberapa laporan. Revisi membekukan data terpilih beserta referensi bukti yang tidak dapat ditimpa. |
| Artifact, Retest | Artefak ditautkan ke revisi final. Retest mengacu ke temuan dan revisi pembanding. |

**Batas data.** Editor gambar berjalan di browser. Semua jalur masuk, termasuk paste ke rich text, wajib melewati editor. Server memverifikasi sesi, kepemilikan, isi aktual, dimensi, dan batas ukuran gambar. Simpan di luar direktori publik dengan nama yang dibuat server. Pratinjau dan unduh melewati pemeriksaan akses. Jangan menaruh isi laporan atau gambar di log.

**Konsistensi.** Gunakan nomor revisi draf untuk mendeteksi konflik dan ID operasi untuk mencegah unggahan ganda. Finalisasi baru berhasil setelah data dan artefak lengkap. Kegagalan tidak boleh memublikasikan versi parsial. Bersihkan objek yang tidak terpakai setelah memastikan tidak ada draf atau versi yang merujuknya.

**Operasi.** Default instalasi hanya dapat diakses dari host lokal. Dokumentasikan TLS untuk akses jaringan, manajemen rahasia, backup terenkripsi yang konsisten, restore, dan rollback. Ekspor di perangkat pengguna berada di luar kendali akses aplikasi.

## 5. Risiko dan roadmap

| Risiko | Tindakan pencegahan dan bukti |
|---|---|
| Screenshot asli masuk ke autosave | Uji semua jalur paste, inspeksi permintaan jaringan, cache, dan isi cadangan. Uji batal dan gagal unggah. |
| Sensor bergeser atau hanya berupa overlay | Bandingkan piksel hasil render pada beberapa zoom. Ekstrak media dari DOCX dan PDF untuk memeriksa hasil flatten. |
| Gambar besar membuat tab kehabisan memori | Tetapkan batas dimensi berdasarkan pengukuran, tolak input berlebih sebelum alokasi besar, dan pertahankan draf teks. |
| Versi final ikut berubah atau laporan kehilangan bukti | Uji kegagalan di tengah finalisasi dan lakukan restore ke instalasi kosong. Bandingkan hash artefak. |
| Rewrite merusak data lama | Gunakan volume dan lingkungan terpisah. Uji dengan data sintetis. Rencanakan migrasi data nyata secara terpisah jika diperlukan. |

| Tahap | Hasil yang dapat dinilai pemilik |
|---|---|
| M0 · Fondasi | Instalasi lokal dengan stack pilihan, satu akun, dan penyimpanan privat. |
| M1 · Alur pertama | Satu temuan dengan bukti tersensor bisa dibuka lagi dan diekspor sebagai PDF draf. |
| M2 · Rilis pribadi | Laporan pentest final berversi, Markdown bounty dengan lampiran, serta pemulihan cadangan teruji. |
| M3 · v1.0 | DOCX, templat, scoring lanjutan, retest, dan dokumentasi instalasi privat. |

Urutan ini merupakan usulan. Lihat [backlog dan kriteria kelulusan tiap tahap](KIRA-BACKLOG.md). Periksa README untuk status implementasi.

### Acuan desain

- [Kira pada bdc1ef8](https://github.com/dedgh0st/kira/tree/bdc1ef8614e3231686320b611d2728d8e5917b13) untuk membandingkan kemampuan editor, draf, dan ekspor lama.
- [PwnDoc Audits](https://github.com/pwndoc/pwndoc/blob/main/docs/audits.md) dan [Vulnerabilities](https://github.com/pwndoc/pwndoc/blob/main/docs/vulnerabilities.md) untuk templat, review, dan retest.
- [OWASP WSTG Reporting](https://wstg.owasp.org/v42/5-Reporting/), [FIRST CVSS](https://www.first.org/cvss/user-guide), dan [HackerOne Quality Reports](https://docs.hackerone.com/en/articles/8475116-quality-reports) untuk struktur laporan, severity, dan kebutuhan triase.
- [Shottr](https://shottr.cc/) sebagai referensi interaksi yang diinginkan pemilik. Kira menggunakan desain dan aset sendiri.

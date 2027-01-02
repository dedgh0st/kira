# Fase implementasi Kira Solo

Branch `rewrite/solo` memakai nomor fase untuk mengurutkan pekerjaan. [Backlog awal](KIRA-BACKLOG.md) memakai M0–M3 untuk mengukur kesiapan produk. Satu fase dapat mencakup sebagian dari beberapa milestone. Status implementasi fitur tidak menyatakan semua uji kelulusan milestone sudah lulus.

## Riwayat implementasi

| Fase | Kemampuan utama | Referensi |
| --- | --- | --- |
| 1 | Workspace solo, penyimpanan privat, laporan dan versi final | `d0aeab4`, `b3775ae` |
| 2 | Rich text, desain dan ekspor PDF, Word, Markdown | `3587d65` |
| 3 | Klien, proyek, engagement, pencarian dan pelacakan temuan | `e6b5ec4` |
| 4 | CVSS dan klasifikasi, tema laporan dan format bounty | `1253e87` |
| 5 | Evidence Studio dengan sensor lokal dan beberapa gambar | `fe3fa34` |
| 6 | Pengelolaan templat, penyusun visual, variabel dan ekspor dengan rujukan | `b09b4a3`, `8f0b17d` |

## Fase 7 · Operasi self-hosted

| Bagian | Hasil implementasi | Cara memeriksa |
| --- | --- | --- |
| 7A · Akun | Daftar sesi beserta kedaluwarsa, cabut sesi lain, ubah kata sandi dan pemulihan lewat host | Masuk di dua browser. Cabut sesi kedua, ganti kata sandi lalu periksa sesi lama dan login baru. |
| 7B · Retensi | Ringkasan ukuran dan jumlah berkas, konfirmasi pembersihan manual dan retensi opsional 7, 30 atau 90 hari | Periksa gambar yang baru dilepas, gambar lama yang kembali ditautkan, logo, arsip dan versi final. Simulasikan kegagalan saat membaca laporan. |
| 7C · Pemulihan | Unduh cadangan age terenkripsi, verifikasi integritas, pulihkan ke lokasi kosong dan cek artefak | Bandingkan jumlah, hash, PDF, DOCX dan ZIP sebelum dan setelah pemulihan. Pastikan sesi tidak ikut pulih. |
| 7D · Pengujian | Chromium dan WebKit, blur lokal untuk WebKit, pemeriksaan build dan konfigurasi CI | Jalankan [panduan verifikasi](../README.md#verification) dengan data sintetis. |

**Batas operasional.** Retensi otomatis harus diaktifkan pemilik. Pemeriksaan berjalan saat workspace dibuka, maksimal sekali per 24 jam setelah pemeriksaan berhasil. Pembersihan manual melindungi gambar selama 24 jam sejak unggahan atau pelepasan terakhir. Pemulihan hanya tersedia di host. Baca [panduan operasi](../README.md#sessions-and-owner-recovery) sebelum migrasi atau pemulihan.

**Verifikasi lokal.** Node 24.22.3, pnpm 11.25.0, Next.js 16.5.3, Linux x64. Pengujian memakai data sintetis dan Playwright desktop serta viewport ponsel. Chromium dan WebKit menjalankan alur lengkap. Verifikasi clipboard sistem terbatas pada Chromium. Uji tambahan mencakup dekripsi dengan CLI age serta startup, backup dan restart di container tanpa jaringan menggunakan hasil build standalone lokal. Build Dockerfile dari awal di lingkungan ini terhenti saat Corepack mengunduh pnpm. Perangkat fisik, Safari asli dan pengolah kata desktop belum diuji.

## Fase 8 · Review dan QA

| Bagian | Hasil implementasi | Cara memeriksa |
| --- | --- | --- |
| 8A · Review | Daftar masalah wajib dan peringatan di **Review & export**. Setiap item membuka kolom, pengaturan atau gambar terkait. | Kosongkan Impact, isi Footer dengan `{{unknown.variable}}` dan pilih setiap masalah. Periksa fokus keyboard dan tombol finalisasi. |
| 8B · Perbandingan versi | **Compare versions** membandingkan versi final dengan laporan saat ini atau versi final yang lebih baru. Pencocokan memakai ID temuan yang tetap meski judul atau urutannya berubah. | Ubah isi, tambahkan dan hapus temuan. Bandingkan dua final lalu kembali ke draf. Periksa desain, gambar, filter dan riwayat retest. |
| 8C · Retest | Hasil retest dapat ditautkan ke versi final dari temuan yang sama. Status temuan tetap bisa diatur sendiri. | Pilih **Retest against v…**, catat hasil, tunggu hingga tersimpan dan buka lagi lewat **Against v…**. Pastikan berkas final lama tetap sama. |

**Batas perbandingan.** Kira membandingkan isi dan pengaturan yang disimpan, termasuk teks variabel sebelum ekspor. Periksa tata letak dan hasil substitusi variabel di berkas ekspor. Lihat [panduan review](../README.md#review-and-retests) untuk detail penyimpanan dan kompatibilitas.

## Fase 9 · Finding Library

| Bagian | Hasil implementasi | Cara memeriksa |
| --- | --- | --- |
| 9A · Kategori dan pencarian | Kategori bebas, filter kategori dan pencarian di judul serta isi. Templat lama muncul di **Uncategorized**. | Buat templat dengan kategori, cari beberapa kata dari kolom berbeda, lalu periksa hasil saat filter diubah. |
| 9B · Impor dan ekspor | Pratinjau lokal, pemilihan templat dan konfirmasi sebelum transfer. Server memvalidasi ulang lalu menyimpan satu batch dalam satu transaksi. | Impor [contoh JSON](example-findings.json) dua kali. Periksa duplikat yang dilewati, ubah pilihan dan pastikan konfirmasi diulang. Ekspor sebagian hasil pencarian. |
| 9C · Isolasi data | Hanya judul, kategori, deskripsi, dampak, rekomendasi dan referensi yang dapat dipindahkan. Setiap penyisipan membuat ID temuan baru. | Pastikan data aset, bukti, relasi dan retest kosong. Ubah templat setelah penyisipan dan periksa salinan di laporan lama. |

**Batas privasi.** File JSON tidak terenkripsi. Tinjau teks dan tautan untuk mencari informasi klien sebelum berbagi. Lihat [panduan pustaka](../README.md#finding-library) untuk format, batas ukuran dan aturan duplikat.

## Fase 10 · Kesiapan rilis pribadi

| Bagian | Hasil implementasi | Cara memeriksa |
| --- | --- | --- |
| 10A · Beban | Uji laporan kosong, 5 temuan dengan 10 gambar, serta 50 temuan dengan 40 gambar. Catat durasi finalisasi dan puncak memori proses Node. | Jalankan `pnpm check:release --keep` setelah build. |
| 10B · Kompatibilitas | Periksa ekspor PDF, DOCX melalui LibreOffice Writer dan ZIP Markdown. Uji tabel 100 baris, gambar 16 MP, nomor halaman, caption dan isolasi media. | Bandingkan sampel yang dihasilkan. Gambar yang tidak ditautkan harus tetap di luar ekspor. |
| 10C · Pemulihan | Uji penyimpanan dan CLI asli skema 3, upgrade ke 4 dan rollback ke salinan terpisah dari cadangan terenkripsi. | Jalankan `pnpm check:release --upgrade` dari checkout dengan riwayat lengkap. |
| 10D · Lisensi | Inventaris dependensi produksi per platform, pemeriksaan lisensi baru dan catatan atribusi. | Jalankan `pnpm check:licenses --json` dan periksa perubahan sebelum distribusi. |

**Status verifikasi.** [Panduan rilis](RELEASE.md) mencatat hasil dan batas pengujian. Instalasi pnpm bersih dan runtime standalone lulus. Build Docker Compose masih perlu diverifikasi di lingkungan dengan akses registry dan ruang disk memadai. Microsoft Word belum diuji. Tidak ada rilis publik.

## Status sesudah fase 10

| Fase | Fokus | Target |
| --- | --- | --- |
| 11 | Poles UI · selesai | Ikon, detail komponen, animasi dan pemeriksaan lintas browser. |
| 12 | [Dokumentasi Mintlify](https://docs.kira.andrewvirya.me/) · terbit | Panduan pengguna dan operator, diagram arsitektur, instalasi hingga monitoring. |

## Fase 11 · Poles UI

**11A · Implementasi.** Ikon tombol dan kolom pencarian berukuran 16 piksel. Ikon navigasi dan alat Evidence Studio berukuran 18 piksel. Tombol format dan pengurutan berukuran 30 piksel, tombol ikon standar 32 piksel dan tombol ikon sidebar 36 piksel. Palet warna menyertakan nama dan kode warna.

Jalankan `pnpm test:e2e` untuk memeriksa kontrol di editor, Evidence Studio, pustaka temuan dan templat. [Pemeriksaan ikon](../tests/icon-check.ts) mengukur area klik dan posisi ikon pada tombol tanpa teks yang terlihat, memeriksa label aksesibilitas serta memastikan ikon pencarian tidak menutupi teks.

**11B · Detail komponen.** Sebelumnya lebar status simpan mengikuti teks. Sekarang editor menyediakan ruang khusus dan menampilkan judul di baris terpisah pada ponsel. Fokus keyboard menampilkan petunjuk pada tombol ikon yang memiliki judul. Pesan panjang bisa membungkus di panel dan dialog.

**11C · Gerakan.** Framer Motion mengubah opasitas saat dialog, panel, tab dan status simpan berubah. Sorotan singkat menandai item yang dipindah tanpa mengubah koordinat kanvas. Preferensi gerakan terbatas menonaktifkan efek tersebut dan transisi CSS.

**11D · Verifikasi lokal.** Bandingkan tangkapan Chromium dari `5190d34` dengan hasil baru di Chromium dan WebKit. Gunakan `KIRA_VISUAL=1 pnpm test:e2e` dan `KIRA_VISUAL=1 KIRA_BROWSER=webkit pnpm test:e2e` setelah build. Simpan folder `test-results/` sebelum menjalankan browser berikutnya.

- Setiap sesi menghasilkan 24 gambar sintetis untuk dashboard, editor, Evidence Studio, penyusun templat, review dan Settings. Ukuran viewport dalam piksel CSS adalah 1280 × 900, 820 × 1024, 390 × 844 dan 640 × 450. Ukuran terakhir menyimulasikan tata letak pada zoom 200% dari desktop, tanpa mengubah zoom browser secara manual.
- Sebelum dan sesudah perubahan, lebar dokumen atau dialog aktif tetap dalam toleransi satu piksel di semua ukuran. Perbandingan visual menunjukkan ruang status simpan dan jarak tombol toolbar yang lebih konsisten. Tes memeriksa geometri dan perilaku, bukan kesamaan piksel antargambar.
- Alur keyboard membuka review dengan Enter, memeriksa fokus dan gerakan terbatas, lalu menguji Tab dan pengembalian fokus setelah Escape. Alur Studio juga memeriksa hasil sensor pada gambar ekspor.

| Bagian | Pekerjaan | Kriteria selesai |
| --- | --- | --- |
| 11A · Ikon dan tata letak | Audit posisi, ukuran, ketebalan garis dan jarak ikon terhadap teks di sidebar, tombol, input, toolbar dan dialog. | Ikon sejajar secara visual dengan label, tombol ikon punya nama yang terbaca oleh pembaca layar dan area klik minimal 24 × 24 piksel CSS. |
| 11B · Detail komponen | Selaraskan tipografi, spasi, warna, border, tooltip serta tampilan fokus, hover, aktif, nonaktif, memuat, kosong dan gagal. | Label panjang tetap terbaca. Pergantian status autosave dan pesan validasi tidak menggeser kontrol utama. |
| 11C · Framer Motion | Tambahkan transisi singkat pada dialog, panel, tab, pengurutan item dan umpan balik aksi. Hormati `prefers-reduced-motion`. | Mode gerakan terbatas menghilangkan animasi nonesensial. Fokus keyboard, posisi kursor, drag dan koordinat sensor Evidence Studio tetap akurat. |
| 11D · Regresi visual | Bandingkan dashboard, editor, Evidence Studio, template builder, review dan Settings di desktop, tablet dan ponsel. | Periksa Chromium dan WebKit, navigasi keyboard dan zoom 200%. Catat hasil sebelum dan sesudah dengan data sintetis. |

## Fase 12 · Dokumentasi Mintlify

[Konfigurasi Mintlify](site/docs.json) memisahkan panduan [pengguna](site/guides/first-report.mdx) dan [operator](site/operations/install.mdx). Lihat [cara pratinjau](../README.md#documentation) dan [cakupan uji](site/operations/validation.mdx). Contoh lokal memakai data sintetis dengan satu proses Kira yang menulis ke satu database SQLite. [Panduan Vercel](site/operations/vercel.mdx) menjelaskan mode Supabase.

**Verifikasi lokal.** Mint CLI 4.3.206 meloloskan build, validasi dan pemeriksaan tautan. Chromium membuka 15 halaman. Tiga diagram Mermaid berhasil dirender. Latihan restore menghasilkan PDF identik dan menolak sesi lama. [Probe](examples/monitor.py) mendeteksi backup yang terlambat serta server yang dihentikan.

**Batas pengujian.** Runtime standalone diuji dalam container terisolasi memakai image lokal. Build Dockerfile penuh dan pemulihan volume Compose masih perlu diuji. Contoh VM belum dijalankan. Manifest Kubernetes lolos validasi skema 1.32.0. Penggantian Pod dan persistensi PVC masih memerlukan cluster uji.

| Bagian | Isi dan contoh yang harus tersedia |
| --- | --- |
| 12A · Mintlify dan panduan pengguna | Konfigurasi `docs.json`, navigasi, pencarian, pratinjau lokal dan panduan dari setup pemilik sampai ekspor laporan pentest atau bounty. Gunakan screenshot hasil fase 11. |
| 12B · Arsitektur | Diagram Mermaid untuk komponen, batas kepercayaan dan aliran data. Tunjukkan bahwa hanya PNG hasil edit yang meninggalkan browser setelah Apply, lalu alur autosave, finalisasi dan ekspor. |
| 12C · Instalasi dan deployment | Prasyarat Node.js dan pnpm, instalasi lokal, Docker Compose, konfigurasi, volume, pemeriksaan kesehatan, upgrade, rollback dan pemecahan masalah. |
| 12D · Keamanan | Model ancaman, akses pemilik, sesi, pemulihan akun, redaksi bukti, retensi, TLS, penyimpanan rahasia dan respons jika data sensitif terlanjur dibagikan. |
| 12E · Database | ERD SQLite, relasi draf, gambar dan versi final, migrasi skema, backup terenkripsi, verifikasi integritas dan latihan restore ke direktori kosong. |
| 12F · Cloud deployment | Contoh satu VM dengan akses privat, firewall, reverse proxy, HTTPS, disk persisten terenkripsi dan backup di lokasi terpisah. Jelaskan risiko sebelum membuka akses jarak jauh. |
| 12G · Kubernetes | Contoh manifest dengan satu replika, strategi `Recreate`, PVC dengan penguncian berkas yang kompatibel dengan SQLite, konfigurasi, Secret, pemeriksaan kesiapan dan kesehatan serta batas sumber daya. Uji persistensi setelah penggantian Pod. |
| 12H · Monitoring | Pantau ketersediaan, latensi, error, kapasitas disk dan umur backup. Sertakan contoh dashboard, aturan peringatan dan langkah penanganan. Jauhkan isi laporan, identitas klien, bukti dan token dari log serta label metrik. |

**Kriteria selesai.** Jalankan pratinjau Mintlify, validasi tautan dan diagram, lalu ikuti panduan dari instalasi bersih sampai restore. Uji contoh deployment dan simulasi satu gangguan untuk membuktikan peringatan bekerja. Cantumkan versi yang diuji, prasyarat dan batas dukungan tiap lingkungan. Tandai contoh yang belum terverifikasi.

Keputusan tentang publikasi dokumentasi, penyediaan infrastruktur cloud, rilis aplikasi, lisensi proyek dan integrasi situs pribadi diambil terpisah.

## Fase 13 · Deployment pribadi

**Tujuan.** Satu workspace pribadi di Vercel Hobby dengan Supabase Free di Singapura. Mode lokal tetap memakai SQLite. [Panduan deployment](site/operations/vercel.mdx) memuat konfigurasi, aktivasi, DNS, pemulihan dan batas dukungan. Nama akun, kode aktivasi dan identitas project tidak disimpan di repo.

**Implementasi.** Deployment production melalui CLI dari salinan source terpisah, Node 24 dan pnpm 11.25.0. Subdomain khusus menggunakan CNAME Cloudflare dengan DNS only dan TLS Vercel. Tidak ada sinkronisasi otomatis dari Git. Supabase Auth membatasi registrasi ke satu email dan kode aktivasi. Postgres menyimpan satu dokumen JSONB berversi. SQLite di memori menjalankan pemeriksaan per request. Gambar dan file final disimpan di bucket privat.

**Hasil.** HTTPS dan endpoint status merespons 200. Permintaan tanpa sesi untuk gambar, versi dan unduhan ditolak. Hak baca anonim Postgres ditolak. Pengujian Chromium lokal dengan layanan Supabase simulasi mencakup login, pembuatan laporan, finalisasi, unduh PDF, gambar, backup terenkripsi dan logout. Tes adapter mencakup konflik revisi, isolasi request dan integritas file.

**Batas.** Pemilik sudah mengonfirmasi akses ke workspace. Alur laporan sintetis di production belum diuji. Belum ada migrasi otomatis dari SQLite, uji upload besar di production atau pemulihan langsung ke cloud. Tidak ada data pribadi dari instalasi lokal yang dipindahkan.

## Pembaruan akun dan publikasi dokumentasi

[Menu akun](site/guides/first-report.mdx#set-your-report-defaults) membuka profil, keamanan, penyimpanan, dokumentasi dan opsi keluar. Profil menampilkan pratinjau identitas laporan sebelum disimpan. Pengujian Chromium dan WebKit mencakup navigasi keyboard dan pengaturan profil.

**Aplikasi.** Vercel Production memakai `KIRA_SITE_URL` sesuai Site URL yang diatur pemilik di Supabase Auth. Pengujian dengan Supabase simulasi memeriksa tujuan konfirmasi. Tidak ada pendaftaran ulang atau pengiriman email aktivasi di production. Tanpa sesi, halaman masuk dan status cloud dapat dibuka, sedangkan akses gambar ditolak.

**Dokumentasi.** [Kira Solo](https://docs.kira.andrewvirya.me/) terbit di Mintlify dengan CNAME khusus, verifikasi DNS dan HTTPS. Halaman masuk dan menu akun menyediakan tautan melalui `/docs`. Seluruh 16 halaman merespons HTTP 200 dengan judul Kira. Chromium memeriksa pencarian topik, diagram arsitektur dan gambar panduan bukti.

**Pembaruan berikutnya.** Gunakan `docs/site` sebagai sumber. Jalankan [validasi](../README.md#documentation), lalu sinkronkan halaman, aset dan navigasi dengan editor Mintlify. Salinan editor memuat komponen TopicFinder langsung di halaman awal. Tinjau perubahan dan pilih **Publish**. Push Git saja belum memperbarui situs. Periksa beranda dan halaman yang berubah setelah publikasi.

## Fase 14 · Keamanan akun dan sesi

**Cakupan.** Review konfigurasi dan kode untuk deployment solo, termasuk login, cookie, MFA, pencabutan sesi dan aturan akses data. Pengujian memakai data sintetis. Review ini tidak mencakup pentest independen atau penilaian keamanan perangkat pemilik.

| Area | Perubahan dan verifikasi |
| --- | --- |
| MFA Supabase | [Panduan authenticator dan pemulihan](site/operations/security.mdx#enable-an-authenticator) mencakup TOTP, pembatalan dan penggantian perangkat. Pemilik memasangkan perangkat sendiri. Mode SQLite lokal tetap memakai password. |
| Sesi | Kira meminta pencabutan sesi lain ke Supabase. Sesi kedaluwarsa mengembalikan pengguna ke login saat aplikasi dimuat. Respons autentikasi memakai cookie HttpOnly dan kebijakan tanpa cache. |
| Database dan Storage | [Migrasi](../supabase/migrations/20270102000000_session_assurance.sql) memperbarui fungsi pemeriksaan pemilik yang dipakai lima kebijakan. Akses memerlukan sesi Supabase aktif berumur kurang dari 12 jam. Jika ada faktor terverifikasi, sesi dan JWT harus mencapai AAL2. Fungsi menolak akses tanpa identitas. |
| Browser | Kira melarang framing, membatasi izin kamera, mikrofon, geolokasi dan pembayaran, serta memisahkan konteks halaman lintas origin. Header dan penolakan akses MFA anonim diverifikasi pada deployment HTTPS. |

**Pengujian.** Build, typecheck, lint, 35 tes unit dan alur lokal Chromium serta WebKit lulus. Dengan Supabase simulasi di Chromium, pengujian mencakup password salah, pairing, pembatalan, penolakan kode, verifikasi tanpa cookie perantara, pencabutan sesi lain, login kedua, penghapusan faktor, laporan contoh, finalisasi, PDF, gambar, backup dan logout. Audit pnpm atas dependensi production cabang ini tidak melaporkan kerentanan yang diketahui.

**Risiko tersisa.** Pemilik masih perlu menguji pairing dan login kedua dengan perangkat asli. Pastikan akses ke dashboard Supabase tersedia untuk pemulihan. Supabase Security Advisor melaporkan pemeriksaan password bocor belum aktif. Gunakan password unik dari pengelola password. Tabel aktivasi privat sengaja mengaktifkan RLS tanpa kebijakan untuk klien. Akses backend dibatasi melalui fungsi khusus. File yang sudah diunduh dan URL unggah bertanda tangan yang belum kedaluwarsa tidak ikut dicabut.

## Integrasi Grafana dan navigasi dokumentasi

**Monitoring.** [Panduan Grafana](site/operations/grafana.mdx) mencakup aktivasi endpoint opt-in, konfigurasi Prometheus, aturan alert dan dashboard. Panel Settings → Monitoring menampilkan hasil probe sesuai mode dan menyediakan file konfigurasi. Token disimpan oleh operator di lingkungan server dan file kredensial Prometheus. Pengguna dapat memakai [probe JSON](examples/monitor.py) secara terpisah.

**Cakupan verifikasi.** Grafana OSS 11.6.3 mengimpor dashboard dengan Prometheus 2.53.3 di loopback. Tujuh panel menerima data sintetis dari Kira lokal. Tes mencakup perubahan dari workspace kosong ke siap, status bearer, marker backup, dan health check Auth simulasi. Belum ada pengujian penerimaan notifikasi eksternal atau kapasitas Supabase.

**Dokumentasi.** Satu sidebar berisi Installation, Deployment, Self-hosted, Report writing, Architecture & data, Security & recovery, Monitoring dan Reference. URL panduan lama dipertahankan.

**Rilis.** GitHub Actions memeriksa push dan pull request yang menargetkan `rewrite/solo` atau `main`. Periksa hasil job verify dan container untuk commit yang akan dirilis sebelum memajukan `main`.

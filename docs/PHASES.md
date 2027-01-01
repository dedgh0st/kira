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

## Usulan sesudah fase 7

Nomor berikut membantu perencanaan. Urutan dan cakupan masih bisa diubah pemilik.

| Fase | Fokus | Hasil yang diusulkan |
| --- | --- | --- |
| 8 | Review dan QA | Tautkan setiap masalah ke kolom terkait, tinjau perubahan antarversi per ID temuan dan bandingkan hasil retest dengan versi acuan. |
| 9 | Finding Library | Kategori, pencarian, impor dan ekspor templat temuan dengan kontrol agar aset serta bukti klien tetap terpisah. |
| 10 | Kesiapan rilis pribadi | Uji beban dokumen dan gambar, kompatibilitas ekspor pada aplikasi desktop, latihan upgrade dan rollback, pemeriksaan lisensi dependensi. |

Publikasi rilis, lisensi proyek dan integrasi situs pribadi tetap keputusan terpisah.

# kikiBudget

Aplikasi web pengelolaan keuangan pribadi, dioptimalkan untuk tampilan mobile termasuk iPhone SE generasi ke-2.

## Fitur yang tersedia

- Dashboard saldo, pemasukan, pengeluaran, arus kas, dan grafik enam bulan.
- Transaksi pemasukan, pengeluaran, dan transfer antar-akun.
- Manajemen akun dan kategori.
- Anggaran bulanan per kategori.
- Target tabungan dengan akun khusus dan kontribusi melalui transfer.
- Laporan ringkas, tren, dan distribusi pengeluaran.
- Kalender transaksi dan pengingat.
- Ekspor transaksi CSV, backup JSON, dan pemulihan backup JSON.
- Tema gelap, penyamaran nominal, serta pengaturan zona waktu.
- PWA dasar dan cache offline setelah pertama kali dibuka melalui HTTPS/localhost.

## Cara menjalankan di komputer

1. Ekstrak folder `kikiBudget`.
2. Buka terminal di dalam folder tersebut.
3. Jalankan:

   ```bash
   python -m http.server 8000
   ```

4. Buka `http://localhost:8000` di browser.

Jangan hanya membuka `index.html` dengan file:// jika ingin menguji service worker/PWA. Jalankan melalui server lokal.

## Cara memasang di iPhone

1. Publikasikan isi folder ini ke hosting statis yang menyediakan HTTPS, misalnya GitHub Pages, Netlify, atau Cloudflare Pages.
2. Buka alamat HTTPS situs dari Safari di iPhone.
3. Tekan tombol Share, lalu pilih **Add to Home Screen**.
4. Jalankan kikiBudget dari ikon di Home Screen.

## Penyimpanan dan batasan versi ini

- Data disimpan di `localStorage` browser/perangkat yang sedang digunakan.
- Tidak ada backend, akun login, sinkronisasi cloud, atau sinkronisasi antarperangkat pada versi ini.
- Data tidak otomatis masuk ke hosting. Menghapus data situs/browser dapat menghapus data aplikasi.
- Gunakan menu **Pengaturan → Ekspor semua data** secara berkala. File JSON dapat digunakan melalui **Pulihkan cadangan**.
- Jangan gunakan aplikasi ini sebagai satu-satunya catatan keuangan sebelum melakukan backup dan pengujian mandiri.
- File bukti transaksi, recurring transaction otomatis, notifikasi push, serta keamanan berbasis server belum termasuk versi awal.

## Prinsip perhitungan

Saldo akun = saldo awal + pemasukan - pengeluaran + transfer masuk - transfer keluar.

Arus kas bersih = pemasukan - pengeluaran. Transfer antar-akun tidak dihitung sebagai pemasukan atau pengeluaran.

Kontribusi target tabungan direpresentasikan sebagai transfer ke akun tabungan khusus target. Karena itu kontribusi tidak menggandakan total uang yang dimiliki.

# Foto Katalog Stok (`assets/stok/`)

Folder ini menyimpan foto produk ringan untuk tampilan **Stok (Inventori)** dan **Kasir** di Tsamara Florist v2.

## Aturan Penamaan
Gunakan persis kode **`SKU`** produk dari tab `Inventori` dengan ekstensi `.webp`:

- Format: **`{SKU}.webp`**
- Contoh:
  - `TNM-ADN-01.webp` (Adenium)
  - `TNM-AGL-BRS.webp` (Aglonema Bigroy Kecil)
  - `POT-HTM-25.webp` (Pot Hitam Polos D25)
  - `MED-MDT-01.webp` (Media Tanam)

## Spesifikasi Foto (Agar Ringan di HP)
- **Rasio:** Kotak **1:1** (foto asli tanpa perlu hapus background).
- **Ukuran:** **300 × 300 px** sampai **400 × 400 px**.
- **Format:** **WebP**, kualitas **~70%**.
- **Target ukuran file:** **15–30 KB** per foto.

Jika foto untuk suatu SKU belum tersedia di folder ini, aplikasi otomatis menampilkan **ikon placeholder ringan** tanpa broken image icon dan tanpa request ulang berulang.

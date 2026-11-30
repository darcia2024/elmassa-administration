# Serah-Terima: El Massa Web

Dokumen ini buat sesi/akun baru yang mau nerusin perbaikan repo ini. Baca sampai
habis sebelum ngoding — ada beberapa jebakan yang nggak kelihatan dari kode.

**Repo:** https://github.com/darcia2024/elmassa-administration
**Lokasi lokal:** `C:\Users\ASUS\OneDrive\Documents\El Massa Web`
**Stack:** Next.js 16 (App Router, Turbopack) · React 19 · TypeScript · Tailwind · Supabase (Postgres via `pg`)

Ini sistem manajemen travel umrah: paket, kalkulator HPP, booking, pembayaran,
manifest jamaah, laporan. Dipakai staf PT El Massa Tour & Travel.

---

## 1. Hal terpenting: aplikasi ini punya 3 lapisan data

Jangan berasumsi sebuah fitur "jalan" cuma karena halamannya kelihatan lengkap.

| Lapisan | Simpan di | Sinkron antar device | Fitur |
|---|---|---|---|
| **A. Supabase** | Cloud | Ya | Paket, Kalkulator HPP, Seat, Booking (list & buat), Detail booking, Catatan Revisi, UmrahMe, **Login & Staf**, **Dashboard, Manifest, Audit Log Staf** |
| **B. localStorage** | Per browser | Tidak | Pelanggan, Pembayaran, Invoice, Kuitansi, Lisensi |
| **C. Hardcoded** | Nggak disimpan | — | ~20 halaman: Laporan Booking, Jadwal, Dokumen, Pembayaran/form & cicilan, Pengaturan (hak-akses, identitas, layanan, rekening, status-booking), **Pelanggan detail (fake booking history + fake nomor paspor/visa, lihat 6.3)** |

Lapisan C itu tampilan kosong. Contoh: `app/laporan/pendapatan/page.tsx` isinya
`const incomeRows: IncomeRowItem[] = []` — array kosong yang di-hardcode. Mau ada
1000 booking pun laporannya tetap kosong selamanya.

### Cara cepat ngecek lapisan sebuah halaman

```bash
# ganti <halaman> sesuai folder di app/
grep -c 'fetch("/api' app/<halaman>/page.tsx    # >0 berarti lapisan A
grep -c 'localStorage'  app/<halaman>/page.tsx  # >0 berarti lapisan B
```

Hati-hati: sebagian halaman cuma pembungkus yang manggil komponen di file sebelah
(contoh `app/paket/page.tsx` → `app/paket/package-list.tsx`). Cek file `.tsx` lain
di folder yang sama. Path yang mengandung `[bracket]` juga bikin glob bash meleset.

---

## 2. Temuan penting soal database

**Ke-17 tabel dari schema Drizzle SUDAH ADA di Supabase.** Migrasinya pernah
dijalankan. Tabelnya kosong dan **nol kode yang memakainya**:

```
bookings, customers, invoices, payments, receipts, installments, participants,
packages, schedules, schedule_departures, manifest_exports, company_identity,
service_types, bank_accounts, booking_statuses, staff_users, users
```

Yang benar-benar dipakai sekarang cuma 5 tabel ad-hoc yang dibuat lewat
`CREATE TABLE IF NOT EXISTS` di dalam route:

```
published_packages, real_bookings, real_customers, jamaah_accounts, page_revision_notes
```

Plus `staff_users` (tabel Drizzle yang sudah ada, kami tambah 3 kolom password).

**Artinya:** kerjaan nyambungin fitur jauh lebih ringan dari kelihatannya. Nggak
perlu bikin tabel dari nol — tinggal tulis kode yang pakai tabel yang sudah ada.

Cek isi database kapan saja:

```bash
node --env-file=.env.local -e "import('pg').then(async({default:pg})=>{const p=new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:{rejectUnauthorized:false}});const r=await p.query(\"SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY 1\");console.log(r.rows.map(x=>x.table_name).join('\n'));await p.end()})"
```

---

## 3. Yang sudah dikerjakan

Jangan percaya daftar commit manual di sini — dokumen ini sudah pernah ketinggalan
satu commit penuh (fitur Pelanggan tersambung ke Supabase sempat kekerjain tanpa
kecatat di sini sama sekali). Cek langsung:

```bash
git log --oneline -20
```

Ringkasan per 2026-08-04: Pelanggan, Pembayaran + Kuitansi, Invoice + Dokumen, dan
Laporan (Piutang/Pendapatan/Transaksi) semuanya sudah tersambung ke Supabase —
lihat bagian 6.1 di bawah, sudah dicoret.

Ringkasan per 2026-08-05: Dashboard, Booking/Okupansi Seat, Manifest (+ Laporan
Manifest, cetak manifest), dan Audit Log Staf juga sudah tersambung beneran —
lihat 6.1 poin 5. Placeholder "Segera Hadir" buat ketiganya sudah diganti data asli.

Detail yang perlu diingat:

**Kalkulator HPP** (`app/paket/kalkulator/page.tsx`) — mode edit dikendalikan
`?edit=<packageId>` di URL, bukan localStorage. Dulu payload-nya dihapus begitu
dibaca, jadi refresh bikin semua balik template dan publish bikin paket duplikat.
localStorage sekarang cuma cache biar nggak nge-blank saat loading.

**Auth** (`lib/auth/session.ts`, `lib/auth/staff-store.ts`) — password disimpan
sebagai hash scrypt + salt per baris. Token sesi ditandatangani HMAC-SHA256 pakai
Web Crypto (bukan `node:crypto`) supaya bisa diverifikasi di edge runtime tempat
`proxy.ts` jalan. Cookie `httpOnly`, umur 12 jam.

**Guard hapus-massal** (`lib/db/destructive-guard.ts`) — `POST /api/reset-all-data`
dan `DELETE /api/packages?all=true` nolak jalan kecuali `ALLOW_DATA_RESET=true`.
Dulu dua-duanya bisa dipanggil siapa saja tanpa login dan langsung `TRUNCATE`.

---

## 4. Environment

`.env.local` (di-gitignore, jangan pernah di-commit):

```
DATABASE_URL=          # connection string Supabase, WAJIB pooler port 6543
NEXTAUTH_SECRET=       # dipakai nandatangani token sesi, wajib ada
NEXT_PUBLIC_APP_URL=
SUPABASE_URL=                  # https://<project-ref>.supabase.co -- buat dokumen jamaah
SUPABASE_SERVICE_ROLE_KEY=     # service role (BUKAN anon), cuma dipakai server
# SUPABASE_DOCS_BUCKET=dokumen-jamaah
# UMRAHME_ORIGINS=https://...  # origin aplikasi UmrahMe yang boleh panggil /api/pendataan
# ALLOW_DATA_RESET=true        # cuma saat sengaja mau hapus semua data
# INITIAL_ADMIN_PASSWORD=      # password admin pertama saat staff_users masih kosong
```

**Port 6543 (transaction pooler), bukan 5432.** Yang 5432 itu session pooler,
nahan koneksi lebih lama dan gampang bikin kehabisan slot di API route.

**Sinkron dengan UmrahMe.** Batch UmrahMe mengikuti paketnya, akun UmrahMe ditautkan ke profil saat diterbitkan,
dan `participants.document_status` mengikuti kelengkapan profil. Aturannya ada di `docs/INTEGRASI-UMRAHME.md`
(bagian "Yang tersinkron otomatis"); untuk data lama jalankan `scratch/sinkron-umrahme.mjs`.

Kalau muncul `ECIRCUITBREAKER: too many authentication failures`, itu Supabase
lagi nge-block sementara gara-gara percobaan auth gagal berulang. Tunggu beberapa
menit, dan pastikan `DATABASE_URL` benar.

---

## 5. Menjalankan & memverifikasi

```bash
npm run dev        # dev server
npx tsc --noEmit   # typecheck, harus exit 0
npm run build      # build produksi
```

Catatan:
- `npm run build` butuh internet buat narik font Manrope dari Google Fonts. Kalau
  offline, build gagal di `next/font` — itu bukan error kode.
- Turbopack kadang nyangkut nge-cache error parse lama: halaman kelihatan normal
  tapi React nggak hidrasi (tombol nggak bereaksi). Restart dev server.
- Login default: `azriandri@elmassa.com` (dulu `azriandri@elmassa.test`; di produksi sudah diganti). Passwordnya di-seed dari
  `INITIAL_ADMIN_PASSWORD`, default `admin123` — **harus diganti**.

Cara ngetes API cepat tanpa UI — buka DevTools di halaman aplikasi, lalu:

```js
await (await fetch('/api/staff-users')).json()
```

---

## 6. Yang belum dikerjakan, urut prioritas

### 6.1 Nyambungin fitur (pekerjaan utama) — SELESAI per 2026-08-05

Polanya sama tiap fitur: **tabel (sudah ada, atau dimigrasi kalau belum) → API baca
tabel itu → UI dipanggil ke API**. Semua 5 poin di bawah beres — detail & bukti
verifikasi ada di pesan commit masing-masing (`git log`), jangan diringkas ulang di
sini biar nggak basi lagi.

1. ✅ **Pelanggan** — `lib/customers/store.ts`, list + detail halaman.
2. ✅ **Pembayaran + Kuitansi** — `lib/payments/store.ts`, `lib/receipts/store.ts`,
   `lib/installments/store.ts` (Cicilan awalnya nggak punya form input sama sekali,
   dibikinin dari nol). Kuitansi terbit otomatis per pembayaran, terbilang Rupiah asli.
3. ✅ **Invoice & Dokumen** — `lib/invoices/store.ts`. Paid/remaining/status dihitung
   live dari `real_bookings`, nggak disimpan dobel.
4. ✅ **Laporan** (Piutang/Pendapatan/Transaksi) — `lib/reports/store.ts`, dihitung
   dari data 1–3 sesuai saran di atas, bukan tabel sendiri. Margin/HPP ditandain
   "belum tersedia" (bukan angka fiktif) karena nggak ada data cost di Supabase.
5. ✅ **Dashboard, Booking/Okupansi Seat, Manifest, Audit Log Staf — SELESAI per
   2026-08-05.** Detail lengkap ada di pesan commit (`git log`, commit "Wire
   Dashboard, Manifest, and Audit Log to real Supabase data"), ringkasan:
   - **Dashboard** (`app/page.tsx`, `app/api/dashboard/stats/route.ts`) — semua
     angka (omzet, seat, jamaah, tren mingguan) dihitung live, bukan dummy.
   - **Seat** — `target_pax` jadi kolom asli di `published_packages` (dulu
     kekubur di JSONB `costing_data`), tombol simpan kuota di `/paket/seat`
     beneran nge-`PATCH`, bukan cuma `localStorage`.
   - **Manifest** — data per-jamaah (paspor/kontak) yang sebenernya udah
     dikirim form booking dari dulu tapi selalu dibuang si backend, sekarang
     kesimpen ke tabel `participants` (`lib/participants/store.ts`) tiap kali
     booking dibuat. `/manifest`, `/manifest/cetak`, `/laporan/manifest` nampilin
     data itu beneran, bisa diedit inline (visa/tiket/kamar/status dokumen).
   - **Audit Log Staf** (`lib/audit/store.ts`, tabel `activity_log`) — dicatat
     otomatis dari `proxy.ts` tiap mutasi (POST/PATCH/PUT/DELETE) yang lolos
     cek izin RBAC. **Batasannya jujur ditulis di halamannya sendiri**: yang
     kecatet itu "izin lolos", bukan hasil akhir request, dan belum ada
     before/after per field (itu butuh instrumentasi di tiap route, bukan satu
     titik pusat di proxy).
   - Ketemu juga & langsung dibenerin karena nyambung sama kerjaan Manifest:
     form booking (`app/booking/form/page.tsx`) baca daftar paket dari
     `localStorage` doang, bukan `/api/packages` — di browser/device baru yang
     localStorage-nya kosong, dropdown paket cuma nampilin 3 paket fiktif
     hardcode, dan booking yang lahir dari situ nggak nyambung ke paket asli
     manapun (ngerusak Seat & Manifest buat booking itu). Sekarang fetch live
     dulu, localStorage cuma fallback.
6. ✅ **Halaman detail Pelanggan (`app/pelanggan/[id]/page.tsx`) — SELESAI per
   2026-08-05.** Kartu "Dokumen Imigrasi Digital" yang tadinya baca
   `listParticipantsForBooking("book-001")` (booking id hardcode + fallback
   nomor paspor/visa RANDOM tiap reload) dan tabel "Riwayat Booking &
   Transaksi" yang hardcode satu baris (`BK-2407-018`, dst) buat SEMUA
   pelanggan sekarang narik data asli: booking history dari `real_bookings`
   by phone (`listBookingsByPhone` di `lib/bookings/store.ts`), dokumen
   jamaah dari `participants` dicocokin by nama (filter `phone` baru di
   `listParticipants`, `lib/participants/store.ts`). Genuine empty state
   ("Belum ada riwayat booking" / "Belum ada data paspor/visa") kalau
   pelanggan belum punya booking atau bookingnya belum punya data manifest —
   bukan data fiktif. Diverifikasi end-to-end: bikin 2 pelanggan + 3 booking
   + 1 data manifest lewat form & Manifest beneran, cocokin tampilan vs query
   database langsung (kode booking, paket, nominal, status bayar, nomor
   paspor/visa, tanggal berlaku visa) — semua match dan beda antar pelanggan.
   Ketemu juga & langsung dibenerin: `total_amount` dari `real_bookings` itu
   kolom `numeric`, balik dari `pg` sebagai string, jadi `.toLocaleString()`
   langsung di situ diem-diem nggak ngefek (nampilin "Rp 34526744" tanpa titik
   ribuan) — dibungkus `Number(...)` dulu, sama kayak pola yang udah dipakai
   di `app/api/bookings/route.ts`.

Ada 3 route yang masih balikin `source: "dummy"` per 2026-08-05 (angka "26" di sini
sebelumnya udah basi duluan sebelum sesi ini — jangan percaya angka manapun di
dokumen ini tanpa ngecek ulang, sesuai peringatan di atas). Cari semua:

```bash
grep -rl 'source: "dummy"' app/api
```

### 6.1b Database Jamaah & Manifest Otomatis — TAHAP 1 SELESAI per 2026-10-06

Spesifikasi dari pemilik: satu form pendataan jamaah yang diisi dari dua jalur
(UmrahMe & staf kantor), dengan data yang masuk ke satu profil master, status
kelengkapan otomatis, dan 3 manifest (Siskopatuh, check-in domestik,
internasional) yang bisa digenerate tanpa input ulang.

**Tahap 1 (sudah):**
- Tabel `jamaah_profiles` + `jamaah_documents` (`lib/jamaah/`), menu
  **Database Jamaah** (`/jamaah`), dan modul izin baru `jamaah`. Role selain
  Admin Master dapat baris izin `false`, jadi harus diaktifkan di Hak Akses.
- Status (Data Belum Lengkap → Dokumen Belum Lengkap → Siap Diproses → Siap
  Masuk Manifest) dihitung saat dibaca di `lib/jamaah/rules.ts`, tidak disimpan.
- Dokumen disimpan di Supabase Storage bucket private, lewat REST API pakai
  service key (`lib/jamaah/storage.ts`). Jenis berkas dicek dari byte awalnya.
- Jalur jamaah: `/pendataan/<token>` + `/api/pendataan/<token>` (publik,
  dijaga token). Kontrak buat repo UmrahMe ada di `docs/INTEGRASI-UMRAHME.md`.
- `participants.jamaah_id` menautkan peserta booking ke profil master. Tab
  **Manifest → Profil Jamaah** di grup keberangkatan: tautkan otomatis lewat
  paspor, pilih manual, atau buat profil dari data booking. Booking baru juga
  otomatis tertaut kalau paspornya sudah ada di database.
- Form booking dulu mengisi nomor paspor ACAK kalau kolomnya kosong, dan
  nama/paspor/HP karangan di baris peserta tambahan. Sudah dihapus.

**Setup yang harus dijalankan sekali:** isi env `SUPABASE_*` di atas, lalu
`node --env-file=.env.local scratch/add-jamaah-master.mjs` (RPC UmrahMe + RLS)
dan `scratch/buat-bucket-dokumen-jamaah.mjs`. Tabelnya sendiri juga dibuat
otomatis saat runtime (`lib/jamaah/schema.ts`).

**Belum diverifikasi ke database asli.** Waktu dikerjakan, Supabase nolak
koneksi (`tenant/user ... not found`; project kemungkinan ke-pause). UI dan
gerbang auth sudah dites, query SQL belum pernah jalan sungguhan.

**Tahap 2 — Generate Manifest (sudah, 2026-10-06):** grup keberangkatan →
tab Manifest → **Generate Manifest**: pilih jamaah → pilih jenis → pratinjau
→ Download Excel / Cetak-PDF (dialog cetak browser) / Bagikan (Web Share,
fallback unduh). Hanya peserta yang sudah ditautkan ke profil yang bisa
dipilih. Format diambil dari 3 file contoh pemilik:
- **Siskopatuh** = template import Kemenag (.xlsm, 32 kolom, makro VBA,
  dropdown Provinsi→Kabupaten). Versi KOSONG-nya disimpan di
  `lib/manifest/templates/siskopatuh.xlsm` (dibuat dengan
  `scratch/bersihkan-template-siskopatuh.py`, karena file aslinya berisi NIK
  42 jamaah sungguhan). `lib/manifest/siskopatuh.ts` menulis baris langsung
  ke XML Sheet1 lewat jszip, supaya makro & validasi INDIRECT() tidak hilang.
  Daftar pilihan resmi (provinsi, kabupaten, pekerjaan, dll.) ada di
  `lib/jamaah/siskopatuh-lists.ts`, hasil ekstrak dari template yang sama.
- **Domestik** (contoh: manifest Garuda PDF) & **Internasional** (contoh
  .xlsx): kolom sama, dibuat dengan exceljs di `lib/manifest/airline.ts`.
  Titel MR/MRS/MSTR/MISS (infant) dihitung dari umur pada tanggal berangkat;
  keluarga = satu booking, label FAMILY/SUAMI ISTRI bisa dikoreksi di
  pratinjau. PNR diisi staf saat generate.
- Profil jamaah ditambah kolom yang diminta Siskopatuh: nama ayah, nama di
  paspor, provinsi/kabupaten/kecamatan/kelurahan, status nikah, pendidikan,
  pekerjaan. Semuanya (kecuali nama paspor) masuk syarat status lengkap.
- Belum diisi otomatis karena sistem belum menyimpannya: Provider Visa,
  Tanggal Berlaku Visa, Asuransi/Polis, No BPJS (kolom Siskopatuh W, Y,
  AA–AF). Isi manual di Excel kalau dibutuhkan.

### 6.2 Utang teknis & keamanan

- ✅ **Token bisa dicabut — SELESAI per 2026-08-04.** `proxy.ts` sekarang cek
  `staff_users.status` ke DB tiap request lewat `isStaffActive()`
  (`lib/auth/staff-store.ts`), bukan cuma verifikasi tanda tangan token.
  Catatan penting yang sempat salah: dokumen ini sebelumnya bilang `proxy.ts`
  jalan di Edge runtime dan nggak bisa connect DB — itu **asumsi yang nggak
  pernah dicek**, dan salah. Next 16 bikin `proxy.ts` default ke **Node.js
  runtime** (lihat `node_modules/next/dist/docs/.../file-conventions/proxy.md`,
  changelog v16.0.0), jadi `pg`/`getPool()` jalan normal di sana. Fail-closed
  kalau query DB-nya error (anggap nggak aktif) — konsekuensinya satu query
  tiap request ke API yang butuh login, sesuai perkiraan awal di dokumen ini.
  Diverifikasi manual: login → deaktivasi akun langsung di DB (token tetap
  valid & belum expired) → API langsung nolak 401 → reaktivasi → akses balik
  normal.
- **`lib/seed-data/`** — 11 file tersisa (dari 16) setelah Pelanggan/Pembayaran/
  Invoice/Laporan tersambung: `receipts.ts`, `installments.ts`, `invoices.ts`,
  `customer-history.ts`, `staff-users.ts` udah dihapus (nol importer). Sisanya
  (`bookings.ts`, `schedules.ts`, `packages.ts`, `customers.ts`, `payments.ts`,
  dll) masih dipakai `derived.ts` buat Dashboard dan halaman lain yang belum
  disentuh — jangan dihapus sampai halaman itu ikut tersambung.
- **Drizzle vs raw `pg` — DIPUTUSIN: raw `pg` doang.** Nggak ada satupun route
  yang query lewat Drizzle (`lib/db/index.ts` udah dihapus, 0 importer).
  `drizzle-kit` & `drizzle.config.ts` juga udah dibuang — migrasi sekarang raw
  SQL manual ke Supabase, direfleksiin ke `schema.ts` manual sesudahnya (lihat
  komentar di atas `schema.ts`). `schema.ts` sendiri **dipertahankan** cuma
  buat tipe (`$inferSelect`) & dokumentasi bentuk tabel — makanya dependency
  `drizzle-orm` masih ada di `package.json`, cuma `drizzle-kit` yang hilang.
  File SQL lama di `/drizzle` dibiarin sebagai arsip historis, bukan sesuatu
  yang masih dijalanin.
- **Gate auth di halaman masih client-side.** `components/app-shell.tsx` cuma
  ngecek objek di localStorage, jadi orang bisa nyuntik lewat DevTools dan lihat
  UI-nya. Kurang parah sekarang karena API di baliknya beneran dijaga (lihat poin
  role/permission di bawah), tapi idealnya halaman juga divalidasi server-side.
- ✅ **`publicApiPrefixes` di `proxy.ts` — diperketat per 2026-08-05.** `/api/bookings`
  sudah bukan public dari commit sebelumnya. `/api/packages` & `/api/schedules`
  sekarang cuma public buat **GET** (katalog boleh dibrowse tanpa login) —
  sebelumnya prefix-match-nya nggak peduli method, jadi POST/PATCH/DELETE ke
  situ juga ikut lolos tanpa auth (bug yang sama persis kelasnya kayak
  `/api/bookings`, ketauan pas ngerjain sistem role di bawah, langsung dibenerin
  sekalian). `/api/revision-notes` tetep public buat semua method — itu memang
  disengaja.
- ✅ **Role & hak akses sekarang nyata, bukan tampilan — SELESAI per 2026-08-05.**
  `Pengaturan > Staf` dulu cuma bisa milih dari 5 role hardcode, dan field
  "Divisi"/No. HP di form itu fiktif (nggak pernah kekirim ke server, nggak ada
  kolomnya). `Pengaturan > Hak Akses` malah 100% dekorasi — tombol "Simpan" cuma
  nyalain toast doang, nggak ada `fetch` sama sekali, dan nggak ada satupun
  bagian sistem yang beneran ngecek role buat ngebatesin apa pun.

  Sekarang: tabel `roles` + `role_permissions` (lihat `lib/roles/store.ts`), Admin
  Master bisa bikin role bebas dari nol (bukan cuma dari template), matriks
  izinnya kesimpen beneran, dan **dicek di `proxy.ts` di setiap request API** —
  bukan cuma nyembunyiin tombol di UI. Role dibaca fresh dari DB tiap request
  (pola yang sama kayak `isStaffActive` sebelumnya), jadi ganti role staf
  langsung berlaku tanpa nunggu token expire atau re-login. Role "Admin Master"
  dikunci: nggak bisa dihapus, permission-nya nggak bisa diubah (baik lewat UI
  atau langsung ke API) — itu jaga-jaga biar nggak ada yang nggak sengaja
  ngunci semua admin dari Hak Akses. Role custom juga nggak bisa dihapus kalau
  masih ada staf yang pakai.

  Field "Divisi" dan "No. HP" di form staf sekarang beneran nyimpen (kolom
  `division` ditambahin ke `staff_users`, `phone` yang sebelumnya di-hardcode
  string kosong sekarang ikut ke-passing).

  Diverifikasi end-to-end: bikin role custom lewat UI dengan izin terbatas
  (cuma bisa lihat data pelanggan), bikin staf beneran dengan role itu, login
  sebagai staf itu, dan buktiin lewat curl: aksi yang diizinkan (200), aksi yang
  nggak (403) — termasuk modul yang sama sekali nggak dikasih izin. Diuji juga
  ganti role staf langsung di DB tanpa re-login, dan akses berubah instan di
  request berikutnya pakai token yang sama.

### 6.3 Keputusan yang nunggu pemilik (bang Daru)

- **Durasi paket salah di katalog.** Saat publish, `duration` dihitung dari
  `makkahNights + madinahNights` (= "10 Hari"), padahal field "Total Durasi
  Program" di form berisi 12 dan itinerary-nya juga 12 hari. Kartu paket jadi
  kontradiktif. Belum diubah karena ini teks yang dibaca jamaah.
  Lokasi: `app/paket/kalkulator/page.tsx`, di `handleConfirmPublish`.
- **Kartu "Jamaah Terdaftar" di Dashboard (`app/page.tsx`) claim "100% Akun
  UmrahMe Aktif"** tiap kali `customerCount > 0`, nggak peduli berapa akun yang
  beneran aktif. `real_bookings.umrah_me_status` (lihat `app/umrahme/page.tsx`)
  punya data asli buat ini, tinggal dihitung & disambungin ke `/api/dashboard/stats`.
- **Paket Oktober masih pakai kurs 4300.** Template sudah 4780. Kalau paket itu
  mau ikut naik, harus dibuka di mode edit lalu diterbitkan ulang — dan harga
  jualnya naik dari Rp 34.526.744 jadi Rp 35.483.174 (+Rp 956.430/pax).

### 6.4 Kebersihan kredensial — TUGAS PEMILIK, belum beres

- **Rotate password database Supabase.** Password lama ada di git history dan
  nggak bisa dihapus dari sana; rotate satu-satunya cara menutupnya.
- **Revoke token GitHub.** Ada token yang tertanam plaintext di `.git/config`
  repo lokal (`git remote -v` buat lihat). Ganti remote jadi bersih:
  `git remote set-url origin https://github.com/darcia2024/elmassa-administration.git`
- **Set `DATABASE_URL` di hosting** kalau situsnya di-deploy. Tanpa itu semua
  endpoint database balikin 500 setelah commit `49a57c0` ke-deploy.

---

## 7. Konvensi yang dipakai

- Akses database lewat `getPool()` dari `lib/db/connection.ts`. Jangan bikin
  `new Pool()` sendiri, jangan hardcode connection string.
- Route baru ikut pola `ensureTable()` yang sudah ada, atau pakai tabel Drizzle
  yang sudah tersedia.
- Balikin `{ data, meta }` buat sukses dan `{ error, fields? }` buat gagal —
  itu bentuk yang sudah dipakai route lain.
- Jangan pernah kirim `password_hash` / `password_salt` ke klien.
- **Verifikasi pakai nilai yang beda dari default.** Ini penting: pernah ada bug
  kelewat karena nilai tersimpan kebetulan sama persis dengan nilai template
  (kurs 4300, harga koper 450.000), jadi "kemuat dari database" dan "balik ke
  template" nggak bisa dibedakan. Selalu tes pakai angka yang mencolok.

---

## 8. Kalimat pembuka buat sesi baru

> Gue mau lanjutin perbaikan repo sistem manajemen travel El Massa di
> `C:\Users\ASUS\OneDrive\Documents\El Massa Web`. Baca `HANDOFF.md` di root repo
> dulu — isinya kondisi terkini, apa yang udah dibenerin, dan daftar kerjaan yang
> belum. Habis baca, lanjut ke bagian 6.1 nomor 1 (nyambungin fitur Pelanggan ke
> Supabase).

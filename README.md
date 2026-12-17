# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Registrasi Pejabat dan tiket Discord otomatis

Tab **REGISTRASI PEJABAT** menerima: nama Roblox, pangkat Roblox, link akun Roblox, dan jabatan yang ingin diisi.
Setelah dikirim, Edge Function `register-official` menyimpan data lalu bot Discord membuat channel tiket privat dan menuliskan format sesuai isian.
Daftar pangkat dan jabatan di form diambil dari menu pengaturan opsi personel (`personnel_field_options`).

Pengaturan satu kali:
1. **Buat bot**: https://discord.com/developers/applications > New Application > Bot > Reset Token (salin). Tidak butuh intent khusus; aktifkan *Server Members Intent* hanya jika ingin pendaftar otomatis ditambahkan ke tiket lewat username Discord.
2. **Undang bot** ke server: OAuth2 > URL Generator, scope `bot`, izin: Manage Channels, Manage Roles, View Channels, Send Messages, Embed Links, Read Message History.
3. **Ambil ID** (Discord > Pengaturan > Lanjutan > Mode Developer, lalu klik kanan > Salin ID): server, role staff yang boleh melihat tiket, dan kategori channel untuk tiket (opsional).
4. **Simpan rahasia** (jangan pernah menaruh token di kode atau repo):
   `supabase secrets set DISCORD_BOT_TOKEN=... DISCORD_GUILD_ID=... DISCORD_STAFF_ROLE_ID=... DISCORD_TICKET_CATEGORY_ID=...`
5. **Buat tabel**: jalankan `supabase/migrations/20261214120000_official_registrations.sql` (atau `supabase db push`).
6. **Deploy fungsi**: `supabase functions deploy register-official`.

Bila Discord gagal (token salah, izin kurang), data pendaftar tetap tersimpan dengan status `ticket_failed` dan pendaftar diberi tahu bahwa panitia akan membuka tiket manual.
Perlindungan: validasi ketat, pembatasan 5 pendaftaran per IP per jam, satu pendaftaran per username Roblox per 24 jam, jebakan bot, dan mention `@everyone` dari input tidak bisa aktif.

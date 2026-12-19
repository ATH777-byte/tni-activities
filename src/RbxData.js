// DATA CONTOH: seluruh data di folder ini hanya contoh tampilan. Tidak berasal dari Roblox, Discord, maupun Supabase.
export const SAMPLE_NOTICE = 'Data contoh. Tampilan ini belum terhubung ke backend, Supabase, Discord Bot, maupun Roblox.'

export const RANKS = ['Warga Negara Indonesia', 'Prajurit', 'Bintara', 'Perwira Pertama', 'Perwira Menengah', 'Perwira Tinggi', 'Markas Besar TNI']

export const GROUPS = [
  { id: 'g1', name: 'RIMF Markas Besar TNI', gid: '10000001', members: 1284, status: 'bound', bindAll: true, updated: '18 Des 2026, 08:16', ranks: RANKS.map((name, i) => ({ rank: i + 1, name, matched: i !== 3 })) },
  { id: 'g2', name: 'RIMF Government Republic Indonesia', gid: '10000002', members: 5120, status: 'bound', bindAll: true, updated: '18 Des 2026, 08:16', ranks: ['Warga Negara Indonesia', 'ASN', 'Pejabat Daerah', 'Menteri', 'Presiden'].map((name, i) => ({ rank: i + 1, name, matched: i < 4 })) },
  { id: 'g3', name: 'Indonesian Activities Community', gid: '10000003', members: 342, status: 'pending', bindAll: false, updated: '17 Des 2026, 21:40', ranks: ['Member', 'Staff', 'Administrator'].map((name, i) => ({ rank: i + 1, name, matched: i === 0 })) },
]

const R = ['rreell', 'Rellzzvz', 'GarudaPatih', 'NusantaraX', 'BhinnekaID', 'MerdekaRBX', 'PancasilaYT', 'SabangMerauke', 'KomodoRider', 'NusaKita', 'BorneoStar', 'JawaDwipa', 'SriwijayaRB', 'MajapahitX']
const D = ['rreell_', 'rellzzvz', 'garuda.patih', 'nusantara_x', 'bhinneka.id', 'merdeka_rbx', 'pancasila_yt', 'sabang.merauke', 'komodo_rider', 'nusa.kita', 'borneo_star', 'jawa.dwipa', 'sriwijaya_rb', 'majapahit_x']
const STATUS = ['verified', 'verified', 'verified', 'pending', 'verified', 'failed', 'verified', 'verified', 'pending', 'verified', 'verified', 'failed', 'verified', 'verified']

export const ACCOUNTS = R.map((robloxName, i) => {
  const rank = RANKS[(i * 3) % RANKS.length]
  return {
    id: 'a' + (i + 1), robloxName, robloxId: String(8118647295 - i * 3719), discordName: D[i], discordId: String(1336275643255492628 - i * 91337).slice(0, 19),
    mainGroup: GROUPS[i % 2].name, otherGroups: i % 3 === 0 ? ['Indonesian Activities Community'] : [], rank, status: STATUS[i],
    lastSync: '18 Des 2026, ' + String(8 + (i % 4)).padStart(2, '0') + ':' + String((i * 7) % 60).padStart(2, '0'),
    verifiedAt: STATUS[i] === 'verified' ? (10 + (i % 8)) + ' Des 2026, 1' + (i % 10) + ':20' : '-',
    groups: [{ name: GROUPS[i % 2].name, gid: GROUPS[i % 2].gid, rank }, ...(i % 3 === 0 ? [{ name: 'Indonesian Activities Community', gid: '10000003', rank: 'Member' }] : [])],
    discordRoles: ['[' + rank.split(' ')[0].toUpperCase().slice(0, 5) + '] ' + rank, '[WNI] Warga Negara Indonesia'],
    syncHistory: [
      { time: '18 Des 2026, 08:16', result: 'ok', note: 'Role Discord sesuai dengan rank Roblox.' },
      { time: '17 Des 2026, 20:02', result: i % 5 === 0 ? 'error' : 'ok', note: i % 5 === 0 ? 'Role Discord untuk rank ini tidak ditemukan.' : 'Role Discord sesuai dengan rank Roblox.' },
      { time: '15 Des 2026, 11:45', result: 'ok', note: 'Sinkronisasi awal setelah verifikasi.' },
    ],
    rankHistory: [
      { time: '16 Des 2026, 09:30', from: RANKS[Math.max(0, (i * 3) % RANKS.length - 1)], to: rank, by: 'Administrator (contoh)' },
      { time: '10 Des 2026, 14:05', from: 'Guest', to: RANKS[Math.max(0, (i * 3) % RANKS.length - 1)], by: 'Sistem (contoh)' },
    ],
  }
})

const TYPES = ['Verification', 'Sync', 'Group Binding', 'Unlink', 'Settings']
const DESC = ['Akun Roblox dihubungkan ke Discord.', 'Sinkronisasi role Discord dijalankan.', 'Group Roblox diikat ke server.', 'Akun diputus dari Discord.', 'Pengaturan diperbarui.']
export const AUDIT = Array.from({ length: 32 }, (_, i) => {
  const t = i % 5
  return { id: 'l' + i, time: '18 Des 2026, ' + String(9 - Math.floor(i / 8)).padStart(2, '0') + ':' + String(59 - (i * 7) % 60).padStart(2, '0'), discord: D[i % D.length], roblox: R[i % R.length], type: TYPES[t], description: DESC[t], status: i % 7 === 0 ? 'failed' : i % 4 === 0 ? 'pending' : 'ok' }
})
export const AUDIT_TYPES = TYPES

export const VERIFY_HISTORY = [
  { id: 'v1', time: '18 Des 2026, 08:10', roblox: 'rreell', discord: 'rreell_', status: 'verified', note: 'Contoh: verifikasi berhasil.' },
  { id: 'v2', time: '17 Des 2026, 19:32', roblox: 'NusaKita', discord: 'nusa.kita', status: 'pending', note: 'Contoh: menunggu kode.' },
  { id: 'v3', time: '17 Des 2026, 16:05', roblox: 'JawaDwipa', discord: 'jawa.dwipa', status: 'failed', note: 'Contoh: kode tidak cocok.' },
  { id: 'v4', time: '16 Des 2026, 10:44', roblox: 'KomodoRider', discord: 'komodo_rider', status: 'pending', note: 'Contoh: menunggu kode.' },
]

export const SYNC_HISTORY = [
  { id: 's1', time: '18 Des 2026, 08:16', scope: 'Semua group', result: 'ok', note: '12 akun diproses, 11 sesuai, 1 perlu diperiksa.' },
  { id: 's2', time: '17 Des 2026, 20:02', scope: 'RIMF Markas Besar TNI', result: 'error', note: 'Role Discord untuk rank "Perwira Pertama" tidak ditemukan.' },
  { id: 's3', time: '16 Des 2026, 08:00', scope: 'Semua group', result: 'ok', note: '12 akun diproses, seluruhnya sesuai.' },
]

export const PERMISSIONS = ['Lihat akun', 'Unlink akun', 'Kelola group', 'Jalankan sinkronisasi', 'Ubah pengaturan']
export const ADMIN_ROLES = [
  { name: 'Owner', locked: true, grants: [true, true, true, true, true] },
  { name: 'Administrator', locked: false, grants: [true, true, true, true, false] },
  { name: 'Moderator', locked: false, grants: [true, false, false, true, false] },
]

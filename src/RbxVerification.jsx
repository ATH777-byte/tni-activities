import { Hero, Panel, Badge } from './RbxUi.jsx'
export default function Verification({ accounts = [] }) {
 const verified=accounts.filter(a=>a.status==='verified')
 return <>
  <Hero kicker="PENGHUBUNG AKUN" title="Verification" desc="Alur penghubungan akun dijalankan melalui perintah /verify di Discord dan pemeriksaan Staff." />
  <div className="rbx-cols"><Panel title="Alur Penghubungan" subtitle="Tidak ada formulir verifikasi duplikat di dashboard."><ol className="rbx-steps"><li><b>Anggota menjalankan /verify</b><span>Bot mengenali identitas Discord secara otomatis.</span></li><li><b>Anggota mengisi username Roblox</b><span>Melalui tautan pribadi yang dibuat bot.</span></li><li><b>Staff memeriksa pengajuan</b><span>Keputusan persetujuan dilakukan melalui Discord.</span></li><li><b>Akun masuk ke database</b><span>Setelah disetujui, akun muncul di Linked Accounts.</span></li></ol></Panel>
  <Panel title="Akun Terverifikasi" subtitle={verified.length+' akun telah disetujui'}>{verified.length?verified.map(a=><div className="rbx-feed" key={a.id}><b>{a.robloxName}</b><span>{a.discordName}</span><Badge status="verified"/></div>):<p className="rbx-note">Belum ada akun terverifikasi yang dapat ditampilkan.</p>}</Panel></div>
 </>
}

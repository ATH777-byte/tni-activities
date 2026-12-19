import { Hero, Panel, Badge } from './RbxUi.jsx'
export default function Verification({ accounts = [] }) {
 const verified=accounts.filter(a=>a.status==='verified')
 return <>
  <Hero kicker="PENGHUBUNG AKUN" title="Verification" desc="Anggota menghubungkan akun dengan memasukkan username Roblox. Data langsung tersimpan tanpa OAuth dan tanpa persetujuan Staff." />
  <div className="rbx-cols"><Panel title="Alur Penghubungan" subtitle="Proses otomatis; Staff hanya memantau data akun."><ol className="rbx-steps"><li><b>Anggota menjalankan /verify</b><span>Bot mengenali identitas Discord dan membuat tautan pribadi.</span></li><li><b>Anggota memasukkan username Roblox</b><span>Sistem mencari username melalui Roblox API dan mengambil User ID akun.</span></li><li><b>Akun langsung disimpan</b><span>Username Roblox langsung dikaitkan dengan akun Discord tanpa persetujuan Staff.</span></li><li><b>Anggota menjalankan /verify kembali</b><span>Bot membaca Group Bind, lalu memperbarui rank, role, dan nickname Discord.</span></li></ol></Panel>
  <Panel title="Akun Terhubung" subtitle={verified.length+' akun telah cocok dengan Group Bind'}>{verified.length?verified.map(a=><div className="rbx-feed" key={a.id}><b>{a.robloxName}</b><span>{a.discordName}</span><Badge status="verified"/></div>):<p className="rbx-note">Belum ada akun yang cocok dengan Group Bind untuk ditampilkan.</p>}</Panel></div>
 </>
}

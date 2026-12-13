
import { useState } from 'react'
import './App.css'

const staffMenus = [
  'Ringkasan',
  'Daily Activities',
  'Kalender',
  'Riwayat Review',
  'Pendaftaran',
]

function App() {
  const [page, setPage] = useState('home')
  const [staffPage, setStaffPage] = useState('Ringkasan')
  const [showLogin, setShowLogin] = useState(false)

  const goTo = (target) => {
    setPage(target)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <main className="portal">
      <div className="top-strip">
        MABES TNI ◆ TERPADU · TERTIB · TERUKUR ◆ DAILY ACTIVITIES CHECK
      </div>

      <header className="navbar">
        <button className="brand" onClick={() => goTo('home')}>
          <img
            src="https://cdn.discordapp.com/attachments/0/0/logo.png"
            alt=""
            onError={(e) => { e.currentTarget.style.display = 'none' }}
          />
          <span>
            <strong>MABES TNI</strong>
            <small>DAILY ACTIVITIES CHECK</small>
          </span>
        </button>

        <nav>
          <button onClick={() => goTo('home')}>BERANDA</button>
          <button onClick={() => goTo('daily')}>DAILY ACTIVITIES</button>
          <button onClick={() => goTo('status')}>CEK STATUS</button>
          <button className="staff-button" onClick={() => setShowLogin(true)}>
            PANEL STAFF
          </button>
        </nav>
      </header>

      <div className="mobile-nav">
        <button onClick={() => goTo('home')}>⌂ Beranda</button>
        <button onClick={() => goTo('daily')}>＋ Daily</button>
        <button onClick={() => goTo('status')}>⌕ Cek Status</button>
        <button onClick={() => setShowLogin(true)}>▤ Staff</button>
      </div>

      {page === 'home' && (
        <>
          <section className="hero">
            <div className="hero-copy">
              <span className="eyebrow">01 / SISTEM PENCATATAN AKTIVITAS</span>
              <p className="hero-kicker">TENTARA NASIONAL INDONESIA</p>
              <h1>Disiplin dalam<br />setiap aktivitas.</h1>
              <p className="hero-description">
                Portal pendataan anggota dan pelaporan aktivitas harian
                dalam satu sistem terintegrasi.
              </p>
              <button className="primary-button" onClick={() => goTo('daily')}>
                MULAI DAILY ACTIVITIES ↗
              </button>
            </div>
            <div className="hero-art">
              <div className="hero-emblem">TNI</div>
              <span>TERPADU · TERTIB · TERUKUR</span>
              <small>PORTAL ADMINISTRASI INTERNAL</small>
            </div>
          </section>

          <section className="ticker">
            MABES TNI ◆ TERPADU · TERTIB · TERUKUR ◆ DAILY ACTIVITIES CHECK ◆ DISIPLIN DALAM SETIAP AKTIVITAS
          </section>

          <DailySection />
          <StatusSection />
        </>
      )}

      {page === 'daily' && <DailySection />}
      {page === 'status' && <StatusSection />}

      {page === 'staff' && (
        <section className="staff-area">
          <div className="section-heading">
            <span className="eyebrow">AREA TERBATAS / OPERATOR</span>
            <h1>Panel Staff.</h1>
            <p>Verifikasi pendaftaran anggota melalui satu sistem terpadu.</p>
          </div>

          <div className="staff-layout">
            <aside className="staff-sidebar">
              {staffMenus.map((item, index) => (
                <button
                  key={item}
                  className={staffPage === item ? 'selected' : ''}
                  onClick={() => setStaffPage(item)}
                >
                  0{index + 1} &nbsp; {item}
                </button>
              ))}
              <button onClick={() => setStaffPage('Administrasi')}>
                ＋ Administrasi
              </button>
            </aside>

            <div className="staff-content">
              <span className="eyebrow">DASHBOARD / IKHTISAR</span>
              <h2>{staffPage}</h2>
              <p>Pantau kondisi laporan dan pendaftaran dari satu tampilan.</p>

              {staffPage === 'Ringkasan' && (
                <>
                  <div className="stat-grid">
                    {['Seluruh Pendaftaran', 'Menunggu', 'Disetujui', 'Ditolak'].map((x) => (
                      <div className="stat-card" key={x}>
                        <small>{x.toUpperCase()}</small>
                        <strong>—</strong>
                      </div>
                    ))}
                  </div>
                  <div className="staff-card">
                    <h3>Notifikasi laporan baru</h3>
                    <p>Pemantauan otomatis aktif selama Panel Staff dibuka.</p>
                    <span>0 BARU</span>
                  </div>
                  <div className="staff-card">
                    <h3>Aktivitas Laporan</h3>
                    <p>Tren laporan tujuh hari terakhir akan ditampilkan di sini.</p>
                  </div>
                </>
              )}

              {staffPage === 'Daily Activities' && (
                <StaffTable title="Laporan Daily Activities" columns="NO. | DISCORD | ROBLOX | KESATUAN | AKTIVITAS | TANGGAL | STATUS | TINDAKAN" />
              )}

              {staffPage === 'Kalender' && (
                <div className="staff-card">
                  <h3>Kalender Daily Activities</h3>
                  <p>Pilih tanggal untuk melihat laporan yang masuk pada hari tersebut.</p>
                </div>
              )}

              {staffPage === 'Riwayat Review' && (
                <StaffTable title="Riwayat Review" columns="TANGGAL | DISCORD / ROBLOX | HASIL | CATATAN | STAFF" />
              )}

              {staffPage === 'Pendaftaran' && (
                <StaffTable title="Data Pendaftaran" columns="NO. | DISCORD | ROBLOX | LINK PROFIL | KESATUAN | STATUS | TINDAKAN" />
              )}

              {staffPage === 'Administrasi' && (
                <div className="staff-card">
                  <h3>Administrasi Akun</h3>
                  <p>Pengelolaan akun Staff, reset password, dan Activity Log Admin.</p>
                  <p>Fitur ini akan dihubungkan ke sistem autentikasi.</p>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {showLogin && (
        <div className="modal-backdrop" onClick={() => setShowLogin(false)}>
          <form
            className="login-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault()
              alert('Autentikasi Staff belum diaktifkan. Panel hanya dapat dibuka setelah sistem login dan hak akses terhubung.')
            }}
          >
            <button type="button" className="close-modal" onClick={() => setShowLogin(false)}>×</button>
            <span className="eyebrow">AKSES TERBATAS / STAFF</span>
            <h2>Login Staff.</h2>
            <p>Masuk menggunakan akun Staff atau Admin yang telah diberi izin.</p>
            <label>EMAIL</label>
            <input type="email" placeholder="Email operator" required />
            <label>KATA SANDI</label>
            <input type="password" placeholder="Kata sandi" required />
            <button className="primary-button" type="submit">MASUK KE PANEL</button>
            <small>Login sementara hanya tampilan. Autentikasi belum aktif.</small>
          </form>
        </div>
      )}

      <footer className="footer">
        <strong>MABES TNI</strong>
        <span>© 2026 TNI DAILY ACTIVITIES CHECK</span>
        <span>TERPADU · TERTIB · TERUKUR</span>
      </footer>
    </main>
  )
}

function DailySection() {
  return (
    <section className="content-section" id="daily">
      <span className="eyebrow">02 / PELAPORAN AKTIVITAS HARIAN</span>
      <h2>Isi Daily Activities.</h2>
      <p>Isi identitas yang telah disetujui dan tuliskan aktivitas hari ini.</p>

      <form className="portal-form" onSubmit={(e) => {
        e.preventDefault()
        alert('Formulir siap. Database belum dihubungkan.')
      }}>
        <label>NAMA DISCORD<input required placeholder="Masukkan nama Discord" /></label>
        <label>NAMA ROBLOX<input required placeholder="Masukkan username Roblox" /></label>
        <label>LINK ID / PROFIL ROBLOX<input required type="url" placeholder="https://www.roblox.com/users/..." /></label>
        <label>KESATUAN
          <select required defaultValue="">
            <option value="" disabled>Pilih kesatuan</option>
            <option>TNI AD</option>
            <option>TNI AL</option>
            <option>TNI AU</option>
          </select>
        </label>
        <label>AKTIVITAS HARI INI<textarea required rows="5" placeholder="Tuliskan aktivitas hari ini..." /></label>
        <label className="check-label">
          <input type="checkbox" required />
          Saya memastikan seluruh data yang dimasukkan benar.
        </label>
        <button className="primary-button">KIRIM DAILY ACTIVITIES ↗</button>
      </form>
      <p className="section-note">PELAPORAN TANPA LOGIN ANGGOTA · SATU LAPORAN SETIAP HARI · WIB</p>
      <p className="muted-note">Staff akan memeriksa data identitas dan isi laporan. Setiap akun Roblox dapat mengirim satu laporan per hari.</p>
    </section>
  )
}

function StatusSection() {
  return (
    <section className="content-section status-section">
      <span className="eyebrow">03 / LAYANAN INFORMASI ANGGOTA</span>
      <p className="section-kicker">TNI · DAILY ACTIVITIES CHECK</p>
      <h2>Cek Status Pendaftaran.</h2>
      <p>Periksa perkembangan pengajuan keanggotaan Anda menggunakan data yang sama persis saat mendaftar.</p>

      <form className="portal-form" onSubmit={(e) => {
        e.preventDefault()
        alert('Pengecekan status akan aktif setelah database terhubung.')
      }}>
        <label>NAMA DISCORD<input required placeholder="Nama Discord saat mendaftar" /></label>
        <label>NAMA ROBLOX<input required placeholder="Username Roblox" /></label>
        <label>ID ROBLOX<input required placeholder="Contoh: 123456789" /></label>
        <label>MATRA
          <select required defaultValue="">
            <option value="" disabled>Pilih matra</option>
            <option>TNI AD</option>
            <option>TNI AL</option>
            <option>TNI AU</option>
          </select>
        </label>
        <button className="primary-button">PERIKSA STATUS ↗</button>
      </form>
      <div className="privacy-note">
        <strong>PRIVASI DATA</strong>
        <p>Pencarian hanya menampilkan status pengajuan. Catatan internal dan data anggota lainnya tidak ditampilkan.</p>
      </div>
    </section>
  )
}

function StaffTable({ title, columns }) {
  return (
    <div className="staff-card">
      <h3>{title}</h3>
      <p>Data akan ditampilkan setelah Staff berhasil masuk dan database terhubung.</p>
      <div className="table-placeholder">{columns}</div>
      <p className="muted-note">Belum ada data untuk ditampilkan.</p>
    </div>
  )
}

export default App

import { motion } from 'motion/react'

const services = [
  { number: '01', title: 'Daily activities', description: 'Kirim laporan kegiatan secara terstruktur dan pantau proses peninjauannya.', action: 'BUAT LAPORAN', page: 'daily', className: 'national-service--primary' },
  { number: '02', title: 'Kehadiran', description: 'Catat kehadiran dengan identitas akun yang terverifikasi.', action: 'ISI ABSENSI', page: 'attendance', className: '' },
  { number: '03', title: 'Rekrutmen', description: 'Tinjau pembukaan rekrutmen dan lengkapi proses pendaftaran.', action: 'LIHAT INFORMASI', page: 'recruitment', className: '' },
  { number: '04', title: 'Pendaftaran pengelola', description: 'Ajukan diri untuk berkontribusi dalam pengelolaan layanan.', action: 'PELAJARI PROSES', page: 'official', className: '' },
]

export default function StrategicHome({ onStart, onNavigate, onStaff }) {
  return (
    <main className="national-home">
      <section className="national-hero" aria-labelledby="national-hero-title">
        <div className="national-hero__ambient" aria-hidden="true"><span /><span /><span /></div>
        <div className="national-hero__topline">
          <span>INDONESIAN ACTIVITIES</span>
          <span>PORTAL LAYANAN DIGITAL / 2026</span>
        </div>
        <div className="national-hero__grid">
          <div className="national-hero__copy">
            <div className="national-eyebrow"><span className="national-eyebrow__line" /> PORTAL TERPADU INDONESIAN ACTIVITIES</div>
            <h1 id="national-hero-title">Satu sistem.<br /><em>Kontribusi terukur.</em></h1>
            <p className="national-hero__lead">Pusat layanan digital untuk pelaporan aktivitas, pencatatan kehadiran, dan pengelolaan keanggotaan. Dirancang agar setiap proses berjalan jelas, tertib, dan terdokumentasi.</p>
            <div className="national-hero__actions">
              <button className="national-button national-button--primary" onClick={onStart}>MULAI BUAT LAPORAN</button>
              <button className="national-button national-button--quiet" onClick={() => onNavigate('attendance')}>CATAT KEHADIRAN</button>
            </div>
            <div className="national-hero__status"><span className="national-status-dot" /> LAYANAN PUBLIK TERSEDIA <span className="national-status-divider" /> AKSES TERBUKA</div>
          </div>
          <aside className="national-hero__identity" aria-label="Identitas Indonesian Activities">
            <div className="national-identity__frame">
              <div className="national-identity__halo" />
              <img src={import.meta.env.BASE_URL + 'logo-mabes.png'} alt="Lambang Indonesian Activities" />
            </div>
            <div className="national-identity__caption">
              <span className="national-identity__index">IA / 001</span>
              <div><strong>INDONESIAN ACTIVITIES</strong><small>INTEGRATED SERVICE PORTAL</small></div>
            </div>
          </aside>
        </div>
        <div className="national-hero__footer"><span>TERTIB ADMINISTRASI / TRANSPARAN / TERDOKUMENTASI</span><span>GULIR UNTUK MENJELAJAH</span></div>
      </section>

      <section className="national-services" aria-labelledby="national-services-title">
        <div className="national-section-intro">
          <div><span className="national-section-kicker">PUSAT LAYANAN</span><h2 id="national-services-title">Akses layanan<br />dalam satu alur.</h2></div>
          <p>Temukan layanan yang dibutuhkan melalui struktur yang ringkas. Setiap layanan memiliki tujuan dan langkah yang dijelaskan sebelum data dikirim.</p>
        </div>
        <div className="national-services__grid">
          <article className="national-service national-service--overview">
            <span className="national-service__eyebrow">SISTEM TERINTEGRASI</span>
            <strong>Empat layanan utama, satu pusat kendali.</strong>
            <p>Gunakan portal sesuai kebutuhan dan lanjutkan proses tanpa berpindah platform.</p>
            <button onClick={onStaff}>AKSES PANEL PENGELOLA</button>
          </article>
          {services.map((service, index) => (
            <motion.button
              key={service.number}
              type="button"
              className={`national-service ${service.className}`}
              onClick={() => onNavigate(service.page)}
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.18 }}
              transition={{ duration: 0.45, delay: index * 0.055 }}
            >
              <span className="national-service__top"><small>{service.number} / 04</small><i aria-hidden="true" /></span>
              <span className="national-service__body"><strong>{service.title}</strong><span>{service.description}</span></span>
              <span className="national-service__action">{service.action}</span>
            </motion.button>
          ))}
        </div>
      </section>

      <section className="national-process" aria-labelledby="national-process-title">
        <div className="national-process__heading">
          <span className="national-section-kicker">PROSEDUR LAYANAN</span>
          <h2 id="national-process-title">Proses yang jelas<br />dari awal hingga akhir.</h2>
          <p>Setiap pengajuan mengikuti alur yang konsisten agar informasi mudah diperiksa dan ditindaklanjuti.</p>
        </div>
        <div className="national-process__steps">
          <article><span>01</span><div><strong>Pilih layanan</strong><p>Tentukan jenis proses yang sesuai dengan kebutuhan.</p></div></article>
          <article><span>02</span><div><strong>Lengkapi data</strong><p>Masukkan identitas dan informasi secara akurat.</p></div></article>
          <article><span>03</span><div><strong>Kirim dan pantau</strong><p>Data diteruskan ke sistem untuk dicatat atau ditinjau.</p></div></article>
        </div>
      </section>

      <section className="national-contact">
        <div><span className="national-section-kicker">INDONESIAN ACTIVITIES</span><h2>Administrasi yang tertata dimulai dari satu langkah.</h2></div>
        <button className="national-button national-button--primary" onClick={onStart}>BUAT LAPORAN AKTIVITAS</button>
      </section>
    </main>
  )
}

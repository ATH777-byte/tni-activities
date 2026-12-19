import { motion } from 'motion/react'

const services = [
  { number: '01', title: 'Daily Activities', description: 'Kirim laporan kegiatan dan pantau proses peninjauannya.', action: 'BUAT LAPORAN', page: 'daily', icon: '01' },
  { number: '02', title: 'Kehadiran', description: 'Catat kehadiran dengan akun yang sudah terverifikasi.', action: 'ISI ABSENSI', page: 'attendance', icon: '02' },
  { number: '03', title: 'Rekrutmen', description: 'Lihat informasi pembukaan dan proses pendaftaran.', action: 'LIHAT INFORMASI', page: 'recruitment', icon: '03' },
  { number: '04', title: 'Jabatan', description: 'Informasi dan proses pengajuan jabatan.', action: 'PELAJARI', page: 'official', icon: '04' },
]

export default function StrategicHome({ onStart, onNavigate, onStaff }) {
  return (
    <div className="national-home">
      <section className="national-hero national-hero--reference" aria-labelledby="national-hero-title">
        <div className="national-hero__ambient" aria-hidden="true"><span /><span /><span /><i /><i /></div>
        <div className="national-hero__topline"><span>INDONESIAN ACTIVITIES</span><span>PORTAL LAYANAN DIGITAL / 2026</span></div>
        <div className="national-hero__grid">
          <div className="national-hero__copy">
            <div className="national-eyebrow"><span className="national-eyebrow__line" /> PORTAL TERPADU INDONESIAN ACTIVITIES</div>
            <h1 id="national-hero-title">BERSATU MEMBANGUN<br/><em>NEGERI</em></h1>
            <p className="national-hero__lead">PORTAL DIGITAL NASIONAL UNTUK SELURUH INDONESIA</p>
            <div className="national-hero__actions">
              <button className="national-button national-button--primary" onClick={onStart}>LIHAT PROGRAM KAMI</button>
            </div>
          </div>
        </div>
        <div className="national-hero__footer"><span>INDONESIAN ACTIVITIES</span><span>PLATFORM DIGITAL NASIONAL</span></div>
      </section>
      <section className="national-services national-services--floating" aria-label="Layanan utama">
        <div className="national-services__grid">
          {services.map((service, index) => (
            <motion.button key={service.number} type="button" className="national-service national-service--reference" onClick={() => onNavigate(service.page)} initial={{ opacity: 0, y: 22 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.18 }} transition={{ duration: 0.45, delay: index * 0.07 }}>
              <span className="national-service__top"><small>{service.title.toUpperCase()}</small><i aria-hidden="true" /></span>
              <span className="national-service__icon" aria-hidden="true">{service.icon}</span>
              <span className="national-service__body"><strong>{service.title}</strong><span>{service.description}</span></span>
              <span className="national-service__action">{service.action} <b aria-hidden="true"></b></span>
            </motion.button>
          ))}
        </div>
      </section>
      <section className="national-process" aria-labelledby="national-process-title">
        <div className="national-process__heading"><span className="national-section-kicker">PROSEDUR LAYANAN</span><h2 id="national-process-title">Proses yang jelas<br/>dari awal hingga akhir.</h2><p>Setiap pengajuan mengikuti alur yang konsisten agar informasi mudah diperiksa dan ditindaklanjuti.</p></div>
        <div className="national-process__steps">
          <article><span>01</span><div><strong>Pilih layanan</strong><p>Tentukan jenis proses yang sesuai dengan kebutuhan.</p></div></article>
          <article><span>02</span><div><strong>Lengkapi data</strong><p>Masukkan identitas dan informasi secara akurat.</p></div></article>
          <article><span>03</span><div><strong>Kirim dan pantau</strong><p>Data diteruskan ke sistem untuk dicatat atau ditinjau.</p></div></article>
        </div>
      </section>

      <section className="national-process national-group-bind" aria-labelledby="national-group-bind-title">
        <div className="national-process__heading">
          <span className="national-section-kicker">INTEGRASI ROBLOX</span>
          <h2 id="national-group-bind-title">Group Bind</h2>
          <p>Informasi group Roblox yang saat ini terhubung dengan server Discord.</p>
        </div>
        <div className="national-process__steps">
          <article>
            <span>01</span>
            <div><strong>[RIMF] Government Republic Indonesia</strong><p>Roblox Group ID: 361147369</p></div>
          </article>
          <article>
            <span>02</span>
            <div><strong>Binding aktif</strong><p>Mode: Bind All Current and Future Group Roles</p></div>
          </article>
          <article>
            <span>03</span>
            <div><strong>28 role terhubung</strong><p>Role Roblox yang sudah terdaftar dalam sinkronisasi Discord.</p></div>
          </article>
        </div>
      </section>
      <section className="national-contact"><div><span className="national-section-kicker">INDONESIAN ACTIVITIES</span><h2>Administrasi yang tertata dimulai dari satu langkah.</h2></div><button className="national-button national-button--primary" onClick={onStart}>BUAT LAPORAN AKTIVITAS</button></section>
    </div>
  )
}

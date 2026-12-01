import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'
import { MobileNav, SosFab } from './MobileNav'
import { ChatPanel } from './ChatPanel'
import { LocationSearch } from './LocationSearch'
import { DemoBanner } from './DemoBanner'
import { useChat } from '../../context/ChatContext'
import { useUI } from '../../context/UIContext'
import { cn } from '../../lib/utils'
import { AtlasMark } from '../ui/AtlasLogo'

function Footer() {
  return (
    <footer className="mt-5 flex flex-col gap-2 border-t border-white/[0.05] pb-2 pt-3 text-[9.5px] leading-relaxed text-atlas-faint sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2">
        <AtlasMark size={20} />
        <span>
          <span className="font-semibold tracking-[0.14em] text-atlas-muted">ATLAS AI</span> · Intelligence Before Disaster. Preparedness Before Impact.
        </span>
      </div>
      <p className="max-w-xl sm:text-right">
        Demonstration system. Not an official warning service. For emergencies call <a href="tel:112" className="text-atlas-cyan hover:underline">112</a>. Follow IMD, NDMA, CWC and district authorities.
      </p>
    </footer>
  )
}

export function AppShell() {
  const { panelOpen } = useChat()
  const { commandOpen, setCommandOpen } = useUI()
  const location = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [location.pathname])

  return (
    <div className="min-h-screen bg-atlas-bg text-slate-200">
      <Sidebar />
      <div className={cn('flex min-h-screen flex-col transition-[padding] duration-300 lg:pl-[248px]', panelOpen && 'xl:pr-[370px]')}>
        <TopBar />
        <main className="mx-auto w-full max-w-[1500px] flex-1 px-3 pb-24 pt-3 sm:px-4 lg:pb-6">
          <DemoBanner />
          <Outlet />
          <Footer />
        </main>
      </div>
      <MobileNav />
      <div className="lg:hidden">
        <SosFab />
      </div>
      <ChatPanel />
      <LocationSearch open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  )
}

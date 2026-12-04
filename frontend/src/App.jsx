import { Suspense, lazy } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { ToastProvider } from './context/ToastContext'
import { AuthProvider, useAuth } from './context/AuthContext'
import { SettingsProvider } from './context/SettingsContext'
import { LocationProvider } from './context/LocationContext'
import { DataProvider } from './context/DataContext'
import { RequestsProvider } from './context/RequestsContext'
import { SosProvider } from './context/SosContext'
import { InboxProvider } from './context/InboxContext'
import { ChatProvider } from './context/ChatContext'
import { UIProvider } from './context/UIContext'
import { AppShell } from './components/layout/AppShell'
import { AtlasMark } from './components/ui/AtlasLogo'

const Welcome = lazy(() => import('./pages/Welcome'))
const Login = lazy(() => import('./pages/Login'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const WeatherMap = lazy(() => import('./pages/WeatherMap'))
const Forecasts = lazy(() => import('./pages/Forecasts'))
const Risk = lazy(() => import('./pages/Risk'))
const Historical = lazy(() => import('./pages/Historical'))
const EventReplay = lazy(() => import('./pages/EventReplay'))
const Alerts = lazy(() => import('./pages/Alerts'))
const Sos = lazy(() => import('./pages/Sos'))
const Volunteers = lazy(() => import('./pages/Volunteers'))
const Reports = lazy(() => import('./pages/Reports'))
const Settings = lazy(() => import('./pages/Settings'))
const Assistant = lazy(() => import('./pages/Assistant'))
const NotFound = lazy(() => import('./pages/NotFound'))

function BootScreen({ label = 'Starting ATLAS command centre…' }) {
  return (
    <div className="grid min-h-screen place-items-center bg-atlas-bg">
      <div className="flex flex-col items-center gap-4">
        <AtlasMark size={54} glow className="animate-pulse" />
        <div className="text-center">
          <p className="text-[13px] font-semibold tracking-[0.26em] text-white">ATLAS AI</p>
          <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-atlas-faint">{label}</p>
        </div>
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-atlas-cyan/25 border-t-atlas-cyan" />
      </div>
    </div>
  )
}

function RequireAuth() {
  const { status, isAuthenticated } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <BootScreen label="Verifying session…" />
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}

function PublicOnly({ children }) {
  const { status, isAuthenticated } = useAuth()
  if (status === 'loading') return <BootScreen label="Checking session…" />
  if (isAuthenticated) return <Navigate to="/app/dashboard" replace />
  return children
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <SettingsProvider>
          <LocationProvider>
            <DataProvider>
              <RequestsProvider>
                <SosProvider>
                  <InboxProvider>
                    <ChatProvider>
                    <UIProvider>
                      <Suspense fallback={<BootScreen label="Loading module…" />}>
                        <Routes>
                          <Route
                            path="/"
                            element={
                              <PublicOnly>
                                <Welcome />
                              </PublicOnly>
                            }
                          />
                          <Route
                            path="/login"
                            element={
                              <PublicOnly>
                                <Login />
                              </PublicOnly>
                            }
                          />
                          <Route element={<RequireAuth />}>
                            <Route path="/app" element={<AppShell />}>
                              <Route index element={<Navigate to="dashboard" replace />} />
                              <Route path="dashboard" element={<Dashboard />} />
                              <Route path="map" element={<WeatherMap />} />
                              <Route path="forecasts" element={<Forecasts />} />
                              <Route path="risk" element={<Risk />} />
                              <Route path="historical" element={<Historical />} />
                              <Route path="historical/:eventId" element={<EventReplay />} />
                              <Route path="alerts" element={<Alerts />} />
                              <Route path="sos" element={<Sos />} />
                              <Route path="volunteers" element={<Volunteers />} />
                              <Route path="reports" element={<Reports />} />
                              <Route path="settings" element={<Settings />} />
                              <Route path="assistant" element={<Assistant />} />
                              <Route path="*" element={<NotFound />} />
                            </Route>
                          </Route>
                          <Route path="*" element={<NotFound />} />
                        </Routes>
                      </Suspense>
                    </UIProvider>
                  </ChatProvider>
                  </InboxProvider>
                </SosProvider>
              </RequestsProvider>
            </DataProvider>
          </LocationProvider>
        </SettingsProvider>
      </AuthProvider>
    </ToastProvider>
  )
}

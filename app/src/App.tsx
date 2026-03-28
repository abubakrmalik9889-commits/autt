import { useState } from 'react'
import { 
  LayoutDashboard, 
  MessageSquare, 
  Mail, 
  Calendar, 
  FileText, 
  Brain,
  Settings,
  Bell,
  Menu,
  X,
  LogOut
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import Dashboard from './sections/Dashboard'
import WhatsAppSection from './sections/WhatsAppSection'
import EmailSection from './sections/EmailSection'
import CalendarSection from './sections/CalendarSection'
import DocumentsSection from './sections/DocumentsSection'
import KnowledgeSection from './sections/KnowledgeSection'
import SettingsSection from './sections/SettingsSection'

export type Section = 'dashboard' | 'whatsapp' | 'email' | 'calendar' | 'documents' | 'knowledge' | 'settings'

function App() {
  const [activeSection, setActiveSection] = useState<Section>('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(true)

  const navItems = [
    { id: 'dashboard' as Section, label: 'Dashboard', icon: LayoutDashboard },
    { id: 'whatsapp' as Section, label: 'WhatsApp', icon: MessageSquare },
    { id: 'email' as Section, label: 'Email', icon: Mail },
    { id: 'calendar' as Section, label: 'Calendar', icon: Calendar },
    { id: 'documents' as Section, label: 'Documents', icon: FileText },
    { id: 'knowledge' as Section, label: 'Knowledge Base', icon: Brain },
    { id: 'settings' as Section, label: 'Settings', icon: Settings },
  ]

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return <Dashboard />
      case 'whatsapp':
        return <WhatsAppSection />
      case 'email':
        return <EmailSection />
      case 'calendar':
        return <CalendarSection />
      case 'documents':
        return <DocumentsSection />
      case 'knowledge':
        return <KnowledgeSection />
      case 'settings':
        return <SettingsSection />
      default:
        return <Dashboard />
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar */}
      <aside 
        className={`bg-slate-900 text-white transition-all duration-300 ${sidebarOpen ? 'w-64' : 'w-16'} flex flex-col`}
      >
        {/* Logo */}
        <div className="h-16 flex items-center px-4 border-b border-slate-800">
          {sidebarOpen ? (
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
                <Brain className="w-5 h-5 text-white" />
              </div>
              <span className="font-bold text-lg">AI OS</span>
            </div>
          ) : (
            <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center mx-auto">
              <Brain className="w-5 h-5 text-white" />
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-4 px-2 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                  activeSection === item.id 
                    ? 'bg-blue-600 text-white' 
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                {sidebarOpen && <span className="text-sm font-medium">{item.label}</span>}
              </button>
            )
          })}
        </nav>

        {/* User */}
        <div className="p-4 border-t border-slate-800">
          <div className={`flex items-center gap-3 ${!sidebarOpen && 'justify-center'}`}>
            <Avatar className="w-8 h-8">
              <AvatarFallback className="bg-blue-600 text-white text-sm">AD</AvatarFallback>
            </Avatar>
            {sidebarOpen && (
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">Admin User</p>
                <p className="text-xs text-slate-400 truncate">admin@aios.com</p>
              </div>
            )}
            {sidebarOpen && (
              <Button variant="ghost" size="icon" className="text-slate-400 hover:text-white">
                <LogOut className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6">
          <div className="flex items-center gap-4">
            <Button 
              variant="ghost" 
              size="icon"
              onClick={() => setSidebarOpen(!sidebarOpen)}
            >
              {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </Button>
            <h1 className="text-xl font-semibold text-slate-900">
              {navItems.find(i => i.id === activeSection)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="relative">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full" />
            </Button>
            <Badge variant="secondary" className="bg-green-100 text-green-700">
              <span className="w-2 h-2 bg-green-500 rounded-full mr-1.5" />
              Online
            </Badge>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-auto p-6">
          {renderSection()}
        </main>
      </div>
    </div>
  )
}

export default App

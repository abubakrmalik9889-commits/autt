import { useState } from 'react'
import { 
  Send, 
  Phone,
  User,
  Check,
  CheckCheck,
  Search,
  Filter
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'

interface Conversation {
  id: string
  phoneNumber: string
  name: string
  lastMessage: string
  timestamp: string
  unread: number
  status: 'active' | 'inactive'
}

interface Message {
  id: string
  content: string
  direction: 'inbound' | 'outbound'
  timestamp: string
  status: 'sent' | 'delivered' | 'read'
}

export default function WhatsAppSection() {
  const [selectedConversation, setSelectedConversation] = useState<string | null>(null)
  const [messageInput, setMessageInput] = useState('')

  const conversations: Conversation[] = [
    { id: '1', phoneNumber: '+1 234 567 890', name: 'John Smith', lastMessage: 'Thanks for the update!', timestamp: '2 min ago', unread: 0, status: 'active' },
    { id: '2', phoneNumber: '+1 987 654 321', name: 'Sarah Johnson', lastMessage: 'Can you send me the report?', timestamp: '15 min ago', unread: 2, status: 'active' },
    { id: '3', phoneNumber: '+1 555 123 456', name: 'Mike Davis', lastMessage: 'Meeting scheduled for tomorrow', timestamp: '1 hour ago', unread: 0, status: 'active' },
    { id: '4', phoneNumber: '+1 444 789 012', name: 'Emily Brown', lastMessage: 'Please review the document', timestamp: '2 hours ago', unread: 1, status: 'active' },
    { id: '5', phoneNumber: '+1 333 456 789', name: 'David Wilson', lastMessage: 'Got it, thanks!', timestamp: '3 hours ago', unread: 0, status: 'inactive' },
  ]

  const messages: Message[] = [
    { id: '1', content: 'Hi! How can I help you today?', direction: 'outbound', timestamp: '10:00 AM', status: 'read' },
    { id: '2', content: 'I need to check my recent emails', direction: 'inbound', timestamp: '10:02 AM', status: 'read' },
    { id: '3', content: 'Sure! Let me fetch and summarize your recent emails for you.', direction: 'outbound', timestamp: '10:03 AM', status: 'read' },
    { id: '4', content: 'Thanks for the update!', direction: 'inbound', timestamp: '10:05 AM', status: 'read' },
  ]

  const handleSendMessage = () => {
    if (!messageInput.trim()) return
    toast.success('Message sent!')
    setMessageInput('')
  }

  const stats = {
    totalConversations: 1247,
    activeToday: 42,
    messagesSent: 3847,
    responseRate: '94%'
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Total Conversations</p>
            <p className="text-2xl font-bold">{stats.totalConversations.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Active Today</p>
            <p className="text-2xl font-bold">{stats.activeToday}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Messages Sent</p>
            <p className="text-2xl font-bold">{stats.messagesSent.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Response Rate</p>
            <p className="text-2xl font-bold">{stats.responseRate}</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Conversations List */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>Conversations</span>
              <Badge variant="secondary">{conversations.length}</Badge>
            </CardTitle>
            <div className="flex gap-2 mt-2">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-slate-400" />
                <Input placeholder="Search..." className="pl-9" />
              </div>
              <Button variant="outline" size="icon">
                <Filter className="w-4 h-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y">
              {conversations.map((conv) => (
                <button
                  key={conv.id}
                  onClick={() => setSelectedConversation(conv.id)}
                  className={`w-full p-4 text-left hover:bg-slate-50 transition-colors ${
                    selectedConversation === conv.id ? 'bg-blue-50' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 bg-slate-200 rounded-full flex items-center justify-center flex-shrink-0">
                      <User className="w-5 h-5 text-slate-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p className="font-medium truncate">{conv.name}</p>
                        <span className="text-xs text-slate-400">{conv.timestamp}</span>
                      </div>
                      <p className="text-sm text-slate-500 truncate">{conv.lastMessage}</p>
                      <p className="text-xs text-slate-400">{conv.phoneNumber}</p>
                    </div>
                    {conv.unread > 0 && (
                      <Badge className="bg-blue-600">{conv.unread}</Badge>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Chat Area */}
        <Card className="lg:col-span-2">
          <CardHeader className="border-b">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-slate-200 rounded-full flex items-center justify-center">
                  <User className="w-5 h-5 text-slate-500" />
                </div>
                <div>
                  <CardTitle className="text-base">John Smith</CardTitle>
                  <p className="text-sm text-slate-500">+1 234 567 890</p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="icon">
                  <Phone className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="h-96 overflow-y-auto p-4 space-y-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.direction === 'outbound' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[70%] px-4 py-2 rounded-2xl ${
                      msg.direction === 'outbound'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-900'
                    }`}
                  >
                    <p>{msg.content}</p>
                    <div className={`flex items-center justify-end gap-1 mt-1 ${
                      msg.direction === 'outbound' ? 'text-blue-200' : 'text-slate-400'
                    }`}>
                      <span className="text-xs">{msg.timestamp}</span>
                      {msg.direction === 'outbound' && (
                        msg.status === 'read' ? (
                          <CheckCheck className="w-3 h-3" />
                        ) : (
                          <Check className="w-3 h-3" />
                        )
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="p-4 border-t">
              <div className="flex gap-2">
                <Input
                  placeholder="Type a message..."
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                />
                <Button onClick={handleSendMessage}>
                  <Send className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

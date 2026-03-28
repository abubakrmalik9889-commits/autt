import { useState } from 'react'
import { 
  Mail, 
  Inbox,
  Send,
  Star,
  Archive,
  Trash2,
  Search,
  RefreshCw,
  Paperclip,
  Sparkles
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from 'sonner'

interface Email {
  id: string
  from: string
  subject: string
  preview: string
  timestamp: string
  isRead: boolean
  isStarred: boolean
  hasAttachment: boolean
  labels: string[]
}

export default function EmailSection() {
  const [selectedEmails, setSelectedEmails] = useState<string[]>([])
  const [searchQuery, setSearchQuery] = useState('')

  const emails: Email[] = [
    { id: '1', from: 'john@example.com', subject: 'Q4 Sales Report', preview: 'Please find attached the Q4 sales report...', timestamp: '10:30 AM', isRead: false, isStarred: true, hasAttachment: true, labels: ['work'] },
    { id: '2', from: 'sarah@company.com', subject: 'Meeting Tomorrow', preview: 'Can we reschedule our meeting to 2 PM?', timestamp: '9:15 AM', isRead: true, isStarred: false, hasAttachment: false, labels: ['meeting'] },
    { id: '3', from: 'support@aios.com', subject: 'Account Verification', preview: 'Your account has been successfully verified.', timestamp: 'Yesterday', isRead: true, isStarred: false, hasAttachment: false, labels: [] },
    { id: '4', from: 'mike@client.com', subject: 'Project Proposal', preview: 'I\'ve reviewed the proposal and have some feedback...', timestamp: 'Yesterday', isRead: false, isStarred: true, hasAttachment: true, labels: ['important'] },
    { id: '5', from: 'newsletter@tech.com', subject: 'Weekly Tech Digest', preview: 'This week in tech: AI breakthroughs, new gadgets...', timestamp: '2 days ago', isRead: true, isStarred: false, hasAttachment: false, labels: ['newsletter'] },
  ]

  const stats = {
    total: 384,
    unread: 12,
    starred: 24,
    sent: 156
  }

  const handleSync = () => {
    toast.success('Email sync started!')
  }

  const handleAISummarize = () => {
    toast.success('AI summarization started!')
  }

  const toggleEmailSelection = (id: string) => {
    setSelectedEmails(prev => 
      prev.includes(id) 
        ? prev.filter(e => e !== id)
        : [...prev, id]
    )
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Total Emails</p>
            <p className="text-2xl font-bold">{stats.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Unread</p>
            <p className="text-2xl font-bold text-blue-600">{stats.unread}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Starred</p>
            <p className="text-2xl font-bold text-amber-500">{stats.starred}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Sent</p>
            <p className="text-2xl font-bold">{stats.sent}</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Mail className="w-5 h-5" />
              Email Management
            </CardTitle>
            <div className="flex gap-2">
              <Button variant="outline" onClick={handleSync}>
                <RefreshCw className="w-4 h-4 mr-2" />
                Sync
              </Button>
              <Button onClick={handleAISummarize}>
                <Sparkles className="w-4 h-4 mr-2" />
                AI Summarize
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="inbox">
            <div className="flex items-center justify-between mb-4">
              <TabsList>
                <TabsTrigger value="inbox" className="flex items-center gap-2">
                  <Inbox className="w-4 h-4" />
                  Inbox
                  {stats.unread > 0 && (
                    <Badge variant="secondary" className="ml-1">{stats.unread}</Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="starred" className="flex items-center gap-2">
                  <Star className="w-4 h-4" />
                  Starred
                </TabsTrigger>
                <TabsTrigger value="sent" className="flex items-center gap-2">
                  <Send className="w-4 h-4" />
                  Sent
                </TabsTrigger>
              </TabsList>
              <div className="relative w-64">
                <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-slate-400" />
                <Input 
                  placeholder="Search emails..." 
                  className="pl-9"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <TabsContent value="inbox" className="m-0">
              <div className="border rounded-lg">
                {/* Toolbar */}
                <div className="flex items-center gap-2 p-3 border-b bg-slate-50">
                  <Checkbox 
                    checked={selectedEmails.length === emails.length}
                    onCheckedChange={() => {
                      if (selectedEmails.length === emails.length) {
                        setSelectedEmails([])
                      } else {
                        setSelectedEmails(emails.map(e => e.id))
                      }
                    }}
                  />
                  <Button variant="ghost" size="sm">
                    <Archive className="w-4 h-4 mr-1" />
                    Archive
                  </Button>
                  <Button variant="ghost" size="sm">
                    <Trash2 className="w-4 h-4 mr-1" />
                    Delete
                  </Button>
                  <Button variant="ghost" size="sm">
                    <Sparkles className="w-4 h-4 mr-1" />
                    AI Reply
                  </Button>
                </div>

                {/* Email List */}
                <div className="divide-y">
                  {emails.map((email) => (
                    <div
                      key={email.id}
                      className={`flex items-center gap-3 p-3 hover:bg-slate-50 cursor-pointer ${
                        !email.isRead ? 'bg-blue-50/50' : ''
                      }`}
                    >
                      <Checkbox 
                        checked={selectedEmails.includes(email.id)}
                        onCheckedChange={() => toggleEmailSelection(email.id)}
                      />
                      <Button variant="ghost" size="icon" className="h-8 w-8">
                        <Star className={`w-4 h-4 ${email.isStarred ? 'fill-amber-400 text-amber-400' : ''}`} />
                      </Button>
                      <div className="flex-1 min-w-0 grid grid-cols-12 gap-4 items-center">
                        <span className={`col-span-2 truncate ${!email.isRead ? 'font-semibold' : ''}`}>
                          {email.from}
                        </span>
                        <span className={`col-span-7 truncate ${!email.isRead ? 'font-semibold' : ''}`}>
                          {email.subject}
                          <span className="text-slate-500 font-normal ml-2">- {email.preview}</span>
                        </span>
                        <div className="col-span-2 flex items-center gap-2">
                          {email.labels.map(label => (
                            <Badge key={label} variant="outline" className="text-xs">{label}</Badge>
                          ))}
                          {email.hasAttachment && <Paperclip className="w-4 h-4 text-slate-400" />}
                        </div>
                        <span className="col-span-1 text-right text-sm text-slate-500">{email.timestamp}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="starred" className="m-0">
              <div className="text-center py-12 text-slate-500">
                <Star className="w-12 h-12 mx-auto mb-4 text-slate-300" />
                <p>Starred emails will appear here</p>
              </div>
            </TabsContent>

            <TabsContent value="sent" className="m-0">
              <div className="text-center py-12 text-slate-500">
                <Send className="w-12 h-12 mx-auto mb-4 text-slate-300" />
                <p>Sent emails will appear here</p>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}

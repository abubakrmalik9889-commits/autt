import { useState } from 'react'
import { 
  MessageSquare, 
  Mail, 
  Calendar, 
  FileText, 
  Brain,
  Activity,
  Users,
  Clock,
  ArrowUpRight
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

interface Stats {
  whatsappMessages: number
  emailsProcessed: number
  eventsCreated: number
  documentsGenerated: number
  knowledgeQueries: number
  activeUsers: number
}

interface QueueStatus {
  name: string
  waiting: number
  active: number
  completed: number
  failed: number
}

export default function Dashboard() {
  const [stats] = useState<Stats>({
    whatsappMessages: 1247,
    emailsProcessed: 384,
    eventsCreated: 52,
    documentsGenerated: 18,
    knowledgeQueries: 256,
    activeUsers: 42
  })

  const [queues] = useState<QueueStatus[]>([
    { name: 'WhatsApp', waiting: 3, active: 2, completed: 1247, failed: 2 },
    { name: 'Email', waiting: 5, active: 1, completed: 384, failed: 0 },
    { name: 'Documents', waiting: 0, active: 0, completed: 18, failed: 0 },
    { name: 'Knowledge', waiting: 2, active: 1, completed: 256, failed: 1 },
  ])

  const recentActivity = [
    { id: 1, type: 'whatsapp', message: 'New message from +1 234 567 890', time: '2 min ago', status: 'success' },
    { id: 2, type: 'email', message: 'Email synced: 15 new messages', time: '5 min ago', status: 'success' },
    { id: 3, type: 'document', message: 'Document "Q4 Proposal" approved', time: '12 min ago', status: 'success' },
    { id: 4, type: 'knowledge', message: 'Knowledge base query processed', time: '18 min ago', status: 'success' },
    { id: 5, type: 'calendar', message: 'Event "Team Meeting" created', time: '25 min ago', status: 'success' },
  ]

  const statCards = [
    { 
      label: 'WhatsApp Messages', 
      value: stats.whatsappMessages, 
      icon: MessageSquare, 
      change: '+12%',
      trend: 'up',
      color: 'bg-green-500'
    },
    { 
      label: 'Emails Processed', 
      value: stats.emailsProcessed, 
      icon: Mail, 
      change: '+8%',
      trend: 'up',
      color: 'bg-blue-500'
    },
    { 
      label: 'Events Created', 
      value: stats.eventsCreated, 
      icon: Calendar, 
      change: '+5%',
      trend: 'up',
      color: 'bg-purple-500'
    },
    { 
      label: 'Documents', 
      value: stats.documentsGenerated, 
      icon: FileText, 
      change: '+23%',
      trend: 'up',
      color: 'bg-orange-500'
    },
    { 
      label: 'KB Queries', 
      value: stats.knowledgeQueries, 
      icon: Brain, 
      change: '+15%',
      trend: 'up',
      color: 'bg-pink-500'
    },
    { 
      label: 'Active Users', 
      value: stats.activeUsers, 
      icon: Users, 
      change: '+3%',
      trend: 'up',
      color: 'bg-cyan-500'
    },
  ]

  return (
    <div className="space-y-6">
      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {statCards.map((card, index) => {
          const Icon = card.icon
          return (
            <Card key={index} className="hover:shadow-md transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div className={`w-10 h-10 ${card.color} rounded-lg flex items-center justify-center`}>
                    <Icon className="w-5 h-5 text-white" />
                  </div>
                  <div className="flex items-center text-sm text-green-600">
                    <ArrowUpRight className="w-4 h-4 mr-0.5" />
                    {card.change}
                  </div>
                </div>
                <div className="mt-3">
                  <p className="text-2xl font-bold">{card.value.toLocaleString()}</p>
                  <p className="text-sm text-slate-500">{card.label}</p>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Queue Status */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="w-5 h-5" />
              Queue Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {queues.map((queue) => (
                <div key={queue.name} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{queue.name}</span>
                    <div className="flex gap-4 text-sm">
                      <span className="text-amber-600">{queue.waiting} waiting</span>
                      <span className="text-blue-600">{queue.active} active</span>
                      <span className="text-green-600">{queue.completed} completed</span>
                      {queue.failed > 0 && (
                        <span className="text-red-600">{queue.failed} failed</span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1 h-2">
                    <div 
                      className="bg-amber-500 rounded-l-full" 
                      style={{ width: `${(queue.waiting / (queue.waiting + queue.active + queue.completed)) * 100}%` }}
                    />
                    <div 
                      className="bg-blue-500" 
                      style={{ width: `${(queue.active / (queue.waiting + queue.active + queue.completed)) * 100}%` }}
                    />
                    <div 
                      className="bg-green-500 rounded-r-full" 
                      style={{ width: `${(queue.completed / (queue.waiting + queue.active + queue.completed)) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Recent Activity */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="w-5 h-5" />
              Recent Activity
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {recentActivity.map((activity) => (
                <div key={activity.id} className="flex items-start gap-3">
                  <div className="w-2 h-2 rounded-full mt-2 bg-green-500" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm truncate">{activity.message}</p>
                    <p className="text-xs text-slate-500">{activity.time}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* System Health */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-500">Database</p>
                <p className="text-lg font-semibold text-green-600">Healthy</p>
              </div>
              <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
                <Activity className="w-6 h-6 text-green-600" />
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-2">Latency: 12ms</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-500">Redis Cache</p>
                <p className="text-lg font-semibold text-green-600">Healthy</p>
              </div>
              <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
                <Activity className="w-6 h-6 text-green-600" />
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-2">Latency: 3ms</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-500">AI Service</p>
                <p className="text-lg font-semibold text-green-600">Operational</p>
              </div>
              <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
                <Brain className="w-6 h-6 text-green-600" />
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-2">Tokens used: 45,231</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

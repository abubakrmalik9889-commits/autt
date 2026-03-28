import { useState } from 'react'
import { 
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  Users,
  Plus,
  ChevronLeft,
  ChevronRight,
  Video
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'

interface Event {
  id: string
  title: string
  startTime: string
  endTime: string
  location?: string
  isVideo?: boolean
  attendees: number
  color: string
}

export default function CalendarSection() {
  const [currentDate, setCurrentDate] = useState(new Date())
  const [showEventDialog, setShowEventDialog] = useState(false)

  const events: Event[] = [
    { id: '1', title: 'Team Standup', startTime: '09:00', endTime: '09:30', isVideo: true, attendees: 8, color: 'bg-blue-500' },
    { id: '2', title: 'Client Meeting', startTime: '10:30', endTime: '11:30', location: 'Conference Room A', attendees: 4, color: 'bg-green-500' },
    { id: '3', title: 'Product Review', startTime: '14:00', endTime: '15:00', isVideo: true, attendees: 12, color: 'bg-purple-500' },
    { id: '4', title: '1:1 with Manager', startTime: '16:00', endTime: '16:30', attendees: 2, color: 'bg-orange-500' },
  ]

  const stats = {
    eventsToday: 4,
    eventsThisWeek: 18,
    meetings: 12,
    reminders: 3
  }

  const handleCreateEvent = () => {
    toast.success('Event created successfully!')
    setShowEventDialog(false)
  }

  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const hours = Array.from({ length: 12 }, (_, i) => i + 8)

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Events Today</p>
            <p className="text-2xl font-bold">{stats.eventsToday}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">This Week</p>
            <p className="text-2xl font-bold">{stats.eventsThisWeek}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Meetings</p>
            <p className="text-2xl font-bold">{stats.meetings}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Reminders</p>
            <p className="text-2xl font-bold text-amber-600">{stats.reminders}</p>
          </CardContent>
        </Card>
      </div>

      {/* Calendar */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <CardTitle className="flex items-center gap-2">
                <CalendarIcon className="w-5 h-5" />
                Calendar
              </CardTitle>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="icon" onClick={() => setCurrentDate(new Date(currentDate.getTime() - 86400000))}>
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <span className="font-medium min-w-[150px] text-center">
                  {currentDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                </span>
                <Button variant="outline" size="icon" onClick={() => setCurrentDate(new Date(currentDate.getTime() + 86400000))}>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
            <Dialog open={showEventDialog} onOpenChange={setShowEventDialog}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="w-4 h-4 mr-2" />
                  New Event
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                  <DialogTitle>Create New Event</DialogTitle>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2">
                    <Label htmlFor="title">Event Title</Label>
                    <Input id="title" placeholder="Enter event title" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="start">Start Time</Label>
                      <Input id="start" type="time" />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="end">End Time</Label>
                      <Input id="end" type="time" />
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="location">Location</Label>
                    <Input id="location" placeholder="Enter location or video link" />
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit" onClick={handleCreateEvent}>Create Event</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-8 gap-4">
            {/* Time column */}
            <div className="space-y-8 pt-12">
              {hours.map(hour => (
                <div key={hour} className="text-sm text-slate-500 text-right pr-2">
                  {hour}:00
                </div>
              ))}
            </div>

            {/* Day columns */}
            {days.map((day, index) => (
              <div key={day} className="border-l first:border-l-0">
                <div className={`text-center py-2 ${index === new Date().getDay() ? 'bg-blue-50' : ''}`}>
                  <p className="text-sm font-medium">{day}</p>
                  <p className={`text-lg ${index === new Date().getDay() ? 'text-blue-600 font-bold' : ''}`}>
                    {new Date(currentDate.getTime() + (index - currentDate.getDay()) * 86400000).getDate()}
                  </p>
                </div>
                <div className="relative h-[600px]">
                  {/* Events */}
                  {index === new Date().getDay() && events.map((event) => {
                    const startHour = parseInt(event.startTime.split(':')[0])
                    const startMin = parseInt(event.startTime.split(':')[1])
                    const endHour = parseInt(event.endTime.split(':')[0])
                    const endMin = parseInt(event.endTime.split(':')[1])
                    const duration = (endHour - startHour) * 60 + (endMin - startMin)
                    const top = (startHour - 8) * 64 + (startMin / 60) * 64
                    const height = (duration / 60) * 64

                    return (
                      <div
                        key={event.id}
                        className={`absolute left-1 right-1 ${event.color} text-white rounded p-2 text-xs cursor-pointer hover:opacity-90`}
                        style={{ top: `${top}px`, height: `${Math.max(height, 40)}px` }}
                      >
                        <p className="font-medium truncate">{event.title}</p>
                        <p className="opacity-90">{event.startTime} - {event.endTime}</p>
                        <div className="flex items-center gap-1 mt-1">
                          {event.isVideo && <Video className="w-3 h-3" />}
                          <Users className="w-3 h-3" />
                          <span>{event.attendees}</span>
                        </div>
                      </div>
                    )
                  })}

                  {/* Hour lines */}
                  {hours.map(hour => (
                    <div key={hour} className="absolute w-full border-t border-slate-100" style={{ top: `${(hour - 8) * 64}px` }} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Upcoming Events */}
      <Card>
        <CardHeader>
          <CardTitle>Upcoming Events</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {events.map(event => (
              <div key={event.id} className="flex items-center gap-4 p-3 border rounded-lg hover:bg-slate-50">
                <div className={`w-1 h-12 ${event.color} rounded-full`} />
                <div className="flex-1">
                  <p className="font-medium">{event.title}</p>
                  <div className="flex items-center gap-4 text-sm text-slate-500">
                    <span className="flex items-center gap-1">
                      <Clock className="w-4 h-4" />
                      {event.startTime} - {event.endTime}
                    </span>
                    {event.location && (
                      <span className="flex items-center gap-1">
                        <MapPin className="w-4 h-4" />
                        {event.location}
                      </span>
                    )}
                    {event.isVideo && (
                      <Badge variant="secondary" className="flex items-center gap-1">
                        <Video className="w-3 h-3" />
                        Video
                      </Badge>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex -space-x-2">
                    {Array.from({ length: Math.min(event.attendees, 3) }).map((_, i) => (
                      <div key={i} className="w-8 h-8 bg-slate-200 rounded-full border-2 border-white flex items-center justify-center text-xs">
                        U{i + 1}
                      </div>
                    ))}
                    {event.attendees > 3 && (
                      <div className="w-8 h-8 bg-slate-100 rounded-full border-2 border-white flex items-center justify-center text-xs">
                        +{event.attendees - 3}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

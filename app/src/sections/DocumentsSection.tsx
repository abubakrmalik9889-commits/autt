import { useState } from 'react'
import { 
  FileText,
  Plus,
  Search,
  Filter,
  Download,
  CheckCircle,
  Clock,
  AlertCircle,
  Sparkles
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'

interface Document {
  id: string
  title: string
  template: string
  status: 'draft' | 'pending_review' | 'approved' | 'rejected'
  createdBy: string
  createdAt: string
  version: number
}

interface Template {
  id: string
  name: string
  description: string
  category: string
  usageCount: number
}

export default function DocumentsSection() {
  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const [selectedTemplate, setSelectedTemplate] = useState('')

  const documents: Document[] = [
    { id: '1', title: 'Q4 Sales Proposal', template: 'Business Proposal', status: 'approved', createdBy: 'John Smith', createdAt: '2024-01-15', version: 3 },
    { id: '2', title: 'Invoice #2024-001', template: 'Invoice', status: 'approved', createdBy: 'Jane Doe', createdAt: '2024-01-14', version: 1 },
    { id: '3', title: 'Project Roadmap', template: 'Meeting Minutes', status: 'pending_review', createdBy: 'Mike Johnson', createdAt: '2024-01-13', version: 2 },
    { id: '4', title: 'Client Contract', template: 'Business Proposal', status: 'draft', createdBy: 'Sarah Wilson', createdAt: '2024-01-12', version: 1 },
  ]

  const templates: Template[] = [
    { id: '1', name: 'Business Proposal', description: 'Professional business proposal template', category: 'Sales', usageCount: 45 },
    { id: '2', name: 'Invoice', description: 'Standard invoice template', category: 'Finance', usageCount: 128 },
    { id: '3', name: 'Meeting Minutes', description: 'Meeting notes and action items', category: 'Operations', usageCount: 67 },
    { id: '4', name: 'Project Plan', description: 'Project timeline and deliverables', category: 'Project', usageCount: 23 },
  ]

  const stats = {
    total: 156,
    drafts: 12,
    pending: 8,
    approved: 136
  }

  const handleCreateDocument = () => {
    toast.success('Document created successfully!')
    setShowCreateDialog(false)
  }

  const getStatusBadge = (status: Document['status']) => {
    const config = {
      draft: { color: 'bg-slate-100 text-slate-700', icon: FileText },
      pending_review: { color: 'bg-amber-100 text-amber-700', icon: Clock },
      approved: { color: 'bg-green-100 text-green-700', icon: CheckCircle },
      rejected: { color: 'bg-red-100 text-red-700', icon: AlertCircle },
    }
    const { color, icon: Icon } = config[status]
    return (
      <Badge className={color}>
        <Icon className="w-3 h-3 mr-1" />
        {status.replace('_', ' ')}
      </Badge>
    )
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Total Documents</p>
            <p className="text-2xl font-bold">{stats.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Drafts</p>
            <p className="text-2xl font-bold text-slate-600">{stats.drafts}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Pending Review</p>
            <p className="text-2xl font-bold text-amber-600">{stats.pending}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Approved</p>
            <p className="text-2xl font-bold text-green-600">{stats.approved}</p>
          </CardContent>
        </Card>
      </div>

      {/* Templates */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            Document Templates
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {templates.map(template => (
              <Card key={template.id} className="cursor-pointer hover:shadow-md transition-shadow">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-2">
                    <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                      <FileText className="w-5 h-5 text-blue-600" />
                    </div>
                    <Badge variant="secondary">{template.category}</Badge>
                  </div>
                  <h3 className="font-medium mb-1">{template.name}</h3>
                  <p className="text-sm text-slate-500 mb-3">{template.description}</p>
                  <p className="text-xs text-slate-400">Used {template.usageCount} times</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Documents List */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Documents</CardTitle>
            <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="w-4 h-4 mr-2" />
                  New Document
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                  <DialogTitle>Create New Document</DialogTitle>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2">
                    <Label>Template</Label>
                    <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select a template" />
                      </SelectTrigger>
                      <SelectContent>
                        {templates.map(t => (
                          <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label>Document Title</Label>
                    <Input placeholder="Enter document title" />
                  </div>
                  <div className="grid gap-2">
                    <Label>AI Assistance</Label>
                    <div className="flex items-center gap-2 p-3 border rounded-lg bg-slate-50">
                      <Sparkles className="w-5 h-5 text-purple-600" />
                      <span className="text-sm">Let AI help draft this document</span>
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button>
                  <Button onClick={handleCreateDocument}>Create Document</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="all">
            <div className="flex items-center justify-between mb-4">
              <TabsList>
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="drafts">Drafts</TabsTrigger>
                <TabsTrigger value="pending">Pending</TabsTrigger>
                <TabsTrigger value="approved">Approved</TabsTrigger>
              </TabsList>
              <div className="flex gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-slate-400" />
                  <Input placeholder="Search documents..." className="pl-9 w-64" />
                </div>
                <Button variant="outline" size="icon">
                  <Filter className="w-4 h-4" />
                </Button>
              </div>
            </div>

            <TabsContent value="all" className="m-0">
              <div className="border rounded-lg">
                <div className="grid grid-cols-12 gap-4 p-3 border-b bg-slate-50 text-sm font-medium text-slate-500">
                  <div className="col-span-4">Document</div>
                  <div className="col-span-2">Template</div>
                  <div className="col-span-2">Status</div>
                  <div className="col-span-2">Created</div>
                  <div className="col-span-1">Version</div>
                  <div className="col-span-1"></div>
                </div>
                <div className="divide-y">
                  {documents.map(doc => (
                    <div key={doc.id} className="grid grid-cols-12 gap-4 p-3 items-center hover:bg-slate-50">
                      <div className="col-span-4">
                        <div className="flex items-center gap-3">
                          <FileText className="w-5 h-5 text-slate-400" />
                          <div>
                            <p className="font-medium">{doc.title}</p>
                            <p className="text-sm text-slate-500">by {doc.createdBy}</p>
                          </div>
                        </div>
                      </div>
                      <div className="col-span-2 text-sm">{doc.template}</div>
                      <div className="col-span-2">{getStatusBadge(doc.status)}</div>
                      <div className="col-span-2 text-sm text-slate-500">{doc.createdAt}</div>
                      <div className="col-span-1">
                        <Badge variant="outline">v{doc.version}</Badge>
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <Button variant="ghost" size="icon">
                          <Download className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}

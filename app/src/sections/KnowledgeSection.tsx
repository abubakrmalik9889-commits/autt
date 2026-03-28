import { useState } from 'react'
import { 
  Upload,
  Search,
  FileText,
  Folder,
  Trash2,
  RefreshCw,
  Sparkles,
  CheckCircle,
  Clock,
  AlertCircle
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { toast } from 'sonner'

interface Collection {
  id: string
  name: string
  description: string
  documentCount: number
  totalChunks: number
  lastUpdated: string
}

interface Document {
  id: string
  title: string
  collection: string
  status: 'pending' | 'processing' | 'completed' | 'failed'
  chunks: number
  size: string
  uploadedAt: string
}

export default function KnowledgeSection() {
  const [showUploadDialog, setShowUploadDialog] = useState(false)
  const [query, setQuery] = useState('')
  const [isSearching, setIsSearching] = useState(false)

  const collections: Collection[] = [
    { id: '1', name: 'Company Policies', description: 'HR policies and procedures', documentCount: 15, totalChunks: 234, lastUpdated: '2024-01-15' },
    { id: '2', name: 'Product Documentation', description: 'Product specs and guides', documentCount: 42, totalChunks: 567, lastUpdated: '2024-01-14' },
    { id: '3', name: 'Sales Materials', description: 'Pitch decks and case studies', documentCount: 28, totalChunks: 389, lastUpdated: '2024-01-13' },
  ]

  const documents: Document[] = [
    { id: '1', title: 'Employee Handbook 2024.pdf', collection: 'Company Policies', status: 'completed', chunks: 45, size: '2.4 MB', uploadedAt: '2024-01-15' },
    { id: '2', title: 'Product Roadmap Q1.pdf', collection: 'Product Documentation', status: 'completed', chunks: 32, size: '1.8 MB', uploadedAt: '2024-01-14' },
    { id: '3', title: 'Sales Playbook.pdf', collection: 'Sales Materials', status: 'processing', chunks: 0, size: '5.2 MB', uploadedAt: '2024-01-14' },
    { id: '4', title: 'API Documentation.pdf', collection: 'Product Documentation', status: 'completed', chunks: 78, size: '3.1 MB', uploadedAt: '2024-01-13' },
  ]

  const stats = {
    totalDocuments: 156,
    totalChunks: 2345,
    queriesToday: 89,
    avgResponseTime: '1.2s'
  }

  const handleSearch = () => {
    if (!query.trim()) return
    setIsSearching(true)
    setTimeout(() => {
      setIsSearching(false)
      toast.success('Search completed!')
    }, 1500)
  }

  const handleUpload = () => {
    toast.success('Document upload started!')
    setShowUploadDialog(false)
  }

  const getStatusBadge = (status: Document['status']) => {
    const config = {
      pending: { color: 'bg-slate-100 text-slate-700', icon: Clock },
      processing: { color: 'bg-blue-100 text-blue-700', icon: RefreshCw },
      completed: { color: 'bg-green-100 text-green-700', icon: CheckCircle },
      failed: { color: 'bg-red-100 text-red-700', icon: AlertCircle },
    }
    const { color, icon: Icon } = config[status]
    return (
      <Badge className={color}>
        <Icon className="w-3 h-3 mr-1" />
        {status}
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
            <p className="text-2xl font-bold">{stats.totalDocuments}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Total Chunks</p>
            <p className="text-2xl font-bold">{stats.totalChunks.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Queries Today</p>
            <p className="text-2xl font-bold text-blue-600">{stats.queriesToday}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-slate-500">Avg Response Time</p>
            <p className="text-2xl font-bold text-green-600">{stats.avgResponseTime}</p>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <Card className="bg-gradient-to-r from-purple-600 to-blue-600 text-white">
        <CardContent className="p-6">
          <div className="flex items-center gap-4">
            <div className="flex-1">
              <h3 className="text-lg font-semibold mb-2 flex items-center gap-2">
                <Sparkles className="w-5 h-5" />
                Ask Your Knowledge Base
              </h3>
              <div className="flex gap-2">
                <Input 
                  placeholder="What is our refund policy?"
                  className="bg-white/10 border-white/20 text-white placeholder:text-white/60"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                />
                <Button 
                  variant="secondary" 
                  onClick={handleSearch}
                  disabled={isSearching}
                >
                  {isSearching ? (
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Search className="w-4 h-4 mr-2" />
                  )}
                  Search
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Collections */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Folder className="w-5 h-5" />
            Collections
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {collections.map(collection => (
              <Card key={collection.id} className="cursor-pointer hover:shadow-md transition-shadow">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
                      <Folder className="w-5 h-5 text-purple-600" />
                    </div>
                    <Badge variant="secondary">{collection.documentCount} docs</Badge>
                  </div>
                  <h3 className="font-medium mb-1">{collection.name}</h3>
                  <p className="text-sm text-slate-500 mb-3">{collection.description}</p>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>{collection.totalChunks} chunks</span>
                    <span>Updated {collection.lastUpdated}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Documents */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5" />
              Documents
            </CardTitle>
            <Dialog open={showUploadDialog} onOpenChange={setShowUploadDialog}>
              <DialogTrigger asChild>
                <Button>
                  <Upload className="w-4 h-4 mr-2" />
                  Upload Document
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Upload Document</DialogTitle>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="border-2 border-dashed border-slate-200 rounded-lg p-8 text-center">
                    <Upload className="w-12 h-12 mx-auto mb-4 text-slate-400" />
                    <p className="text-sm text-slate-600 mb-2">
                      Drag and drop your files here, or click to browse
                    </p>
                    <p className="text-xs text-slate-400">
                      Supports PDF, DOCX, TXT (max 50MB)
                    </p>
                    <Button variant="outline" className="mt-4">Browse Files</Button>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setShowUploadDialog(false)}>Cancel</Button>
                  <Button onClick={handleUpload}>Upload</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="all">
            <TabsList className="mb-4">
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="processing">Processing</TabsTrigger>
              <TabsTrigger value="completed">Completed</TabsTrigger>
            </TabsList>

            <TabsContent value="all" className="m-0">
              <div className="border rounded-lg">
                <div className="grid grid-cols-12 gap-4 p-3 border-b bg-slate-50 text-sm font-medium text-slate-500">
                  <div className="col-span-4">Document</div>
                  <div className="col-span-2">Collection</div>
                  <div className="col-span-2">Status</div>
                  <div className="col-span-1">Chunks</div>
                  <div className="col-span-1">Size</div>
                  <div className="col-span-1">Uploaded</div>
                  <div className="col-span-1"></div>
                </div>
                <div className="divide-y">
                  {documents.map(doc => (
                    <div key={doc.id} className="grid grid-cols-12 gap-4 p-3 items-center hover:bg-slate-50">
                      <div className="col-span-4">
                        <div className="flex items-center gap-3">
                          <FileText className="w-5 h-5 text-slate-400" />
                          <span className="font-medium truncate">{doc.title}</span>
                        </div>
                      </div>
                      <div className="col-span-2 text-sm">{doc.collection}</div>
                      <div className="col-span-2">{getStatusBadge(doc.status)}</div>
                      <div className="col-span-1 text-sm">{doc.chunks || '-'}</div>
                      <div className="col-span-1 text-sm text-slate-500">{doc.size}</div>
                      <div className="col-span-1 text-sm text-slate-500">{doc.uploadedAt}</div>
                      <div className="col-span-1 flex justify-end">
                        <Button variant="ghost" size="icon">
                          <Trash2 className="w-4 h-4" />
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

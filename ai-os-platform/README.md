# 🤖 AI Operating System

A **production-grade, enterprise-level AI automation platform** that acts as a WhatsApp-based operating system for businesses.

[![Node.js](https://img.shields.io/badge/Node.js-20+-green.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-blue.svg)](https://www.typescriptlang.org/)
[![Fastify](https://img.shields.io/badge/Fastify-4.0+-black.svg)](https://www.fastify.io/)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

## 🎯 Overview

The AI Operating System is a comprehensive business automation platform that integrates:

- **📱 WhatsApp Business API** - Primary user interface
- **📧 Email Integration** - Gmail/Outlook sync with AI summarization
- **📅 Calendar Management** - Google Calendar with NLP event creation
- **📄 Document Intelligence** - AI-powered document generation and approval workflows
- **🧠 Knowledge Base** - RAG-powered semantic search and Q&A

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              CLIENT LAYER                                    │
│  WhatsApp Business API    │   Admin Dashboard (React)   │   Mobile Apps     │
└─────────────────────────────────────────────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           API GATEWAY LAYER                                  │
│  Rate Limiting │ JWT Auth │ Request Validation │ API Versioning             │
└─────────────────────────────────────────────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         APPLICATION LAYER (Node.js/TS)                       │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────────────┐    │
│  │  WhatsApp   │ │   Email     │ │  Calendar   │ │     Document        │    │
│  │   Module    │ │   Module    │ │   Module    │ │     Module          │    │
│  └─────────────┘ └─────────────┘ └─────────────┘ └─────────────────────┘    │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────────────┐    │
│  │  Knowledge  │ │     AI      │ │    Auth     │ │     Workflow        │    │
│  │   Module    │ │   Module    │ │   Module    │ │     Engine          │    │
│  └─────────────┘ └─────────────┘ └─────────────┘ └─────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         EVENT BUS LAYER (Redis + BullMQ)                     │
│  WhatsApp Queue │ Email Queue │ Document Queue │ Knowledge Queue            │
└─────────────────────────────────────────────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           DATA LAYER                                         │
│  PostgreSQL │ Redis │ Pinecone (Vector DB) │ S3-Compatible Storage          │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 🚀 Features

### Layer 1: WhatsApp Operating System
- ✅ Webhook handler with signature verification
- ✅ Message routing with intent recognition
- ✅ Interactive message support (buttons, lists)
- ✅ Session management with context
- ✅ Rate limiting and duplicate detection

### Layer 2: Email Integration
- ✅ Gmail API integration with OAuth2
- ✅ Email sync with history tracking
- ✅ AI-powered email summarization
- ✅ Smart reply generation
- ✅ Priority categorization

### Layer 3: Calendar Management
- ✅ Google Calendar API integration
- ✅ NLP-based event creation
- ✅ Availability checking
- ✅ Event reminders via WhatsApp

### Layer 4: Document Intelligence
- ✅ Template system with Handlebars
- ✅ AI-powered document drafting
- ✅ Multi-format export (PDF, DOCX)
- ✅ Approval workflows
- ✅ Version control

### Layer 5: Knowledge Base (RAG)
- ✅ Document ingestion and chunking
- ✅ OpenAI embedding generation
- ✅ Pinecone vector search
- ✅ Semantic Q&A with citations
- ✅ Hybrid search (keyword + semantic)

### System Features
- ✅ Multi-tenant architecture
- ✅ Role-based access control (RBAC)
- ✅ JWT authentication
- ✅ Rate limiting per tenant
- ✅ Comprehensive logging (Winston)
- ✅ Background job processing (BullMQ)
- ✅ Circuit breaker pattern
- ✅ Graceful shutdown handling

## 📋 Prerequisites

- **Node.js** 20+ 
- **PostgreSQL** 15+
- **Redis** 7+
- **Pinecone** account
- **OpenAI** API key
- **Google Cloud** project (for Gmail/Calendar)
- **Meta Business** account (for WhatsApp)

## 🛠️ Installation

### 1. Clone the Repository

```bash
git clone https://github.com/your-org/ai-os-platform.git
cd ai-os-platform/backend
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Environment Configuration

```bash
cp .env.example .env
# Edit .env with your credentials
```

Required environment variables:

```env
# Application
NODE_ENV=development
PORT=3000
JWT_SECRET=your-super-secret-jwt-key

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/ai_os_platform

# Redis
REDIS_URL=redis://localhost:6379

# OpenAI
OPENAI_API_KEY=sk-your-openai-api-key

# Google APIs
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret

# WhatsApp
WHATSAPP_ACCESS_TOKEN=your-whatsapp-token
WHATSAPP_PHONE_NUMBER_ID=your-phone-number-id
WHATSAPP_WEBHOOK_VERIFY_TOKEN=your-verify-token

# Pinecone
PINECONE_API_KEY=your-pinecone-api-key
PINECONE_INDEX_NAME=ai-os-knowledge

# Storage
AWS_ACCESS_KEY_ID=your-aws-key
AWS_SECRET_ACCESS_KEY=your-aws-secret
AWS_S3_BUCKET=ai-os-documents
```

### 4. Database Setup

```bash
# Run migrations
npm run db:migrate

# Seed initial data (optional)
npm run db:seed
```

### 5. Start the Server

```bash
# Development mode with hot reload
npm run dev

# Production mode
npm run build
npm start
```

## 📚 API Documentation

Once the server is running, access the Swagger UI at:

```
http://localhost:3000/docs
```

### Key Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/auth/login` | POST | User login |
| `/api/v1/auth/google` | GET | Google OAuth initiation |
| `/api/v1/whatsapp/webhook` | GET/POST | WhatsApp webhook |
| `/api/v1/email/accounts` | GET | List email accounts |
| `/api/v1/email/sync/:id` | POST | Sync emails |
| `/api/v1/calendar/events` | GET/POST | List/create events |
| `/api/v1/documents` | GET/POST | List/create documents |
| `/api/v1/knowledge/query` | POST | Query knowledge base |
| `/api/v1/admin/dashboard` | GET | Admin dashboard stats |

## 🧪 Testing

```bash
# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Run linting
npm run lint
```

## 📦 Deployment

### Docker Deployment

```bash
# Build Docker image
docker build -t ai-os-platform .

# Run container
docker run -p 3000:3000 --env-file .env ai-os-platform
```

### Kubernetes Deployment

```bash
# Apply manifests
kubectl apply -f k8s/
```

### Environment-Specific Considerations

**Production:**
- Use managed PostgreSQL (AWS RDS, Google Cloud SQL)
- Use managed Redis (AWS ElastiCache, Redis Cloud)
- Enable SSL/TLS
- Configure proper logging and monitoring
- Set up CI/CD pipeline

## 📊 Monitoring

### Health Checks

- **Liveness**: `GET /health/live`
- **Readiness**: `GET /health/ready`
- **Metrics**: `GET /metrics`

### Queue Monitoring

Access BullMQ dashboard at:
```
http://localhost:3000/admin/queues
```

## 🔒 Security

- JWT-based authentication
- Rate limiting per user/tenant
- Input validation with Zod
- SQL injection protection (Drizzle ORM)
- XSS protection (Helmet)
- CORS configuration
- Webhook signature verification

## 🏛️ Architecture Decisions

### Why Modular Monolith?

We chose a **Modular Monolith** architecture with a clear migration path to microservices:

| Factor | Decision |
|--------|----------|
| Team Size | Small team (2-5 engineers) |
| Time to Market | Faster with monolith |
| Operational Complexity | Lower - single deploy |
| Scalability Path | Horizontal scaling + service extraction |

**Migration to microservices when:**
- > 50,000 active users
- > 10 engineers on team
- Different scaling requirements per module

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [Fastify](https://www.fastify.io/) - Fast and low overhead web framework
- [Drizzle ORM](https://orm.drizzle.team/) - TypeScript ORM
- [BullMQ](https://docs.bullmq.io/) - Queue system
- [Pinecone](https://www.pinecone.io/) - Vector database
- [OpenAI](https://openai.com/) - LLM provider

## 📞 Support

For support, email support@ai-os-platform.com or join our Slack channel.

---

Built with ❤️ by the AI OS Team

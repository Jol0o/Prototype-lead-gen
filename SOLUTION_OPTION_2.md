# Solution Option 2: Microservices Architecture

## Executive Summary

A decoupled architecture with separate frontend (Next.js) and backend (Node.js/Express) services. The backend handles scheduled jobs, heavy processing, and business logic, while the frontend focuses on user experience.

**Best For**: Large scale (50k+ leads), complex business logic, need for flexible job scheduling

---

## Architecture Overview

```
┌──────────────┐
│  Next.js     │
│  Frontend    │
│  (Vercel)    │
└──────┬───────┘
       │
       │ REST API
       │
┌──────▼────────────────────────────┐
│   Node.js/Express Backend         │
│   (Railway/Render)                │
│                                   │
│  ┌─────────────┐  ┌────────────┐ │
│  │  API Routes │  │   Jobs     │ │
│  │             │  │ Scheduler  │ │
│  └─────────────┘  └────────────┘ │
└──────┬────────────────┬───────────┘
       │                │
   ┌───▼────┐      ┌────▼─────┐
   │ Postgres│      │  Redis   │
   │  (RDS)  │      │ (Queue)  │
   └───┬─────┘      └────┬─────┘
       │                 │
     ┌───▼─────────────────▼───┐
     │   SMTP (Nodemailer) + CRM│
     └─────────────────────────┘
```

---

## Technology Stack

| Component | Technology | Purpose |
|-----------|-----------|---------|
| **Frontend** | Next.js 16 | UI, SSR, API proxy |
| **Backend** | Node.js + Express + TypeScript | Business logic, jobs |
| **Database** | PostgreSQL (AWS RDS) | Persistent storage |
| **Job Queue** | BullMQ + Redis (self-hosted) | Reliable job scheduling |
| **ORM** | Prisma | Type-safe DB access |
| **Email** | Nodemailer + SMTP (Gmail App Password) | Transactional emails |
| **CRM Sync** | Direct API | Real-time integration |
| **Frontend Host** | Vercel | CDN, edge functions |
| **Backend Host** | Railway or Render (or AWS EC2) | Docker containers |

---

## Project Structure

### Frontend Repository

```
velvet-void-frontend/
├── app/
│   ├── api/
│   │   └── [...path]/
│   │       └── route.ts           # Proxy to backend API
│   ├── tracker/[vin]/
│   │   └── page.tsx               # Vehicle tracking page
│   ├── lib/
│   │   └── api-client.ts          # Backend API client
│   └── components/
│       ├── LeadCaptureModal.tsx
│       └── EmailPreferenceForm.tsx
├── .env.local
└── README.md
```

### Backend Repository

```
velvet-void-backend/
├── src/
│   ├── server.ts                  # Express app entry
│   ├── routes/
│   │   ├── vin.routes.ts          # GET /api/vin/:vin
│   │   ├── leads.routes.ts        # POST /api/leads
│   │   ├── pricing.routes.ts      # GET /api/pricing/:vin
│   │   └── health.routes.ts       # GET /health
│   ├── controllers/
│   │   ├── vin.controller.ts
│   │   ├── leads.controller.ts
│   │   └── pricing.controller.ts
│   ├── services/
│   │   ├── pricing.service.ts     # External pricing API
│   │   ├── email.service.ts       # Nodemailer SMTP integration
│   │   ├── crm.service.ts         # CRM API client
│   │   └── vehicle.service.ts     # Business logic
│   ├── jobs/
│   │   ├── queue.ts               # BullMQ queue setup
│   │   ├── workers/
│   │   │   ├── price-update.worker.ts
│   │   │   └── email-sender.worker.ts
│   │   └── schedulers/
│   │       └── daily-scheduler.ts # Cron to enqueue jobs
│   ├── db/
│   │   ├── client.ts              # Prisma client
│   │   └── repositories/
│   │       ├── lead.repository.ts
│   │       └── vehicle.repository.ts
│   ├── middleware/
│   │   ├── auth.middleware.ts
│   │   └── error.middleware.ts
│   ├── types/
│   │   └── index.ts
│   └── config/
│       └── index.ts               # Environment config
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── tests/
├── Dockerfile
├── docker-compose.yml
├── package.json
└── README.md
```

---

## Database Schema

**Same as Option 1** - PostgreSQL with Prisma ORM

```prisma
// prisma/schema.prisma
// (Identical to Option 1 schema)
```

---

## Backend API Design

### Core Endpoints

#### `GET /api/vin/:vin`
Lookup vehicle details by VIN.

```typescript
// src/routes/vin.routes.ts
router.get('/:vin', vinController.lookup);

// src/controllers/vin.controller.ts
async lookup(req, res) {
  const { vin } = req.params;
  const vehicle = await pricingService.lookupVIN(vin);
  res.json(vehicle);
}
```

#### `POST /api/leads`
Create new lead and vehicle subscription.

```typescript
// Request body
{
  "email": "user@example.com",
  "vin": "1HGCM82633A123456",
  "plateNumber": "ABC1234",
  "emailFrequency": "MONTHLY"
}

// Response
{
  "leadId": "uuid",
  "vehicleId": "uuid",
  "vehicle": {
    "make": "Honda",
    "model": "Accord",
    "year": 2023,
    "currentPrice": 28500
  },
  "nextEmailDate": "2025-01-26T09:00:00Z"
}
```

#### `GET /api/pricing/:vin/history`
Get price history for a vehicle.

```typescript
// Response
{
  "vin": "1HGCM82633A123456",
  "currentPrice": 28500,
  "history": [
    { "date": "2024-12-01", "price": 29000 },
    { "date": "2024-11-01", "price": 29500 }
  ]
}
```

---

## Job Scheduling System

### BullMQ Queue Architecture

```typescript
// src/jobs/queue.ts
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';

const connection = new Redis(process.env.REDIS_URL!, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
});

export const priceUpdateQueue = new Queue('price-updates', { connection });
export const emailQueue = new Queue('emails', { connection });
```

### Daily Scheduler (Cron)

```typescript
// src/jobs/schedulers/daily-scheduler.ts
import cron from 'node-cron';
import { priceUpdateQueue } from '../queue';
import { vehicleRepository } from '../../db/repositories/vehicle.repository';

// Run every day at 9:00 AM UTC
cron.schedule('0 9 * * *', async () => {
  console.log('Starting daily price update job...');
  
  // Get all vehicles due for email
  const dueVehicles = await vehicleRepository.findDueForUpdate();
  
  // Enqueue each vehicle for processing
  for (const vehicle of dueVehicles) {
    await priceUpdateQueue.add('update-price', {
      vehicleId: vehicle.id,
      vin: vehicle.vin
    }, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 }
    });
  }
  
  console.log(`Enqueued ${dueVehicles.length} vehicles for update`);
});
```

### Price Update Worker

```typescript
// src/jobs/workers/price-update.worker.ts
import { Worker } from 'bullmq';
import { pricingService } from '../../services/pricing.service';
import { vehicleRepository } from '../../db/repositories/vehicle.repository';
import { emailQueue } from '../queue';

const worker = new Worker('price-updates', async (job) => {
  const { vehicleId, vin } = job.data;
  
  // 1. Fetch new price from external API
  const newPrice = await pricingService.getCurrentPrice(vin);
  
  // 2. Get vehicle with history
  const vehicle = await vehicleRepository.findByIdWithHistory(vehicleId);
  const oldPrice = vehicle.currentPrice;
  const priceChange = newPrice - oldPrice;
  
  // 3. Save to database
  await vehicleRepository.updatePrice(vehicleId, newPrice);
  await vehicleRepository.addPriceHistory(vehicleId, newPrice, priceChange);
  
  // 4. If price changed significantly, enqueue email
  if (Math.abs(priceChange) > oldPrice * 0.05) { // 5% change
    await emailQueue.add('send-update', {
      vehicleId,
      email: vehicle.lead.email,
      oldPrice,
      newPrice,
      priceChange
    });
  }
  
  // 5. Update next email date
  const nextDate = calculateNextEmailDate(vehicle.emailFrequency, new Date());
  await vehicleRepository.updateNextEmailDate(vehicleId, nextDate);
  
  // 6. Sync with CRM
  await crmService.updateVehiclePrice(vehicle.lead.email, vin, newPrice);
  
}, { connection: new Redis(process.env.REDIS_URL) });

worker.on('completed', (job) => {
  console.log(`Job ${job.id} completed for vehicle ${job.data.vehicleId}`);
});

worker.on('failed', (job, err) => {
  console.error(`Job ${job.id} failed:`, err);
});
```

### Email Worker

```typescript
// src/jobs/workers/email-sender.worker.ts
import { Worker } from 'bullmq';
import { emailService } from '../../services/email.service';

const worker = new Worker('emails', async (job) => {
  const { email, oldPrice, newPrice, priceChange } = job.data;
  
  await emailService.sendPriceUpdateEmail({
    to: email,
    oldPrice,
    newPrice,
    priceChange
  });
  
}, { connection: new Redis(process.env.REDIS_URL!) });
```

---

## Email (Nodemailer + Gmail App Password)

```typescript
// src/services/email.service.ts
import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST ?? 'smtp.gmail.com',
  port: Number(process.env.SMTP_PORT ?? 465),
  secure: true,
  auth: {
    user: process.env.SMTP_USER, // Gmail address
    pass: process.env.SMTP_PASS, // Gmail App Password (requires 2FA)
  },
});

type PriceUpdateEmail = {
  to: string;
  oldPrice: number;
  newPrice: number;
  priceChange: number;
};

export const emailService = {
  async sendPriceUpdateEmail({ to, oldPrice, newPrice, priceChange }: PriceUpdateEmail) {
    const subject = `Your vehicle price update: $${newPrice.toLocaleString()}`;
    const html = `
      <p>Hello,</p>
      <p>Your vehicle price changed:</p>
      <ul>
        <li>Old price: $${oldPrice.toLocaleString()}</li>
        <li>New price: $${newPrice.toLocaleString()}</li>
        <li>Change: $${priceChange.toLocaleString()} (${Math.round((priceChange / oldPrice) * 100)}%)</li>
      </ul>
      <p>Manage your email frequency in your preferences.</p>
    `;

    await transporter.sendMail({
      from: process.env.SMTP_FROM ?? process.env.SMTP_USER,
      to,
      subject,
      html,
    });
  },
};
```

Environment variables:
```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
SMTP_FROM=Your App <your-email@gmail.com>
```

Notes:
- Gmail requires 2FA and App Passwords for SMTP; daily limits apply.
- For higher volume later, migrate to AWS SES.

---

## Frontend API Proxy

```typescript
// app/api/[...path]/route.ts
import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_API_URL || 'http://localhost:4000';

export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const apiPath = path.join('/');
  const searchParams = req.nextUrl.searchParams.toString();
  const url = `${BACKEND_URL}/api/${apiPath}${searchParams ? `?${searchParams}` : ''}`;
  
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
    },
  });
  
  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const apiPath = path.join('/');
  const body = await req.json();
  
  const response = await fetch(`${BACKEND_URL}/api/${apiPath}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  
  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}
```

---

## Deployment

### Backend Deployment (Railway)

**Dockerfile:**
```dockerfile
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma/

RUN npm ci --only=production
RUN npx prisma generate

COPY . .

RUN npm run build

EXPOSE 4000

CMD ["npm", "start"]
```

**railway.json:**
```json
{
  "build": {
    "builder": "DOCKERFILE",
    "dockerfilePath": "Dockerfile"
  },
  "deploy": {
    "startCommand": "npm start",
    "healthcheckPath": "/health"
  }
}
```

### Frontend Deployment (Vercel)

**`.env.production`:**
```env
BACKEND_API_URL=https://velvet-void-backend.railway.app
```

Deploy as usual with Vercel CLI or GitHub integration.

---

### Self-hosted Redis (Docker)

```yaml
# docker-compose.redis.yml
version: '3.8'
services:
  redis:
    image: redis:7-alpine
    command: ["redis-server", "--appendonly", "yes", "--requirepass", "${REDIS_PASSWORD}"]
    ports:
      - "6379:6379"
    volumes:
      - redis-data:/data
    restart: unless-stopped
volumes:
  redis-data:
```

Set environment variables:
```env
REDIS_PASSWORD=strongpassword
REDIS_URL=redis://:strongpassword@localhost:6379
```

Start Redis on the external server:
```bash
docker compose -f docker-compose.redis.yml up -d
```

Point backend workers and queues to `REDIS_URL`.

---

## Monitoring & Observability

### Job Monitoring Dashboard
BullMQ provides a built-in UI:
```typescript
// src/server.ts
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';

const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath('/admin/queues');

createBullBoard({
  queues: [
    new BullMQAdapter(priceUpdateQueue),
    new BullMQAdapter(emailQueue)
  ],
  serverAdapter
});

app.use('/admin/queues', serverAdapter.getRouter());
```

Access at: `https://your-backend.com/admin/queues`

### Logging
- Winston or Pino for structured logging
- Ship logs to Datadog, New Relic, or Axiom

### Alerts
- Set up alerts for failed jobs
- Monitor queue depth
- Track email delivery rates

---

## Cost Estimation (Monthly)

### Base Configuration (Railway/Render)

| Service | Tier | Cost |
|---------|------|------|
| **Vercel** | Hobby | $0 |
| **Railway** | 8GB RAM, 4 vCPU | $20-40 |
| **AWS RDS Postgres** | db.t3.small | $30 |
| **Redis (self-hosted)** | Docker on EC2 | Included in EC2 cost |
| **Email (Gmail SMTP)** | App Password | $0 (limits apply) |
| **Pricing API** | 50k lookups | $50-200 |
| **Total** | | **$100-250** |

**Scales** with backend resources and database size.

---

## AWS-Specific Architecture & Cost

### Recommendation (based on use case)

**Start with self-hosted Redis on EC2** for prototype/early production:
- Best for: <10k jobs/day, <2GB Redis memory, ~99.5% uptime SLO
- Lower cost, full control, easier to iterate

**Migrate to ElastiCache Multi-AZ** when scaling up:
- Best for: >50k jobs/day, 99.9%+ uptime requirement, automated failover
- Higher cost, managed backups/monitoring, multi-AZ HA

### Cost Scenarios (Monthly, us-east-1, approximate)

#### Option A: Self-hosted Redis on EC2

| Service | Tier | Cost |
|---------|------|------|
| **Vercel** | Hobby | $0 |
| **EC2** | t3.medium (backend + Redis) | $35-45 |
| **EBS** | gp3 50GB | $4-5 |
| **RDS Postgres** | db.t3.small (Single-AZ) | $30-45 |
| **Storage** | RDS 20GB | $5 |
| **SES** | 10k emails/month | $1 |
| **CloudWatch** | Basic monitoring | $2-5 |
| **Pricing API** | 50k lookups | $50-200 |
| **Total** | | **$127-305** |

#### Option B: Managed ElastiCache Multi-AZ

| Service | Tier | Cost |
|---------|------|------|
| **Vercel** | Hobby | $0 |
| **EC2** | t3.small (backend only) | $20-25 |
| **ElastiCache** | cache.t3.small (Multi-AZ) | $80-180 |
| **RDS Postgres** | db.t3.small (Single-AZ) | $30-45 |
| **Storage** | RDS 20GB | $5 |
| **SES** | 10k emails/month | $1 |
| **CloudWatch** | Basic monitoring | $2-5 |
| **Pricing API** | 50k lookups | $50-200 |
| **Total** | | **$188-461** |

**Notes:**
- Prices vary by region, instance family, reserved vs on-demand
- Intra-VPC traffic is free; internet egress billed separately
- Self-hosted Redis: enable AOF persistence and regular EBS snapshots
- ElastiCache: includes automated backups, TLS, and multi-AZ failover

---

## Pros & Cons

### ✅ Advantages
- **Full control** over job scheduling and execution
- **No timeout limits** for long-running jobs
- **Better for batch processing** (10k+ records)
- **Job retry logic** with BullMQ
- **Separate scaling** of frontend and backend
- **Can handle complex business logic**
- **Multiple workers** for parallel processing

### ❌ Limitations
- **More infrastructure** to manage
- **Higher complexity** (two codebases)
- **More expensive** at small scale
- **Requires DevOps knowledge**
- **Two separate deployments**
- **API versioning** needed

---

## When to Choose This Option

Choose Option 2 if:
- ✅ Expected volume > 50k leads
- ✅ Need complex processing (batch jobs, ML models)
- ✅ Require guaranteed job execution
- ✅ Plan to add more backend developers
- ✅ Need detailed job monitoring
- ✅ Want flexibility for future features

---

## Questions for CEO/CTO

1. **Scale**: How many leads expected in year 1?
2. **Team**: Planning to hire backend developers?
3. **DevOps**: Do you have infrastructure management experience?
4. **Budget**: Comfortable with $300-500/mo infrastructure costs?
5. **Timeline**: Can allocate 4-6 weeks for initial development?

---

## Next Steps

- [ ] Set up GitHub repositories (frontend + backend)
- [ ] Provision PostgreSQL and Redis instances
- [ ] Set up Railway project
- [ ] Build backend API skeleton
- [ ] Implement job queue system
- [ ] Create frontend API client
- [ ] Deploy staging environments
- [ ] Load test with sample data
- [ ] Monitor and optimize

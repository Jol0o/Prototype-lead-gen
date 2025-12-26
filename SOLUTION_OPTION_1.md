# Solution Option 1: Serverless Architecture

## Executive Summary

A fully serverless solution leveraging Next.js API routes, managed database, and scheduled cron jobs. This approach minimizes infrastructure overhead while providing a production-ready vehicle tracking and lead generation system.

**Best For**: Fast launch, small-to-medium scale (up to 50k leads), limited DevOps resources

---

## Architecture Overview

```
┌─────────────────┐
│   Next.js App   │
│   (Frontend +   │
│   API Routes)   │
└────────┬────────┘
         │
    ┌────┴─────────────────────────┐
    │                              │
┌───▼────────┐            ┌────────▼─────┐
│ PostgreSQL │            │ Vercel Cron  │
│ (Supabase) │            │ (Scheduler)  │
└───┬────────┘            └────────┬─────┘
    │                              │
    │         ┌────────────────────┘
    │         │
┌───▼─────────▼───┐       ┌──────────────┐
│  Resend Email   │       │  CRM System  │
│     Service     │       │  (Webhook)   │
└─────────────────┘       └──────────────┘
```

---

## Technology Stack

| Component | Technology | Purpose |
|-----------|-----------|---------|
| **Frontend** | Next.js 16 | Server components, routing |
| **Database** | PostgreSQL (Supabase) | Lead & vehicle data |
| **ORM** | Prisma | Type-safe database access |
| **Cron Jobs** | Vercel Cron | Scheduled price updates |
| **Email** | Resend | Transactional emails |
| **CRM Sync** | Zapier or Direct API | Lead management |
| **Hosting** | Vercel | Auto-scaling deployment |

---

## Database Schema

```prisma
// prisma/schema.prisma

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

model Lead {
  id                String    @id @default(uuid())
  email             String    @unique
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt
  
  vehicles          Vehicle[]
  
  @@map("leads")
}

model Vehicle {
  id                String          @id @default(uuid())
  vin               String          @unique
  plateNumber       String?
  leadId            String
  lead              Lead            @relation(fields: [leadId], references: [id], onDelete: Cascade)
  
  // Vehicle Details
  make              String
  model             String
  year              Int
  bodyClass         String?
  trim              String?
  
  // Pricing
  currentPrice      Decimal         @db.Decimal(10, 2)
  lastPriceCheck    DateTime        @default(now())
  
  // Email Preferences
  emailFrequency    EmailFrequency  @default(MONTHLY)
  nextEmailDate     DateTime
  isActive          Boolean         @default(true)
  
  priceHistory      PriceHistory[]
  
  createdAt         DateTime        @default(now())
  updatedAt         DateTime        @updatedAt
  
  @@index([nextEmailDate, isActive])
  @@map("vehicles")
}

model PriceHistory {
  id                String    @id @default(uuid())
  vehicleId         String
  vehicle           Vehicle   @relation(fields: [vehicleId], references: [id], onDelete: Cascade)
  
  price             Decimal   @db.Decimal(10, 2)
  priceChange       Decimal?  @db.Decimal(10, 2)
  checkedAt         DateTime  @default(now())
  
  @@index([vehicleId, checkedAt])
  @@map("price_history")
}

enum EmailFrequency {
  MONTHLY
  QUARTERLY
  BIANNUALLY
}
```

---

## Project Structure

```
velvet-void-production/
├── app/
│   ├── api/
│   │   ├── vin/
│   │   │   └── route.ts              # VIN/Plate lookup endpoint
│   │   ├── leads/
│   │   │   ├── create/
│   │   │   │   └── route.ts          # Create lead + vehicle
│   │   │   └── update-preferences/
│   │   │       └── route.ts          # Update email frequency
│   │   ├── pricing/
│   │   │   ├── current/
│   │   │   │   └── route.ts          # Get current price
│   │   │   └── history/
│   │   │       └── route.ts          # Get price history
│   │   └── cron/
│   │       └── monthly-updates/
│   │           └── route.ts          # Daily job to check/send emails
│   ├── tracker/[vin]/
│   │   └── page.tsx                  # Vehicle tracking page
│   ├── lib/
│   │   ├── db/
│   │   │   ├── client.ts             # Prisma client singleton
│   │   │   └── queries.ts            # Reusable queries
│   │   ├── pricing-api.ts            # External pricing API client
│   │   ├── email-service.ts          # Resend email templates
│   │   └── crm-sync.ts               # CRM webhook integration
│   └── components/
│       ├── LeadCaptureModal.tsx
│       └── EmailPreferenceForm.tsx
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── scripts/
│   └── seed.ts                       # Development data seeding
├── vercel.json                       # Cron configuration
├── .env.example
└── README.md
```

---

## Scheduled Job Configuration

### vercel.json
```json
{
  "crons": [
    {
      "path": "/api/cron/monthly-updates",
      "schedule": "0 9 * * *"
    }
  ]
}
```

### Job Logic Flow

**`/api/cron/monthly-updates/route.ts`**

1. **Authenticate Request** (verify Vercel cron secret)
2. **Query Due Vehicles**
   ```typescript
   const vehicles = await prisma.vehicle.findMany({
     where: {
       isActive: true,
       nextEmailDate: { lte: new Date() }
     },
     include: { lead: true, priceHistory: true }
   });
   ```
3. **For Each Vehicle:**
   - Call pricing API to get updated valuation
   - Compare with last price
   - Save to `PriceHistory`
   - If price changed significantly (>5%), send email
   - Calculate `nextEmailDate` based on `emailFrequency`
   - Sync with CRM
4. **Return Summary** (processed count, errors)

---

## API Endpoints

### Public Endpoints

#### `POST /api/vin`
Lookup vehicle details by VIN or license plate.

**Request:**
```json
{
  "vin": "1HGCM82633A123456",
  "plateNumber": "ABC1234",
  "state": "UT"
}
```

**Response:**
```json
{
  "make": "Honda",
  "model": "Accord",
  "year": 2023,
  "bodyClass": "Sedan",
  "currentPrice": 28500
}
```

#### `POST /api/leads/create`
Create lead and subscribe to vehicle tracking.

**Request:**
```json
{
  "email": "user@example.com",
  "vin": "1HGCM82633A123456",
  "emailFrequency": "MONTHLY"
}
```

**Response:**
```json
{
  "leadId": "uuid",
  "vehicleId": "uuid",
  "nextEmailDate": "2025-01-26T09:00:00Z"
}
```

### Protected Endpoints

#### `GET /api/cron/monthly-updates`
Scheduled job endpoint (Vercel cron only).

**Headers:**
```
Authorization: Bearer <CRON_SECRET>
```

---

## Email Strategy

### Templates

**Monthly Price Update Email**
```typescript
{
  from: 'Action Auto <alerts@actionautoutah.com>',
  to: lead.email,
  subject: `${vehicle.year} ${vehicle.make} ${vehicle.model} - Price Update`,
  html: `
    <h1>Your Vehicle Value Update</h1>
    <p>Current Market Value: <strong>$${currentPrice}</strong></p>
    <p>Change from last month: <span style="color: ${isPositive ? 'green' : 'red'}">
      ${priceChange > 0 ? '+' : ''}${priceChange}
    </span></p>
    <a href="${trackingUrl}">View Full History</a>
  `
}
```

### Frequency Logic
```typescript
function calculateNextEmailDate(frequency: EmailFrequency, lastDate: Date): Date {
  const next = new Date(lastDate);
  switch (frequency) {
    case 'MONTHLY':
      next.setMonth(next.getMonth() + 1);
      break;
    case 'QUARTERLY':
      next.setMonth(next.getMonth() + 3);
      break;
    case 'BIANNUALLY':
      next.setMonth(next.getMonth() + 6);
      break;
  }
  return next;
}
```

---

## CRM Integration

### Webhook Approach (Recommended)
Send lead data to CRM via webhook when created:

```typescript
// app/lib/crm-sync.ts
export async function syncLeadToCRM(lead: Lead, vehicle: Vehicle) {
  await fetch(process.env.CRM_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: lead.email,
      firstName: '',
      lastName: '',
      vehicleVin: vehicle.vin,
      vehicleDescription: `${vehicle.year} ${vehicle.make} ${vehicle.model}`,
      estimatedValue: vehicle.currentPrice,
      source: 'Vehicle Tracker'
    })
  });
}
```

### Alternative: Zapier Integration
1. Create Zap trigger: Webhook POST
2. Action: Add contact to CRM
3. Call Zapier webhook from Next.js API

---

## Deployment Steps

### 1. Environment Variables
```env
# Database
DATABASE_URL="postgresql://..."

# Pricing API
PRICING_API_KEY="..."
PRICING_API_URL="https://api.pricing-provider.com"

# Email
RESEND_API_KEY="re_..."

# CRM
CRM_WEBHOOK_URL="https://..."

# Cron Security
CRON_SECRET="..."
```

### 2. Database Setup
```bash
# Install dependencies
npm install

# Push schema to database
npx prisma db push

# Generate Prisma client
npx prisma generate

# Seed test data (optional)
npm run seed
```

### 3. Deploy to Vercel
```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel --prod

# Set environment variables in Vercel dashboard
```

### 4. Enable Vercel Cron (requires Pro plan)
- Upgrade to Vercel Pro ($20/mo)
- Cron jobs automatically deployed with `vercel.json`

---

## Monitoring & Maintenance

### Logging
- Use Vercel Analytics for API monitoring
- Log cron job results to database or external service (Axiom, Datadog)

### Error Handling
```typescript
// Wrap cron job in try-catch
try {
  await processVehicleUpdates();
} catch (error) {
  await sendAdminAlert(error);
  return NextResponse.json({ error: error.message }, { status: 500 });
}
```

### Health Checks
Create `/api/health` endpoint to monitor system status.

---

## Cost Estimation (Monthly)

| Service | Tier | Cost |
|---------|------|------|
| **Vercel** | Pro | $20 |
| **Supabase** | Pro | $25 |
| **Resend** | 10k emails/mo | $20 |
| **Pricing API** | 50k lookups | $50-200 |
| **Total** | | **$115-265** |

**Scales linearly** with volume up to ~50k leads.

---

## Pros & Cons

### ✅ Advantages
- **Fast deployment** (single codebase, one deployment)
- **Auto-scaling** (serverless functions scale to zero)
- **Low maintenance** (managed database, no servers)
- **Cost-effective** at small-to-medium scale
- **Built-in monitoring** (Vercel dashboard)

### ❌ Limitations
- **Cron frequency** limited (daily on Pro plan)
- **Function timeout** (60 seconds on Pro)
- **Requires Vercel Pro** for production crons ($20/mo)
- **Less control** over job execution timing
- **Not ideal** for batch processing >10k records

---

## Questions for CEO/CTO

1. **Pricing API**: What provider and rate limits?
2. **CRM**: Which system? Real-time or batch sync?
3. **Scale**: Expected leads in first 6 months?
4. **Budget**: Comfortable with $200-300/mo infrastructure costs?
5. **Timeline**: Target launch date?

---

## Next Steps

- [ ] Clarify pricing API integration details
- [ ] Confirm CRM system and access
- [ ] Set up development environment
- [ ] Build database migrations
- [ ] Implement pricing API client
- [ ] Create email templates
- [ ] Deploy staging environment
- [ ] Test cron job execution
- [ ] Launch beta with limited users

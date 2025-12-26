# Velvet Void - AI Coding Instructions

## Project Overview
A Next.js 16 vehicle value tracking application that provides simulated market valuations for cars based on VIN lookups. The app is designed as a lead generation tool for Action Auto Utah, featuring email capture and monthly value alerts.

## Architecture

### Core Data Flow
1. User enters VIN → `VinForm` (client component) → Navigate to `/tracker/[vin]`
2. Server component fetches NHTSA vehicle details via `fetchVehicleDetails(vin)`
3. Generate deterministic simulated valuation using `getSimulatedValuation()` with seeded RNG
4. Display interactive chart and trigger `LeadCaptureModal` after 3s delay
5. Email capture sends POST to `/api/email/route.ts` using Resend API

### Key Files
- [app/lib/nhtsa.ts](app/lib/nhtsa.ts) - NHTSA API integration for VIN decoding
- [app/lib/valuation.ts](app/lib/valuation.ts) - Seeded random valuation generator (consistent per VIN)
- [app/tracker/[vin]/page.tsx](app/tracker/[vin]/page.tsx) - Main tracker page (server component)
- [app/api/email/route.ts](app/api/email/route.ts) - Email notification handler using Resend

## Tech Stack & Patterns

### Next.js App Router (v16)
- Use `async` server components by default (see [tracker/[vin]/page.tsx](app/tracker/[vin]/page.tsx#L10))
- Mark interactive components with `'use client'` directive (forms, modals, charts)
- Dynamic params: `const { vin } = await params;` (params is now a Promise)

### Styling System
Custom utility-first CSS using Tailwind + CSS variables in [globals.css](app/globals.css). Key patterns:
- Use semantic color classes: `.bg-background`, `.text-foreground`, `.bg-primary`
- Predefined component classes: `.btn`, `.btn-primary`, `.btn-outline`, `.input`
- Dark mode support via `.dark` class with HSL CSS variables
- **Important**: Do NOT add arbitrary Tailwind colors (no `bg-blue-500`). Use CSS variable-based classes only

### Component Patterns
- Icons: Use `lucide-react` (already imported: `ArrowLeft`, `Car`, `Calendar`, etc.)
- Charts: Use `recharts` library with `ResponsiveContainer` wrapper
- Forms: Client components with local state, call `router.push()` for navigation
- Modals: Absolute positioned with backdrop blur, use localStorage for persistence

### Data Generation
Valuations are **seeded pseudorandom** (not truly random):
- Hash VIN → seed → deterministic price history using `splitmix32` + `cyrb128`
- This ensures consistent graphs on page reloads for the same VIN
- Generates 24 months of data (12 past, 12 future) with ~1% monthly depreciation

## Development Commands
```bash
npm run dev      # Start dev server on localhost:3000
npm run build    # Production build
npm run lint     # ESLint check
```

## Environment Variables
- `RESEND_API_KEY` - Required for email functionality (test mode sends only to account owner)

## Important Conventions

### Error Handling
- VIN validation: Check for null response from `fetchVehicleDetails()`, show "Invalid VIN" page
- API errors: Return JSON with error + details + stack trace for debugging
- Email failures: Log but don't crash user experience (prototype mode)

### File Organization
- Components in `app/components/` (flat structure, no subdirs)
- Lib/utilities in `app/lib/`
- API routes in `app/api/[name]/route.ts`
- No `src/` directory - all app code in `app/`

### Naming Patterns
- Components: PascalCase (e.g., `LeadCaptureModal.tsx`)
- Utilities: camelCase (e.g., `fetchVehicleDetails`)
- CSS classes: kebab-case for custom, predefined utility classes

## Common Tasks

### Adding a New Component
1. Create in `app/components/ComponentName.tsx`
2. Add `'use client'` if it needs hooks/interactivity
3. Import from relative path: `import ComponentName from './components/ComponentName'`
4. Use predefined CSS classes (`.btn`, `.input`) over inline Tailwind where possible

### Adding API Endpoints
- Create `app/api/[route]/route.ts`
- Export `POST`, `GET`, etc. as async functions
- Return `NextResponse.json()` for all responses
- Import shared logic from `app/lib/` as needed

### Modifying Valuation Logic
All pricing logic is in [app/lib/valuation.ts](app/lib/valuation.ts). The seeded RNG ensures consistency, so changes will affect all VINs deterministically. Base prices are hardcoded by body class (truck: $55k, SUV: $45k, sedan: $28k).

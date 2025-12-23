import { fetchVehicleDetails } from '../../lib/nhtsa';
import { getSimulatedValuation } from '../../lib/valuation';
import ValueChart from '../../components/ValueChart';
import LeadCaptureModal from '../../components/LeadCaptureModal';
import ValueHistorySection from '../../components/ValueHistorySection';
import { ArrowLeft, Car, Calendar, Tag } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';

export default async function TrackerPage({ params }: { params: Promise<{ vin: string }> }) {
    const { vin } = await params;
    const details = await fetchVehicleDetails(vin);

    if (!details) {
        return (
            <div className="min-h-screen flex items-center justify-center flex-col gap-4 bg-background text-foreground">
                <h1 className="text-2xl font-bold">Invalid VIN</h1>
                <Link href="/" className="text-primary hover:underline">Go Back</Link>
            </div>
        );
    }

    // Generate simulated history
    const valuationHistory = getSimulatedValuation(details.ModelYear, details.BodyClass, vin);
    const currentValue = valuationHistory[valuationHistory.length - 1].value;
    const startValue = valuationHistory[0].value;
    const change = currentValue - startValue;
    const isPositive = change > 0;

    const formatCurrency = (val: number) =>
        new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);

    return (
        <main className="min-h-screen bg-muted/30 p-4 md:p-8 w-full">
            <div className="container mx-auto space-y-8">

                {/* Nav */}
                <Link href="/" className="flex items-center mb-4 text-sm text-muted-foreground hover:text-foreground transition-colors">
                    <ArrowLeft className="h-4 w-4 mr-1" /> Back to Search
                </Link>

                {/* Header Content */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
                    <div>
                        <div className="flex items-center gap-2 text-muted-foreground mb-2">
                            <span className="bg-secondary px-2 py-0.5 rounded text-xs font-mono text-secondary-foreground">
                                VIN: {vin}
                            </span>
                        </div>
                        <h1 className="text-3xl md:text-5xl font-bold text-foreground">
                            {details.ModelYear} {details.Make} {details.Model}
                        </h1>
                        <p className="text-lg text-muted-foreground mt-1">
                            {details.Trim} {details.BodyClass}
                        </p>
                    </div>

                    <div className="text-right">
                        <div className="text-sm text-muted-foreground mb-1">Est. Market Value</div>
                        <div className="text-4xl font-bold text-foreground">
                            {formatCurrency(currentValue)}
                        </div>
                        <div className={`text-sm font-medium ${isPositive ? 'text-green-600' : 'text-red-500'} flex items-center justify-end gap-1`}>
                            {isPositive ? '+' : ''}{formatCurrency(change)} (6 mo)
                        </div>
                    </div>
                </div>

                {/* Main Graph Card - Now Client Component */}
                <ValueHistorySection fullData={valuationHistory} />

                {/* Details Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Card 1 */}
                    <div className="bg-card rounded-xl border border-border p-6 text-card-foreground">
                        <h4 className="flex items-center gap-2 font-semibold mb-4 text-foreground">
                            <Car className="h-4 w-4 text-primary" /> Vehicle Details
                        </h4>
                        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
                            <dt className="text-muted-foreground">Year</dt> <dd className="font-medium text-right">{details.ModelYear}</dd>
                            <dt className="text-muted-foreground">Make</dt> <dd className="font-medium text-right">{details.Make}</dd>
                            <dt className="text-muted-foreground">Model</dt> <dd className="font-medium text-right">{details.Model}</dd>
                            <dt className="text-muted-foreground">Body</dt> <dd className="font-medium text-right">{details.BodyClass}</dd>
                        </dl>
                    </div>

                    {/* Card 2 - CTA */}
                    <div className="bg-primary rounded-xl p-6 text-primary-foreground flex flex-col justify-between">
                        <div>
                            <h4 className="font-bold text-lg mb-2">Sell or Trade Today</h4>
                            <p className="text-primary-foreground/90 text-sm mb-6">
                                Market demand for {details.Model}s is high right now. Lock in your offer before depreciation hits next month.
                            </p>
                        </div>
                        <button className="bg-background text-foreground font-bold py-3 px-4 rounded-lg hover:bg-secondary transition w-full">
                            Get Instant Offer
                        </button>
                    </div>
                </div>
            </div>

            {/* The "Hooks" - Modal pops up specifically here */}
            <LeadCaptureModal vin={vin} />
        </main>
    );
}

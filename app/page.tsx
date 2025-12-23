import VinForm from './components/VinForm';
import { ShieldCheck, TrendingUp, Bell } from 'lucide-react';

export default function Home() {
    return (
        <main className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
            <div className="w-full container flex flex-col items-center">

                {/* Header Section */}
                <div className="text-center mb-12 space-y-4">
                    <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-secondary text-secondary-foreground text-sm font-medium border border-border mb-4">
                        <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                        </span>
                        New: Live Local Market Data
                    </div>

                    <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-foreground">
                        Track Your Car's <span className="text-primary">Real Value</span>
                    </h1>

                    <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mt-4">
                        Don't guess. Know exactly what your vehicle is worth today and get notified when the market changes.
                    </p>
                </div>

                {/* Action Card */}
                <div className="w-full max-w-md bg-card text-card-foreground rounded-xl shadow-2xl p-6 md:p-8 border border-border">
                    <VinForm />
                </div>

                {/* Feature Grid */}
                <div className="grid grid-cols- md:grid-cols-3 gap-8 mt-16 text-center w-full">
                    <div className="flex flex-col items-center p-4">
                        <div className="h-12 w-12 rounded-full bg-secondary flex items-center justify-center text-primary mb-4">
                            <TrendingUp className="h-6 w-6" />
                        </div>
                        <h3 className="font-bold text-foreground">Historical Tracking</h3>
                        <p className="text-sm text-muted-foreground mt-2">See how your car's value moves over time.</p>
                    </div>
                    <div className="flex flex-col items-center p-4">
                        <div className="h-12 w-12 rounded-full bg-secondary flex items-center justify-center text-primary mb-4">
                            <Bell className="h-6 w-6" />
                        </div>
                        <h3 className="font-bold text-foreground">Monthly Alerts</h3>
                        <p className="text-sm text-muted-foreground mt-2">Get an email when your car goes up in value.</p>
                    </div>
                    <div className="flex flex-col items-center p-4">
                        <div className="h-12 w-12 rounded-full bg-secondary flex items-center justify-center text-primary mb-4">
                            <ShieldCheck className="h-6 w-6" />
                        </div>
                        <h3 className="font-bold text-foreground">Verified Offers</h3>
                        <p className="text-sm text-muted-foreground mt-2">Get instant cash offers from Action Auto.</p>
                    </div>
                </div>

            </div>
        </main>
    )
}

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';

export default function VinForm() {
    const [vin, setVin] = useState('');
    const [loading, setLoading] = useState(false);
    const router = useRouter();

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (vin.length < 5) return; // Basic check

        setLoading(true);
        // Simulate a brief check
        setTimeout(() => {
            router.push(`/tracker/${vin}`);
        }, 800);
    };

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 w-full max-w-sm">
            <div className="flex flex-col gap-2">
                <label htmlFor="vin" className="text-sm font-medium text-foreground">
                    Enter License Plate or VIN
                </label>
                <input
                    id="vin"
                    type="text"
                    placeholder="e.g. 1HGCM826..."
                    value={vin}
                    onChange={(e) => setVin(e.target.value.toUpperCase())}
                    className="input"
                    required
                />
            </div>
            <button type="submit" className="btn btn-primary w-full" disabled={loading}>
                {loading ? (
                    <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Checking Database...
                    </>
                ) : (
                    'Track My Car\'s Value'
                )}
            </button>
            <p className="text-sm text-muted-foreground text-center">
                Action Auto Utah - Trusted Valuation Tool
            </p>
        </form>
    );
}

'use client';

import { useState } from 'react';
import ValueChart from './ValueChart';
import { ValuationPoint } from '../lib/valuation';

interface ValueHistorySectionProps {
    fullData: ValuationPoint[];
}

export default function ValueHistorySection({ fullData }: ValueHistorySectionProps) {
    const [filter, setFilter] = useState<'6m' | '1y' | 'all'>('6m');

    // Filter logic
    const getData = () => {
        // Full data is 24 months (12 past, 12 future)
        // Adjust these slices based on how getSimulatedValuation generates data
        // Currently: 24 months total. Start is 12 months ago.
        // Index 12 is roughly "today".

        switch (filter) {
            case '6m':
                // Show 6 months past + future context? Or just past 6 months?
                // Request implies "History", so likely past.
                // But generally users want to see the trend leading up to today.
                // Let's grab the LAST 6 months available in the set to show "recent history"
                // OR centering on today.
                // Let's show: [Today - 6 months] to [Today]
                // "24 months" generated total. 
                // Let's just slice from the end to keep it simple.
                return fullData.slice(-7); // Last 6-7 points
            case '1y':
                return fullData.slice(-13); // Last 12-13 points
            case 'all':
            default:
                return fullData;
        }
    };

    const filteredData = getData();

    return (
        <div className="bg-card rounded-xl border border-border shadow-sm p-6 overflow-hidden mb-4">
            <div className="flex justify-between items-center mb-4">
                <h3 className="font-semibold text-lg text-card-foreground">Value History</h3>
                <div className="flex bg-secondary rounded-lg border border-border p-1">
                    <button
                        onClick={() => setFilter('6m')}
                        className={`text-xs px-3 py-1 rounded transition-colors ${filter === '6m' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                        6 Months
                    </button>
                    <button
                        onClick={() => setFilter('1y')}
                        className={`text-xs px-3 py-1 rounded transition-colors ${filter === '1y' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                        1 Year
                    </button>
                    <button
                        onClick={() => setFilter('all')}
                        className={`text-xs px-3 py-1 rounded transition-colors ${filter === 'all' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                        All Time
                    </button>
                </div>
            </div>
            <ValueChart data={filteredData} />
        </div>
    );
}

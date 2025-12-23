export interface ValuationPoint {
    date: string;
    value: number;
}

// Simple seeded random number generator (Linear Congruential Generator)
function splitmix32(a: number) {
    return function () {
        a |= 0;
        a = a + 0x9e3779b9 | 0;
        let t = a ^ a >>> 16;
        t = Math.imul(t, 0x21f0aaad);
        t = t ^ t >>> 15;
        t = Math.imul(t, 0x735a2d97);
        return ((t = t ^ t >>> 15) >>> 0) / 4294967296;
    }
}

function cyrb128(str: string) {
    let h1 = 1779033703, h2 = 3144134277,
        h3 = 1013904242, h4 = 2773480762;
    for (let i = 0, k; i < str.length; i++) {
        k = str.charCodeAt(i);
        h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
        h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
        h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
        h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    return (h1 ^ h2 ^ h3 ^ h4) >>> 0;
}

export function getSimulatedValuation(year: string, bodyClass: string, vin: string): ValuationPoint[] {
    const currentYear = new Date().getFullYear();
    const vehicleYear = parseInt(year);

    // Seed the RNG with the VIN so the graph is consistent across reloads
    const seed = cyrb128(vin);
    const rand = splitmix32(seed);

    // Base price guesstimates
    let basePrice = 30000;
    if (bodyClass.toLowerCase().includes('truck')) basePrice = 55000;
    if (bodyClass.toLowerCase().includes('suv')) basePrice = 45000;
    if (bodyClass.toLowerCase().includes('sedan')) basePrice = 28000;
    if (bodyClass.toLowerCase().includes('luxury')) basePrice = 65000;

    // Depreciation curve: -15% first year, -10% thereafter approximately
    let currentValue = basePrice;
    const history: ValuationPoint[] = [];

    // Generate 24 months of data (past year + next year) to give enough buffer for filtering
    // Start from 12 months ago
    const startMonth = new Date();
    startMonth.setMonth(startMonth.getMonth() - 12);

    // Age factor
    const age = currentYear - vehicleYear;
    // Apply initial age depreciation
    for (let i = 0; i < age; i++) {
        currentValue = currentValue * 0.88; // 12% drop per year roughly
    }

    for (let i = 0; i < 24; i++) {
        const d = new Date(startMonth);
        d.setMonth(d.getMonth() + i);

        // Add seeded random noise
        const noise = (rand() - 0.5) * 500;
        // Slowly depreciate month over month
        currentValue = currentValue - (currentValue * 0.008); // ~1% drop per month

        history.push({
            date: d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
            value: Math.round(currentValue + noise)
        });
    }

    return history;
}

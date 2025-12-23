'use client';

import {
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer
} from 'recharts';
import { useId } from 'react';

interface ValueChartProps {
    data: { date: string; value: number }[];
}

export default function ValueChart({ data }: ValueChartProps) {
    // Format currency for axis and tooltip
    const formatCurrency = (val: number) => {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD',
            maximumSignificantDigits: 3
        }).format(val);
    };

    // Using CSS variable colors converted to hex for Recharts
    // --primary: 240 5.9% 10% -> #18181b (approx for Zinc-950)
    // But for the chart, a solid dark area might be too much, so we'll use a slightly lighter shade
    // or stick to a compatible accent color. Let's use a standard "Zinc-500" or similar for the line.
    const chartColor = "#3f3f46"; // Zinc-700

    const id = useId();

    if (!data || data.length === 0) return <div className="h-full w-full flex items-center justify-center text-muted-foreground">No data available</div>;

    return (
        <div style={{ width: '100%', height: 350, minHeight: 350 }} className="w-full mt-6">
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                    data={data}
                    margin={{
                        top: 10,
                        right: 0,
                        left: 0,
                        bottom: 0,
                    }}
                >
                    <defs>
                        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={chartColor} stopOpacity={0.3} />
                            <stop offset="95%" stopColor={chartColor} stopOpacity={0} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E4E4E7" />
                    <XAxis
                        dataKey="date"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 12, fill: '#71717A' }}
                        dy={10}
                    />
                    <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 12, fill: '#71717A' }}
                        tickFormatter={formatCurrency}
                        width={60}
                    />
                    <Tooltip
                        contentStyle={{
                            borderRadius: '8px',
                            border: '1px solid #E4E4E7',
                            backgroundColor: '#FFFFFF',
                            color: '#09090B',
                            boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                        }}
                        itemStyle={{ color: '#09090B' }}
                        formatter={(value: number | undefined) => [
                            value !== undefined ? formatCurrency(value) : '',
                            'Est. Market Value'
                        ]}
                    />
                    <Area
                        type="monotone"
                        dataKey="value"
                        stroke={chartColor}
                        strokeWidth={2}
                        fillOpacity={1}
                        fill={`url(#${id})`}
                    />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}

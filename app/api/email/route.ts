import { Resend } from 'resend';
import { NextRequest, NextResponse } from 'next/server';
import { fetchVehicleDetails } from '../../lib/nhtsa';
import { getSimulatedValuation } from '../../lib/valuation';

// For this prototype, we are using the key directly.
// In production, this MUST be process.env.RESEND_API_KEY
const resend = new Resend('re_PTAKUdD7_KYk3zhCajbXEjpRhfBPcpBpU');

export async function POST(req: NextRequest) {
    try {
        const { email, vin } = await req.json();

        if (!email || !vin) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        // Fetch real details
        const details = await fetchVehicleDetails(vin);
        const description = details
            ? `${details.ModelYear} ${details.Make} ${details.Model}`
            : `Vehicle (${vin})`;

        // Get value
        let valueDisplay = 'Unknown Value';
        if (details) {
            const history = getSimulatedValuation(details.ModelYear, details.BodyClass, vin);
            // Last item is "current/future", but let's grab the one corresponding to "now" roughly.
            // The simulation returns past + future. The last element of the array is usually the furthest future point.
            // In page.tsx: const currentValue = valuationHistory[valuationHistory.length - 1].value;
            // We will match that logic for consistency, or maybe pick the middle if we want "today".
            // page.tsx uses the LAST element as "current" (which might actually be 6 months out based on the code comment "next 6 months forecast").
            // Let's stick to page.tsx logic for consistency:
            const currentValue = history[history.length - 1].value;

            valueDisplay = new Intl.NumberFormat('en-US', {
                style: 'currency',
                currency: 'USD',
                maximumFractionDigits: 0
            }).format(currentValue);
        }


        const { data, error } = await resend.emails.send({
            from: 'Action Auto Tracker <onboarding@resend.dev>', // Valid for test accounts
            to: [email], // In test mode, this only sends to the account owner (jloyd...)
            subject: `Value Update: ${description}`,
            html: `
        <div style="font-family: sans-serif; padding: 20px; color: #333;">
          <h1 style="color: #000;">Action Auto Valuation Alert</h1>
          <p>You are now tracking: <strong>${description}</strong></p>
          
          <div style="background-color: #f4f4f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 0; font-size: 14px; color: #666;">Estimated Market Value</p>
            <p style="margin: 5px 0 0 0; font-size: 32px; font-weight: bold; color: #000;">${valueDisplay}</p>
          </div>

          <p>We will notify you if this value changes significantly.</p>
          <hr style="border-top: 1px solid #eaeaea; margin: 20px 0;" />
          <p style="color: #888; font-size: 12px;">This is a prototype demo email sent via Resend.</p>
        </div>
      `,
        });

        if (error) {
            console.error('Resend Error:', error);
            // Don't fail the request for the user if email fails in prototype, but logging is good.
            return NextResponse.json({ error }, { status: 500 });
        }

        return NextResponse.json(data);
    } catch (err: any) {
        console.error('API Error:', err);
        return NextResponse.json({
            error: 'Internal Server Error',
            details: err.message,
            stack: err.stack,
            receivedVin: (await req.clone().json()).vin // Safe cloning to peek body if possible, or just skip
        }, { status: 500 });
    }
}

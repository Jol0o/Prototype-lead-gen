'use client';

import { useState, useEffect } from 'react';
import { X, Check, Mail } from 'lucide-react';

export default function LeadCaptureModal({ vin }: { vin: string }) {
    const [isOpen, setIsOpen] = useState(false);
    const [email, setEmail] = useState('');
    const [success, setSuccess] = useState(false);

    useEffect(() => {
        // Check if we already have this user's email for this VIN
        const stored = localStorage.getItem(`tracker_${vin}`);
        if (!stored) {
            // If not, pop the modal after a few seconds to prompt them
            const timer = setTimeout(() => setIsOpen(true), 3000);
            return () => clearTimeout(timer);
        } else {
            setSuccess(true); // Already subscribed
        }
    }, [vin]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // Call our new Next.js API route
        try {
            const res = await fetch('/api/email', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, vin }),
            });

            if (!res.ok) throw new Error('Email failed');

            // Still save to local storage for persistence
            localStorage.setItem(`tracker_${vin}`, email);
            setSuccess(true);
            setTimeout(() => setIsOpen(false), 2000);

        } catch (err) {
            console.error(err);
            alert('Failed to send email. Please try again.');
        }
    };

    if (!isOpen) return (
        <div className="mt-8 text-center">
            {success ? (
                <div className="flex items-center justify-center text-primary gap-2 p-4 bg-secondary rounded-lg border border-border">
                    <Check className="h-5 w-5" />
                    <span className="font-medium">Active Monitoring: You will receive monthly updates.</span>
                </div>
            ) : (
                <button onClick={() => setIsOpen(true)} className="btn btn-outline">
                    Enable Monthly Email Alerts
                </button>
            )}
        </div>
    );

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-lg shadow-xl p-6 animate-in zoom-in-95 duration-200 border border-border">
                <button
                    onClick={() => setIsOpen(false)}
                    className="absolute right-4 top-4 text-muted-foreground hover:text-foreground"
                >
                    <X className="h-4 w-4" />
                </button>

                {!success ? (
                    <>
                        <div className="mb-6 text-center">
                            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-secondary mb-4">
                                <Mail className="h-6 w-6 text-primary" />
                            </div>
                            <h3 className="text-xl font-bold text-foreground">Don't lose money on your car</h3>
                            <p className="text-muted-foreground mt-2">
                                Get notified when your vehicle's value changes. We'll send you a short report once a month.
                            </p>
                        </div>

                        <form onSubmit={handleSubmit} className="space-4">
                            <input
                                type="email"
                                placeholder="name@example.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="input"
                                required
                            />
                            <button type="submit" className="btn btn-primary w-full">
                                Start Tracking for Free
                            </button>
                        </form>
                    </>
                ) : (
                    <div className="text-center py-8">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-secondary mb-4">
                            <Check className="h-6 w-6 text-primary" />
                        </div>
                        <h3 className="text-xl font-bold text-foreground">Success!</h3>
                        <p className="text-muted-foreground">You are configured for alerts.</p>
                    </div>
                )}
            </div>
        </div>
    );
}

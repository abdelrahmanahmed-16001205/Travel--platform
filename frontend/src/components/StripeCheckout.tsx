'use client';
import { useState } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { api, errorMessage } from '@/lib/api';
import ErrorBox from './ErrorBox';

const stripeKey = process.env.NEXT_PUBLIC_STRIPE_PK || '';
const stripePromise = stripeKey ? loadStripe(stripeKey) : null;

function DemoCheckoutForm({ paymentId, onDone }: { paymentId: string; onDone: () => void }) {
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [expiry, setExpiry] = useState('12/28');
  const [cvc, setCvc] = useState('424');
  const [cardName, setCardName] = useState('Traveller Demo');
  const [simulateDecline, setSimulateDecline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardNumber.trim() || !expiry.trim() || !cvc.trim() || !cardName.trim()) {
      setError('Complete all card fields to continue.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const res = await api<{ status: string }>(`/payments/${paymentId}/demo-confirm`, {
        method: 'POST',
        body: JSON.stringify({ outcome: simulateDecline ? 'fail' : 'succeed' }),
      });
      if (res.status === 'Failed') {
        setError('Card was declined in test mode. Uncheck "Simulate declined card" or retry from payment status.');
        onDone();
        return;
      }
      onDone();
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900">
        <span className="font-semibold">💳 Instant Sandbox Card Checkout</span>
        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-blue-700">
          Test Mode Active
        </span>
      </div>

      <ErrorBox message={error} />

      <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
        Cardholder Name
        <input
          value={cardName}
          onChange={(e) => setCardName(e.target.value)}
          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        />
      </label>

      <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
        Card Number
        <input
          value={cardNumber}
          onChange={(e) => setCardNumber(e.target.value)}
          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
          Expiry (MM/YY)
          <input
            value={expiry}
            onChange={(e) => setExpiry(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </label>
        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
          CVC
          <input
            value={cvc}
            onChange={(e) => setCvc(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </label>
      </div>

      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-500">
        <input
          type="checkbox"
          checked={simulateDecline}
          onChange={(e) => setSimulateDecline(e.target.checked)}
          className="rounded border-slate-300"
        />
        Simulate declined card (test payment retry flow)
      </label>

      <button
        disabled={busy}
        className="rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50"
      >
        {busy ? 'Confirming payment...' : 'Pay & Confirm Booking'}
      </button>
    </form>
  );
}

function StripeForm({ paymentId, onDone }: { paymentId: string; onDone: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;
    setError('');
    setBusy(true);
    const { error: err } = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: `${window.location.origin}/payments/${paymentId}` },
      redirect: 'if_required',
    });
    setBusy(false);
    if (err) setError(err.message || 'Payment failed. Please try again.');
    else onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <ErrorBox message={error} />
      <PaymentElement />
      <button disabled={!stripe || busy} className="rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50">
        {busy ? 'Processing...' : 'Pay now'}
      </button>
      <p className="text-xs text-slate-500">Test mode: use card 4242 4242 4242 4242, any future date, any CVC.</p>
    </form>
  );
}

export default function StripeCheckout({
  clientSecret,
  paymentId,
  onDone,
}: {
  clientSecret: string;
  paymentId: string;
  onDone: () => void;
}) {
  if (clientSecret.startsWith('demo_') || !stripePromise) {
    return <DemoCheckoutForm paymentId={paymentId} onDone={onDone} />;
  }

  return (
    <Elements stripe={stripePromise} options={{ clientSecret }}>
      <StripeForm paymentId={paymentId} onDone={onDone} />
    </Elements>
  );
}

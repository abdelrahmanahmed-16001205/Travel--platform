'use client';
import { useState } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import ErrorBox from './ErrorBox';

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PK || '');

function Form({ paymentId, onDone }: { paymentId: string; onDone: () => void }) {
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
  return (
    <Elements stripe={stripePromise} options={{ clientSecret }}>
      <Form paymentId={paymentId} onDone={onDone} />
    </Elements>
  );
}
'use client';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import {
  TEMPORARY_PASSWORD_PATTERN,
  adminHint,
  adminPrimaryButton,
  adminSecondaryButton,
} from '@/lib/admin';
import ErrorBox from '@/components/ErrorBox';
import FormField from '@/components/FormField';
import Modal from './Modal';

export type ResetPasswordTarget = {
  _id: string;
  name: string;
  email: string;
};

export default function ResetPasswordDialog({
  open,
  account,
  onClose,
  onSuccess,
}: {
  open: boolean;
  account: ResetPasswordTarget | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) {
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    void Promise.resolve().then(() => {
      setTemporaryPassword('');
      setConfirmation('');
      setError('');
      setBusy(false);
    });
  }, [open, account?._id]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!account) return;
    setError('');
    const password = temporaryPassword.trim();
    if (!TEMPORARY_PASSWORD_PATTERN.test(password)) {
      setError('Use at least 8 characters with one letter and one number.');
      return;
    }
    if (password !== confirmation.trim()) {
      setError('The temporary passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await api<{ message?: string }>(`/admin/accounts/${account._id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ temporaryPassword: password }),
      });
      onSuccess(
        `Temporary password set for ${account.name}. The user must change it when they next log in.`,
      );
      setTemporaryPassword('');
      setConfirmation('');
      onClose();
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title="Reset account password"
      description={
        account
          ? `Set a temporary password for ${account.name} (${account.email}).`
          : undefined
      }
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox message={error} />
        <FormField
          label="Temporary password"
          type="password"
          value={temporaryPassword}
          onChange={(event) => setTemporaryPassword(event.target.value)}
          hint="At least 8 characters, with one letter and one number."
          autoComplete="new-password"
          required
        />
        <FormField
          label="Confirm temporary password"
          type="password"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          autoComplete="new-password"
          required
        />
        <p className={`${adminHint} rounded-xl bg-amber-50 px-3 py-2 text-amber-800`}>
          Share this password securely. The account is flagged to change it at the next login.
        </p>
        <div className="flex justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className={adminSecondaryButton}
          >
            Cancel
          </button>
          <button type="submit" disabled={busy} className={adminPrimaryButton}>
            {busy ? 'Saving…' : 'Set temporary password'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

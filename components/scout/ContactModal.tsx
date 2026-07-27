'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import Modal from '@/components/ui/Modal';
import Spinner from '@/components/ui/Spinner';
import { usePayToContact } from '@/hooks/usePayToContact';
import type { ContactDetails } from '@/types';

interface ContactModalProps {
  isOpen: boolean;
  onClose: () => void;
  playerId: string;
}

type CopyKey = keyof Pick<ContactDetails, 'email' | 'phone' | 'telegram'>;

/**
 * Drives the full pay-to-contact flow:
 *
 *   - On open, kicks off `unlock()` (idempotent — the SWR cache keyed by
 *     (playerId, scout wallet) means a cached hit returns immediately
 *     without a second chain call).
 *   - Renders a spinner while the on-chain call is in flight.
 *   - Renders a localized error banner with a "Try again" reset on failure.
 *   - Renders one row per present contact field (email / phone / telegram);
 *     each Copy button updates itself to "Copied!" for 1.5 s after success.
 *
 * Closing the modal purges the cached details via `clear()`, so a player's
 * unlocked PII doesn't sit in memory just because the scout dismissed the
 * dialog without logging out. See lib/contactDetailsCache.ts for the full
 * lifetime policy and the constant TTL that bounds cache residency.
 */
export default function ContactModal({
  isOpen,
  onClose,
  playerId,
}: ContactModalProps) {
  const t = useTranslations('contact_modal');
  const { contactDetails, error, loading, unlock, clear } =
    usePayToContact(playerId);

  const [copied, setCopied] = useState<CopyKey | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const unlockTokenRef = useRef(0);

  // ── Lifecycle: kick off unlock on (re)open ─────────────────────────────────

  useEffect(() => {
    if (!isOpen) return;
    const token = ++unlockTokenRef.current;
    // Fire-and-forget; the modal subscribes to the hook's loading/error
    // state and re-renders each transition. We only swallow the rejection
    // here — error rendering must come from the hook's `error` so a retry
    // via `unlock()` doesn't double-toast (the hook already shows one).
    void unlock().catch(() => {
      if (unlockTokenRef.current !== token) return;
    });
  }, [isOpen, unlock]);

  // Cancel any pending "Copied!" revert if the modal unmounts or closes
  // mid-feedback so we don't try to setState on an unmounted component.
  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // ── Handlers ───────────────────────────────────────────────────────────────

  const handleClose = useCallback(() => {
    clear();
    setCopied(null);
    onClose();
  }, [clear, onClose]);

  const handleCopy = useCallback(async (key: CopyKey, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied((current) => (current === key ? null : current));
        copyTimerRef.current = null;
      }, 1500);
    } catch {
      // Clipboard write can fail in non-secure contexts or when the
      // permission was denied. We intentionally don't surface a toast
      // here — the modal will simply not show "Copied!" and the user
      // can fall back to manual selection.
    }
  }, []);

  const handleRetry = useCallback(() => {
    void unlock().catch(() => {
      // Same rationale as the auto-unlock effect above.
    });
  }, [unlock]);

  // ── Render ─────────────────────────────────────────────────────────────────

  const renderRow = (key: CopyKey) => {
    const value = contactDetails?.[key];
    if (!value) return null;
    const fieldLabel =
      key === 'email'
        ? t('field_email')
        : key === 'phone'
          ? t('field_phone')
          : t('field_telegram');
    const isCopied = copied === key;
    return (
      <div key={key} className="flex items-center justify-between gap-3 py-1.5">
        <div className="min-w-0">
          <span className="block text-xs uppercase tracking-wide text-gray-500">
            {fieldLabel}
          </span>
          <span className="block text-sm text-white break-all">{value}</span>
        </div>
        <button
          type="button"
          onClick={() => handleCopy(key, value)}
          aria-label={`${t('action_copy')}: ${value}`}
          aria-live="polite"
          className="shrink-0 text-xs text-brand-green hover:underline transition disabled:opacity-60"
          disabled={isCopied}
        >
          {isCopied ? t('action_copied') : t('action_copy')}
        </button>
      </div>
    );
  };

  // Render content branch — Modal handles Escape/click-outside/focus.
  let body: React.ReactNode;
  if (loading && !contactDetails) {
    // Spinner already carries `role="status"` and `aria-label="Loading"`,
    // so the wrapping region is just an `aria-live` container for the
    // accompanying message — avoid duplicating the role to keep
    // `getByRole('status')` deterministic in tests and screen-reader output.
    body = (
      <div aria-live="polite" className="flex flex-col items-center gap-3 py-8">
        <Spinner size="md" className="text-brand-green" />
        <p className="text-sm text-gray-300">{t('loading')}</p>
      </div>
    );
  } else if (error && !contactDetails) {
    body = (
      <div role="alert" className="space-y-4">
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200 space-y-1">
          <p className="font-semibold">{t('error_title')}</p>
          <p className="text-xs text-red-300/80">{error}</p>
        </div>
        <button
          type="button"
          onClick={handleRetry}
          className="bg-brand-green text-black text-sm font-semibold px-4 py-2 rounded-lg hover:opacity-90 transition"
        >
          {t('action_try_again')}
        </button>
      </div>
    );
  } else if (contactDetails) {
    const rows = (['email', 'phone', 'telegram'] as const)
      .map(renderRow)
      .filter(Boolean);
    body = (
      <div className="space-y-4">
        <p className="text-xs text-gray-400">{t('subtitle')}</p>
        <div
          role="group"
          aria-label={t('title')}
          className="divide-y divide-gray-800"
        >
          {rows.length > 0 ? (
            rows
          ) : (
            <p className="text-sm text-gray-400 py-4">
              {t('field_unavailable')}
            </p>
          )}
        </div>
      </div>
    );
  } else {
    body = (
      <p className="text-sm text-gray-400">
        {/* Empty fallback — should rarely render: cache cleared mid-render. */}
        {t('field_unavailable')}
      </p>
    );
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={t('title')}>
      <div className="space-y-4">{body}</div>
    </Modal>
  );
}

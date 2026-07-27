import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockUsePayToContact = jest.fn();

jest.mock('@/hooks/usePayToContact', () => ({
  usePayToContact: (...args: unknown[]) => mockUsePayToContact(...args),
}));

// Mirror the contact_modal namespace in messages/en.json so existing
// English-string assertions keep working after the i18n refactor.
jest.mock('next-intl', () => ({
  useTranslations: () => {
    const dict: Record<string, string> = {
      title: 'Player Contact Details',
      subtitle:
        'These contact details were unlocked by your pay_to_contact transaction.',
      loading: 'Unlocking contact details…',
      error_title: "Couldn't unlock contact details",
      error_description:
        'The on-chain unlock failed. You have not been charged.',
      field_email: 'Email',
      field_phone: 'Phone',
      field_telegram: 'Telegram',
      field_unavailable: 'Not provided',
      action_copy: 'Copy',
      action_copied: 'Copied',
      action_close: 'Close',
      action_try_again: 'Try again',
    };
    return (key: string) => dict[key] ?? key;
  },
}));

import ContactModal from '@/components/scout/ContactModal';

const PLAYER_ID = 'player-123';

interface HookOverrides {
  contactDetails?: Record<string, string | undefined> | undefined;
  loading?: boolean;
  error?: string | null;
  unlock?: jest.Mock;
  clear?: jest.Mock;
}

function setHook(overrides: HookOverrides = {}) {
  // Stable references across renders: with `mockReturnValue`, a new
  // jest.fn() would be created on every render, destabilising the
  // `useEffect(..., [isOpen, unlock])` deps in ContactModal and causing the
  // auto-unlock to re-fire on each render. `mockImplementation` lets us
  // hand back the same `unlock` and `clear` references each time, so
  // identity is preserved and useEffect only fires when isOpen toggles.
  const unlock = overrides.unlock ?? jest.fn().mockResolvedValue(undefined);
  const clear = overrides.clear ?? jest.fn();
  mockUsePayToContact.mockImplementation(() => ({
    contactDetails: undefined,
    loading: false,
    error: null,
    unlock,
    clear,
    ...overrides,
  }));
}

beforeEach(() => {
  jest.clearAllMocks();
  setHook();
});

describe('ContactModal', () => {
  // ── Visibility ──────────────────────────────────────────────────────────────

  it('renders nothing when isOpen is false', () => {
    render(
      <ContactModal isOpen={false} onClose={jest.fn()} playerId={PLAYER_ID} />,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders the dialog with the translated title when open', () => {
    setHook({ contactDetails: { email: 'p@example.com' } });
    render(<ContactModal isOpen onClose={jest.fn()} playerId={PLAYER_ID} />);
    expect(
      screen.getByRole('heading', { name: /Player Contact Details/i }),
    ).toBeInTheDocument();
  });

  // ── Hook wiring ────────────────────────────────────────────────────────────

  it('passes the playerId through to the hook so it reads the same cache entry', () => {
    render(<ContactModal isOpen onClose={jest.fn()} playerId={PLAYER_ID} />);
    expect(mockUsePayToContact).toHaveBeenCalledWith(PLAYER_ID);
  });

  it('auto-unlocks on open when no cached details exist yet', async () => {
    const unlock = jest.fn().mockResolvedValue(undefined);
    setHook({ unlock, contactDetails: undefined });
    render(<ContactModal isOpen onClose={jest.fn()} playerId={PLAYER_ID} />);
    await waitFor(() => expect(unlock).toHaveBeenCalledTimes(1));
  });

  it('does not auto-unlock when isOpen is false', () => {
    const unlock = jest.fn().mockResolvedValue(undefined);
    setHook({ unlock });
    render(
      <ContactModal isOpen={false} onClose={jest.fn()} playerId={PLAYER_ID} />,
    );
    expect(unlock).not.toHaveBeenCalled();
  });

  // ── Loading branch ─────────────────────────────────────────────────────────

  it('renders the spinner with localized loading copy while unlock is in flight and cache is empty', () => {
    setHook({ loading: true, contactDetails: undefined });
    render(<ContactModal isOpen onClose={jest.fn()} playerId={PLAYER_ID} />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText(/Unlocking contact details/i)).toBeInTheDocument();
  });

  // ── Error branch ───────────────────────────────────────────────────────────

  it('renders the error banner with a Try again button that re-runs unlock()', async () => {
    const unlock = jest.fn().mockResolvedValue(undefined);
    setHook({
      error:
        'Your scout subscription has expired. Please renew it to continue.',
      contactDetails: undefined,
      unlock,
    });
    const user = userEvent.setup();
    render(<ContactModal isOpen onClose={jest.fn()} playerId={PLAYER_ID} />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(
      screen.getByText(/Couldn't unlock contact details/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Your scout subscription has expired/i),
    ).toBeInTheDocument();

    // The auto-unlock fires on mount; clear it so we can assert the click's
    // effect in isolation rather than counting the mount call too.
    unlock.mockClear();
    await user.click(screen.getByRole('button', { name: /Try again/i }));
    await waitFor(() => expect(unlock).toHaveBeenCalledTimes(1));
  });

  // ── Loaded branch ──────────────────────────────────────────────────────────

  it('renders a row for each present contact field with a Copy button', async () => {
    const writeTextSpy = jest
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValue(undefined);
    setHook({
      contactDetails: {
        email: 'scout@example.com',
        phone: '+123456789',
        telegram: '@scoutguy',
      },
    });
    const user = userEvent.setup();
    render(<ContactModal isOpen onClose={jest.fn()} playerId={PLAYER_ID} />);

    expect(screen.getByText('Email')).toBeInTheDocument();
    expect(screen.getByText('scout@example.com')).toBeInTheDocument();
    expect(screen.getByText('Phone')).toBeInTheDocument();
    expect(screen.getByText('+123456789')).toBeInTheDocument();
    expect(screen.getByText('Telegram')).toBeInTheDocument();
    expect(screen.getByText('@scoutguy')).toBeInTheDocument();

    const copyButtons = screen.getAllByRole('button', { name: /^Copy/ });
    expect(copyButtons).toHaveLength(3);

    await user.click(copyButtons[0]);
    expect(writeTextSpy).toHaveBeenCalledWith('scout@example.com');
  });

  it('shows "Copied!" then reverts to "Copy" after ~1.5s', async () => {
    // Real timers here: the 1.5 s revert is naturally bounded and we want
    // the actual timing semantics, not a mocked clock that races with
    // userEvent's clipboard promise resolution.
    jest.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    setHook({ contactDetails: { email: 'p@example.com' } });
    const user = userEvent.setup();
    render(<ContactModal isOpen onClose={jest.fn()} playerId={PLAYER_ID} />);

    const button = screen.getByRole('button', { name: /^Copy/ });
    await user.click(button);
    // setCopied happens synchronously after the awaited writeText resolves.
    expect(button).toHaveTextContent(/copied/i);

    // After ~1.5 s the timer fires and the button reverts.
    await waitFor(() => expect(button).toHaveTextContent(/^Copy$/), {
      timeout: 2500,
    });
  });

  it('only renders rows for contact fields that are present', () => {
    setHook({ contactDetails: { email: 'only@example.com' } });
    render(<ContactModal isOpen onClose={jest.fn()} playerId={PLAYER_ID} />);

    expect(screen.getByText('only@example.com')).toBeInTheDocument();
    expect(screen.queryByText(/Phone/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Telegram/)).not.toBeInTheDocument();
  });

  it('renders the "Not provided" fallback when no fields are present in detail', () => {
    setHook({ contactDetails: {} });
    render(<ContactModal isOpen onClose={jest.fn()} playerId={PLAYER_ID} />);

    expect(screen.getByText(/Not provided/i)).toBeInTheDocument();
  });

  // ── Close path ─────────────────────────────────────────────────────────────

  it('purges the cached contact details and calls onClose when closed', async () => {
    const clear = jest.fn();
    const onClose = jest.fn();
    setHook({ contactDetails: { email: 'scout@example.com' }, clear });
    const user = userEvent.setup();
    render(<ContactModal isOpen onClose={onClose} playerId={PLAYER_ID} />);

    await user.click(screen.getByRole('button', { name: /Close modal/i }));

    expect(clear).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

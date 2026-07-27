import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import axios from 'axios';
import ScoutProfilePage, {
  generateMetadata,
  revalidate,
} from '@/app/[locale]/scout/[id]/page';
import type { Scout } from '@/types';

jest.mock('@/lib/api', () => ({
  fetchScoutProfile: jest.fn(),
}));

jest.mock('next-intl/server', () => ({
  getTranslations: jest.fn(
    async ({ namespace }: { namespace?: string } = {}) => {
      return (key: string, vars?: Record<string, unknown>) => {
        const dict: Record<string, Record<string, string>> = {
          scout_profile: {
            page_title: 'Scout Profile',
            page_description:
              "Browse this scout's subscription details and recent activity.",
            not_found_title: 'Scout not found',
            not_found_description:
              'The scout profile you are looking for does not exist.',
            error_title: "Couldn't load scout",
            error_description:
              'We hit a problem loading this scout. Please try again.',
            back_to_scout_dashboard: '← Back to Scout Dashboard',
            metadata_title: '{name} — Scout Profile',
          },
        };
        const tpl = dict[namespace ?? '']?.[key] ?? key;
        if (!vars) return tpl;
        return tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
      };
    },
  ),
  setRequestLocale: jest.fn(),
}));

jest.mock('@/components/scout/ScoutProfileCard', () => ({
  __esModule: true,
  default: jest.fn(({ scout }: { scout: Scout }) => (
    <div data-testid="scout-profile-card" data-scout-id={scout.id} />
  )),
}));

jest.mock('@/components/scout/ActivityFeed', () => ({
  __esModule: true,
  default: jest.fn(({ scoutId }: { scoutId?: string }) => (
    <div data-testid="activity-feed" data-scout-id={scoutId ?? ''} />
  )),
}));

const mockedFetchScoutProfile =
  // `require` is necessary here because the module is mocked above via
  // `jest.mock('@/lib/api')`; using a static import would get the unmocked
  // module. Cast through `typeof import(...)` so the type is still pinned.
  jest.mocked(
    require('@/lib/api')
      .fetchScoutProfile as typeof import('@/lib/api').fetchScoutProfile,
  );

const mockScout: Scout = {
  id: 'scout-1',
  wallet: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  name: 'Alice SCOUT',
  organisation: 'Riverside FC',
  subscriptionTier: 'pro',
  subscriptionExpiry: Math.floor(Date.now() / 1000) + 30 * 24 * 3600,
  contactedPlayers: [],
};

describe('Scout profile page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('module exports', () => {
    it('exports a 60-second revalidate for ISR caching', () => {
      expect(revalidate).toBe(60);
    });
  });

  describe('generateMetadata', () => {
    it('uses the scout name in the title when the profile resolves', async () => {
      mockedFetchScoutProfile.mockResolvedValueOnce(mockScout);
      const meta = await generateMetadata({
        params: { locale: 'en', id: 'scout-1' },
      });
      expect(meta.title).toBe(`${mockScout.name} — Scout Profile`);
      expect(meta.description).toContain('subscription details');
      expect(meta.alternates?.canonical).toBe('/en/scout/scout-1');
      expect(meta.openGraph?.type).toBe('profile');
    });

    it('falls back to a not-found title when fetchScoutProfile returns null (404)', async () => {
      const notFoundError = new axios.AxiosError('Not found');
      notFoundError.response = {
        status: 404,
        data: {},
        statusText: 'Not Found',
        headers: {},
        config: {} as any,
      };
      mockedFetchScoutProfile.mockRejectedValueOnce(notFoundError);
      const meta = await generateMetadata({
        params: { locale: 'en', id: 'missing' },
      });
      expect(meta.title).toContain('Scout not found');
      expect((meta as any).robots?.index).toBe(false);
    });

    it('falls back to a generic error title on 5xx', async () => {
      mockedFetchScoutProfile.mockRejectedValueOnce(new Error('boom'));
      const meta = await generateMetadata({
        params: { locale: 'en', id: 'scout-1' },
      });
      expect(meta.title).toContain("Couldn't load scout");
      expect((meta as any).robots?.index).toBe(false);
    });
  });

  describe('Page rendering', () => {
    it('renders ScoutProfileCard and ActivityFeed and a back link when the scout is found', async () => {
      mockedFetchScoutProfile.mockResolvedValueOnce(mockScout);
      const element = await ScoutProfilePage({
        params: { locale: 'en', id: 'scout-1' },
      });
      render(element);

      expect(screen.getByTestId('scout-profile-card')).toHaveAttribute(
        'data-scout-id',
        'scout-1',
      );
      expect(screen.getByTestId('activity-feed')).toHaveAttribute(
        'data-scout-id',
        'scout-1',
      );
      expect(
        screen.getByRole('link', { name: /Back to Scout Dashboard/i }),
      ).toHaveAttribute('href', '/scout');
      // Heading and subtitle use translations
      expect(
        screen.getByRole('heading', { level: 1, name: /Scout Profile/i }),
      ).toBeInTheDocument();
      expect(screen.getByText(/subscription details/i)).toBeInTheDocument();
    });

    it('renders the not-found EmptyState on 404', async () => {
      const err = new axios.AxiosError('Not found');
      err.response = {
        status: 404,
        data: {},
        statusText: 'Not Found',
        headers: {},
        config: {} as any,
      };
      mockedFetchScoutProfile.mockRejectedValueOnce(err);
      const element = await ScoutProfilePage({
        params: { locale: 'en', id: 'missing' },
      });
      render(element);

      expect(screen.getByText('Scout not found')).toBeInTheDocument();
      expect(
        screen.getByText(
          /The scout profile you are looking for does not exist/,
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId('scout-profile-card'),
      ).not.toBeInTheDocument();
      expect(screen.queryByTestId('activity-feed')).not.toBeInTheDocument();
    });

    it('renders the error EmptyState on a 5xx failure', async () => {
      mockedFetchScoutProfile.mockRejectedValueOnce(
        new Error('upstream broken'),
      );
      const element = await ScoutProfilePage({
        params: { locale: 'en', id: 'scout-1' },
      });
      render(element);

      expect(screen.getByText("Couldn't load scout")).toBeInTheDocument();
      expect(
        screen.getByText(/We hit a problem loading this scout/),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId('scout-profile-card'),
      ).not.toBeInTheDocument();
    });

    it('exposes both the metadata helper and the page component', async () => {
      // Smoke test confirming both named exports remain callable in the
      // expected order. Without `react.cache` the fetcher is invoked once
      // per render context (generateMetadata + Page), so both calls must
      // resolve — use `mockResolvedValue` (not `Once`) to cover that.
      mockedFetchScoutProfile.mockResolvedValue(mockScout);
      const meta = await generateMetadata({
        params: { locale: 'en', id: 'scout-1' },
      });
      const element = await ScoutProfilePage({
        params: { locale: 'en', id: 'scout-1' },
      });
      expect(meta.title).toBe(`${mockScout.name} — Scout Profile`);
      expect(element).toBeTruthy();
      expect(mockedFetchScoutProfile).toHaveBeenCalledTimes(2);
    });
  });
});

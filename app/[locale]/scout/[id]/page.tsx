import { isAxiosError } from 'axios';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import type { Scout } from '@/types';
import { fetchScoutProfile } from '@/lib/api';
import ActivityFeed from '@/components/scout/ActivityFeed';
import ScoutProfileCard from '@/components/scout/ScoutProfileCard';
import EmptyState from '@/components/ui/EmptyState';

/**
 * Scout fetcher shared by `generateMetadata` and the page.
 *
 * Note: deliberately NOT wrapped in React's `cache()` because `react.cache`
 * is only available in experimental/canary React builds (and React 19) — in
 * this project's stable React 18.3 + Next.js 14 setup the symbol is `undefined`
 * at runtime, which breaks unit tests that import the page module. The page
 * already opts into `revalidate = 60` ISR caching, which is sufficient for
 * the public-profile load and gracefully absorbs the per-request extra
 * call. 404s are normalised to `null` so callers can render an EmptyState;
 * any other error is re-thrown so each caller decides its own fallback.
 */
async function fetchScout(scoutId: string): Promise<Scout | null> {
  try {
    return (await fetchScoutProfile(scoutId)) as Scout;
  } catch (err) {
    if (isAxiosError(err) && err.response?.status === 404) return null;
    throw err;
  }
}

type PageProps = {
  params: {
    locale: string;
    id: string;
  };
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { locale, id } = params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'scout_profile' });

  try {
    const scout = await fetchScout(id);
    if (!scout) {
      return {
        title: `${t('not_found_title')} | ScoutOff`,
        description: t('not_found_description'),
        robots: { index: false },
      };
    }
    return {
      title: t('metadata_title', { name: scout.name }),
      description: t('page_description'),
      alternates: { canonical: `/${locale}/scout/${id}` },
      openGraph: {
        title: t('metadata_title', { name: scout.name }),
        description: t('page_description'),
        url: `https://scoutoff.app/${locale}/scout/${id}`,
        siteName: 'ScoutOff',
        type: 'profile',
      },
    };
  } catch {
    // Same fallback as 404 — the page will render a friendlier error UI
    // than a "metadata fetch failed" exception bubbling up to Next.js.
    return {
      title: `${t('error_title')} | ScoutOff`,
      description: t('error_description'),
      robots: { index: false },
    };
  }
}

/** Revalidate the scout profile every minute; subscription data is slow-changing. */
export const revalidate = 60;

export default async function ScoutProfilePage({ params }: PageProps) {
  const { locale, id } = params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'scout_profile' });
  const tNotFound = t('not_found_title');
  const tNotFoundDesc = t('not_found_description');
  const tError = t('error_title');
  const tErrorDesc = t('error_description');
  const tBack = t('back_to_scout_dashboard');

  // `fetchScout` returns null on 404 and throws on other failures. Use early
  // return for each failure branch so the success path doesn't have to share
  // scope with a "did this fail?" sentinel variable.
  let scout: Scout | null;
  try {
    scout = await fetchScout(id);
  } catch {
    return (
      <main className="max-w-3xl mx-auto py-16 px-4">
        <Link
          href="/scout"
          className="inline-flex items-center text-sm text-gray-400 hover:text-white transition mb-6"
        >
          {tBack}
        </Link>
        <EmptyState title={tError} description={tErrorDesc} />
      </main>
    );
  }

  if (!scout) {
    return (
      <main className="max-w-3xl mx-auto py-16 px-4">
        <Link
          href="/scout"
          className="inline-flex items-center text-sm text-gray-400 hover:text-white transition mb-6"
        >
          {tBack}
        </Link>
        <EmptyState title={tNotFound} description={tNotFoundDesc} />
      </main>
    );
  }

  return (
    <main className="max-w-2xl mx-auto flex flex-col gap-8 py-10 px-4">
      <Link
        href="/scout"
        className="self-start text-sm text-gray-400 hover:text-white transition flex items-center gap-1"
      >
        {tBack}
      </Link>

      <div className="space-y-3">
        <h1 className="text-3xl font-bold text-white">
          {t('metadata_title', { name: scout.name })}
        </h1>
        <p className="text-sm text-gray-400">{t('page_description')}</p>
      </div>

      <ScoutProfileCard scout={scout} />
      <ActivityFeed scoutId={scout.id} />
    </main>
  );
}

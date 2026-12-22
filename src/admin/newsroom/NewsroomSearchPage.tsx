import * as React from 'react';
import { useFetchClient } from '@strapi/admin/strapi-admin';
import {
  Box,
  Flex,
  Typography,
  Button,
  TextInput,
  DatePicker,
  Loader,
  Alert,
  Badge,
} from '@strapi/design-system';

type Hit = {
  documentId: string;
  newsId: number | null;
  title: string;
  excerpt: string | null;
  status: 'draft' | 'published' | 'draft+published';
  reviewStatus: string | null;
  origin: string | null;
  publishedDate: string | null;
  sourceName: string | null;
  categories: string[];
  editUrl: string;
};

const STATUS_BADGE: Record<Hit['status'], { label: string; bg: string; fg: string }> = {
  draft: { label: 'Draft', bg: 'secondary100', fg: 'secondary700' },
  published: { label: 'Published', bg: 'success100', fg: 'success700' },
  'draft+published': { label: 'Published + unpublished changes', bg: 'warning100', fg: 'warning700' },
};

function toIsoDate(d: Date | undefined) {
  if (!d) return undefined;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const NewsroomSearchPage = () => {
  const { get } = useFetchClient();
  const [query, setQuery] = React.useState('');
  const [from, setFrom] = React.useState<Date | undefined>(undefined);
  const [to, setTo] = React.useState<Date | undefined>(undefined);
  const [hits, setHits] = React.useState<Hit[] | null>(null);
  const [searching, setSearching] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const runSearch = async () => {
    setSearching(true);
    setError(null);
    try {
      const { data } = await get<{ data: Hit[] }>('/newsroom-tools/search-articles', {
        params: { query: query.trim() || undefined, from: toIsoDate(from), to: toIsoDate(to) },
      });
      setHits(data.data);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Search failed');
      setHits(null);
    } finally {
      setSearching(false);
    }
  };

  const clear = () => {
    setQuery('');
    setFrom(undefined);
    setTo(undefined);
    setHits(null);
    setError(null);
  };

  return (
    <Box padding={8}>
      <Typography variant="alpha" tag="h1">Find in newsroom</Typography>
      <Typography variant="omega" textColor="neutral600">
        Search stories already in the newsroom by keyword (headline, summary, story text or source) and/or news date -
        drafts and published stories alike.
      </Typography>

      <Flex gap={4} marginTop={6} alignItems="flex-end" wrap="wrap">
        <Box minWidth="260px" flex="1">
          <Typography variant="pi" fontWeight="bold" textColor="neutral600">Keyword (optional)</Typography>
          <TextInput
            aria-label="Keyword"
            placeholder="e.g. NAV, budget, Jaffna"
            value={query}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)}
            onKeyDown={(e: React.KeyboardEvent) => e.key === 'Enter' && runSearch()}
          />
        </Box>
        <Box minWidth="180px">
          <Typography variant="pi" fontWeight="bold" textColor="neutral600">News date from</Typography>
          <DatePicker aria-label="From date" value={from} onChange={setFrom} onClear={() => setFrom(undefined)} clearLabel="Clear" />
        </Box>
        <Box minWidth="180px">
          <Typography variant="pi" fontWeight="bold" textColor="neutral600">News date to</Typography>
          <DatePicker aria-label="To date" value={to} onChange={setTo} onClear={() => setTo(undefined)} clearLabel="Clear" />
        </Box>
        <Button onClick={runSearch} loading={searching}>Search</Button>
        <Button variant="tertiary" onClick={clear}>Clear</Button>
      </Flex>

      {error && (
        <Box marginTop={4}>
          <Alert closeLabel="Close" title="Error" variant="danger" onClose={() => setError(null)}>
            {error}
          </Alert>
        </Box>
      )}

      {searching && (
        <Flex justifyContent="center" marginTop={8}><Loader>Searching…</Loader></Flex>
      )}

      {!searching && hits && hits.length === 0 && (
        <Box marginTop={8}>
          <Typography textColor="neutral500">No stories match that keyword and/or date range.</Typography>
        </Box>
      )}

      {!searching && hits === null && (
        <Box marginTop={8}>
          <Typography textColor="neutral500">Enter a keyword and/or a date range, then Search.</Typography>
        </Box>
      )}

      {!searching && hits && hits.length > 0 && (
        <Box marginTop={6}>
          <Typography variant="sigma" textColor="neutral600">{hits.length} result{hits.length === 1 ? '' : 's'}</Typography>
          <Flex direction="column" alignItems="stretch" gap={2} marginTop={2}>
            {hits.map((h) => {
              const badge = STATUS_BADGE[h.status];
              return (
                <Box key={h.documentId} background="neutral0" hasRadius borderColor="neutral150" padding={3}>
                  <Flex justifyContent="space-between" alignItems="flex-start" gap={3}>
                    <Box flex="1">
                      <Flex gap={2} wrap="wrap" alignItems="center">
                        <Typography fontWeight="bold">{h.title}</Typography>
                        <Badge backgroundColor={badge.bg} textColor={badge.fg}>{badge.label}</Badge>
                        {h.reviewStatus && <Badge backgroundColor="neutral150" textColor="neutral600">{h.reviewStatus}</Badge>}
                      </Flex>
                      <Typography variant="pi" textColor="neutral600">
                        {h.newsId ? `#${h.newsId} · ` : ''}
                        {h.publishedDate ? new Date(h.publishedDate).toLocaleDateString() : 'No news date'}
                        {h.sourceName ? ` · ${h.sourceName}` : ''}
                        {h.categories.length ? ` · ${h.categories.join(', ')}` : ''}
                      </Typography>
                      {h.excerpt && <Typography variant="pi" textColor="neutral600">{h.excerpt}</Typography>}
                    </Box>
                    <a href={h.editUrl}>Open →</a>
                  </Flex>
                </Box>
              );
            })}
          </Flex>
        </Box>
      )}
    </Box>
  );
};

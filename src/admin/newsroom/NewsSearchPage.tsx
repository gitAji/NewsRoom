import * as React from 'react';
import { useFetchClient } from '@strapi/admin/strapi-admin';
import {
  Box,
  Flex,
  Typography,
  Button,
  SingleSelect,
  SingleSelectOption,
  TextInput,
  Checkbox,
  Loader,
  Alert,
  Badge,
} from '@strapi/design-system';

type NewsItem = {
  title: string;
  link: string;
  source: string;
  snippet: string;
  publishedAt: string | null;
  ageDays: number | null;
  isFresh: boolean;
  isDuplicate: boolean;
};

type DraftResult = { link: string; ok: boolean; editUrl?: string; title?: string; error?: string };

function AgeBadge({ item }: { item: NewsItem }) {
  if (item.isDuplicate) return <Badge backgroundColor="neutral150" textColor="neutral600">Already in newsroom</Badge>;
  if (item.ageDays == null) return <Badge backgroundColor="neutral150" textColor="neutral600">Date unknown</Badge>;
  if (!item.isFresh) return <Badge backgroundColor="warning100" textColor="warning700">{item.ageDays}d old</Badge>;
  return <Badge backgroundColor="success100" textColor="success700">{item.ageDays}d old</Badge>;
}

export const NewsSearchPage = () => {
  const { get, post } = useFetchClient();
  const [categories, setCategories] = React.useState<{ id: string; label: string }[]>([]);
  const [category, setCategory] = React.useState<string>('norway');
  const [query, setQuery] = React.useState('');
  const [items, setItems] = React.useState<NewsItem[]>([]);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [searching, setSearching] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [searchError, setSearchError] = React.useState<string | null>(null);
  const [results, setResults] = React.useState<DraftResult[] | null>(null);

  React.useEffect(() => {
    get<{ data: { id: string; label: string }[] }>('/newsroom-tools/categories').then(({ data }) => setCategories(data.data));
  }, []);

  const runSearch = async () => {
    setSearching(true);
    setSearchError(null);
    setResults(null);
    setSelected(new Set());
    try {
      const { data } = await post<{ data: NewsItem[] }>('/newsroom-tools/search-news', { category, query });
      setItems(data.data);
    } catch (err: any) {
      setSearchError(err?.response?.data?.error?.message || 'Search failed');
      setItems([]);
    } finally {
      setSearching(false);
    }
  };

  const toggle = (link: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(link)) next.delete(link);
      else next.add(link);
      return next;
    });
  };

  const createDrafts = async () => {
    const chosen = items.filter((i) => selected.has(i.link));
    if (!chosen.length) return;
    setCreating(true);
    setResults(null);
    try {
      const { data } = await post<{ data: DraftResult[] }>('/newsroom-tools/create-drafts', {
        items: chosen.map((i) => ({ link: i.link, title: i.title, source: i.source, categoryId: category })),
      });
      setResults(data.data);
      const okLinks = new Set(data.data.filter((r: DraftResult) => r.ok).map((r: DraftResult) => r.link));
      setItems((prev) => prev.map((i) => (okLinks.has(i.link) ? { ...i, isDuplicate: true } : i)));
      setSelected(new Set());
    } catch (err: any) {
      setSearchError(err?.response?.data?.error?.message || 'Creating drafts failed');
    } finally {
      setCreating(false);
    }
  };

  return (
    <Box padding={8}>
      <Typography variant="alpha" tag="h1">Search news</Typography>
      <Typography variant="omega" textColor="neutral600">
        Pick a country/topic, see current headlines, tick the ones worth covering, then create drafts. Each draft is
        written in Tamil and saved as a normal AI draft for an editor to review — nothing is published automatically.
      </Typography>

      <Flex gap={4} marginTop={6} alignItems="flex-end" wrap="wrap">
        <Box minWidth="220px">
          <Typography variant="pi" fontWeight="bold" textColor="neutral600">Country / topic</Typography>
          <SingleSelect aria-label="Country or topic" value={category} onChange={(v) => setCategory(String(v))}>
            {categories.map((c) => (
              <SingleSelectOption key={c.id} value={c.id}>{c.label}</SingleSelectOption>
            ))}
          </SingleSelect>
        </Box>
        <Box minWidth="260px" flex="1">
          <Typography variant="pi" fontWeight="bold" textColor="neutral600">Keyword (optional)</Typography>
          <TextInput
            aria-label="Keyword"
            placeholder="e.g. NAV, budget, Tamil"
            value={query}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)}
          />
        </Box>
        <Button onClick={runSearch} loading={searching}>Search</Button>
      </Flex>

      {searchError && (
        <Box marginTop={4}>
          <Alert closeLabel="Close" title="Error" variant="danger" onClose={() => setSearchError(null)}>
            {searchError}
          </Alert>
        </Box>
      )}

      {searching && (
        <Flex justifyContent="center" marginTop={8}><Loader>Loading headlines…</Loader></Flex>
      )}

      {!searching && items.length > 0 && (
        <Box marginTop={6}>
          <Flex justifyContent="space-between" alignItems="center" marginBottom={4}>
            <Typography variant="sigma" textColor="neutral600">{items.length} headlines found</Typography>
            <Button onClick={createDrafts} loading={creating} disabled={!selected.size}>
              Create {selected.size || ''} draft{selected.size === 1 ? '' : 's'}
            </Button>
          </Flex>
          <Flex direction="column" alignItems="stretch" gap={2}>
            {items.map((item) => (
              <Box key={item.link} background="neutral0" hasRadius borderColor="neutral150" padding={3}>
                <Flex gap={3} alignItems="flex-start">
                  <Checkbox
                    checked={selected.has(item.link)}
                    disabled={item.isDuplicate}
                    onCheckedChange={() => toggle(item.link)}
                  />
                  <Box flex="1">
                    <Flex gap={2} wrap="wrap" alignItems="center">
                      <Typography fontWeight="bold">{item.title}</Typography>
                      <AgeBadge item={item} />
                    </Flex>
                    <Typography variant="pi" textColor="neutral600">
                      {item.source}
                      {item.publishedAt ? ` · ${new Date(item.publishedAt).toLocaleString()}` : ''}
                    </Typography>
                    {item.snippet && (
                      <Typography variant="pi" textColor="neutral600">{item.snippet}</Typography>
                    )}
                    <Typography variant="pi">
                      <a href={item.link} target="_blank" rel="noreferrer">Open source ↗</a>
                    </Typography>
                  </Box>
                </Flex>
              </Box>
            ))}
          </Flex>
        </Box>
      )}

      {!searching && items.length === 0 && !searchError && (
        <Box marginTop={8}>
          <Typography textColor="neutral500">No search run yet, or no headlines found. Try Search.</Typography>
        </Box>
      )}

      {results && (
        <Box marginTop={6}>
          <Typography variant="sigma" textColor="neutral600">Results</Typography>
          <Flex direction="column" alignItems="stretch" gap={2} marginTop={2}>
            {results.map((r) => (
              <Alert
                key={r.link}
                closeLabel="Close"
                variant={r.ok ? 'success' : 'danger'}
                title={r.ok ? r.title : 'Could not create this draft'}
                action={r.ok && r.editUrl ? <a href={r.editUrl}>Open draft →</a> : undefined}
              >
                {r.ok ? 'Saved as a draft for editor review.' : r.error}
              </Alert>
            ))}
          </Flex>
        </Box>
      )}
    </Box>
  );
};

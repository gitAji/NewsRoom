import * as React from 'react';
import { Badge, Box, Flex, Loader, Typography } from '@strapi/design-system';
import { useFetchClient } from '@strapi/strapi/admin';
import { Link } from 'react-router-dom';

const ARTICLES = '/content-manager/collection-types/api::article.article';

type Row = { documentId: string; newsId: number; title: string; publishedDate?: string; updatedAt: string; origin?: string; status?: string; plagiarismStatus?: string };

function useArticles(params: Record<string, unknown>) {
  const { get } = useFetchClient();
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const key = JSON.stringify(params);
  React.useEffect(() => {
    let live = true;
    get(ARTICLES, { params })
      .then(({ data }: any) => live && setRows(data.results ?? []))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [key]);
  return { rows, error };
}

function ArticleList({ rows, error, empty, showDate }: { rows: Row[] | null; error: string | null; empty: string; showDate?: boolean }) {
  if (error) return <Typography textColor="danger600">{error}</Typography>;
  if (!rows) return <Flex justifyContent="center" padding={4}><Loader small /></Flex>;
  if (!rows.length) return <Typography textColor="neutral600">{empty}</Typography>;
  return (
    <Flex direction="column" alignItems="stretch" gap={2}>
      {rows.map((r) => (
        <Flex key={r.documentId} justifyContent="space-between" gap={2}>
          <Box style={{ minWidth: 0, flex: 1 }}>
            <Link to={`/content-manager/collection-types/api::article.article/${r.documentId}`} style={{ textDecoration: 'none' }}>
              <Typography ellipsis fontWeight="semiBold" textColor="primary600">{r.title}</Typography>
            </Link>
            <Typography variant="pi" textColor="neutral500">
              #{r.newsId} · {new Date((showDate ? r.publishedDate : r.updatedAt) || r.updatedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
            </Typography>
          </Box>
          <Flex gap={1}>
            {r.origin === 'ai' && <Badge>AI</Badge>}
            {r.plagiarismStatus === 'failed' && <Badge backgroundColor="danger100" textColor="danger700">Plagiarism</Badge>}
            {r.plagiarismStatus === 'warning' && <Badge backgroundColor="warning100" textColor="warning700">Similar</Badge>}
            <Badge backgroundColor={r.status === 'published' ? 'success100' : 'neutral150'} textColor={r.status === 'published' ? 'success700' : 'neutral700'}>
              {r.status === 'published' ? 'Live' : r.status === 'modified' ? 'Modified' : 'Draft'}
            </Badge>
          </Flex>
        </Flex>
      ))}
    </Flex>
  );
}

/** Drafts waiting for an editor (AI, agency and reporter stories). Draft-only: a story drops off this queue once published, even if reviewStatus is still in_review. */
export function ReviewQueueWidget() {
  const q = useArticles({
    page: 1,
    pageSize: 8,
    sort: 'updatedAt:DESC',
    status: 'draft',
    filters: { $and: [{ reviewStatus: { $eq: 'in_review' } }] },
  });
  return <ArticleList {...q} empty="Nothing waiting for review. 🎉" />;
}

/** Everything dated today, newest first. */
export function TodayWidget() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const q = useArticles({ page: 1, pageSize: 8, sort: 'publishedDate:DESC', filters: { $and: [{ publishedDate: { $gte: start.toISOString() } }] } });
  return <ArticleList {...q} empty="No news dated today yet." showDate />;
}

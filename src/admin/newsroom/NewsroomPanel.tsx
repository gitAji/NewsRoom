import * as React from 'react';
import { Badge, Box, Flex, Typography } from '@strapi/design-system';

/** Side panel on every News Article: review state + plagiarism result + what to do next. */
type Match = { kind: 'internal' | 'source' | 'external'; title: string; url?: string; newsId?: number; score: number };

const PLAG = {
  not_checked: { label: 'Not checked yet', bg: 'neutral150', fg: 'neutral600' },
  passed: { label: 'Original ✓', bg: 'success100', fg: 'success700' },
  warning: { label: 'Similar text found', bg: 'warning100', fg: 'warning700' },
  failed: { label: 'Too similar – blocked', bg: 'danger100', fg: 'danger700' },
} as const;

const REVIEW = {
  writing: { label: 'Writing', bg: 'neutral150', fg: 'neutral700' },
  in_review: { label: 'Waiting for editor', bg: 'secondary100', fg: 'secondary700' },
  approved: { label: 'Approved', bg: 'success100', fg: 'success700' },
  changes_requested: { label: 'Changes requested', bg: 'warning100', fg: 'warning700' },
} as const;

const ORIGIN: Record<string, string> = { human: '✍️ Reporter', ai: '🤖 AI tool', agency: '📰 News agency', import: '🗄️ Old website' };

function Pill({ conf }: { conf: { label: string; bg: string; fg: string } }) {
  return (
    <Badge backgroundColor={conf.bg} textColor={conf.fg}>
      {conf.label}
    </Badge>
  );
}

function PanelBody({ doc }: { doc: any }) {
  const plag = PLAG[(doc?.plagiarismStatus as keyof typeof PLAG) || 'not_checked'] ?? PLAG.not_checked;
  const review = REVIEW[(doc?.reviewStatus as keyof typeof REVIEW) || 'writing'] ?? REVIEW.writing;
  const report = doc?.plagiarismReport as { matches?: Match[]; notes?: string[]; checkedWords?: number } | undefined;
  const machine = doc?.origin === 'ai' || doc?.origin === 'agency';

  let next = 'Write the story, add a photo and sections, then save.';
  if (doc?.plagiarismStatus === 'failed') next = 'High text overlap found (see matches below) - worth a look, but this no longer blocks saving or publishing.';
  else if (machine && doc?.reviewStatus !== 'approved') next = 'Editor: read and fact-check this draft, fix it, set Review status = Approved, save, then Publish.';
  else if (doc?.reviewStatus === 'in_review') next = 'Waiting for an editor to review and publish.';
  else if (doc?.reviewStatus === 'changes_requested') next = 'See the editor notes, update the story and set Review status back to In review.';
  else if (doc?.id) next = 'Ready. Editors can publish.';

  return (
    <Flex direction="column" alignItems="stretch" gap={3} width="100%">
      <Flex gap={2} wrap="wrap">
        <Typography variant="sigma" textColor="neutral600">Written by</Typography>
        <Typography variant="omega">{ORIGIN[doc?.origin] ?? ORIGIN.human}</Typography>
      </Flex>
      <Flex gap={2} wrap="wrap">
        <Typography variant="sigma" textColor="neutral600">Review</Typography>
        <Pill conf={review} />
      </Flex>
      <Flex gap={2} wrap="wrap">
        <Typography variant="sigma" textColor="neutral600">Plagiarism</Typography>
        <Pill conf={plag} />
        {doc?.plagiarismScore != null && <Typography variant="pi" fontWeight="bold">{Number(doc.plagiarismScore)}%</Typography>}
      </Flex>

      {report?.matches?.length ? (
        <Box background="neutral100" padding={2} hasRadius>
          <Typography variant="pi" fontWeight="bold">Closest matches</Typography>
          {report.matches.slice(0, 4).map((m, i) => (
            <Box key={i} paddingTop={1}>
              <Typography variant="pi">
                {m.score}% ·{' '}
                {m.url ? (
                  <a href={m.url} target="_blank" rel="noreferrer">{m.title}</a>
                ) : m.newsId ? (
                  <a href={`/admin/content-manager/collection-types/api::article.article?filters[$and][0][newsId][$eq]=${m.newsId}`}>{m.title} (#{m.newsId})</a>
                ) : (
                  m.title
                )}
              </Typography>
            </Box>
          ))}
        </Box>
      ) : null}
      {report?.notes?.map((n, i) => (
        <Typography key={i} variant="pi" textColor="neutral600">{n}</Typography>
      ))}
      {doc?.plagiarismCheckedAt && (
        <Typography variant="pi" textColor="neutral500">
          Checked {new Date(doc.plagiarismCheckedAt).toLocaleString()} · {report?.checkedWords ?? 0} words · re-checked on every save
        </Typography>
      )}

      <Box background="primary100" padding={2} hasRadius>
        <Typography variant="pi" textColor="primary700">
          <strong>Next step:</strong> {next}
        </Typography>
      </Box>
    </Flex>
  );
}

export const NewsroomPanel = ({ model, document }: { model: string; document?: any }) => {
  if (model !== 'api::article.article') return null;
  return { title: 'Newsroom check', content: <PanelBody doc={document} /> };
};

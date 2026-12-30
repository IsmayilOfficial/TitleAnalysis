import { DatasetEntry, DatasetQualityReport, TitleRecord } from '../types/analysis';
import { MAX_CSV_ROWS } from './csvParser';
import { recomputeDatasetQuality } from './datasetTransform';
import { triggerFileDownload } from './exportUtils';
import { getCodePointLength } from './titleAnalysis';

export interface ImportedYouTubeItem {
  videoId?: string;
  title: string;
  publishedAt?: string;
  views?: number;
  url?: string;
  authorName?: string;
}

export interface ParsedYouTubeFeed {
  channelTitle: string;
  channelId?: string;
  items: ImportedYouTubeItem[];
}

export type YouTubeFeedTarget =
  | { kind: 'channel_id'; value: string; feedUrl: string }
  | { kind: 'playlist_id'; value: string; feedUrl: string }
  | { kind: 'handle'; value: string; pageUrl: string };

const ALLOWED_YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
]);

const ALLOWED_YT_SHORT_HOSTS = new Set(['youtu.be', 'www.youtu.be']);

const CHANNEL_ID_RE = /^UC[A-Za-z0-9_-]{20,28}$/;
const PLAYLIST_ID_RE = /^(PL|UU|FL|OL|LL)[A-Za-z0-9_-]{10,48}$/;
const HANDLE_RE = /^@[A-Za-z0-9._-]{2,35}$/;
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

/**
 * Decodes common XML/HTML entities safely without touching DOM or innerHTML.
 */
export function decodeXmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .trim();
}

/**
 * Validates and normalizes user input into a safe YouTube feed target.
 * Returns null if the URL/identifier is invalid or points to a non-YouTube host.
 */
export function parseYouTubeFeedTarget(rawInput: string): YouTubeFeedTarget | null {
  const raw = rawInput.trim();
  if (!raw || raw.length > 300) return null;

  if (CHANNEL_ID_RE.test(raw)) {
    return {
      kind: 'channel_id',
      value: raw,
      feedUrl: `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(raw)}`,
    };
  }

  if (PLAYLIST_ID_RE.test(raw)) {
    return {
      kind: 'playlist_id',
      value: raw,
      feedUrl: `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(raw)}`,
    };
  }

  if (HANDLE_RE.test(raw)) {
    return {
      kind: 'handle',
      value: raw,
      pageUrl: `https://www.youtube.com/${encodeURIComponent(raw)}`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(raw.startsWith('http://') || raw.startsWith('https://') ? raw : `https://${raw}`);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YT_HOSTS.has(host)) return null;

  const channelParam = parsed.searchParams.get('channel_id');
  if (channelParam && CHANNEL_ID_RE.test(channelParam)) {
    return {
      kind: 'channel_id',
      value: channelParam,
      feedUrl: `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelParam)}`,
    };
  }

  const playlistParam =
    parsed.searchParams.get('playlist_id') ?? parsed.searchParams.get('list');
  if (playlistParam && PLAYLIST_ID_RE.test(playlistParam)) {
    return {
      kind: 'playlist_id',
      value: playlistParam,
      feedUrl: `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistParam)}`,
    };
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments[0] === 'channel' && segments[1] && CHANNEL_ID_RE.test(segments[1])) {
    return {
      kind: 'channel_id',
      value: segments[1],
      feedUrl: `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(segments[1])}`,
    };
  }

  if (segments[0] && HANDLE_RE.test(segments[0])) {
    return {
      kind: 'handle',
      value: segments[0],
      pageUrl: `https://www.youtube.com/${encodeURIComponent(segments[0])}`,
    };
  }

  return null;
}

/**
 * Extracts a strict 11-character YouTube video ID from pasted watch, shorts, live, or youtu.be URLs.
 */
export function extractYouTubeVideoId(rawInput: string): string | null {
  const raw = rawInput.trim();
  if (!raw || raw.length > 400) return null;

  if (VIDEO_ID_RE.test(raw)) return raw;

  let parsed: URL;
  try {
    parsed = new URL(raw.startsWith('http://') || raw.startsWith('https://') ? raw : `https://${raw}`);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();

  if (ALLOWED_YT_SHORT_HOSTS.has(host)) {
    const id = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    return VIDEO_ID_RE.test(id) ? id : null;
  }

  if (!ALLOWED_YT_HOSTS.has(host)) return null;

  const vParam = parsed.searchParams.get('v');
  if (vParam && VIDEO_ID_RE.test(vParam)) return vParam;

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (
    segments.length >= 2 &&
    (segments[0] === 'shorts' || segments[0] === 'live' || segments[0] === 'embed' || segments[0] === 'v')
  ) {
    return VIDEO_ID_RE.test(segments[1]) ? segments[1] : null;
  }

  return null;
}

/**
 * Parses YouTube Atom RSS XML (`feeds/videos.xml`) cleanly without DOM/eval.
 */
export function parseYouTubeFeedXml(xmlText: string): ParsedYouTubeFeed {
  const cleaned = xmlText.trim();
  if (!cleaned) {
    return { channelTitle: 'YouTube Feed', items: [] };
  }

  // Extract feed-level title before first <entry>
  const firstEntryIdx = cleaned.indexOf('<entry');
  const feedHeader = firstEntryIdx >= 0 ? cleaned.slice(0, firstEntryIdx) : cleaned;
  const headerTitleMatch = feedHeader.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const channelIdMatch = feedHeader.match(/<yt:channelId[^>]*>([\s\S]*?)<\/yt:channelId>/i);
  const channelTitle = headerTitleMatch
    ? decodeXmlEntities(headerTitleMatch[1]) || 'YouTube Feed'
    : 'YouTube Feed';
  const channelId = channelIdMatch ? channelIdMatch[1].trim() : undefined;

  const entryMatches = cleaned.match(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi) ?? [];
  const items: ImportedYouTubeItem[] = [];

  for (const entry of entryMatches) {
    const titleMatch = entry.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (!titleMatch) continue;
    const title = decodeXmlEntities(titleMatch[1]).replace(/\s+/g, ' ').trim();
    if (!title) continue;

    const videoIdMatch = entry.match(/<yt:videoId[^>]*>([\s\S]*?)<\/yt:videoId>/i);
    const publishedMatch = entry.match(/<published[^>]*>([\s\S]*?)<\/published>/i);
    const viewsMatch = entry.match(/<media:statistics[^>]*views=["'](\d+)["']/i);
    const linkMatch = entry.match(/<link[^>]*href=["']([^"']+)["']/i);

    const videoId = videoIdMatch ? videoIdMatch[1].trim() : undefined;
    const publishedRaw = publishedMatch ? publishedMatch[1].trim() : undefined;
    const publishedAt =
      publishedRaw && !Number.isNaN(Date.parse(publishedRaw))
        ? new Date(publishedRaw).toISOString().slice(0, 10)
        : undefined;
    const viewsNum = viewsMatch ? Number(viewsMatch[1]) : undefined;
    const views =
      viewsNum !== undefined && Number.isFinite(viewsNum) && viewsNum >= 0
        ? viewsNum
        : undefined;
    const url =
      videoId && VIDEO_ID_RE.test(videoId)
        ? `https://www.youtube.com/watch?v=${videoId}`
        : linkMatch
          ? linkMatch[1]
          : undefined;

    items.push({
      videoId,
      title,
      publishedAt,
      views,
      url,
    });
  }

  return { channelTitle, channelId, items };
}

export function buildYouTubeDatasetEntry(options: {
  name: string;
  description: string;
  items: ImportedYouTubeItem[];
  sourceLabel?: string;
}): DatasetEntry {
  const now = new Date().toISOString();
  const records: TitleRecord[] = options.items
    .map((item) => ({
      ...item,
      title: item.title.trim().replace(/\s+/g, ' '),
    }))
    .filter((item) => item.title.length > 0)
    .slice(0, MAX_CSV_ROWS)
    .map((item, idx) => ({
      id: idx,
      title: item.title,
      length: getCodePointLength(item.title),
      ...(item.publishedAt ? { publishedAt: item.publishedAt } : {}),
      ...(typeof item.views === 'number' && Number.isFinite(item.views)
        ? { views: item.views }
        : {}),
    }));

  const hasViews = records.some((r) => typeof r.views === 'number');
  const hasDates = records.some((r) => Boolean(r.publishedAt));

  const baseQuality: DatasetQualityReport = {
    totalRowsDetected: records.length,
    validCount: records.length,
    emptyRows: 0,
    invalidRows: 0,
    duplicateCount: 0,
    uniqueTitleCount: records.length,
    truncated: false,
    maxRowLimit: MAX_CSV_ROWS,
    encoding: 'utf-8',
    titleColumn: options.sourceLabel ?? 'youtube_title',
    ...(hasDates ? { dateColumn: 'published_at' } : {}),
    ...(hasViews ? { outcomeColumn: 'views' } : {}),
  };

  return {
    id: `yt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: options.name.trim() || 'YouTube Imported Titles',
    description: options.description,
    provenance: 'imported-csv',
    isBuiltIn: false,
    createdAt: now,
    updatedAt: now,
    lengths: records.map((r) => r.length),
    records,
    quality: recomputeDatasetQuality(records, baseQuality),
  };
}

export function appendItemsToDataset(
  target: DatasetEntry,
  items: ImportedYouTubeItem[],
  deduplicate = true,
): { updated: DatasetEntry; addedCount: number; skippedDuplicates: number } {
  const seen = new Set(target.records.map((r) => r.title.trim().toLowerCase()));
  const appended: TitleRecord[] = [];
  let skippedDuplicates = 0;

  for (const item of items) {
    const title = item.title.trim().replace(/\s+/g, ' ');
    if (!title) continue;
    const key = title.toLowerCase();
    if (deduplicate && seen.has(key)) {
      skippedDuplicates++;
      continue;
    }
    seen.add(key);
    appended.push({
      id: target.records.length + appended.length,
      title,
      length: getCodePointLength(title),
      ...(item.publishedAt ? { publishedAt: item.publishedAt } : {}),
      ...(typeof item.views === 'number' && Number.isFinite(item.views)
        ? { views: item.views }
        : {}),
    });
  }

  const nextRecords = [...target.records, ...appended].map((r, idx) => ({
    ...r,
    id: idx,
  }));

  const hasOutcome = nextRecords.some((r) => typeof r.views === 'number');
  const hasDate = nextRecords.some((r) => Boolean(r.publishedAt));

  const updated: DatasetEntry = {
    ...target,
    updatedAt: new Date().toISOString(),
    records: nextRecords,
    lengths: nextRecords.map((r) => r.length),
    quality: recomputeDatasetQuality(nextRecords, {
      ...target.quality,
      totalRowsDetected: nextRecords.length,
      dateColumn: target.quality.dateColumn ?? (hasDate ? 'published_at' : undefined),
      outcomeColumn: target.quality.outcomeColumn ?? (hasOutcome ? 'views' : undefined),
    }),
  };

  return { updated, addedCount: appended.length, skippedDuplicates };
}

export interface NicheCsvTemplate {
  id: 'tech-tutorials' | 'shorts-entertainment' | 'podcasts-interviews' | 'business-case-studies';
  label: string;
  description: string;
  filename: string;
  rows: Array<{ title: string; published_at: string; views: number }>;
}

export const NICHE_CSV_TEMPLATES: NicheCsvTemplate[] = [
  {
    id: 'tech-tutorials',
    label: 'Tech & Coding Tutorials',
    description: '12 tutorial & benchmark titles with dates and views.',
    filename: 'template_tech_tutorials.csv',
    rows: [
      { title: 'How to Build a Fast API in 12 Minutes', published_at: '2025-01-10', views: 142000 },
      { title: '7 TypeScript Patterns That Prevent Production Bugs', published_at: '2025-01-24', views: 218500 },
      { title: 'PostgreSQL vs SQLite: Honest Benchmark Results', published_at: '2025-02-07', views: 184300 },
      { title: 'Why Your React App Re-Renders Too Much (Fix)', published_at: '2025-02-21', views: 96400 },
      { title: 'Docker Explained Simply for Web Developers', published_at: '2025-03-06', views: 305100 },
      { title: '5 CSS Layout Mistakes I Stopped Making', published_at: '2025-03-19', views: 173200 },
      { title: 'Building Real-Time Dashboards Without Heavy Libraries', published_at: '2025-04-02', views: 88700 },
      { title: 'Complete Git Rebase Walkthrough (Zero Confusion)', published_at: '2025-04-16', views: 129400 },
      { title: 'The Cleanest Folder Structure for Large Apps', published_at: '2025-05-01', views: 264800 },
      { title: 'Debugging Slow Queries in 5 Steps', published_at: '2025-05-15', views: 151900 },
      { title: 'Serverless vs Containers: Real Cost Breakdown', published_at: '2025-05-29', views: 112600 },
      { title: 'AI Coding Workflows That Actually Save Time', published_at: '2025-06-12', views: 342000 },
    ],
  },
  {
    id: 'shorts-entertainment',
    label: 'Challenges & Entertainment',
    description: '12 punchy curiosity-hook challenge titles.',
    filename: 'template_challenges_entertainment.csv',
    rows: [
      { title: 'I Tried Editing Without Shortcuts for 24 Hours', published_at: '2025-01-12', views: 412000 },
      { title: 'Can a $50 Setup Beat a $3,000 Studio?', published_at: '2025-01-26', views: 689000 },
      { title: 'We Built a Tiny Cabin in 48 Hours', published_at: '2025-02-09', views: 945000 },
      { title: 'Testing 10 Viral Desk Gadgets (Worth It?)', published_at: '2025-02-23', views: 518000 },
      { title: '100 Days Learning Pixel Art From Zero', published_at: '2025-03-09', views: 762000 },
      { title: 'The Hidden Detail Everyone Missed in Episode 4', published_at: '2025-03-23', views: 287000 },
      { title: 'I Recreated a Classic Game in One Weekend', published_at: '2025-04-06', views: 624000 },
      { title: 'Blind Taste Test: Cheap vs Luxury Coffee', published_at: '2025-04-20', views: 334000 },
      { title: 'Surviving on $5 a Day in Tokyo', published_at: '2025-05-04', views: 891000 },
      { title: 'Why Nobody Finished This Puzzle Until 2025', published_at: '2025-05-18', views: 472000 },
      { title: 'Upgrading My Brother’s Setup in Secret', published_at: '2025-06-01', views: 738000 },
      { title: '24 Hours Inside the World’s Quietest Room', published_at: '2025-06-15', views: 1120000 },
    ],
  },
  {
    id: 'podcasts-interviews',
    label: 'Podcasts & Deep Interviews',
    description: '12 guest-led episode titles with numbering patterns.',
    filename: 'template_podcasts_interviews.csv',
    rows: [
      { title: 'Ep. 42: How Bootstrapped Teams Beat Venture Giants', published_at: '2025-01-15', views: 54200 },
      { title: 'Ep. 43: Designing Products People Keep Opening', published_at: '2025-01-29', views: 68900 },
      { title: 'Ep. 44: Why Retention Matters More Than Viral Spikes', published_at: '2025-02-12', views: 92400 },
      { title: 'Ep. 45: Inside High-Trust Remote Engineering Culture', published_at: '2025-02-26', views: 47800 },
      { title: 'Ep. 46: Pricing Strategy Mistakes Founders Repeat', published_at: '2025-03-12', views: 115000 },
      { title: 'Ep. 47: Writing Clear Specs That Ship Faster', published_at: '2025-03-26', views: 61300 },
      { title: 'Ep. 48: Turning Side Projects Into Sustainable Businesses', published_at: '2025-04-09', views: 134500 },
      { title: 'Ep. 49: Lessons From 10 Years Running Creator Media', published_at: '2025-04-23', views: 88200 },
      { title: 'Ep. 50: What Actually Changed in Organic Discovery', published_at: '2025-05-07', views: 149000 },
      { title: 'Ep. 51: Avoiding Burnout While Publishing Weekly', published_at: '2025-05-21', views: 79400 },
      { title: 'Ep. 52: The Psychology Behind Memorable Thumbnails', published_at: '2025-06-04', views: 168200 },
      { title: 'Ep. 53: Scaling Community Support Without Chaos', published_at: '2025-06-18', views: 52700 },
    ],
  },
  {
    id: 'business-case-studies',
    label: 'Business & Case Studies',
    description: '12 analytical case-study headlines with dates & views.',
    filename: 'template_business_case_studies.csv',
    rows: [
      { title: 'How Notion Built a Cult Following Without Ads', published_at: '2025-01-09', views: 294000 },
      { title: 'Why Linear Feels 10x Faster Than Competitors', published_at: '2025-01-23', views: 382000 },
      { title: 'The $100M Lesson Behind Simple Pricing Pages', published_at: '2025-02-06', views: 215000 },
      { title: 'How Figma Won Enterprise Design Teams', published_at: '2025-02-20', views: 418000 },
      { title: '3 Retention Loops Every SaaS Product Needs', published_at: '2025-03-06', views: 167000 },
      { title: 'Why Most B2B Rebrands Lose Momentum', published_at: '2025-03-20', views: 124500 },
      { title: 'How One Newsletter Reached 500k Readers Organically', published_at: '2025-04-03', views: 256000 },
      { title: 'The Economics of Free Tiers Explained', published_at: '2025-04-17', views: 311000 },
      { title: 'Why Duolingo’s Streak Metric Drives Daily Habits', published_at: '2025-05-01', views: 489000 },
      { title: '5 Onboarding Friction Points Killing Conversions', published_at: '2025-05-15', views: 193000 },
      { title: 'How Stripe Makes Complex Docs Effortless', published_at: '2025-05-29', views: 274000 },
      { title: 'Case Study: Doubling Watch Time With Tighter Hooks', published_at: '2025-06-12', views: 358000 },
    ],
  },
];

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  return str.includes(',') || str.includes('"') || str.includes('\n')
    ? `"${str.replace(/"/g, '""')}"`
    : str;
}

export function buildNicheTemplateCsv(templateId: NicheCsvTemplate['id']): {
  filename: string;
  csv: string;
  rowCount: number;
} {
  const template =
    NICHE_CSV_TEMPLATES.find((t) => t.id === templateId) ?? NICHE_CSV_TEMPLATES[0];
  const lines = [
    'title,published_at,views',
    ...template.rows.map((r) =>
      [escapeCsvCell(r.title), r.published_at, r.views].join(','),
    ),
  ];
  return {
    filename: template.filename,
    csv: lines.join('\n'),
    rowCount: template.rows.length,
  };
}

export function downloadNicheTemplateCsv(templateId: NicheCsvTemplate['id']): {
  filename: string;
  rowCount: number;
} {
  const built = buildNicheTemplateCsv(templateId);
  triggerFileDownload(built.csv, built.filename, 'text/csv;charset=utf-8;');
  return { filename: built.filename, rowCount: built.rowCount };
}

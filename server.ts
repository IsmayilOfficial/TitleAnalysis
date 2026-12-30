import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface AnalystDatasetContext {
  datasetName: string;
  provenance: string;
  rowCount: number;
  mean: number;
  median: number;
  std: number;
  min: number;
  max: number;
  q1: number;
  q3: number;
  iqr: number;
  skewness: number | null;
  percentiles: Array<{ label: string; value: number }>;
  outliers: {
    lowerFence: number;
    upperFence: number;
    lowerOutlierCount: number;
    upperOutlierCount: number;
    totalOutlierCount: number;
  };
  topKeywords: Array<{ term: string; count: number; pct: number }>;
  topBigrams: Array<{ term: string; count: number }>;
  patterns: Array<{ label: string; count: number; pct: number; meanLength: number }>;
  trendSummary?: {
    hasDates: boolean;
    periodCount: number;
    earliestLabel?: string;
    latestLabel?: string;
    meanDelta?: number;
  };
  outcomeSummary?: {
    outcomeColumn: string;
    validOutcomeCount: number;
    pearsonR: number | null;
    pearsonP: number | null;
    spearmanRho: number | null;
    spearmanP: number | null;
    pearsonLogR: number | null;
    pearsonLogP: number | null;
    logRSquared: number | null;
    lengthBuckets: Array<{
      label: string;
      count: number;
      meanOutcome: number;
      medianOutcome: number;
    }>;
    topOutcomeKeywords: Array<{
      term: string;
      outcomeCount: number;
      medianOutcome: number;
      avgOutcome: number;
    }>;
    patternOutcomeImpacts: Array<{
      label: string;
      withCount: number;
      withMedian: number | null;
      withoutMedian: number | null;
      medianDiffPct: number | null;
      withMean: number | null;
      withoutMean: number | null;
      meanDiffPct: number | null;
      mwuPValue: number | null;
    }>;
  };
  comparisonDataset?: {
    name: string;
    provenance: string;
    rowCount: number;
    mean: number;
    median: number;
    std: number;
    q1: number;
    q3: number;
    iqr: number;
    welch: {
      meanDiff: number;
      tStatistic: number;
      df: number;
      pValue: number;
      hedgesG: number;
      magnitude: string;
      significant05: boolean;
    } | null;
    mannWhitney: {
      uStatistic: number;
      zScore: number;
      pValue: number;
      rankBiserialR: number;
      magnitude: string;
      significant05: boolean;
    } | null;
    keywordDiff: {
      overIndexedPrimary: Array<{
        term: string;
        primaryPct: number;
        secondaryPct: number;
        deltaPp: number;
      }>;
      overIndexedSecondary: Array<{
        term: string;
        primaryPct: number;
        secondaryPct: number;
        deltaPp: number;
      }>;
      onlyInPrimary: string[];
      onlyInSecondary: string[];
    } | null;
  };
  normalitySummary?: {
    n: number;
    skewness: number;
    excessKurtosis: number;
    jarqueBeraStat: number;
    jarqueBeraP: number;
    andersonDarlingStat: number;
    andersonDarlingP: number;
    isNormal05: boolean;
    verdict: string;
  };
  bootstrapCis?: {
    iterations: number;
    meanEstimate: number;
    meanCi95Low: number;
    meanCi95High: number;
    medianEstimate: number;
    medianCi95Low: number;
    medianCi95High: number;
  };
  regressionSummary?: {
    n: number;
    outcomeLabel: string;
    rSquared: number;
    adjustedRSquared: number;
    fStatistic: number;
    fPValue: number;
    coefficients: Array<{
      label: string;
      estimate: number;
      pctImpact: number | null;
      tStatistic: number;
      pValue: number;
      significant05: boolean;
    }>;
    vifWarnings?: Array<{
      label: string;
      vif: number;
      level: string;
    }>;
  };
  heatmapSummary?: {
    hasTimeOfDay: boolean;
    topDayLabel?: string;
    topDayCount?: number;
    topHourUtc?: number;
    topCellCount?: number;
  };
  keywordTrendsSummary?: {
    risingTerms: Array<{ term: string; deltaPp: number }>;
    fadingTerms: Array<{ term: string; deltaPp: number }>;
  };
  pillarsSummary?: {
    clusteredCount: number;
    totalTitles: number;
    pillars: Array<{
      label: string;
      count: number;
      sharePct: number;
      meanLength: number;
      medianOutcome: number | null;
    }>;
  };
  hooksSummary?: {
    outcomeLabel: string;
    archetypes: Array<{
      label: string;
      count: number;
      sharePct: number;
      meanLength: number;
      medianOutcome: number | null;
      liftVsRestPct: number | null;
    }>;
  };
  projectionSummary?: {
    snapshotCount: number;
    spanDays: number;
    sameDayWarning: boolean;
    lengthMetricLabel?: string;
    latestLength?: number;
    projectedDay30Length?: number;
    projectedDelta30Chars?: number;
    outcomeMetricLabel?: string;
    latestOutcome?: number;
    projectedDay30Outcome?: number;
    summaryText: string;
  };
}

interface AnalystHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/analyst/status', (_req, res) => {
    const available = Boolean(process.env.GEMINI_API_KEY?.trim());
    res.json({ available });
  });

  app.post('/api/analyst', async (req, res) => {
    const body = req.body as {
      question?: unknown;
      datasetContext?: unknown;
      history?: unknown;
    };

    if (typeof body?.question !== 'string' || body.question.trim().length === 0) {
      res.status(400).json({ error: 'Please enter a valid question for the data analyst.' });
      return;
    }

    const question = body.question.trim().slice(0, 1800);
    const context = body.datasetContext as AnalystDatasetContext | undefined;

    if (
      !context ||
      typeof context !== 'object' ||
      typeof context.datasetName !== 'string' ||
      typeof context.rowCount !== 'number'
    ) {
      res.status(400).json({ error: 'Missing computed dataset statistics context.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'AI Data Analyst is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to enable natural-language AI insights.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const sanitizedHistory: AnalystHistoryTurn[] = Array.isArray(body.history)
      ? body.history
          .filter(
            (turn): turn is AnalystHistoryTurn =>
              Boolean(turn) &&
              typeof turn === 'object' &&
              (turn.role === 'user' || turn.role === 'assistant') &&
              typeof turn.content === 'string',
          )
          .slice(-6)
          .map((t) => ({ role: t.role, content: t.content.slice(0, 800) }))
      : [];

    const systemInstruction = [
      'You are the TitleAnalysis Studio Data Analyst.',
      'You must ground every numerical statement strictly in the computed JSON dataset statistics provided.',
      'Rules:',
      '1. Never invent statistics, percentiles, p-values, correlations, or counts that are not present in the provided context.',
      '2. Clearly separate observed dataset facts (exact numbers from context) from interpretive hypotheses or creative suggestions.',
      '3. If provenance is "synthetic-baseline", explicitly remind the user when relevant that the baseline is reconstructed from summary statistics and contains no raw title strings.',
      '4. Never claim that title length or structural patterns guarantee CTR, views, or YouTube search ranking; frame outcomeSummary correlations and pattern median/mean differences as observational associations.',
      '5. When outcomeSummary is present, cite exact Pearson r, Spearman rho, log-scale r, length bucket medians/means, top outcome keywords, and structural pattern impact p-values where relevant.',
      '6. When comparisonDataset is present, cite exact two-sample test statistics (Welch t, Hedges g, Mann-Whitney U/p, rank-biserial r) and keyword share percentage-point diffs accurately.',
      '7. When normalitySummary, bootstrapCis, or regressionSummary are present, cite exact Jarque-Bera / Anderson-Darling p-values, bootstrap 95% CIs for mean and median, OLS regression R²/Adj R²/F/p, coefficient % diffs, and any VIF multicollinearity warnings strictly as observational diagnostics without claiming causality.',
      '8. When heatmapSummary or keywordTrendsSummary are present, cite exact peak publishing days/UTC hours (noting date-only timestamps when hasTimeOfDay is false) and rising/fading keyword percentage-point shifts.',
      '9. When pillarsSummary, hooksSummary, or projectionSummary are present, cite exact Content Pillar shares/median outcomes, Hook Archetype lift percentages, and 30-day Snapshot Projection linear extrapolations strictly as descriptive trend diagnostics (never guaranteed forecasts).',
      '10. Keep answers concise, clear, and practical for YouTube creators and analysts.',
    ].join('\n');

    const promptPayload = JSON.stringify(
      {
        activeDatasetStats: context,
        recentConversation: sanitizedHistory,
        userQuestion: question,
      },
      null,
      2,
    );

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptPayload,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answer: {
                type: Type.STRING,
                description:
                  'Clear, concise direct answer referencing exact computed statistics from the dataset.',
              },
              factualEvidence: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  'Bullet list of strictly verified numbers/metrics directly observed in the dataset context.',
              },
              suggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  'Optional AI-generated editorial or analytical ideas clearly framed as suggestions rather than guaranteed outcomes.',
              },
              caveats: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  'Important statistical limitations, provenance notes, or non-causal reminders.',
              },
            },
            required: ['answer', 'factualEvidence', 'suggestions', 'caveats'],
          },
        },
      });

      const rawText = response.text ?? '';
      let parsed: {
        answer: string;
        factualEvidence: string[];
        suggestions: string[];
        caveats: string[];
      };

      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = {
          answer: rawText || 'Unable to parse structured analyst response.',
          factualEvidence: [],
          suggestions: [],
          caveats: [],
        };
      }

      res.json(parsed);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unexpected error calling Gemini API.';
      res.status(502).json({
        error: `AI Data Analyst request failed: ${message}`,
      });
    }
  });

  app.post('/api/brainstorm', async (req, res) => {
    const body = req.body as {
      topic?: unknown;
      datasetName?: unknown;
      iqrRange?: unknown;
      topKeywords?: unknown;
      topPatterns?: unknown;
    };

    if (typeof body?.topic !== 'string' || body.topic.trim().length === 0) {
      res.status(400).json({ error: 'Please enter a topic or working draft title.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'AI Title Brainstormer requires GEMINI_API_KEY in Settings > Secrets.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const topic = body.topic.trim().slice(0, 300);
    const systemInstruction = [
      'You are an editorial YouTube title strategist inside TitleAnalysis Studio.',
      'Generate exactly 5 crisp, varied, non-clickbait YouTube title candidates for the given topic.',
      'Rules:',
      '1. Ground your rationales strictly in the provided dataset IQR length range, topKeywords, and topPatterns.',
      '2. Aim most titles within or near the provided IQR range (and keep all titles well under 100 chars, highlighting mobile-safe hooks inside the first 50 chars).',
      '3. Never guarantee views, CTR, or virality; refer to pattern median differences as observational tendencies.',
      '4. Vary angles across the 5 suggestions (e.g., Curiosity, Numeric/List, How-To, Split Hook, Direct Value).',
    ].join('\n');

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: JSON.stringify(
          {
            topic,
            datasetName: typeof body.datasetName === 'string' ? body.datasetName : 'Active Dataset',
            iqrRange: body.iqrRange ?? null,
            topKeywords: Array.isArray(body.topKeywords) ? body.topKeywords.slice(0, 10) : [],
            topPatterns: Array.isArray(body.topPatterns) ? body.topPatterns.slice(0, 7) : [],
          },
          null,
          2,
        ),
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    angle: { type: Type.STRING },
                    patternsUsed: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    rationale: { type: Type.STRING },
                  },
                  required: ['title', 'angle', 'patternsUsed', 'rationale'],
                },
              },
            },
            required: ['suggestions'],
          },
        },
      });

      const parsed = JSON.parse(response.text ?? '{}') as {
        suggestions?: Array<{
          title: string;
          angle: string;
          patternsUsed: string[];
          rationale: string;
        }>;
      };
      res.json({
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 5) : [],
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unexpected error generating title ideas.';
      res.status(502).json({ error: `AI brainstorm request failed: ${message}` });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TitleAnalysis Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

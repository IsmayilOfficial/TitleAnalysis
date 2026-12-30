import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Database,
  Download,
  FileText,
  GitCompare,
  Loader2,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AnalystMessage,
  AnalystResponsePayload,
  DatasetEntry,
  FullStats,
} from '../types/analysis';
import {
  analyzeKeywordIntelligence,
  analyzeKeywordTrends,
  compareKeywordSets,
} from '../lib/keywordIntelligence';
import { analyzePublishingHeatmap, analyzeTrends } from '../lib/trendAnalysis';
import { analyzeOutcomeCorrelation } from '../lib/outcomeCorrelation';
import { computeFullStats } from '../lib/titleAnalysis';
import { compareTwoSamples } from '../lib/twoSampleTests';
import { exportAnalystChatMarkdown } from '../lib/exportUtils';
import { buildOfflineAnalystBriefing } from '../lib/offlineAnalyst';
import { loadAnalystHistory, loadMetricSnapshots, saveAnalystHistory } from '../lib/storage';
import {
  analyzeHookArchetypes,
  clusterTitlesIntoPillars,
} from '../lib/contentIntelligence';
import { computeSnapshot30DayProjection } from '../lib/snapshotProjection';
import {
  computeBootstrapCIs,
  computeNormalityAndQqPlot,
  runPatternOutcomeRegression,
} from '../lib/advancedStats';

interface AiAnalystPageProps {
  dataset: DatasetEntry;
  datasets: DatasetEntry[];
  stats: FullStats | null;
  customStopWords: string[];
  disabledDefaultStopWords: string[];
}

export const AiAnalystPage: React.FC<AiAnalystPageProps> = ({
  dataset,
  datasets,
  stats,
  customStopWords,
  disabledDefaultStopWords,
}) => {
  const [messages, setMessages] = useState<AnalystMessage[]>(() =>
    loadAnalystHistory(dataset.id),
  );
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [compareDatasetId, setCompareDatasetId] = useState<string>('');
  const [promptCategory, setPromptCategory] = useState<
    'all' | 'distribution' | 'outcomes' | 'content' | 'workflow'
  >('all');
  const [showPromptLibrary, setShowPromptLibrary] = useState(false);
  const [serviceStatus, setServiceStatus] = useState<'checking' | 'available' | 'unconfigured'>(
    'checking',
  );
  const [snapshots, setSnapshots] = useState(() => loadMetricSnapshots());

  useEffect(() => {
    const syncSnapshots = () => setSnapshots(loadMetricSnapshots());
    window.addEventListener('ta-snapshots-updated', syncSnapshots);
    return () => window.removeEventListener('ta-snapshots-updated', syncSnapshots);
  }, []);

  useEffect(() => {
    setMessages(loadAnalystHistory(dataset.id));
  }, [dataset.id]);

  useEffect(() => {
    saveAnalystHistory(dataset.id, messages);
  }, [dataset.id, messages]);

  useEffect(() => {
    let mounted = true;
    fetch('/api/analyst/status')
      .then((res) => res.json())
      .then((data: { available?: boolean }) => {
        if (!mounted) return;
        setServiceStatus(data.available ? 'available' : 'unconfigured');
      })
      .catch(() => {
        if (mounted) setServiceStatus('unconfigured');
      });
    return () => {
      mounted = false;
    };
  }, []);

  const comparableDatasets = useMemo(
    () => datasets.filter((d) => d.id !== dataset.id),
    [datasets, dataset.id],
  );

  const selectedCompareDataset = useMemo(
    () => comparableDatasets.find((d) => d.id === compareDatasetId) ?? null,
    [comparableDatasets, compareDatasetId],
  );

  const keywordIntel = useMemo(
    () =>
      dataset.records.length > 0
        ? analyzeKeywordIntelligence(
            dataset.records,
            customStopWords,
            disabledDefaultStopWords,
          )
        : null,
    [dataset.records, customStopWords, disabledDefaultStopWords],
  );

  const trendSummary = useMemo(() => analyzeTrends(dataset.records), [dataset.records]);
  const heatmapResult = useMemo(
    () => analyzePublishingHeatmap(dataset.records),
    [dataset.records],
  );
  const keywordTrends = useMemo(
    () =>
      dataset.records.length > 0
        ? analyzeKeywordTrends(dataset.records, customStopWords, disabledDefaultStopWords)
        : null,
    [dataset.records, customStopWords, disabledDefaultStopWords],
  );

  const outcomeCorrelation = useMemo(
    () =>
      analyzeOutcomeCorrelation(
        dataset.records,
        dataset.quality.outcomeColumn || 'views',
      ),
    [dataset.records, dataset.quality.outcomeColumn],
  );

  const normality = useMemo(
    () => computeNormalityAndQqPlot(dataset.lengths),
    [dataset.lengths],
  );

  const bootstrapCis = useMemo(
    () => computeBootstrapCIs(dataset.lengths, 1000),
    [dataset.lengths],
  );

  const regression = useMemo(
    () =>
      outcomeCorrelation.hasOutcomes
        ? runPatternOutcomeRegression(
            dataset.records,
            dataset.quality.outcomeColumn || 'views',
          )
        : null,
    [dataset.records, dataset.quality.outcomeColumn, outcomeCorrelation.hasOutcomes],
  );

  const contentPillars = useMemo(
    () =>
      dataset.records.length > 0
        ? clusterTitlesIntoPillars(
            dataset.records,
            dataset.quality.outcomeColumn || 'views',
            customStopWords,
            disabledDefaultStopWords,
          )
        : null,
    [dataset.records, dataset.quality.outcomeColumn, customStopWords, disabledDefaultStopWords],
  );

  const hookArchetypes = useMemo(
    () =>
      dataset.records.length > 0
        ? analyzeHookArchetypes(
            dataset.records,
            dataset.quality.outcomeColumn || 'views',
          )
        : null,
    [dataset.records, dataset.quality.outcomeColumn],
  );

  const snapshotProjection = useMemo(() => {
    const forActive = snapshots.filter((s) => s.datasetId === dataset.id);
    const scopeId = forActive.length >= 2 ? dataset.id : 'all';
    return computeSnapshot30DayProjection(snapshots, { datasetId: scopeId });
  }, [snapshots, dataset.id]);

  const compareContext = useMemo(() => {
    if (!selectedCompareDataset || !stats) return null;
    const compareStats = computeFullStats(selectedCompareDataset.lengths);
    if (!compareStats) return null;

    const hypothesis = compareTwoSamples(
      dataset.name,
      dataset.lengths,
      selectedCompareDataset.name,
      selectedCompareDataset.lengths,
    );

    const compareKw =
      keywordIntel && selectedCompareDataset.records.length > 0
        ? analyzeKeywordIntelligence(
            selectedCompareDataset.records,
            customStopWords,
            disabledDefaultStopWords,
          )
        : null;
    const kwDiff =
      keywordIntel && compareKw ? compareKeywordSets(keywordIntel, compareKw) : null;

    return {
      name: selectedCompareDataset.name,
      provenance: selectedCompareDataset.provenance,
      rowCount: compareStats.count,
      mean: Number(compareStats.mean.toFixed(3)),
      median: Number(compareStats.median.toFixed(2)),
      std: Number(compareStats.std.toFixed(3)),
      q1: Number(compareStats.q1.toFixed(2)),
      q3: Number(compareStats.q3.toFixed(2)),
      iqr: Number(compareStats.iqr.toFixed(2)),
      welch: hypothesis.welch
        ? {
            meanDiff: Number(hypothesis.welch.meanDiff.toFixed(3)),
            tStatistic: Number(hypothesis.welch.tStatistic.toFixed(3)),
            df: Number(hypothesis.welch.df.toFixed(1)),
            pValue: Number(hypothesis.welch.pValue.toFixed(6)),
            hedgesG: Number(hypothesis.welch.hedgesG.toFixed(3)),
            magnitude: hypothesis.welch.magnitude,
            significant05: hypothesis.welch.significant05,
          }
        : null,
      mannWhitney: hypothesis.mannWhitney
        ? {
            uStatistic: hypothesis.mannWhitney.uStatistic,
            zScore: Number(hypothesis.mannWhitney.zScore.toFixed(3)),
            pValue: Number(hypothesis.mannWhitney.pValue.toFixed(6)),
            rankBiserialR: Number(hypothesis.mannWhitney.rankBiserialR.toFixed(3)),
            magnitude: hypothesis.mannWhitney.magnitude,
            significant05: hypothesis.mannWhitney.significant05,
          }
        : null,
      keywordDiff: kwDiff
        ? {
            overIndexedPrimary: kwDiff.overIndexedPrimary.slice(0, 6).map((item) => ({
              term: item.term,
              primaryPct: Number(item.primaryPct.toFixed(2)),
              secondaryPct: Number(item.secondaryPct.toFixed(2)),
              deltaPp: Number(item.deltaPct.toFixed(2)),
            })),
            overIndexedSecondary: kwDiff.overIndexedSecondary.slice(0, 6).map((item) => ({
              term: item.term,
              primaryPct: Number(item.primaryPct.toFixed(2)),
              secondaryPct: Number(item.secondaryPct.toFixed(2)),
              deltaPp: Number(item.deltaPct.toFixed(2)),
            })),
            onlyInPrimary: kwDiff.onlyInPrimary.slice(0, 6).map((item) => item.term),
            onlyInSecondary: kwDiff.onlyInSecondary.slice(0, 6).map((item) => item.term),
          }
        : null,
    };
  }, [
    selectedCompareDataset,
    stats,
    dataset.name,
    dataset.lengths,
    keywordIntel,
    customStopWords,
    disabledDefaultStopWords,
  ]);

  const datasetContext = useMemo(() => {
    if (!stats) return null;

    const outcomeSummary = outcomeCorrelation.hasOutcomes
      ? {
          outcomeColumn: outcomeCorrelation.outcomeLabel,
          validOutcomeCount: outcomeCorrelation.validCount,
          pearsonR: outcomeCorrelation.pearson
            ? Number(outcomeCorrelation.pearson.coefficient.toFixed(4))
            : null,
          pearsonP: outcomeCorrelation.pearson
            ? Number(outcomeCorrelation.pearson.pValue.toFixed(6))
            : null,
          spearmanRho: outcomeCorrelation.spearman
            ? Number(outcomeCorrelation.spearman.coefficient.toFixed(4))
            : null,
          spearmanP: outcomeCorrelation.spearman
            ? Number(outcomeCorrelation.spearman.pValue.toFixed(6))
            : null,
          pearsonLogR: outcomeCorrelation.pearsonLog
            ? Number(outcomeCorrelation.pearsonLog.coefficient.toFixed(4))
            : null,
          pearsonLogP: outcomeCorrelation.pearsonLog
            ? Number(outcomeCorrelation.pearsonLog.pValue.toFixed(6))
            : null,
          logRSquared: outcomeCorrelation.logRegression
            ? Number(outcomeCorrelation.logRegression.rSquared.toFixed(4))
            : null,
          lengthBuckets: outcomeCorrelation.buckets.map((b) => ({
            label: b.label,
            count: b.count,
            meanOutcome: Number(b.meanOutcome.toFixed(1)),
            medianOutcome: Number(b.medianOutcome.toFixed(1)),
          })),
          topOutcomeKeywords: (keywordIntel?.unigrams ?? [])
            .filter((u) => u.medianOutcome !== null && u.outcomeCount > 0)
            .sort(
              (a, b) =>
                (b.medianOutcome ?? 0) - (a.medianOutcome ?? 0) ||
                b.outcomeCount - a.outcomeCount,
            )
            .slice(0, 8)
            .map((u) => ({
              term: u.term,
              outcomeCount: u.outcomeCount,
              medianOutcome: Number((u.medianOutcome ?? 0).toFixed(1)),
              avgOutcome: Number((u.avgOutcome ?? 0).toFixed(1)),
            })),
          patternOutcomeImpacts: (keywordIntel?.patterns ?? [])
            .filter((p) => p.withOutcomeCount > 0)
            .map((p) => ({
              label: p.label,
              withCount: p.withOutcomeCount,
              withMedian:
                p.withMedianOutcome !== null ? Number(p.withMedianOutcome.toFixed(1)) : null,
              withoutMedian:
                p.withoutMedianOutcome !== null
                  ? Number(p.withoutMedianOutcome.toFixed(1))
                  : null,
              medianDiffPct:
                p.medianDiffPct !== null ? Number(p.medianDiffPct.toFixed(1)) : null,
              withMean: p.withMeanOutcome !== null ? Number(p.withMeanOutcome.toFixed(1)) : null,
              withoutMean:
                p.withoutMeanOutcome !== null ? Number(p.withoutMeanOutcome.toFixed(1)) : null,
              meanDiffPct: p.meanDiffPct !== null ? Number(p.meanDiffPct.toFixed(1)) : null,
              mwuPValue: p.outcomePValue !== null ? Number(p.outcomePValue.toFixed(6)) : null,
            })),
        }
      : undefined;

    return {
      datasetName: dataset.name,
      provenance: dataset.provenance,
      rowCount: stats.count,
      mean: Number(stats.mean.toFixed(3)),
      median: Number(stats.median.toFixed(2)),
      std: Number(stats.std.toFixed(3)),
      min: stats.min,
      max: stats.max,
      q1: Number(stats.q1.toFixed(2)),
      q3: Number(stats.q3.toFixed(2)),
      iqr: Number(stats.iqr.toFixed(2)),
      skewness: stats.skewness !== null ? Number(stats.skewness.toFixed(4)) : null,
      percentiles: stats.percentiles.map((p) => ({
        label: p.label,
        value: Number(p.value.toFixed(2)),
      })),
      outliers: {
        lowerFence: Number(stats.outliers.lowerFence.toFixed(2)),
        upperFence: Number(stats.outliers.upperFence.toFixed(2)),
        lowerOutlierCount: stats.outliers.lowerOutlierCount,
        upperOutlierCount: stats.outliers.upperOutlierCount,
        totalOutlierCount: stats.outliers.totalOutlierCount,
      },
      topKeywords: (keywordIntel?.unigrams ?? []).slice(0, 12).map((u) => ({
        term: u.term,
        count: u.count,
        pct: Number(u.documentPct.toFixed(2)),
      })),
      topBigrams: (keywordIntel?.bigrams ?? []).slice(0, 8).map((b) => ({
        term: b.phrase,
        count: b.count,
      })),
      patterns: (keywordIntel?.patterns ?? []).map((p) => ({
        label: p.label,
        count: p.count,
        pct: Number(p.pct.toFixed(2)),
        meanLength: Number(p.meanLength.toFixed(1)),
      })),
      trendSummary: {
        hasDates: trendSummary.hasDates,
        periodCount: trendSummary.buckets.length,
        earliestLabel: trendSummary.buckets[0]?.label,
        latestLabel: trendSummary.buckets[trendSummary.buckets.length - 1]?.label,
        meanDelta:
          trendSummary.meanShift !== null
            ? Number(trendSummary.meanShift.toFixed(2))
            : undefined,
      },
      outcomeSummary,
      normalitySummary: normality
        ? {
            n: normality.n,
            skewness: Number(normality.skewness.toFixed(3)),
            excessKurtosis: Number(normality.excessKurtosis.toFixed(3)),
            jarqueBeraStat: Number(normality.jarqueBeraStat.toFixed(3)),
            jarqueBeraP: Number(normality.jarqueBeraP.toFixed(6)),
            andersonDarlingStat: Number(normality.andersonDarlingStat.toFixed(4)),
            andersonDarlingP: Number(normality.andersonDarlingP.toFixed(6)),
            isNormal05: normality.isNormal05,
            verdict: normality.verdict,
          }
        : undefined,
      bootstrapCis: bootstrapCis
        ? {
            iterations: bootstrapCis.iterations,
            meanEstimate: Number(bootstrapCis.mean.estimate.toFixed(2)),
            meanCi95Low: Number(bootstrapCis.mean.ci95Low.toFixed(2)),
            meanCi95High: Number(bootstrapCis.mean.ci95High.toFixed(2)),
            medianEstimate: Number(bootstrapCis.median.estimate.toFixed(2)),
            medianCi95Low: Number(bootstrapCis.median.ci95Low.toFixed(2)),
            medianCi95High: Number(bootstrapCis.median.ci95High.toFixed(2)),
          }
        : undefined,
      regressionSummary: regression
        ? {
            n: regression.n,
            outcomeLabel: regression.outcomeLabel,
            rSquared: Number(regression.rSquared.toFixed(4)),
            adjustedRSquared: Number(regression.adjustedRSquared.toFixed(4)),
            fStatistic: Number(regression.fStatistic.toFixed(3)),
            fPValue: Number(regression.fPValue.toFixed(6)),
            coefficients: regression.coefficients.map((c) => ({
              label: c.label,
              estimate: Number(c.estimate.toFixed(4)),
              pctImpact: c.pctImpact !== null ? Number(c.pctImpact.toFixed(1)) : null,
              tStatistic: Number(c.tStatistic.toFixed(2)),
              pValue: Number(c.pValue.toFixed(6)),
              significant05: c.significant05,
            })),
            vifWarnings: regression.vifWarnings.map((w) => ({
              label: w.label,
              vif: Number(w.vif.toFixed(2)),
              level: w.level,
            })),
          }
        : undefined,
      heatmapSummary: (() => {
        if (!heatmapResult.hasDates) return undefined;
        const topDay = [...heatmapResult.dayTotals7].sort((a, b) => b.count - a.count)[0];
        let topCell: { day: number; hour: number; count: number } | null = null;
        if (heatmapResult.hasTimeOfDay) {
          for (const row of heatmapResult.matrix7x24) {
            for (const cell of row) {
              if (!topCell || cell.count > topCell.count) {
                topCell = { day: cell.day, hour: cell.hour, count: cell.count };
              }
            }
          }
        }
        const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        return {
          hasTimeOfDay: heatmapResult.hasTimeOfDay,
          topDayLabel: topDay?.label,
          topDayCount: topDay?.count,
          topHourUtc: topCell?.hour,
          topCellCount: topCell?.count,
          ...(topCell && heatmapResult.hasTimeOfDay
            ? { topDayLabel: dayNames[topCell.day] }
            : {}),
        };
      })(),
      keywordTrendsSummary:
        keywordTrends && keywordTrends.hasDates
          ? {
              risingTerms: keywordTrends.rising.slice(0, 6).map((t) => ({
                term: t.term,
                deltaPp: Number(t.deltaPp.toFixed(1)),
              })),
              fadingTerms: keywordTrends.fading.slice(0, 6).map((t) => ({
                term: t.term,
                deltaPp: Number(t.deltaPp.toFixed(1)),
              })),
            }
          : undefined,
      pillarsSummary:
        contentPillars && contentPillars.pillars.length > 0
          ? {
              clusteredCount: contentPillars.clusteredCount,
              totalTitles: contentPillars.totalTitles,
              pillars: contentPillars.pillars.slice(0, 6).map((p) => ({
                label: p.label,
                count: p.count,
                sharePct: Number(p.sharePct.toFixed(1)),
                meanLength: Number(p.meanLength.toFixed(1)),
                medianOutcome:
                  p.medianOutcome !== null ? Number(p.medianOutcome.toFixed(1)) : null,
              })),
            }
          : undefined,
      hooksSummary:
        hookArchetypes && hookArchetypes.archetypes.length > 0
          ? {
              outcomeLabel: hookArchetypes.outcomeLabel,
              archetypes: hookArchetypes.archetypes.map((a) => ({
                label: a.label,
                count: a.count,
                sharePct: Number(a.sharePct.toFixed(1)),
                meanLength: Number(a.meanLength.toFixed(1)),
                medianOutcome:
                  a.medianOutcome !== null ? Number(a.medianOutcome.toFixed(1)) : null,
                liftVsRestPct:
                  a.liftVsRestPct !== null ? Number(a.liftVsRestPct.toFixed(1)) : null,
              })),
            }
          : undefined,
      projectionSummary: snapshotProjection.hasEnoughForProjection
        ? {
            snapshotCount: snapshotProjection.totalSnapshotsConsidered,
            spanDays: Number(snapshotProjection.spanDays.toFixed(1)),
            sameDayWarning: snapshotProjection.sameDayWarning,
            lengthMetricLabel: snapshotProjection.lengthSeries?.metricLabel,
            latestLength: snapshotProjection.lengthSeries
              ? Number(snapshotProjection.lengthSeries.latestValue.toFixed(2))
              : undefined,
            projectedDay30Length: snapshotProjection.lengthSeries
              ? Number(snapshotProjection.lengthSeries.projectedDay30Value.toFixed(2))
              : undefined,
            projectedDelta30Chars: snapshotProjection.lengthSeries
              ? Number(snapshotProjection.lengthSeries.projectedDelta30.toFixed(2))
              : undefined,
            outcomeMetricLabel: snapshotProjection.outcomeSeries?.metricLabel,
            latestOutcome: snapshotProjection.outcomeSeries
              ? Number(snapshotProjection.outcomeSeries.latestValue.toFixed(1))
              : undefined,
            projectedDay30Outcome: snapshotProjection.outcomeSeries
              ? Number(snapshotProjection.outcomeSeries.projectedDay30Value.toFixed(1))
              : undefined,
            summaryText: snapshotProjection.summaryText,
          }
        : undefined,
      comparisonDataset: compareContext ?? undefined,
    };
  }, [
    dataset.name,
    dataset.provenance,
    stats,
    keywordIntel,
    trendSummary,
    heatmapResult,
    keywordTrends,
    outcomeCorrelation,
    normality,
    bootstrapCis,
    regression,
    contentPillars,
    hookArchetypes,
    snapshotProjection,
    compareContext,
  ]);

  const askQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || !datasetContext || loading) return;

    const userMsg: AnalystMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const response = await fetch('/api/analyst', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          datasetContext,
          history: messages.slice(-6).map((m) => ({
            role: m.role,
            content: m.payload ? m.payload.answer : m.content,
          })),
        }),
      });

      const data = (await response.json()) as Partial<AnalystResponsePayload> & {
        error?: string;
        code?: string;
      };

      if (!response.ok) {
        if (data.code === 'MISSING_API_KEY') {
          setServiceStatus('unconfigured');
          const offlinePayload = buildOfflineAnalystBriefing(trimmed, datasetContext);
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-a-${Date.now()}`,
              role: 'assistant',
              content: offlinePayload.answer,
              payload: offlinePayload,
              isOfflineSummary: true,
              createdAt: new Date().toISOString(),
            },
          ]);
          return;
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-a-${Date.now()}`,
            role: 'assistant',
            content: '',
            error:
              data.error ||
              'Unable to reach the AI Data Analyst service. Verify configuration and try again.',
            createdAt: new Date().toISOString(),
          },
        ]);
        return;
      }

      setServiceStatus('available');
      const payload: AnalystResponsePayload = {
        answer: data.answer ?? '',
        factualEvidence: Array.isArray(data.factualEvidence) ? data.factualEvidence : [],
        suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
        caveats: Array.isArray(data.caveats) ? data.caveats : [],
      };

      setMessages((prev) => [
        ...prev,
        {
          id: `msg-a-${Date.now()}`,
          role: 'assistant',
          content: payload.answer,
          payload,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch {
      const offlinePayload = buildOfflineAnalystBriefing(trimmed, datasetContext);
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-a-${Date.now()}`,
          role: 'assistant',
          content: offlinePayload.answer,
          payload: offlinePayload,
          isOfflineSummary: true,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const generateOfflineBriefing = (prompt = 'Provide an executive statistical briefing of this dataset.') => {
    if (!datasetContext) return;
    const offlinePayload = buildOfflineAnalystBriefing(prompt, datasetContext);
    const now = new Date().toISOString();
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-u-${Date.now()}`,
        role: 'user',
        content: prompt,
        createdAt: now,
      },
      {
        id: `msg-a-${Date.now() + 1}`,
        role: 'assistant',
        content: offlinePayload.answer,
        payload: offlinePayload,
        isOfflineSummary: true,
        createdAt: now,
      },
    ]);
  };

  const chartTakeaways = useMemo(() => {
    if (!stats) return [];
    const items: Array<{ label: string; takeaway: string; prompt: string }> = [
      {
        label: 'Length Core Band',
        takeaway: `50% of titles sit between ${Math.round(stats.q1)}–${Math.round(stats.q3)} chars (median ${stats.median.toFixed(1)}, G1 ${stats.skewness !== null ? stats.skewness.toFixed(2) : 'n/a'}).`,
        prompt:
          'Interpret the core IQR band, skewness, and whether our typical title length risks truncation on mobile.',
      },
      {
        label: 'Outliers & Normality',
        takeaway: `${stats.outliers.totalOutlierCount.toLocaleString()} Tukey outliers (${stats.outliers.outlierPercentage.toFixed(1)}%); normality is ${normality?.isNormal05 ? 'consistent' : 'non-normal'}.`,
        prompt:
          'Explain our Tukey outlier rate and normality test results in plain terms, plus what causes extreme titles.',
      },
    ];

    if (outcomeCorrelation.hasOutcomes && outcomeCorrelation.spearman) {
      items.push({
        label: 'Outcome Correlation',
        takeaway: `Length vs ${outcomeCorrelation.outcomeLabel} Spearman r = ${outcomeCorrelation.spearman.coefficient.toFixed(2)} (p = ${outcomeCorrelation.spearman.pValue < 0.001 ? '<0.001' : outcomeCorrelation.spearman.pValue.toFixed(3)}).`,
        prompt: `What does our Spearman length correlation with ${outcomeCorrelation.outcomeLabel} and content pillar performance tell us about the next upload?`,
      });
    }

    if (contentPillars && contentPillars.pillars.length > 0) {
      const top = contentPillars.pillars[0];
      items.push({
        label: 'Top Content Pillar',
        takeaway: `"${top.label}" leads with ${top.count} titles (${top.sharePct.toFixed(0)}%, avg ${top.meanLength.toFixed(0)} ch).`,
        prompt:
          'Compare our top content pillars and hook archetypes, and identify which underused combination looks strongest.',
      });
    }

    return items;
  }, [stats, normality, outcomeCorrelation, contentPillars]);

  const promptLibrary = useMemo(
    () => [
      {
        category: 'distribution' as const,
        label: 'Shape & IQR',
        text: 'Summarize the distribution shape, central tendency, and IQR spread of this dataset.',
      },
      {
        category: 'distribution' as const,
        label: 'Outlier Diagnostics',
        text: 'Explain the Tukey outlier thresholds and what the extreme short or long titles have in common.',
      },
      {
        category: 'outcomes' as const,
        label: 'Sweet Spot & Regression',
        text: `Analyze how title length and structural patterns relate to ${outcomeCorrelation.outcomeLabel} based on regression and VIF checks.`,
      },
      {
        category: 'outcomes' as const,
        label: 'Top vs Bottom 25%',
        text: 'Contrast the top-performing titles against underperformers across length, hooks, and keywords.',
      },
      {
        category: 'content' as const,
        label: 'Pillars & Hook Archetypes',
        text: 'Break down our strongest content pillars and hook archetypes, and highlight any gaps.',
      },
      {
        category: 'content' as const,
        label: 'Rising Keywords & Seasonality',
        text: 'Which keywords are rising recently or shifting by weekday/month, and how should we test them safely?',
      },
      {
        category: 'workflow' as const,
        label: 'Next 5 Video Angles',
        text: 'Propose 5 concrete editorial headline directions grounded strictly in our highest-performing length band and patterns.',
      },
      {
        category: 'workflow' as const,
        label: 'Snapshot Trend & Caveats',
        text: 'Review any 30-day snapshot trends, sample-size caveats, and next A/B experiments to prioritize.',
      },
    ],
    [outcomeCorrelation.outcomeLabel],
  );

  const visiblePrompts = useMemo(
    () =>
      promptCategory === 'all'
        ? promptLibrary
        : promptLibrary.filter((p) => p.category === promptCategory),
    [promptLibrary, promptCategory],
  );

  if (!stats || !datasetContext) {
    return (
      <div className="surface-card rounded-xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        Select or import a dataset to ask the AI Data Analyst questions.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Grounded Context Strip */}
      <section className="surface-card rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <Bot className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                AI Data Analyst
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Server-side assistant grounded strictly in computed statistics, outcome
                correlations, pattern impacts, and optional dataset diffs for{' '}
                <span className="font-medium">{dataset.name}</span>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {comparableDatasets.length > 0 && (
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <GitCompare className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>2nd dataset diff:</span>
                <select
                  value={selectedCompareDataset?.id ?? ''}
                  onChange={(e) => setCompareDatasetId(e.target.value)}
                  aria-label="Optional second dataset diff context"
                  className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 cursor-pointer max-w-[230px]"
                >
                  <option value="">None (single dataset)</option>
                  {comparableDatasets.map((ds) => (
                    <option key={ds.id} value={ds.id}>
                      {ds.name} ({ds.lengths.length.toLocaleString()})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {messages.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => exportAnalystChatMarkdown(dataset.name, messages)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export MD
                </button>
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear Chat
                </button>
              </>
            )}
          </div>
        </div>

        {/* Grounded Context Snapshot */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Sample Size</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.count.toLocaleString()}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Mean / Median</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.mean.toFixed(1)} / {stats.median.toFixed(1)}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">IQR (Q1–Q3)</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.q1.toFixed(0)}–{stats.q3.toFixed(0)} chars
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Tukey Outliers</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {stats.outliers.totalOutlierCount.toLocaleString()}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Outcome Context</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
              {outcomeCorrelation.hasOutcomes
                ? `${outcomeCorrelation.outcomeLabel} (r=${outcomeCorrelation.spearman?.coefficient.toFixed(2) ?? 'n/a'})`
                : 'Length-only'}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">2nd Dataset Diff</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
              {compareContext ? compareContext.name : 'Not attached'}
            </div>
          </div>
        </div>

        {/* Auto Chart Takeaways */}
        {chartTakeaways.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Auto Chart Takeaways
              </span>
              <span className="text-[11px] text-slate-400">
                Click any takeaway to explore with Analyst
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {chartTakeaways.map((t) => (
                <button
                  key={t.label}
                  type="button"
                  onClick={() => askQuestion(t.prompt)}
                  className="p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:border-indigo-400 dark:hover:border-indigo-600 text-left text-xs transition-colors cursor-pointer"
                >
                  <div className="font-semibold text-indigo-700 dark:text-indigo-300">
                    {t.label}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                    {t.takeaway}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {serviceStatus === 'unconfigured' && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Live AI unavailable — offline statistical briefing active</p>
                <p className="mt-0.5">
                  Questions will automatically return a deterministic, locally computed summary
                  grounded in your dataset&apos;s metrics. Add <code className="font-mono">GEMINI_API_KEY</code>{' '}
                  in <span className="font-semibold">Settings &gt; Secrets</span> to enable conversational AI.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => generateOfflineBriefing()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-900 dark:text-amber-100 bg-amber-100 dark:bg-amber-900/60 border border-amber-300 dark:border-amber-700 rounded-lg hover:bg-amber-200/70 dark:hover:bg-amber-800/70 shrink-0 cursor-pointer self-start sm:self-auto"
            >
              <FileText className="w-3.5 h-3.5" />
              Generate Offline Briefing
            </button>
          </div>
        )}
      </section>

      {/* Conversation Workspace */}
      <section className="surface-card rounded-xl p-6 flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Analyst Prompt Library
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'distribution', label: 'Distribution' },
                { id: 'outcomes', label: 'Outcomes' },
                { id: 'content', label: 'Hooks & Keywords' },
                { id: 'workflow', label: 'Strategy' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setPromptCategory(cat.id);
                  if (messages.length > 0) setShowPromptLibrary(true);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                  promptCategory === cat.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {cat.label}
              </button>
            ))}
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setShowPromptLibrary((v) => !v)}
                className="px-2 py-1 text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {showPromptLibrary ? 'Hide Prompts' : 'Browse Prompts'}
              </button>
            )}
          </div>
        </div>

        {(messages.length === 0 || showPromptLibrary) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {visiblePrompts.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setShowPromptLibrary(false);
                  askQuestion(p.text);
                }}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
              >
                <div className="font-semibold text-indigo-600 dark:text-indigo-400 text-[11px]">
                  {p.label}
                </div>
                <div className="mt-0.5 text-slate-700 dark:text-slate-200">{p.text}</div>
              </button>
            ))}
          </div>
        )}

        {messages.length === 0 ? (
          <div className="py-2 text-xs text-slate-500 dark:text-slate-400">
            Select a prompt above or ask your own question about{' '}
            <span className="font-semibold">{dataset.name}</span>
            {compareContext ? ` vs ${compareContext.name}` : ''}.
          </div>
        ) : (
          <div className="space-y-4 max-h-[520px] overflow-y-auto pr-1">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-xl p-4 text-xs ${
                  msg.role === 'user'
                    ? 'bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200/80 dark:border-indigo-800/60 ml-auto max-w-2xl'
                    : 'bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 mr-auto max-w-3xl space-y-3'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                  {msg.role === 'user' ? (
                    <span>Your Question</span>
                  ) : (
                    <>
                      <Bot className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>
                        {msg.isOfflineSummary
                          ? 'Offline Statistical Briefing'
                          : 'Data Analyst Response'}
                      </span>
                      {msg.isOfflineSummary && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          Offline Summary
                        </span>
                      )}
                    </>
                  )}
                </div>

                {msg.error ? (
                  <p className="text-rose-600 dark:text-rose-400 leading-relaxed">{msg.error}</p>
                ) : msg.payload ? (
                  <>
                    <p className="text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                      {msg.payload.answer}
                    </p>

                    {msg.payload.factualEvidence.length > 0 && (
                      <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/60">
                        <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300 mb-1.5">
                          <Database className="w-3.5 h-3.5" />
                          <span>Observed Dataset Facts (Verified Statistics)</span>
                        </div>
                        <ul className="space-y-1 text-emerald-900 dark:text-emerald-200">
                          {msg.payload.factualEvidence.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <CheckCircle2 className="w-3 h-3 mt-0.5 shrink-0" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {msg.payload.suggestions.length > 0 && (
                      <div className="p-3 rounded-lg bg-indigo-50/60 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-800/50">
                        <div className="flex items-center gap-1.5 font-semibold text-indigo-800 dark:text-indigo-300 mb-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>AI Suggestions (Interpretive Ideas)</span>
                        </div>
                        <ul className="space-y-1 text-indigo-900 dark:text-indigo-200">
                          {msg.payload.suggestions.map((item, idx) => (
                            <li key={idx}>• {item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {msg.payload.caveats.length > 0 && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                        {msg.payload.caveats.map((c, idx) => (
                          <p key={idx}>Note: {c}</p>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                    {msg.content}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askQuestion(input);
          }}
          className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask about ${dataset.name} statistics, outcomes, or comparisons...`}
            disabled={loading}
            className="flex-1 px-4 py-2.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-40 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>Ask Analyst</span>
          </button>
        </form>
      </section>
    </div>
  );
};

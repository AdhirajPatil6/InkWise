/**
 * @vitest-environment happy-dom
 */
import type {
  DeepInsightDiscovery,
  DeepInsightGraphEdge,
  DeepInsightGraphUnit,
} from '@affine/core/modules/research';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { InsightCard } from '../insights/insight-card';
import { InsightGraphView } from '../insights/insight-graph-view';

const SAMPLE_INSIGHT: DeepInsightDiscovery = {
  id: 'ins-1',
  workspaceId: 'ws-1',
  userId: 'user-1',
  jobId: 'job-1',
  canvasId: null,
  mode: 'deep_discovery',
  category: 'hidden_variable',
  title: 'Latent Cognitive Load Variable Across Studies',
  summary:
    'Synthesizes two disparate notes suggesting interface latency shifts user error patterns.',
  noveltyScore: 0.87,
  confidenceScore: 0.74,
  speculationLevel: 'hypothesis',
  verificationStatus: 'hypothesis_retained',
  dismissed: false,
  savedToDocId: null,
  createdAt: '2026-12-07T00:00:00Z',
  discoveryBody: {
    connectedConcepts: ['cognitive load', 'latency'],
    supportingUnitIds: ['u1', 'u2'],
    evidenceLocations: [
      {
        unitId: 'u1',
        docId: 'doc-a',
        canvasId: 'doc-a',
        blockId: 'blk-1',
        docTitle: 'UX Notes',
        unitType: 'observation',
        excerpt: 'Users retry prematurely after 400ms delay.',
      },
    ],
    reasoningChain: [
      {
        step: 'Delay triggers premature retries in doc-a.',
        kind: 'evidence',
        unit_id: 'u1',
      },
      { step: 'Retries increase working-memory overhead.', kind: 'inference' },
    ],
    counterEvidence: ['Experienced users adapt to fixed latency.'],
    underlyingAssumptions: ['Task requires continuous visual attention.'],
    missingInformation: ['Sub-200ms baseline comparison.'],
    investigationSuggestions: ['Run controlled latency threshold study.'],
  },
  verificationReport: {
    verdict: 'hypothesis_retained',
    evidenceSupported: true,
    reasoningCoherent: true,
    isMereRestatement: false,
  },
};

describe('Deep Insight Engine UI components', () => {
  it('renders insight card badges, reasoning chain toggle, and interactive action callbacks', () => {
    const onExplore = vi.fn();
    const onViewEvidence = vi.fn();
    const onChallenge = vi.fn();
    const onFindCounterEvidence = vi.fn();
    const onSaveToCanvas = vi.fn();
    const onInsertToDoc = vi.fn();
    const onDismiss = vi.fn();

    render(
      <InsightCard
        insight={SAMPLE_INSIGHT}
        onExplore={onExplore}
        onViewEvidence={onViewEvidence}
        onChallenge={onChallenge}
        onFindCounterEvidence={onFindCounterEvidence}
        onSaveToCanvas={onSaveToCanvas}
        onInsertToDoc={onInsertToDoc}
        onDismiss={onDismiss}
      />
    );

    expect(
      screen.getByText('Latent Cognitive Load Variable Across Studies')
    ).toBeTruthy();
    expect(screen.getByText('Hypothesis')).toBeTruthy();

    fireEvent.click(screen.getByText('Show Reasoning'));
    expect(screen.getByText(/Delay triggers premature retries/)).toBeTruthy();

    fireEvent.click(screen.getByText('View Evidence'));
    expect(onViewEvidence).toHaveBeenCalledWith('doc-a', 'blk-1');

    fireEvent.click(screen.getByText('Challenge Insight'));
    expect(onChallenge).toHaveBeenCalledWith(SAMPLE_INSIGHT);

    fireEvent.click(screen.getByText('Find Counter-Evidence'));
    expect(onFindCounterEvidence).toHaveBeenCalledWith(SAMPLE_INSIGHT);

    fireEvent.click(screen.getByText('Insert to Doc'));
    expect(onInsertToDoc).toHaveBeenCalledWith(SAMPLE_INSIGHT);

    fireEvent.click(screen.getByText('Save to Canvas'));
    expect(onSaveToCanvas).toHaveBeenCalledWith(SAMPLE_INSIGHT);

    fireEvent.click(screen.getByText('Dismiss'));
    expect(onDismiss).toHaveBeenCalledWith(SAMPLE_INSIGHT);
  });

  it('renders interactive knowledge graph nodes and inspects edges on click', () => {
    const units: DeepInsightGraphUnit[] = [
      {
        id: 'u1',
        canvasId: 'doc-a',
        sourceDocId: 'doc-a',
        blockId: 'b1',
        flavour: 'affine:paragraph',
        unitType: 'claim',
        originalText: 'Node A claim text',
        entities: ['latency'],
        metadata: { docTitle: 'Doc A' },
      },
      {
        id: 'u2',
        canvasId: 'doc-b',
        sourceDocId: 'doc-b',
        blockId: 'b2',
        flavour: 'affine:paragraph',
        unitType: 'observation',
        originalText: 'Node B observation text',
        entities: ['latency'],
        metadata: { docTitle: 'Doc B' },
      },
    ];
    const edges: DeepInsightGraphEdge[] = [
      {
        id: 'e1',
        sourceUnitId: 'u1',
        targetUnitId: 'u2',
        relationshipType: 'contradicts',
        explanation: 'B observes opposite latency behavior.',
        evidenceExcerpt: 'opposite latency behavior',
        confidence: 0.85,
        crossDomain: true,
      },
    ];

    render(<InsightGraphView units={units} edges={edges} />);
    expect(
      screen.getByText(/Knowledge Graph \(2 units · 1 logical edges\)/)
    ).toBeTruthy();
    fireEvent.click(screen.getByText('contradicts'));
    expect(
      screen.getByText(/B observes opposite latency behavior/)
    ).toBeTruthy();
  });
});

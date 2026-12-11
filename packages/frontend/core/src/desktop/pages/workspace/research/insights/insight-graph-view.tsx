import type {
  DeepInsightGraphEdge,
  DeepInsightGraphUnit,
} from '@affine/core/modules/research';
import { useMemo, useState } from 'react';

import * as styles from './insights.css';

const UNIT_COLORS: Record<string, string> = {
  claim: '#7c3aed',
  hypothesis: '#d97706',
  observation: '#0284c7',
  fact: '#059669',
  assumption: '#dc2626',
  contradiction: '#e11d48',
};

export interface InsightGraphViewProps {
  units: DeepInsightGraphUnit[];
  edges: DeepInsightGraphEdge[];
  onOpenUnitDoc?: (docId: string, blockId: string) => void;
}

export const InsightGraphView = ({
  units,
  edges,
  onOpenUnitDoc,
}: InsightGraphViewProps) => {
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  const visibleUnits = useMemo(() => units.slice(0, 28), [units]);
  const positions = useMemo(() => {
    const cx = 420;
    const cy = 240;
    const map = new Map<string, { x: number; y: number }>();
    visibleUnits.forEach((u, i) => {
      const ring = i % 2 === 0 ? 185 : 105;
      const angle = (i / Math.max(1, visibleUnits.length)) * Math.PI * 2;
      map.set(u.id, {
        x: Math.round(cx + Math.cos(angle) * ring * 1.45),
        y: Math.round(cy + Math.sin(angle) * ring * 0.95),
      });
    });
    return map;
  }, [visibleUnits]);

  const visibleEdges = useMemo(
    () =>
      edges.filter(
        e => positions.has(e.sourceUnitId) && positions.has(e.targetUnitId)
      ),
    [edges, positions]
  );

  const selectedUnit = visibleUnits.find(u => u.id === selectedUnitId) ?? null;
  const selectedEdge = visibleEdges.find(e => e.id === selectedEdgeId) ?? null;

  if (visibleUnits.length === 0) {
    return (
      <div className={styles.graphContainer}>
        <strong style={{ fontSize: 13 }}>Hybrid Knowledge Graph</strong>
        <span style={{ fontSize: 12, opacity: 0.75 }}>
          No extracted knowledge units yet. Run Deep Analysis to populate the
          reasoning graph.
        </span>
      </div>
    );
  }

  return (
    <div className={styles.graphContainer}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <strong style={{ fontSize: 13 }}>
          Knowledge Graph ({visibleUnits.length} units · {visibleEdges.length}{' '}
          logical edges)
        </strong>
        <span style={{ fontSize: 11, opacity: 0.72 }}>
          Dashed purple edges = cross-domain bridges · Red edges =
          contradictions
        </span>
      </div>

      <svg
        viewBox="0 0 840 480"
        style={{
          width: '100%',
          height: 440,
          borderRadius: 8,
          background: 'rgba(15, 23, 42, 0.03)',
          border: '1px solid rgba(148, 163, 184, 0.2)',
        }}
      >
        {visibleEdges.map(edge => {
          const p1 = positions.get(edge.sourceUnitId);
          const p2 = positions.get(edge.targetUnitId);
          if (!p1 || !p2) return null;
          const isContradiction = edge.relationshipType === 'contradicts';
          const isSelected = selectedEdgeId === edge.id;
          const mx = (p1.x + p2.x) / 2;
          const my = (p1.y + p2.y) / 2;
          return (
            <g
              key={edge.id}
              style={{ cursor: 'pointer' }}
              onClick={() => {
                setSelectedEdgeId(edge.id);
                setSelectedUnitId(null);
              }}
            >
              <line
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={
                  isContradiction
                    ? '#e11d48'
                    : edge.crossDomain
                      ? '#7c3aed'
                      : '#64748b'
                }
                strokeWidth={isSelected ? 3 : 1.75}
                strokeDasharray={edge.crossDomain ? '5 3' : undefined}
                opacity={isSelected ? 1 : 0.72}
              />
              <text
                x={mx}
                y={my - 4}
                textAnchor="middle"
                fontSize={9}
                fill="currentColor"
                opacity={0.82}
              >
                {edge.relationshipType}
              </text>
            </g>
          );
        })}

        {visibleUnits.map(unit => {
          const pos = positions.get(unit.id);
          if (!pos) return null;
          const fill = UNIT_COLORS[unit.unitType] ?? '#475569';
          const isSelected = selectedUnitId === unit.id;
          const shortLabel = (
            unit.metadata?.excerpt || unit.originalText
          ).slice(0, 26);

          return (
            <g
              key={unit.id}
              transform={`translate(${pos.x}, ${pos.y})`}
              style={{ cursor: 'pointer' }}
              onClick={() => {
                setSelectedUnitId(unit.id);
                setSelectedEdgeId(null);
              }}
            >
              <circle
                r={isSelected ? 13 : 9}
                fill={fill}
                stroke="#ffffff"
                strokeWidth={2}
              />
              <text
                y={22}
                textAnchor="middle"
                fontSize={9.5}
                fontWeight={600}
                fill="currentColor"
              >
                {shortLabel}...
              </text>
            </g>
          );
        })}
      </svg>

      {selectedUnit ? (
        <div className={styles.subCard}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <strong>
              [{selectedUnit.unitType.toUpperCase()}] ·{' '}
              {selectedUnit.metadata?.docTitle ?? selectedUnit.sourceDocId}
            </strong>
            {onOpenUnitDoc ? (
              <button
                type="button"
                className={styles.compactBtn}
                onClick={() =>
                  onOpenUnitDoc(selectedUnit.sourceDocId, selectedUnit.blockId)
                }
              >
                Open Source Block
              </button>
            ) : null}
          </div>
          <div>{selectedUnit.originalText}</div>
        </div>
      ) : null}

      {selectedEdge ? (
        <div className={styles.subCard}>
          <strong>
            Logical Edge: {selectedEdge.relationshipType} (confidence{' '}
            {Math.round(selectedEdge.confidence * 100)}%)
          </strong>
          <div>{selectedEdge.explanation}</div>
          {selectedEdge.evidenceExcerpt ? (
            <div style={{ opacity: 0.78 }}>
              Evidence: “{selectedEdge.evidenceExcerpt}”
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

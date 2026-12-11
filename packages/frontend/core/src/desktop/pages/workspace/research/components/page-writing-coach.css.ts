import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';

export const coachRoot = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  color: cssVar('textPrimaryColor'),
  fontFamily: cssVar('fontSansFamily'),
});

export const telemetryCard = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  padding: '11px 12px',
  borderRadius: 10,
  background: cssVar('backgroundSecondaryColor'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
});

export const telemetryHeader = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
});

export const telemetryTitleGroup = style({
  display: 'flex',
  alignItems: 'center',
  gap: 7,
  minWidth: 0,
});

export const telemetryIcon = style({
  width: 24,
  height: 24,
  borderRadius: 6,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'rgba(99, 102, 241, 0.16)',
  color: '#818cf8',
  flexShrink: 0,
});

export const telemetryStatsRow = style({
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: 8,
  fontSize: 12,
  fontVariantNumeric: 'tabular-nums',
});

export const meterTrack = style({
  height: 5,
  borderRadius: 999,
  background: cssVarV2.layer.background.hoverOverlay,
  overflow: 'hidden',
});

export const meterFill = style({
  height: '100%',
  borderRadius: 999,
  transition: 'width 0.25s ease, background-color 0.25s ease',
});

export const activeSectionPill = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '4px 8px',
  borderRadius: 6,
  background: cssVar('backgroundPrimaryColor'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  fontSize: 11,
  color: cssVar('textSecondaryColor'),
});

export const coachTabBar = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  gap: 4,
  padding: 3,
  borderRadius: 8,
  background: cssVar('backgroundSecondaryColor'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
});

export const coachTabBtn = style({
  padding: '5px 6px',
  borderRadius: 6,
  border: 'none',
  background: 'transparent',
  color: cssVar('textSecondaryColor'),
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  transition: 'background-color 0.12s ease, color 0.12s ease',
  selectors: {
    '&[data-active="true"]': {
      background: cssVar('backgroundPrimaryColor'),
      color: cssVar('textPrimaryColor'),
      boxShadow: cssVar('shadow1'),
    },
  },
});

export const suggestionCard = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 7,
  padding: '10px 11px',
  borderRadius: 10,
  background: cssVar('backgroundSecondaryColor'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  borderLeftWidth: 3,
  transition: 'border-color 0.14s ease',
  selectors: {
    '&:hover': {
      borderColor: cssVarV2.button.primary,
    },
  },
});

export const cardHeaderRow = style({
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: 6,
});

export const cardTitle = style({
  fontSize: 12.5,
  fontWeight: 700,
  lineHeight: 1.35,
  color: cssVar('textPrimaryColor'),
});

export const pillBadge = style({
  fontSize: 10,
  fontWeight: 700,
  padding: '2px 7px',
  borderRadius: 999,
  background: cssVarV2.layer.background.hoverOverlay,
  color: cssVar('textSecondaryColor'),
  whiteSpace: 'nowrap',
});

export const fitsBadge = style({
  fontSize: 10,
  fontWeight: 700,
  padding: '2px 7px',
  borderRadius: 999,
  background: 'rgba(99, 102, 241, 0.18)',
  color: '#818cf8',
  whiteSpace: 'nowrap',
});

export const missingZone = style({
  fontSize: 11.5,
  lineHeight: 1.45,
  color: cssVar('textSecondaryColor'),
});

export const additionPreviewBox = style({
  padding: '7px 9px',
  borderRadius: 7,
  borderLeft: `3px solid ${cssVarV2.button.primary}`,
  background: cssVar('backgroundPrimaryColor'),
  borderTop: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  borderRight: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  fontSize: 11.5,
  lineHeight: 1.48,
  color: cssVar('textPrimaryColor'),
  maxHeight: 108,
  overflowY: 'auto',
});

export const termChipRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: 4,
});

export const termChip = style({
  fontSize: 10,
  fontWeight: 600,
  padding: '2px 6px',
  borderRadius: 5,
  background: cssVar('backgroundPrimaryColor'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  color: cssVar('textSecondaryColor'),
});

export const actionRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: 5,
  paddingTop: 4,
  borderTop: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
});

export const overlayContainer = style({
  position: 'absolute',
  right: 20,
  bottom: 20,
  zIndex: 45,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-end',
  gap: 8,
  pointerEvents: 'none',
});

export const overlayPopover = style({
  pointerEvents: 'auto',
  width: 392,
  maxWidth: 'calc(100vw - 40px)',
  maxHeight: '62vh',
  overflowY: 'auto',
  borderRadius: 12,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVar('backgroundOverlayPanelColor'),
  boxShadow: '0 16px 40px rgba(0, 0, 0, 0.35)',
  backdropFilter: 'blur(14px)',
  padding: 12,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
});

export const overlayPill = style({
  pointerEvents: 'auto',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  height: 34,
  padding: '0 13px',
  borderRadius: 999,
  background: cssVar('backgroundOverlayPanelColor'),
  color: cssVar('textPrimaryColor'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.24)',
  backdropFilter: 'blur(12px)',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  transition: 'border-color 0.14s ease, transform 0.14s ease',
  selectors: {
    '&:hover': {
      borderColor: cssVarV2.button.primary,
    },
  },
});

export const statusDot = style({
  width: 7,
  height: 7,
  borderRadius: 999,
  flexShrink: 0,
});

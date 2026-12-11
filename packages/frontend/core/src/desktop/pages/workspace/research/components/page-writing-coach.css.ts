import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';

export const coachRoot = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
  color: cssVar('textPrimaryColor'),
  fontFamily: cssVar('fontSansFamily'),
});

export const telemetryCard = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  paddingBottom: 12,
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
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
  gap: 8,
  minWidth: 0,
});

export const telemetryIcon = style({
  width: 24,
  height: 24,
  borderRadius: 7,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'rgba(99, 102, 241, 0.14)',
  color: '#818cf8',
  flexShrink: 0,
});

export const scopeSelect = style({
  width: '100%',
  height: 30,
  padding: '0 10px',
  borderRadius: 8,
  border: 'none',
  outline: 'none',
  background: cssVarV2.layer.background.hoverOverlay,
  color: cssVar('textPrimaryColor'),
  fontSize: 12,
  fontWeight: 500,
  cursor: 'pointer',
  selectors: {
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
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
  height: 4,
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
  display: 'flex',
  alignItems: 'baseline',
  gap: 6,
  padding: '2px 0',
  fontSize: 11.5,
  lineHeight: 1.4,
  color: cssVar('textSecondaryColor'),
});

export const coachTabBar = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  gap: 3,
  padding: 3,
  borderRadius: 8,
  background: cssVarV2.layer.background.hoverOverlay,
});

export const coachTabBtn = style({
  padding: '5px 6px',
  borderRadius: 6,
  border: 'none',
  outline: 'none',
  background: 'transparent',
  color: cssVar('textSecondaryColor'),
  fontSize: 11.5,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  transition: 'background-color 0.12s ease, color 0.12s ease',
  selectors: {
    '&[data-active="true"]': {
      background: 'rgba(99, 102, 241, 0.18)',
      color: cssVar('textPrimaryColor'),
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
});

export const suggestionCard = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  padding: '12px',
  borderRadius: 11,
  background: cssVarV2.layer.background.hoverOverlay,
  border: 'none',
  transition: 'background-color 0.14s ease',
  selectors: {
    '&:hover': {
      background: 'rgba(255, 255, 255, 0.06)',
    },
  },
});

export const cardHeaderRow = style({
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: 8,
});

export const cardTitle = style({
  fontSize: 13,
  fontWeight: 600,
  lineHeight: 1.35,
  color: cssVar('textPrimaryColor'),
});

export const pillBadge = style({
  fontSize: 10.5,
  fontWeight: 500,
  padding: '2px 8px',
  borderRadius: 999,
  background: 'rgba(255, 255, 255, 0.07)',
  color: cssVar('textSecondaryColor'),
  whiteSpace: 'nowrap',
});

export const fitsBadge = style({
  fontSize: 10.5,
  fontWeight: 600,
  padding: '2px 8px',
  borderRadius: 999,
  background: 'rgba(99, 102, 241, 0.18)',
  color: '#a5b4fc',
  whiteSpace: 'nowrap',
});

export const missingZone = style({
  fontSize: 12,
  lineHeight: 1.5,
  color: cssVar('textSecondaryColor'),
});

export const additionPreviewBox = style({
  padding: '7px 10px',
  borderRadius: 7,
  borderLeft: '2px solid rgba(99, 102, 241, 0.55)',
  background: 'rgba(99, 102, 241, 0.07)',
  fontSize: 11.5,
  lineHeight: 1.5,
  color: cssVar('textPrimaryColor'),
  maxHeight: 108,
  overflowY: 'auto',
});

export const termChipRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: 5,
});

export const termChip = style({
  fontSize: 10.5,
  fontWeight: 500,
  padding: '2px 7px',
  borderRadius: 6,
  border: 'none',
  background: 'rgba(255, 255, 255, 0.06)',
  color: cssVar('textSecondaryColor'),
});

export const actionRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 6,
  paddingTop: 4,
});

export const coachPrimaryBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 5,
  height: 28,
  padding: '0 11px',
  borderRadius: 7,
  border: 'none',
  outline: 'none',
  background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
  color: '#FFFFFF',
  fontSize: 11.5,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  boxShadow: '0 1px 6px rgba(79, 70, 229, 0.28)',
  transition: 'opacity 0.14s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      opacity: 0.92,
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
});

export const coachGhostBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 4,
  height: 28,
  padding: '0 9px',
  borderRadius: 7,
  border: 'none',
  outline: 'none',
  background: 'rgba(255, 255, 255, 0.06)',
  color: cssVar('textSecondaryColor'),
  fontSize: 11.5,
  fontWeight: 500,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'background-color 0.14s ease, color 0.14s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      background: 'rgba(255, 255, 255, 0.11)',
      color: cssVar('textPrimaryColor'),
    },
    '&:disabled': {
      opacity: 0.45,
      cursor: 'not-allowed',
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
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
  width: 388,
  maxWidth: 'calc(100vw - 40px)',
  maxHeight: '66vh',
  overflowY: 'auto',
  borderRadius: 14,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVar('backgroundOverlayPanelColor'),
  boxShadow: '0 20px 52px rgba(0, 0, 0, 0.44)',
  backdropFilter: 'blur(20px)',
  padding: 14,
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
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
  outline: 'none',
  boxShadow: '0 10px 28px rgba(0, 0, 0, 0.28)',
  backdropFilter: 'blur(16px)',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  transition: 'background-color 0.14s ease, transform 0.14s ease',
  selectors: {
    '&:hover': {
      transform: 'translateY(-1px)',
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
});

export const statusDot = style({
  width: 7,
  height: 7,
  borderRadius: 999,
  flexShrink: 0,
});

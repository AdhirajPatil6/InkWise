import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';

export const pageRoot = style({
  display: 'flex',
  flexDirection: 'column',
  width: '100%',
  height: '100%',
  overflow: 'hidden',
  background: cssVar('backgroundPrimaryColor'),
  color: cssVar('textPrimaryColor'),
  fontFamily: cssVar('fontSansFamily'),
});

export const headerBar = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  padding: '12px 16px',
  background: cssVar('backgroundSecondaryColor'),
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  flexShrink: 0,
  selectors: {
    '&[data-compact="true"]': {
      padding: '10px 12px',
      gap: 8,
    },
  },
});

export const headerTopRow = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  flexWrap: 'wrap',
});

export const headerControlsRow = style({
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  flexWrap: 'wrap',
});

export const headerLeft = style({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  minWidth: 0,
});

export const headerIconWrap = style({
  width: 26,
  height: 26,
  borderRadius: 7,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: 'rgba(30, 150, 235, 0.14)',
  color: cssVarV2.button.primary,
  flexShrink: 0,
});

export const titleHeading = style({
  fontSize: 14,
  fontWeight: 700,
  letterSpacing: '-0.01em',
  margin: 0,
});

export const segmentedGroup = style({
  display: 'inline-flex',
  alignItems: 'center',
  padding: 2,
  borderRadius: 7,
  background: cssVar('backgroundPrimaryColor'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  gap: 2,
});

export const segmentedItem = style({
  padding: '3px 8px',
  borderRadius: 5,
  border: 'none',
  background: 'transparent',
  color: cssVar('textSecondaryColor'),
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'all 0.12s ease',
  selectors: {
    '&[data-active="true"]': {
      background: cssVarV2.button.primary,
      color: cssVarV2('button/pureWhiteText'),
    },
    '&:hover:not([data-active="true"])': {
      color: cssVar('textPrimaryColor'),
      background: cssVarV2.layer.background.hoverOverlay,
    },
  },
});

export const modeBar = style({
  display: 'flex',
  alignItems: 'center',
  gap: 5,
  padding: '7px 16px',
  background: cssVar('backgroundSecondaryColor'),
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  flexShrink: 0,
  selectors: {
    '&::-webkit-scrollbar': {
      display: 'none',
    },
    '&[data-compact="true"]': {
      padding: '6px 10px',
    },
  },
});

export const modeTab = style({
  padding: '4px 10px',
  borderRadius: 999,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVar('backgroundPrimaryColor'),
  color: cssVar('textSecondaryColor'),
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'all 0.14s ease',
  selectors: {
    '&:hover:not([data-active="true"])': {
      color: cssVar('textPrimaryColor'),
      background: cssVarV2.layer.background.hoverOverlay,
    },
    '&[data-active="true"]': {
      background: 'rgba(30, 150, 235, 0.14)',
      color: cssVarV2.button.primary,
      borderColor: cssVarV2.button.primary,
    },
  },
});

export const contentBody = style({
  position: 'relative',
  display: 'flex',
  flex: 1,
  minHeight: 0,
  overflow: 'hidden',
});

export const mainScroll = style({
  flex: 1,
  overflowY: 'auto',
  padding: 16,
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
  selectors: {
    '&[data-compact="true"]': {
      padding: 10,
      gap: 9,
    },
  },
});

export const progressCard = style({
  padding: '10px 12px',
  borderRadius: 9,
  background: cssVar('backgroundSecondaryColor'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
});

export const progressTrack = style({
  width: '100%',
  height: 5,
  borderRadius: 999,
  background: cssVarV2('layer/background/hoverOverlay'),
  overflow: 'hidden',
});

export const progressFill = style({
  height: '100%',
  borderRadius: 999,
  background: cssVarV2('button/primary'),
  transition: 'width 240ms ease',
});

export const insightsGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))',
  gap: 12,
  selectors: {
    '&[data-compact="true"]': {
      gridTemplateColumns: '1fr',
      gap: 9,
    },
  },
});

export const insightCard = style({
  padding: '12px 13px',
  borderRadius: 10,
  background: cssVar('backgroundSecondaryColor'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  borderLeftWidth: 3,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  transition: 'border-color 0.14s ease, transform 0.14s ease',
  selectors: {
    '&:hover': {
      borderColor: cssVarV2.button.primary,
    },
  },
});

export const badgeRow = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 6,
  flexWrap: 'wrap',
});

export const categoryEyebrow = style({
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: '0.07em',
  textTransform: 'uppercase',
  color: cssVar('textSecondaryColor'),
});

export const badge = style({
  fontSize: 10,
  fontWeight: 700,
  padding: '2px 7px',
  borderRadius: 999,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  whiteSpace: 'nowrap',
});

export const meterRow = style({
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 8,
  padding: '6px 8px',
  borderRadius: 7,
  background: cssVar('backgroundPrimaryColor'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
});

export const meterItem = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 3,
});

export const meterLabelRow = style({
  display: 'flex',
  justifyContent: 'space-between',
  fontSize: 10,
  fontWeight: 600,
  color: cssVar('textSecondaryColor'),
  fontVariantNumeric: 'tabular-nums',
});

export const meterTrack = style({
  height: 3.5,
  borderRadius: 999,
  background: cssVarV2('layer/background/hoverOverlay'),
  overflow: 'hidden',
});

export const chip = style({
  fontSize: 10.5,
  padding: '2px 7px',
  borderRadius: 5,
  background: cssVar('backgroundPrimaryColor'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  color: cssVar('textSecondaryColor'),
});

export const reasoningTimeline = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
  paddingLeft: 9,
  borderLeft: `2px solid ${cssVarV2.button.primary}`,
  fontSize: 11.5,
  lineHeight: 1.45,
  color: cssVar('textPrimaryColor'),
});

export const cardFooter = style({
  display: 'flex',
  gap: 5,
  flexWrap: 'wrap',
  paddingTop: 4,
  borderTop: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
});

export const primaryBtn = style({
  padding: '5px 11px',
  borderRadius: 7,
  border: 'none',
  background: cssVarV2('button/primary'),
  color: cssVarV2('button/pureWhiteText'),
  fontSize: 11.5,
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  whiteSpace: 'nowrap',
  selectors: {
    '&:disabled': {
      opacity: 0.55,
      cursor: 'not-allowed',
    },
  },
});

export const compactBtn = style({
  padding: '4px 8px',
  borderRadius: 6,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVar('backgroundPrimaryColor'),
  color: cssVar('textPrimaryColor'),
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  whiteSpace: 'nowrap',
  selectors: {
    '&:hover:not(:disabled)': {
      background: cssVarV2('layer/background/hoverOverlay'),
    },
    '&:disabled': {
      opacity: 0.5,
      cursor: 'not-allowed',
    },
  },
});

export const selectControl = style({
  flex: 1,
  minWidth: 140,
  padding: '5px 8px',
  borderRadius: 7,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVar('backgroundPrimaryColor'),
  color: cssVar('textPrimaryColor'),
  fontSize: 11.5,
  outline: 'none',
});

export const detailDrawer = style({
  width: 420,
  maxWidth: '46vw',
  background: cssVar('backgroundPrimaryColor'),
  borderLeft: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
  flexShrink: 0,
  selectors: {
    '&[data-compact="true"]': {
      position: 'absolute',
      inset: 0,
      width: '100%',
      maxWidth: '100%',
      borderLeft: 'none',
      zIndex: 5,
    },
  },
});

export const drawerScroll = style({
  flex: 1,
  overflowY: 'auto',
  padding: 14,
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
});

export const subCard = style({
  padding: 10,
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVar('backgroundSecondaryColor'),
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  fontSize: 12,
});

export const errorBanner = style({
  padding: '9px 12px',
  borderRadius: 8,
  background: 'rgba(239, 68, 68, 0.12)',
  border: '1px solid rgba(239, 68, 68, 0.35)',
  color: '#ef4444',
  fontSize: 12,
});

export const graphContainer = style({
  borderRadius: 10,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVar('backgroundSecondaryColor'),
  padding: 12,
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
});

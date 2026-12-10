import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';

export const pageRoot = style({
  display: 'flex',
  flexDirection: 'column',
  width: '100%',
  height: '100%',
  overflow: 'hidden',
  background: cssVarV2('layer/background/secondary'),
  color: cssVarV2('text/primary'),
  fontFamily: cssVar('fontSansFamily'),
});

export const headerBar = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  padding: '12px 18px',
  background: cssVarV2('layer/background/primary'),
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  flexWrap: 'wrap',
  flexShrink: 0,
  selectors: {
    '&[data-compact="true"]': {
      padding: '10px 12px',
      gap: 8,
    },
  },
});

export const headerLeft = style({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
});

export const titleHeading = style({
  fontSize: 16,
  fontWeight: 700,
  margin: 0,
});

export const modeBar = style({
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  padding: '8px 18px',
  background: cssVarV2('layer/background/primary'),
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  overflowX: 'auto',
  flexShrink: 0,
  selectors: {
    '&[data-compact="true"]': {
      padding: '6px 12px',
    },
  },
});

export const modeTab = style({
  padding: '6px 12px',
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/secondary'),
  color: cssVarV2('text/secondary'),
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  selectors: {
    '&[data-active="true"]': {
      background: cssVarV2('button/primary'),
      color: cssVarV2('button/pureWhiteText'),
      borderColor: cssVarV2('button/primary'),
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
  padding: 18,
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  selectors: {
    '&[data-compact="true"]': {
      padding: 12,
      gap: 10,
    },
  },
});

export const progressCard = style({
  padding: '10px 14px',
  borderRadius: 10,
  background: cssVarV2('layer/background/primary'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
});

export const progressTrack = style({
  width: '100%',
  height: 6,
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
  gridTemplateColumns: 'repeat(auto-fill, minmax(400px, 1fr))',
  gap: 14,
  selectors: {
    '&[data-compact="true"]': {
      gridTemplateColumns: '1fr',
      gap: 10,
    },
  },
});

export const insightCard = style({
  padding: 16,
  borderRadius: 12,
  background: cssVarV2('layer/background/primary'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  boxShadow: cssVar('shadow1'),
});

export const badgeRow = style({
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  flexWrap: 'wrap',
});

export const badge = style({
  fontSize: 10.5,
  fontWeight: 700,
  padding: '2px 8px',
  borderRadius: 999,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
});

export const chip = style({
  fontSize: 11,
  padding: '2px 8px',
  borderRadius: 6,
  background: cssVarV2('layer/background/secondary'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  color: cssVarV2('text/secondary'),
});

export const primaryBtn = style({
  padding: '7px 13px',
  borderRadius: 8,
  border: 'none',
  background: cssVarV2('button/primary'),
  color: cssVarV2('button/pureWhiteText'),
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  selectors: {
    '&:disabled': {
      opacity: 0.55,
      cursor: 'not-allowed',
    },
  },
});

export const compactBtn = style({
  padding: '4px 9px',
  borderRadius: 6,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/secondary'),
  color: cssVarV2('text/primary'),
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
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
  padding: '6px 10px',
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/primary'),
  color: cssVarV2('text/primary'),
  fontSize: 12,
});

export const detailDrawer = style({
  width: 430,
  maxWidth: '46vw',
  background: cssVarV2('layer/background/primary'),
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
  padding: 16,
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
});

export const subCard = style({
  padding: 10,
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/secondary'),
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  fontSize: 12,
});

export const errorBanner = style({
  padding: '10px 14px',
  borderRadius: 8,
  background: 'rgba(239, 68, 68, 0.12)',
  border: '1px solid rgba(239, 68, 68, 0.35)',
  color: '#ef4444',
  fontSize: 12.5,
});

export const graphContainer = style({
  borderRadius: 12,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/primary'),
  padding: 14,
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
});

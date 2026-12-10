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

export const topBar = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  padding: '10px 16px',
  background: cssVarV2('layer/background/primary'),
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  flexShrink: 0,
});

export const topBarLeft = style({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  minWidth: 0,
});

export const titleHeading = style({
  fontSize: 15,
  fontWeight: 700,
  color: cssVarV2('text/primary'),
  margin: 0,
});

export const subtitlePill = style({
  fontSize: 11,
  fontWeight: 600,
  padding: '2px 8px',
  borderRadius: 999,
  background: cssVarV2('layer/background/hoverOverlay'),
  color: cssVarV2('text/secondary'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
});

export const topBarActions = style({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  flexWrap: 'wrap',
});

export const threePanelShell = style({
  display: 'grid',
  gridTemplateColumns: '300px minmax(360px, 1fr) 365px',
  flex: 1,
  minHeight: 0,
  overflow: 'hidden',
  '@media': {
    '(max-width: 1180px)': {
      gridTemplateColumns: '270px minmax(300px, 1fr) 315px',
    },
  },
});

export const sidePanel = style({
  display: 'flex',
  flexDirection: 'column',
  background: cssVarV2('layer/background/primary'),
  overflow: 'hidden',
  minHeight: 0,
});

export const leftPanel = style([
  sidePanel,
  {
    borderRight: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  },
]);

export const rightPanel = style([
  sidePanel,
  {
    borderLeft: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  },
]);

export const centerPanel = style({
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  minHeight: 0,
  overflow: 'hidden',
  background: cssVarV2('layer/background/secondary'),
});

export const panelScroll = style({
  flex: 1,
  overflowY: 'auto',
  padding: 14,
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
});

export const panelSection = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
});

export const fieldLabel = style({
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: '0.03em',
  textTransform: 'uppercase',
  color: cssVarV2('text/secondary'),
});

export const modeToggle = style({
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 4,
  padding: 3,
  borderRadius: 8,
  background: cssVarV2('layer/background/secondary'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
});

export const modeBtn = style({
  padding: '6px 8px',
  borderRadius: 6,
  fontSize: 12,
  fontWeight: 600,
  border: 'none',
  cursor: 'pointer',
  background: 'transparent',
  color: cssVarV2('text/secondary'),
  selectors: {
    '&[data-active="true"]': {
      background: cssVarV2('layer/background/primary'),
      color: cssVarV2('text/primary'),
      boxShadow: cssVar('shadow1'),
    },
  },
});

export const inputControl = style({
  width: '100%',
  padding: '7px 10px',
  fontSize: 13,
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/primary'),
  color: cssVarV2('text/primary'),
  outline: 'none',
});

export const rawTextarea = style([
  inputControl,
  {
    minHeight: 210,
    resize: 'vertical',
    fontFamily: cssVar('fontMonoFamily'),
    fontSize: 12,
    lineHeight: 1.5,
  },
]);

export const primaryBtn = style({
  padding: '8px 12px',
  borderRadius: 8,
  border: 'none',
  cursor: 'pointer',
  fontSize: 12,
  fontWeight: 600,
  background: cssVarV2('button/primary'),
  color: cssVarV2('button/pureWhiteText'),
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  selectors: {
    '&:disabled': {
      opacity: 0.55,
      cursor: 'not-allowed',
    },
  },
});

export const secondaryBtn = style({
  padding: '6px 10px',
  borderRadius: 7,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/primary'),
  color: cssVarV2('text/primary'),
  cursor: 'pointer',
  fontSize: 12,
  fontWeight: 600,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 5,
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

export const compactBtn = style([
  secondaryBtn,
  {
    padding: '4px 8px',
    fontSize: 11,
    borderRadius: 6,
  },
]);

export const dangerBtn = style([
  compactBtn,
  {
    color: '#ef4444',
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
]);

export const tabBar = style({
  display: 'flex',
  alignItems: 'center',
  gap: 2,
  padding: '8px 10px 0',
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  overflowX: 'auto',
  flexShrink: 0,
});

export const tabBtn = style({
  padding: '6px 9px',
  fontSize: 12,
  fontWeight: 600,
  border: 'none',
  borderBottom: '2px solid transparent',
  background: 'transparent',
  color: cssVarV2('text/secondary'),
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  selectors: {
    '&[data-active="true"]': {
      color: cssVarV2('text/primary'),
      borderBottomColor: cssVarV2('button/primary'),
    },
  },
});

export const previewToolbar = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  padding: '8px 16px',
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/primary'),
  flexWrap: 'wrap',
  flexShrink: 0,
});

export const previewCanvas = style({
  flex: 1,
  overflowY: 'auto',
  padding: '22px 20px 40px',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 18,
});

export const paperSheet = style({
  width: '100%',
  maxWidth: 816,
  background: '#FFFFFF',
  color: '#171717',
  borderRadius: 4,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  boxShadow: '0 6px 24px rgba(0, 0, 0, 0.12)',
  boxSizing: 'border-box',
  position: 'relative',
});

export const blockContainer = style({
  position: 'relative',
  borderRadius: 4,
  padding: '2px 4px',
  transition: 'background 120ms ease',
  selectors: {
    '&:hover': {
      background: 'rgba(112, 64, 200, 0.04)',
    },
  },
});

export const card = style({
  padding: 10,
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/secondary'),
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
});

export const approvalBanner = style({
  padding: 10,
  borderRadius: 8,
  border: `1px solid ${cssVarV2('button/primary')}`,
  background: 'rgba(112, 64, 200, 0.08)',
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  fontSize: 12,
});

export const badge = style({
  fontSize: 10,
  fontWeight: 700,
  padding: '2px 6px',
  borderRadius: 999,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
});

export const compareGrid = style({
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 8,
});

export const compareBox = style({
  padding: 8,
  borderRadius: 6,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/primary'),
  fontSize: 11.5,
  lineHeight: 1.45,
  whiteSpace: 'pre-wrap',
});

export const errorBanner = style({
  padding: '8px 12px',
  borderRadius: 8,
  background: 'rgba(239, 68, 68, 0.12)',
  border: '1px solid rgba(239, 68, 68, 0.35)',
  color: '#ef4444',
  fontSize: 12,
  fontWeight: 500,
});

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
  width: '100%',
  height: '100%',
  padding: '0 4px',
  background: 'transparent',
  flexShrink: 0,
});

export const topBarLeft = style({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  minWidth: 0,
});

export const topBarDivider = style({
  width: 1,
  height: 14,
  background: cssVarV2('layer/insideBorder/border'),
  margin: '0 2px',
  flexShrink: 0,
});

export const titleHeading = style({
  fontSize: 13.5,
  fontWeight: 600,
  letterSpacing: '-0.01em',
  color: cssVarV2('text/primary'),
  margin: 0,
  whiteSpace: 'nowrap',
});

export const subtitlePill = style({
  fontSize: 11.5,
  fontWeight: 400,
  color: cssVarV2('text/secondary'),
  whiteSpace: 'nowrap',
});

export const topBarActions = style({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  minWidth: 0,
});

export const statusText = style({
  fontSize: 12,
  color: cssVarV2('text/secondary'),
  maxWidth: 420,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const iconToggleBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 28,
  height: 28,
  borderRadius: 6,
  border: 'none',
  outline: 'none',
  background: 'transparent',
  color: cssVarV2('text/secondary'),
  fontSize: 15,
  cursor: 'pointer',
  transition: 'background-color 0.14s ease, color 0.14s ease',
  selectors: {
    '&:hover': {
      background: cssVarV2('layer/background/hoverOverlay'),
      color: cssVarV2('text/primary'),
    },
    '&[data-active="true"]': {
      background: 'rgb(51, 118, 205)',
      color: '#FFFFFF',
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
});

export const threePanelShell = style({
  display: 'flex',
  flex: 1,
  minHeight: 0,
  overflow: 'hidden',
});

export const sidePanel = style({
  display: 'flex',
  flexDirection: 'column',
  background: cssVarV2('layer/background/primary'),
  overflow: 'hidden',
  minHeight: 0,
  flexShrink: 0,
});

export const leftPanel = style([
  sidePanel,
  {
    width: 300,
    borderRight: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
    '@media': {
      '(max-width: 1180px)': {
        width: 268,
      },
    },
  },
]);

export const rightPanel = style([
  sidePanel,
  {
    width: 356,
    borderLeft: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
    '@media': {
      '(max-width: 1180px)': {
        width: 310,
      },
    },
  },
]);

export const centerPanel = style({
  display: 'flex',
  flexDirection: 'column',
  flex: 1,
  minWidth: 0,
  minHeight: 0,
  overflow: 'hidden',
  background: cssVarV2('layer/background/secondary'),
});

export const panelScroll = style({
  flex: 1,
  overflowY: 'auto',
  padding: '16px 14px 24px',
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
});

export const panelSection = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
});

export const fieldLabel = style({
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  color: cssVarV2('text/secondary'),
});

export const modeToggle = style({
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 3,
  padding: 3,
  borderRadius: 8,
  background: cssVarV2('layer/background/secondary'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
});

export const modeBtn = style({
  padding: '6px 8px',
  borderRadius: 6,
  fontSize: 12,
  fontWeight: 500,
  border: 'none',
  outline: 'none',
  cursor: 'pointer',
  background: 'transparent',
  color: cssVarV2('text/secondary'),
  transition: 'background-color 0.14s ease, color 0.14s ease',
  selectors: {
    '&:hover': {
      color: cssVarV2('text/primary'),
    },
    '&[data-active="true"]': {
      background: 'rgb(51, 118, 205)',
      color: '#FFFFFF',
      fontWeight: 600,
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
});

export const inputControl = style({
  width: '100%',
  height: 34,
  padding: '0 10px',
  fontSize: 12.5,
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/secondary'),
  color: cssVarV2('text/primary'),
  outline: 'none',
  transition: 'border-color 0.14s ease, background-color 0.14s ease',
  selectors: {
    '&::placeholder': {
      color: cssVarV2('text/placeholder'),
    },
    '&:hover:not(:focus)': {
      borderColor: cssVarV2('text/disable'),
    },
    '&:focus': {
      borderColor: 'rgb(51, 118, 205)',
      background: cssVarV2('layer/background/primary'),
    },
  },
});

export const inputCard = style({
  display: 'flex',
  flexDirection: 'column',
  borderRadius: 9,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/secondary'),
  overflow: 'hidden',
  transition: 'border-color 0.14s ease, background-color 0.14s ease',
  selectors: {
    '&:focus-within': {
      borderColor: 'rgb(51, 118, 205)',
      background: cssVarV2('layer/background/primary'),
    },
  },
});

export const rawTextarea = style({
  width: '100%',
  minHeight: 230,
  padding: '10px 12px',
  border: 'none',
  background: 'transparent',
  color: cssVarV2('text/primary'),
  outline: 'none',
  resize: 'vertical',
  fontFamily: cssVar('fontMonoFamily'),
  fontSize: 12,
  lineHeight: 1.6,
  selectors: {
    '&::placeholder': {
      color: cssVarV2('text/placeholder'),
      fontFamily: cssVar('fontSansFamily'),
      lineHeight: 1.55,
    },
  },
});

export const composerFooter = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  padding: '6px 10px',
  borderTop: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  fontSize: 10.5,
  color: cssVarV2('text/secondary'),
  fontVariantNumeric: 'tabular-nums',
});

export const primaryBtn = style({
  padding: '7px 12px',
  borderRadius: 7,
  border: 'none',
  outline: 'none',
  cursor: 'pointer',
  fontSize: 12,
  fontWeight: 600,
  background: cssVarV2('text/primary'),
  color: cssVarV2('layer/background/primary'),
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  transition: 'opacity 0.14s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      opacity: 0.88,
    },
    '&:disabled': {
      opacity: 0.4,
      cursor: 'not-allowed',
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
});

export const secondaryBtn = style({
  padding: '6px 10px',
  borderRadius: 7,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  outline: 'none',
  background: cssVarV2('layer/background/primary'),
  color: cssVarV2('text/primary'),
  cursor: 'pointer',
  fontSize: 12,
  fontWeight: 500,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 5,
  transition: 'background-color 0.14s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      background: cssVarV2('layer/background/hoverOverlay'),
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

export const compactBtn = style([
  secondaryBtn,
  {
    padding: '4px 8px',
    fontSize: 11.5,
    borderRadius: 6,
  },
]);

export const dangerBtn = style([
  compactBtn,
  {
    color: cssVarV2('text/secondary'),
    borderColor: cssVarV2('layer/insideBorder/border'),
    selectors: {
      '&:hover:not(:disabled)': {
        color: cssVarV2('text/primary'),
        background: 'rgba(180, 83, 83, 0.12)',
      },
    },
  },
]);

export const tabBar = style({
  display: 'flex',
  alignItems: 'center',
  gap: 3,
  padding: '8px 10px',
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  flexShrink: 0,
  selectors: {
    '&::-webkit-scrollbar': {
      display: 'none',
    },
  },
});

export const tabBtn = style({
  padding: '5px 9px',
  fontSize: 12,
  fontWeight: 500,
  borderRadius: 6,
  border: 'none',
  outline: 'none',
  background: 'transparent',
  color: cssVarV2('text/secondary'),
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'background-color 0.14s ease, color 0.14s ease',
  selectors: {
    '&:hover': {
      color: cssVarV2('text/primary'),
      background: cssVarV2('layer/background/hoverOverlay'),
    },
    '&[data-active="true"]': {
      color: '#FFFFFF',
      fontWeight: 600,
      background: 'rgb(51, 118, 205)',
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
});

export const previewToolbar = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  height: 44,
  minHeight: 44,
  padding: '0 14px',
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/primary'),
  flexWrap: 'wrap',
  flexShrink: 0,
});

export const previewCanvas = style({
  flex: 1,
  overflowY: 'auto',
  padding: '24px 24px 48px',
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
  borderRadius: 3,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  boxShadow: '0 8px 30px rgba(0, 0, 0, 0.14)',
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
      background: 'rgba(113, 113, 122, 0.06)',
    },
  },
});

export const card = style({
  padding: '11px 12px',
  borderRadius: 9,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/secondary'),
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
});

export const approvalBanner = style({
  padding: '10px 12px',
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  borderLeft: `2px solid ${cssVarV2('text/primary')}`,
  background: cssVarV2('layer/background/hoverOverlay'),
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  fontSize: 12,
});

export const badge = style({
  fontSize: 10.5,
  fontWeight: 600,
  padding: '2px 7px',
  borderRadius: 999,
  background: cssVarV2('layer/background/hoverOverlay'),
  color: cssVarV2('text/secondary'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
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
  background: cssVarV2('layer/background/secondary'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  borderLeft: '2px solid #991b1b',
  color: cssVarV2('text/primary'),
  fontSize: 12,
  fontWeight: 500,
});

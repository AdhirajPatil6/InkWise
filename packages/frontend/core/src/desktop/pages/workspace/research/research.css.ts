import { style } from '@vanilla-extract/css';

export const RESEARCH_THEME = {
  bgApp: '#F3F3F6',
  bgSidebar: '#F5F5F7',
  bgSurface: '#FFFFFF',
  textPrimary: '#171717',
  textSecondary: '#777782',
  border: '#E5E5EA',
  accentPrimary: '#7040C8',
  accentSecondary: '#8B5CF6',
  accentLightBg: '#F0EAFE',
  hoverBg: '#F4F0FC',
  success: '#22A06B',
  warning: '#E5A03C',
} as const;

export const pageContainer = style({
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
  width: '100%',
  overflow: 'hidden',
  background: RESEARCH_THEME.bgApp,
  color: RESEARCH_THEME.textPrimary,
  fontFamily:
    'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
});

export const scrollBody = style({
  flex: 1,
  overflowY: 'auto',
  padding: '24px 32px 48px',
});

export const contentMax = style({
  maxWidth: 1280,
  margin: '0 auto',
  display: 'flex',
  flexDirection: 'column',
  gap: 20,
});

export const headerBar = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  width: '100%',
});

export const headerTitleGroup = style({
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  fontSize: 15,
  fontWeight: 600,
  color: RESEARCH_THEME.textPrimary,
});

export const heroCard = style({
  background: RESEARCH_THEME.bgSurface,
  border: `1px solid ${RESEARCH_THEME.border}`,
  borderRadius: 12,
  padding: '20px 24px',
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  boxShadow: '0 1px 3px rgba(23, 23, 23, 0.04)',
});

export const heroTitle = style({
  margin: 0,
  fontSize: 21,
  fontWeight: 700,
  color: RESEARCH_THEME.textPrimary,
  letterSpacing: '-0.02em',
});

export const heroSubtitle = style({
  margin: 0,
  fontSize: 13.5,
  lineHeight: '20px',
  color: RESEARCH_THEME.textSecondary,
});

export const quickActionsRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: 8,
  alignItems: 'center',
});

export const metricsGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
  gap: 12,
});

export const metricCard = style({
  background: RESEARCH_THEME.bgSurface,
  border: `1px solid ${RESEARCH_THEME.border}`,
  borderRadius: 10,
  padding: '14px 16px',
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
});

export const metricLabel = style({
  fontSize: 11,
  fontWeight: 600,
  color: RESEARCH_THEME.textSecondary,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
});

export const metricValue = style({
  fontSize: 24,
  fontWeight: 700,
  color: RESEARCH_THEME.textPrimary,
});

export const metricHint = style({
  fontSize: 12,
  color: RESEARCH_THEME.textSecondary,
});

export const twoColumnGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
  gap: 16,
});

export const panelCard = style({
  background: RESEARCH_THEME.bgSurface,
  border: `1px solid ${RESEARCH_THEME.border}`,
  borderRadius: 10,
  padding: '16px 18px',
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
  boxShadow: '0 1px 2px rgba(23, 23, 23, 0.03)',
});

export const panelHeader = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 10,
});

export const panelTitle = style({
  margin: 0,
  fontSize: 14,
  fontWeight: 600,
  color: RESEARCH_THEME.textPrimary,
});

export const listStack = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
});

export const listRow = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  padding: '10px 12px',
  borderRadius: 8,
  background: RESEARCH_THEME.bgSurface,
  border: `1px solid ${RESEARCH_THEME.border}`,
  transition: 'border-color 0.15s ease, background-color 0.15s ease',
  selectors: {
    '&:hover': {
      borderColor: RESEARCH_THEME.accentSecondary,
      background: RESEARCH_THEME.hoverBg,
    },
  },
});

export const rowMain = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 3,
  minWidth: 0,
  flex: 1,
});

export const rowTitle = style({
  fontSize: 13.5,
  fontWeight: 600,
  color: RESEARCH_THEME.textPrimary,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const rowMeta = style({
  fontSize: 12,
  color: RESEARCH_THEME.textSecondary,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const badge = style({
  display: 'inline-flex',
  alignItems: 'center',
  padding: '2px 8px',
  borderRadius: 999,
  fontSize: 11,
  fontWeight: 600,
  background: RESEARCH_THEME.bgSidebar,
  border: `1px solid ${RESEARCH_THEME.border}`,
  color: RESEARCH_THEME.textSecondary,
  whiteSpace: 'nowrap',
});

export const badgePrimary = style([
  badge,
  {
    background: RESEARCH_THEME.accentLightBg,
    borderColor: 'rgba(112, 64, 200, 0.22)',
    color: RESEARCH_THEME.accentPrimary,
  },
]);

export const badgeSuccess = style([
  badge,
  {
    background: 'rgba(34, 160, 107, 0.12)',
    borderColor: 'rgba(34, 160, 107, 0.25)',
    color: '#177A50',
  },
]);

export const badgeWarning = style([
  badge,
  {
    background: 'rgba(229, 160, 60, 0.15)',
    borderColor: 'rgba(229, 160, 60, 0.3)',
    color: '#9A6211',
  },
]);

export const filterToolbar = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: 8,
  alignItems: 'center',
  padding: '10px 14px',
  borderRadius: 10,
  background: RESEARCH_THEME.bgSurface,
  border: `1px solid ${RESEARCH_THEME.border}`,
});

export const inputControl = style({
  padding: '7px 10px',
  borderRadius: 8,
  border: `1px solid ${RESEARCH_THEME.border}`,
  background: RESEARCH_THEME.bgSurface,
  color: RESEARCH_THEME.textPrimary,
  fontSize: 13,
  outline: 'none',
  transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
  selectors: {
    '&:focus': {
      borderColor: RESEARCH_THEME.accentPrimary,
      boxShadow: '0 0 0 2px rgba(112, 64, 200, 0.14)',
    },
  },
});

export const textareaControl = style([
  inputControl,
  {
    resize: 'vertical',
    minHeight: 78,
    fontFamily: 'inherit',
  },
]);

export const primaryBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  padding: '7px 13px',
  borderRadius: 8,
  border: 'none',
  background: RESEARCH_THEME.accentPrimary,
  color: '#FFFFFF',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  transition: 'background-color 0.15s ease, transform 0.1s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      background: '#5E33AE',
    },
    '&:disabled': {
      opacity: 0.55,
      cursor: 'not-allowed',
    },
  },
});

export const secondaryBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  padding: '6px 12px',
  borderRadius: 8,
  border: `1px solid ${RESEARCH_THEME.border}`,
  background: RESEARCH_THEME.bgSurface,
  color: RESEARCH_THEME.textPrimary,
  fontSize: 13,
  fontWeight: 500,
  cursor: 'pointer',
  transition: 'background-color 0.15s ease, border-color 0.15s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      background: RESEARCH_THEME.hoverBg,
      borderColor: 'rgba(112, 64, 200, 0.35)',
    },
    '&:disabled': {
      opacity: 0.55,
      cursor: 'not-allowed',
    },
  },
});

export const dangerBtn = style([
  secondaryBtn,
  {
    color: '#DC2626',
    selectors: {
      '&:hover:not(:disabled)': {
        background: '#FEF2F2',
        borderColor: '#FCA5A5',
      },
    },
  },
]);

export const modalBackdrop = style({
  position: 'fixed',
  inset: 0,
  background: 'rgba(23, 23, 23, 0.38)',
  backdropFilter: 'blur(2px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
  padding: 20,
});

export const modalCard = style({
  width: '100%',
  maxWidth: 560,
  maxHeight: '88vh',
  overflowY: 'auto',
  borderRadius: 12,
  padding: 22,
  background: RESEARCH_THEME.bgSurface,
  border: `1px solid ${RESEARCH_THEME.border}`,
  boxShadow: '0 20px 48px rgba(23, 23, 23, 0.18)',
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
});

export const formField = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
  fontSize: 12.5,
  fontWeight: 500,
  color: RESEARCH_THEME.textPrimary,
});

export const emptyBox = style({
  padding: '28px 20px',
  borderRadius: 10,
  border: `1px dashed ${RESEARCH_THEME.border}`,
  background: RESEARCH_THEME.bgSurface,
  textAlign: 'center',
  color: RESEARCH_THEME.textSecondary,
  fontSize: 13,
});

import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';

// ---------------------------------------------------------------------------
// Word-style Research Ribbon (Page Mode Top Bar)
// ---------------------------------------------------------------------------

export const ribbonContainer = style({
  width: '100%',
  display: 'flex',
  flexDirection: 'column',
  backgroundColor: cssVar('backgroundPrimaryColor'),
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  color: cssVar('textPrimaryColor'),
  userSelect: 'none',
  flexShrink: 0,
  zIndex: 10,
});

export const ribbonTabRow = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  rowGap: 6,
  columnGap: 10,
  padding: '6px 14px',
  minHeight: 38,
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  backgroundColor: cssVar('backgroundPrimaryColor'),
});

export const ribbonTabList = style({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 3,
});

export const ribbonTab = style({
  position: 'relative',
  padding: '4px 9px',
  border: 'none',
  outline: 'none',
  background: 'transparent',
  color: cssVar('textSecondaryColor'),
  fontSize: 12,
  fontWeight: 500,
  borderRadius: 7,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'color 0.14s ease, background-color 0.14s ease',
  selectors: {
    '&:hover': {
      color: cssVar('textPrimaryColor'),
      backgroundColor: cssVarV2.layer.background.hoverOverlay,
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
});

export const ribbonTabActive = style({
  color: cssVar('textPrimaryColor'),
  fontWeight: 600,
  backgroundColor: 'rgba(99, 102, 241, 0.16)',
  outline: 'none',
});

export const ribbonRightControls = style({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 6,
  marginLeft: 'auto',
  flexShrink: 0,
});

export const ribbonQuickBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  height: 27,
  padding: '0 10px',
  borderRadius: 7,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  outline: 'none',
  backgroundColor: cssVar('backgroundSecondaryColor'),
  color: cssVar('textPrimaryColor'),
  fontSize: 12,
  fontWeight: 500,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'background-color 0.14s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      backgroundColor: cssVarV2.layer.background.hoverOverlay,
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

export const ribbonPrimaryQuickBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  height: 27,
  padding: '0 12px',
  borderRadius: 7,
  border: 'none',
  outline: 'none',
  background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
  color: '#FFFFFF',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  boxShadow: '0 1px 6px rgba(79, 70, 229, 0.28)',
  transition: 'opacity 0.14s ease',
  selectors: {
    '&:hover': {
      opacity: 0.92,
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
});

export const ribbonCollapseBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 26,
  height: 26,
  borderRadius: 7,
  border: 'none',
  outline: 'none',
  background: 'transparent',
  color: cssVar('textSecondaryColor'),
  cursor: 'pointer',
  selectors: {
    '&:hover': {
      color: cssVar('textPrimaryColor'),
      backgroundColor: cssVarV2.layer.background.hoverOverlay,
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
});

export const ribbonCommandBar = style({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  rowGap: 6,
  columnGap: 6,
  padding: '6px 14px',
  minHeight: 44,
  backgroundColor: cssVar('backgroundSecondaryColor'),
});

export const ribbonGroup = style({
  display: 'inline-flex',
  flexDirection: 'row',
  alignItems: 'center',
  gap: 2,
  padding: '3px 4px',
  borderRadius: 9,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  backgroundColor: cssVar('backgroundPrimaryColor'),
  boxShadow: '0 1px 2px rgba(0, 0, 0, 0.06)',
  flexShrink: 0,
});

export const ribbonIntelligenceGroup = style({
  display: 'inline-flex',
  flexDirection: 'row',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 3,
  padding: '3px 4px',
  borderRadius: 9,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  backgroundColor: cssVar('backgroundPrimaryColor'),
  boxShadow: '0 1px 2px rgba(0, 0, 0, 0.06)',
  marginLeft: 'auto',
  flexShrink: 0,
});

export const ribbonGroupBody = style({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 2,
  minHeight: 28,
});

export const ribbonGroupColumn = style({
  display: 'flex',
  flexDirection: 'row',
  alignItems: 'center',
  gap: 2,
});

export const ribbonRow = style({
  display: 'flex',
  alignItems: 'center',
  gap: 2,
});

export const ribbonGroupLabel = style({
  display: 'none',
});

export const ribbonToolBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 4,
  height: 28,
  minWidth: 26,
  padding: '0 7px',
  borderRadius: 6,
  border: 'none',
  outline: 'none',
  background: 'transparent',
  color: cssVar('textPrimaryColor'),
  fontSize: 12,
  fontWeight: 500,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'background-color 0.14s ease, color 0.14s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      backgroundColor: cssVarV2.layer.background.hoverOverlay,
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

export const ribbonToolBtnActive = style({
  backgroundColor: 'rgba(99, 102, 241, 0.18)',
  color: cssVar('textPrimaryColor'),
  fontWeight: 600,
  outline: 'none',
});

export const ribbonAiPill = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 5,
  height: 28,
  padding: '0 9px',
  borderRadius: 6,
  border: 'none',
  outline: 'none',
  background: 'rgba(99, 102, 241, 0.14)',
  color: cssVar('textPrimaryColor'),
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'background-color 0.14s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      background: 'rgba(99, 102, 241, 0.22)',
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

export const ribbonCoachPill = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 5,
  height: 28,
  padding: '0 9px',
  borderRadius: 6,
  border: 'none',
  outline: 'none',
  background: 'rgba(16, 185, 129, 0.13)',
  color: cssVar('textPrimaryColor'),
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'background-color 0.14s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      background: 'rgba(16, 185, 129, 0.22)',
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
});

export const ribbonTallBtn = style({
  display: 'inline-flex',
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 5,
  height: 28,
  padding: '0 9px',
  borderRadius: 6,
  border: 'none',
  outline: 'none',
  background: 'transparent',
  color: cssVar('textPrimaryColor'),
  fontSize: 12,
  fontWeight: 500,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'background-color 0.14s ease, color 0.14s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      backgroundColor: cssVarV2.layer.background.hoverOverlay,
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

export const ribbonSelect = style({
  height: 28,
  padding: '0 6px',
  borderRadius: 6,
  border: 'none',
  outline: 'none',
  backgroundColor: 'transparent',
  color: cssVar('textPrimaryColor'),
  fontSize: 12,
  fontWeight: 500,
  cursor: 'pointer',
  textOverflow: 'ellipsis',
  selectors: {
    '&:hover': {
      backgroundColor: cssVarV2.layer.background.hoverOverlay,
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
      backgroundColor: cssVarV2.layer.background.hoverOverlay,
    },
  },
});

export const styleGallery = style({
  display: 'flex',
  alignItems: 'center',
  gap: 2,
});

export const styleTile = style({
  display: 'inline-flex',
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  height: 28,
  padding: '0 8px',
  borderRadius: 6,
  border: 'none',
  outline: 'none',
  backgroundColor: 'transparent',
  color: cssVar('textSecondaryColor'),
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'background-color 0.12s ease, color 0.12s ease',
  selectors: {
    '&:hover': {
      backgroundColor: cssVarV2.layer.background.hoverOverlay,
      color: cssVar('textPrimaryColor'),
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
});

export const styleTileActive = style({
  backgroundColor: 'rgba(99, 102, 241, 0.18)',
  color: cssVar('textPrimaryColor'),
  outline: 'none',
});

export const styleTilePreviewNormal = style({
  fontSize: 12,
  fontWeight: 500,
  lineHeight: 1,
  color: 'inherit',
});

export const styleTilePreviewH1 = style({
  fontSize: 12.5,
  fontWeight: 700,
  lineHeight: 1,
  color: 'inherit',
});

export const styleTilePreviewH2 = style({
  fontSize: 12,
  fontWeight: 600,
  lineHeight: 1,
  color: 'inherit',
});

export const styleTilePreviewTitle = style({
  fontSize: 13,
  fontWeight: 700,
  lineHeight: 1,
  color: 'inherit',
});

export const styleTilePreviewSub = style({
  fontSize: 11.5,
  fontStyle: 'italic',
  fontWeight: 500,
  lineHeight: 1,
  color: 'inherit',
});

export const styleTileLabel = style({
  display: 'none',
});

export const ribbonStatusChip = style({
  fontSize: 11,
  fontWeight: 500,
  color: '#818cf8',
  backgroundColor: 'rgba(99, 102, 241, 0.12)',
  border: '1px solid rgba(99, 102, 241, 0.25)',
  padding: '3px 9px',
  borderRadius: 999,
  maxWidth: 220,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

// ---------------------------------------------------------------------------
// Page Mode Research Sidebar (Theme-Native Right Panel)
// ---------------------------------------------------------------------------

export const sidebarRoot = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
  padding: '12px 14px 28px',
  height: '100%',
  overflowY: 'auto',
  color: cssVar('textPrimaryColor'),
  fontSize: 13,
});

export const sidebarHeader = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
});

export const sidebarHeaderTitle = style({
  display: 'flex',
  alignItems: 'center',
  gap: 7,
  fontWeight: 600,
  fontSize: 13.5,
  color: cssVar('textPrimaryColor'),
});

export const toolTabRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: 5,
});

export const toolTabBtn = style({
  padding: '5px 10px',
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  backgroundColor: 'transparent',
  color: cssVar('textSecondaryColor'),
  fontSize: 12,
  fontWeight: 500,
  cursor: 'pointer',
  transition: 'all 0.12s ease',
  selectors: {
    '&:hover': {
      color: cssVar('textPrimaryColor'),
      backgroundColor: cssVarV2.layer.background.hoverOverlay,
    },
  },
});

export const toolTabBtnActive = style({
  backgroundColor: cssVarV2.button.templateLabelBackground,
  borderColor: cssVarV2.button.primary,
  color: cssVarV2.button.primary,
  fontWeight: 600,
});

export const cardBox = style({
  padding: 11,
  borderRadius: 10,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  backgroundColor: cssVar('backgroundSecondaryColor'),
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
});

export const layoutToggleRow = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  padding: '9px 11px',
  borderRadius: 9,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  backgroundColor: cssVar('backgroundSecondaryColor'),
});

export const sectionLabel = style({
  fontSize: 12,
  fontWeight: 600,
  color: cssVar('textPrimaryColor'),
  marginTop: 2,
});

export const mutedText = style({
  fontSize: 12,
  lineHeight: 1.45,
  color: cssVar('textSecondaryColor'),
});

export const formField = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
  fontSize: 12,
  fontWeight: 600,
  color: cssVar('textSecondaryColor'),
});

export const inputControl = style({
  width: '100%',
  boxSizing: 'border-box',
  height: 34,
  padding: '0 10px',
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  backgroundColor: cssVarV2('layer/background/primary'),
  color: cssVar('textPrimaryColor'),
  fontSize: 12.5,
  outline: 'none',
  selectors: {
    '&:focus': {
      borderColor: cssVarV2.button.primary,
    },
  },
});

export const textareaControl = style({
  width: '100%',
  boxSizing: 'border-box',
  minHeight: 62,
  padding: '8px 10px',
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  backgroundColor: cssVarV2('layer/background/primary'),
  color: cssVar('textPrimaryColor'),
  fontSize: 12.5,
  outline: 'none',
  resize: 'vertical',
  fontFamily: 'inherit',
  selectors: {
    '&:focus': {
      borderColor: cssVarV2.button.primary,
    },
  },
});

export const primaryBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  padding: '7px 12px',
  borderRadius: 8,
  border: 'none',
  backgroundColor: cssVarV2.button.primary,
  color: cssVarV2('text/pureWhite'),
  fontSize: 12.5,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  selectors: {
    '&:hover:not(:disabled)': {
      opacity: 0.9,
    },
    '&:disabled': {
      opacity: 0.5,
      cursor: 'not-allowed',
    },
  },
});

export const secondaryBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  padding: '7px 11px',
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  backgroundColor: cssVarV2('layer/background/primary'),
  color: cssVar('textPrimaryColor'),
  fontSize: 12.5,
  fontWeight: 500,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  selectors: {
    '&:hover:not(:disabled)': {
      backgroundColor: cssVarV2.layer.background.hoverOverlay,
    },
    '&:disabled': {
      opacity: 0.5,
      cursor: 'not-allowed',
    },
  },
});

export const btnGrid2 = style({
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 6,
});

export const badgeSuccess = style({
  padding: '7px 10px',
  borderRadius: 8,
  border: '1px solid rgba(16, 185, 129, 0.35)',
  backgroundColor: 'rgba(16, 185, 129, 0.14)',
  color: cssVar('textPrimaryColor'),
  fontSize: 12,
  lineHeight: 1.4,
});

export const badgeWarning = style({
  padding: '7px 10px',
  borderRadius: 8,
  border: '1px solid rgba(245, 158, 11, 0.38)',
  backgroundColor: 'rgba(245, 158, 11, 0.14)',
  color: cssVar('textPrimaryColor'),
  fontSize: 12,
  lineHeight: 1.4,
});

export const aiRevisionBox = style({
  padding: 10,
  borderRadius: 9,
  border: `1px solid ${cssVarV2.button.primary}`,
  backgroundColor: cssVar('backgroundSecondaryColor'),
  display: 'flex',
  flexDirection: 'column',
  gap: 7,
  marginTop: 4,
});

export const itemRowCard = style({
  padding: '8px 10px',
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  backgroundColor: cssVar('backgroundSecondaryColor'),
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
});

export const canvasBox = style({
  height: 360,
  borderRadius: 9,
  overflow: 'hidden',
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  position: 'relative',
});

export const ribbonPopoverWrap = style({
  position: 'relative',
  display: 'inline-flex',
});

export const ribbonPopoverPanel = style({
  position: 'fixed',
  top: 122,
  left: '50%',
  transform: 'translateX(-50%)',
  width: 340,
  maxWidth: 'calc(100vw - 32px)',
  maxHeight: 420,
  overflowY: 'auto',
  padding: 12,
  borderRadius: 12,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  backgroundColor: cssVarV2('layer/background/primary'),
  boxShadow: '0 14px 36px rgba(0, 0, 0, 0.28)',
  zIndex: 50,
});

export const edgelessList = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  maxHeight: 160,
  overflowY: 'auto',
});

export const edgelessListItem = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  width: '100%',
  padding: '6px 9px',
  borderRadius: 7,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  backgroundColor: cssVarV2('layer/background/primary'),
  color: cssVar('textPrimaryColor'),
  fontSize: 12,
  fontWeight: 500,
  textAlign: 'left',
  cursor: 'pointer',
  selectors: {
    '&:hover': {
      backgroundColor: cssVarV2.layer.background.hoverOverlay,
      borderColor: cssVarV2.button.primary,
    },
  },
});

// ---------------------------------------------------------------------------
// AI Devil's Advocate Drawer
// ---------------------------------------------------------------------------

export const daDrawer = style({
  position: 'fixed',
  top: 52,
  right: 12,
  bottom: 12,
  width: 400,
  maxWidth: 'calc(100vw - 24px)',
  display: 'flex',
  flexDirection: 'column',
  borderRadius: 12,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  backgroundColor: cssVarV2('layer/background/primary'),
  color: cssVar('textPrimaryColor'),
  boxShadow: '0 16px 42px rgba(0, 0, 0, 0.28)',
  zIndex: 45,
  overflow: 'hidden',
});

export const daHeader = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  padding: '12px 14px',
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  backgroundColor: cssVar('backgroundSecondaryColor'),
});

export const daBody = style({
  flex: 1,
  overflowY: 'auto',
  padding: '12px 14px 20px',
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
});

export const daQuoteCard = style({
  padding: '9px 11px',
  borderRadius: 8,
  borderLeft: `3px solid ${cssVarV2.button.primary}`,
  backgroundColor: cssVar('backgroundSecondaryColor'),
  fontSize: 12.5,
  lineHeight: 1.5,
  color: cssVar('textPrimaryColor'),
  maxHeight: 120,
  overflowY: 'auto',
});

export const daSectionCard = style({
  borderRadius: 9,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  backgroundColor: cssVar('backgroundSecondaryColor'),
  padding: '9px 11px',
  display: 'flex',
  flexDirection: 'column',
  gap: 7,
});

export const daSectionHeader = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  width: '100%',
  border: 'none',
  background: 'transparent',
  color: cssVar('textPrimaryColor'),
  padding: 0,
  fontSize: 12.5,
  fontWeight: 600,
  cursor: 'pointer',
  textAlign: 'left',
});

export const daItemCard = style({
  padding: '8px 9px',
  borderRadius: 7,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  backgroundColor: cssVarV2('layer/background/primary'),
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  fontSize: 12.5,
  lineHeight: 1.45,
});

export const daChipRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: 4,
});

export const daKeywordChip = style({
  fontSize: 11,
  padding: '2px 7px',
  borderRadius: 999,
  backgroundColor: cssVarV2.layer.background.hoverOverlay,
  color: cssVar('textSecondaryColor'),
});

export const daSkeletonLine = style({
  height: 12,
  borderRadius: 6,
  backgroundColor: cssVarV2.layer.background.hoverOverlay,
  opacity: 0.7,
});

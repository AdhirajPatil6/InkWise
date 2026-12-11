import { cssVar, lightCssVariables } from '@toeverything/theme';
import { cssVarV2, lightCssVariablesV2 } from '@toeverything/theme/v2';
import { globalStyle, style } from '@vanilla-extract/css';

import { RESEARCH_THEME } from '../research.css';

export const studioShell = style({
  display: 'flex',
  flexDirection: 'column',
  width: '100%',
  height: '100%',
  overflow: 'hidden',
  background: cssVar('backgroundPrimaryColor'),
  color: cssVar('textPrimaryColor'),
  fontFamily:
    'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
});

// ================= Top Toolbar (Modern Single-Line Chrome) =================

export const topToolbar = style({
  height: 46,
  minHeight: 46,
  display: 'grid',
  gridTemplateColumns:
    'minmax(220px, 1fr) minmax(240px, 360px) minmax(260px, 1fr)',
  alignItems: 'center',
  gap: 12,
  padding: '0 12px',
  background: cssVar('backgroundPrimaryColor'),
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  zIndex: 20,
});

export const toolbarLeft = style({
  display: 'flex',
  alignItems: 'center',
  gap: 4,
  minWidth: 0,
  position: 'relative',
});

export const toolbarCenter = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  position: 'relative',
  width: '100%',
});

export const toolbarRight = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: 6,
  position: 'relative',
});

export const toolbarDivider = style({
  width: 1,
  height: 14,
  background: cssVarV2('layer/insideBorder/border'),
  margin: '0 3px',
  flexShrink: 0,
});

export const breadcrumbSlash = style({
  color: cssVar('textSecondaryColor'),
  opacity: 0.5,
  fontSize: 12,
  padding: '0 1px',
  flexShrink: 0,
});

export const breadcrumbLinkBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  height: 26,
  padding: '0 6px',
  borderRadius: 6,
  border: 'none',
  outline: 'none',
  background: 'transparent',
  color: cssVar('textSecondaryColor'),
  fontSize: 12.5,
  fontWeight: 500,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'background-color 0.14s ease, color 0.14s ease',
  selectors: {
    '&:hover': {
      background: cssVar('hoverColor'),
      color: cssVar('textPrimaryColor'),
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
});

export const commandSearchBtn = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  width: '100%',
  height: 29,
  padding: '0 12px',
  borderRadius: 7,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  outline: 'none',
  background: cssVar('backgroundSecondaryColor'),
  color: cssVar('textSecondaryColor'),
  fontSize: 12,
  fontWeight: 500,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'background-color 0.14s ease, color 0.14s ease',
  selectors: {
    '&:hover': {
      background: cssVar('hoverColor'),
      color: cssVar('textPrimaryColor'),
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
});

export const toolbarPillBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  height: 27,
  padding: '0 10px',
  borderRadius: 7,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  outline: 'none',
  background: 'transparent',
  color: cssVar('textPrimaryColor'),
  fontSize: 12,
  fontWeight: 500,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'background-color 0.14s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      background: cssVar('hoverColor'),
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
  },
});

export const sharePrimaryBtn = style({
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
    '&:hover:not(:disabled)': {
      opacity: 0.92,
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

export const iconBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 26,
  height: 26,
  borderRadius: 6,
  border: 'none',
  outline: 'none',
  background: 'transparent',
  color: cssVar('textSecondaryColor'),
  fontSize: 15,
  cursor: 'pointer',
  transition: 'background-color 0.15s ease, color 0.15s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      background: cssVar('hoverColor'),
      color: cssVar('textPrimaryColor'),
    },
    '&:disabled': {
      opacity: 0.38,
      cursor: 'not-allowed',
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
    '&[data-active="true"]': {
      background: cssVar('hoverColor'),
      color: cssVar('textPrimaryColor'),
    },
  },
});

export const compactBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  height: 30,
  padding: '0 10px',
  borderRadius: 7,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  outline: 'none',
  background: cssVar('backgroundSecondaryColor'),
  color: cssVar('textPrimaryColor'),
  fontSize: 12.5,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'background-color 0.15s ease, border-color 0.15s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      background: cssVar('hoverColor'),
    },
    '&:disabled': {
      opacity: 0.45,
      cursor: 'not-allowed',
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
    '&[data-active="true"]': {
      background: cssVar('primaryColor'),
      color: '#FFFFFF',
      borderColor: 'transparent',
    },
  },
});

export const primaryActionBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  height: 30,
  padding: '0 12px',
  borderRadius: 7,
  border: 'none',
  background: cssVar('primaryColor'),
  color: '#FFFFFF',
  fontSize: 12.5,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'opacity 0.15s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      opacity: 0.9,
    },
    '&:disabled': {
      opacity: 0.55,
      cursor: 'not-allowed',
    },
  },
});

export const modeTab = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  height: 28,
  padding: '0 11px',
  borderRadius: 6,
  border: 'none',
  background: 'transparent',
  color: cssVar('textSecondaryColor'),
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  transition: 'all 0.15s ease',
  selectors: {
    '&:hover': {
      color: cssVar('textPrimaryColor'),
      background: cssVar('hoverColor'),
    },
    '&[data-active="true"]': {
      background: cssVar('primaryColor'),
      color: '#FFFFFF',
      fontWeight: 600,
    },
  },
});

export const docIdentityBlock = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
  minWidth: 0,
});

export const docTitleRow = style({
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  minWidth: 0,
});

export const docTitleInput = style({
  border: '1px solid transparent',
  background: 'transparent',
  color: cssVar('textPrimaryColor'),
  fontSize: 13.5,
  fontWeight: 600,
  padding: '2px 6px',
  borderRadius: 6,
  minWidth: 120,
  maxWidth: 260,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  outline: 'none',
  selectors: {
    '&:hover': {
      background: cssVar('hoverColor'),
    },
    '&:focus': {
      background: cssVar('backgroundSecondaryColor'),
      borderColor: cssVar('primaryColor'),
    },
  },
});

export const savedPill = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  fontSize: 11,
  fontWeight: 500,
  color: cssVar('textSecondaryColor'),
  whiteSpace: 'nowrap',
});

export const savedDot = style({
  width: 6,
  height: 6,
  borderRadius: 999,
  background: RESEARCH_THEME.success,
});

export const breadcrumbText = style({
  fontSize: 11,
  color: cssVar('textSecondaryColor'),
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  paddingLeft: 6,
});

export const dropdownMenu = style({
  position: 'absolute',
  top: 'calc(100% + 6px)',
  right: 0,
  minWidth: 210,
  padding: 6,
  borderRadius: 10,
  background: cssVar('backgroundOverlayPanelColor'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  boxShadow: cssVar('menuShadow'),
  zIndex: 100,
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
});

export const dropdownItem = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  width: '100%',
  padding: '7px 10px',
  borderRadius: 7,
  border: 'none',
  background: 'transparent',
  color: cssVar('textPrimaryColor'),
  fontSize: 12.5,
  fontWeight: 500,
  textAlign: 'left',
  cursor: 'pointer',
  selectors: {
    '&:hover': {
      background: cssVar('hoverColor'),
      color: cssVar('primaryColor'),
    },
  },
});

// ================= Main 3-Column Body =================

export const workspaceBody = style({
  flex: 1,
  display: 'flex',
  minHeight: 0,
  overflow: 'hidden',
  background: cssVar('backgroundPrimaryColor'),
});

export const leftSidebar = style({
  display: 'flex',
  flexDirection: 'column',
  background: cssVar('backgroundSecondaryColor'),
  borderRight: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  flexShrink: 0,
  overflow: 'hidden',
  userSelect: 'none',
});

export const rightSidebar = style({
  display: 'flex',
  flexDirection: 'column',
  background: cssVar('backgroundSecondaryColor'),
  borderLeft: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  flexShrink: 0,
  overflow: 'hidden',
});

export const resizeDivider = style({
  width: 4,
  cursor: 'col-resize',
  flexShrink: 0,
  background: 'transparent',
  transition: 'background-color 0.15s ease',
  selectors: {
    '&:hover': {
      background: cssVar('primaryColor'),
    },
  },
});

export const sidebarHeader = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '10px 12px',
  background: cssVar('backgroundPrimaryColor'),
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
});

export const sidebarTitle = style({
  fontSize: 12.5,
  fontWeight: 700,
  letterSpacing: '0.03em',
  textTransform: 'uppercase',
  color: cssVar('textPrimaryColor'),
});

export const rightSidebarTabRow = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  gap: 3,
  padding: '6px 10px',
  background: cssVar('backgroundPrimaryColor'),
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  flexShrink: 0,
});

export const rightSidebarTabBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 4,
  height: 27,
  padding: '0 6px',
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
  transition: 'background-color 0.15s ease, color 0.15s ease',
  selectors: {
    '&:hover': {
      background: cssVar('hoverColor'),
      color: cssVar('textPrimaryColor'),
    },
    '&:focus, &:focus-visible': {
      outline: 'none',
    },
    '&[data-active="true"]': {
      background: cssVar('primaryColor'),
      color: '#FFFFFF',
    },
  },
});

export const sidebarScroll = style({
  flex: 1,
  overflowY: 'auto',
  padding: '8px 10px 24px',
  display: 'flex',
  flexDirection: 'column',
  gap: 3,
});

export const treeSectionHeader = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '10px 8px 4px',
  fontSize: 11.5,
  fontWeight: 700,
  letterSpacing: '0.05em',
  textTransform: 'uppercase',
  color: cssVar('textSecondaryColor'),
  marginTop: 6,
});

export const treeRow = style({
  display: 'flex',
  alignItems: 'center',
  gap: 9,
  padding: '7px 10px',
  borderRadius: 8,
  fontSize: 13.5,
  fontWeight: 500,
  color: cssVar('textPrimaryColor'),
  cursor: 'pointer',
  border: '1px solid transparent',
  transition: 'background-color 0.12s ease, color 0.12s ease',
  selectors: {
    '&:hover': {
      background: cssVar('hoverColor'),
      color: cssVar('textPrimaryColor'),
    },
    '&[data-active="true"]': {
      background: cssVar('primaryColor'),
      color: '#FFFFFF',
      fontWeight: 600,
      borderColor: cssVar('primaryColor'),
      boxShadow: '0 2px 6px rgba(23, 23, 23, 0.14)',
    },
    '&[data-drag-over="true"]': {
      borderColor: cssVar('primaryColor'),
      background: cssVar('hoverColor'),
    },
  },
});

globalStyle(`${treeRow}[data-active="true"] svg`, {
  color: '#FFFFFF !important',
});

export const treeRowLabel = style({
  flex: 1,
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

// ================= Center Paper Canvas =================

export const centerArea = style({
  flex: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
  background: cssVar('backgroundPrimaryColor'),
  position: 'relative',
});

export const centerSplitGrid = style({
  flex: 1,
  display: 'flex',
  minHeight: 0,
  overflow: 'hidden',
});

export const paperCanvasScroll = style({
  flex: 1,
  overflowY: 'auto',
  padding: '24px 32px 104px',
  background: cssVar('backgroundPrimaryColor'),
  position: 'relative',
});

export const paperSheet = style({
  vars: {
    ...lightCssVariables,
    ...lightCssVariablesV2,
    '--affine-text-primary-color': '#171717',
    '--affine-text-secondary-color': '#52525B',
    '--affine-text-disable-color': '#8E8E93',
    '--affine-background-primary-color': '#FFFFFF',
    '--affine-v2-text-primary': '#171717',
    '--affine-v2-text-secondary': '#52525B',
    '--affine-v2-text-placeholder': '#8E8E93',
  },
  colorScheme: 'light',
  color: '#171717',
  maxWidth: 820,
  width: '100%',
  margin: '0 auto',
  background: RESEARCH_THEME.bgSurface,
  border: `1px solid ${RESEARCH_THEME.border}`,
  borderRadius: 10,
  boxShadow: '0 4px 20px rgba(23, 23, 23, 0.05)',
  padding: '44px 54px 64px',
  display: 'flex',
  flexDirection: 'column',
  gap: 18,
  position: 'relative',
  selectors: {
    '&[data-two-col="true"]': {
      maxWidth: 960,
      padding: '44px 44px 64px',
    },
  },
});

globalStyle(
  `${paperSheet}[data-two-col="true"] .affine-page-viewport affine-note`,
  {
    display: 'block',
    width: '100%',
  }
);

globalStyle(
  `${paperSheet}[data-two-col="true"] .affine-page-viewport affine-note > .affine-note-block-container > .affine-block-children-container`,
  {
    display: 'block',
    columnCount: 2,
    columnGap: '28px',
    columnRule: '1px solid #ECECF1',
    columnFill: 'balance',
    width: '100%',
  }
);

globalStyle(
  `${paperSheet}[data-two-col="true"] .affine-page-viewport affine-note > .affine-note-block-container > .affine-block-children-container > *`,
  {
    minWidth: 0,
    breakInside: 'auto',
  }
);

globalStyle(
  `${paperSheet}[data-two-col="true"] .affine-page-viewport affine-note > .affine-note-block-container > .affine-block-children-container > affine-paragraph:has(.h1, .h2, .h3, .h4), ${paperSheet}[data-two-col="true"] .affine-page-viewport affine-note > .affine-note-block-container > .affine-block-children-container > affine-latex, ${paperSheet}[data-two-col="true"] .affine-page-viewport affine-note > .affine-note-block-container > .affine-block-children-container > affine-image, ${paperSheet}[data-two-col="true"] .affine-page-viewport affine-note > .affine-note-block-container > .affine-block-children-container > affine-code, ${paperSheet}[data-two-col="true"] .affine-page-viewport affine-note > .affine-note-block-container > .affine-block-children-container > affine-table`,
  {
    breakInside: 'avoid',
  }
);

globalStyle(`${paperSheet} .affine-page-viewport`, {
  color: '#171717',
});

globalStyle(`${paperSheet} .affine-page-viewport rich-text`, {
  color: '#171717',
});

globalStyle(`${paperSheet} .affine-page-viewport doc-title`, {
  display: 'none',
});

globalStyle(
  `${paperSheet} .affine-page-viewport .affine-page-root-block-container`,
  {
    paddingTop: '0 !important',
  }
);

export const paperTitleTextarea = style({
  width: '100%',
  border: 'none',
  outline: 'none',
  resize: 'none',
  background: 'transparent',
  textAlign: 'center',
  fontSize: 24,
  fontWeight: 700,
  lineHeight: 1.25,
  color: RESEARCH_THEME.textPrimary,
  fontFamily: 'Georgia, "Times New Roman", serif',
  padding: '4px 0',
});

export const paperAuthorsRow = style({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: 12,
  paddingBottom: 10,
  borderBottom: `1px solid ${RESEARCH_THEME.border}`,
});

export const paperAuthorCard = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 2,
  minWidth: 165,
  padding: '6px 10px',
  borderRadius: 8,
  border: `1px solid transparent`,
  transition: 'border-color 0.15s ease, background-color 0.15s ease',
  selectors: {
    '&:hover': {
      background: RESEARCH_THEME.bgSidebar,
      borderColor: RESEARCH_THEME.border,
    },
  },
});

export const inlinePlainInput = style({
  width: '100%',
  border: 'none',
  outline: 'none',
  background: 'transparent',
  textAlign: 'center',
  color: RESEARCH_THEME.textPrimary,
  fontSize: 12.5,
  padding: '1px 4px',
  borderRadius: 4,
  selectors: {
    '&:focus': {
      background: RESEARCH_THEME.bgSurface,
      boxShadow: `0 0 0 1px ${RESEARCH_THEME.accentSecondary}`,
    },
  },
});

export const paperAbstractBox = style({
  padding: '12px 14px',
  borderRadius: 8,
  background: '#FAFAFC',
  border: `1px solid ${RESEARCH_THEME.border}`,
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
});

export const paperSectionBadge = style({
  fontSize: 10.5,
  fontWeight: 700,
  letterSpacing: '0.07em',
  textTransform: 'uppercase',
  color: RESEARCH_THEME.accentPrimary,
});

export const paperAbstractTextarea = style({
  width: '100%',
  border: 'none',
  outline: 'none',
  resize: 'vertical',
  background: 'transparent',
  fontSize: 13,
  lineHeight: 1.6,
  color: RESEARCH_THEME.textPrimary,
  fontFamily: 'inherit',
  minHeight: 62,
});

export const floatingBottomAiWrapper = style({
  position: 'absolute',
  bottom: 16,
  left: '50%',
  transform: 'translateX(-50%)',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 8,
  zIndex: 60,
  maxWidth: 'calc(100% - 32px)',
  pointerEvents: 'none',
});

export const floatingAiPopoverCard = style({
  pointerEvents: 'auto',
  width: 'min(620px, calc(100vw - 600px))',
  minWidth: 360,
  maxHeight: 300,
  overflowY: 'auto',
  padding: '12px 14px',
  borderRadius: 12,
  background: cssVar('backgroundOverlayPanelColor'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  boxShadow: cssVar('menuShadow'),
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
});

export const floatingBottomAiBar = style({
  pointerEvents: 'auto',
  display: 'inline-flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 4,
  padding: '5px 8px',
  borderRadius: 999,
  background: cssVar('backgroundOverlayPanelColor'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  boxShadow: cssVar('menuShadow'),
  position: 'relative',
});

export const selectionToolBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  height: 28,
  padding: '0 10px',
  borderRadius: 999,
  border: 'none',
  background: 'transparent',
  color: cssVar('textPrimaryColor'),
  fontSize: 12,
  fontWeight: 500,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  selectors: {
    '&:hover:not(:disabled)': {
      background: cssVar('hoverColor'),
      color: cssVar('primaryColor'),
    },
    '&:disabled': {
      opacity: 0.45,
      cursor: 'not-allowed',
    },
    '&[data-active="true"]': {
      background: cssVar('primaryColor'),
      color: '#FFFFFF',
    },
  },
});

// ================= Right Contextual Sidebar =================

export const contextBanner = style({
  margin: '10px 10px 6px',
  padding: '11px 12px',
  borderRadius: 9,
  background: cssVar('backgroundPrimaryColor'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.08)',
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
});

export const accordionSection = style({
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVar('backgroundPrimaryColor'),
});

export const accordionTrigger = style({
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '11px 14px',
  border: 'none',
  background: 'transparent',
  color: cssVar('textPrimaryColor'),
  fontSize: 12.5,
  fontWeight: 700,
  cursor: 'pointer',
  selectors: {
    '&:hover': {
      background: cssVar('hoverColor'),
    },
  },
});

export const accordionBody = style({
  padding: '6px 14px 14px',
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
});

export const compactGrid2 = style({
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 6,
});

export const contextMenu = style({
  position: 'fixed',
  minWidth: 175,
  padding: 5,
  borderRadius: 9,
  background: cssVar('backgroundOverlayPanelColor'),
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  boxShadow: cssVar('menuShadow'),
  zIndex: 200,
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
});

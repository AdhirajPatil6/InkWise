import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { keyframes, style } from '@vanilla-extract/css';

const dashFlow = keyframes({
  '0%': { strokeDashoffset: '24' },
  '100%': { strokeDashoffset: '0' },
});

export const overlayRoot = style({
  position: 'absolute',
  inset: 0,
  pointerEvents: 'none',
  zIndex: 4,
  overflow: 'hidden',
});

export const svgLayer = style({
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  pointerEvents: 'none',
});

export const aiLinkStrong = style({
  fill: 'none',
  strokeWidth: 2,
  strokeDasharray: '7 5',
  animation: `${dashFlow} 1.6s linear infinite`,
  transition: 'opacity 0.2s ease, stroke-width 0.2s ease',
});

export const aiLinkExploratory = style({
  fill: 'none',
  strokeWidth: 1.5,
  strokeDasharray: '2 5',
  transition: 'opacity 0.2s ease, stroke-width 0.2s ease',
});

export const aiLinkHitArea = style({
  fill: 'none',
  stroke: 'transparent',
  strokeWidth: 16,
  cursor: 'pointer',
  pointerEvents: 'stroke',
});

export const evolutionArc = style({
  fill: 'none',
  stroke: '#10b981',
  strokeWidth: 2,
  strokeDasharray: '5 4',
  opacity: 0.78,
});

export const hubRingRect = style({
  fill: 'none',
  strokeWidth: 2,
  strokeDasharray: '4 3',
  pointerEvents: 'none',
  transition: 'opacity 0.2s ease',
});

export const clusterHeaderPill = style({
  position: 'absolute',
  pointerEvents: 'auto',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '4px 10px',
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 600,
  backgroundColor: cssVar('backgroundOverlayPanelColor'),
  color: cssVar('textPrimaryColor'),
  border: `1px solid ${cssVar('borderColor')}`,
  boxShadow: cssVar('shadow1'),
  backdropFilter: 'blur(10px)',
  cursor: 'grab',
  userSelect: 'none',
  maxWidth: 290,
  whiteSpace: 'nowrap',
  transition: 'transform 0.22s ease, box-shadow 0.15s ease, opacity 0.2s ease',
  selectors: {
    '&:hover': {
      boxShadow: cssVar('shadow2'),
    },
    '&:active': {
      cursor: 'grabbing',
    },
    '&[data-selected="true"]': {
      boxShadow: cssVar('shadow2'),
      transform: 'translateY(-1px)',
    },
    '&[data-dimmed="true"]': {
      opacity: 0.42,
    },
  },
});

export const clusterCountBadge = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minWidth: 18,
  height: 18,
  padding: '0 5px',
  borderRadius: 999,
  fontSize: 11,
  fontWeight: 600,
  backgroundColor: cssVarV2('layer/background/secondary'),
  color: cssVar('textSecondaryColor'),
});

export const clusterActionIconBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 20,
  height: 20,
  borderRadius: 6,
  border: 'none',
  background: 'transparent',
  color: cssVar('iconColor'),
  cursor: 'pointer',
  padding: 0,
  fontSize: 11,
  selectors: {
    '&:hover': {
      backgroundColor: cssVarV2('layer/background/hoverOverlay'),
      color: cssVar('textPrimaryColor'),
    },
  },
});

export const toolbarHost = style({
  position: 'absolute',
  top: 12,
  right: 16,
  zIndex: 22,
  pointerEvents: 'auto',
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 6,
  padding: '5px 8px',
  borderRadius: 12,
  maxWidth: 'calc(100% - 32px)',
  backgroundColor: cssVar('backgroundOverlayPanelColor'),
  border: `1px solid ${cssVar('borderColor')}`,
  boxShadow: cssVar('shadow2'),
  backdropFilter: 'blur(12px)',
});

export const segmentedControl = style({
  display: 'inline-flex',
  alignItems: 'center',
  padding: 2,
  borderRadius: 8,
  backgroundColor: cssVarV2('layer/background/secondary'),
  gap: 2,
});

export const segmentedBtn = style({
  border: 'none',
  background: 'transparent',
  color: cssVar('textSecondaryColor'),
  fontSize: 12,
  fontWeight: 500,
  padding: '4px 9px',
  borderRadius: 6,
  cursor: 'pointer',
  transition: 'all 0.15s ease',
  selectors: {
    '&[data-active="true"]': {
      backgroundColor: cssVar('backgroundPrimaryColor'),
      color: cssVar('textPrimaryColor'),
      boxShadow: cssVar('shadow1'),
      fontWeight: 600,
    },
  },
});

export const toolbarBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  border: `1px solid transparent`,
  background: 'transparent',
  color: cssVar('textPrimaryColor'),
  fontSize: 12,
  fontWeight: 500,
  padding: '5px 9px',
  borderRadius: 8,
  cursor: 'pointer',
  transition: 'background-color 0.15s ease, border-color 0.15s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      backgroundColor: cssVarV2('layer/background/hoverOverlay'),
    },
    '&:disabled': {
      opacity: 0.45,
      cursor: 'not-allowed',
    },
    '&[data-active="true"]': {
      backgroundColor: cssVarV2('layer/background/hoverOverlay'),
      borderColor: cssVar('primaryColor'),
      color: cssVar('primaryColor'),
    },
  },
});

export const dropdownAnchor = style({
  position: 'relative',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 2,
});

export const dropdownMenu = style({
  position: 'absolute',
  top: 'calc(100% + 6px)',
  left: 0,
  minWidth: 205,
  zIndex: 30,
  padding: 5,
  borderRadius: 10,
  backgroundColor: cssVar('backgroundOverlayPanelColor'),
  border: `1px solid ${cssVar('borderColor')}`,
  boxShadow: cssVar('shadow2'),
  backdropFilter: 'blur(14px)',
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
});

export const dropdownItem = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 1,
  width: '100%',
  border: 'none',
  borderRadius: 7,
  padding: '6px 9px',
  background: 'transparent',
  color: cssVar('textPrimaryColor'),
  fontSize: 12,
  fontWeight: 500,
  cursor: 'pointer',
  textAlign: 'left',
  selectors: {
    '&:hover': {
      backgroundColor: cssVarV2('layer/background/hoverOverlay'),
    },
    '&[data-active="true"]': {
      backgroundColor: cssVarV2('layer/background/hoverOverlay'),
      color: cssVar('primaryColor'),
      fontWeight: 600,
    },
  },
});

export const toolbarSearchInput = style({
  width: 150,
  height: 26,
  borderRadius: 7,
  border: `1px solid ${cssVar('borderColor')}`,
  backgroundColor: cssVarV2('layer/background/secondary'),
  color: cssVar('textPrimaryColor'),
  fontSize: 12,
  padding: '0 8px',
  outline: 'none',
  transition: 'border-color 0.15s ease, width 0.2s ease',
  selectors: {
    '&:focus': {
      borderColor: cssVar('primaryColor'),
      width: 190,
    },
  },
});

export const badgePill = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minWidth: 16,
  height: 16,
  padding: '0 4px',
  borderRadius: 999,
  fontSize: 10,
  fontWeight: 700,
  backgroundColor: cssVar('primaryColor'),
  color: '#ffffff',
});

export const sidePanel = style({
  position: 'absolute',
  top: 64,
  right: 16,
  bottom: 156,
  width: 330,
  maxWidth: 'calc(100% - 32px)',
  zIndex: 18,
  pointerEvents: 'auto',
  display: 'flex',
  flexDirection: 'column',
  borderRadius: 14,
  backgroundColor: cssVar('backgroundOverlayPanelColor'),
  border: `1px solid ${cssVar('borderColor')}`,
  boxShadow: cssVar('shadow2'),
  backdropFilter: 'blur(14px)',
  overflow: 'hidden',
});

export const sidePanelLeft = style([
  sidePanel,
  {
    right: 'auto',
    left: 16,
    bottom: 84,
    width: 360,
  },
]);

export const panelHeader = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  padding: '12px 14px',
  borderBottom: `1px solid ${cssVar('borderColor')}`,
});

export const panelBody = style({
  flex: 1,
  overflowY: 'auto',
  padding: 14,
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
});

export const sectionCard = style({
  padding: 10,
  borderRadius: 10,
  backgroundColor: cssVarV2('layer/background/secondary'),
  border: `1px solid ${cssVar('borderColor')}`,
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
});

export const sectionLabel = style({
  fontSize: 11,
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  color: cssVar('textSecondaryColor'),
});

export const primaryActionBtn = style({
  border: 'none',
  borderRadius: 7,
  padding: '5px 10px',
  fontSize: 12,
  fontWeight: 600,
  backgroundColor: cssVar('primaryColor'),
  color: '#ffffff',
  cursor: 'pointer',
  selectors: {
    '&:hover': {
      opacity: 0.92,
    },
  },
});

export const subtleActionBtn = style({
  border: `1px solid ${cssVar('borderColor')}`,
  borderRadius: 7,
  padding: '4px 9px',
  fontSize: 12,
  fontWeight: 500,
  backgroundColor: cssVar('backgroundPrimaryColor'),
  color: cssVar('textPrimaryColor'),
  cursor: 'pointer',
  selectors: {
    '&:hover': {
      backgroundColor: cssVarV2('layer/background/hoverOverlay'),
    },
    '&[data-active="true"]': {
      borderColor: cssVar('primaryColor'),
      color: cssVar('primaryColor'),
    },
  },
});

export const connectionPopover = style({
  position: 'absolute',
  zIndex: 20,
  pointerEvents: 'auto',
  width: 290,
  padding: 12,
  borderRadius: 12,
  backgroundColor: cssVar('backgroundOverlayPanelColor'),
  border: `1px solid ${cssVar('borderColor')}`,
  boxShadow: cssVar('shadow2'),
  backdropFilter: 'blur(12px)',
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  fontSize: 12,
});

export const selectionPillBar = style({
  position: 'absolute',
  top: 12,
  left: 16,
  zIndex: 20,
  pointerEvents: 'auto',
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 8,
  padding: '6px 10px',
  borderRadius: 10,
  backgroundColor: cssVar('backgroundOverlayPanelColor'),
  border: `1px solid ${cssVar('borderColor')}`,
  boxShadow: cssVar('shadow1'),
  backdropFilter: 'blur(10px)',
  fontSize: 12,
});

export const navHudContainer = style({
  position: 'absolute',
  right: 16,
  bottom: 16,
  zIndex: 18,
  pointerEvents: 'auto',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-end',
  gap: 8,
});

export const minimapCard = style({
  width: 192,
  height: 124,
  borderRadius: 10,
  padding: 6,
  backgroundColor: cssVar('backgroundOverlayPanelColor'),
  border: `1px solid ${cssVar('borderColor')}`,
  boxShadow: cssVar('shadow2'),
  backdropFilter: 'blur(12px)',
  cursor: 'crosshair',
  overflow: 'hidden',
});

export const zoomControlBar = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  padding: '4px 6px',
  borderRadius: 10,
  backgroundColor: cssVar('backgroundOverlayPanelColor'),
  border: `1px solid ${cssVar('borderColor')}`,
  boxShadow: cssVar('shadow1'),
  backdropFilter: 'blur(10px)',
});

export const fullViewSurface = style({
  position: 'absolute',
  inset: 0,
  zIndex: 16,
  pointerEvents: 'auto',
  display: 'flex',
  flexDirection: 'column',
  paddingTop: 64,
  backgroundColor: cssVar('backgroundPrimaryColor'),
  color: cssVar('textPrimaryColor'),
  overflow: 'hidden',
});

export const fullViewHeader = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: 10,
  padding: '12px 24px',
  borderBottom: `1px solid ${cssVar('borderColor')}`,
  backgroundColor: cssVar('backgroundOverlayPanelColor'),
});

export const fullViewContent = style({
  flex: 1,
  overflowY: 'auto',
  padding: '20px 24px 32px',
});

export const libraryGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
  gap: 14,
});

export const libraryList = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
});

export const libraryCard = style({
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
  gap: 10,
  padding: 14,
  borderRadius: 12,
  backgroundColor: cssVarV2('layer/background/secondary'),
  border: `1px solid ${cssVar('borderColor')}`,
  transition: 'border-color 0.15s ease, transform 0.15s ease',
  selectors: {
    '&:hover': {
      borderColor: cssVar('primaryColor'),
      transform: 'translateY(-1px)',
    },
  },
});

export const libraryRow = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  padding: '10px 14px',
  borderRadius: 10,
  backgroundColor: cssVarV2('layer/background/secondary'),
  border: `1px solid ${cssVar('borderColor')}`,
  selectors: {
    '&:hover': {
      borderColor: cssVar('primaryColor'),
    },
  },
});

export const filterSelect = style({
  height: 28,
  borderRadius: 7,
  border: `1px solid ${cssVar('borderColor')}`,
  backgroundColor: cssVar('backgroundPrimaryColor'),
  color: cssVar('textPrimaryColor'),
  fontSize: 12,
  padding: '0 8px',
  outline: 'none',
});

export const focusCanvasWrap = style({
  position: 'relative',
  flex: 1,
  overflow: 'auto',
  padding: 24,
  display: 'flex',
  flexDirection: 'column',
  gap: 20,
});

export const focusCenterTopicCard = style({
  alignSelf: 'center',
  width: 'min(540px, 100%)',
  padding: 18,
  borderRadius: 14,
  border: `1.5px solid ${cssVar('primaryColor')}`,
  backgroundColor: cssVar('backgroundOverlayPanelColor'),
  boxShadow: cssVar('shadow2'),
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
});

export const focusBranchGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
  gap: 16,
  alignItems: 'start',
});

export const focusBranchCard = style({
  padding: 14,
  borderRadius: 12,
  backgroundColor: cssVarV2('layer/background/secondary'),
  border: `1px solid ${cssVar('borderColor')}`,
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
});

export const focusNodeItem = style({
  padding: '9px 11px',
  borderRadius: 9,
  backgroundColor: cssVar('backgroundPrimaryColor'),
  border: `1px solid ${cssVar('borderColor')}`,
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
  cursor: 'pointer',
  transition: 'border-color 0.15s ease, opacity 0.15s ease',
  selectors: {
    '&[data-highlighted="true"]': {
      borderColor: cssVar('primaryColor'),
      boxShadow: cssVar('shadow1'),
    },
    '&[data-dimmed="true"]': {
      opacity: 0.4,
    },
  },
});

export const gapPanel = style([
  sidePanel,
  {
    width: 400,
    bottom: 20,
    zIndex: 20,
  },
]);

export const scopeChecklist = style({
  maxHeight: 110,
  overflowY: 'auto',
  display: 'flex',
  flexDirection: 'column',
  gap: 3,
  padding: '6px 8px',
  borderRadius: 7,
  backgroundColor: cssVarV2('layer/background/secondary'),
  border: `1px solid ${cssVar('borderColor')}`,
});

export const scopeCheckItem = style({
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  fontSize: 11,
  cursor: 'pointer',
});

export const diffBanner = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  padding: '7px 14px',
  fontSize: 11,
  backgroundColor: 'rgba(245, 158, 11, 0.12)',
  borderBottom: `1px solid ${cssVar('borderColor')}`,
});

export const gapMapPin = style({
  position: 'absolute',
  pointerEvents: 'auto',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  padding: '3px 8px',
  borderRadius: 999,
  fontSize: 11,
  fontWeight: 600,
  backgroundColor: cssVar('backgroundOverlayPanelColor'),
  color: cssVar('textPrimaryColor'),
  border: `1px solid ${cssVar('borderColor')}`,
  boxShadow: cssVar('shadow1'),
  backdropFilter: 'blur(8px)',
  cursor: 'pointer',
  selectors: {
    '&[data-variant="supported"]': {
      borderColor: 'rgba(16, 185, 129, 0.55)',
    },
    '&[data-variant="weak"]': {
      borderColor: 'rgba(245, 158, 11, 0.65)',
    },
    '&[data-variant="question"]': {
      borderStyle: 'dashed',
      borderColor: 'rgba(99, 102, 241, 0.65)',
    },
  },
});

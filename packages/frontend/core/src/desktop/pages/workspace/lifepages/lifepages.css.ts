import { style } from '@vanilla-extract/css';

export const organizePrimaryBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  height: 36,
  padding: '0 16px',
  borderRadius: 9,
  border: 'none',
  background: '#7040C8',
  color: '#FFFFFF',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  boxShadow: '0 2px 8px rgba(112, 64, 200, 0.28)',
  transition: 'background-color 0.15s ease, transform 0.15s ease',
  selectors: {
    '&:hover:not(:disabled)': {
      background: '#5B31A6',
    },
    '&:disabled': {
      opacity: 0.55,
      cursor: 'not-allowed',
    },
  },
});

export const studioDropZone = style({
  padding: '14px 12px',
  borderRadius: 10,
  border: '1.5px dashed #C7C7D4',
  background: '#FFFFFF',
  textAlign: 'center',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 7,
  transition: 'border-color 0.15s ease, background-color 0.15s ease',
  selectors: {
    '&[data-over="true"]': {
      borderColor: '#7040C8',
      background: '#F5F1FC',
    },
  },
});

export const binItemCard = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  padding: '7px 9px',
  borderRadius: 8,
  background: '#FFFFFF',
  border: '1px solid #E5E5EA',
  fontSize: 12.5,
  color: '#171717',
});

export const binBadge = style({
  display: 'inline-flex',
  alignItems: 'center',
  padding: '2px 7px',
  borderRadius: 999,
  fontSize: 10.5,
  fontWeight: 700,
  background: '#F0EAFE',
  color: '#5B31A6',
  whiteSpace: 'nowrap',
});

export const subtleChip = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  padding: '3px 9px',
  borderRadius: 999,
  fontSize: 11.5,
  fontWeight: 600,
  background: '#F4F4F6',
  border: '1px solid #E5E5EA',
  color: '#3F3F46',
});

export const studioInput = style({
  width: '100%',
  padding: '7px 10px',
  borderRadius: 8,
  border: '1px solid #DCDCE2',
  background: '#FFFFFF',
  color: '#171717',
  fontSize: 12.5,
  outline: 'none',
  selectors: {
    '&:focus': {
      borderColor: '#7040C8',
      boxShadow: '0 0 0 2px rgba(112, 64, 200, 0.12)',
    },
  },
});

export const studioTextarea = style({
  width: '100%',
  minHeight: 110,
  padding: '10px 12px',
  borderRadius: 8,
  border: '1px solid #E5E5EA',
  background: '#FAFAFC',
  color: '#171717',
  fontSize: 13.5,
  lineHeight: 1.65,
  fontFamily: 'inherit',
  resize: 'vertical',
  outline: 'none',
  selectors: {
    '&:focus': {
      background: '#FFFFFF',
      borderColor: '#7040C8',
    },
  },
});

export const dumpPaperTextarea = style({
  width: '100%',
  minHeight: 280,
  padding: '4px 0',
  border: 'none',
  background: 'transparent',
  color: '#171717',
  fontSize: 15,
  lineHeight: 1.75,
  fontFamily: 'inherit',
  resize: 'vertical',
  outline: 'none',
});

export const smallGhostBtn = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  padding: '5px 9px',
  borderRadius: 7,
  border: '1px solid #DCDCE2',
  background: '#FFFFFF',
  color: '#18181B',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  selectors: {
    '&:hover:not(:disabled)': {
      background: '#F4F4F6',
      borderColor: '#171717',
    },
    '&:disabled': {
      opacity: 0.45,
      cursor: 'not-allowed',
    },
  },
});

export const mediaGalleryGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
  gap: 12,
});

export const mediaCard = style({
  padding: 10,
  borderRadius: 10,
  border: '1px solid #E5E5EA',
  background: '#FAFAFC',
  display: 'flex',
  flexDirection: 'column',
  gap: 7,
});

export const sectionCard = style({
  padding: '16px 18px',
  borderRadius: 10,
  border: '1px solid #EAEAEF',
  background: '#FFFFFF',
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
});

export const inspectorGroup = style({
  padding: 10,
  borderRadius: 9,
  background: '#FFFFFF',
  border: '1px solid #E5E5EA',
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  marginBottom: 8,
});

export const hubGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(275px, 1fr))',
  gap: 14,
});

export const hubCard = style({
  borderRadius: 12,
  overflow: 'hidden',
  background: '#FFFFFF',
  border: '1px solid #E5E5EA',
  display: 'flex',
  flexDirection: 'column',
  cursor: 'pointer',
  transition: 'transform 140ms ease, box-shadow 140ms ease',
  selectors: {
    '&:hover': {
      transform: 'translateY(-2px)',
      boxShadow: '0 8px 22px rgba(23, 23, 23, 0.08)',
    },
  },
});

export const calendarGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
  gap: 6,
});

export const calendarCell = style({
  minHeight: 54,
  padding: 6,
  borderRadius: 8,
  border: '1px solid #E5E5EA',
  background: '#FAFAFC',
  fontSize: 11.5,
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
});

export const timelineItem = style({
  paddingLeft: 16,
  borderLeft: '2px solid #7040C8',
  paddingBottom: 14,
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
});

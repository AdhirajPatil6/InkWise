import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';

export const card = style({
  padding: 14,
  borderRadius: 10,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/secondary'),
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
});

export const rowWrap = style({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  flexWrap: 'wrap',
});

export const chip = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '3px 9px',
  borderRadius: 999,
  fontSize: 12,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/primary'),
  color: cssVarV2('text/primary'),
});

export const chipRemove = style({
  border: 'none',
  background: 'transparent',
  cursor: 'pointer',
  color: cssVarV2('text/secondary'),
  fontSize: 13,
  lineHeight: 1,
  padding: 0,
});

export const tabBtn = style({
  padding: '5px 11px',
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/primary'),
  color: cssVarV2('text/secondary'),
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  selectors: {
    '&[data-active="true"]': {
      background: cssVarV2('button/primary'),
      color: cssVarV2('button/pureWhiteText'),
      borderColor: cssVarV2('button/primary'),
    },
  },
});

export const primaryBtn = style({
  padding: '6px 12px',
  borderRadius: 8,
  border: 'none',
  background: cssVarV2('button/primary'),
  color: cssVarV2('button/pureWhiteText'),
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  selectors: {
    '&:disabled': {
      opacity: 0.55,
      cursor: 'not-allowed',
    },
  },
});

export const secondaryBtn = style({
  padding: '6px 12px',
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/primary'),
  color: cssVarV2('text/primary'),
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  selectors: {
    '&:disabled': {
      opacity: 0.55,
      cursor: 'not-allowed',
    },
  },
});

export const inputControl = style({
  padding: '6px 10px',
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/primary'),
  color: cssVarV2('text/primary'),
  fontSize: 12.5,
  fontFamily: cssVar('fontSansFamily'),
});

export const textareaControl = style({
  width: '100%',
  minHeight: 82,
  padding: 10,
  borderRadius: 8,
  border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
  background: cssVarV2('layer/background/primary'),
  color: cssVarV2('text/primary'),
  fontSize: 12.5,
  fontFamily: cssVar('fontSansFamily'),
  resize: 'vertical',
});

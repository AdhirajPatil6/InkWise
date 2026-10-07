import { style } from '@vanilla-extract/css';

export const header = style({
  display: 'flex',
  alignItems: 'center',
  padding: '0 16px',
  height: '100%',
  borderBottom: '1px solid var(--affine-border-color)',
});

export const body = style({
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
  width: '100%',
  position: 'relative',
  backgroundColor: 'var(--affine-background-primary-color)',
});

export const canvasContainer = style({
  flex: 1,
  width: '100%',
  height: '100%',
  position: 'relative',
  overflow: 'hidden',
});

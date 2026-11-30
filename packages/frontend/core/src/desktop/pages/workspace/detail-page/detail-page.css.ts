import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { globalStyle, style } from '@vanilla-extract/css';

export const mainContainer = style({
  containerType: 'inline-size',
  display: 'flex',
  flexDirection: 'column',
  flex: 1,
  overflow: 'hidden',
  borderTop: `0.5px solid transparent`,
  transition: 'border-color 0.2s',
  selectors: {
    '&[data-dynamic-top-border="false"]': {
      borderColor: cssVar('borderColor'),
    },
    '&[data-has-scroll-top="true"]': {
      borderColor: cssVar('borderColor'),
    },
  },
});

export const editorContainer = style({
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  flex: 1,
  zIndex: 0,
});
// brings styles of .affine-page-viewport from blocksuite
export const affineDocViewport = style({
  display: 'flex',
  flexDirection: 'column',
  containerName: 'viewport',
  containerType: 'inline-size',
  background: cssVar('backgroundPrimaryColor'),
  '@media': {
    print: {
      display: 'none',
      zIndex: -1,
    },
  },
  selectors: {
    '&[data-dragging="true"]': {
      backgroundColor: cssVarV2.layer.background.hoverOverlay,
    },
  },
});

globalStyle(
  `${affineDocViewport}[data-academic-format] affine-note affine-paragraph`,
  {
    fontFamily: 'var(--inkwise-font-family, inherit)',
    fontSize: 'var(--inkwise-font-size, inherit)',
    fontWeight: 'var(--inkwise-font-weight, inherit)',
    lineHeight: 'var(--inkwise-line-height, inherit)',
    letterSpacing: 'var(--inkwise-letter-spacing, normal)',
    marginTop: 'var(--inkwise-para-space-before, 0)',
    marginBottom: 'var(--inkwise-para-space-after, 0)',
    breakInside: 'var(--inkwise-para-break-inside, auto)' as any,
    orphans: 3,
    widows: 3,
  }
);

globalStyle(
  `${affineDocViewport}[data-academic-format] affine-note affine-paragraph .affine-paragraph-rich-text-wrapper`,
  {
    textAlign: 'var(--inkwise-para-align, left)' as any,
    textIndent: 'var(--inkwise-para-indent, 0)',
  }
);

globalStyle(
  `${affineDocViewport}[data-academic-format] affine-note affine-paragraph:has(.h1, .h2, .h3, .h4) .affine-paragraph-rich-text-wrapper`,
  {
    textIndent: '0',
    breakAfter: 'var(--inkwise-break-after-heading, avoid)' as any,
  }
);

globalStyle(
  `${affineDocViewport}[data-academic-format^="ieee"] affine-note affine-paragraph:has(.h1) .affine-paragraph-rich-text-wrapper`,
  {
    textAlign: 'center',
    fontVariant: 'small-caps',
  }
);

globalStyle(
  `${affineDocViewport}[data-academic-format^="apa"] affine-note affine-paragraph:has(.h1) .affine-paragraph-rich-text-wrapper`,
  {
    textAlign: 'center',
    fontWeight: 700,
  }
);

globalStyle(
  `${affineDocViewport}[data-ieee-two-col="true"]`,
  {
    vars: {
      '--affine-editor-width': '1060px',
      '--affine-editor-side-padding': '40px',
    },
  }
);

globalStyle(
  `${affineDocViewport}[data-ieee-two-col="true"] .affine-page-root-block-container`,
  {
    maxWidth: 'var(--inkwise-page-width, 1060px)',
    height: 'auto',
    minHeight: '100%',
  }
);

globalStyle(
  `${affineDocViewport}[data-ieee-two-col="true"] doc-title`,
  {
    textAlign: 'center',
  }
);

globalStyle(
  `${affineDocViewport}[data-ieee-two-col="true"] affine-note`,
  {
    display: 'block',
    width: '100%',
  }
);

globalStyle(
  `${affineDocViewport}[data-ieee-two-col="true"] affine-note > .affine-note-block-container > .affine-block-children-container`,
  {
    display: 'block',
    columnCount: 'var(--inkwise-columns, 2)' as any,
    columnGap: 'var(--inkwise-column-gap, 34px)',
    columnRule: '1px solid rgba(148, 163, 184, 0.25)',
    columnFill: 'balance',
    width: '100%',
  }
);

globalStyle(
  `${affineDocViewport}[data-ieee-two-col="true"] affine-note > .affine-note-block-container > .affine-block-children-container > *`,
  {
    minWidth: 0,
    breakInside: 'auto',
  }
);

globalStyle(
  `${affineDocViewport}[data-ieee-two-col="true"] affine-note > .affine-note-block-container > .affine-block-children-container > affine-paragraph:has(.h1, .h2, .h3, .h4), ${affineDocViewport}[data-ieee-two-col="true"] affine-note > .affine-note-block-container > .affine-block-children-container > affine-latex, ${affineDocViewport}[data-ieee-two-col="true"] affine-note > .affine-note-block-container > .affine-block-children-container > affine-image, ${affineDocViewport}[data-ieee-two-col="true"] affine-note > .affine-note-block-container > .affine-block-children-container > affine-code, ${affineDocViewport}[data-ieee-two-col="true"] affine-note > .affine-note-block-container > .affine-block-children-container > affine-table, ${affineDocViewport}[data-ieee-two-col="true"] affine-note > .affine-note-block-container > .affine-block-children-container > affine-divider`,
  {
    breakInside: 'avoid',
  }
);

globalStyle(
  `${affineDocViewport}[data-ieee-two-col="true"] affine-note > .affine-note-block-container > .affine-block-children-container > affine-paragraph:has(.h1, .h2, .h3, .h4)`,
  {
    breakAfter: 'avoid',
  }
);

globalStyle(
  `${affineDocViewport}[data-ieee-two-col="true"] affine-note affine-paragraph .affine-paragraph-rich-text-wrapper`,
  {
    textAlign: 'justify',
  }
);

globalStyle(
  `${affineDocViewport}[data-ieee-two-col="true"] affine-note affine-paragraph :is(.h1, .h2, .h3, .h4)`,
  {
    textAlign: 'left',
  }
);

export const pageModeViewportContentBox = style({});
globalStyle(
  `${pageModeViewportContentBox} >:first-child:has(>[data-affine-editor-container])`,
  { display: 'table !important', minWidth: '100%' }
);
globalStyle(
  `${pageModeViewportContentBox} >:first-child:has(>[data-affine-editor-container].full-screen)`,
  { display: 'block !important', width: '100%', minWidth: '100%' }
);
globalStyle(
  `${pageModeViewportContentBox} >:first-child:has(>[data-editor-loading="true"]) > [data-editor-loading="true"]`,
  { flex: 1, minHeight: '100%' }
);

export const scrollbar = style({
  marginRight: '4px',
});

export const sidebarScrollArea = style({
  height: '100%',
});

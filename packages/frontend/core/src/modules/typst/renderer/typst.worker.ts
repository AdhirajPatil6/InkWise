import {
  type MessageCommunicapable,
  OpConsumer,
  transfer,
} from '@toeverything/infra/op';

import {
  DEFAULT_TYPST_RENDER_OPTIONS,
  ensureTypstReady,
  mergeTypstRenderOptions,
  renderTypstPdfWithOptions,
  renderTypstSvgWithOptions,
} from './runtime';
import type { TypstOps, TypstRenderOptions, TypstRenderRequest } from './types';

class TypstRendererBackend extends OpConsumer<TypstOps> {
  private options: TypstRenderOptions = DEFAULT_TYPST_RENDER_OPTIONS;

  constructor(port: MessageCommunicapable) {
    super(port);
    this.register('init', this.init.bind(this));
    this.register('render', this.render.bind(this));
    this.register('renderPdf', this.renderPdf.bind(this));
  }

  async init(options?: TypstRenderOptions) {
    this.options = mergeTypstRenderOptions(
      DEFAULT_TYPST_RENDER_OPTIONS,
      options
    );
    await ensureTypstReady(
      this.options.fontUrls ?? [
        ...(DEFAULT_TYPST_RENDER_OPTIONS.fontUrls ?? []),
      ]
    );
    return { ok: true } as const;
  }

  async render({ code, options }: TypstRenderRequest) {
    const mergedOptions = mergeTypstRenderOptions(this.options, options);
    return renderTypstSvgWithOptions(code, mergedOptions);
  }

  async renderPdf({ code, options }: TypstRenderRequest) {
    const mergedOptions = mergeTypstRenderOptions(this.options, options);
    const result = await renderTypstPdfWithOptions(code, mergedOptions);
    return transfer(result, [result.pdf]);
  }
}

new TypstRendererBackend(self as MessageCommunicapable);

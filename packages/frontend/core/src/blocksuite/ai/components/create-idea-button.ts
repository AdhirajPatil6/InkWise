import type { EditorHost } from '@blocksuite/affine/std';
import { EdgelessIcon } from '@blocksuite/icons/lit';
import { html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';

@customElement('create-idea-toolbar-button')
export class CreateIdeaToolbarButton extends LitElement {
  @property({ attribute: false })
  accessor host!: EditorHost;

  override createRenderRoot() {
    return this;
  }

  private _handleClick() {
    const selection = this.host.std.selection.value;
    this.dispatchEvent(
      new CustomEvent('inkwise:create-idea-from-selection', {
        bubbles: true,
        composed: true,
        detail: { selection },
      })
    );
  }

  override render() {
    return html`
      <div
        @click=${this._handleClick}
        style="display: flex; align-items: center; justify-content: center; width: 24px; height: 24px; cursor: pointer; border-radius: 4px; margin-left: 4px;"
        title="Send to Idea Garden"
      >
        ${EdgelessIcon}
      </div>
    `;
  }
}

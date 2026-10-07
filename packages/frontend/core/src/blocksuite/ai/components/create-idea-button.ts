import { html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { EditorHost } from '@blocksuite/affine/shared/types';
import { EdgelessIcon } from '@blocksuite/icons/lit';

@customElement('create-idea-toolbar-button')
export class CreateIdeaToolbarButton extends LitElement {
  @property({ attribute: false })
  accessor host!: EditorHost;

  createRenderRoot() {
    return this;
  }

  private _handleClick() {
    const selection = this.host.std.selection;
    console.log("Create Idea from selection:", selection);
    // Real logic would extract the text, send to Idea Intelligence Service,
    // and store it in the Garden Doc.
    
    // Minimal mock for now
    alert('Idea created and sent to Idea Garden!');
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

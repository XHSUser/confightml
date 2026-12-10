/* Isolate the published page from the platform CSS; never serialize the entire page on save. */
(() => {
  'use strict';

  class AgreementEditor {
    constructor(frame) {
      this.frame = frame;
      this.session = 0;
      this.ready = false;
      this.range = null;
    }

    clear() {
      this.session += 1;
      this.ready = false;
      this.range = null;
      this.target = null;
      this.frame.srcdoc = '';
    }

    async load(html, url, editable = true) {
      const session = ++this.session;
      this.ready = false;
      this.range = null;
      const parsed = new DOMParser().parseFromString(html, 'text/html');
      const existingBase = parsed.querySelector('base[href]')?.getAttribute('href');
      const baseUrl = existingBase ? new URL(existingBase, url).href : url;
      // Active content is disabled only in this temporary editing document.
      // The original page head, scripts and outer markup are kept by the save API.
      parsed.querySelectorAll('script, iframe, object, embed, meta[http-equiv], base').forEach((node) => node.remove());
      parsed.querySelectorAll('[contenteditable]').forEach((node) => node.removeAttribute('contenteditable'));
      parsed.querySelectorAll('*').forEach((node) => {
        [...node.attributes].forEach((attribute) => {
          if (/^on/i.test(attribute.name) || attribute.name === 'srcdoc') node.removeAttribute(attribute.name);
          if (['href', 'src', 'action', 'formaction'].includes(attribute.name) && /^\s*(?:javascript|vbscript):/i.test(attribute.value)) node.removeAttribute(attribute.name);
        });
      });
      const base = parsed.createElement('base');
      base.href = baseUrl;
      parsed.head.prepend(base);
      const policy = parsed.createElement('meta');
      policy.httpEquiv = 'Content-Security-Policy';
      policy.content = "default-src 'none'; style-src 'unsafe-inline' https: data:; img-src https: data:; font-src https: data:; base-uri https:; form-action 'none';";
      parsed.head.prepend(policy);
      parsed.documentElement.dataset.agreementEditorSession = String(session);

      await new Promise((resolve, reject) => {
        const onLoad = () => {
          if (session !== this.session) {
            this.frame.removeEventListener('load', onLoad);
            resolve();
            return;
          }
          try {
            const doc = this.frame.contentDocument;
            if (doc?.documentElement?.dataset.agreementEditorSession !== String(session)) return;
            this.frame.removeEventListener('load', onLoad);
            this.target = doc.querySelector('.content') || doc.querySelector('article') || doc.body;
            if (!this.target) throw new Error('协议页面中找不到正文区域');
            this.originalContent = window.agreementPage.content(html);
            this.baseline = this.target.innerHTML;
            this.target.contentEditable = String(editable);
            this.target.setAttribute('aria-label', '协议正文');
            if (editable) {
              this.target.setAttribute('role', 'textbox');
              this.target.setAttribute('aria-multiline', 'true');
            }
            doc.addEventListener('click', (event) => {
              if (event.target.closest('a')) event.preventDefault();
            });
            doc.addEventListener('submit', (event) => event.preventDefault());
            doc.addEventListener('selectionchange', () => {
              const selection = doc.getSelection();
              if (selection?.rangeCount && this.target.contains(selection.anchorNode) && this.target.contains(selection.focusNode)) {
                this.range = selection.getRangeAt(0).cloneRange();
              }
            });
            // Paste text into the current page typography, without importing another site's CSS.
            this.target.addEventListener('paste', (event) => {
              if (!editable || !event.clipboardData) return;
              event.preventDefault();
              doc.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
            });
            this.ready = true;
            if (editable) this.target.focus();
            resolve();
          } catch (error) { reject(error); }
        };
        this.frame.addEventListener('load', onLoad);
        this.frame.srcdoc = `<!doctype html>\n${parsed.documentElement.outerHTML}`;
      });
    }

    command(name, value) {
      if (!this.ready || !this.target || !this.range) return;
      const doc = this.frame.contentDocument;
      this.target.focus();
      const selection = doc.getSelection();
      selection.removeAllRanges();
      selection.addRange(this.range);
      doc.execCommand('styleWithCSS', false, false);
      doc.execCommand(name, false, value);
      if (selection.rangeCount) this.range = selection.getRangeAt(0).cloneRange();
    }

    content() {
      if (!this.ready || !this.target) throw new Error('协议网页尚未读取完成，请稍后保存');
      if (this.target.innerHTML === this.baseline) return this.originalContent;
      const copy = this.target.cloneNode(true);
      copy.querySelectorAll('script, iframe, object, embed, meta[http-equiv], base').forEach((node) => node.remove());
      copy.querySelectorAll('*').forEach((node) => {
        [...node.attributes].forEach((attribute) => {
          if (/^on/i.test(attribute.name) || attribute.name === 'srcdoc') node.removeAttribute(attribute.name);
          if (['href', 'src'].includes(attribute.name) && /^\s*(?:javascript|vbscript):/i.test(attribute.value)) node.removeAttribute(attribute.name);
        });
      });
      return copy.innerHTML;
    }
  }

  window.AgreementEditor = AgreementEditor;
})();

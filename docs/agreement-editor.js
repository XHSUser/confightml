/* Isolate the published page from the platform CSS; never serialize the entire page on save. */
(() => {
  'use strict';

  // Keep the sheet above the mobile keyboard; the inner document keeps its own scroll.
  function updateMobileViewport() {
    const viewport = window.visualViewport;
    if (viewport && viewport.scale !== 1) return;
    for (const id of ['agreementEditorModal', 'previewModal']) {
      const modal = document.getElementById(id);
      if (!modal) continue;
      modal.style.setProperty('--agreement-viewport-height', `${viewport?.height || window.innerHeight}px`);
      modal.style.setProperty('--agreement-viewport-top', `${viewport?.offsetTop || 0}px`);
      modal.toggleAttribute('data-compact-viewport', (viewport?.height || window.innerHeight) < 480);
    }
  }
  updateMobileViewport();
  window.addEventListener('resize', updateMobileViewport);
  window.visualViewport?.addEventListener('resize', updateMobileViewport);
  window.visualViewport?.addEventListener('scroll', updateMobileViewport);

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
      parsed.querySelectorAll('meta[name="viewport" i]').forEach((node) => node.remove());
      const viewport = parsed.createElement('meta');
      viewport.name = 'viewport';
      viewport.content = 'width=device-width, initial-scale=1';
      parsed.head.append(viewport);
      // Only the temporary editing/preview document receives these fallback rules.
      const mobileStyle = parsed.createElement('style');
      mobileStyle.textContent = `
        html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
        @media (max-width: 600px) {
          body { margin-inline: 0; overflow-wrap: anywhere; }
          .reading-page, .document, .content, article { min-width: 0; max-width: 100%; box-sizing: border-box; }
          .document { width: 100%; margin-inline: 0; padding: 24px 16px; border-radius: 0; }
          img, video, svg, canvas { max-width: 100%; height: auto; }
          pre { white-space: pre-wrap; overflow-wrap: anywhere; }
          table { display: block; max-width: 100%; overflow-x: auto; }
          [contenteditable="true"] { font-size: max(16px, 1em); }
        }
      `;
      parsed.head.append(mobileStyle);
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
            if (editable && !window.matchMedia('(pointer: coarse)').matches) this.target.focus({ preventScroll: true });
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

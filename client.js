/**
 * Login QR — browser half.
 *
 * A small button in the composer dock opens a frame-wide dialog that shows a
 * short-lived login code. The code carries a one-time ticket minted by the host
 * half; nothing about the token is baked into this bundle or into the QR image.
 */
window.__ModuleLoader__.load({
  id: 'dsh-login-qr',
  factory(require) {
    const React = require('react');

    const h = React.createElement;

    const QR_ROUTE = '/plugin/login-qr/qr.png';
    const URL_ROUTE = '/plugin/login-qr/url';
    const SETTINGS_ROUTE = '/plugin/login-qr/settings';

    const TEXTS = {
      en: {
        button: 'Login QR',
        title: 'Scan to sign in',
        hint: 'Open this host on a phone that can reach it — same LAN, or a network listed under allowed networks — then scan. The link stops working when it expires.',
        refresh: 'Refresh',
        copy: 'Copy link',
        close: 'Close',
        settings: 'Settings',
        ttlLabel: 'Link lifetime (minutes)',
        usesLabel: 'Scans allowed per code',
        cidrLabel: 'Allowed networks (CIDR, one per line)',
        cidrHint: "Empty means any network. One CIDR per line, e.g. 127.0.0.1/32 or 192.168.1.0/24; the defaults come from this host's own interfaces.",
        useDetected: "Use this host's networks",
        save: 'Save',
        cancel: 'Cancel',
        saved: 'Saved — new codes use these settings',
        saveFailed: 'Could not save',
        validUntil: 'Valid until',
        expired: 'This code expired. Press Refresh for a new one.',
        blocked: 'This network is not allowed to request a login code',
        copied: 'Link copied',
        copyHint: 'Link selected — press Ctrl+C',
        copyFailed: 'Could not read the link',
        loadFailed: 'Could not render the code. Try refreshing.',
      },
      zh: {
        button: '登录二维码',
        title: '扫码登录',
        hint: '手机能访问到本机即可扫码（同一局域网，或设置里允许的网段）。链接到期后自动失效，需要重新刷新。',
        refresh: '刷新',
        copy: '复制链接',
        close: '关闭',
        settings: '设置',
        ttlLabel: '链接有效期（分钟）',
        usesLabel: '每个码可扫码次数',
        cidrLabel: '允许的网段（CIDR，每行一个）',
        cidrHint: '留空表示不限制。每行一个 CIDR，例如 127.0.0.1/32、192.168.1.0/24；默认值取自本机网卡。',
        useDetected: '填入本机网段',
        save: '保存',
        cancel: '取消',
        saved: '已保存，之后生成的码按新设置生效',
        saveFailed: '保存失败',
        validUntil: '有效至',
        expired: '二维码已过期，点「刷新」重新生成。',
        blocked: '当前网络不在允许扫码的网段内',
        copied: '链接已复制',
        copyHint: '已选中链接，请按 Ctrl+C',
        copyFailed: '读取链接失败',
        loadFailed: '二维码生成失败，请点「刷新」重试。',
      },
    };

    function texts() {
      let tag = '';
      try {
        // The shell's document language reflects the user's chosen UI language;
        // navigator.language is the fallback for a page without a lang attribute.
        tag = document.documentElement.lang || navigator.language || '';
      } catch {
        tag = '';
      }
      return String(tag).toLowerCase().indexOf('zh') === 0 ? TEXTS.zh : TEXTS.en;
    }

    /* ------------------------------------------------------------------ state */

    let open = false;
    let triggerNode = null;
    const listeners = new Set();

    function setOpen(next) {
      const value = Boolean(next);
      if (value === open) return;
      open = value;
      for (const listener of listeners) listener();
    }

    function useOpen() {
      const [, bump] = React.useState(0);
      React.useEffect(() => {
        const listener = () => bump((n) => n + 1);
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      }, []);
      return open;
    }

    /** Resolve the package-owned stylesheet sink without depending on one shape. */
    function styleSink() {
      try {
        if (typeof styles !== 'undefined' && styles && typeof styles.insert === 'function') return styles;
      } catch {
        /* not an ambient symbol in this shell */
      }
      try {
        const loaded = require('styles');
        if (loaded && typeof loaded.insert === 'function') return loaded;
      } catch {
        /* not a require-able module either */
      }
      return null;
    }

    /** Insert the stylesheet and return its disposer, whatever the shell offers. */
    function installStyles(css) {
      const sink = styleSink();
      if (sink) {
        const off = sink.insert(css);
        return typeof off === 'function' ? off : undefined;
      }
      if (typeof document === 'undefined' || !document.head) return undefined;
      const tag = document.createElement('style');
      tag.dataset.dshLoginQr = '';
      tag.textContent = css;
      document.head.appendChild(tag);
      return () => {
        tag.remove();
      };
    }

    /** Write to the clipboard; plain-HTTP origins have no `navigator.clipboard`. */
    async function writeClipboard(value, field) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(value);
          return true;
        }
      } catch {
        /* permission denied or insecure context */
      }
      if (!field) return false;
      try {
        field.focus();
        field.select();
        return document.execCommand('copy');
      } catch {
        return false;
      }
    }

    /* -------------------------------------------------------------- components */

    function Glyph() {
      return h(
        'svg',
        {
          className: 'dsh-login-qr-glyph',
          width: 14,
          height: 14,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          'aria-hidden': 'true',
        },
        h('rect', { x: 1.3, y: 1.3, width: 5, height: 5, rx: 1.1 }),
        h('rect', { x: 9.7, y: 1.3, width: 5, height: 5, rx: 1.1 }),
        h('rect', { x: 1.3, y: 9.7, width: 5, height: 5, rx: 1.1 }),
        h('rect', { x: 10.7, y: 10.7, width: 2.6, height: 2.6, rx: 0.6, fill: 'currentColor', stroke: 'none' }),
      );
    }

    function Trigger() {
      const isOpen = useOpen();
      const t = texts();
      return h(
        'button',
        {
          type: 'button',
          className: 'dsh-login-qr-trigger',
          title: t.title,
          'aria-haspopup': 'dialog',
          'aria-expanded': isOpen ? 'true' : 'false',
          onClick: () => setOpen(true),
          ref: (node) => {
            triggerNode = node;
          },
        },
        h(Glyph),
        h('span', null, t.button),
      );
    }

    function Field(props) {
      return h(
        'label',
        { className: 'dsh-login-qr-field' },
        h('span', { className: 'dsh-login-qr-field-label' }, props.label),
        props.children,
      );
    }

    function Dialog() {
      const isOpen = useOpen();
      const t = texts();
      const [code, setCode] = React.useState(null); // { ticket, url, expiresAt, ttlMinutes }
      const [status, setStatus] = React.useState(null); // { kind, text }
      const [busy, setBusy] = React.useState(false);
      const [editing, setEditing] = React.useState(false);
      const [detected, setDetected] = React.useState([]);
      const [form, setForm] = React.useState({ ttlMinutes: '10', maxUses: '3', allowCidrs: '' });
      const panelRef = React.useRef(null);
      const fieldRef = React.useRef(null);

      const load = React.useCallback(async () => {
        setBusy(true);
        setStatus(null);
        try {
          const response = await fetch(URL_ROUTE, {
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { accept: 'application/json' },
          });
          if (response.status === 403) throw new Error('blocked');
          if (!response.ok) throw new Error(String(response.status));
          const payload = await response.json();
          if (!payload || typeof payload.ticket !== 'string') throw new Error('malformed');
          setCode(payload);
          return true;
        } catch (error) {
          setCode(null);
          setStatus({ kind: 'err', text: String(error && error.message) === 'blocked' ? t.blocked : t.loadFailed });
          return false;
        } finally {
          setBusy(false);
        }
      }, [t]);

      React.useEffect(() => {
        if (!isOpen) return undefined;
        // Every open mints a fresh ticket: the previous one may already be spent.
        load();
        const panel = panelRef.current;
        if (panel) panel.focus();
        return () => {
          if (triggerNode && typeof triggerNode.focus === 'function') triggerNode.focus();
        };
      }, [isOpen, load]);

      if (!isOpen) return null;

      const close = () => setOpen(false);

      const copy = async () => {
        if (!code) return;
        const ok = await writeClipboard(code.url, fieldRef.current);
        setStatus(ok ? { kind: 'ok', text: t.copied } : { kind: 'err', text: t.copyHint });
      };

      const openSettings = async () => {
        setStatus(null);
        setEditing(true);
        try {
          const response = await fetch(SETTINGS_ROUTE, { credentials: 'same-origin', cache: 'no-store' });
          if (!response.ok) return;
          const current = await response.json();
          setDetected(Array.isArray(current.detectedCidrs) ? current.detectedCidrs : []);
          setForm({
            ttlMinutes: String(current.ttlMinutes),
            maxUses: String(current.maxUses),
            allowCidrs: (current.allowCidrs || []).join('\n'),
          });
        } catch {
          /* keep the defaults already in the form */
        }
      };

      const save = async () => {
        setBusy(true);
        setStatus(null);
        try {
          const response = await fetch(SETTINGS_ROUTE, {
            method: 'PUT',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ttlMinutes: Number(form.ttlMinutes),
              maxUses: Number(form.maxUses),
              allowCidrs: form.allowCidrs
                .split(/\n+/)
                .map((line) => line.trim())
                .filter(Boolean),
            }),
          });
          if (!response.ok) throw new Error(String(response.status));
          setEditing(false);
          // `load` clears the status line, so the confirmation has to follow it.
          const refreshed = await load();
          if (refreshed) setStatus({ kind: 'ok', text: t.saved });
        } catch {
          setStatus({ kind: 'err', text: t.saveFailed });
        } finally {
          setBusy(false);
        }
      };

      const onKeyDown = (event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          if (editing) setEditing(false);
          else close();
          return;
        }
        if (event.key !== 'Tab') return;
        const panel = panelRef.current;
        if (!panel) return;
        const nodes = Array.prototype.slice
          .call(panel.querySelectorAll('button, input, textarea, [href], [tabindex]:not([tabindex="-1"])'))
          .filter((node) => !node.disabled);
        if (nodes.length === 0) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      };

      const expiresLabel = code && code.expiresAt ? new Date(code.expiresAt).toLocaleTimeString() : '';

      return h(
        'div',
        {
          className: 'dsh-login-qr-backdrop',
          onClick: (event) => {
            if (event.target === event.currentTarget) close();
          },
        },
        h(
          'div',
          {
            className: 'dsh-login-qr-panel',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': t.title,
            tabIndex: -1,
            ref: panelRef,
            onKeyDown,
          },
          h(
            'div',
            { className: 'dsh-login-qr-head' },
            h('span', { className: 'dsh-login-qr-title' }, t.title),
            h(
              'div',
              { className: 'dsh-login-qr-head-actions' },
              h('button', { type: 'button', className: 'dsh-login-qr-x', onClick: openSettings }, t.settings),
              h('button', { type: 'button', className: 'dsh-login-qr-x', 'aria-label': t.close, onClick: close }, '\u00d7'),
            ),
          ),
          editing
            ? h(
                'div',
                { className: 'dsh-login-qr-settings' },
                h(
                  Field,
                  { label: t.ttlLabel },
                  h('input', {
                    className: 'dsh-login-qr-input',
                    type: 'number',
                    min: 1,
                    max: 1440,
                    value: form.ttlMinutes,
                    onChange: (event) => setForm({ ...form, ttlMinutes: event.target.value }),
                  }),
                ),
                h(
                  Field,
                  { label: t.usesLabel },
                  h('input', {
                    className: 'dsh-login-qr-input',
                    type: 'number',
                    min: 1,
                    max: 100,
                    value: form.maxUses,
                    onChange: (event) => setForm({ ...form, maxUses: event.target.value }),
                  }),
                ),
                h(
                  Field,
                  { label: t.cidrLabel },
                  h('textarea', {
                    className: 'dsh-login-qr-input dsh-login-qr-textarea',
                    rows: 4,
                    value: form.allowCidrs,
                    placeholder: '127.0.0.1/32\n192.168.1.0/24',
                    onChange: (event) => setForm({ ...form, allowCidrs: event.target.value }),
                  }),
                ),
                h('p', { className: 'dsh-login-qr-note' }, t.cidrHint),
                detected.length > 0
                  ? h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-login-qr-detected',
                        onClick: () =>
                          setForm({
                            ttlMinutes: form.ttlMinutes,
                            maxUses: form.maxUses,
                            allowCidrs: detected.join('\n'),
                          }),
                      },
                      t.useDetected,
                    )
                  : null,
                h(
                  'div',
                  { className: 'dsh-login-qr-actions' },
                  h('button', { type: 'button', className: 'dsh-login-qr-btn', onClick: () => setEditing(false) }, t.cancel),
                  h('button', { type: 'button', className: 'dsh-login-qr-btn dsh-login-qr-btn-strong', onClick: save }, t.save),
                ),
              )
            : h(
                'div',
                { className: 'dsh-login-qr-body' },
                h(
                  'div',
                  { className: 'dsh-login-qr-stage' },
                  code
                    ? h('img', {
                        className: 'dsh-login-qr-img',
                        src: QR_ROUTE + '?ticket=' + encodeURIComponent(code.ticket),
                        width: 320,
                        height: 320,
                        alt: t.title,
                        onError: () => setStatus({ kind: 'err', text: t.expired }),
                      })
                    : h('div', { className: 'dsh-login-qr-placeholder' }, busy ? '…' : t.loadFailed),
                ),
                h('p', { className: 'dsh-login-qr-hint' }, t.hint),
                code && expiresLabel
                  ? h('p', { className: 'dsh-login-qr-valid' }, t.validUntil + ' ' + expiresLabel)
                  : null,
                code
                  ? h('input', {
                      className: 'dsh-login-qr-link',
                      ref: fieldRef,
                      readOnly: true,
                      spellCheck: false,
                      value: code.url,
                      'aria-label': t.copy,
                      onFocus: (event) => event.target.select(),
                      onClick: (event) => event.target.select(),
                    })
                  : null,
                h(
                  'div',
                  { className: 'dsh-login-qr-actions' },
                  h('button', { type: 'button', className: 'dsh-login-qr-btn', onClick: load, disabled: busy }, t.refresh),
                  h(
                    'button',
                    { type: 'button', className: 'dsh-login-qr-btn dsh-login-qr-btn-strong', onClick: copy, disabled: !code },
                    t.copy,
                  ),
                ),
              ),
          status
            ? h('p', { className: 'dsh-login-qr-status' + (status.kind === 'err' ? ' dsh-login-qr-status-err' : ''), role: 'status' }, status.text)
            : null,
        ),
      );
    }

    /* ------------------------------------------------------------------ styles */

    const STYLE = [
      '.dsh-login-qr-trigger{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;',
      'border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;',
      'color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;',
      'cursor:pointer;transition:color .15s ease,border-color .15s ease,background-color .15s ease}',
      '.dsh-login-qr-trigger:hover,.dsh-login-qr-trigger:focus-visible{color:var(--dsw-alias-label-primary);',
      'border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);outline:none}',
      '.dsh-login-qr-glyph{flex:none;opacity:.85}',
      '.dsh-login-qr-backdrop{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;',
      'justify-content:center;padding:24px;pointer-events:auto;background:rgba(0,0,0,.45)}',
      '.dsh-login-qr-panel{width:min(420px,100%);max-height:calc(100vh - 48px);overflow:auto;display:flex;',
      'flex-direction:column;gap:12px;padding:20px;border:1px solid var(--dsw-alias-border-l1);',
      'border-radius:16px;background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-1));',
      'box-shadow:0 18px 48px rgba(0,0,0,.28);color:var(--dsw-alias-label-primary);outline:none}',
      '.dsh-login-qr-head{display:flex;align-items:center;justify-content:space-between;gap:12px}',
      '.dsh-login-qr-title{font-size:15px;font-weight:600}',
      '.dsh-login-qr-head-actions{display:flex;align-items:center;gap:4px}',
      '.dsh-login-qr-x{border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);',
      'font:inherit;font-size:12px;line-height:1;padding:6px 8px;cursor:pointer}',
      '.dsh-login-qr-x:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}',
      '.dsh-login-qr-body{display:flex;flex-direction:column;gap:12px}',
      '.dsh-login-qr-stage{position:relative;display:flex;align-items:center;justify-content:center;',
      'min-height:200px;padding:12px;border-radius:12px;background:var(--dsw-alias-bg-base)}',
      '.dsh-login-qr-img{display:block;width:min(320px,64vw);height:auto;border-radius:6px;',
      'image-rendering:pixelated;background:#fff}',
      '.dsh-login-qr-placeholder{color:var(--dsw-alias-label-tertiary);font-size:12px}',
      '.dsh-login-qr-hint{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}',
      '.dsh-login-qr-valid{margin:0;color:var(--dsw-alias-label-tertiary);font-size:11px}',
      '.dsh-login-qr-note{margin:0;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}',
      '.dsh-login-qr-detected{align-self:flex-start;padding:2px 0;border:0;background:transparent;',
      'color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;cursor:pointer;text-decoration:underline}',
      '.dsh-login-qr-detected:hover{color:var(--dsw-alias-label-primary)}',
      '.dsh-login-qr-settings{display:flex;flex-direction:column;gap:10px}',
      '.dsh-login-qr-field{display:flex;flex-direction:column;gap:4px}',
      '.dsh-login-qr-field-label{font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.dsh-login-qr-input{width:100%;padding:6px 8px;border:1px solid var(--dsw-alias-border-l1);',
      'border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);',
      'font:inherit;font-size:12px}',
      '.dsh-login-qr-textarea{font:12px/18px ui-monospace,SFMono-Regular,Menlo,monospace;resize:vertical}',
      '.dsh-login-qr-link{width:100%;padding:6px 8px;border:1px solid var(--dsw-alias-border-l1);',
      'border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);',
      'font:11px/16px ui-monospace,SFMono-Regular,Menlo,monospace}',
      '.dsh-login-qr-actions{display:flex;gap:8px;justify-content:flex-end}',
      '.dsh-login-qr-btn{padding:6px 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;',
      'background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer}',
      '.dsh-login-qr-btn:hover{background:var(--dsw-alias-bg-layer-2)}',
      '.dsh-login-qr-btn:disabled{opacity:.5;cursor:default}',
      // Inverted pair: label colour as fill, base colour as text — readable in both themes.
      '.dsh-login-qr-btn-strong{border-color:transparent;background:var(--dsw-alias-label-primary);',
      'color:var(--dsw-alias-bg-base)}',
      '.dsh-login-qr-btn-strong:hover{background:var(--dsw-alias-label-primary);opacity:.9}',
      '.dsh-login-qr-status{margin:0;font-size:12px;text-align:right;',
      'color:var(--dsw-alias-state-success-primary)}',
      '.dsh-login-qr-status-err{color:var(--dsw-alias-state-error-primary)}',
    ].join('');

    /* ------------------------------------------------------------------- plugin */

    return {
      inject: ['slots'],
      apply(ctx) {
        try {
          ctx.effect(() => installStyles(STYLE));
        } catch {
          installStyles(STYLE);
        }

        // The entry point lives next to the composer; the dialog itself is
        // registered in the frame-wide overlay layer so it is never clipped by
        // the docked composer.
        ctx.slots.inject('conversation.composer.dock', () =>
          ctx.slots.register({ name: 'conversation.composer.dock', id: 'login-qr', order: 5 }, Trigger),
        );
        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register({ name: 'shell.overlay', id: 'login-qr-dialog', order: 900 }, Dialog),
        );
      },
    };
  },
});

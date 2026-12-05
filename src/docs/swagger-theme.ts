// Swagger UI styles matching eino-web's MUI theme (src/providers/ThemeProvider.tsx there).
// Swagger UI's own dark mode adds html.dark-mode to <html>. Selectors start with html:root:root
// so they outrank Swagger UI's rules, including its dark mode ones, without !important. Colors
// that differ between modes are variables set on html and html.dark-mode.
const ui = 'html:root:root .swagger-ui';

const methods = {
  get: { light: '#2196f3', dark: '#64b5f6' },
  post: { light: '#4caf50', dark: '#81c784' },
  put: { light: '#ff9800', dark: '#ffb74d' },
  patch: { light: '#009688', dark: '#4db6ac' },
  delete: { light: '#f44336', dark: '#e57373' },
};

const methodRules = Object.entries(methods)
  .map(
    ([method, { light, dark }]) => `
html:root { --eino-${method}: ${light}; }
html.dark-mode:root { --eino-${method}: ${dark}; }
${ui} .opblock.opblock-${method} { --method: var(--eino-${method}); }`,
  )
  .join('\n');

export const swaggerUiCss = `
html:root {
  --eino-bg: #edf8ff;
  --eino-paper: #fff;
  --eino-primary: #2196f3;
  --eino-on-primary: #fff;
  --eino-text: rgba(0, 0, 0, 0.87);
  --eino-text-secondary: rgba(0, 0, 0, 0.6);
  --eino-divider: rgba(0, 0, 0, 0.12);
  --eino-hover: rgba(0, 0, 0, 0.04);
  --eino-code: #f5f7fa;
  --eino-appbar: #2196f3;
  --eino-appbar-shadow: 0 2px 4px -1px rgba(0, 0, 0, 0.2), 0 4px 5px 0 rgba(0, 0, 0, 0.14),
    0 1px 10px 0 rgba(0, 0, 0, 0.12);
  --eino-on-method: #fff;
  --eino-danger: ${methods.delete.light};
  --eino-shadow: 0 2px 1px -1px rgba(0, 0, 0, 0.2), 0 1px 1px 0 rgba(0, 0, 0, 0.14),
    0 1px 3px 0 rgba(0, 0, 0, 0.12);
  --eino-font: Roboto, 'Helvetica Neue', Arial, sans-serif;
  --eino-mono: 'Roboto Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  background: var(--eino-bg);
}

html.dark-mode:root {
  --eino-bg: #191b21;
  --eino-paper: #25272c;
  --eino-primary: #64b5f6;
  --eino-on-primary: #000;
  --eino-text: #fff;
  --eino-text-secondary: rgba(255, 255, 255, 0.7);
  --eino-divider: rgba(255, 255, 255, 0.12);
  --eino-hover: rgba(255, 255, 255, 0.08);
  --eino-code: #1e2026;
  --eino-appbar: #191b21;
  --eino-appbar-shadow: 0 1px 0 rgba(255, 255, 255, 0.12);
  --eino-on-method: #000;
  --eino-danger: ${methods.delete.dark};
  --eino-shadow: 0 2px 1px -1px rgba(0, 0, 0, 0.2), 0 1px 1px 0 rgba(0, 0, 0, 0.14),
    0 1px 3px 0 rgba(0, 0, 0, 0.12), inset 0 0 0 1px rgba(255, 255, 255, 0.05);
}

html:root body { background: var(--eino-bg); }

${methodRules}

${ui} {
  background: var(--eino-bg);
  color: var(--eino-text);
  font-family: var(--eino-font);
}

${ui},
${ui} .info .title,
${ui} .info p,
${ui} .info li,
${ui} .opblock-tag,
${ui} .opblock .opblock-summary-path,
${ui} .opblock .opblock-summary-description,
${ui} .opblock .opblock-section-header h4,
${ui} .opblock-description-wrapper p,
${ui} .opblock-external-docs-wrapper p,
${ui} .opblock-title_normal p,
${ui} .responses-inner h4,
${ui} .responses-inner h5,
${ui} .response-col_status,
${ui} .response-col_links,
${ui} .parameter__name,
${ui} .parameter__type,
${ui} .parameter__in,
${ui} .parameter__deprecated,
${ui} .prop-format,
${ui} table thead tr td,
${ui} table thead tr th,
${ui} .tab li,
${ui} label,
${ui} .btn,
${ui} .model-title,
${ui} section.models h4,
${ui} .renderedMarkdown p,
${ui} .markdown p,
${ui} .scheme-container .schemes > label,
${ui} .servers-title,
${ui} .dialog-ux .modal-ux-header h3,
${ui} .dialog-ux .modal-ux-content p,
${ui} .dialog-ux .modal-ux-content h4,
${ui} .auth-container h4,
${ui} .auth-container h6 {
  color: var(--eino-text);
  font-family: var(--eino-font);
}

${ui} .opblock .opblock-summary-path,
${ui} .opblock .opblock-summary-path__deprecated,
${ui} .parameter__name,
${ui} .response-col_status,
${ui} code,
${ui} .microlight,
${ui} .highlight-code pre {
  font-family: var(--eino-mono);
}

${ui} .parameter__in,
${ui} .parameter__type,
${ui} .prop-format,
${ui} .opblock .opblock-summary-description,
${ui} .info .base-url,
${ui} .response-col_description__inner p,
${ui} .opblock-tag small,
${ui} .opblock-tag small p {
  color: var(--eino-text-secondary);
}

${ui} a,
${ui} .info a,
${ui} .info .link,
${ui} .tab li button.tablinks,
${ui} .opblock-tag a.nostyle,
${ui} .opblock-tag a.nostyle span {
  color: var(--eino-primary);
}

${ui} .opblock-tag a.nostyle,
${ui} .opblock-tag a.nostyle span,
${ui} .opblock-summary-path a.nostyle,
${ui} .opblock-summary-path a.nostyle span { color: var(--eino-text); }

${ui} svg:not(:root) { fill: currentColor; }
${ui} .expand-operation svg,
${ui} .opblock-control-arrow svg,
${ui} .authorization__btn svg,
${ui} .models-control svg,
${ui} .model-toggle:after,
${ui} .opblock-tag svg { color: var(--eino-text-secondary); fill: var(--eino-text-secondary); opacity: 1; }

/* App bar */
${ui} .topbar {
  background: var(--eino-appbar);
  padding: 8px 0;
  box-shadow: var(--eino-appbar-shadow);
  position: sticky;
  top: 0;
  z-index: 10;
}
${ui} .topbar .link svg,
${ui} .topbar .link img { display: none; }
${ui} .topbar .link::after {
  content: 'Eino API';
  color: #fff;
  font-family: var(--eino-font);
  font-size: 22px;
  font-weight: 500;
  letter-spacing: 0.01em;
}
${ui} .topbar .topbar-wrapper { justify-content: space-between; }
${ui} .topbar .dark-mode-toggle button svg { fill: #fff; }

/* Header */
${ui} .information-container.wrapper { padding: 0 20px; }
${ui} .info { margin: 40px 0 24px; }
${ui} .info .title { font-size: 34px; font-weight: 400; }
${ui} .info .title small { background: var(--eino-text-secondary); top: -4px; }
${ui} .info .title small pre { color: var(--eino-paper); font-family: var(--eino-font); }
${ui} .info .title small.version-stamp { background: var(--eino-primary); }
${ui} .info .title small.version-stamp pre { color: var(--eino-on-primary); }

${ui} .scheme-container {
  background: transparent;
  box-shadow: none;
  margin: 0;
  padding: 0 0 8px;
}
${ui} .scheme-container .schemes { align-items: flex-end; }

/* Inputs */
${ui} select,
${ui} input[type='text'],
${ui} input[type='password'],
${ui} input[type='search'],
${ui} input[type='email'],
${ui} input[type='file'],
${ui} textarea,
${ui} .dialog-ux .modal-ux-content select {
  background: var(--eino-paper);
  color: var(--eino-text);
  border: 1px solid var(--eino-divider);
  border-radius: 4px;
  box-shadow: none;
  font-family: var(--eino-font);
}
${ui} select { background-image: none; padding: 8px 12px; }
${ui} textarea,
${ui} .body-param__text { background: var(--eino-code); color: var(--eino-text); font-family: var(--eino-mono); }
${ui} select:focus,
${ui} input:focus,
${ui} textarea:focus { outline: 2px solid var(--eino-primary); outline-offset: -1px; }
${ui} .parameters-col_description input,
${ui} .parameters-col_description select { max-width: 360px; }

/* Buttons */
${ui} .btn {
  border-radius: 4px;
  box-shadow: none;
  font-size: 14px;
  font-weight: 500;
  letter-spacing: 0.02857em;
  text-transform: uppercase;
  border: 1px solid var(--eino-divider);
  background: transparent;
  color: var(--eino-primary);
  padding: 6px 16px;
}
${ui} .btn:hover { background: var(--eino-hover); box-shadow: none; }
${ui} .btn.authorize,
${ui} .btn.try-out__btn,
${ui} .btn.cancel { border-color: var(--eino-primary); color: var(--eino-primary); }
${ui} .btn.authorize svg { fill: var(--eino-primary); }
${ui} .btn.execute,
${ui} .btn.modal-btn.auth.authorize {
  background: var(--eino-primary);
  border-color: var(--eino-primary);
  color: var(--eino-on-primary);
}
${ui} .btn.execute:hover,
${ui} .btn.modal-btn.auth.authorize:hover { filter: brightness(0.92); }
${ui} .btn.cancel { color: var(--eino-danger); border-color: var(--eino-danger); }
${ui} .btn-group { padding: 16px 20px; }

/* Tags */
${ui} .opblock-tag-section { margin-bottom: 8px; }
${ui} .opblock-tag {
  border-bottom: 1px solid var(--eino-divider);
  padding: 12px 8px;
  margin: 0 0 12px;
  font-size: 22px;
  font-weight: 500;
}
${ui} .opblock-tag:hover { background: var(--eino-hover); border-radius: 4px 4px 0 0; }
${ui} .opblock-tag small { font-size: 14px; font-weight: 400; padding: 0 16px; }

/* Operations */
${ui} .opblock {
  background: var(--eino-paper);
  border: none;
  border-left: 4px solid var(--method, var(--eino-primary));
  border-radius: 4px;
  box-shadow: var(--eino-shadow);
  margin: 0 0 10px;
}
${ui} .opblock .opblock-summary { border: none; padding: 8px 12px; }
${ui} .opblock .opblock-summary:hover { background: var(--eino-hover); }
${ui} .opblock.is-open .opblock-summary { border-bottom: 1px solid var(--eino-divider); }
${ui} .opblock .opblock-summary-method {
  background: var(--method, var(--eino-primary));
  color: var(--eino-on-method);
  border-radius: 4px;
  min-width: 72px;
  padding: 6px 0;
  font-family: var(--eino-font);
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.04em;
  text-shadow: none;
}
${ui} .opblock .opblock-summary-path { font-size: 15px; font-weight: 500; }
${ui} .opblock .opblock-summary-description { font-size: 14px; }
${ui} .opblock .opblock-section-header {
  background: transparent;
  box-shadow: none;
  border-bottom: 1px solid var(--eino-divider);
  min-height: 48px;
}
${ui} .opblock .opblock-section-header h4 { font-size: 15px; font-weight: 500; }
${ui} .opblock-body,
${ui} .opblock .opblock-body > .opblock-section-header,
${ui} .opblock-description-wrapper,
${ui} .opblock-external-docs-wrapper,
${ui} .opblock-title_normal,
${ui} .responses-inner,
${ui} .execute-wrapper { background: transparent; }
${ui} .opblock .authorization__btn.locked,
${ui} .opblock .authorization__btn.unlocked { opacity: 1; }
${ui} .opblock.opblock-deprecated { opacity: 0.7; }
${ui} .opblock .tab-header .tab-item.active h4 span:after { background: var(--method, var(--eino-primary)); }
${ui} .response-control-media-type--accept-controller select { border-color: var(--eino-primary); }
${ui} .response-control-media-type__accept-message { color: var(--eino-primary); }

/* Tables */
${ui} table thead tr td,
${ui} table thead tr th { border-bottom: 1px solid var(--eino-divider); font-weight: 500; }
${ui} .response-col_status { font-weight: 500; }
${ui} .parameters-col_name { width: 25%; }
${ui} .parameter__name.required:after,
${ui} .parameter__name.required span { color: var(--eino-danger); }
${ui} .tab li:first-of-type:after { background: var(--eino-divider); }
${ui} .tab li.active button.tablinks,
${ui} .tab li button.tablinks.active { color: var(--eino-text); font-weight: 500; }

/* Code */
${ui} .highlight-code > .microlight,
${ui} .microlight,
${ui} pre.microlight,
${ui} .curl-command .microlight,
${ui} .renderedMarkdown code,
${ui} .markdown code {
  background: var(--eino-code) !important;
  color: var(--eino-text) !important;
  border-radius: 4px;
}
${ui} .highlight-code > .microlight { border: 1px solid var(--eino-divider); }
${ui} .microlight span { color: inherit !important; }
${ui} .copy-to-clipboard,
${ui} .download-contents { background: var(--eino-paper); border-radius: 4px; }
${ui} .download-contents { color: var(--eino-text); }

/* Schemas */
${ui} section.models {
  background: var(--eino-paper);
  border: none;
  border-radius: 4px;
  box-shadow: var(--eino-shadow);
}
${ui} section.models.is-open h4 { border-bottom: 1px solid var(--eino-divider); }
${ui} section.models h4 { font-family: var(--eino-font); font-size: 20px; font-weight: 500; }
${ui} section.models .model-container { background: transparent; border-radius: 4px; }
${ui} section.models .model-container:hover { background: var(--eino-hover); }
${ui} .model-box,
${ui} .json-schema-2020-12,
${ui} .json-schema-2020-12-accordion,
${ui} .json-schema-2020-12-expand-deep-button { background: transparent; }
${ui} .json-schema-2020-12-head .json-schema-2020-12__title,
${ui} .json-schema-2020-12-property .json-schema-2020-12__title,
${ui} .json-schema-2020-12-keyword__name,
${ui} .json-schema-2020-12-accordion__icon svg,
${ui} .model,
${ui} .model-title,
${ui} .prop-name { color: var(--eino-text); fill: var(--eino-text); }
${ui} .json-schema-2020-12__attribute--primary,
${ui} .prop-type { color: var(--eino-primary); }
${ui} .json-schema-2020-12-keyword__value,
${ui} .json-schema-2020-12__attribute,
${ui} .json-schema-2020-12-expand-deep-button { color: var(--eino-text-secondary); }
${ui} .json-schema-2020-12__constraint {
  background: var(--eino-hover);
  color: var(--eino-text-secondary);
  border-radius: 4px;
}
${ui} .json-schema-2020-12-keyword--description p { color: var(--eino-text-secondary); }

/* Authorize dialog */
${ui} .dialog-ux .backdrop-ux { background: rgba(0, 0, 0, 0.5); }
${ui} .dialog-ux .modal-ux {
  background: var(--eino-paper);
  border: none;
  border-radius: 4px;
  box-shadow: 0 11px 15px -7px rgba(0, 0, 0, 0.2), 0 24px 38px 3px rgba(0, 0, 0, 0.14),
    0 9px 46px 8px rgba(0, 0, 0, 0.12);
  color: var(--eino-text);
}
${ui} .dialog-ux .modal-ux-header { border-bottom: 1px solid var(--eino-divider); }
${ui} .dialog-ux .modal-ux-header .close-modal svg { fill: var(--eino-text-secondary); }
${ui} .auth-container { border-bottom: 1px solid var(--eino-divider); }
${ui} .auth-container .wrapper { padding: 0; }

${ui} .loading-container .loading:after { color: var(--eino-text-secondary); }
${ui} .errors-wrapper { border-radius: 4px; }
`;

// eino-web's public/icon.svg, black on light and white on dark system themes.
const einoIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 436 512">
<style>path { fill: black; } @media (prefers-color-scheme: dark) { path { fill: white; } }</style>
<path fill-rule="evenodd" d="M404.750,296.922 C393.891,296.922 384.125,302.359 375.453,313.203 C350.125,345.750 327.875,368.891 308.719,382.641 C289.547,396.391 265.141,403.250 235.485,403.250 C194.250,403.250 164.953,386.625 147.594,353.344 C233.672,332.375 294.610,303.984 330.422,268.172 C366.219,232.375 384.125,189.516 384.125,139.594 C384.125,96.922 371.453,63.109 346.141,38.156 C320.828,13.203 287.188,0.719 245.250,0.719 C198.219,0.719 156.094,13.391 118.844,38.703 C81.594,64.016 52.469,98.203 31.500,141.234 C10.532,184.266 0.047,230.734 0.047,280.641 C0.047,351.547 19.203,407.781 57.547,449.375 C95.875,490.969 149.766,511.750 219.203,511.750 C264.766,511.750 304.016,503.078 336.922,485.719 C369.828,468.359 396.422,444.125 416.672,413.016 C428.969,394.219 435.125,371.797 435.125,345.750 C435.125,330.562 432.407,318.641 426.985,309.953 C421.547,301.266 414.141,296.922 404.750,296.922 L404.750,296.922 ZM226.797,107.047 C239.813,107.047 250.125,111.219 257.719,119.531 C265.313,127.844 269.125,138.875 269.125,152.625 C269.125,179.391 256.828,202.891 232.235,223.141 C207.641,243.391 174.000,258.594 131.328,268.719 L131.328,266.547 C131.328,222.422 140.547,184.812 158.985,153.703 C177.422,122.609 200.032,107.047 226.797,107.047 L226.797,107.047 Z"/>
</svg>`;

export const swaggerUiFavicon = `data:image/svg+xml,${encodeURIComponent(einoIcon)}`;

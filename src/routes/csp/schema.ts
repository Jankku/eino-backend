import { z } from 'zod';

const MAX_REPORTS_PER_REQUEST = 20;

const httpUrl = z.url({ protocol: /^https?$/ }).transform((value) => new URL(value));

// Query strings and fragments can carry tokens, such as in password reset links.
const withoutQuery = (url: URL) => url.origin + url.pathname;

// Violations caused by browser extensions are not actionable.
const extensionUrl = z.url({
  protocol:
    /^(?:chrome-extension|moz-extension|safari-extension|safari-web-extension|webkit-masked-url)$/,
});

// Blocked resources and source files are URLs, or keywords such as inline, eval or data.
const resource = z
  .union([
    extensionUrl.transform(() => ({ extension: true }) as const),
    httpUrl.transform((url) => ({ extension: false, value: withoutQuery(url) }) as const),
    z.url().transform((value) => ({ extension: false, value: new URL(value).protocol }) as const),
    z
      .string()
      .max(64)
      .transform((value) => ({ extension: false, value }) as const),
  ])
  .optional();

const directive = z.string().max(64);
const position = z.int().nonnegative().optional();
const disposition = z.enum(['enforce', 'report']).default('enforce');

const violationSchema = z.object({
  documentUrl: httpUrl,
  blockedUrl: resource,
  directive: directive.optional(),
  sourceFile: resource,
  line: position,
  column: position,
  disposition,
});

const toViolation = ({
  documentUrl,
  blockedUrl,
  sourceFile,
  ...rest
}: z.output<typeof violationSchema>) =>
  blockedUrl?.extension || sourceFile?.extension
    ? []
    : [
        {
          ...rest,
          documentHost: documentUrl.hostname,
          documentUrl: withoutQuery(documentUrl),
          blockedUrl: blockedUrl?.value,
          sourceFile: sourceFile?.value,
        },
      ];

// Reporting API (report-to): application/reports+json, an array of reports.
const reportingApiSchema = z
  .array(
    z.union([
      z.object({
        type: z.literal('csp-violation'),
        body: z
          .object({
            documentURL: violationSchema.shape.documentUrl,
            blockedURL: violationSchema.shape.blockedUrl,
            effectiveDirective: violationSchema.shape.directive,
            sourceFile: violationSchema.shape.sourceFile,
            lineNumber: violationSchema.shape.line,
            columnNumber: violationSchema.shape.column,
            disposition: violationSchema.shape.disposition,
          })
          .transform((body) => ({
            documentUrl: body.documentURL,
            blockedUrl: body.blockedURL,
            directive: body.effectiveDirective,
            sourceFile: body.sourceFile,
            line: body.lineNumber,
            column: body.columnNumber,
            disposition: body.disposition,
          })),
      }),
      // Other report types, and violations the first option rejects, are ignored.
      z.object({ type: z.string() }),
    ]),
  )
  .max(MAX_REPORTS_PER_REQUEST)
  .transform((reports) =>
    reports.flatMap((report) => ('body' in report ? toViolation(report.body) : [])),
  );

// Legacy report-uri: application/csp-report, a single report.
const reportUriSchema = z
  .object({
    'csp-report': z.object({
      'document-uri': violationSchema.shape.documentUrl,
      'blocked-uri': violationSchema.shape.blockedUrl,
      'effective-directive': violationSchema.shape.directive,
      // Older browsers send the whole directive, such as "script-src 'self'".
      'violated-directive': z
        .string()
        .max(2048)
        .transform((value) => value.split(' ')[0])
        .pipe(directive)
        .optional(),
      'source-file': violationSchema.shape.sourceFile,
      'line-number': violationSchema.shape.line,
      'column-number': violationSchema.shape.column,
      disposition: violationSchema.shape.disposition,
    }),
  })
  .transform(({ 'csp-report': report }) =>
    toViolation({
      documentUrl: report['document-uri'],
      blockedUrl: report['blocked-uri'],
      directive: report['effective-directive'] ?? report['violated-directive'],
      sourceFile: report['source-file'],
      line: report['line-number'],
      column: report['column-number'],
      disposition: report.disposition,
    }),
  );

export const cspReportSchema = z.union([reportingApiSchema, reportUriSchema]);

export type CspViolation = z.output<typeof cspReportSchema>[number];

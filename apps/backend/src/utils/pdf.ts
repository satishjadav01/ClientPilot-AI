import type { StructuredAuditReportDTO } from '@clientpilot/shared';

function escapePdfText(input: string): string {
  return input
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars = 88): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length <= maxChars) {
      current = (current + ' ' + word).trim();
    } else {
      if (current) lines.push(current);
      current = word.slice(0, maxChars);
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates a valid multi-page PDF 1.4 document for a structured website audit report.
 */
export function buildWebsiteAuditPdf(report: StructuredAuditReportDTO): Buffer {
  const rawLines: Array<{ text: string; bold?: boolean }> = [];

  const pushHeading = (title: string) => {
    rawLines.push({ text: '' });
    rawLines.push({ text: title, bold: true });
  };
  const pushLine = (text: string) => {
    for (const wrapped of wrapText(text, 88)) {
      rawLines.push({ text: wrapped });
    }
  };

  rawLines.push({ text: `Website Audit Report - ${report.companyName}`, bold: true });
  pushLine(`URL: ${report.url}`);
  pushLine(`Status: ${report.status} | Audited At: ${report.auditedAt}`);
  pushLine(`Cited URLs: ${report.citedUrls.join(', ')}`);
  pushLine(report.performanceDisclaimer);

  pushHeading('1. Website Overview');
  pushLine(JSON.stringify(report.sections.websiteOverview));

  pushHeading('2. Design Observations');
  pushLine(JSON.stringify(report.sections.designObservations));

  pushHeading('3. Mobile Responsiveness');
  pushLine(JSON.stringify(report.sections.mobileResponsiveness));

  pushHeading('4. Performance Observations');
  pushLine(JSON.stringify(report.sections.performanceObservations));

  pushHeading('5. SEO Observations');
  pushLine(JSON.stringify(report.sections.seoObservations));

  pushHeading('6. Accessibility Observations');
  pushLine(JSON.stringify(report.sections.accessibilityObservations));

  pushHeading('7. Technology Detection');
  if (report.sections.technologyDetection.length === 0) {
    pushLine('No technologies recorded.');
  } else {
    for (const tech of report.sections.technologyDetection) {
      pushLine(
        `- ${tech.name} (${tech.category}) | Source: ${tech.source} | Confidence: ${tech.confidence}${
          tech.indicatorOnly ? ' [Indicator Only]' : ''
        }`
      );
    }
  }

  pushHeading('8. Missing Functionality');
  if (report.sections.missingFunctionality.length === 0) {
    pushLine('No missing functionality gaps recorded.');
  } else {
    for (const item of report.sections.missingFunctionality) {
      pushLine(`- ${item}`);
    }
  }

  pushHeading('9. Potential Development Opportunities');
  if (report.sections.potentialDevelopmentOpportunities.length === 0) {
    pushLine('No opportunities recorded.');
  } else {
    for (const opp of report.sections.potentialDevelopmentOpportunities) {
      pushLine(`- [${opp.impact}] ${opp.title}: ${opp.recommendation}`);
    }
  }

  pushHeading('10. Suggested Improvements');
  if (report.sections.suggestedImprovements.length === 0) {
    pushLine('No improvements recorded.');
  } else {
    for (const imp of report.sections.suggestedImprovements) {
      pushLine(`- [${imp.priority}] ${imp.title}: ${imp.recommendation}`);
    }
  }

  // Paginate lines (46 lines per page)
  const linesPerPage = 46;
  const pages: Array<Array<{ text: string; bold?: boolean }>> = [];
  for (let i = 0; i < rawLines.length; i += linesPerPage) {
    pages.push(rawLines.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) pages.push([{ text: 'Website Audit Report', bold: true }]);

  const objects: string[] = [];
  const addObj = (body: string): number => {
    objects.push(body);
    return objects.length;
  };

  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  const pageIds: number[] = [];
  const pagesPlaceholderIdx = objects.length;
  objects.push(''); // placeholder for /Pages

  for (const pageLines of pages) {
    const streamParts = ['BT', '/F1 10 Tf', '50 760 Td'];
    let first = true;
    for (const line of pageLines) {
      const fontTag = line.bold ? '/F2 11 Tf' : '/F1 10 Tf';
      if (!first) streamParts.push('0 -15 Td');
      first = false;
      streamParts.push(`${fontTag} (${escapePdfText(line.text)}) Tj`);
    }
    streamParts.push('ET');
    const streamContent = streamParts.join('\n');
    const contentId = addObj(
      `<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream`
    );
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesPlaceholderIdx + 1} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[pagesPlaceholderIdx] = `<< /Type /Pages /Kids [${pageIds
    .map((id) => `${id} 0 R`)
    .join(' ')}] /Count ${pageIds.length} >>`;

  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesPlaceholderIdx + 1} 0 R >>`);

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildOvertimePdf } from './overtime-pdf';
import type { OvertimeRecord } from './overtime';

export function overtimeMailPdf(record: OvertimeRecord) {
  const pdf = buildOvertimePdf(record, {
    font: readFileSync(join(process.cwd(), 'public/fonts/NotoSans-Regular.ttf')).toString('base64'),
    logo: readFileSync(join(process.cwd(), 'public/MEDEF_LOGO.png')).toString('base64'),
  }, true);
  return Buffer.from(pdf.output('arraybuffer'));
}

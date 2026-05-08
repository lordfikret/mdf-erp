
'use server';

import { render } from '@react-email/components';
import { KapsulReportEmail, type KapsulReportEmailProps } from '@/app/(dashboard)/subscriptions/kapsul-report-email';
import { htmlToText } from 'html-to-text';
import { sendTestEmail as sendEmail } from '@/app/(dashboard)/subscriptions/actions';

type ReportPayload = {
  reportData: any[];
  reportTotals: any;
  packageTotals: any;
  // Add any other data needed for the email template
}

export async function getReportHtmlForKapsul(payload: ReportPayload) {
    const { reportData, reportTotals, packageTotals } = payload;
    const reportDate = new Date().toLocaleDateString('tr-TR');
    
    // Construct the data in the exact shape KapsulReportEmailProps expects
    const emailProps: KapsulReportEmailProps = {
        reportDate: reportDate,
        data: {
          reportData: reportData, // Pass the array of rows
          totals: reportTotals,
          packageTotals: packageTotals,
        }
    };
    
    const html = await render(<KapsulReportEmail {...emailProps} />);
    const text = htmlToText(html);
    
    return { html, text };
}

export async function sendTestEmail(payload: { to: string[], subject: string, html: string, text: string }) {
    return sendEmail(payload);
}

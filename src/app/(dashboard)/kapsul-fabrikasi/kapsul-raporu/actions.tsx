
'use server';

import { render } from '@react-email/components';
import { KapsulReportEmail, type KapsulReportEmailProps } from '@/app/(dashboard)/subscriptions/kapsul-report-email';
import { htmlToText } from 'html-to-text';
import { sendTestEmail as sendEmail } from '@/app/(dashboard)/subscriptions/actions';

type ReportPayload = {
  reportData: any;
  reportTotals: any;
  packageTotals: any;
}

export async function getReportHtmlForKapsul(payload: ReportPayload) {
    const { reportData, reportTotals, packageTotals } = payload;
    const reportDate = new Date().toLocaleDateString('tr-TR');
    
    // The data structure for the email component might be different.
    // We need to adapt the data from kapsul-raporu page to fit KapsulReportEmailProps.
    // This is a placeholder adaptation. You may need to adjust it based on the actual structure.
    const emailData = {
        departments: reportData.departments, // This assumes reportData has a departments structure
        allMetricNames: reportData.allMetricNames, // This assumes reportData has this structure
        totals: reportTotals,
        packageTotals: packageTotals,
    };
    
    const html = render(<KapsulReportEmail reportDate={reportDate} data={emailData as any} />);
    const text = htmlToText(html);
    
    return { html, text };
}

export async function sendTestEmail(payload: { to: string[], subject: string, html: string, text: string }) {
    return sendEmail(payload);
}

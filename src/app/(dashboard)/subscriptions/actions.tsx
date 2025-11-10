
'use server';

import { Resend } from 'resend';
import { render } from '@react-email/components';
import { DailyReportEmail } from './daily-report-email';
import { KapsulReportEmail } from './kapsul-report-email';
import { htmlToText } from 'html-to-text';

const resend = new Resend(process.env.RESEND_API_KEY);

type SendEmailPayload = {
    to: string[];
    subject: string;
    html: string;
    text: string;
}

export async function sendTestEmail(payload: SendEmailPayload) {
  try {
    const { data, error } = await resend.emails.send({
      from: 'Medefence Rapor <rapor@resend.dev>', // This must be a verified domain in Resend
      to: payload.to,
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
    });

    if (error) {
      console.error("Resend error:", error);
      throw new Error(error.message);
    }

    return data;
  } catch (error) {
    console.error("Failed to send email:", error);
    throw error;
  }
}


export async function getReportHtml(payload: { reportType: string; timeRange: 'Günlük' | 'Haftalık' | 'Aylık', data: any }) {
    
    let html = '';
    let text = '';
    const reportDate = new Date().toLocaleDateString('tr-TR');

    switch (payload.reportType) {
        case 'Kapsül Raporu':
            html = render(
                <KapsulReportEmail 
                    reportDate={reportDate} 
                    reportData={payload.data.reportData}
                    reportTotals={payload.data.reportTotals}
                    packageTotals={payload.data.packageTotals}
                    departments={payload.data.departments}
                    machinesByDepartment={payload.data.machinesByDepartment}
                />
            );
            break;
        case 'Arıza Raporu':
        case 'Sevkiyat Raporu':
        default:
            const mockData = {
                reportDate: reportDate,
                totalProduction: 1250000,
                totalScrap: 15200,
                efficiency: 98.8,
                topPerformers: [
                    { name: 'Makine 5', production: 85000 },
                    { name: 'Makine 2', production: 82500 },
                ],
            };
            html = render(<DailyReportEmail data={mockData} />);
            break;
    }
    
    text = htmlToText(html);
    return { html, text };
}


'use server';

import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

type SendEmailPayload = {
    to: string[];
    subject: string;
    text: string;
}

export async function sendTestEmail(payload: SendEmailPayload) {
  try {
    const { data, error } = await resend.emails.send({
      from: 'Medefence Rapor <rapor@resend.dev>', // This must be a verified domain in Resend
      to: payload.to,
      subject: payload.subject,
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

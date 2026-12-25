import { Injectable } from '@nestjs/common';
import { ExternalHttpService } from './common/external-http.service';

export type EmailResult = { sent: boolean; id?: string; reason?: string };

@Injectable()
export class EmailService {
  constructor(private readonly http: ExternalHttpService) {}
  private config() {
    const apiKey = process.env.EMAIL_API_KEY || '';
    const base = (process.env.EMAIL_API_BASE_URL || 'https://api.resend.com').replace(/\/$/, '');
    const from = process.env.EMAIL_FROM || 'Signeva <notifications@signeva.local>';
    return { apiKey, base, from };
  }

  configured() { return !!process.env.EMAIL_API_KEY; }

  private async send(to: string[], subject: string, text: string, html: string, attachments?: { filename: string; content: string }[]): Promise<EmailResult> {
    const { apiKey, base, from } = this.config();
    if (!apiKey) return { sent: false, reason: 'EMAIL_API_KEY is not configured' };
    if (!to.length) return { sent: false, reason: 'No recipients' };
    try {
      const res = await this.http.fetch('email-provider', `${base}/emails`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from, to, subject, text, html,
          ...(attachments?.length ? { attachments: attachments.map(a => ({ filename: a.filename, content: Buffer.from(a.content, 'utf8').toString('base64') })) } : {})
        })
      }, 15000);
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok) return { sent: false, reason: String(data.message || data.error || ('Email provider returned HTTP ' + res.status)).slice(0, 200) };
      return { sent: true, id: data.id };
    } catch (error: any) {
      return { sent: false, reason: String(error?.message || 'Email delivery failed').slice(0, 200) };
    }
  }

  async sendInvitation(input: { to: string; organizationName: string; role: string; inviteLink: string }): Promise<EmailResult> {
    const subject = `You are invited to ${input.organizationName} on Signeva`;
    const text = `You have been invited to join the workspace "${input.organizationName}" as ${input.role}.\n\nAccept the invitation: ${input.inviteLink}\n\nThis link expires in 7 days.`;
    const html = `<p>You have been invited to join the workspace <b>${this.escape(input.organizationName)}</b> as <b>${this.escape(input.role)}</b>.</p><p><a href="${this.escape(input.inviteLink)}">Accept the invitation</a></p><p>This link expires in 7 days.</p>`;
    return this.send([input.to], subject, text, html);
  }

  async sendReport(input: { to: string[]; subject: string; text: string; filename?: string; csv?: string }): Promise<EmailResult> {
    const html = `<p>${this.escape(input.text).replace(/\n/g, '<br>')}</p>`;
    return this.send(input.to, input.subject, input.text, html, input.filename && input.csv ? [{ filename: input.filename, content: input.csv }] : undefined);
  }

  private escape(value: string) {
    return String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}

export interface EmailProvider {
  sendOtpEmail(email: string, otp: string): Promise<void>;
  sendEmail(to: string, subject: string, html: string, text?: string): Promise<void>;
}

export function buildVerificationEmail(verifyUrl: string, name: string): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(name || 'Athlete');
  const safeUrl = escapeHtml(verifyUrl);
  return {
    subject: 'Verify your SmashLive email address',
    html: `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body style="font-family:Arial,sans-serif;background:#f4f4f5;padding:32px;margin:0">
  <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;border-top:4px solid #0EA5E9">
    <div style="margin-bottom:20px">
      <span style="font-size:20px;font-weight:800;color:#0B1F3A">Smash<span style="color:#0EA5E9">Live</span></span>
    </div>
    <h2 style="color:#0B1F3A;margin:0 0 10px 0;font-size:20px">Verify your email</h2>
    <p style="color:#475569;margin:0 0 24px 0;font-size:14px;line-height:1.5">
      Hi ${safeName}, confirm your email address to activate your free SmashLive player account. This link expires in 24 hours.
    </p>
    <p style="margin:0 0 24px 0;text-align:center">
      <a href="${safeUrl}" style="display:inline-block;background:#0B1F3A;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:8px">
        Verify Email Address
      </a>
    </p>
    <p style="color:#64748b;font-size:12px;margin:0 0 8px 0;word-break:break-all">
      If the button doesn’t work, copy and paste this link:<br>${safeUrl}
    </p>
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0">
    <p style="color:#94a3b8;font-size:11px;margin:0">If you did not create a SmashLive account, you can safely ignore this email.</p>
  </div>
</body>
</html>`,
    text: `Hi ${name || 'Athlete'},\n\nVerify your SmashLive email address by visiting:\n${verifyUrl}\n\nThis link expires in 24 hours.\n\nIf you did not create a SmashLive account, ignore this email.`,
  };
}

export function buildPasswordResetEmail(resetUrl: string, name: string): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(name || 'Athlete');
  const safeUrl = escapeHtml(resetUrl);
  return {
    subject: 'Reset your SmashLive password',
    html: `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body style="font-family:Arial,sans-serif;background:#f4f4f5;padding:32px;margin:0">
  <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;border-top:4px solid #0EA5E9">
    <div style="margin-bottom:20px">
      <span style="font-size:20px;font-weight:800;color:#0B1F3A">Smash<span style="color:#0EA5E9">Live</span></span>
    </div>
    <h2 style="color:#0B1F3A;margin:0 0 10px 0;font-size:20px">Reset your password</h2>
    <p style="color:#475569;margin:0 0 24px 0;font-size:14px;line-height:1.5">
      Hi ${safeName}, we received a request to reset your SmashLive password. This link is single-use and expires in 30 minutes.
    </p>
    <p style="margin:0 0 24px 0;text-align:center">
      <a href="${safeUrl}" style="display:inline-block;background:#0B1F3A;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:8px">
        Reset Password
      </a>
    </p>
    <p style="color:#64748b;font-size:12px;margin:0 0 8px 0;word-break:break-all">
      If the button doesn’t work, copy and paste this link:<br>${safeUrl}
    </p>
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0">
    <p style="color:#94a3b8;font-size:11px;margin:0">If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.</p>
  </div>
</body>
</html>`,
    text: `Hi ${name || 'Athlete'},\n\nReset your SmashLive password using this single-use link (expires in 30 minutes):\n${resetUrl}\n\nIf you did not request this, ignore this email.`,
  };
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Brevo (Sendinblue) HTTP API provider.
 * Uses HTTPS port 443 — never blocked by cloud providers.
 * API docs: https://developers.brevo.com/reference/sendtransacemail
 */
export class BrevoEmailProvider implements EmailProvider {
  private readonly apiKey: string;
  private readonly from: string;
  private readonly fromName: string;
  private readonly otpTtlMinutes: number;

  constructor(apiKey: string, from: string, fromName: string, otpTtlMinutes: number) {
    this.apiKey = apiKey;
    this.from = from;
    this.fromName = fromName;
    this.otpTtlMinutes = otpTtlMinutes;
  }

  async sendOtpEmail(email: string, otp: string): Promise<void> {
    await this.sendEmail(email, 'Your SmashLive Verification Code', this.buildHtml(otp), this.buildText(otp));
    console.log(`[Email] OTP sent via Brevo`);
  }

  async sendEmail(email: string, subject: string, html: string, text?: string): Promise<void> {
    let res: Response;
    try {
      res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': this.apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: this.fromName, email: this.from },
          to: [{ email }],
          subject,
          htmlContent: html,
          ...(text ? { textContent: text } : {}),
        }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err: unknown) {
      const name = err instanceof Error ? err.name : 'Error';
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[Email] Brevo network/timeout error (${name}): ${msg}`);
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new Error('Email service timed out. Please try again in a moment.');
      }
      throw new Error('Email service is temporarily unreachable. Please try again shortly.');
    }

    if (!res.ok) {
      const body = await res.text().catch(() => '(unreadable)');
      console.error(`[Email] Brevo error ${res.status}: ${body}`);
      if (res.status === 401 || res.status === 403) {
        throw new Error('Email service authentication failed. Please contact support.');
      }
      throw new Error('Unable to send email. Please try again.');
    }
  }

  private buildHtml(otp: string): string {
    return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body style="font-family:Arial,sans-serif;background:#f4f4f4;padding:32px;margin:0">
  <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;border-top:4px solid #0EA5E9">
    <div style="margin-bottom:24px">
      <span style="font-size:22px;font-weight:900;color:#0B1F3A">Smash<span style="color:#0EA5E9">Live</span></span>
    </div>
    <h2 style="color:#0B1F3A;margin:0 0 8px 0;font-size:20px">Verify Your Identity</h2>
    <p style="color:#555;margin:0 0 24px 0;font-size:14px">Your SmashLive verification code expires in ${this.otpTtlMinutes} minutes.</p>
    <div style="background:#F0F9FF;border:2px solid #0EA5E9;border-radius:12px;padding:24px;text-align:center;margin-bottom:24px">
      <p style="margin:0 0 8px 0;color:#0B1F3A;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase">Your OTP Code</p>
      <p style="margin:0;font-size:42px;font-weight:900;letter-spacing:12px;color:#0EA5E9;font-family:monospace">${otp}</p>
    </div>
    <p style="color:#aaa;font-size:12px;margin:0">If you did not request this, ignore this email.</p>
    <hr style="border:none;border-top:1px solid #eee;margin:20px 0">
    <p style="color:#aaa;font-size:11px;margin:0;text-align:center">© SmashLive — The Badminton Network</p>
  </div>
</body>
</html>`;
  }

  private buildText(otp: string): string {
    return `SmashLive Verification Code\n\nYour OTP: ${otp}\n\nExpires in ${this.otpTtlMinutes} minutes.\n\nIf you did not request this, ignore this email.`;
  }
}

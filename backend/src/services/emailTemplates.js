const PURPOSE_COPY = {
  signup: {
    subject: 'Verify your LumenDx account',
    heading: 'Confirm your email address',
    intro: 'Welcome to LumenDx! Use the verification code below to activate your account.',
  },
  reset: {
    subject: 'Your LumenDx password reset code',
    heading: 'Reset your password',
    intro: 'We received a request to reset your LumenDx password. Use the code below to continue.',
  },
};

function otpEmail({ name, code, purpose, expiresInMinutes }) {
  const copy = PURPOSE_COPY[purpose];
  const html = `
  <div style="background:#f3f7fb;padding:32px 12px;font-family:Segoe UI,Arial,sans-serif;color:#0f2a43">
    <table role="presentation" width="100%" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e3ebf3">
      <tr><td style="background:linear-gradient(135deg,#0ea5a4,#2563eb);padding:22px 28px;color:#fff">
        <div style="font-size:22px;font-weight:700;letter-spacing:.3px">LumenDx</div>
        <div style="font-size:12px;opacity:.9">Illuminating every scan</div>
      </td></tr>
      <tr><td style="padding:28px">
        <h2 style="margin:0 0 12px;font-size:20px">${copy.heading}</h2>
        <p style="margin:0 0 18px;line-height:1.6">Hello ${name || 'there'},<br/>${copy.intro}</p>
        <div style="text-align:center;margin:24px 0">
          <span style="display:inline-block;font-size:32px;letter-spacing:10px;font-weight:700;background:#eef6ff;color:#1d4ed8;padding:14px 22px;border-radius:10px;border:1px dashed #93c5fd">${code}</span>
        </div>
        <p style="margin:0 0 8px;font-size:14px;color:#475569">This code expires in ${expiresInMinutes} minutes. Never share it with anyone.</p>
        <p style="margin:0;font-size:13px;color:#64748b">If you did not request this, you can safely ignore this email.</p>
      </td></tr>
      <tr><td style="background:#f8fafc;padding:14px 28px;font-size:12px;color:#94a3b8">&copy; ${new Date().getFullYear()} LumenDx &middot; AI-assisted medical imaging</td></tr>
    </table>
  </div>`;
  const text = `${copy.heading}\n\nHello ${name || 'there'},\n${copy.intro}\n\nYour code: ${code}\nIt expires in ${expiresInMinutes} minutes.`;
  return { subject: copy.subject, html, text };
}

module.exports = { otpEmail };

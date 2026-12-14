import nodemailer from "nodemailer";

export interface ReceiptPick {
  categoryTitle: string;
  nomineeName: string;
  nomineeRoom: string;
  secondNomineeName?: string | null;
  secondNomineeRoom?: string | null;
}

function getTransporter() {
  const host = process.env.SMTP_SERVER;
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_LOGIN;
  const pass = process.env.SMTP_KEY;

  if (!host || !user || !pass) {
    throw new Error("Missing SMTP configuration (SMTP_SERVER, SMTP_LOGIN, SMTP_KEY)");
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

function getFromAddress(): string {
  return process.env.EMAIL_FROM || process.env.SMTP_LOGIN || "Molave Happy Hour <no-reply@example.com>";
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatManilaTime(iso: string): string {
  try {
    return (
      new Intl.DateTimeFormat("en-PH", {
        timeZone: "Asia/Manila",
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(iso)) + " PHT"
    );
  } catch {
    return iso;
  }
}

export async function sendVerificationCodeEmail(params: {
  to: string;
  code: string;
  surveyTitle: string;
  semesterLabel: string;
}) {
  const transporter = getTransporter();
  const { to, code, surveyTitle, semesterLabel } = params;

  const subject = `${code} is your ${surveyTitle} verification code`;
  const text = [
    `${surveyTitle} (${semesterLabel})`,
    "",
    `Your verification code: ${code}`,
    "",
    "Enter this 6-digit code to sign in and cast your ballot.",
    "This code expires in 10 minutes. One ballot per email only.",
    "",
    "If you didn't request this code, you can ignore this email.",
  ].join("\n");

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#FAFAFA;color:#111111;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #DEDEDE;border-radius:6px;">
      <tr>
        <td style="padding:28px 28px 24px 28px;">
          <p style="margin:0 0 6px 0;font-size:12px;color:#595959;letter-spacing:0.04em;text-transform:uppercase;">${escapeHtml(semesterLabel)}</p>
          <h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.25;font-weight:600;color:#111111;">${escapeHtml(surveyTitle)}</h1>
          <p style="margin:0 0 16px 0;font-size:15px;line-height:1.5;color:#404040;">Use the verification code below to sign in and submit your ballot. Each email address can vote once.</p>
          <div style="margin:20px 0;padding:18px 20px;background:#FAFAFA;border:1px solid #DEDEDE;border-radius:6px;text-align:center;">
            <span style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:0.25em;color:#111111;">${escapeHtml(code)}</span>
          </div>
          <p style="margin:0;font-size:13px;line-height:1.5;color:#595959;">This code expires in 10 minutes. If you did not request this, you can safely ignore this message.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  await transporter.sendMail({
    from: getFromAddress(),
    to,
    subject,
    text,
    html,
  });
}

export async function sendVoteReceiptEmail(params: {
  to: string;
  surveyTitle: string;
  semesterLabel: string;
  submissionId: string;
  submittedAt: string;
  roomNo: string;
  voterRole: "freshman" | "bigbrod";
  weightedScoring?: boolean;
  picks: ReceiptPick[];
}) {
  const transporter = getTransporter();
  const {
    to,
    surveyTitle,
    semesterLabel,
    submissionId,
    submittedAt,
    roomNo,
    voterRole,
    weightedScoring = false,
    picks,
  } = params;

  const refCode = submissionId.slice(0, 8).toUpperCase();
  const roleLabel = voterRole === "freshman" ? "Freshman" : "Bigbrod";
  const timeStr = formatManilaTime(submittedAt);
  const subject = `Receipt: ${surveyTitle} (${refCode})`;

  const textLines = [
    `${surveyTitle} — Voting Receipt`,
    `${semesterLabel}`,
    "",
    `Reference: ${refCode}`,
    `Email: ${to}`,
    `Your current Room: Room ${roomNo}`,
    `Role: ${roleLabel}`,
    `Submitted: ${timeStr}`,
    "",
    `Your Selections (${picks.length}):`,
    ...picks.map((p, i) => {
      const first = weightedScoring
        ? `1st (2 pts): ${p.nomineeName} (Room ${p.nomineeRoom})`
        : `${p.nomineeName} (Room ${p.nomineeRoom})`;
      const second =
        weightedScoring && p.secondNomineeName
          ? ` | 2nd (1 pt): ${p.secondNomineeName} (Room ${p.secondNomineeRoom ?? "-"})`
          : "";
      return `${i + 1}. ${p.categoryTitle}: ${first}${second}`;
    }),
    "",
    "Only one ballot per email is accepted. Keep this email as your confirmation.",
  ];

  const rowsHtml = picks
    .map((p, i) => {
      const firstLine = weightedScoring
        ? `<span style="display:inline-block;font-size:11px;font-weight:600;color:#FFFFFF;background:#111111;border-radius:3px;padding:1px 5px;margin-right:4px;">1st · 2pt</span>${escapeHtml(p.nomineeName)} <span style="font-size:12px;font-weight:400;color:#595959;">(Room ${escapeHtml(p.nomineeRoom)})</span>`
        : `${escapeHtml(p.nomineeName)}<br /><span style="font-size:12px;font-weight:400;color:#595959;">Room ${escapeHtml(p.nomineeRoom)}</span>`;
      const secondLine =
        weightedScoring && p.secondNomineeName
          ? `<div style="margin-top:4px;font-weight:500;"><span style="display:inline-block;font-size:11px;font-weight:600;color:#FFFFFF;background:#1D4ED8;border-radius:3px;padding:1px 5px;margin-right:4px;">2nd · 1pt</span>${escapeHtml(p.secondNomineeName)} <span style="font-size:12px;font-weight:400;color:#595959;">(Room ${escapeHtml(p.secondNomineeRoom ?? "-")})</span></div>`
          : "";

      return `<tr>
        <td style="padding:10px 8px 10px 0;border-bottom:1px solid #EEEEEE;font-size:13px;color:#595959;vertical-align:top;width:28px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;">${String(i + 1).padStart(2, "0")}</td>
        <td style="padding:10px 12px 10px 0;border-bottom:1px solid #EEEEEE;font-size:14px;color:#111111;vertical-align:top;">${escapeHtml(p.categoryTitle)}</td>
        <td style="padding:10px 0;border-bottom:1px solid #EEEEEE;font-size:14px;color:#111111;font-weight:600;vertical-align:top;text-align:right;">
          ${firstLine}${secondLine}
        </td>
      </tr>`;
    })
    .join("");

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#FAFAFA;color:#111111;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #DEDEDE;border-radius:6px;">
      <tr>
        <td style="padding:28px;">
          <p style="margin:0 0 6px 0;font-size:12px;color:#595959;letter-spacing:0.04em;text-transform:uppercase;">${escapeHtml(semesterLabel)} · Voting Receipt</p>
          <h1 style="margin:0 0 8px 0;font-size:22px;line-height:1.25;font-weight:600;color:#111111;">${escapeHtml(surveyTitle)}</h1>
          <p style="margin:0 0 20px 0;font-size:14px;line-height:1.5;color:#404040;">Your ballot has been recorded. One ballot per email is allowed.</p>

          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;background:#FAFAFA;border:1px solid #DEDEDE;border-radius:6px;">
            <tr>
              <td style="padding:14px 16px;font-size:13px;line-height:1.7;color:#404040;">
                <strong style="color:#111111;">Reference:</strong> <span style="font-family:ui-monospace,SFMono-Regular,Consolas,monospace;">${escapeHtml(refCode)}</span><br />
                <strong style="color:#111111;">Email:</strong> ${escapeHtml(to)}<br />
                <strong style="color:#111111;">Your current Room:</strong> Room ${escapeHtml(roomNo)} · ${escapeHtml(roleLabel)}<br />
                <strong style="color:#111111;">Submitted:</strong> ${escapeHtml(timeStr)}
              </td>
            </tr>
          </table>

          <p style="margin:0 0 8px 0;font-size:13px;font-weight:600;color:#111111;text-transform:uppercase;letter-spacing:0.04em;">Your Selections (${picks.length})</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #111111;">
            ${rowsHtml}
          </table>

          <p style="margin:20px 0 0 0;font-size:12px;line-height:1.5;color:#595959;">Keep this receipt for your records. Results are tallied anonymously in aggregate.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  await transporter.sendMail({
    from: getFromAddress(),
    to,
    subject,
    text: textLines.join("\n"),
    html,
  });
}

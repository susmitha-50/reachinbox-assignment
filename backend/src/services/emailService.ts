import nodemailer, { Transporter } from "nodemailer";

let mailTransporter: Transporter | null = null;

async function getMailTransporter(): Promise<Transporter> {
  if (mailTransporter) {
    return mailTransporter;
  }

  const testAccount = await nodemailer.createTestAccount();

  mailTransporter = nodemailer.createTransport({
    host: testAccount.smtp.host,
    port: testAccount.smtp.port,
    secure: testAccount.smtp.secure,
    auth: {
      user: testAccount.user,
      pass: testAccount.pass,
    },
  });

  console.log("Ethereal account ready:", testAccount.user);

  return mailTransporter;
}

export async function sendEmail(
  sender: string,
  recipient: string,
  subject: string,
  body: string
): Promise<string | false> {
  const transporter = await getMailTransporter();

  const result = await transporter.sendMail({
    from: sender,
    to: recipient,
    subject,
    text: body,
  });

  return nodemailer.getTestMessageUrl(result) || false;
}
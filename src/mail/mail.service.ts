import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as nodemailer from 'nodemailer';



@Injectable()
export class MailService implements OnModuleInit {

  private readonly logger = new Logger(MailService.name);
  private transporter!: nodemailer.Transporter;
  private readonly templateCache = new Map<string, string>();

  private readonly appName = process.env.APP_NAME ?? 'CNN Portal';
  private readonly fromAddress = process.env.MAIL_FROM ?? '';
  private readonly frontendUrl =
    process.env.FRONTEND_URL ?? 'http://localhost:3000';

  private readonly templatesDir =
    process.env.MAIL_TEMPLATES_DIR ??
    path.join(process.cwd(), 'src', 'mail', 'templates');



  onModuleInit() {
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST ?? 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.MAIL_USERNAME ?? '',
        pass: process.env.MAIL_PASSWORD ?? '',
      },
    });
  }


  async sendWelcomeEmail(to: string, username: string): Promise<void> {
    const html = await this.renderTemplate('welcome.html', {
      username,
      loginUrl: this.frontendUrl,
    });
    await this.send(to, `Welcome to ${this.appName}!`, html);
  }

    async sendForgotPasswordEmail(
    to: string,
    username: string,
    code: string,
    resetUrl?: string,
  ): Promise<void> {
    const resolvedResetUrl =
      resetUrl ??
      `${this.frontendUrl}/reset-password?code=${encodeURIComponent(code)}`;

    const html = await this.renderTemplate('forgot-password.html', {
      username,
      code,
      resetUrl: resolvedResetUrl,
    });
    await this.send(to, 'Password Reset Request', html);
  }

    async sendPasswordResetConfirmation(
    to: string,
    username: string,
  ): Promise<void> {
    const html = await this.renderTemplate('password-reset.html', {
      username,
      portalUrl: `${this.frontendUrl}/login`,
    });
    await this.send(to, 'Password Successfully Updated', html);
  }

    async sendNewArticleEmail(
    recipients: string[],
    article: { title: string; url: string },
  ): Promise<void> {
    for (const recipient of recipients) {
      const unsubscribeUrl = `${this.frontendUrl}/unsubscribe?email=${encodeURIComponent(recipient)}`;
      const html = await this.renderTemplate('new-article-template.html', {
        articleTitle: article.title,
        articleUrl: article.url,
        unsubscribeUrl,
      });
      await this.send(recipient, `Breaking News: ${article.title}`, html);
    }
  }

    async sendArticleSubmittedAdminEmail(
    admins: Array<{ email: string; name: string }>,
    article: { title: string; authorName: string; approvalUrl: string },
  ): Promise<void> {
    for (const admin of admins) {
      const html = await this.renderTemplate('article-submitted-admin.html', {
        adminName: admin.name,
        authorName: article.authorName,
        articleTitle: article.title,
        approvalUrl: article.approvalUrl,
      });
      await this.send(
        admin.email,
        `Article Pending Review: ${article.title}`,
        html,
      );
    }
  }

    private async renderTemplate(
    filename: string,
    vars: Record<string, string>,
  ): Promise<string> {
    let template = this.templateCache.get(filename);
    if (!template) {
      const filePath = path.join(this.templatesDir, filename);
      template = await fs.readFile(filePath, 'utf8');
      this.templateCache.set(filename, template);
    }

    let rendered = template;
    for (const [key, value] of Object.entries(vars)) {
      rendered = rendered.replaceAll(`{{${key}}}`, this.escapeHtml(value));
    }
    return rendered;
  }


    private escapeHtml(value: string): string {
    return value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }


  private async send(to: string, subject: string, html: string): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        to,
        subject,
        html,
      });
    } catch (error) {
      this.logger.error(`Failed to send "${subject}" to ${to}`, error);
      throw error;
    }
  }

}

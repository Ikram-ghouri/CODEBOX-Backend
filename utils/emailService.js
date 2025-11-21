const config = require('../config/environment');
const util = require('util');

/**
 * Minimal email service stub.
 * - In tests this module is mocked.
 * - In development it logs the email and resolves true.
 * - You can replace this with a nodemailer implementation later.
 */

const sendEmail = async ({ to, subject, html, text }) => {
  // If real email transport is not configured, just log
  if (!config.email.auth.user || !config.email.auth.pass) {
    console.log('--- EmailService (logged) ---');
    console.log('To:', to);
    console.log('Subject:', subject);
    if (text) console.log('Text:', text);
    if (html) console.log('HTML:', html);
    console.log('----------------------------');
    return true;
  }

  // If email creds are provided but no real transporter implemented, still log for now
  console.log('Email credentials present but no transporter configured. Email would be sent to', to);
  return true;
};

const sendVerificationEmail = async (user, verificationToken) => {
  const frontend = process.env.FRONTEND_URL || 'http://localhost:3000';
  const url = `${frontend.replace(/\/$/, '')}/verify-email?token=${verificationToken}`;
  const subject = 'Verify your email';
  const text = `Hi ${user.name},\n\nPlease verify your email by clicking the link: ${url}\n\nIf you didn\'t request this, ignore this email.`;
  return sendEmail({ to: user.email, subject, text });
};

const sendPasswordResetEmail = async (user, resetToken) => {
  const frontend = process.env.FRONTEND_URL || 'http://localhost:3000';
  const url = `${frontend.replace(/\/$/, '')}/reset-password?token=${resetToken}`;
  const subject = 'Reset your password';
  const text = `Hi ${user.name},\n\nReset your password using this link: ${url}\n\nIf you didn\'t request this, ignore this email.`;
  return sendEmail({ to: user.email, subject, text });
};

const sendInviteEmail = async (user, { tempPassword, resetToken } = {}) => {
  const frontend = process.env.FRONTEND_URL || 'http://localhost:3000';
  const resetUrl = resetToken ? `${frontend.replace(/\/$/, '')}/reset-password?token=${resetToken}` : '';
  const subject = 'You have been invited to CodeBox';
  let text = `Hi ${user.name || user.email},\n\nYou have been invited to CodeBox.`;
  if (tempPassword) text += `\nTemporary password: ${tempPassword}`;
  if (resetUrl) text += `\nSet your password: ${resetUrl}`;
  text += '\n\nPlease change your password after first login.';

  return sendEmail({ to: user.email, subject, text });
};

module.exports = {
  sendEmail,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendInviteEmail
};

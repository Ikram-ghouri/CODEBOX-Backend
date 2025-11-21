const crypto = require('crypto');

// Derive a 32-byte key from an app secret
function getKey() {
  const secret = process.env.GITLAB_TOKEN_SECRET || process.env.JWT_SECRET || 'fallback-secret-change-me';
  return crypto.createHash('sha256').update(secret).digest();
}

// Encrypt text using AES-256-GCM. Returns base64(iv):base64(ciphertext):base64(tag)
function encrypt(text) {
  if (!text) return '';
  const iv = crypto.randomBytes(12);
  const key = getKey();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${ciphertext.toString('base64')}:${tag.toString('base64')}`;
}

function decrypt(payload) {
  if (!payload) return '';
  try {
    const [ivB64, ctB64, tagB64] = payload.split(':');
    const iv = Buffer.from(ivB64, 'base64');
    const ciphertext = Buffer.from(ctB64, 'base64');
    const tag = Buffer.from(tagB64, 'base64');
    const key = getKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return plaintext.toString('utf8');
  } catch (e) {
    // If decryption fails, return empty (avoid throwing secrets)
    return '';
  }
}

module.exports = { encrypt, decrypt }; 

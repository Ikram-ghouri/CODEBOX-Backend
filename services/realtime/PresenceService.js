const { getRedisClient } = require('../../config/redis');

class PresenceService {
  constructor() {
    this.memoryOnline = new Set();
  }

  get client() {
    const c = getRedisClient && getRedisClient();
    return c && c.isOpen ? c : null;
  }

  onlineKey() { return 'presence:online'; }
  userSocketsKey(userId) { return `presence:user:${userId}:sockets`; }
  socketOwnerKey(socketId) { return `presence:socket:${socketId}:user`; }
  typingKey(room, userId) { return `typing:${room}:${userId}`; }

  async addOnline(userId, socketId) {
    const client = this.client;
    if (!client) {
      this.memoryOnline.add(String(userId));
      return true;
    }
    await client.sAdd(this.onlineKey(), String(userId));
    await client.sAdd(this.userSocketsKey(userId), socketId);
    await client.set(this.socketOwnerKey(socketId), String(userId), { EX: 60 * 60 });
    return true;
  }

  async removeOnlineBySocket(socketId) {
    const client = this.client;
    if (!client) {
      // memory removal best-effort requires mapping; skip
      return true;
    }
    const userId = await client.get(this.socketOwnerKey(socketId));
    if (userId) {
      await client.sRem(this.userSocketsKey(userId), socketId);
      const remaining = await client.sCard(this.userSocketsKey(userId));
      if (remaining === 0) {
        await client.sRem(this.onlineKey(), userId);
      }
    }
    await client.del(this.socketOwnerKey(socketId));
    return true;
  }

  async getOnlineUsers() {
    const client = this.client;
    if (!client) return Array.from(this.memoryOnline);
    const members = await client.sMembers(this.onlineKey());
    return members || [];
  }

  // Typing with TTL for cross-instance visibility (5s default)
  async setTyping(room, userId, isTyping, ttlSeconds = 5) {
    const client = this.client;
    if (!client) return; // rely on socket broadcast in single-instance
    const key = this.typingKey(room, userId);
    if (isTyping) {
      await client.set(key, '1', { EX: ttlSeconds });
    } else {
      await client.del(key);
    }
  }
}

module.exports = new PresenceService();

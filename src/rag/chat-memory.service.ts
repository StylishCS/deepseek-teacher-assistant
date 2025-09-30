import { Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';
import { v4 as uuid } from 'uuid';

export type ChatRole = 'user' | 'assistant' | 'system';
export type ChatMsg = { role: ChatRole; content: string; ts: number };

@Injectable()
export class ChatMemoryService {
  private redis = new Redis(process.env.REDIS_URL || 'redis://127.0.0.1:6379');
  private ttl = Number(process.env.CHAT_TTL_SECONDS || 0);

  newChatId() {
    return uuid();
  }

  private kMsgs(chatId: string) { return `chat:${chatId}:messages`; }
  private kSummary(chatId: string) { return `chat:${chatId}:summary`; }

  async append(chatId: string, msg: ChatMsg) {
    await this.redis.rpush(this.kMsgs(chatId), JSON.stringify(msg));
    if (this.ttl > 0) await this.redis.expire(this.kMsgs(chatId), this.ttl);
  }

  async appendMany(chatId: string, msgs: ChatMsg[]) {
    if (!msgs.length) return;
    await this.redis.rpush(this.kMsgs(chatId), ...msgs.map(m => JSON.stringify(m)));
    if (this.ttl > 0) await this.redis.expire(this.kMsgs(chatId), this.ttl);
  }

  async getAll(chatId: string): Promise<ChatMsg[]> {
    const raw = await this.redis.lrange(this.kMsgs(chatId), 0, -1);
    return raw.map(s => JSON.parse(s));
  }

  // Approx token estimator (≈ 4 chars/token)
  private estTokens(text: string) {
    return Math.ceil(text.length / 4);
  }

  async getWindowByBudget(chatId: string, tokenBudget = Number(process.env.CHAT_TOKEN_BUDGET || 1500)): Promise<ChatMsg[]> {
    // Pull the last N messages (bounded) and work backwards into the budget
    const maxTurns = Number(process.env.CHAT_MAX_TURNS || 200);
    const len = await this.redis.llen(this.kMsgs(chatId));
    const start = Math.max(0, len - maxTurns);
    const raw = await this.redis.lrange(this.kMsgs(chatId), start, -1);
    const msgs = raw.map(s => JSON.parse(s) as ChatMsg);

    const window: ChatMsg[] = [];
    let budget = tokenBudget;
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      const cost = this.estTokens(m.content) + 4; // tiny role overhead
      if (cost > budget && window.length) break;
      window.unshift(m);
      budget -= cost;
    }
    return window;
  }

  async getSummary(chatId: string) {
    return (await this.redis.get(this.kSummary(chatId))) || '';
  }
  async setSummary(chatId: string, summary: string) {
    await this.redis.set(this.kSummary(chatId), summary);
    if (this.ttl > 0) await this.redis.expire(this.kSummary(chatId), this.ttl);
  }

  async trimToLast(chatId: string, keepTurns = 40) {
    const len = await this.redis.llen(this.kMsgs(chatId));
    if (len > keepTurns) {
      // keep only last N messages
      await this.redis.ltrim(this.kMsgs(chatId), len - keepTurns, -1);
    }
  }
}

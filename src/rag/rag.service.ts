import { Injectable } from '@nestjs/common';
import { LlmService, Answer } from './llm.service';
import { EmbeddingsService } from './embeddings.service';
import { VectorStore } from './vector.store';
import { ChatMemoryService } from './chat-memory.service';

@Injectable()
export class RagService {
  constructor(
    private readonly llm: LlmService,
    private readonly emb: EmbeddingsService,
    private readonly store: VectorStore,
    private readonly memory: ChatMemoryService,
  ) {}

  private buildPrompt(
    q: string,
    hits: { id: string; text: string; url?: string }[],
  ) {
    const context = hits
      .map((h, i) => `(${h.id}) ${h.text}`.replace(/\s+/g, ' ').slice(0, 800))
      .join('\n');
    const allowed = hits.map((h) => h.id).join(', ');
    return { context, allowed };
  }

  async ask(
    q: string,
    chatId: string,
    courseId: number,
    courseTitle: string,
  ): Promise<Answer> {
    // 1) embed query
    const qVec = await this.emb.embed(q);

    // 2) retrieve
    const hits = await this.store.search(qVec, 5, courseId);

    console.log(hits);

    // 3) build grounded prompt
    const { context, allowed } = this.buildPrompt(q, hits);

    // 4) get chat history
    const summary = await this.memory.getSummary(chatId);
    const window = await this.memory.getWindowByBudget(chatId);

    // 5) build messages (history + new question grounded in context)
    const messages = [
      ...(summary
        ? [
            {
              role: 'system',
              content: `Conversation summary: ${summary}`,
            } as const,
          ]
        : []),
      ...window.map((m) => ({ role: m.role, content: m.content }) as const),
      {
        role: 'user',
        content: `
          Question:
          ${q}
          
          Context (retrieved):
          ${context}

          Topic (course title):
          ${courseTitle}
          
          Citations:
          - Only cite chunk IDs from this list: [${allowed}].
          - If none were used, set "sources" to [].
          
          Return JSON only (schema is already provided).
        `.trim(),
      } as const,
    ];

    // 6) append the user's turn to memory before generation (optional)
    await this.memory.append(chatId, {
      role: 'user',
      content: q,
      ts: Date.now(),
    });

    // 7) generate structured answer
    const ans = await this.llm.generateWithMessages(messages);

    // 8) post-filter sources to retrieved set + enrich URLs
    const allowedSet = new Set(hits.map((h) => h.id));
    const sources = (ans.sources || [])
      .filter((s) => allowedSet.has(s.id))
      .map((s) => {
        const h = hits.find((h) => h.id === s.id);
        return h?.url ? { ...s, url: h.url } : s;
      });

    const finalAns: Answer = { ...ans, sources };

    // 9) store assistant reply in memory (store just the natural text)
    await this.memory.append(chatId, {
      role: 'assistant',
      content: finalAns.answer,
      ts: Date.now(),
    });

    // 10) optional: summarise & trim if history grows
    await this.maybeSummarize(chatId);

    return finalAns;
  }

  private async maybeSummarize(chatId: string): Promise<void> {
    const all = await this.memory.getAll(chatId);
    const maxTurns = Number(process.env.CHAT_MAX_TURNS || 200);
    if (all.length < maxTurns) return;

    const convo = all
      .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
      .join('\n');
    const summaryPrompt = `
      Summarize the conversation in <=10 bullet points capturing: user goals, facts, decisions, follow-ups.
      Return only JSON with keys { "answer": "<summary text>" }.
      `.trim();
    const { answer: summary } = await this.llm.generateWithMessages([
      { role: 'system', content: summaryPrompt },
      { role: 'user', content: convo },
    ]);
    await this.memory.setSummary(chatId, summary);
    await this.memory.trimToLast(chatId, 40); // keep last few turns
  }

  async getSummary(chatId: string): Promise<{ summary: string } | null> {
    const summary = await this.memory.getSummary(chatId);
    return { summary };
  }
}

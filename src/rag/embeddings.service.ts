import { Injectable } from '@nestjs/common';
import { Ollama } from 'ollama';

@Injectable()
export class EmbeddingsService {
  private client = new Ollama({ host: process.env.OLLAMA_HOST || 'http://127.0.0.1:11434' });
  private model = process.env.EMBEDDING_MODEL || 'nomic-embed-text';

  async embed(text: string): Promise<number[]> {
    const res = await this.client.embeddings({ model: this.model, prompt: text });
    return res?.embedding ?? [];
  }

  async embedMany(texts: string[]): Promise<number[][]> {
    const out: number[][] = [];
    for (const t of texts) out.push(await this.embed(t));
    return out;
  }
}

import { Injectable } from '@nestjs/common';
import { v4 as uuid } from 'uuid';
import { EmbeddingsService } from './embeddings.service';
import { VectorStore } from './vector.store';

export type RawDoc = {
  text: string;
  url?: string;
  title?: string;
  courseId?: number;
};

@Injectable()
export class IngestService {
  constructor(
    private emb: EmbeddingsService,
    private store: VectorStore,
  ) {}

  private chunk(text: string, size = 800, overlap = 200): string[] {
    if (size <= 0) throw new Error('chunk size must be > 0');
    if (overlap < 0) overlap = 0;
    const step = size - overlap;
    if (step <= 0) throw new Error('overlap must be < size');

    const chunks: string[] = [];
    for (let start = 0; start < text.length; start += step) {
      const end = Math.min(start + size, text.length);
      chunks.push(text.slice(start, end));
      if (end === text.length) break;
    }
    return chunks;
  }

  async test() {
    return await this.store.getAllSeededData();
  }

  async reset() {
    return await this.store.clearSeededData();
  }

  async ingest(raw: RawDoc | RawDoc[]) {
    const docs = Array.isArray(raw) ? raw : [raw];
    for (const d of docs) {
      const docId = uuid();
      const parts = this.chunk(d.text);
      const vectors = await this.emb.embedMany(parts);
      await this.store.upsert(
        parts.map((t, idx) => ({
          id: docId,
          title: d.title,
          text: t,
          courseId: d.courseId,
          url: d.url,
          vector: vectors[idx],
          payload: {
            doc_id: docId,
            chunk_index: idx,
            ref_id: `${docId}#${idx}`,
          },
        })),
      );
    }
    return { ok: true, count: Array.isArray(raw) ? raw.length : 1 };
  }
}

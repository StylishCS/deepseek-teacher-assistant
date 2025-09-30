// src/vector.store.ts
import { Injectable, Logger } from '@nestjs/common';
import { QdrantClient } from '@qdrant/js-client-rest';

export type DocPoint = {
  id: string;
  title?: string;
  text: string;
  url?: string;
  courseId?: number;
  vector: number[];
  payload?: {
    doc_id: string;
    chunk_index: number;
    ref_id: string;
  };
};

@Injectable()
export class VectorStore {
  private readonly logger = new Logger(VectorStore.name);
  private client = new QdrantClient({
    url: process.env.QDRANT_URL || 'http://127.0.0.1:6333',
  });
  private collection = process.env.QDRANT_COLLECTION || 'docs';
  private initialized = false;

  private async ensureCollection(dimension: number) {
    if (this.initialized) return;
    try {
      await this.client.getCollection(this.collection);
      this.initialized = true;
      return;
    } catch (_) {
      await this.client.createCollection(this.collection, {
        vectors: { size: dimension, distance: 'Cosine' },
      });
    }
    this.initialized = true;
    this.logger.log(
      `Created Qdrant collection "${this.collection}" (dim=${dimension})`,
    );
  }

  async upsert(points: DocPoint[]) {
    if (!points.length) return;
    await this.ensureCollection(points[0].vector.length);
    await this.client.upsert(this.collection, {
      wait: true,
      points: points.map((p) => ({
        id: p.id,
        vector: p.vector,
        payload: {
          text: p.text,
          url: p.url,
          title: p.title,
          courseId: p.courseId,
        },
      })),
    });
  }

  async search(
    vector: number[],
    topK = Number(process.env.TOP_K || 5),
    courseId: number,
  ) {
    await this.ensureCollection(vector.length);
    const res = await this.client.search(this.collection, {
      vector,
      limit: topK,
      with_payload: true,
      score_threshold: 0,
      filter: {
        must: [
          {
            key: 'courseId',
            match: { value: courseId },
          },
        ],
      },
    });
    console.log('83: ', res);
    return res.map((r) => ({
      id: String(r.id),
      text: String(r.payload?.text ?? ''),
      url: (r.payload?.url as string) || undefined,
      score: r.score as number,
    }));
  }

  async getAllSeededData() {
    await this.ensureCollection(0); // dimension is not needed for fetching
    const res = await this.client.scroll(this.collection, {
      limit: 1000,
      with_payload: true,
    });
    return res.points;
  }

  async clearSeededData() {
    await this.ensureCollection(0);
    await this.client.delete(this.collection, {
      filter: {},
      wait: true,
    });
    this.logger.log(
      `Cleared all seeded data from collection "${this.collection}"`,
    );
  }
}

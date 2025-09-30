import { Module } from '@nestjs/common';
import { RagService } from './rag.service';
import { LlmService } from './llm.service';
import { EmbeddingsService } from './embeddings.service';
import { VectorStore } from './vector.store';
import { IngestService } from './ingest.service';
import { ChatMemoryService } from './chat-memory.service';
import { CoursesService } from 'src/courses/courses.service';
import { PrismaService } from 'src/prisma/prisma.service';

@Module({
  providers: [
    LlmService,
    RagService,
    EmbeddingsService,
    VectorStore,
    IngestService,
    ChatMemoryService,
    CoursesService,
    PrismaService,
  ],
})
export class RagModule {}

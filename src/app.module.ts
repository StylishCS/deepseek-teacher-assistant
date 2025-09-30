import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { RagService } from './rag/rag.service';
import { LlmService } from './rag/llm.service';
import { EmbeddingsService } from './rag/embeddings.service';
import { VectorStore } from './rag/vector.store';
import { IngestService } from './rag/ingest.service';
import { ChatMemoryService } from './rag/chat-memory.service';
import { RagModule } from './rag/rag.module';
import { CoursesModule } from './courses/courses.module';
import { CoursesService } from './courses/courses.service';
import { PrismaService } from './prisma/prisma.service';
import { ExamsModule } from './exams/exams.module';

@Module({
  imports: [RagModule, CoursesModule, ExamsModule],
  controllers: [AppController],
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
export class AppModule {}

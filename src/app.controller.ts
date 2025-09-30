import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { RagService } from './rag/rag.service';
import { IngestService, RawDoc } from './rag/ingest.service';
import { ChatMemoryService } from './rag/chat-memory.service';
import { CoursesService } from './courses/courses.service';

@Controller()
export class AppController {
  constructor(
    private readonly rag: RagService,
    private readonly ingestService: IngestService,
    private readonly chatMemoryService: ChatMemoryService,
    private readonly courseService: CoursesService,
  ) {}

  @Get('test')
  async test() {
    return await this.ingestService.test();
  }

  @Get('reset')
  async reset() {
    return await this.ingestService.reset();
  }

  @Post('ingest')
  async ingest(@Body() body: RawDoc | RawDoc[]) {
    return this.ingestService.ingest(body);
  }

  @Post('ingest/course/:id')
  async ingestCourse(@Param('id', ParseIntPipe) id: number) {
    const course = await this.courseService.findOne(id);
    if (!course || !course.content) {
      return { error: 'Course not found or has no content' };
    }
    const docs = course.content.map((element) => ({
      title: element.title,
      text: element.text,
      courseId: element.courseId ?? 0,
      url: `${process.env.CLIENT_URL}/courses/${element.courseId}`,
    }));
    await this.ingestService.ingest(docs);
    return {
      success: true,
    };
  }

  @Post('chat/start')
  async chat() {
    const chatId = this.chatMemoryService.newChatId();
    return { chatId };
  }

  @Get('chat/ask')
  async ask(
    @Query('q') q: string,
    @Query('chatId') chatId: string,
    @Query('courseId') courseId: number,
  ) {
    const course = await this.courseService.findOne(Number(courseId));
    if (!course || !course.content) {
      return { error: 'Course not found or has no content' };
    }
    return this.rag.ask(q, chatId, Number(courseId), course.name);
  }

  @Get('chat/summary')
  async chatSummary(@Query('chatId') chatId: string) {
    return this.rag.getSummary(chatId);
  }
}

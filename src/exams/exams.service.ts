import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class ExamsService {
  constructor(private readonly prisma: PrismaService) {}
  async getExamQuestions(id: number) {
    return await this.prisma.exam.findFirst({
      where: { id },
      include: {
        questions: true,
        Course: true,
      },
    });
  }
}

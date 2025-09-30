import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class CoursesService {
  constructor(private readonly prisma: PrismaService) {}
  async findAll() {
    return await this.prisma.course.findMany({
      include: {
        content: true,
        exams: true,
      },
    });
  }

  async findOne(id: number) {
    return await this.prisma.course.findFirst({
      where: { id },
      include: {
        content: true,
        exams: true,
      },
    });
  }
}

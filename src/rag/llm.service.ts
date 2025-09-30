import { Injectable } from '@nestjs/common';
import { Ollama } from 'ollama';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { JSONSchema7 } from 'json-schema';

export const AnswerSchema = z.object({
  answer: z.string(),
  sources: z.array(z.object({ id: z.string(), url: z.string().optional() })),
  confidence: z.number().min(0).max(1), // required
});
export type Answer = z.infer<typeof AnswerSchema>;

export type Msg = { role: 'system' | 'user' | 'assistant'; content: string };

@Injectable()
export class LlmService {
  private client = new Ollama({
    host: process.env.OLLAMA_HOST || 'http://127.0.0.1:11434',
  });
  private model = process.env.LLM_MODEL || 'deepseek-r1';

  private tighten(schema: any) {
    if (schema && typeof schema === 'object') {
      if (schema.type === 'object' && schema.properties) {
        schema.additionalProperties = false;
        for (const k of Object.keys(schema.properties)) {
          this.tighten(schema.properties[k]);
        }
      }
      if (schema.items) this.tighten(schema.items);
      if (schema.anyOf) schema.anyOf.forEach((s: any) => this.tighten(s));
      if (schema.oneOf) schema.oneOf.forEach((s: any) => this.tighten(s));
      if (schema.allOf) schema.allOf.forEach((s: any) => this.tighten(s));
      if (schema.definitions)
        Object.values(schema.definitions).forEach((s: any) => this.tighten(s));
    }
    return schema;
  }

  private safeParseJSON(raw: string) {
    try {
      return JSON.parse(raw);
    } catch {
      const s = raw.indexOf('{'),
        e = raw.lastIndexOf('}');
      if (s >= 0 && e > s) return JSON.parse(raw.slice(s, e + 1));
      throw new Error('Non-JSON response');
    }
  }

  async generate(prompt: string): Promise<Answer> {
    let schema = zodToJsonSchema(AnswerSchema, 'Answer') as JSONSchema7;
    schema = this.tighten(schema);

    const messages = [
      {
        role: 'system',
        content:
          'You are a function that returns ONLY JSON matching the provided JSON Schema. Include required keys (answer, sources, confidence). No extra keys. No code fences.',
      },
      { role: 'user', content: JSON.stringify(schema) },
      {
        role: 'user',
        content: `${prompt}\n\nPopulate 'sources' with any doc ids/urls used. 'confidence' in [0,1].`,
      },
    ];

    const response = await this.client.chat({
      model: this.model,
      messages,
      format: schema as any,
      options: { temperature: 0 },
      stream: false,
    });

    const raw = response.message?.content ?? '{}';
    try {
      return AnswerSchema.parse(this.safeParseJSON(raw));
    } catch (e: any) {
      const repair = await this.client.chat({
        model: this.model,
        messages: [
          {
            role: 'system',
            content: 'Return ONLY valid JSON matching the schema below.',
          },
          { role: 'user', content: JSON.stringify(schema) },
          {
            role: 'user',
            content: `Previous output failed validation: ${e?.message || e}. Return a corrected JSON object.`,
          },
        ],
        format: schema as any,
        options: { temperature: 0 },
        stream: false,
      });
      return AnswerSchema.parse(
        this.safeParseJSON(repair.message?.content ?? '{}'),
      );
    }
  }

  async generateWithMessages(historyAndQuestion: Msg[]): Promise<Answer> {
    let schema = zodToJsonSchema(AnswerSchema, 'Answer') as JSONSchema7;
    schema = this.tighten(schema);

    const messages: Msg[] = [
      {
        role: 'system',
        content:
          'You are a function that returns ONLY JSON matching the provided JSON Schema. Include required keys (answer, sources, confidence). No extra keys.',
      },
      { role: 'user', content: JSON.stringify(schema) },
      ...historyAndQuestion,
    ];

    const response = await this.client.chat({
      model: this.model,
      messages,
      format: schema as any,
      options: { temperature: 0 },
      stream: false,
    });

    const raw = response.message?.content ?? '{}';
    try {
      return AnswerSchema.parse(this.safeParseJSON(raw));
    } catch (e: any) {
      const repair = await this.client.chat({
        model: this.model,
        messages: [
          {
            role: 'system',
            content: 'Return ONLY valid JSON matching the schema below.',
          },
          { role: 'user', content: JSON.stringify(schema) },
          {
            role: 'user',
            content: `Previous output failed validation: ${e?.message || e}. Return a corrected JSON object.`,
          },
        ],
        format: schema as any,
        options: { temperature: 0 },
        stream: false,
      });
      return AnswerSchema.parse(
        this.safeParseJSON(repair.message?.content ?? '{}'),
      );
    }
  }
}

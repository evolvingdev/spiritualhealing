import { applyDecorators } from '@nestjs/common';
import {
  ApiBody,
  ApiHeader,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  type ApiBodyOptions,
} from '@nestjs/swagger';
import { errorEnvelopeSchema, IDEMPOTENCY_KEY_HEADER } from '@spiritualhealing/shared';
import { z } from 'zod';

type OpenApiSchema = Extract<ApiBodyOptions, { schema: unknown }>['schema'];

const UUID_SCHEMA = { type: 'string', format: 'uuid' };

export interface ApiContractOptions {
  readonly summary: string;
  readonly body?: z.ZodType;
  readonly query?: z.ZodObject;
  readonly requiresIdempotencyKey?: boolean;
  /** The success status, and the response's schema unless it has no body. */
  readonly status: number;
  readonly response?: z.ZodType;
}

/**
 * Documents a route from the same Zod schemas that validate it, so the OpenAPI document cannot
 * drift from the code (ADR 0003). It only documents: validation stays with `ZodValidationPipe`
 * and the services' response schemas.
 */
export function ApiContract({
  summary,
  body,
  query,
  requiresIdempotencyKey = false,
  status,
  response,
}: ApiContractOptions): MethodDecorator {
  return applyDecorators(
    ApiOperation({ summary }),
    ...(body === undefined ? [] : [ApiBody({ schema: toOpenApiSchema(body, 'input') })]),
    ...(query === undefined ? [] : describeQuery(query)),
    ...(requiresIdempotencyKey
      ? [ApiHeader({ name: IDEMPOTENCY_KEY_HEADER, required: true, schema: UUID_SCHEMA })]
      : []),
    ApiResponse(
      response === undefined
        ? { status, description: 'Success' }
        : { status, description: 'Success', schema: toOpenApiSchema(response, 'output') },
    ),
    ApiResponse({
      status: 'default',
      description: 'Error envelope',
      schema: toOpenApiSchema(errorEnvelopeSchema, 'output'),
    }),
  );
}

function describeQuery(query: z.ZodObject): MethodDecorator[] {
  return Object.entries<z.ZodType>(query.shape).map(([name, schema]) =>
    ApiQuery({
      name,
      required: !schema.safeParse(undefined).success,
      schema: toOpenApiSchema(schema, 'input'),
    }),
  );
}

function toOpenApiSchema(schema: z.ZodType, io: 'input' | 'output'): OpenApiSchema {
  // Zod types its result as generic JSON Schema; the target makes it an OpenAPI 3.0 schema object.
  return z.toJSONSchema(schema, { target: 'openapi-3.0', io }) as OpenApiSchema;
}

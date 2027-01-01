import type { ErrorEnvelope } from '@bandwich/api-schemas';
import type { DeepPartial, Factory } from 'fishery';
import { http, HttpResponse, type HttpHandler } from 'msw';
import type { z } from 'zod';

interface MockRouteOptions<Schema extends z.ZodType<unknown, object>> {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  /** With the version, and parameters as MSW writes them: `/v1/bands/:bandId`. */
  path: string;
  /** What the route answers when it succeeds. */
  status: number;
  schema: Schema;
  factory: Factory<z.input<Schema>>;
}

/**
 * MSW handlers for one API route, on any host. Call the result for a success,
 * with any fields the test cares about; `error()` and `networkError()` are the
 * ways it can fail.
 */
export function mockRoute<Schema extends z.ZodType<unknown, object>>(
  options: MockRouteOptions<Schema>,
) {
  const { method, path, status, schema, factory } = options;
  const handler = (respond: () => Response): HttpHandler => http[method](`*${path}`, respond);

  const success = (fields?: DeepPartial<z.input<Schema>>) => {
    // Built here, not per request, so that fetching again returns the same data.
    const body = JSON.stringify(factory.build(fields));
    return handler(
      () => new HttpResponse(body, { status, headers: { 'content-type': 'application/json' } }),
    );
  };

  return Object.assign(success, {
    /** The API's error envelope. */
    error: (errorStatus: number, code: string, message = code) => {
      const envelope: ErrorEnvelope = { error: { code, message } };
      return handler(() => HttpResponse.json(envelope, { status: errorStatus }));
    },
    /** No response at all, as when offline. */
    networkError: () => handler(() => HttpResponse.error()),
    schema,
    factory,
  });
}

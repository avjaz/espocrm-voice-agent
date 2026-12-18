import type { HttpMethod } from './page-driver.js';

export interface ResponseLike {
  url(): string;
  request(): { method(): string };
}

/**
 * Builds a predicate matching responses to `method` requests whose path ends with `pathSuffix`
 * and whose query string carries every entry in `params`.
 */
export function isApiResponse(
  method: HttpMethod,
  pathSuffix: string,
  params: Readonly<Record<string, string>> = {},
): (response: ResponseLike) => boolean {
  return (response) => {
    if (response.request().method() !== method) return false;
    const url = new URL(response.url());
    return (
      url.pathname.endsWith(pathSuffix) &&
      Object.entries(params).every(([key, value]) => url.searchParams.get(key) === value)
    );
  };
}

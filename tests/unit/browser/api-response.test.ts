import type { Request, Response } from 'playwright';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock, type MockProxy } from 'vitest-mock-extended';

import { isApiResponse } from '../../../src/browser/api-response.js';
import { someString } from '../../support/data.js';

describe('isApiResponse', () => {
  let response: MockProxy<Response>;
  let request: MockProxy<Request>;
  let path: string;

  beforeEach(() => {
    response = mock<Response>();
    request = mock<Request>();
    response.request.mockReturnValue(request);
    path = `/api/v1/${someString()}`;
  });

  it('Can_match_a_response_with_the_method_and_path_suffix', () => {
    // Given
    request.method.mockReturnValue('GET');
    response.url.mockReturnValue(`https://${someString()}.example${path}?maxSize=20`);

    // When
    const actual = isApiResponse('GET', path)(response);

    // Then
    expect(actual).toBe(true);
  });

  it('Can_reject_a_response_with_a_different_method', () => {
    // Given
    request.method.mockReturnValue('GET');
    response.url.mockReturnValue(`https://${someString()}.example${path}`);

    // When
    const actual = isApiResponse('POST', path)(response);

    // Then
    expect(actual).toBe(false);
  });

  it('Can_reject_a_response_with_a_different_path', () => {
    // Given
    request.method.mockReturnValue('POST');
    response.url.mockReturnValue(`https://${someString()}.example${path}/${someString()}`);

    // When
    const actual = isApiResponse('POST', path)(response);

    // Then
    expect(actual).toBe(false);
  });

  it('Can_match_a_response_whose_query_has_every_param', () => {
    const key = someString();
    const value = someString();
    request.method.mockReturnValue('GET');
    response.url.mockReturnValue(
      `https://${someString()}.example${path}?${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
    );

    // When
    const actual = isApiResponse('GET', path, { [key]: value })(response);

    // Then
    expect(actual).toBe(true);
  });

  it('Can_reject_a_response_whose_query_param_differs', () => {
    const key = someString();
    request.method.mockReturnValue('GET');
    response.url.mockReturnValue(`https://${someString()}.example${path}?${key}=${someString()}`);

    // When
    const actual = isApiResponse('GET', path, { [key]: someString() })(response);

    // Then
    expect(actual).toBe(false);
  });
});

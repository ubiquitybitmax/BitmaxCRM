import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../services/auth.service';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('API request caching', () => {
  it('does not revalidate cached API responses', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => ({ success: true }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await apiRequest('/supervisor/dashboard/stats');

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/supervisor/dashboard/stats',
      expect.objectContaining({ cache: 'no-store' }),
    );
  });
});

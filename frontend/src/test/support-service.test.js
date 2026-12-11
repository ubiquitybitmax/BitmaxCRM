import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ apiRequest: vi.fn() }));

vi.mock('../services/auth.service', () => ({
  apiRequest: mocks.apiRequest,
}));

import { customerTicketService } from '../services/support.service';

describe('Customer ticket API integration', () => {
  beforeEach(() => vi.clearAllMocks());

  it('uses server pagination totals for dashboard ticket counts', async () => {
    mocks.apiRequest.mockImplementation(async (path) => {
      const status = new URLSearchParams(path.split('?')[1] || '').get('status');
      const totals = {
        new: 2,
        open: 3,
        pending: 4,
        resolved: 5,
        closed: 1,
      };
      return {
        tickets: status ? [] : [{ id: 'recent-ticket' }],
        pagination: {
          total: status ? totals[status] : 15,
        },
      };
    });

    const result = await customerTicketService.dashboard();

    expect(result.stats).toEqual({
      total: 15,
      open: 5,
      pending: 4,
      resolved: 6,
    });
    expect(mocks.apiRequest).toHaveBeenCalledTimes(6);
  });
});

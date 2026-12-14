import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const services = vi.hoisted(() => ({
  settings: vi.fn(),
  updateSettings: vi.fn(),
}));

vi.mock('../services/support.service', () => ({
  superAdminService: services,
}));

vi.mock('../hooks/useWorkspaceRevision', () => ({
  useWorkspaceRevision: () => 0,
}));

import { PlatformSettings } from '../pages/super-admin/PlatformSettings';

afterEach(() => vi.clearAllMocks());

describe('platform settings page', () => {
  it('shows service status cards and saves support-session duration', async () => {
    services.settings.mockResolvedValue({
      settings: {
        environment: 'development',
        port: 5000,
        databaseConnected: true,
        emailDeliveryConfigured: true,
        uptimeSeconds: 3720,
        supportAccessDurationMinutes: 30,
      },
    });
    services.updateSettings.mockResolvedValue({
      settings: { supportAccessDurationMinutes: 45 },
    });

    render(<PlatformSettings />);

    expect(await screen.findByText('Service health')).toBeInTheDocument();
    expect(screen.getByText('Platform API')).toBeInTheDocument();
    expect(screen.getByText('Database connection is active')).toBeInTheDocument();
    expect(screen.getByText('Configured')).toBeInTheDocument();
    expect(screen.getByText('1h 2m')).toBeInTheDocument();

    const durationInput = screen.getByLabelText('Maximum support-session duration');
    fireEvent.change(durationInput, { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(durationInput).toHaveValue(30);

    fireEvent.change(screen.getByLabelText('Maximum support-session duration'), {
      target: { value: '45' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save configuration/i }));

    await waitFor(() => {
      expect(services.updateSettings).toHaveBeenCalledWith({
        supportAccessDurationMinutes: 45,
      });
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Platform settings saved and recorded.');
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider } from '../context/AuthContext';

const services = vi.hoisted(() => ({
  getMe: vi.fn(),
  updateCustomerProfile: vi.fn(),
  changeCustomerPassword: vi.fn(),
}));

vi.mock('../services/auth.service', async () => {
  const actual = await vi.importActual('../services/auth.service');
  return {
    ...actual,
    authService: {
      ...actual.authService,
      getMe: services.getMe,
      updateCustomerProfile: services.updateCustomerProfile,
      changeCustomerPassword: services.changeCustomerPassword,
    },
  };
});

import { CustomerProfile } from '../pages/customer/Profile';

const customer = {
  id: 'customer-1',
  name: 'Taylor Customer',
  email: 'taylor@example.com',
  role: 'customer',
  tenantId: 'tenant-1',
};

function renderProfile() {
  services.getMe.mockResolvedValue(customer);
  return render(
    <AuthProvider>
      <CustomerProfile />
    </AuthProvider>,
  );
}

afterEach(() => vi.clearAllMocks());

describe('customer profile', () => {
  it('updates the customer name and reflects the saved account details', async () => {
    services.updateCustomerProfile.mockResolvedValue({
      success: true,
      user: { ...customer, name: 'Taylor Newname' },
    });
    const user = userEvent.setup();
    renderProfile();

    const nameInput = await screen.findByLabelText('Full name');
    await user.clear(nameInput);
    await user.type(nameInput, 'Taylor Newname');
    await user.click(screen.getByRole('button', { name: 'Save profile' }));

    await waitFor(() => {
      expect(services.updateCustomerProfile).toHaveBeenCalledWith({ name: 'Taylor Newname' });
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Your profile was updated.');
    expect(screen.getByRole('heading', { name: 'Taylor Newname' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toHaveValue('taylor@example.com');
  });

  it('changes the password only when confirmation matches', async () => {
    services.changeCustomerPassword.mockResolvedValue({
      success: true,
      message: 'Password changed successfully',
    });
    const user = userEvent.setup();
    renderProfile();

    await user.type(await screen.findByLabelText('Current password'), 'old-password');
    await user.type(screen.getByLabelText('New password'), 'new-password');
    await user.type(screen.getByLabelText('Confirm new password'), 'different-password');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('do not match');
    expect(services.changeCustomerPassword).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('Confirm new password'));
    await user.type(screen.getByLabelText('Confirm new password'), 'new-password');
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    await waitFor(() => {
      expect(services.changeCustomerPassword).toHaveBeenCalledWith({
        currentPassword: 'old-password',
        newPassword: 'new-password',
      });
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Password changed successfully');
    expect(screen.getByLabelText('Current password')).toHaveValue('');
  });
});

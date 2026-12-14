import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const services = vi.hoisted(() => ({
  companies: vi.fn(),
  createCompany: vi.fn(),
  company: vi.fn(),
  companyUsers: vi.fn(),
  activity: vi.fn(),
  updateCompanyStatus: vi.fn(),
  updateCompany: vi.fn(),
  createCompanyAdmin: vi.fn(),
  updateCompanyUserStatus: vi.fn(),
  updateCompanyFeatures: vi.fn(),
}));

vi.mock('../services/support.service', () => ({
  superAdminService: services,
}));

vi.mock('../hooks/useWorkspaceRevision', () => ({
  useWorkspaceRevision: () => 0,
}));

import { Companies } from '../pages/super-admin/Companies';
import { CompanyDetails } from '../pages/super-admin/CompanyDetails';

afterEach(() => vi.clearAllMocks());

describe('super-admin company workspace', () => {
  it('shows the company directory on Company Details instead of Companies', async () => {
    services.companies.mockResolvedValue({
      companies: [{
        id: 'tenant-1',
        name: 'Bitmax Support',
        identifier: 'bitmax',
        status: 'active',
        isActive: true,
        tenantAdmins: 1,
        agents: 2,
        tickets: 6,
        createdAt: '2026-12-08T00:00:00.000Z',
      }],
    });

    render(
      <MemoryRouter initialEntries={['/super-admin/company-details']}>
        <Routes>
          <Route path="/super-admin/company-details" element={<CompanyDetails />} />
          <Route path="/super-admin/companies" element={<Companies />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Bitmax Support')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'All Companies' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('row', { name: /Bitmax Support/ })).getAllByText('1'),
    ).toHaveLength(2);
  });

  it('keeps the Companies page focused on creating tenants', () => {
    render(
      <MemoryRouter initialEntries={['/super-admin/companies']}>
        <Routes>
          <Route path="/super-admin/companies" element={<Companies />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Create company' })).toBeInTheDocument();
    expect(screen.queryByText('All Companies')).not.toBeInTheDocument();
  });

  it('creates a company with a server-generated identifier when the field is blank', async () => {
    services.createCompany.mockResolvedValue({
      company: { id: 'tenant-new', name: 'New Company' },
    });

    render(
      <MemoryRouter initialEntries={['/super-admin/companies']}>
        <Routes>
          <Route path="/super-admin/companies" element={<Companies />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Company name'), {
      target: { value: 'New Company' },
    });
    fireEvent.submit(screen.getByRole('button', { name: 'Create company' }).closest('form'));

    expect(await screen.findByText('New Company created.')).toBeInTheDocument();
    expect(services.createCompany).toHaveBeenCalledWith(expect.objectContaining({
      name: 'New Company',
      slug: undefined,
      status: 'active',
    }));
    expect(
      screen.getByRole('link', { name: 'Manage company and create its admin' }),
    ).toHaveAttribute('href', '/super-admin/company-details?tenantId=tenant-new');
  });

  it('shows company details in selectable tabs scoped to the selected company', async () => {
    services.companies.mockResolvedValue({ companies: [] });
    services.company.mockResolvedValue({
      company: {
        id: 'tenant-2',
        tenantId: 'tenant-2',
        name: 'Example Company',
        slug: 'example',
        isActive: true,
        status: 'active',
        createdAt: '2026-12-08T00:00:00.000Z',
        features: { ticketManagement: true },
      },
    });
    services.companyUsers.mockResolvedValue({
      users: [
        {
          id: 'admin-1',
          name: 'Example Admin',
          email: 'admin@example.com',
          role: 'tenant_admin',
          isActive: true,
        },
        {
          id: 'supervisor-1',
          name: 'Example Supervisor',
          email: 'supervisor@example.com',
          role: 'supervisor',
          isActive: true,
        },
      ],
    });
    services.activity.mockResolvedValue({
      activity: [{
        id: 'activity-1',
        type: 'company_created',
        at: '2026-12-08T10:00:00.000Z',
        tenant: 'Example Company',
        actor: 'Platform Administrator',
        detail: 'Company created',
      }],
    });
    services.updateCompanyFeatures.mockResolvedValue({
      features: { agentAssignment: false, supervisorCreation: true },
    });

    render(
      <MemoryRouter initialEntries={['/super-admin/company-details?tenantId=tenant-2']}>
        <Routes>
          <Route path="/super-admin/company-details" element={<CompanyDetails />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('tab', { name: 'Company information' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText('Tenant ID: tenant-2')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Tenant features' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Create Company Admin' })).not.toBeInTheDocument();
    expect(screen.queryByText('admin@example.com')).not.toBeInTheDocument();
    expect(screen.queryByText('Audited read-only support access')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Create company admin' }));
    expect(screen.getByRole('heading', { name: 'Create Company Admin' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Company users' }));
    expect(await screen.findByText('admin@example.com')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('User role'), { target: { value: 'supervisor' } });
    expect(screen.getByText('supervisor@example.com')).toBeInTheDocument();
    expect(screen.queryByText('admin@example.com')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('User role'), { target: { value: 'tenant_admin' } });
    fireEvent.click(screen.getByRole('button', { name: "Manage Example Admin's tenant features" }));
    expect(screen.getByRole('heading', { name: 'Tenant features' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Agent creation/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Supervisor creation/ })).toBeChecked();
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    expect(screen.getByText('Company-level permissions opened from Example Admin’s admin account.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: /Agent creation/ }));
    await waitFor(() => expect(services.updateCompanyFeatures).toHaveBeenCalledWith(
      'tenant-2',
      { agentAssignment: false },
    ));
    expect(screen.getByRole('checkbox', { name: /Agent creation/ })).not.toBeChecked();

    fireEvent.click(screen.getByRole('tab', { name: 'Company activity' }));
    expect(await screen.findByText('Company created')).toBeInTheDocument();
    expect(screen.getByText('Platform Administrator')).toBeInTheDocument();
  });
});

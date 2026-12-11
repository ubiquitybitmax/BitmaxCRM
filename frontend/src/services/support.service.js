import { apiRequest } from './auth.service';

function jsonOptions(method, body) {
  return {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
}

function queryString(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  });
  const value = search.toString();
  return value ? `?${value}` : '';
}

export const customerTicketService = {
  async list(params) {
    return apiRequest(`/tickets${queryString(params)}`);
  },
  async notifications() {
    return apiRequest('/tickets/notifications');
  },
  async dashboard() {
    const [all, fresh, open, pending, resolved, closed] = await Promise.all([
      this.list({ page: 1, limit: 100 }),
      this.list({ page: 1, limit: 1, status: 'new' }),
      this.list({ page: 1, limit: 1, status: 'open' }),
      this.list({ page: 1, limit: 1, status: 'pending' }),
      this.list({ page: 1, limit: 1, status: 'resolved' }),
      this.list({ page: 1, limit: 1, status: 'closed' }),
    ]);
    const total = (response) => {
      const payload = response?.data ?? response;
      const value = payload?.pagination?.total;
      if (!Number.isInteger(value) || value < 0) {
        throw new Error('Ticket API did not return valid pagination totals.');
      }
      return value;
    };
    return {
      tickets: all,
      stats: {
        total: total(all),
        open: total(fresh) + total(open),
        pending: total(pending),
        resolved: total(resolved) + total(closed),
      },
    };
  },
  async get(ticketId) {
    return apiRequest(`/tickets/${encodeURIComponent(ticketId)}`);
  },
  async create(payload) {
    return apiRequest('/tickets', jsonOptions('POST', payload));
  },
  async updateStatus(ticketId, status) {
    return apiRequest(
      `/tickets/${encodeURIComponent(ticketId)}/status`,
      jsonOptions('PUT', { status }),
    );
  },
  async conversation(ticketId) {
    return apiRequest(`/tickets/${encodeURIComponent(ticketId)}/conversation`);
  },
  async messages(ticketId, params) {
    return apiRequest(`/tickets/${encodeURIComponent(ticketId)}/messages${queryString(params)}`);
  },
  async sendMessage(ticketId, content, clientMessageId) {
    return apiRequest(
      `/tickets/${encodeURIComponent(ticketId)}/messages`,
      jsonOptions('POST', { content, clientMessageId }),
    );
  },
};

export const agentService = {
  async stats() {
    return apiRequest('/agent/dashboard/stats');
  },
  async customers() {
    return apiRequest('/agent/customers');
  },
  async notifications() {
    return apiRequest('/agent/notifications');
  },
  async emailNotifications() {
    return apiRequest('/agent/email');
  },
  async tickets(params) {
    return apiRequest(`/agent/tickets${queryString(params)}`);
  },
  async unassigned(params) {
    return apiRequest(`/agent/unassigned${queryString(params)}`);
  },
  async ticket(ticketId) {
    return apiRequest(`/agent/tickets/${encodeURIComponent(ticketId)}`);
  },
  async status(ticketId, status) {
    return apiRequest(
      `/agent/tickets/${encodeURIComponent(ticketId)}/status`,
      jsonOptions('PUT', { status }),
    );
  },
  async priority(ticketId, priority) {
    return apiRequest(
      `/agent/tickets/${encodeURIComponent(ticketId)}/priority`,
      jsonOptions('PUT', { priority }),
    );
  },
  async availability(status) {
    return apiRequest('/agent/status', jsonOptions('PUT', { status }));
  },
  async messages(ticketId, params) {
    return apiRequest(`/agent/tickets/${encodeURIComponent(ticketId)}/messages${queryString(params)}`);
  },
  async sendMessage(ticketId, content, clientMessageId) {
    return apiRequest(
      `/agent/tickets/${encodeURIComponent(ticketId)}/messages`,
      jsonOptions('POST', { content, clientMessageId }),
    );
  },
};

export const supervisorService = {
  async stats() {
    return apiRequest('/supervisor/dashboard/stats');
  },
  async teams() {
    return apiRequest('/supervisor/teams');
  },
  async team(teamId) {
    return apiRequest(`/supervisor/teams/${encodeURIComponent(teamId)}`);
  },
  async teamMembers() {
    return apiRequest('/supervisor/team-members');
  },
  async performance() {
    return apiRequest('/supervisor/performance');
  },
  async monitoring() {
    return apiRequest('/supervisor/monitoring');
  },
  async tickets(params) {
    return apiRequest(`/supervisor/tickets${queryString(params)}`);
  },
  async unassigned(params) {
    return apiRequest(`/supervisor/unassigned${queryString(params)}`);
  },
  async ticket(ticketId) {
    return apiRequest(`/supervisor/tickets/${encodeURIComponent(ticketId)}`);
  },
  async messages(ticketId, params) {
    return apiRequest(`/supervisor/tickets/${encodeURIComponent(ticketId)}/messages${queryString(params)}`);
  },
  async assign(ticketId, agentId) {
    return apiRequest(
      `/supervisor/tickets/${encodeURIComponent(ticketId)}/assign`,
      jsonOptions('PUT', { agentId }),
    );
  },
  async reassign(ticketId, agentId) {
    return apiRequest(
      `/supervisor/tickets/${encodeURIComponent(ticketId)}/reassign`,
      jsonOptions('PUT', { agentId }),
    );
  },
};

export const tenantAdminService = {
  async dashboardStats() {
    return apiRequest('/tenant-admin/dashboard/stats');
  },
  async tickets(params) {
    return apiRequest(`/tenant-admin/tickets${queryString(params)}`);
  },
  async customers() {
    return apiRequest('/tenant-admin/customers');
  },
  async staff(role) {
    return apiRequest(`/tenant-admin/${encodeURIComponent(role)}`);
  },
  async createStaff(role, payload) {
    return apiRequest(
      `/tenant-admin/${encodeURIComponent(role)}`,
      jsonOptions('POST', payload),
    );
  },
  async updateStaffStatus(role, staffId, isActive) {
    return apiRequest(
      `/tenant-admin/${encodeURIComponent(role)}/${encodeURIComponent(staffId)}/status`,
      jsonOptions('PATCH', { isActive }),
    );
  },
  async profile() {
    return apiRequest('/tenant-admin/profile');
  },
  async updateProfile(payload) {
    return apiRequest('/tenant-admin/profile', jsonOptions('PATCH', payload));
  },
};

export const superAdminService = {
  async dashboardStats() {
    return apiRequest('/super-admin/dashboard/stats');
  },
  async companies() {
    return apiRequest('/super-admin/companies');
  },
  async company(companyId, supportAccessId) {
    return apiRequest(
      `/super-admin/companies/${encodeURIComponent(companyId)}${queryString({ supportAccessId })}`,
    );
  },
  async updateCompany(companyId, payload) {
    return apiRequest(
      `/super-admin/companies/${encodeURIComponent(companyId)}`,
      jsonOptions('PATCH', payload),
    );
  },
  async createCompanyAdmin(companyId, payload) {
    return apiRequest(
      `/super-admin/companies/${encodeURIComponent(companyId)}/admins`,
      jsonOptions('POST', payload),
    );
  },
  async companyUsers(companyId) {
    return apiRequest(`/super-admin/companies/${encodeURIComponent(companyId)}/users`);
  },
  async updateCompanyUserStatus(companyId, userId, isActive, reason) {
    return apiRequest(
      `/super-admin/companies/${encodeURIComponent(companyId)}/users/${encodeURIComponent(userId)}/status`,
      jsonOptions('PATCH', { isActive, reason }),
    );
  },
  async companyFeatures(companyId) {
    return apiRequest(`/super-admin/companies/${encodeURIComponent(companyId)}/features`);
  },
  async updateCompanyFeatures(companyId, payload) {
    return apiRequest(
      `/super-admin/companies/${encodeURIComponent(companyId)}/features`,
      jsonOptions('PATCH', payload),
    );
  },
  async createCompany(payload) {
    return apiRequest('/super-admin/companies', jsonOptions('POST', payload));
  },
  async updateCompanyStatus(companyId, isActive, reason) {
    return apiRequest(
      `/super-admin/companies/${encodeURIComponent(companyId)}/status`,
      jsonOptions('PATCH', { isActive, reason }),
    );
  },
  async startSupportAccess(companyId, reason) {
    return apiRequest(
      `/super-admin/companies/${encodeURIComponent(companyId)}/support-access`,
      jsonOptions('POST', { reason }),
    );
  },
  async endSupportAccess(supportAccessId) {
    return apiRequest(
      `/super-admin/support-access/${encodeURIComponent(supportAccessId)}/end`,
      jsonOptions('PATCH', {}),
    );
  },
  async users(params) {
    return apiRequest(`/super-admin/users${queryString(params)}`);
  },
  async reports() {
    return apiRequest('/super-admin/reports');
  },
  async activity() {
    return apiRequest('/super-admin/activity-logs');
  },
  async settings() {
    return apiRequest('/super-admin/settings');
  },
  async updateSettings(payload) {
    return apiRequest('/super-admin/settings', jsonOptions('PATCH', payload));
  },
};

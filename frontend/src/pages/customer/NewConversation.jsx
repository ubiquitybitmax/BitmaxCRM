import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthApiError } from '../../services/auth.service';
import { customerTicketService } from '../../services/support.service';

export function NewConversation() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ subject: '', description: '', priority: 'medium' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const response = await customerTicketService.create(form);
      const ticket = response.ticket ?? response.data?.ticket;
      const ticketId = ticket?.id ?? ticket?._id;
      if (!ticketId) {
        throw new Error('Ticket was created, but the server did not return its identifier.');
      }
      navigate(`/customer/chat?ticketId=${encodeURIComponent(ticketId)}`, {
        state: { emailNotificationQueued: response.emailNotificationQueued !== false },
      });
    } catch (requestError) {
      setError(requestError instanceof AuthApiError && requestError.status === 401
        ? 'Your session expired. Sign in again to create a ticket.'
        : requestError.message || 'Unable to create the ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Create a support ticket</h1>
        <p>Describe the issue and our support team will respond in your CRM conversation.</p>
      </div>
      <form className="support-form" onSubmit={handleSubmit}>
        {error && <div className="alert-error" role="alert">{error}</div>}
        <div className="form-group">
          <label htmlFor="ticket-subject">Subject</label>
          <input id="ticket-subject" value={form.subject} minLength={3} maxLength={200} required
            onChange={(event) => setForm((current) => ({ ...current, subject: event.target.value }))} />
        </div>
        <div className="form-group">
          <label htmlFor="ticket-description">Description</label>
          <textarea id="ticket-description" value={form.description} minLength={3} maxLength={10000} rows={7} required
            onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
        </div>
        <div className="form-group">
          <label htmlFor="ticket-priority">Priority</label>
          <select id="ticket-priority" value={form.priority}
            onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value }))}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
        </div>
        <button className="btn-primary" type="submit" disabled={submitting}>
          {submitting ? 'Creating…' : 'Submit ticket'}
        </button>
      </form>
    </div>
  );
}

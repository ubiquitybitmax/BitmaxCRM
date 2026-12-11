import { EmptyState } from '../../components/common/EmptyState';

export function Conversations() {
  return TenantConversations();
}

export function TenantConversations() {
  return (
    <div>
      <div className="page-header">
        <h1>Conversations</h1>
        <p>View all customer conversations</p>
      </div>

      <div className="section">
        <EmptyState
          icon="💬"
          title="Conversations"
          message="Conversation history will be displayed here."
        />
      </div>
    </div>
  );
}

import { EmptyState } from '../../components/common/EmptyState';

export function LiveChat() {
  return TenantLiveChat();
}

export function TenantLiveChat() {
  return (
    <div>
      <div className="page-header">
        <h1>Live Chat</h1>
        <p>Monitor live chat sessions</p>
      </div>

      <div className="section">
        <EmptyState
          icon="💡"
          title="Live Chat"
          message="Live chat monitoring will be available here."
        />
      </div>
    </div>
  );
}

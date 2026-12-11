import { StaffManager } from './StaffManager';

export function Agents() {
  return (
    <StaffManager
      role="agents"
      title="Agents"
      noun="Agent"
      description="Create and manage support agents in your tenant."
    />
  );
}

export const TenantAgents = Agents;

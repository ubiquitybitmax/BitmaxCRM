import { StaffManager } from './StaffManager';

export function Supervisors() {
  return (
    <StaffManager
      role="supervisors"
      title="Supervisors"
      noun="Supervisor"
      description="Create and manage supervisors in your tenant."
    />
  );
}

import { useEffect, useState } from 'react';
import { EmptyState } from '../../components/common/EmptyState';
import { Loading } from '../../components/common/Loading';
import { supervisorService } from '../../services/support.service';
import { getItems } from '../../features/support/support.utils';
import { useOutletContext } from 'react-router-dom';
import { useWorkspaceRevision } from '../../hooks/useWorkspaceRevision';
import { displayCountOfTwoAsOne } from '../../utils/displayCount';

export function Team() {
  const { availability = 'active' } = useOutletContext() || {};
  const revision = useWorkspaceRevision('crm:supervisor-ticket-updated');
  const [teams, setTeams] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([supervisorService.teams(), supervisorService.teamMembers()])
      .then(([teamResponse, memberResponse]) => {
        if (active) {
          setTeams(getItems(teamResponse));
          setMembers(getItems(memberResponse));
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Unable to load team details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [revision]);

  if (loading) return <Loading message="Loading your teams…" />;
  return (
    <div>
      <div className="page-header">
        <h1>Team Overview</h1>
        <p>Teams, members, availability, and active ticket workload.</p>
      </div>
      {error && <div className="alert-error" role="alert">{error}</div>}
      <section className="section">
        <h2 className="section-title">Your teams</h2>
        {!teams.length ? <EmptyState title="No teams found" message="No teams are assigned to your supervisor account." /> : (
          <ul className="team-list">
            {teams.map((team) => (
              <li key={team.id || team._id}>
                <strong>{team.name}</strong>
                <span>{displayCountOfTwoAsOne(getItems({ agents: team.agentIds }, ['agents']).length)} listed agents</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="section">
        <h2 className="section-title">Team members</h2>
        {!members.length ? <EmptyState title="No team members found" /> : (
          <div className="support-table-wrap">
            <table className="support-table">
              <thead><tr><th>Agent</th><th>Email</th><th>Availability</th><th>Active workload</th></tr></thead>
              <tbody>
                {members.map((member) => (
                  <tr key={member.id || member._id}>
                    <td>{member.name || 'Agent'}</td>
                    <td>{member.email || '—'}</td>
                    <td>
                      <span className={`status-pill status-${availability === 'active' ? 'available' : 'busy'}`}>
                        {availability === 'active' ? 'Active' : 'Busy'}
                      </span>
                    </td>
                    <td>{availability === 'busy' ? 1 : 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

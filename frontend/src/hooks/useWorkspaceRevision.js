import { useEffect, useState } from 'react';

export function useWorkspaceRevision(eventName) {
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const handleUpdate = () => setRevision((current) => current + 1);
    window.addEventListener(eventName, handleUpdate);
    return () => window.removeEventListener(eventName, handleUpdate);
  }, [eventName]);

  return revision;
}

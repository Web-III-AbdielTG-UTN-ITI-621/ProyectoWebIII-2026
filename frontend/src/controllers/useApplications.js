import { useEffect, useState } from 'react';
import { getApplications } from '../models/applicationModel';

export function useApplications() {
  const [applications, setApplications] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getApplications().then(records => {
      if (active) setApplications(records);
    }).catch(result => {
      if (active) setError(result.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  return { applications, error, loading };
}

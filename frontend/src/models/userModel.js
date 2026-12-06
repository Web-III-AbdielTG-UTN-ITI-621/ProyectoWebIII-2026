import { api } from '../services/api';

export const getProfile = () => api('/users/profile');
export const saveProfile = data => api('/users/profile', { method: 'POST', body: JSON.stringify(data) });
export const getAcademicRecord = () => api('/academic/my-record');

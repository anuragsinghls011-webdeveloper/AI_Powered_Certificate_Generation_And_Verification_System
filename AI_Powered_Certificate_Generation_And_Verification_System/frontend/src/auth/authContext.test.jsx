import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider, useAuth } from './AuthContext';
import axios from '../services/api';

jest.mock('../services/api', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    interceptors: { response: { use: jest.fn(() => 1), eject: jest.fn() } }
  },
  API: '/api'
}));

test('login completes in a single POST /auth/login round-trip without calling GET /auth/me', async () => {
  localStorage.clear();
  axios.get.mockClear();
  axios.post.mockClear();
  axios.post.mockResolvedValueOnce({
    data: {
      access_token: 'acc-1',
      refresh_token: 'ref-1',
      user: { id: 'u-1', name: 'Anurag', email: 'anurag@example.com' },
      organization: { id: 'org-1', name: 'Campus One' },
      membership: { organization_id: 'org-1', role: 'admin', permissions: ['*'] },
      memberships: [
        { organization_id: 'org-1', role: 'admin', organization: { id: 'org-1', name: 'Campus One' }, permissions: ['*'] },
        { organization_id: 'org-2', role: 'editor', organization: { id: 'org-2', name: 'Campus Two' }, permissions: [] }
      ]
    }
  });

  let latestAuth;
  function Probe() {
    latestAuth = useAuth();
    return null;
  }

  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  try {
    await act(async () => {
      root.render(
        <AuthProvider>
          <Probe />
        </AuthProvider>
      );
    });
    let result;
    await act(async () => {
      result = await latestAuth.login('anurag@example.com', 'Secret123');
    });
    expect(result).toEqual({ ok: true });
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(axios.post).toHaveBeenCalledWith('/api/auth/login', {
      email: 'anurag@example.com',
      password: 'Secret123'
    });
    expect(axios.get).not.toHaveBeenCalled();
    expect(latestAuth.user.id).toBe('u-1');
    expect(latestAuth.organization.name).toBe('Campus One');
    expect(latestAuth.memberships).toHaveLength(2);
    expect(localStorage.getItem('access_token')).toBe('acc-1');
  } finally {
    act(() => root.unmount());
    localStorage.clear();
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});

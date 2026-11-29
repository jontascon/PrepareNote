import { render, screen, fireEvent } from '@testing-library/react';
import App from './App.jsx';

function fakeServer(url) {
  let data = { success: true };

  if (url === '/getUser/') {
    data = { success: true, id: 1, username: 'ritam', email: 'ritam@example.com', is_moderator: false, token: 'abc123' };
  }

  if (url === '/notes/') {
    data = { success: true, notes: [] };
  }

  if (url === '/exams/') {
    data = { success: true, exams: [] };
  }

  if (url === '/notes/public/') {
    data = {
      success: true,
      notes: [{ note_id: 9, title: 'Peering', content: 'Peering is not transitive', is_public: true, username: 'tim', topic_id: null, topic_name: null }],
    };
  }

  return Promise.resolve({ json: () => Promise.resolve(data) });
}

beforeEach(() => {
  localStorage.clear();
  globalThis.fetch = vi.fn(fakeServer);
});

function logInAsRitam() {
  fireEvent.change(document.getElementById('login-username'), { target: { value: 'ritam' } });
  fireEvent.change(document.getElementById('login-password'), { target: { value: 'test-password-123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Log In' }));
}

function findCall(url) {
  for (let i = 0; i < fetch.mock.calls.length; i++) {
    if (fetch.mock.calls[i][0] === url) {
      return fetch.mock.calls[i];
    }
  }
  return null;
}

test('shows the PrepareNote name', () => {
  render(<App />);
  expect(screen.getByText('PrepareNote')).toBeTruthy();
});

test('shows the sign up and log in forms when nobody is logged in', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Create Account' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Log In' })).toBeTruthy();
});

test('shows the notes after logging in and goes back after logging out', async () => {
  render(<App />);
  logInAsRitam();

  expect(await screen.findByText('Logged in as ritam')).toBeTruthy();
  expect(screen.getByText('No notes yet. Write your first one!')).toBeTruthy();

  fireEvent.click(screen.getByText('Log Out'));

  expect(await screen.findByRole('heading', { name: 'Log In' })).toBeTruthy();
});

test('log out tells the backend to delete the token', async () => {
  render(<App />);
  logInAsRitam();
  expect(await screen.findByText('Logged in as ritam')).toBeTruthy();

  fireEvent.click(screen.getByText('Log Out'));
  expect(await screen.findByRole('heading', { name: 'Log In' })).toBeTruthy();

  const logoutCall = findCall('/logout/');
  expect(logoutCall[1].method).toBe('POST');
  expect(logoutCall[1].headers.Authorization).toBe('Token abc123');
});

test('stays logged in after the page is refreshed', async () => {
  const firstPage = render(<App />);
  logInAsRitam();
  expect(await screen.findByText('Logged in as ritam')).toBeTruthy();

  firstPage.unmount();
  render(<App />);

  expect(screen.getByText('Logged in as ritam')).toBeTruthy();
});

test('is logged out after a refresh if the user logged out', async () => {
  const firstPage = render(<App />);
  logInAsRitam();
  expect(await screen.findByText('Logged in as ritam')).toBeTruthy();
  fireEvent.click(screen.getByText('Log Out'));
  expect(await screen.findByRole('heading', { name: 'Log In' })).toBeTruthy();

  firstPage.unmount();
  render(<App />);

  expect(screen.getByRole('heading', { name: 'Log In' })).toBeTruthy();
});

test('switches between My Notes and Public Notes', async () => {
  render(<App />);
  logInAsRitam();
  expect(await screen.findByText('No notes yet. Write your first one!')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Public Notes' }));

  expect(await screen.findByText('Shared by tim')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Public Notes' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'New Note' })).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'My Notes' }));

  expect(await screen.findByRole('heading', { name: 'New Note' })).toBeTruthy();
  expect(screen.queryByText('Shared by tim')).toBeNull();
});

test('starts on My Notes after logging out and back in', async () => {
  render(<App />);
  logInAsRitam();
  expect(await screen.findByText('Logged in as ritam')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Public Notes' }));
  expect(await screen.findByText('Shared by tim')).toBeTruthy();

  fireEvent.click(screen.getByText('Log Out'));
  expect(await screen.findByRole('heading', { name: 'Log In' })).toBeTruthy();
  logInAsRitam();

  expect(await screen.findByRole('heading', { name: 'New Note' })).toBeTruthy();
});

test('asks to log in again if the saved login has no token', () => {
  localStorage.setItem('user', JSON.stringify({ id: 1, username: 'ritam', email: 'ritam@example.com' }));

  render(<App />);

  expect(screen.getByRole('heading', { name: 'Log In' })).toBeTruthy();
});

test('asks to log in again if the saved login has a bad token', () => {
  localStorage.setItem('user', JSON.stringify({ id: 1, username: 'ritam', email: 'ritam@example.com', token: 'abc"; alert(1)' }));

  render(<App />);

  expect(screen.getByRole('heading', { name: 'Log In' })).toBeTruthy();
});

test('asks to log in again if the saved login is broken', () => {
  localStorage.setItem('user', '{not json');

  render(<App />);

  expect(screen.getByRole('heading', { name: 'Log In' })).toBeTruthy();
});

test('only saves the expected login fields in the browser', async () => {
  globalThis.fetch = vi.fn((url) => {
    if (url === '/getUser/') {
      return Promise.resolve({
        json: () => Promise.resolve({ success: true, id: 1, username: 'ritam', email: 'ritam@example.com', is_moderator: false, token: 'abc123', extra: 'not needed' }),
      });
    }
    return fakeServer(url);
  });
  render(<App />);
  logInAsRitam();

  expect(await screen.findByRole('heading', { name: 'New Note' })).toBeTruthy();
  const saved = JSON.parse(localStorage.getItem('user'));
  expect(saved).toEqual({ id: 1, username: 'ritam', email: 'ritam@example.com', isModerator: false, token: 'abc123' });
});

test('does not log in if the server sends a bad token', async () => {
  globalThis.fetch = vi.fn((url) => {
    if (url === '/getUser/') {
      return Promise.resolve({
        json: () => Promise.resolve({ success: true, id: 1, username: 'ritam', email: 'ritam@example.com', is_moderator: false, token: '../../logout' }),
      });
    }
    return fakeServer(url);
  });
  render(<App />);
  logInAsRitam();

  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(localStorage.getItem('user')).toBe(null);
  expect(screen.getByRole('heading', { name: 'Log In' })).toBeTruthy();
});

test('logs in a user whose username has accented letters', async () => {
  globalThis.fetch = vi.fn((url) => {
    if (url === '/getUser/') {
      return Promise.resolve({
        json: () => Promise.resolve({ success: true, id: 2, username: 'José_Ñúñez', email: 'jose@example.com', is_moderator: false, token: 'abc123' }),
      });
    }
    return fakeServer(url);
  });
  render(<App />);
  logInAsRitam();

  expect(await screen.findByText('Logged in as José_Ñúñez')).toBeTruthy();
  expect(JSON.parse(localStorage.getItem('user')).username).toBe('José_Ñúñez');
});

test('keeps a saved login whose username uses letters from other languages', () => {
  localStorage.setItem('user', JSON.stringify({ id: 3, username: '李明', email: 'li@example.com', isModerator: false, token: 'abc123' }));

  render(<App />);

  expect(screen.getByText('Logged in as 李明')).toBeTruthy();
});

test('asks to log in again if the saved username has characters Django does not allow', () => {
  localStorage.setItem('user', JSON.stringify({ id: 1, username: 'ritam <b>', email: 'ritam@example.com', isModerator: false, token: 'abc123' }));

  render(<App />);

  expect(screen.getByRole('heading', { name: 'Log In' })).toBeTruthy();
});

test('changing the username on the profile page updates the navbar and the saved login', async () => {
  globalThis.fetch = vi.fn((url, options) => {
    if (url === '/profile/') {
      let profile = { id: 1, username: 'ritam', email: 'ritam@example.com', is_moderator: false, date_joined: '2026-10-20', note_count: 0, public_note_count: 0 };
      if (options && options.method === 'PUT') {
        profile = { ...profile, username: 'ritam_r' };
      }
      return Promise.resolve({ json: () => Promise.resolve({ success: true, profile: profile }) });
    }
    return fakeServer(url);
  });
  render(<App />);
  logInAsRitam();
  expect(await screen.findByRole('heading', { name: 'New Note' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Profile' }));
  expect(await screen.findByText('Member since 2026-10-20')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'ritam_r' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save Profile' }));

  expect(await screen.findByText('Logged in as ritam_r')).toBeTruthy();
  expect(JSON.parse(localStorage.getItem('user')).username).toBe('ritam_r');
  expect(JSON.parse(localStorage.getItem('user')).token).toBe('abc123');
});

test('a moderator can open the report queue from the navbar', async () => {
  globalThis.fetch = vi.fn((url) => {
    if (url === '/getUser/') {
      return Promise.resolve({
        json: () => Promise.resolve({ success: true, id: 9, username: 'jon', email: 'jon@example.com', is_moderator: true, token: 'mod123' }),
      });
    }
    if (url === '/reports/') {
      return Promise.resolve({ status: 200, json: () => Promise.resolve({ success: true, reports: [] }) });
    }
    return fakeServer(url);
  });
  render(<App />);
  logInAsRitam();
  expect(await screen.findByRole('heading', { name: 'New Note' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Reports' }));

  expect(await screen.findByText('No reported notes right now. Nice!')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Reported Notes' })).toBeTruthy();
});

test('a regular user has no way to open the report queue', async () => {
  render(<App />);
  logInAsRitam();

  expect(await screen.findByRole('heading', { name: 'New Note' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Reports' })).toBe(null);
});

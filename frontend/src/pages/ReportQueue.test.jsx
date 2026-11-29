import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ReportQueue from './ReportQueue.jsx';

const moderator = { id: 9, username: 'jon', email: 'jon@example.com', isModerator: true, token: 'mod123' };

function makeReport(reportId, noteId, reporterId, title, reason) {
  return {
    report_id: reportId,
    note_id: noteId,
    reporter_id: reporterId,
    reason: reason,
    note: { note_id: noteId, title: title, content: 'Text of ' + title, username: 'tim', is_public: true },
  };
}

let queue = [];

function fakeServer(url, options) {
  let data = { success: true, reports: queue };

  if (options && options.method === 'POST') {
    const parts = url.split('/');
    const noteId = Number(parts[2]);
    const reporterId = Number(parts[4]);
    const left = [];
    for (let i = 0; i < queue.length; i++) {
      if (queue[i].note_id !== noteId || queue[i].reporter_id !== reporterId) {
        left.push(queue[i]);
      }
    }
    queue = left;
    data = { success: true };
  }

  if (options && options.method === 'DELETE') {
    const noteId = Number(url.split('/')[2]);
    const left = [];
    for (let i = 0; i < queue.length; i++) {
      if (queue[i].note_id !== noteId) {
        left.push(queue[i]);
      }
    }
    queue = left;
    data = { success: true };
  }

  return Promise.resolve({ status: 200, json: () => Promise.resolve(data) });
}

function findCall(method) {
  for (let i = 0; i < fetch.mock.calls.length; i++) {
    const options = fetch.mock.calls[i][1];
    if (options && options.method === method) {
      return fetch.mock.calls[i];
    }
  }
  return null;
}

function countQueueLoads() {
  let count = 0;
  for (let i = 0; i < fetch.mock.calls.length; i++) {
    if (fetch.mock.calls[i][0] === '/reports/') {
      count = count + 1;
    }
  }
  return count;
}

beforeEach(() => {
  queue = [
    makeReport(1, 5, 2, 'Peering', 'This is copied from a website'),
    makeReport(2, 5, 3, 'Peering', 'Wrong answer'),
    makeReport(3, 8, 2, 'Subnetting', 'Spam'),
  ];
  globalThis.fetch = vi.fn(fakeServer);
  window.confirm = vi.fn(() => true);
});

test('loads the reported notes from the backend with the token', async () => {
  render(<ReportQueue user={moderator} />);

  expect(await screen.findByText('Subnetting')).toBeTruthy();
  expect(fetch.mock.calls[0][0]).toBe('/reports/');
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Token mod123');
});

test('shows each reported note with its author, text and reason', async () => {
  render(<ReportQueue user={moderator} />);

  expect(await screen.findByText('This is copied from a website')).toBeTruthy();
  expect(screen.getByText('Wrong answer')).toBeTruthy();
  expect(screen.getAllByText('Written by tim').length).toBe(3);
  expect(screen.getByText('Text of Subnetting')).toBeTruthy();
});

test('shows a loading message until the reports arrive', async () => {
  render(<ReportQueue user={moderator} />);

  expect(screen.getByText('Loading reported notes...')).toBeTruthy();
  expect(await screen.findByText('Subnetting')).toBeTruthy();
});

test('shows a message when there are no reported notes', async () => {
  queue = [];
  render(<ReportQueue user={moderator} />);

  expect(await screen.findByText('No reported notes right now. Nice!')).toBeTruthy();
});

test('dismissing a report sends it to the API and refreshes the queue', async () => {
  render(<ReportQueue user={moderator} />);
  expect(await screen.findByText('Spam')).toBeTruthy();

  fireEvent.click(screen.getAllByRole('button', { name: 'Dismiss Report' })[2]);

  expect(await screen.findByText('Report dismissed. The note stays public.')).toBeTruthy();
  const postCall = findCall('POST');
  expect(postCall[0]).toBe('/notes/8/removeReport/2');
  expect(postCall[1].headers.Authorization).toBe('Token mod123');
  await waitFor(() => expect(screen.queryByText('Spam')).toBe(null));
  expect(countQueueLoads()).toBe(2);
  expect(screen.getByText('Wrong answer')).toBeTruthy();
});

test('removing a note asks first, sends it to the API and refreshes the queue', async () => {
  render(<ReportQueue user={moderator} />);
  expect(await screen.findByText('Wrong answer')).toBeTruthy();

  fireEvent.click(screen.getAllByRole('button', { name: 'Remove Note' })[0]);

  expect(window.confirm).toHaveBeenCalled();
  expect(await screen.findByText('Note removed.')).toBeTruthy();
  const deleteCall = findCall('DELETE');
  expect(deleteCall[0]).toBe('/notes/5/removeReportedNote/');
  expect(deleteCall[1].headers.Authorization).toBe('Token mod123');
  await waitFor(() => expect(screen.queryByText('Wrong answer')).toBe(null));
  expect(screen.queryByText('This is copied from a website')).toBe(null);
  expect(screen.getByText('Spam')).toBeTruthy();
});

test('saying no to the confirm box does not remove the note', async () => {
  window.confirm = vi.fn(() => false);
  render(<ReportQueue user={moderator} />);
  expect(await screen.findByText('Spam')).toBeTruthy();

  fireEvent.click(screen.getAllByRole('button', { name: 'Remove Note' })[2]);

  expect(findCall('DELETE')).toBe(null);
  expect(screen.getByText('Spam')).toBeTruthy();
});

test('shows the error from the server when dismissing fails and keeps the queue', async () => {
  globalThis.fetch = vi.fn((url, options) => {
    if (options && options.method === 'POST') {
      return Promise.resolve({ status: 404, json: () => Promise.resolve({ success: false, error: 'Report not found' }) });
    }
    return fakeServer(url, options);
  });
  render(<ReportQueue user={moderator} />);
  expect(await screen.findByText('Spam')).toBeTruthy();

  fireEvent.click(screen.getAllByRole('button', { name: 'Dismiss Report' })[2]);

  expect(await screen.findByText('Could not dismiss the report: Report not found')).toBeTruthy();
  expect(screen.getByText('Spam')).toBeTruthy();
  expect(countQueueLoads()).toBe(1);
});

test('shows the error from the server when removing a note fails', async () => {
  globalThis.fetch = vi.fn((url, options) => {
    if (options && options.method === 'DELETE') {
      return Promise.resolve({ status: 401, json: () => Promise.resolve({ success: false, error: 'Only moderators can remove reported notes' }) });
    }
    return fakeServer(url, options);
  });
  render(<ReportQueue user={moderator} />);
  expect(await screen.findByText('Spam')).toBeTruthy();

  fireEvent.click(screen.getAllByRole('button', { name: 'Remove Note' })[2]);

  expect(await screen.findByText('Could not remove the note: Only moderators can remove reported notes')).toBeTruthy();
  expect(screen.getByText('Spam')).toBeTruthy();
});

test('tells non-moderators they cannot see the queue', async () => {
  globalThis.fetch = vi.fn(() => Promise.resolve({
    status: 401,
    json: () => Promise.resolve({ success: false, error: 'Only moderators can access outstanding reports' }),
  }));
  render(<ReportQueue user={{ ...moderator, isModerator: false }} />);

  expect(await screen.findByText('Only moderators can see reported notes.')).toBeTruthy();
  expect(screen.queryByText('No reported notes right now. Nice!')).toBe(null);
});

test('shows an error when the queue cannot be loaded', async () => {
  globalThis.fetch = vi.fn(() => Promise.resolve({ status: 500, json: () => Promise.resolve({ success: false }) }));
  render(<ReportQueue user={moderator} />);

  expect(await screen.findByText('Could not load the reported notes.')).toBeTruthy();
});

test('shows an error when the server cannot be reached', async () => {
  globalThis.fetch = vi.fn(() => Promise.reject(new Error('offline')));
  render(<ReportQueue user={moderator} />);

  expect(await screen.findByText('Could not connect to the server. Please try again later.')).toBeTruthy();
});

test('does not send a request for a report with a bad id', async () => {
  queue = [{ ...makeReport(1, '5/../../logout', 2, 'Bad note', 'Bad'), note_id: '5/../../logout' }];
  render(<ReportQueue user={moderator} />);
  expect(await screen.findByText('Bad note')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Dismiss Report' }));
  expect(screen.getByText('Could not dismiss the report.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Remove Note' }));
  expect(screen.getByText('Could not remove the note.')).toBeTruthy();

  expect(findCall('POST')).toBe(null);
  expect(findCall('DELETE')).toBe(null);
  expect(window.confirm).not.toHaveBeenCalled();
});

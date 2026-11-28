import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import PublicNotes from './PublicNotes.jsx';

const user = { id: 1, username: 'jessy', email: 'jessy@example.com', isModerator: false, token: 'abc123' };

const sharedNotes = [
  {
    note_id: 9,
    title: 'Peering',
    content: 'Peering is not transitive',
    study_status: 'confident',
    is_public: true,
    username: 'tim',
    user_id: 2,
    topic_id: 3,
    topic_name: 'AWS > Networking > VPC Peering',
  },
  {
    note_id: 4,
    title: 'Subnetting',
    content: 'A /24 network has 256 addresses',
    study_status: 'learning',
    is_public: true,
    username: 'ritam',
    user_id: 3,
    topic_id: null,
    topic_name: null,
  },
];

function serverWith(data) {
  return vi.fn(() => Promise.resolve({ json: () => Promise.resolve(data) }));
}

test('loads the public notes from the backend with the token', async () => {
  globalThis.fetch = serverWith({ success: true, notes: sharedNotes });

  render(<PublicNotes user={user} />);

  expect(await screen.findByText('Peering')).toBeTruthy();
  expect(fetch.mock.calls[0][0]).toBe('/notes/public/');
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Token abc123');
});

test('shows who shared each note and its topic', async () => {
  globalThis.fetch = serverWith({ success: true, notes: sharedNotes });

  render(<PublicNotes user={user} />);

  expect(await screen.findByText('Shared by tim')).toBeTruthy();
  expect(screen.getByText('Shared by ritam')).toBeTruthy();
  expect(screen.getByText('AWS > Networking > VPC Peering')).toBeTruthy();
  expect(screen.getByText('A /24 network has 256 addresses')).toBeTruthy();
});

test('shows the source on shared notes that have one', async () => {
  const notesWithSource = [{ ...sharedNotes[0], source: 'AWS Networking lecture' }, sharedNotes[1]];
  globalThis.fetch = serverWith({ success: true, notes: notesWithSource });

  render(<PublicNotes user={user} />);

  expect(await screen.findByText('Source: AWS Networking lecture')).toBeTruthy();
  expect(screen.getAllByText(/^Source:/).length).toBe(1);
});

test('shows a loading message until the notes arrive', async () => {
  globalThis.fetch = serverWith({ success: true, notes: sharedNotes });

  render(<PublicNotes user={user} />);

  expect(screen.getByText('Loading public notes...')).toBeTruthy();
  expect(await screen.findByText('Peering')).toBeTruthy();
  expect(screen.queryByText('Loading public notes...')).toBeNull();
});

test('shows a message when nobody has shared a note yet', async () => {
  globalThis.fetch = serverWith({ success: true, notes: [] });

  render(<PublicNotes user={user} />);

  expect(await screen.findByText('No public notes yet. Check back later!')).toBeTruthy();
});

test('does not show edit or delete buttons on other users notes', async () => {
  globalThis.fetch = serverWith({ success: true, notes: sharedNotes });

  render(<PublicNotes user={user} />);

  expect(await screen.findByText('Peering')).toBeTruthy();
  expect(screen.queryByText('Edit')).toBeNull();
  expect(screen.queryByText('Delete')).toBeNull();
});

test('shows an error when the notes cannot be loaded', async () => {
  globalThis.fetch = serverWith({ success: false, error: 'Invalid token.' });

  render(<PublicNotes user={user} />);

  expect(await screen.findByText('Could not load public notes.')).toBeTruthy();
  expect(screen.queryByText('No public notes yet. Check back later!')).toBeNull();
});

test('shows an error when the server cannot be reached', async () => {
  globalThis.fetch = vi.fn().mockRejectedValue(new Error('Failed to fetch'));

  render(<PublicNotes user={user} />);

  expect(await screen.findByText('Could not connect to the server. Please try again later.')).toBeTruthy();
});

test('searching public notes shows only the notes that match the title or text', async () => {
  globalThis.fetch = serverWith({ success: true, notes: sharedNotes });
  render(<PublicNotes user={user} />);
  expect(await screen.findByText('Subnetting')).toBeTruthy();

  fireEvent.change(screen.getByLabelText('Search public notes'), { target: { value: 'TRANSITIVE' } });

  expect(screen.getByText('Peering')).toBeTruthy();
  expect(screen.queryByText('Subnetting')).toBe(null);
});

test('searching public notes does not put the search text in the request', async () => {
  globalThis.fetch = serverWith({ success: true, notes: sharedNotes });
  render(<PublicNotes user={user} />);
  expect(await screen.findByText('Peering')).toBeTruthy();

  fireEvent.change(screen.getByLabelText('Search public notes'), { target: { value: '../logout?x=1' } });

  expect(fetch.mock.calls[0][0]).toBe('/notes/public/');
  for (let i = 0; i < fetch.mock.calls.length; i++) {
    expect(fetch.mock.calls[i][0].includes('logout')).toBe(false);
  }
});

test('shows a message when no public notes match the search', async () => {
  globalThis.fetch = serverWith({ success: true, notes: sharedNotes });
  render(<PublicNotes user={user} />);
  expect(await screen.findByText('Peering')).toBeTruthy();

  fireEvent.change(screen.getByLabelText('Search public notes'), { target: { value: 'kubernetes' } });

  expect(screen.getByText('No public notes match your search.')).toBeTruthy();
});

test('clearing the public notes search shows every note again', async () => {
  globalThis.fetch = serverWith({ success: true, notes: sharedNotes });
  render(<PublicNotes user={user} />);
  expect(await screen.findByText('Peering')).toBeTruthy();

  fireEvent.change(screen.getByLabelText('Search public notes'), { target: { value: 'peering' } });
  fireEvent.change(screen.getByLabelText('Search public notes'), { target: { value: '' } });

  expect(screen.getByText('Peering')).toBeTruthy();
  expect(screen.getByText('Subnetting')).toBeTruthy();
});

test('the public notes search box allows at most 200 characters', async () => {
  globalThis.fetch = serverWith({ success: true, notes: sharedNotes });
  render(<PublicNotes user={user} />);

  expect(screen.getByLabelText('Search public notes').getAttribute('maxLength')).toBe('200');
  expect(await screen.findByText('Peering')).toBeTruthy();
});

// Reporting public notes (#22)

function reportServer(reportReply) {
  return vi.fn((url, options) => {
    let data = { success: true, notes: sharedNotes };
    if (options && options.method === 'POST') {
      data = reportReply;
    }
    return Promise.resolve({ json: () => Promise.resolve(data) });
  });
}

function findPost() {
  for (let i = 0; i < fetch.mock.calls.length; i++) {
    const options = fetch.mock.calls[i][1];
    if (options && options.method === 'POST') {
      return fetch.mock.calls[i];
    }
  }
  return null;
}

async function openReportForm() {
  render(<PublicNotes user={user} />);
  const reportButtons = await screen.findAllByRole('button', { name: 'Report' });
  fireEvent.click(reportButtons[0]);
}

test('each shared note has a Report button', async () => {
  globalThis.fetch = reportServer({ success: true });

  render(<PublicNotes user={user} />);

  const reportButtons = await screen.findAllByRole('button', { name: 'Report' });
  expect(reportButtons.length).toBe(2);
});

test('reports a note through the API with a reason', async () => {
  globalThis.fetch = reportServer({ success: true, report: { report_id: 1, note_id: 9, reason: 'Copied from a paid course' } });
  await openReportForm();

  fireEvent.change(screen.getByLabelText('Why are you reporting this note?'), { target: { value: 'Copied from a paid course' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send Report' }));

  expect(await screen.findByText('Thanks for reporting. A moderator will review this note.')).toBeTruthy();
  const postCall = findPost();
  expect(postCall[0]).toBe('/notes/9/report/');
  expect(postCall[1].headers.Authorization).toBe('Token abc123');
  expect(JSON.parse(postCall[1].body).reason).toBe('Copied from a paid course');
});

test('a reported note shows Reported instead of the Report button', async () => {
  globalThis.fetch = reportServer({ success: true });
  await openReportForm();

  fireEvent.change(screen.getByLabelText('Why are you reporting this note?'), { target: { value: 'Spam' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send Report' }));

  expect(await screen.findByText('Reported')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'Report' }).length).toBe(1);
  expect(screen.queryByLabelText('Why are you reporting this note?')).toBeNull();
});

test('asks for a reason before sending a report', async () => {
  globalThis.fetch = reportServer({ success: true });
  await openReportForm();

  fireEvent.change(screen.getByLabelText('Why are you reporting this note?'), { target: { value: '   ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send Report' }));

  expect(await screen.findByText('Please tell us why you are reporting this note.')).toBeTruthy();
  expect(findPost()).toBeNull();
});

test('cancel closes the report form without sending', async () => {
  globalThis.fetch = reportServer({ success: true });
  await openReportForm();

  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

  expect(screen.queryByLabelText('Why are you reporting this note?')).toBeNull();
  expect(screen.getAllByRole('button', { name: 'Report' }).length).toBe(2);
  expect(findPost()).toBeNull();
});

test('notes you already reported stay marked after reloading', async () => {
  const notes = [{ ...sharedNotes[0], reported: true }, sharedNotes[1]];
  globalThis.fetch = serverWith({ success: true, notes: notes });

  render(<PublicNotes user={user} />);

  expect(await screen.findByText('Reported')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'Report' }).length).toBe(1);
});

test('shows the error from the server when a report fails', async () => {
  globalThis.fetch = reportServer({ success: false, error: 'You already reported this note.' });
  await openReportForm();

  fireEvent.change(screen.getByLabelText('Why are you reporting this note?'), { target: { value: 'Spam' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send Report' }));

  expect(await screen.findByText('Could not report the note: You already reported this note.')).toBeTruthy();
  expect(screen.queryByText('Reported')).toBeNull();
});

test('the reason box allows at most 500 characters', async () => {
  globalThis.fetch = reportServer({ success: true });
  await openReportForm();

  expect(screen.getByLabelText('Why are you reporting this note?').getAttribute('maxLength')).toBe('500');
});

test('shows an error when a report cannot reach the server', async () => {
  globalThis.fetch = vi.fn((url, options) => {
    if (options && options.method === 'POST') {
      return Promise.reject(new Error('Failed to fetch'));
    }
    return Promise.resolve({ json: () => Promise.resolve({ success: true, notes: sharedNotes }) });
  });
  await openReportForm();

  fireEvent.change(screen.getByLabelText('Why are you reporting this note?'), { target: { value: 'Spam' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send Report' }));

  expect(await screen.findByText('Could not connect to the server. Please try again later.')).toBeTruthy();
  expect(screen.queryByText('Reported')).toBeNull();
});

test('does not send a report when the note id is not a number', async () => {
  const badNote = { ...sharedNotes[0], note_id: '../../logout' };
  globalThis.fetch = vi.fn((url, options) => {
    let data = { success: true, notes: [badNote] };
    if (options && options.method === 'POST') {
      data = { success: true };
    }
    return Promise.resolve({ json: () => Promise.resolve(data) });
  });
  await openReportForm();

  fireEvent.change(screen.getByLabelText('Why are you reporting this note?'), { target: { value: 'Spam' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send Report' }));

  expect(await screen.findByText('Could not report the note.')).toBeTruthy();
  expect(findPost()).toBeNull();
});

// Bookmarking public notes (#25)

function bookmarkServer(bookmarkReply = { success: true, bookmarked: true }) {
  return vi.fn((url, options) => {
    if (url === '/contributors/favorites/') {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          contributors: [],
        }),
      });
    }
    if (url === '/contributors/2/favorite/' || url === '/contributors/3/favorite/') {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          favorited: options?.method === 'POST',
        }),
      });
    }
    if (url.includes('/bookmark/')) {
      return Promise.resolve({
        ok: bookmarkReply.success,
        json: () => Promise.resolve(bookmarkReply),
      });
    }

    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ success: true, notes: sharedNotes }),
    });
  });
}

test('each shared note has a Bookmark button', async () => {
  globalThis.fetch = bookmarkServer();

  render(<PublicNotes user={user} />);

  const buttons = await screen.findAllByRole('button', { name: 'Bookmark' });
  expect(buttons.length).toBe(2);
});

test('bookmarks a public note through the API', async () => {
  globalThis.fetch = bookmarkServer();

  render(<PublicNotes user={user} />);

  const buttons = await screen.findAllByRole('button', { name: 'Bookmark' });
  fireEvent.click(buttons[0]);

  expect(await screen.findByRole('button', { name: 'Remove Bookmark' })).toBeTruthy();

  const bookmarkCall = fetch.mock.calls.find(
    (call) => call[0] === '/notes/9/bookmark/'
  );

  expect(bookmarkCall).toBeTruthy();
  expect(bookmarkCall[1].method).toBe('POST');
  expect(bookmarkCall[1].headers.Authorization).toBe('Token abc123');
});

test('removes an existing bookmark through the API', async () => {
  const notes = [{ ...sharedNotes[0], bookmarked: true }, sharedNotes[1]];

  globalThis.fetch = vi.fn((url, options) => {
    if (url === '/contributors/favorites/') {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          contributors: [],
        }),
      });
    }
    if (options && options.method === 'DELETE') {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true, bookmarked: false }),
      });
    }

    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ success: true, notes }),
    });
  });

  render(<PublicNotes user={user} />);

  const removeButton = await screen.findByRole('button', {
    name: 'Remove Bookmark',
  });
  fireEvent.click(removeButton);

  await screen.findAllByRole('button', { name: 'Bookmark' });

  const deleteCall = fetch.mock.calls.find(
    (call) => call[0] === '/notes/9/bookmark/'
  );

  expect(deleteCall).toBeTruthy();
  expect(deleteCall[1].method).toBe('DELETE');
  expect(deleteCall[1].headers.Authorization).toBe('Token abc123');
});

test('shows an error when bookmarking fails', async () => {
  globalThis.fetch = bookmarkServer({
    success: false,
    error: 'Could not save bookmark.',
  });

  render(<PublicNotes user={user} />);

  const buttons = await screen.findAllByRole('button', { name: 'Bookmark' });
  fireEvent.click(buttons[0]);

  expect(await screen.findByText('Could not save bookmark.')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'Bookmark' }).length).toBe(2);
});

// Favorite contributors (#26)

test('favorites a contributor through the API', async () => {
  globalThis.fetch = bookmarkServer();

  render(<PublicNotes user={user} />);

  const buttons = await screen.findAllByRole('button', {
    name: 'Favorite Contributor',
  });

  expect(buttons.length).toBe(2);

  fireEvent.click(buttons[0]);

  expect(
    await screen.findByRole('button', {
      name: 'Remove Favorite Contributor',
    })
  ).toBeTruthy();

  const favoriteCall = fetch.mock.calls.find(
    (call) => call[0] === '/contributors/2/favorite/'
  );

  expect(favoriteCall).toBeTruthy();
  expect(favoriteCall[1].method).toBe('POST');
  expect(favoriteCall[1].headers.Authorization).toBe('Token abc123');
});

test('removes a favorite contributor through the API', async () => {
  globalThis.fetch = bookmarkServer();

  render(<PublicNotes user={user} />);

  const favoriteButtons = await screen.findAllByRole('button', {
    name: 'Favorite Contributor',
  });

  fireEvent.click(favoriteButtons[0]);

  const removeButton = await screen.findByRole('button', {
    name: 'Remove Favorite Contributor',
  });

  fireEvent.click(removeButton);

  await waitFor(() => {
    expect(
      screen.getAllByRole('button', {
        name: 'Favorite Contributor',
      })
    ).toHaveLength(2);
  });

  const deleteCall = fetch.mock.calls.find(
    (call) =>
      call[0] === '/contributors/2/favorite/' &&
      call[1].method === 'DELETE'
  );

  expect(deleteCall).toBeTruthy();
  expect(deleteCall[1].headers.Authorization).toBe('Token abc123');
});
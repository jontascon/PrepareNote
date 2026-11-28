import { useState, useEffect } from 'react';

function toId(value) {
  const id = Number(value);
  if (Number.isInteger(id) && id > 0) {
    return id;
  }
  return null;
}

function ReportQueue(props) {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [workingId, setWorkingId] = useState(null);
  const [reloadCount, setReloadCount] = useState(0);

  const authHeader = 'Token ' + props.user.token;

  useEffect(() => {
    async function loadReports() {
      try {
        const response = await fetch('/reports/', {
          headers: { Authorization: authHeader },
        });
        const data = await response.json();

        if (data.success) {
          setReports(data.reports);
          setErrorMessage('');
        } else if (response.status === 401 || response.status === 403) {
          setErrorMessage('Only moderators can see reported notes.');
        } else {
          setErrorMessage('Could not load the reported notes.');
        }
      } catch (error) {
        console.log(error);
        setErrorMessage('Could not connect to the server. Please try again later.');
      }
      setLoading(false);
    }

    loadReports().catch((error) => console.log(error));
  }, [authHeader, reloadCount]);

  async function dismissReport(report) {
    const noteId = toId(report.note_id);
    const reporterId = toId(report.reporter_id);
    if (noteId === null || reporterId === null) {
      setActionError('Could not dismiss the report.');
      return;
    }

    setWorkingId(report.report_id);
    setActionMessage('');
    setActionError('');

    try {
      const response = await fetch(
        '/notes/' + encodeURIComponent(noteId) + '/removeReport/' + encodeURIComponent(reporterId),
        {
          method: 'POST',
          headers: { Authorization: authHeader },
        },
      );
      const data = await response.json();

      if (data.success) {
        setActionMessage('Report dismissed. The note stays public.');
        setReloadCount(reloadCount + 1);
      } else {
        setActionError('Could not dismiss the report: ' + data.error);
      }
    } catch (error) {
      console.log(error);
      setActionError('Could not connect to the server. Please try again later.');
    }
    setWorkingId(null);
  }

  async function removeNote(report) {
    const noteId = toId(report.note_id);
    if (noteId === null) {
      setActionError('Could not remove the note.');
      return;
    }

    if (!window.confirm('Remove "' + report.note.title + '"? This deletes the note for everyone.')) {
      return;
    }

    setWorkingId(report.report_id);
    setActionMessage('');
    setActionError('');

    try {
      const response = await fetch('/notes/' + encodeURIComponent(noteId) + '/removeReportedNote/', {
        method: 'DELETE',
        headers: { Authorization: authHeader },
      });
      const data = await response.json();

      if (data.success) {
        setActionMessage('Note removed.');
        setReloadCount(reloadCount + 1);
      } else {
        setActionError('Could not remove the note: ' + data.error);
      }
    } catch (error) {
      console.log(error);
      setActionError('Could not connect to the server. Please try again later.');
    }
    setWorkingId(null);
  }

  let message = '';
  if (loading) {
    message = 'Loading reported notes...';
  } else if (errorMessage === '' && reports.length === 0) {
    message = 'No reported notes right now. Nice!';
  }

  return (
    <div className="container mt-4">
      <h2 className="mb-1">Reported Notes</h2>
      <p className="text-muted">Public notes that students reported. Dismiss a report if the note is fine, or remove the note.</p>

      <p className="text-danger">{errorMessage}</p>
      <p className="text-danger">{actionError}</p>
      <p className="text-success">{actionMessage}</p>

      <p>{message}</p>

      {reports.map((report) => {
        let busy = false;
        if (workingId !== null) {
          busy = true;
        }

        return (
          <div className="card mb-3" key={report.report_id}>
            <div className="card-body">
              <h5 className="card-title">{report.note.title}</h5>
              <p className="small mb-2">{'Written by ' + report.note.username}</p>
              <p className="card-text note-text">{report.note.content}</p>
              <div className="alert alert-warning py-2">
                <strong>Reason: </strong>
                {report.reason}
              </div>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary me-2"
                disabled={busy}
                onClick={() => dismissReport(report)}
              >
                Dismiss Report
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                disabled={busy}
                onClick={() => removeNote(report)}
              >
                Remove Note
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default ReportQueue;

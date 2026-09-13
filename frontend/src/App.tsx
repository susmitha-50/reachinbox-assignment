import { useEffect, useState } from "react";
import type { FormEvent, ChangeEvent } from "react";
import { GoogleLogin } from "@react-oauth/google";
import "./App.css";

type User = {
  id: string;
  name: string;
  email: string;
  avatar: string;
};

type Email = {
  id: string;
  recipient: string;
  subject: string;
  scheduled_at?: string;
  sent_at?: string | null;
  status: string;
};

type SlackStatus = {
  connected: boolean;
  teamId?: string;
  teamName?: string;
};

const API = "http://localhost:5000/api";

function App() {
  const [user, setUser] = useState<User | null>(() => {
    const savedUser = localStorage.getItem("reachinbox_user");

    if (!savedUser) {
      return null;
    }

    try {
      return JSON.parse(savedUser) as User;
    } catch {
      localStorage.removeItem("reachinbox_user");
      return null;
    }
  });

  const [page, setPage] = useState<"scheduled" | "sent">("scheduled");

  const [scheduled, setScheduled] = useState<Email[]>([]);
  const [sent, setSent] = useState<Email[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Email[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchActive, setSearchActive] = useState(false);

  const [loading, setLoading] = useState(false);

  const [showCompose, setShowCompose] = useState(false);

  const [sender, setSender] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [recipients, setRecipients] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [startTime, setStartTime] = useState("");
  const [delay, setDelay] = useState("2000");
  const [hourlyLimit, setHourlyLimit] = useState("100");

  const [slack, setSlack] = useState<SlackStatus>({
    connected: false,
  });

  const [slackLoading, setSlackLoading] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadEmails() {
    try {
      setLoading(true);
      setError("");

      const [scheduledResponse, sentResponse] = await Promise.all([
        fetch(`${API}/emails/scheduled`),
        fetch(`${API}/emails/sent`),
      ]);

      const scheduledData = await scheduledResponse.json();
      const sentData = await sentResponse.json();

      if (!scheduledResponse.ok || !sentResponse.ok) {
        throw new Error("Unable to load email data.");
      }

      setScheduled(scheduledData.emails || []);
      setSent(sentData.emails || []);
    } catch (err) {
      console.error(err);
      setError("Backend connection failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSearch() {
    const query = searchQuery.trim();

    if (!query) {
      setSearchResults([]);
      setSearchActive(false);
      return;
    }

    try {
      setSearching(true);
      setError("");

      const response = await fetch(
        `${API}/emails/search?q=${encodeURIComponent(query)}`
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to search emails."
        );
      }

      setSearchResults(data.emails || []);
      setSearchActive(true);
    } catch (err) {
      console.error("Email search error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to search emails."
      );
    } finally {
      setSearching(false);
    }
  }

  function clearSearch() {
    setSearchQuery("");
    setSearchResults([]);
    setSearchActive(false);
    setError("");
  }

  async function loadSlackStatus(userId: string) {
    try {
      const response = await fetch(
        `${API}/slack/status?userId=${encodeURIComponent(userId)}`
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to check Slack connection."
        );
      }

      setSlack({
        connected: Boolean(data.connected),
        teamId: data.teamId,
        teamName: data.teamName,
      });
    } catch (err) {
      console.error("Slack status error:", err);
    }
  }

  useEffect(() => {
    if (!user) {
      return;
    }

    loadEmails();
    loadSlackStatus(user.id);

    const refreshTimer = window.setInterval(() => {
      loadEmails();
      loadSlackStatus(user.id);
    }, 5000);

    return () => {
      window.clearInterval(refreshTimer);
    };
  }, [user]);

  async function handleGoogleLogin(credential: string) {
    try {
      setError("");
      setMessage("");

      const response = await fetch(`${API}/auth/google`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          credential,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Google authentication failed."
        );
      }

      setUser(data.user);

      localStorage.setItem(
        "reachinbox_user",
        JSON.stringify(data.user)
      );

      setMessage(`Welcome, ${data.user.name}!`);
    } catch (err) {
      console.error(err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to complete Google login."
      );
    }
  }

  async function handleLogout() {
    try {
      await fetch(`${API}/auth/logout`, {
        method: "POST",
      });
    } catch (err) {
      console.error(err);
    } finally {
      localStorage.removeItem("reachinbox_user");

      setUser(null);
      setScheduled([]);
      setSent([]);

      setSlack({
        connected: false,
      });

      setMessage("");
      setError("");
    }
  }

  function connectSlack() {
    if (!user) {
      return;
    }

    setSlackLoading(true);
    setError("");
    setMessage("");

    const url =
      `${API}/slack/connect?userId=` +
      encodeURIComponent(user.id);

    window.location.href = url;
  }

  async function disconnectSlack() {
    if (!user) {
      return;
    }

    try {
      setSlackLoading(true);
      setError("");
      setMessage("");

      const response = await fetch(`${API}/slack/disconnect`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: user.id,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to disconnect Slack."
        );
      }

      setSlack({
        connected: false,
      });

      setMessage("Slack disconnected successfully.");
    } catch (err) {
      console.error(err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to disconnect Slack."
      );
    } finally {
      setSlackLoading(false);
    }
  }

  async function uploadRecipients(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    try {
      setMessage("");
      setError("");

      const formData = new FormData();

      formData.append("file", file);

      const response = await fetch(`${API}/uploads/parse`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "CSV upload failed."
        );
      }

      setRecipients(data.recipients || []);
      setFileName(file.name);

      setMessage(`${data.count} recipients loaded.`);
    } catch (err) {
      console.error(err);

      setError("Unable to read the recipient file.");
    }
  }

  async function scheduleCampaign(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setMessage("");
    setError("");

    if (!sender || !subject || !body) {
      setError(
        "Please enter sender, subject and message."
      );

      return;
    }

    if (recipients.length === 0) {
      setError(
        "Please upload a recipient CSV file."
      );

      return;
    }

    if (!startTime) {
      setError("Please select a start time.");
      return;
    }

    try {
      setLoading(true);

     const response = await fetch(`${API}/emails/schedule`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    sender,
    recipients,
    subject,
    body,
    userId: user?.id || "",
    startTime: new Date(startTime).toISOString(),
    delayBetweenEmails: Number(delay),
    hourlyLimit: Number(hourlyLimit),
  }),
}); 
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Scheduling failed."
        );
      }

      setMessage(
        `${data.count} email(s) scheduled successfully.`
      );

      setShowCompose(false);

      setSender("");
      setSubject("");
      setBody("");
      setRecipients([]);
      setFileName("");
      setStartTime("");
      setDelay("2000");
      setHourlyLimit("100");

      await loadEmails();
    } catch (err) {
      console.error(err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to schedule emails."
      );
    } finally {
      setLoading(false);
    }
  }

  if (!user) {
    return (
      <div className="login-page">
        <div className="login-card">
          <div className="login-logo">
            R
          </div>

          <p className="small-title">
            EMAIL AUTOMATION
          </p>

          <h1>
            Welcome to ReachInbox
          </h1>

          <p className="login-description">
            Sign in with your Google account to manage
            scheduled and sent email campaigns.
          </p>

          <div className="google-login">
            <GoogleLogin
              onSuccess={(credentialResponse) => {
                if (!credentialResponse.credential) {
                  setError(
                    "Google did not return a credential."
                  );

                  return;
                }

                handleGoogleLogin(
                  credentialResponse.credential
                );
              }}
              onError={() => {
                setError(
                  "Google sign-in failed."
                );
              }}
              useOneTap
            />
          </div>

          {error && (
            <div className="alert error">
              ! {error}
            </div>
          )}

          <p className="login-note">
            Secure Google authentication
          </p>
        </div>
      </div>
    );
  }

  const currentEmails = searchActive
    ? searchResults
    : page === "scheduled"
      ? scheduled
      : sent;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">
          <div className="logo-box">
            R
          </div>

          <div>
            <h1>
              ReachInbox
            </h1>

            <p>
              Mail workspace
            </p>
          </div>
        </div>

        <p className="menu-title">
          MAILBOX
        </p>

        <button
          className={
            page === "scheduled"
              ? "menu active"
              : "menu"
          }
          onClick={() =>
            setPage("scheduled")
          }
        >
          <span>◷</span>

          Scheduled

          <b>
            {scheduled.length}
          </b>
        </button>

        <button
          className={
            page === "sent"
              ? "menu active"
              : "menu"
          }
          onClick={() =>
            setPage("sent")
          }
        >
          <span>↗</span>

          Sent

          <b>
            {sent.length}
          </b>
        </button>

        <div className="system">
          <span className="green-dot"></span>

          <div>
            <strong>
              System online
            </strong>

            <p>
              Worker active
            </p>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="header">
          <div>
            <p className="small-title">
              EMAIL AUTOMATION
            </p>

            <h2>
              {page === "scheduled"
                ? "Scheduled emails"
                : "Sent emails"}
            </h2>

            <p className="subtitle">
              {page === "scheduled"
                ? "Manage your upcoming email deliveries."
                : "View your email delivery history."}
            </p>
          </div>

          <div className="header-buttons">
            <button
              className="refresh"
              onClick={loadEmails}
            >
              ↻ Refresh
            </button>

            <button
              className="compose"
              onClick={() => {
                setShowCompose(true);
                setMessage("");
                setError("");
              }}
            >
              + Compose email
            </button>

            <div className="user">
              {user.avatar ? (
                <img
                  className="avatar-image"
                  src={user.avatar}
                  alt={user.name}
                />
              ) : (
                <div className="avatar">
                  {user.name
                    .split(" ")
                    .map((part) => part[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
              )}

              <div>
                <strong>
                  {user.name}
                </strong>

                <p>
                  {user.email}
                </p>
              </div>

              <button
                className="logout"
                onClick={handleLogout}
              >
                Logout
              </button>
            </div>
          </div>
        </header>

        <section className="search-card">
          <div className="search-box">
            <input
              type="text"
              placeholder="Search emails by recipient, subject or message..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleSearch();
                }
              }}
            />

            <button
              className="search-button"
              onClick={handleSearch}
              disabled={searching}
            >
              {searching ? "Searching..." : "Search"}
            </button>

            {searchActive && (
              <button
                className="clear-search"
                onClick={clearSearch}
              >
                Clear
              </button>
            )}
          </div>

          {searchActive && (
            <p className="search-info">
              {searchResults.length} result(s) found for "{searchQuery}"
            </p>
          )}
        </section>

        {message && (
          <div className="alert success">
            ✓ {message}
          </div>
        )}

        {error && (
          <div className="alert error">
            ! {error}
          </div>
        )}

        <section className="cards">
          <div className="card">
            <span>
              Scheduled
            </span>

            <strong>
              {scheduled.length}
            </strong>

            <p>
              Upcoming emails
            </p>
          </div>

          <div className="card">
            <span>
              Sent
            </span>

            <strong>
              {sent.length}
            </strong>

            <p>
              Processed emails
            </p>
          </div>

          <div className="card">
            <span>
              Queue
            </span>

            <strong>
              Active
            </strong>

            <p>
              Redis + BullMQ
            </p>
          </div>

          <div className="card">
            <span>
              Rate limit
            </span>

            <strong>
              Enabled
            </strong>

            <p>
              Protected sending
            </p>
          </div>
        </section>

        {/* Slack connection section */}
        <section className="table-card">
          <div className="table-heading">
            <div>
              <h3>
                Slack notifications
              </h3>

              <p>
                Get notified when your hourly email limit is reached.
              </p>
            </div>

            <div>
              {slack.connected ? (
                <div>
                  <strong>
                    ✓ Slack connected
                  </strong>

                  {slack.teamName && (
                    <p>
                      {slack.teamName}
                    </p>
                  )}

                  <button
                    className="refresh"
                    onClick={disconnectSlack}
                    disabled={slackLoading}
                  >
                    {slackLoading
                      ? "Disconnecting..."
                      : "Disconnect Slack"}
                  </button>
                </div>
              ) : (
                <button
                  className="compose"
                  onClick={connectSlack}
                  disabled={slackLoading}
                >
                  {slackLoading
                    ? "Connecting..."
                    : "Connect Slack"}
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="table-card">
          <div className="table-heading">
            <div>
              <h3>
                {page === "scheduled"
                  ? "Upcoming messages"
                  : "Delivery history"}
              </h3>

              <p>
                {searchActive
                  ? `${currentEmails.length} search result(s)`
                  : `${currentEmails.length} messages`}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="empty">
              <h3>
                Loading...
              </h3>

              <p>
                Getting the latest email information.
              </p>
            </div>
          ) : currentEmails.length === 0 ? (
            <div className="empty">
              <div className="empty-icon">
                ✉
              </div>

              <h3>
                {searchActive
                  ? "No matching emails"
                  : `No ${page === "scheduled" ? "scheduled" : "sent"} emails`}
              </h3>

              <p>
                {searchActive
                  ? "Try a different recipient, subject or message."
                  : page === "scheduled"
                    ? "Create a campaign to see scheduled emails here."
                    : "Sent emails will appear here."}
              </p>
            </div>
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>
                      RECIPIENT
                    </th>

                    <th>
                      SUBJECT
                    </th>

                    <th>
                      {page === "scheduled"
                        ? "SCHEDULED TIME"
                        : "SENT TIME"}
                    </th>

                    <th>
                      STATUS
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {currentEmails.map(
                    (email) => (
                      <tr key={email.id}>
                        <td>
                          {email.recipient}
                        </td>

                        <td>
                          {email.subject}
                        </td>

                        <td>
                          {new Date(
                            page === "scheduled"
                              ? email.scheduled_at || ""
                              : email.sent_at || ""
                          ).toLocaleString(
                            "en-IN"
                          )}
                        </td>

                        <td>
                          <span
                            className={`status ${email.status}`}
                          >
                            {email.status}
                          </span>
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {showCompose && (
        <div className="overlay">
          <div className="modal">
            <div className="modal-top">
              <div>
                <p className="small-title">
                  NEW CAMPAIGN
                </p>

                <h2>
                  Compose email
                </h2>
              </div>

              <button
                className="close"
                onClick={() =>
                  setShowCompose(false)
                }
              >
                ×
              </button>
            </div>

            <form onSubmit={scheduleCampaign}>
              <label>
                Sender email

                <input
                  type="email"
                  placeholder="sender@example.com"
                  value={sender}
                  onChange={(e) =>
                    setSender(e.target.value)
                  }
                />
              </label>

              <label>
                Subject

                <input
                  type="text"
                  placeholder="Email subject"
                  value={subject}
                  onChange={(e) =>
                    setSubject(e.target.value)
                  }
                />
              </label>

              <label>
                Message

                <textarea
                  rows={6}
                  placeholder="Write your email..."
                  value={body}
                  onChange={(e) =>
                    setBody(e.target.value)
                  }
                />
              </label>

              <div className="upload">
                <div>
                  <strong>
                    {fileName ||
                      "Upload recipient CSV"}
                  </strong>

                  <p>
                    CSV should contain an email column.
                  </p>
                </div>

                <label className="file-button">
                  Choose file

                  <input
                    type="file"
                    accept=".csv,.txt"
                    onChange={uploadRecipients}
                  />
                </label>
              </div>

              {recipients.length > 0 && (
                <div className="recipient-count">
                  ✓ {recipients.length} recipients ready
                </div>
              )}

              <div className="two-columns">
                <label>
                  Start time

                  <input
                    type="datetime-local"
                    value={startTime}
                    onChange={(e) =>
                      setStartTime(
                        e.target.value
                      )
                    }
                  />
                </label>

                <label>
                  Delay (milliseconds)

                  <input
                    type="number"
                    min="0"
                    value={delay}
                    onChange={(e) =>
                      setDelay(
                        e.target.value
                      )
                    }
                  />
                </label>
              </div>

              <label>
                Hourly limit

                <input
                  type="number"
                  min="1"
                  value={hourlyLimit}
                  onChange={(e) =>
                    setHourlyLimit(
                      e.target.value
                    )
                  }
                />
              </label>

              <div className="modal-buttons">
                <button
                  type="button"
                  className="cancel"
                  onClick={() =>
                    setShowCompose(false)
                  }
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="schedule"
                  disabled={loading}
                >
                  {loading
                    ? "Scheduling..."
                    : "Schedule campaign"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
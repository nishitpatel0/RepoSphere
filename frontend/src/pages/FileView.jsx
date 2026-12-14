import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "../supabase";
import logo from "../assets/Logo.png";
import "./FileView.css";

const MAX_CONTENT_SIZE = 1048576;
const API_URL = "https://reposphere-backend.onrender.com](https://reposphere-backend.onrender.com/api";

const navigation = [
  { name: "Dashboard", icon: "⌂", path: "/dashboard" },
  { name: "My Repositories", icon: "▰", path: "/dashboard" },
  { name: "Shared with me", icon: "⇄", path: "/dashboard" },
  { name: "Starred", icon: "☆", path: "/dashboard" },
  { name: "Project Showcase", icon: "▦", path: "/showcase" },
  { name: "Health Score", icon: "♡", path: "/dashboard" },
  { name: "Collaborations", icon: "⚇", path: "/dashboard" },
  { name: "Settings", icon: "⚙", path: "/dashboard" },
  { name: "Profile", icon: "👤", path: "/profile" },
];

const readApiResponse = async (response) => {
  const responseText = await response.text();
  if (!responseText) return {};
  try {
    return JSON.parse(responseText);
  } catch {
    throw new Error("Server returned an invalid response");
  }
};

export default function FileView() {
  const { id, fileId } = useParams();
  const navigate = useNavigate();

  const [currentUser, setCurrentUser] = useState(null);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const [isEditing, setIsEditing] = useState(false);
  const [editedContent, setEditedContent] = useState("");
  const [commitMessage, setCommitMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const [toastMsg, setToastMsg] = useState("");
  const [toastError, setToastError] = useState("");

  const showToast = (msg, isError = false) => {
    if (isError) {
      setToastError(msg);
      setToastMsg("");
    } else {
      setToastMsg(msg);
      setToastError("");
    }
    setTimeout(() => {
      setToastMsg("");
      setToastError("");
    }, 3500);
  };

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        setError("");

        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          navigate("/login");
          return;
        }
        setCurrentUser(user);

        const response = await fetch(`${API_URL}/files/${fileId}`);
        const data = await readApiResponse(response);

        if (!response.ok) {
          throw new Error(data.message || "Failed to load file");
        }

        setFile(data);
        setEditedContent(data.content || "");
      } catch (err) {
        setError(err.message || "Something went wrong");
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [fileId, navigate]);

  const displayName =
    currentUser?.user_metadata?.full_name ||
    currentUser?.user_metadata?.name ||
    "Nishit Patel";
  const avatarUrl = currentUser?.user_metadata?.avatar_url || "";
  const userInitial = displayName.charAt(0).toUpperCase();

  const handleCopy = async () => {
    const content = isEditing ? editedContent : file?.content;
    if (!content) return;

    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      showToast("Code copied to clipboard!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("Unable to copy file content", true);
    }
  };

  const handleEdit = () => {
    setEditedContent(file.content || "");
    setCommitMessage("");
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setEditedContent(file.content || "");
    setCommitMessage("");
    setIsEditing(false);
  };

  const handleSave = async () => {
    const cleanCommit = commitMessage.trim();

    if (!cleanCommit) {
      showToast("Commit message is required before saving changes.", true);
      return;
    }

    if (cleanCommit.length < 3 || cleanCommit.length > 200) {
      showToast("Commit message must be between 3 and 200 characters.", true);
      return;
    }

    if (typeof editedContent !== "string") {
      showToast("Invalid file content", true);
      return;
    }

    const contentSize = new TextEncoder().encode(editedContent).length;
    if (contentSize > MAX_CONTENT_SIZE) {
      showToast("File content cannot exceed 1 MB", true);
      return;
    }

    try {
      setSaving(true);

      const response = await fetch(`${API_URL}/files/${fileId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: editedContent }),
      });

      const data = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(data.message || "Failed to save file");
      }

      const updatedFile = data.file || data;

      const commitResponse = await fetch(`${API_URL}/commits`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repository: id,
          message: cleanCommit,
          author: currentUser?.id,
          email: currentUser?.email,
          username: displayName,
          files: [fileId],
        }),
      });

      const commitData = await readApiResponse(commitResponse);
      if (!commitResponse.ok) {
        throw new Error(
          commitData.message || "File saved, but commit failed."
        );
      }

      setFile(updatedFile);
      setEditedContent(updatedFile.content || "");
      setCommitMessage("");
      setIsEditing(false);
      showToast("File updated and committed successfully!");
    } catch (err) {
      showToast(err.message || "Something went wrong while saving", true);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${file.name}"?`
    );
    if (!confirmed) return;

    try {
      const response = await fetch(`${API_URL}/files/${fileId}`, {
        method: "DELETE",
      });

      const data = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(data.message || "Failed to delete file");
      }

      await fetch(`${API_URL}/commits`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repository: id,
          message: `chore: delete ${file.name}`,
          author: currentUser?.id,
          email: currentUser?.email,
          username: displayName,
          files: [],
        }),
      }).catch(() => {});

      navigate(`/repository/${id}?tab=files`, {
        state: { tab: "Files" },
      });
    } catch (err) {
      showToast(err.message || "Something went wrong while deleting", true);
    }
  };

  const handleBackToFiles = () => {
    navigate(`/repository/${id}?tab=files`, {
      state: { tab: "Files" },
    });
  };

  const logout = async () => {
    await supabase.auth.signOut();
    navigate("/login");
  };

  if (loading) {
    return (
      <div className="file-view-status">
        <div className="view-loader"></div>
        <p>Fetching file secure streams...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="file-view-status error-state">
        <div className="error-icon">⚠️</div>
        <h2>Could not retrieve file</h2>
        <p>{error}</p>
        <button onClick={handleBackToFiles}>← Back to Files</button>
      </div>
    );
  }

  const currentContent = isEditing ? editedContent : file.content || "";
  const codeLines = currentContent.split("\n");
  const byteSize = new TextEncoder().encode(currentContent).length;
  const formattedSize =
    byteSize < 1024 ? `${byteSize} B` : `${(byteSize / 1024).toFixed(2)} KB`;

  return (
    <div className="fv-shell">
      <aside className="fv-sidebar">
        <div className="fv-sidebar-top">
          <button
            className="fv-sidebar-brand"
            onClick={() => navigate("/dashboard")}
          >
            <img src={logo} alt="RepoSphere" className="fv-brand-logo" />
            <span className="fv-brand-text">
              Repo<span>Sphere</span>
            </span>
          </button>

          <div className="fv-nav-heading">WORKSPACE</div>

          <nav className="fv-navigation">
            {navigation.map((item) => (
              <button
                key={item.name}
                className={`fv-nav-item ${
                  item.name === "My Repositories" ? "active" : ""
                }`}
                onClick={() => navigate(item.path)}
              >
                <span className="fv-nav-icon">{item.icon}</span>
                <span>{item.name}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="fv-sidebar-bottom">
          <button className="fv-logout" onClick={logout}>
            <span>⇥</span> Logout
          </button>
        </div>
      </aside>

      <div className="fv-page">
        <header className="fv-topbar">
          <div className="breadcrumb-path">
            <span onClick={() => navigate("/dashboard")}>Workspace</span>
            <span>/</span>
            <span onClick={() => navigate("/dashboard")}>My Repositories</span>
            <span>/</span>
            <span onClick={handleBackToFiles}>Files</span>
            <span>/</span>
            <strong className="current-path">
              {file.path ? `${file.path}/` : ""}
              {file.name}
            </strong>
          </div>

          <div className="fv-top-actions">
            <div className="status-badge">
              <span className="pulse-dot"></span>
              Secure Workspace
            </div>

            <div
              className="fv-user-pill"
              onClick={() => navigate("/profile")}
              style={{ cursor: "pointer" }}
            >
              <div className="fv-avatar">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Profile"
                    className="fv-avatar-img"
                  />
                ) : (
                  userInitial
                )}
              </div>
              <div className="fv-user-info">
                <strong>{displayName}</strong>
                <span>{currentUser?.email || ""}</span>
              </div>
            </div>
          </div>
        </header>

        <main className="file-view-container">
          {toastMsg && <div className="fv-toast-success">{toastMsg}</div>}
          {toastError && <div className="fv-toast-error">{toastError}</div>}

          <div className="file-top-nav">
            <button className="file-back-btn" onClick={handleBackToFiles}>
              ← Back to Files
            </button>
          </div>

          <section className="file-meta-card">
            <div className="file-meta-left">
              <div className="file-main-icon">&lt;/&gt;</div>

              <div>
                <div className="file-name-row">
                  <h1>{file.name}</h1>
                  <span className="lang-pill">
                    {file.language || "Plain Text"}
                  </span>
                </div>

                <p className="file-path-sub">Path: {file.path || "root"}</p>
              </div>
            </div>

            <div className="file-meta-right">
              <div className="meta-info-item">
                <span>UPDATED</span>
                <strong>
                  {file.updatedAt
                    ? new Date(file.updatedAt).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })
                    : "N/A"}
                </strong>
              </div>

              <div className="meta-info-item">
                <span>SIZE</span>
                <strong>{formattedSize}</strong>
              </div>

              <button className="download-raw-btn" onClick={handleCopy}>
                📋 {copied ? "Copied" : "Raw"}
              </button>
            </div>
          </section>

          {isEditing && (
            <div className="fv-commit-bar">
              <label>Commit Message *</label>
              <input
                type="text"
                maxLength={200}
                placeholder={`fix: update ${file.name}`}
                value={commitMessage}
                onChange={(e) => setCommitMessage(e.target.value)}
              />
            </div>
          )}

          <div className="file-editor">
            <div className="editor-topbar">
              <div className="editor-file-name">
                <span className="file-sub-icon">📄</span>
                <strong>{file.name}</strong>
                <span className="file-size-badge">
                  {codeLines.length} line{codeLines.length > 1 ? "s" : ""}
                </span>
              </div>

              <div className="editor-actions">
                <span className="editor-language">
                  {file.language || "Plain Text"}
                </span>

                {!isEditing ? (
                  <>
                    <button
                      className="editor-action-btn"
                      onClick={handleCopy}
                      title="Copy code"
                    >
                      {copied ? "✓ Copied" : "📋 Copy"}
                    </button>

                    <button
                      className="editor-action-btn edit-btn"
                      onClick={handleEdit}
                    >
                      ✏️ Edit
                    </button>

                    <button
                      className="editor-action-btn delete-btn"
                      onClick={handleDelete}
                    >
                      🗑️ Delete
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      className="editor-action-btn cancel-btn"
                      onClick={handleCancelEdit}
                      disabled={saving}
                    >
                      ✕ Cancel
                    </button>

                    <button
                      className="editor-action-btn save-btn"
                      onClick={handleSave}
                      disabled={saving}
                    >
                      {saving ? "Saving..." : "💾 Save & Commit"}
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="editor-workspace">
              <div className="line-numbers">
                {codeLines.map((_, index) => (
                  <div key={index} className="line-num-item">
                    {index + 1}
                  </div>
                ))}
              </div>

              <div className="editor-body">
                {isEditing ? (
                  <textarea
                    className="file-code-editor"
                    value={editedContent}
                    onChange={(e) => setEditedContent(e.target.value)}
                    spellCheck="false"
                  />
                ) : (
                  <pre className="file-code">
                    <code>
                      {file.content || (
                        <span className="empty-text">
                          // This file is empty.
                        </span>
                      )}
                    </code>
                  </pre>
                )}
              </div>
            </div>
          </div>

          <footer className="file-view-footer">
            <div className="footer-left">
              <span>Path: {file.path || "/"}</span>
              <span className="dot-divider">•</span>
              <span>Lines: {codeLines.length}</span>
            </div>

            <div className="footer-right">
              <span>Encoding: UTF-8</span>
              <span className="dot-divider">•</span>
              <span>
                Last update:{" "}
                {file.updatedAt
                  ? new Date(file.updatedAt).toLocaleDateString("en-IN")
                  : "N/A"}
              </span>
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}
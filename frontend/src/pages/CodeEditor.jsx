import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "../supabase";
import logo from "../assets/Logo.png";
import "./CodeEditor.css";

const API_URL = "https://reposphere-backend.onrender.com](https://reposphere-backend.onrender.com/api";
const MAX_CONTENT_SIZE = 1048576;

const readApiResponse = async (response) => {
  const responseText = await response.text();
  if (!responseText) return {};
  try {
    return JSON.parse(responseText);
  } catch {
    throw new Error("Server returned an invalid response");
  }
};

const getFileBadge = (name = "") => {
  const ext = name.split(".").pop()?.toLowerCase();
  if (ext === "jsx" || ext === "tsx") return { label: "⚛", color: "#38bdf8" };
  if (ext === "js" || ext === "ts") return { label: "JS", color: "#facc15" };
  if (ext === "css") return { label: "CSS", color: "#a855f7" };
  if (ext === "html") return { label: "<>", color: "#f97316" };
  if (ext === "py") return { label: "PY", color: "#34d399" };
  if (ext === "md") return { label: "MD", color: "#c084fc" };
  return { label: "📄", color: "#94a3b8" };
};

export default function RepoIDE() {
  const { id } = useParams();
  const navigate = useNavigate();
  const searchInputRef = useRef(null);

  const [currentUser, setCurrentUser] = useState(null);
  const [repository, setRepository] = useState(null);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [activePane, setActivePane] = useState("left");

  // Left & Right Pane Tabs + Active File IDs
  const [leftTabs, setLeftTabs] = useState([]);
  const [leftActiveId, setLeftActiveId] = useState("");
  const [rightTabs, setRightTabs] = useState([]);
  const [rightActiveId, setRightActiveId] = useState("");

  // Local edited contents keyed by file._id
  const [drafts, setDrafts] = useState({});
  const [dirtyIds, setDirtyIds] = useState(new Set());

  // Cursor status
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });

  // Commit bar & modals
  const [commitMessage, setCommitMessage] = useState("");
  const [committing, setCommitting] = useState(false);
  const [showNewFileModal, setShowNewFileModal] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [newFilePath, setNewFilePath] = useState("");
  const [newFileLang, setNewFileLang] = useState("JavaScript");
  const [creatingFile, setCreatingFile] = useState(false);

  // Terminal / Output / Live Preview drawer
  const [bottomDrawer, setBottomDrawer] = useState("closed"); // 'closed' | 'terminal' | 'output' | 'preview'
  const [previewHtml, setPreviewHtml] = useState("");
  const [terminalLogs, setTerminalLogs] = useState([
    "$ RepoSphere Dual-Pane IDE initialized.",
  ]);

  const appendLog = (msg) => {
    setTerminalLogs((prev) => [...prev, msg]);
  };

  // Ctrl + K shortcut for command search
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const fetchWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        navigate("/login");
        return;
      }
      setCurrentUser(user);

      const [repoRes, filesRes] = await Promise.all([
        fetch(`${API_URL}/repositories/${id}`),
        fetch(`${API_URL}/files/repository/${id}`),
      ]);

      const repoData = await readApiResponse(repoRes);
      const filesData = await readApiResponse(filesRes);

      if (!repoRes.ok) throw new Error(repoData.message || "Repo not found");

      setRepository(repoData.repository);
      const fileList = Array.isArray(filesData) ? filesData : [];
      setFiles(fileList);

      const initialDrafts = {};
      fileList.forEach((f) => {
        initialDrafts[f._id] = f.content || "";
      });
      setDrafts(initialDrafts);

      if (fileList.length > 0) {
        setLeftTabs([fileList[0]._id]);
        setLeftActiveId(fileList[0]._id);
      }
      if (fileList.length > 1) {
        setRightTabs([fileList[1]._id]);
        setRightActiveId(fileList[1]._id);
      }
    } catch (err) {
      appendLog(`$ Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    fetchWorkspace();
  }, [fetchWorkspace]);

  const openFileInActivePane = (fileId) => {
    if (activePane === "left") {
      setLeftTabs((prev) => (prev.includes(fileId) ? prev : [...prev, fileId]));
      setLeftActiveId(fileId);
    } else {
      setRightTabs((prev) => (prev.includes(fileId) ? prev : [...prev, fileId]));
      setRightActiveId(fileId);
    }
  };

  const closeTab = (e, pane, fileId) => {
    e.stopPropagation();
    if (pane === "left") {
      const updated = leftTabs.filter((tid) => tid !== fileId);
      setLeftTabs(updated);
      if (leftActiveId === fileId) {
        setLeftActiveId(updated[updated.length - 1] || "");
      }
    } else {
      const updated = rightTabs.filter((tid) => tid !== fileId);
      setRightTabs(updated);
      if (rightActiveId === fileId) {
        setRightActiveId(updated[updated.length - 1] || "");
      }
    }
  };

  const handleCodeChange = (fileId, value, targetEl) => {
    setDrafts((prev) => ({ ...prev, [fileId]: value }));
    setDirtyIds((prev) => new Set(prev).add(fileId));

    if (targetEl) {
      const pos = targetEl.selectionStart || 0;
      const before = value.slice(0, pos).split("\n");
      setCursorPos({
        line: before.length,
        col: before[before.length - 1].length + 1,
      });
    }
  };

  const handleCancelChanges = () => {
    const resetDrafts = {};
    files.forEach((f) => {
      resetDrafts[f._id] = f.content || "";
    });
    setDrafts(resetDrafts);
    setDirtyIds(new Set());
    setCommitMessage("");
    appendLog("$ Reverted unsaved changes.");
  };

  const handleCommitAndPush = async () => {
    const cleanMsg = commitMessage.trim();
    if (!cleanMsg) {
      setBottomDrawer("terminal");
      appendLog("$ Error: Commit message is required before committing.");
      return;
    }

    const modifiedIds = Array.from(dirtyIds);
    const targetIds =
      modifiedIds.length > 0
        ? modifiedIds
        : [leftActiveId, rightActiveId].filter(Boolean);

    if (targetIds.length === 0) {
      setBottomDrawer("terminal");
      appendLog("$ Nothing to commit.");
      return;
    }

    try {
      setCommitting(true);

      for (const fId of targetIds) {
        const content = drafts[fId] ?? "";
        if (new TextEncoder().encode(content).length > MAX_CONTENT_SIZE) {
          throw new Error("One of the files exceeds 1 MB limit.");
        }

        const saveRes = await fetch(`${API_URL}/files/${fId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content }),
        });

        const saveData = await readApiResponse(saveRes);
        if (!saveRes.ok) {
          throw new Error(saveData.message || "Failed to save file");
        }
      }

      const displayName =
        currentUser?.user_metadata?.full_name ||
        currentUser?.user_metadata?.name ||
        "Nishit Patel";

      const commitRes = await fetch(`${API_URL}/commits`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repository: id,
          message: cleanMsg,
          author: currentUser?.id,
          email: currentUser?.email,
          username: displayName,
          files: targetIds,
        }),
      });

      const commitData = await readApiResponse(commitRes);
      if (!commitRes.ok) {
        throw new Error(commitData.message || "Commit failed");
      }

      setFiles((prev) =>
        prev.map((f) =>
          targetIds.includes(f._id) ? { ...f, content: drafts[f._id] } : f
        )
      );
      setDirtyIds(new Set());
      setCommitMessage("");
      appendLog(`$ Committed & pushed to main: "${cleanMsg}"`);
    } catch (err) {
      setBottomDrawer("terminal");
      appendLog(`$ Commit Error: ${err.message}`);
    } finally {
      setCommitting(false);
    }
  };

  const handleCreateNewFile = async (e) => {
    e.preventDefault();
    const cleanName = newFileName.trim();
    if (!cleanName) return;

    try {
      setCreatingFile(true);
      const res = await fetch(`${API_URL}/files`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repositoryId: id,
          name: cleanName,
          path: newFilePath.trim(),
          content: `// ${cleanName}\n`,
          language: newFileLang,
        }),
      });

      const data = await readApiResponse(res);
      if (!res.ok) throw new Error(data.message || "Failed to create file");

      const created = data.file || data;
      setFiles((prev) => [...prev, created]);
      setDrafts((prev) => ({ ...prev, [created._id]: created.content || "" }));
      setDirtyIds((prev) => new Set(prev).add(created._id));
      openFileInActivePane(created._id);

      setNewFileName("");
      setNewFilePath("");
      setShowNewFileModal(false);
      appendLog(`$ Created new file: ${created.name}`);
    } catch (err) {
      setBottomDrawer("terminal");
      appendLog(`$ Error: ${err.message}`);
    } finally {
      setCreatingFile(false);
    }
  };

  const handleRunCode = async () => {
    const activeId = activePane === "left" ? leftActiveId : rightActiveId;
    const activeFile = files.find((f) => f._id === activeId);

    if (!activeFile) {
      setBottomDrawer("output");
      appendLog("$ No active file selected to run.");
      return;
    }

    const code = drafts[activeFile._id] ?? activeFile.content ?? "";
    const ext = activeFile.name.split(".").pop()?.toLowerCase();

    // 1. HTML or CSS -> Live Browser Preview
    if (ext === "html" || ext === "css") {
      const htmlFile =
        ext === "html"
          ? { ...activeFile, content: code }
          : files.find((f) => f.name.toLowerCase().endsWith(".html"));

      const allCss = files
        .filter((f) => f.name.toLowerCase().endsWith(".css"))
        .map((f) =>
          f._id === activeFile._id ? code : drafts[f._id] ?? f.content ?? ""
        )
        .join("\n");

      const baseHtml =
        htmlFile?.content ||
        `<div style="font-family:sans-serif;padding:20px;background:#0a090e;color:#f4f4f6;"><h2>CSS Preview Active</h2><p>Add an index.html file to preview full markup.</p></div>`;

      const combinedDoc = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <style>${allCss}</style>
</head>
<body>
  ${baseHtml}
</body>
</html>`;

      setPreviewHtml(combinedDoc);
      setBottomDrawer("preview");
      appendLog(`$ Rendered Live Preview for ${activeFile.name}`);
      return;
    }

    // 2. JavaScript -> Real Sandbox Console Execution
    if (ext === "js") {
      setBottomDrawer("output");
      appendLog(`$ node ${activeFile.name}`);
      const captured = [];
      const customConsole = {
        log: (...args) =>
          captured.push(
            args
              .map((a) =>
                typeof a === "object" ? JSON.stringify(a) : String(a)
              )
              .join(" ")
          ),
        warn: (...args) => captured.push("[WARN] " + args.join(" ")),
        error: (...args) => captured.push("[ERROR] " + args.join(" ")),
      };

      try {
        const fn = new Function("console", code);
        const result = fn(customConsole);
        if (captured.length > 0) {
          captured.forEach((line) => appendLog(`  ${line}`));
        }
        if (result !== undefined) {
          appendLog(`← ${String(result)}`);
        }
        if (captured.length === 0 && result === undefined) {
          appendLog("✓ Executed with no console output.");
        }
      } catch (err) {
        appendLog(`✖ Runtime Error: ${err.message}`);
      }
      return;
    }

    // 3. Python / Other Languages -> Call Backend /api/execute
    setBottomDrawer("output");
    appendLog(`$ Running ${activeFile.name}...`);
    try {
      const res = await fetch(`${API_URL}/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: ext || activeFile.language,
          code,
          fileName: activeFile.name,
        }),
      });

      const data = await readApiResponse(res);
      if (!res.ok) {
        throw new Error(data.message || "Execution service unavailable");
      }

      const outText = (data.output || data.stdout || "").trim();
      if (outText) {
        outText.split("\n").forEach((line) => appendLog(`  ${line}`));
      } else {
        appendLog("✓ Program finished with empty output.");
      }
    } catch (err) {
      appendLog(`✖ ${err.message}`);
    }
  };

  const getFileById = (fId) => files.find((f) => f._id === fId);

  const filteredFiles = files.filter((f) =>
    `${f.path || ""}/${f.name}`
      .toLowerCase()
      .includes(searchQuery.toLowerCase().trim())
  );

  const displayName =
    currentUser?.user_metadata?.full_name ||
    currentUser?.user_metadata?.name ||
    "Nishit Patel";
  const avatarUrl = currentUser?.user_metadata?.avatar_url || "";

  const activeFileObj = getFileById(
    activePane === "left" ? leftActiveId : rightActiveId
  );

  const modifiedNames = Array.from(dirtyIds)
    .map((fid) => getFileById(fid)?.name)
    .filter(Boolean);

  const renderEditorPane = (paneKey, tabs, activeId) => {
    const fileObj = getFileById(activeId);
    const codeText = fileObj ? drafts[fileObj._id] ?? "" : "";
    const lines = codeText.split("\n");
    const isFocused = activePane === paneKey;

    return (
      <div
        className={`dual-pane-card ${isFocused ? "pane-focused" : ""}`}
        onClick={() => setActivePane(paneKey)}
      >
        <div className="dual-pane-tabs">
          {tabs.length === 0 ? (
            <span className="dual-empty-tab">No file open</span>
          ) : (
            tabs.map((tid) => {
              const tabFile = getFileById(tid);
              if (!tabFile) return null;
              const badge = getFileBadge(tabFile.name);
              const isTabActive = tid === activeId;
              const isDirty = dirtyIds.has(tid);

              return (
                <button
                  key={tid}
                  className={`dual-tab-btn ${isTabActive ? "active" : ""}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActivePane(paneKey);
                    if (paneKey === "left") setLeftActiveId(tid);
                    else setRightActiveId(tid);
                  }}
                >
                  <span style={{ color: badge.color, fontWeight: 700 }}>
                    {badge.label}
                  </span>
                  <span>{tabFile.name}</span>
                  {isDirty && <span className="dirty-dot">●</span>}
                  <span
                    className="tab-close-x"
                    onClick={(e) => closeTab(e, paneKey, tid)}
                  >
                    ×
                  </span>
                </button>
              );
            })
          )}
        </div>

        {fileObj ? (
          <div className="dual-editor-area">
            <div className="dual-gutter" id={`gutter-${paneKey}`}>
              {lines.map((_, idx) => (
                <div key={idx} className="dual-line-num">
                  {idx + 1}
                </div>
              ))}
            </div>

            <textarea
              className="dual-code-textarea"
              value={codeText}
              spellCheck="false"
              onScroll={(e) => {
                const gutter = document.getElementById(`gutter-${paneKey}`);
                if (gutter) gutter.scrollTop = e.target.scrollTop;
              }}
              onFocus={() => setActivePane(paneKey)}
              onChange={(e) =>
                handleCodeChange(fileObj._id, e.target.value, e.target)
              }
              onClick={(e) =>
                handleCodeChange(fileObj._id, e.target.value, e.target)
              }
              onKeyUp={(e) =>
                handleCodeChange(fileObj._id, e.target.value, e.target)
              }
            />
          </div>
        ) : (
          <div className="dual-empty-workspace">
            <p>Select a file from Explorer to open in {paneKey} pane</p>
          </div>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="ide-loading-screen">
        <div className="ide-spinner"></div>
        <p>Loading RepoSphere Dual-Pane IDE...</p>
      </div>
    );
  }

  return (
    <div className="dual-ide-shell">
      {/* Top Bar */}
      <header className="dual-topbar">
        <div className="dual-topbar-left">
          <button
            className="dual-brand-btn"
            onClick={() => navigate(`/repository/${id}`)}
          >
            <img src={logo} alt="RepoSphere" className="dual-logo" />
            <span className="dual-brand-name">
              Repo<span>Sphere</span>
            </span>
          </button>

          <div className="dual-breadcrumb">
            <span onClick={() => navigate("/dashboard")}>Workspace</span>
            <span>/</span>
            <span onClick={() => navigate("/dashboard")}>My Repositories</span>
            <span>/</span>
            <strong onClick={() => navigate(`/repository/${id}`)}>
              {repository?.name || "Repository"}
            </strong>
            <span className="dual-active-pill">
              <span className="green-dot"></span> Active
            </span>
          </div>
        </div>

        <div className="dual-search-wrap">
          <span>🔍</span>
          <input
            ref={searchInputRef}
            type="text"
            placeholder="Search files or run commands (Ctrl+K)"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="dual-topbar-right">
          <div className="dual-branch-badge">
            <span>⑂</span> main ▾
          </div>

          <button className="dual-run-btn" onClick={handleRunCode}>
            ▶ Run Code
          </button>

          <div
            className="dual-user-chip"
            onClick={() => navigate("/profile")}
            title={displayName}
          >
            <div className="dual-user-avatar">
              {avatarUrl ? (
                <img src={avatarUrl} alt={displayName} />
              ) : (
                displayName.charAt(0).toUpperCase()
              )}
            </div>
            <span>{displayName}</span>
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="dual-main-grid">
        {/* Left Explorer */}
        <aside className="dual-explorer">
          <div className="dual-explorer-header">
            <span>
              EXPLORER - {(repository?.name || "PROJECT").toUpperCase()}
            </span>
          </div>

          <div className="dual-explorer-actions">
            <button onClick={() => setShowNewFileModal(true)}>
              + New File
            </button>
            <button onClick={() => navigate(`/repository/${id}`)}>
              ← Overview
            </button>
          </div>

          <div className="dual-file-list">
            {filteredFiles.map((file) => {
              const badge = getFileBadge(file.name);
              const isSelected =
                file._id === leftActiveId || file._id === rightActiveId;

              return (
                <button
                  key={file._id}
                  className={`dual-file-item ${isSelected ? "selected" : ""}`}
                  onClick={() => openFileInActivePane(file._id)}
                >
                  <span
                    className="dual-file-badge"
                    style={{ color: badge.color }}
                  >
                    {badge.label}
                  </span>
                  <span className="dual-file-label">
                    {file.path ? `${file.path}/${file.name}` : file.name}
                  </span>
                  {dirtyIds.has(file._id) && (
                    <span className="dirty-dot">●</span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Area: Dual Panes + Bottom Commit Bar */}
        <section className="dual-right-workspace">
          <div className="dual-editors-split">
            {renderEditorPane("left", leftTabs, leftActiveId)}
            {renderEditorPane("right", rightTabs, rightActiveId)}
          </div>

          {/* Glowing Purple Commit Card */}
          <div className="dual-commit-card">
            <div className="dual-commit-status">
              <span>⚡</span>
              <strong>
                {modifiedNames.length > 0
                  ? `Ready to commit ${modifiedNames.join(" and ")}`
                  : activeFileObj
                    ? `Editing ${activeFileObj.name}`
                    : "Select or edit a file to commit"}
              </strong>
            </div>

            <label className="dual-commit-label">
              Commit message * (e.g., feat: redesign header with purple theme)
            </label>

            <div className="dual-commit-row">
              <input
                type="text"
                placeholder="feat: update layout and styles"
                maxLength={200}
                value={commitMessage}
                onChange={(e) => setCommitMessage(e.target.value)}
              />

              <button
                className="dual-commit-btn"
                onClick={handleCommitAndPush}
                disabled={committing}
              >
                {committing ? "Committing..." : "✓ Commit & Push (main)"}
              </button>

              <button
                className="dual-cancel-btn"
                onClick={handleCancelChanges}
                disabled={committing}
              >
                Cancel
              </button>
            </div>
          </div>

          {/* Collapsible Output / Terminal / Live Preview Drawer */}
          {bottomDrawer !== "closed" && (
            <div className="dual-drawer-box">
              <div className="dual-drawer-head">
                <div className="dual-drawer-tabs">
                  <button
                    className={bottomDrawer === "terminal" ? "active" : ""}
                    onClick={() => setBottomDrawer("terminal")}
                  >
                    Terminal
                  </button>
                  <button
                    className={bottomDrawer === "output" ? "active" : ""}
                    onClick={() => setBottomDrawer("output")}
                  >
                    Output
                  </button>
                  <button
                    className={bottomDrawer === "preview" ? "active" : ""}
                    onClick={() => setBottomDrawer("preview")}
                  >
                    Live Preview
                  </button>
                </div>
                <button
                  className="dual-drawer-close"
                  onClick={() => setBottomDrawer("closed")}
                >
                  ×
                </button>
              </div>

              {bottomDrawer === "preview" ? (
                <iframe
                  title="RepoSphere Live Preview"
                  srcDoc={previewHtml}
                  sandbox="allow-scripts"
                  style={{
                    width: "100%",
                    height: "100%",
                    border: "none",
                    background: "#ffffff",
                  }}
                />
              ) : (
                <div className="dual-drawer-body">
                  {terminalLogs.map((log, i) => (
                    <div key={i}>{log}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Status Bar */}
      <footer className="dual-statusbar">
        <div className="dual-status-left">
          <span>⑂ main</span>
          <span>
            Ln {cursorPos.line}, Col {cursorPos.col}
          </span>
          <span>Spaces: 2</span>
          <span>UTF-8</span>
          <span>{activeFileObj?.language || "JavaScript React"}</span>
        </div>

        <div className="dual-status-right">
          <button onClick={() => setBottomDrawer("terminal")}>Terminal</button>
          <button onClick={() => setBottomDrawer("output")}>Output</button>
          <button onClick={() => setBottomDrawer("preview")}>
            Live Preview
          </button>
          <span className="status-log-preview">
            {terminalLogs[terminalLogs.length - 1]}
          </span>
        </div>
      </footer>

      {/* New File Modal */}
      {showNewFileModal && (
        <div
          className="dual-modal-overlay"
          onClick={() => setShowNewFileModal(false)}
        >
          <form
            className="dual-modal-card"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateNewFile}
          >
            <h3>Create New File in IDE</h3>

            <label>File Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Navbar.jsx"
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
            />

            <label>Folder Path (Optional)</label>
            <input
              type="text"
              placeholder="e.g. src"
              value={newFilePath}
              onChange={(e) => setNewFilePath(e.target.value)}
            />

            <label>Language</label>
            <input
              type="text"
              value={newFileLang}
              onChange={(e) => setNewFileLang(e.target.value)}
            />

            <div className="dual-modal-btns">
              <button
                type="button"
                className="dual-cancel-btn"
                onClick={() => setShowNewFileModal(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="dual-commit-btn"
                disabled={creatingFile}
              >
                {creatingFile ? "Creating..." : "Create File"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
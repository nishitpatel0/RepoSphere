import { useCallback, useEffect, useState } from "react";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import JSZip from "jszip";
import { supabase } from "../supabase";
import logo from "../assets/Logo.png";
import "./RepositoryOverview.css";

const MAX_CONTENT_SIZE = 1048576;
const API_URL = "https://reposphere-backend-hka2.onrender.com/api";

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

const getErrorMessage = (error, fallback) => {
  return error?.message || fallback;
};

const formatFileSize = (content) => {
  if (!content) return "0.12 KB";
  const bytes = new TextEncoder().encode(content).length;
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(2)} KB`;
};

const formatTimeAgo = (dateString) => {
  if (!dateString) return "Recently";
  const diff = Math.floor((Date.now() - new Date(dateString).getTime()) / 1000);
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} mins ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} hours ago`;
  return new Date(dateString).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export default function RepositoryOverview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const getInitialTab = () => {
    const tab = searchParams.get("tab");
    if (tab === "files" || location.state?.tab === "Files") return "Files";
    if (tab === "commits") return "Commits";
    if (tab === "branches") return "Branches";
    if (tab === "collaborators") return "Collaborators";
    if (tab === "pending") return "Pending Approvals";
    if (tab === "settings") return "Settings";
    return "Overview";
  };

  const [repository, setRepository] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [currentUserId, setCurrentUserId] = useState("");
  const [starLoading, setStarLoading] = useState(false);
  const [forkLoading, setForkLoading] = useState(false);
  const [showcaseLoading, setShowcaseLoading] = useState(false);

  const [files, setFiles] = useState([]);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [selectedPendingFile, setSelectedPendingFile] = useState(null);
  const [pendingActionLoading, setPendingActionLoading] = useState("");
  const [fileSearch, setFileSearch] = useState("");
  const [fileSort, setFileSort] = useState("name");
  const [commits, setCommits] = useState([]);

  const [loading, setLoading] = useState(true);
  const [filesLoading, setFilesLoading] = useState(false);
  const [commitsLoading, setCommitsLoading] = useState(false);
  const [error, setError] = useState("");
  const [fileFetchError, setFileFetchError] = useState("");
  const [commitFetchError, setCommitFetchError] = useState("");

  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");

  const [activeTab, setActiveTab] = useState(getInitialTab);
  const [showAddFile, setShowAddFile] = useState(false);
  const [selectedCommit, setSelectedCommit] = useState(null);
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  const [activeBranch, setActiveBranch] = useState("main");
  const [newBranchName, setNewBranchName] = useState("");
  const [branchSaving, setBranchSaving] = useState(false);

  const [collabEmail, setCollabEmail] = useState("");
  const [collabSaving, setCollabSaving] = useState(false);

  const [fileName, setFileName] = useState("");
  const [fileContent, setFileContent] = useState("");
  const [fileLanguage, setFileLanguage] = useState("");
  const [filePath, setFilePath] = useState("");
  const [commitMessage, setCommitMessage] = useState("");

  const [fileMessage, setFileMessage] = useState("");
  const [fileError, setFileError] = useState("");
  const [savingFile, setSavingFile] = useState(false);

  const [editForm, setEditForm] = useState({
    name: "",
    description: "",
    language: "JavaScript",
    visibility: "Public",
  });
  const [updatingRepo, setUpdatingRepo] = useState(false);

  const [pulling, setPulling] = useState(false);
  const [cloning, setCloning] = useState(false);
  const [hasNewRemoteChanges, setHasNewRemoteChanges] = useState(false);
  const [lastSyncedCommitCount, setLastSyncedCommitCount] = useState(null);

  const syncStorageKey = `reposphere_synced_${id}_${currentUserId || "guest"}`;

  const fetchPendingFiles = useCallback(async () => {
    if (!id) return;
    try {
      const response = await fetch(`${API_URL}/repositories/${id}/pending-files`);
      const data = await readApiResponse(response);
      if (response.ok && Array.isArray(data.pendingFiles)) {
        setPendingFiles(data.pendingFiles);
      }
    } catch {}
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${API_URL}/commits/repository/${id}`);
        const data = await readApiResponse(res);
        if (res.ok && Array.isArray(data.commits)) {
          if (
            lastSyncedCommitCount !== null &&
            data.commits.length > lastSyncedCommitCount
          ) {
            setHasNewRemoteChanges(true);
          }
        }
        await fetchPendingFiles();
      } catch {}
    }, 5000);

    return () => clearInterval(interval);
  }, [id, lastSyncedCommitCount, fetchPendingFiles]);

  useEffect(() => {
    if (!commitsLoading && lastSyncedCommitCount === null) {
      setLastSyncedCommitCount(commits.length);
    }
  }, [commits.length, commitsLoading, lastSyncedCommitCount]);

  const showToast = (msg, isError = false) => {
    if (isError) {
      setActionError(msg);
      setActionMessage("");
    } else {
      setActionMessage(msg);
      setActionError("");
    }
    setTimeout(() => {
      setActionMessage("");
      setActionError("");
    }, 3500);
  };

  const handlePullChanges = async () => {
    if (pulling) return;
    try {
      setPulling(true);
      const [filesRes, commitsRes] = await Promise.all([
        fetch(`${API_URL}/files/repository/${id}`),
        fetch(`${API_URL}/commits/repository/${id}`),
      ]);

      const latestFiles = await readApiResponse(filesRes);
      const latestCommitsData = await readApiResponse(commitsRes);

      if (!filesRes.ok || !commitsRes.ok) {
        throw new Error("Failed to pull latest changes from remote.");
      }

      const safeFiles = Array.isArray(latestFiles) ? latestFiles : [];
      const latestCommits = latestCommitsData.commits || [];

      localStorage.setItem(
        syncStorageKey,
        JSON.stringify({
          fileIds: safeFiles.map((f) => String(f._id)),
          commitIds: latestCommits.map((c) => String(c._id)),
        }),
      );

      setFiles(safeFiles);
      setCommits(latestCommits);
      setLastSyncedCommitCount(latestCommits.length);
      setHasNewRemoteChanges(false);
      await fetchPendingFiles();

      const latestMsg = latestCommits[0]?.message
        ? ` ("${latestCommits[0].message}")`
        : "";
      showToast(`↓ Pulled latest changes successfully!${latestMsg}`);
    } catch (err) {
      showToast(getErrorMessage(err, "Pull failed"), true);
    } finally {
      setPulling(false);
    }
  };

  const handleCloneZip = async () => {
    if (cloning || !repository) return;
    if (files.length === 0) {
      showToast("Repository is empty. Nothing to clone.", true);
      return;
    }

    try {
      setCloning(true);
      const zip = new JSZip();
      const rootFolder = zip.folder(repository.name || "repository");

      files.forEach((file) => {
        const cleanPath = (file.path || "").replace(/^\/+|\/+$/g, "");
        const fullPath = cleanPath ? `${cleanPath}/${file.name}` : file.name;
        rootFolder.file(fullPath, file.content || "");
      });

      const blob = await zip.generateAsync({ type: "blob" });
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = `${repository.name || "repository"}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);

      showToast(`⬇ Cloned "${repository.name}.zip" (${files.length} files)!`);
    } catch (err) {
      showToast(getErrorMessage(err, "Failed to clone repository"), true);
    } finally {
      setCloning(false);
    }
  };

  const resetFileForm = () => {
    setFileName("");
    setFilePath("");
    setFileContent("");
    setFileLanguage("");
    setCommitMessage("");
    setFileError("");
    setFileMessage("");
  };

  const handleLocalFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileError("");
    setFileMessage("");

    if (file.size > MAX_CONTENT_SIZE) {
      setFileError("Selected file exceeds 1 MB limit.");
      e.target.value = "";
      return;
    }

    const extMap = {
      js: "JavaScript",
      jsx: "React",
      ts: "TypeScript",
      tsx: "TypeScript",
      py: "Python",
      java: "Java",
      php: "PHP",
      kt: "Kotlin",
      html: "HTML",
      css: "CSS",
      json: "JSON",
      md: "Markdown",
      txt: "Plain Text",
    };

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    const detectedLang = extMap[ext] || "Plain Text";

    const reader = new FileReader();
    reader.onload = (event) => {
      setFileName(file.name);
      setFileLanguage(detectedLang);
      setFileContent(event.target?.result || "");
      showToast(`Loaded "${file.name}" from PC`);
    };
    reader.onerror = () => {
      setFileError("Unable to read selected file.");
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab === "files") setActiveTab("Files");
    else if (tab === "commits") setActiveTab("Commits");
    else if (tab === "branches") setActiveTab("Branches");
    else if (tab === "collaborators") setActiveTab("Collaborators");
    else if (tab === "pending") setActiveTab("Pending Approvals");
    else if (tab === "settings") setActiveTab("Settings");
    else if (location.state?.tab === "Files") setActiveTab("Files");
    else if (!tab) setActiveTab("Overview");
  }, [searchParams, location.state]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    if (tab === "Files") setSearchParams({ tab: "files" });
    else if (tab === "Commits") setSearchParams({ tab: "commits" });
    else if (tab === "Branches") setSearchParams({ tab: "branches" });
    else if (tab === "Collaborators") setSearchParams({ tab: "collaborators" });
    else if (tab === "Pending Approvals") setSearchParams({ tab: "pending" });
    else if (tab === "Settings") setSearchParams({ tab: "settings" });
    else setSearchParams({});
  };

  const fetchRepository = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) {
        throw new Error(authError.message || "Authentication failed");
      }

      if (!user) {
        navigate("/login");
        return;
      }

      setCurrentUser(user);
      setCurrentUserId(user.id);

      const response = await fetch(`${API_URL}/repositories/${id}`);
      const data = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(data.message || "Failed to load repository");
      }

      if (!data.repository) {
        throw new Error("Repository data not found");
      }

      setRepository(data.repository);
      if (Array.isArray(data.repository.pendingFiles)) {
        setPendingFiles(data.repository.pendingFiles);
      }
      setEditForm({
        name: data.repository.name || "",
        description: data.repository.description || "",
        language: data.repository.language || "JavaScript",
        visibility: data.repository.visibility || "Public",
      });
    } catch (err) {
      setRepository(null);
      setError(getErrorMessage(err, "Failed to load repository"));
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  const fetchFiles = useCallback(
    async (forcePull = false) => {
      try {
        setFilesLoading(true);
        setFileFetchError("");

        const response = await fetch(`${API_URL}/files/repository/${id}`);
        const data = await readApiResponse(response);

        if (!response.ok) {
          throw new Error(data.message || "Failed to load files");
        }

        if (!Array.isArray(data)) {
          throw new Error("Invalid files response from server");
        }

        const savedSnapshot = localStorage.getItem(syncStorageKey);
        if (!forcePull && savedSnapshot) {
          const parsed = JSON.parse(savedSnapshot);
          if (Array.isArray(parsed.fileIds)) {
            const syncedFiles = data.filter((f) =>
              parsed.fileIds.includes(String(f._id)),
            );
            setFiles(syncedFiles);
            if (data.length > syncedFiles.length) {
              setHasNewRemoteChanges(true);
            }
            return true;
          }
        }

        setFiles(data);
        if (currentUserId) {
          const existing = savedSnapshot ? JSON.parse(savedSnapshot) : {};
          localStorage.setItem(
            syncStorageKey,
            JSON.stringify({
              ...existing,
              fileIds: data.map((f) => String(f._id)),
            }),
          );
        }
        return true;
      } catch (err) {
        setFileFetchError(getErrorMessage(err, "Failed to load files"));
        return false;
      } finally {
        setFilesLoading(false);
      }
    },
    [id, currentUserId, syncStorageKey],
  );

  const fetchCommits = useCallback(
    async (forcePull = false) => {
      try {
        setCommitsLoading(true);
        setCommitFetchError("");

        const response = await fetch(`${API_URL}/commits/repository/${id}`);
        const data = await readApiResponse(response);

        if (!response.ok) {
          throw new Error(data.message || "Failed to load commits");
        }

        if (!Array.isArray(data.commits)) {
          throw new Error("Invalid commits response from server");
        }

        const savedSnapshot = localStorage.getItem(syncStorageKey);
        if (!forcePull && savedSnapshot) {
          const parsed = JSON.parse(savedSnapshot);
          if (Array.isArray(parsed.commitIds)) {
            const syncedCommits = data.commits.filter((c) =>
              parsed.commitIds.includes(String(c._id)),
            );
            setCommits(syncedCommits);
            setLastSyncedCommitCount(syncedCommits.length);
            if (data.commits.length > syncedCommits.length) {
              setHasNewRemoteChanges(true);
            }
            return true;
          }
        }

        setCommits(data.commits);
        setLastSyncedCommitCount(data.commits.length);
        if (currentUserId) {
          const existing = savedSnapshot ? JSON.parse(savedSnapshot) : {};
          localStorage.setItem(
            syncStorageKey,
            JSON.stringify({
              ...existing,
              commitIds: data.commits.map((c) => String(c._id)),
            }),
          );
        }
        return true;
      } catch (err) {
        setCommitFetchError(getErrorMessage(err, "Failed to load commits"));
        return false;
      } finally {
        setCommitsLoading(false);
      }
    },
    [id, currentUserId, syncStorageKey],
  );

  useEffect(() => {
    fetchRepository();
  }, [fetchRepository]);

  useEffect(() => {
    fetchFiles();
  }, [fetchFiles]);

  useEffect(() => {
    fetchCommits();
  }, [fetchCommits]);

  useEffect(() => {
    fetchPendingFiles();
  }, [fetchPendingFiles]);

  const handleToggleStar = async () => {
    if (!currentUserId || starLoading || !repository) return;

    try {
      setStarLoading(true);
      const alreadyStarred = repository.stars?.includes(currentUserId) || false;

      const response = await fetch(`${API_URL}/repositories/${id}/star`, {
        method: alreadyStarred ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: currentUserId }),
      });

      const data = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(data.message || "Star operation failed");
      }

      setRepository((prev) => ({
        ...prev,
        stars: alreadyStarred
          ? (prev.stars || []).filter((star) => star !== currentUserId)
          : [...(prev.stars || []), currentUserId],
      }));

      showToast(
        alreadyStarred
          ? "Repository unstarred successfully!"
          : "Repository starred successfully!",
      );
    } catch (err) {
      showToast(getErrorMessage(err, "Star operation failed"), true);
    } finally {
      setStarLoading(false);
    }
  };

  const handleForkRepository = async () => {
    if (!currentUserId || forkLoading || !repository) return;

    const alreadyForked = repository.forks?.includes(currentUserId) || false;
    if (alreadyForked) {
      showToast("You have already forked this repository.", true);
      return;
    }

    if (repository.visibility !== "Public") {
      showToast("Only public repositories can be forked.", true);
      return;
    }

    const confirmFork = window.confirm(
      `Are you sure you want to fork "${repository.name}"?`,
    );
    if (!confirmFork) return;

    try {
      setForkLoading(true);
      const response = await fetch(`${API_URL}/repositories/${id}/fork`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: currentUserId }),
      });

      const data = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(data.message || "Failed to fork repository");
      }

      setRepository((prev) => ({
        ...prev,
        forks: [...(prev.forks || []), currentUserId],
      }));

      showToast("Repository forked successfully!");
      navigate("/dashboard");
    } catch (err) {
      showToast(getErrorMessage(err, "Failed to fork repository"), true);
    } finally {
      setForkLoading(false);
    }
  };

  const handleToggleShowcase = async () => {
    if (!currentUserId || showcaseLoading || !repository) return;

    try {
      setShowcaseLoading(true);
      const currentlyShowcased = Boolean(repository.isShowcased);

      const response = await fetch(`${API_URL}/repositories/${id}/showcase`, {
        method: currentlyShowcased ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: currentUserId }),
      });

      const data = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(data.message || "Showcase update failed");
      }

      setRepository(data.repository);
      showToast(
        currentlyShowcased
          ? "Removed from Project Showcase"
          : "Added to Project Showcase!",
      );
    } catch (err) {
      showToast(getErrorMessage(err, "Showcase update failed"), true);
    } finally {
      setShowcaseLoading(false);
    }
  };

  const displayName =
    currentUser?.user_metadata?.full_name ||
    currentUser?.user_metadata?.name ||
    "Nishit Patel";
  const avatarUrl = currentUser?.user_metadata?.avatar_url || "";
  const userInitial = displayName.charAt(0).toUpperCase();

  const branchesList =
    Array.isArray(repository?.branches) && repository.branches.length > 0
      ? repository.branches
      : ["main"];

  const handleCreateBranch = async (e) => {
    e.preventDefault();
    const cleanBranch = newBranchName.trim().replace(/\s+/g, "-");
    if (!cleanBranch) return;

    if (!/^[a-zA-Z0-9._/-]+$/.test(cleanBranch)) {
      showToast("Branch name can only contain letters, numbers, -, _, /", true);
      return;
    }

    if (branchesList.some((b) => b.toLowerCase() === cleanBranch.toLowerCase())) {
      showToast(`Branch "${cleanBranch}" already exists.`, true);
      return;
    }

    const updatedBranches = [...branchesList, cleanBranch];

    try {
      setBranchSaving(true);
      const response = await fetch(`${API_URL}/repositories/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branches: updatedBranches }),
      });

      const data = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(data.message || "Failed to create branch");
      }

      setRepository((prev) => ({
        ...(data.repository || prev),
        branches: updatedBranches,
      }));
      setActiveBranch(cleanBranch);
      setNewBranchName("");
      showToast(`Created & switched to branch "${cleanBranch}"`);
    } catch (err) {
      showToast(getErrorMessage(err, "Failed to create branch"), true);
    } finally {
      setBranchSaving(false);
    }
  };

  const handleDeleteBranch = async (branchToDelete) => {
    if (branchToDelete === "main") return;
    const updatedBranches = branchesList.filter((b) => b !== branchToDelete);

    try {
      setBranchSaving(true);
      const response = await fetch(`${API_URL}/repositories/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branches: updatedBranches }),
      });

      const data = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(data.message || "Failed to delete branch");
      }

      setRepository((prev) => ({
        ...(data.repository || prev),
        branches: updatedBranches,
      }));
      if (activeBranch === branchToDelete) setActiveBranch("main");
      showToast(`Deleted branch "${branchToDelete}"`);
    } catch (err) {
      showToast(getErrorMessage(err, "Failed to delete branch"), true);
    } finally {
      setBranchSaving(false);
    }
  };

  const collaboratorsList = Array.isArray(repository?.collaborators)
    ? repository.collaborators
    : [];

  const handleAddCollaborator = async (e) => {
    e.preventDefault();
    const email = collabEmail.trim().toLowerCase();
    if (!email) return;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast("Please enter a valid collaborator email address.", true);
      return;
    }

    if (email === (currentUser?.email || "").toLowerCase()) {
      showToast("You are already the owner of this repository.", true);
      return;
    }

    try {
      setCollabSaving(true);
      const response = await fetch(
        `${API_URL}/repositories/${id}/collaborators/invite`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, ownerId: currentUserId }),
        }
      );

      const data = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(data.message || "Failed to send invite");
      }

      setRepository(data.repository);
      setCollabEmail("");
      showToast(data.message || `Request sent to ${email}!`);
    } catch (err) {
      showToast(getErrorMessage(err, "Failed to send invite"), true);
    } finally {
      setCollabSaving(false);
    }
  };

  const handleRemoveCollaborator = async (emailToRemove) => {
    try {
      setCollabSaving(true);
      const response = await fetch(
        `${API_URL}/repositories/${id}/collaborators`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: emailToRemove }),
        }
      );

      const data = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(data.message || "Failed to remove collaborator");
      }

      setRepository(data.repository);
      showToast(`Removed ${emailToRemove}.`);
    } catch (err) {
      showToast(getErrorMessage(err, "Failed to remove collaborator"), true);
    } finally {
      setCollabSaving(false);
    }
  };

  const handleRespondPendingFile = async (pendingFile, action) => {
    if (!pendingFile || !isOwner) return;
    try {
      setPendingActionLoading(`${pendingFile._id}_${action}`);

      const response = await fetch(
        `${API_URL}/repositories/${id}/pending-files/${pendingFile._id}/respond`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ownerId: currentUserId, action }),
        }
      );

      const data = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(data.message || "Failed to process pending file");
      }

      if (action === "confirm") {
        const cleanPath =
          pendingFile.path && pendingFile.path !== pendingFile.name
            ? pendingFile.path
            : "";

        const fileRes = await fetch(`${API_URL}/files`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            repositoryId: id,
            name: pendingFile.name,
            path: cleanPath,
            content: pendingFile.content || "",
            language: "Plain Text",
          }),
        });

        const fileData = await readApiResponse(fileRes);
        const createdFileId = fileData.file?._id || fileData._id;

        if (fileRes.ok && createdFileId) {
          await fetch(`${API_URL}/commits`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              repository: id,
              message: `Approved file "${pendingFile.name}" from ${
                pendingFile.uploadedByName || pendingFile.uploadedByEmail
              }`,
              author: currentUserId,
              email: currentUser?.email,
              username: displayName,
              files: [createdFileId],
            }),
          });
        }

        await Promise.all([fetchFiles(true), fetchCommits(true)]);
        showToast(
          `Confirmed & added "${pendingFile.name}" to repository!`
        );
      } else {
        showToast(`Rejected "${pendingFile.name}".`);
      }

      if (data.repository) {
        setRepository(data.repository);
        setPendingFiles(data.repository.pendingFiles || []);
      } else {
        await fetchPendingFiles();
      }
      setSelectedPendingFile(null);
    } catch (err) {
      showToast(getErrorMessage(err, "Action failed"), true);
    } finally {
      setPendingActionLoading("");
    }
  };

  const handleAddFile = async (e) => {
    e.preventDefault();
    setFileMessage("");
    setFileError("");

    const cleanName = fileName.trim();
    const cleanPath = filePath.trim();
    const cleanLanguage = fileLanguage.trim();
    const cleanCommitMessage = commitMessage.trim();

    if (!cleanName) {
      setFileError("File name is required");
      return;
    }

    if (!cleanCommitMessage) {
      setFileError("Commit message is required before adding a file.");
      return;
    }

    if (cleanCommitMessage.length < 3 || cleanCommitMessage.length > 200) {
      setFileError("Commit message must be between 3 and 200 characters.");
      return;
    }

    if (cleanName.length > 255) {
      setFileError("File name cannot exceed 255 characters");
      return;
    }

    if (
      /[\/\\\x00-\x1F]/.test(cleanName) ||
      cleanName === "." ||
      cleanName === ".."
    ) {
      setFileError("Invalid file name");
      return;
    }

    if (cleanPath.length > 500) {
      setFileError("File path cannot exceed 500 characters");
      return;
    }

    if (
      cleanPath.startsWith("/") ||
      /[\\\x00-\x1F]/.test(cleanPath) ||
      cleanPath.split("/").some((part) => part === "..")
    ) {
      setFileError("Invalid file path");
      return;
    }

    if (cleanLanguage.length > 50) {
      setFileError("Language cannot exceed 50 characters");
      return;
    }

    if (typeof fileContent !== "string") {
      setFileError("Invalid file content");
      return;
    }

    const contentSize = new TextEncoder().encode(fileContent).length;
    if (contentSize > MAX_CONTENT_SIZE) {
      setFileError("File content cannot exceed 1 MB");
      return;
    }

    const duplicateFile = files.some(
      (file) =>
        file.name?.toLowerCase() === cleanName.toLowerCase() &&
        (file.path || "").toLowerCase() === cleanPath.toLowerCase(),
    );

    if (duplicateFile) {
      setFileError("File already exists in this location");
      return;
    }

    const isOwnerUser = repository?.owner === currentUserId;

    try {
      setSavingFile(true);

      if (!isOwnerUser) {
        const uploadRes = await fetch(
          `${API_URL}/repositories/${id}/files/upload`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: cleanName,
              path: cleanPath,
              content: fileContent,
              userId: currentUserId,
              userEmail: currentUser?.email || "",
              userName: displayName,
            }),
          }
        );

        const uploadData = await readApiResponse(uploadRes);
        if (!uploadRes.ok) {
          throw new Error(uploadData.message || "Failed to submit file");
        }

        if (uploadData.repository) {
          setRepository(uploadData.repository);
          setPendingFiles(uploadData.repository.pendingFiles || []);
        } else {
          await fetchPendingFiles();
        }

        resetFileForm();
        setShowAddFile(false);
        setFileMessage(
          "File submitted! Waiting for repository admin confirmation."
        );
        return;
      }

      const response = await fetch(`${API_URL}/files`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repositoryId: id,
          name: cleanName,
          path: cleanPath,
          content: fileContent,
          language: cleanLanguage,
        }),
      });

      const fileData = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(fileData.message || "Failed to create file");
      }

      const createdFileId = fileData.file?._id || fileData._id;

      const commitResponse = await fetch(`${API_URL}/commits`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repository: id,
          message: cleanCommitMessage,
          author: currentUserId,
          email: currentUser?.email,
          username: displayName,
          files: createdFileId ? [createdFileId] : [],
        }),
      });

      const commitData = await readApiResponse(commitResponse);
      if (!commitResponse.ok) {
        throw new Error(
          commitData.message || "File created, but commit failed.",
        );
      }

      resetFileForm();
      setShowAddFile(false);
      await Promise.all([fetchFiles(true), fetchCommits(true)]);
      setFileMessage("↑ File pushed and committed successfully!");
    } catch (err) {
      setFileError(getErrorMessage(err, "Something went wrong"));
    } finally {
      setSavingFile(false);
    }
  };

  const handleUpdateRepository = async (e) => {
    e.preventDefault();
    try {
      setUpdatingRepo(true);
      const response = await fetch(`${API_URL}/repositories/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });

      const data = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(data.message || "Failed to update repository");
      }

      setRepository(data.repository);
      showToast("Repository updated successfully!");
    } catch (err) {
      showToast(getErrorMessage(err, "Update failed"), true);
    } finally {
      setUpdatingRepo(false);
    }
  };

  const handleDeleteRepository = async () => {
    const confirmDelete = window.confirm(
      `Are you sure you want to permanently delete "${repository.name}"?`,
    );
    if (!confirmDelete) return;

    try {
      const response = await fetch(`${API_URL}/repositories/${id}`, {
        method: "DELETE",
      });
      const data = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(data.message || "Failed to delete repository");
      }
      navigate("/dashboard");
    } catch (err) {
      showToast(getErrorMessage(err, "Delete failed"), true);
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
    navigate("/login");
  };

  if (loading) {
    return (
      <div className="repo-loading">
        <div className="repo-loader"></div>
        <p>Initializing Secure Workspace...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="repo-error-page">
        <div className="repo-panel repo-error-box">
          <h2>Unable to Load Repository</h2>
          <p>{error}</p>
          <div style={{ display: "flex", gap: "10px", marginTop: "14px" }}>
            <button className="rs-linear-btn" onClick={fetchRepository}>
              Try Again
            </button>
            <button
              className="btn-cancel"
              onClick={() => navigate("/dashboard")}
            >
              ← Back to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!repository) return null;

  const readmeFile = files.find(
    (file) => file.name?.toLowerCase() === "readme.md",
  );

  const healthChecks = {
    readme: Boolean(readmeFile),
    description: Boolean(
      repository.description?.trim() &&
        repository.description !== "No description added yet.",
    ),
    activity: files.length > 0,
    validStructure: true,
  };

  const filteredFiles = files.filter((file) => {
    const search = fileSearch.toLowerCase().trim();
    return (
      file.name?.toLowerCase().includes(search) ||
      file.path?.toLowerCase().includes(search) ||
      file.language?.toLowerCase().includes(search)
    );
  });

  const sortedFiles = [...filteredFiles].sort((a, b) => {
    if (fileSort === "name") {
      return (a.name || "").localeCompare(b.name || "", undefined, {
        sensitivity: "base",
      });
    }
    if (fileSort === "language") {
      return (a.language || "Plain Text").localeCompare(
        b.language || "Plain Text",
        undefined,
        { sensitivity: "base" },
      );
    }
    if (fileSort === "date") {
      const dateA = new Date(a.updatedAt || a.createdAt || 0).getTime();
      const dateB = new Date(b.updatedAt || b.createdAt || 0).getTime();
      return dateB - dateA;
    }
    return 0;
  });

  const languageCounts = {};
  files.forEach((file) => {
    const language = file.language?.trim() || "Plain Text";
    languageCounts[language] = (languageCounts[language] || 0) + 1;
  });

  const languageEntries = Object.entries(languageCounts);
  const totalLanguageFiles = files.length;

  const languagePercentages = languageEntries.map(([language, count]) => ({
    language,
    percentage:
      totalLanguageFiles > 0
        ? Math.round((count / totalLanguageFiles) * 100)
        : 0,
  }));

  const healthScore =
    (healthChecks.readme ? 30 : 0) +
    (healthChecks.description ? 25 : 0) +
    (healthChecks.activity ? 25 : 0) +
    20;

  const finalHealthScore = Math.min(healthScore, 100);
  const healthLabel =
    finalHealthScore >= 80
      ? "Healthy"
      : finalHealthScore >= 50
        ? "Moderate"
        : "At Risk";

  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (finalHealthScore / 100) * ringCircumference;

  const createdDate = new Date(repository.createdAt).toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    },
  );

  const isStarred = repository.stars?.includes(currentUserId) || false;
  const isForked = repository.forks?.includes(currentUserId) || false;
  const fileContentSize = new TextEncoder().encode(fileContent).length;
  const cloneUrl = `${window.location.origin}/${repository.name}.git`;
  const isOwner = repository.owner === currentUserId;

  const tabsList = [
    { id: "Overview", label: "Overview" },
    { id: "Files", label: `Files (${files.length})` },
    { id: "Commits", label: `Commits (${commits.length})` },
    { id: "Branches", label: `Branches (${branchesList.length})` },
    {
      id: "Collaborators",
      label: `Collaborators (${collaboratorsList.length + 1})`,
    },
    ...(isOwner
      ? [
          {
            id: "Pending Approvals",
            label: `Pending Approvals (${pendingFiles.length})`,
          },
        ]
      : []),
    { id: "Settings", label: "Settings" },
  ];

  return (
    <div className="repo-shell">
      <aside className="repo-sidebar">
        <div className="repo-sidebar-top">
          <button
            className="repo-sidebar-brand"
            onClick={() => navigate("/dashboard")}
          >
            <img src={logo} alt="RepoSphere" className="repo-brand-logo" />
            <span className="repo-brand-text">
              Repo<span>Sphere</span>
            </span>
          </button>

          <div className="repo-nav-heading">WORKSPACE</div>

          <nav className="repo-navigation">
            {navigation.map((item) => (
              <button
                key={item.name}
                className={`repo-nav-item ${
                  item.name === "My Repositories" ? "active" : ""
                }`}
                onClick={() => navigate(item.path)}
              >
                <span className="repo-nav-icon">{item.icon}</span>
                <span>{item.name}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="repo-sidebar-bottom">
          <button className="repo-logout" onClick={logout}>
            <span>⇥</span> Logout
          </button>
        </div>
      </aside>

      <div className="repo-page">
        <header className="repo-topbar">
          <div className="repo-breadcrumb">
            <button onClick={() => navigate("/dashboard")}>Workspace</button>
            <span>/</span>
            <button onClick={() => navigate("/dashboard")}>
              My Repositories
            </button>
            <span>/</span>
            <strong>{repository.name}</strong>
          </div>

          <div className="repo-top-actions">
            <div className="status-badge">
              <span className="pulse-dot"></span>
              Secure Workspace
            </div>

            <div
              className="repo-user-pill"
              onClick={() => navigate("/profile")}
              style={{ cursor: "pointer" }}
            >
              <div className="repo-avatar">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Profile"
                    className="repo-avatar-img"
                  />
                ) : (
                  userInitial
                )}
              </div>
              <div className="repo-user-info">
                <strong>{displayName}</strong>
                <span>{currentUser?.email || ""}</span>
              </div>
            </div>
          </div>
        </header>

        <main className="repo-main">
          {actionMessage && <div className="file-success">{actionMessage}</div>}
          {actionError && <div className="file-error">{actionError}</div>}

          {isOwner && pendingFiles.length > 0 && (
            <div
              style={{
                background: "rgba(168, 85, 247, 0.14)",
                border: "1px solid #a855f7",
                borderRadius: "12px",
                padding: "12px 16px",
                marginBottom: "16px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "12px",
                flexWrap: "wrap",
              }}
            >
              <span style={{ color: "#e9d5ff", fontSize: "14px" }}>
                <strong>{pendingFiles.length}</strong>{" "}
                {pendingFiles.length === 1
                  ? "file uploaded by a collaborator is"
                  : "files uploaded by collaborators are"}{" "}
                waiting for your confirmation.
              </span>
              <button
                className="rs-linear-btn"
                onClick={() => handleTabChange("Pending Approvals")}
              >
                Review &amp; Confirm
              </button>
            </div>
          )}

          <section className="repo-header-card">
            <div className="repo-header-top">
              <div className="repo-title-row">
                <div className="repo-folder-icon">&lt;/&gt;</div>

                <div>
                  <div className="repo-title">
                    <h1>{repository.name}</h1>

                    <span className="badge-outline">
                      {repository.visibility || "Public"}
                    </span>

                    <span className="badge-active">
                      <span className="pulse-dot"></span>
                      Active
                    </span>
                  </div>

                  <p className="repo-subtitle">
                    {repository.description ||
                      "No description provided for this repository."}{" "}
                    · Created {createdDate}
                  </p>
                </div>
              </div>

              <div className="repo-header-buttons">
                <button
                  className="rs-linear-btn"
                  onClick={handlePullChanges}
                  disabled={pulling}
                  style={{
                    background: hasNewRemoteChanges
                      ? "linear-gradient(135deg, #10b981, #059669)"
                      : undefined,
                    position: "relative",
                  }}
                >
                  {pulling
                    ? "Pulling..."
                    : hasNewRemoteChanges
                      ? "↓ Pull New Changes ●"
                      : "↓ Pull"}
                </button>

                <button
                  className="glass-btn"
                  onClick={() => {
                    handleTabChange("Files");
                    setShowAddFile(true);
                    setFileMessage("");
                    setFileError("");
                  }}
                >
                  ↑ Push File
                </button>

                <button
                  className="glass-btn"
                  onClick={handleCloneZip}
                  disabled={cloning}
                >
                  {cloning ? "Cloning..." : "⬇ Clone"}
                </button>

                <button
                  className={`star-button ${isStarred ? "starred" : ""}`}
                  onClick={handleToggleStar}
                  disabled={starLoading || !currentUserId}
                >
                  {starLoading ? "..." : isStarred ? "★ Starred" : "☆ Star"}
                  <span>{repository.stars?.length || 0}</span>
                </button>

                <button
                  className={`fork-button ${isForked ? "forked" : ""}`}
                  onClick={handleForkRepository}
                  disabled={
                    forkLoading ||
                    !currentUserId ||
                    isForked ||
                    repository.visibility !== "Public"
                  }
                >
                  {forkLoading ? "..." : isForked ? "⑂ Forked" : "⑂ Fork"}
                  <span>{repository.forks?.length || 0}</span>
                </button>

                {isOwner && (
                  <button
                    className={`showcase-button ${
                      repository.isShowcased ? "active" : ""
                    }`}
                    onClick={handleToggleShowcase}
                    disabled={showcaseLoading}
                  >
                    {showcaseLoading
                      ? "..."
                      : repository.isShowcased
                        ? "▦ Showcased"
                        : "▦ Showcase"}
                  </button>
                )}

                <div style={{ position: "relative" }}>
                  <button
                    className="glass-btn"
                    onClick={() => setShowMoreMenu((prev) => !prev)}
                  >
                    ••• More
                  </button>

                  {showMoreMenu && (
                    <div className="repo-more-dropdown">
                      <button
                        onClick={() => {
                          setShowMoreMenu(false);
                          navigator.clipboard.writeText(cloneUrl);
                          showToast("Clone URL copied!");
                        }}
                      >
                        Copy Clone URL
                      </button>
                      <button
                        onClick={() => {
                          setShowMoreMenu(false);
                          handleTabChange("Settings");
                        }}
                      >
                        Repository Settings
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="repo-tabs-wrapper">
              <nav className="repo-tabs">
                {tabsList.map((tab) => (
                  <button
                    key={tab.id}
                    className={activeTab === tab.id ? "active" : ""}
                    onClick={() => handleTabChange(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </nav>

              <div
                className="collaborators-stack"
                style={{ cursor: "pointer" }}
                onClick={() => handleTabChange("Collaborators")}
              >
                <span>Collaborators</span>
                <div className="avatar-group">
                  <div
                    className="mini-avatar"
                    style={{ background: "#8b5cf6" }}
                    title={`${displayName} (Owner)`}
                  >
                    {userInitial}
                    <span className="online-indicator"></span>
                  </div>
                  {collaboratorsList.slice(0, 3).map((collab, idx) => {
                    const label =
                      typeof collab === "string"
                        ? collab
                        : collab.name || collab.email || "C";
                    return (
                      <div
                        key={
                          typeof collab === "string"
                            ? collab
                            : collab.email || idx
                        }
                        className="mini-avatar"
                        style={{
                          background: idx % 2 === 0 ? "#a855f7" : "#ec4899",
                        }}
                        title={label}
                      >
                        {String(label).charAt(0).toUpperCase()}
                        <span className="online-indicator"></span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {activeTab === "Overview" && (
            <section className="repo-grid">
              <div className="repo-left">
                <div className="repo-panel">
                  <div className="branch-bar">
                    <div
                      className="branch-pill"
                      style={{ cursor: "pointer" }}
                      onClick={() => handleTabChange("Branches")}
                    >
                      <span>⑂</span>
                      <strong>{activeBranch}</strong>
                    </div>

                    <div className="branch-bar-actions">
                      <button
                        className="rs-linear-btn"
                        onClick={() => {
                          handleTabChange("Files");
                          setShowAddFile(true);
                          setFileMessage("");
                          setFileError("");
                        }}
                      >
                        + Add file
                      </button>

                      <div className="inline-search-box">
                        <span>🔍</span>
                        <input
                          type="text"
                          placeholder="Search"
                          value={fileSearch}
                          onChange={(e) => setFileSearch(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>

                  {filesLoading ? (
                    <div className="empty-activity">Loading files...</div>
                  ) : files.length === 0 ? (
                    <div className="empty-activity">
                      <div className="activity-icon">📁</div>
                      <h3>This repository is empty</h3>
                      <p>
                        Get started by creating a new file or adding a
                        README.md.
                      </p>
                      <button
                        className="rs-linear-btn"
                        style={{ marginTop: "12px" }}
                        onClick={() => {
                          handleTabChange("Files");
                          setShowAddFile(true);
                          setFileName("README.md");
                          setFileLanguage("Markdown");
                          setFileContent(
                            `# ${repository.name}\n\n${
                              repository.description ||
                              "Welcome to this repository."
                            }\n`,
                          );
                        }}
                      >
                        + Create README.md
                      </button>
                    </div>
                  ) : (
                    <div className="linear-files-table">
                      <div className="linear-table-head">
                        <span>Name</span>
                        <span>Type</span>
                        <span>File Size</span>
                        <span>Commit Message</span>
                        <span>Last Update</span>
                      </div>

                      {sortedFiles.slice(0, 8).map((file) => {
                        const isFolder = Boolean(file.path);
                        const displayFileName = file.path
                          ? `${file.path}/`
                          : file.name;
                        const isMarkdown =
                          file.name?.toLowerCase().endsWith(".md") ||
                          file.language?.toLowerCase() === "markdown";

                        return (
                          <div
                            className="linear-table-row"
                            key={file._id}
                            onClick={() =>
                              navigate(`/repository/${id}/file/${file._id}`)
                            }
                          >
                            <div className="file-name-cell">
                              <span
                                className={`file-type-icon ${
                                  isFolder ? "folder" : "doc"
                                }`}
                              >
                                {isFolder ? "📁" : "📄"}
                              </span>
                              <strong>{displayFileName}</strong>
                            </div>

                            <div>
                              {isMarkdown ? (
                                <span className="lang-tag">Markdown</span>
                              ) : (
                                <span className="muted-cell">
                                  {file.language || ""}
                                </span>
                              )}
                            </div>

                            <span className="muted-cell">
                              {isFolder ? "" : formatFileSize(file.content)}
                            </span>

                            <span className="muted-cell">
                              {commits[0]?.message || "initial commit"}
                            </span>

                            <span className="muted-cell">
                              {formatTimeAgo(file.updatedAt)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="repo-panel">
                  <div className="repo-panel-heading">
                    <div className="readme-title-wrap">
                      <span>📄</span>
                      <h2>README.md</h2>
                    </div>

                    {readmeFile ? (
                      <button
                        className="glass-btn"
                        onClick={() =>
                          navigate(`/repository/${id}/file/${readmeFile._id}`)
                        }
                      >
                        Open README ↗
                      </button>
                    ) : (
                      <button
                        className="rs-linear-btn"
                        onClick={() => {
                          handleTabChange("Files");
                          setShowAddFile(true);
                          setFileName("README.md");
                          setFileLanguage("Markdown");
                          setFileContent(
                            `# ${repository.name}\n\n${
                              repository.description ||
                              "A modern developer workspace on RepoSphere with dynamic state management and integrated developer analytics."
                            }\n\n## Tech Stack\n- ${
                              repository.language || "React"
                            } / Vite\n- Glassmorphism UI\n\n## Quick Start\n\`\`\`bash\nnpm install && npm run dev\n\`\`\``,
                          );
                        }}
                      >
                        + Add README
                      </button>
                    )}
                  </div>

                  {readmeFile ? (
                    <pre className="readme-preview-box">
                      {readmeFile.content ||
                        `# ${repository.name}\n\n${repository.description}`}
                    </pre>
                  ) : (
                    <div className="empty-activity">
                      <p>
                        Help people interested in this repository understand
                        your project by adding a README.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <aside className="repo-right">
                <div className="repo-panel">
                  <h2>About</h2>
                  <p className="repo-about">
                    {repository.description || "React repository"}
                  </p>

                  <div className="about-stats-row">
                    <div>
                      <span className="mini-label">Primary Language</span>
                      <strong className="lang-inline">
                        <span className="lang-dot"></span>
                        {repository.language || "React"} 100.0%
                      </strong>
                    </div>

                    <div>
                      <span className="mini-label">Total Commits</span>
                      <strong>
                        {commitsLoading
                          ? "..."
                          : commitFetchError
                            ? "0"
                            : commits.length}
                      </strong>
                    </div>
                  </div>

                  <div className="breakdown-block">
                    <span className="mini-label">Language Breakdown</span>
                    <div className="lang-bar">
                      {languagePercentages.length === 0 ? (
                        <div className="bar-js" style={{ width: "100%" }}></div>
                      ) : (
                        languagePercentages.map((item, index) => (
                          <div
                            key={item.language}
                            className={index % 2 === 0 ? "bar-js" : "bar-css"}
                            style={{ width: `${item.percentage}%` }}
                          ></div>
                        ))
                      )}
                    </div>
                    <div className="lang-labels">
                      {languagePercentages.length === 0 ? (
                        <span>{repository.language || "React"} 100%</span>
                      ) : (
                        languagePercentages.map((item) => (
                          <span key={item.language}>
                            {item.language} {item.percentage}%
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                <div className="repo-panel">
                  <div className="health-top-row">
                    <h2>Repository Health Score</h2>
                    <span className="health-status-text">{healthLabel}</span>
                  </div>

                  <div className="health-ring-layout">
                    <div className="health-ring-wrap">
                      <svg width="68" height="68" viewBox="0 0 68 68">
                        <circle
                          cx="34"
                          cy="34"
                          r={ringRadius}
                          fill="none"
                          stroke="#1f1b2e"
                          strokeWidth="6"
                        />
                        <circle
                          cx="34"
                          cy="34"
                          r={ringRadius}
                          fill="none"
                          stroke="#a855f7"
                          strokeWidth="6"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={ringOffset}
                          strokeLinecap="round"
                          transform="rotate(-90 34 34)"
                        />
                      </svg>
                      <div className="health-ring-center">
                        <strong>{finalHealthScore}</strong>
                        <span>/ 100</span>
                      </div>
                    </div>

                    <div className="health-checks">
                      <div className="health-check-item">
                        <span>{healthChecks.readme ? "✓" : "○"}</span>
                        <p>README.md added (+30%)</p>
                      </div>
                      <div className="health-check-item">
                        <span>{healthChecks.description ? "✓" : "○"}</span>
                        <p>Description added (+25%)</p>
                      </div>
                      <div className="health-check-item">
                        <span>{healthChecks.activity ? "✓" : "○"}</span>
                        <p>Files &amp; activity synced (+25%)</p>
                      </div>
                      <div className="health-check-item">
                        <span>✓</span>
                        <p>Valid structure (+20%)</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="repo-panel">
                  <h2>Quick Actions</h2>

                  <div className="quick-btn-grid">
                    <button
                      className="quick-mini-btn"
                      onClick={() => navigate(`/repository/${id}/ide`)}
                    >
                      <span>⌘</span> Open in IDE ↗
                    </button>

                    <button
                      className="quick-mini-btn"
                      onClick={() => {
                        handleTabChange("Files");
                        setShowAddFile(true);
                        setFileMessage("");
                        setFileError("");
                      }}
                    >
                      <span>↑</span> Upload File
                    </button>

                    <button
                      className="quick-mini-btn"
                      onClick={handleCloneZip}
                      disabled={cloning}
                      style={{ gridColumn: "1 / -1" }}
                    >
                      <span>⬇</span>{" "}
                      {cloning ? "Cloning ZIP..." : "Clone Repository (ZIP)"}
                    </button>
                  </div>

                  <div
                    className="clone-url-box"
                    onClick={() => {
                      navigator.clipboard
                        .writeText(cloneUrl)
                        .then(() => showToast("Clone URL copied!"))
                        .catch(() =>
                          showToast("Unable to copy clone URL", true),
                        );
                    }}
                  >
                    <span className="clone-text">Clone URL: {cloneUrl}</span>
                    <span className="copy-icon">❐</span>
                  </div>
                </div>

                <div className="repo-panel">
                  <h2>Commit History (Recent)</h2>

                  {commits.length === 0 ? (
                    <div className="recent-commit-empty">
                      <span>⚡</span>
                      <div>
                        <strong>No commits yet</strong>
                        <p>
                          Create your first commit to see commit history here
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="recent-commit-list">
                      {commits.slice(0, 2).map((commit) => (
                        <div
                          className="recent-commit-row"
                          key={commit._id}
                          onClick={() => setSelectedCommit(commit)}
                        >
                          <span className="commit-dot"></span>
                          <div>
                            <strong>{commit.message}</strong>
                            <small>
                              {commit.author?.username ||
                                commit.author ||
                                displayName}{" "}
                              · {formatTimeAgo(commit.createdAt)}
                            </small>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </aside>
            </section>
          )}

          {activeTab === "Files" && (
            <section className="files-section">
              <div className="repo-panel">
                <div className="files-header">
                  <div>
                    <h2>Files</h2>
                    <p>Manage files and source code in this repository.</p>
                  </div>

                  <div className="files-controls">
                    <input
                      type="text"
                      className="file-search-input"
                      placeholder="🔍 Search files..."
                      value={fileSearch}
                      onChange={(e) => setFileSearch(e.target.value)}
                    />

                    <select
                      className="file-sort-select"
                      value={fileSort}
                      onChange={(e) => setFileSort(e.target.value)}
                      aria-label="Sort repository files"
                    >
                      <option value="name">Name (A to Z)</option>
                      <option value="language">Language (A to Z)</option>
                      <option value="date">Date (Newest First)</option>
                    </select>

                    <button
                      className="rs-linear-btn"
                      onClick={() => {
                        setShowAddFile(true);
                        setFileMessage("");
                        setFileError("");
                      }}
                    >
                      + Add File
                    </button>
                  </div>
                </div>

                {fileMessage && (
                  <div className="file-success">{fileMessage}</div>
                )}
                {fileError && <div className="file-error">{fileError}</div>}

                {fileFetchError && (
                  <div className="file-error">
                    <p>{fileFetchError}</p>
                    <button
                      className="rs-linear-btn"
                      onClick={fetchFiles}
                      disabled={filesLoading}
                    >
                      {filesLoading ? "Retrying..." : "Retry Loading Files"}
                    </button>
                  </div>
                )}

                {showAddFile && (
                  <form className="add-file-form" onSubmit={handleAddFile}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: "12px",
                        flexWrap: "wrap",
                        gap: "10px",
                      }}
                    >
                      <h3 style={{ margin: 0 }}>
                        {isOwner
                          ? "Create New File"
                          : "Upload File (Requires Admin Confirmation)"}
                      </h3>

                      <label
                        className="rs-linear-btn"
                        style={{
                          margin: 0,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          cursor: "pointer",
                        }}
                      >
                        <span>↑ Choose File from PC</span>
                        <input
                          type="file"
                          accept=".js,.jsx,.ts,.tsx,.py,.java,.php,.kt,.html,.css,.json,.md,.txt,.c,.cpp,.sql,.env,.yml,.yaml"
                          onChange={handleLocalFileSelect}
                          style={{ display: "none" }}
                        />
                      </label>
                    </div>

                    <div className="form-grid">
                      <div>
                        <label>File Name</label>
                        <input
                          type="text"
                          placeholder="Example: App.jsx"
                          value={fileName}
                          maxLength={255}
                          onChange={(e) => setFileName(e.target.value)}
                        />
                      </div>

                      <div>
                        <label>File Path</label>
                        <input
                          type="text"
                          placeholder="Example: src"
                          value={filePath}
                          maxLength={500}
                          onChange={(e) => setFilePath(e.target.value)}
                        />
                      </div>

                      <div>
                        <label>Language</label>
                        <input
                          type="text"
                          placeholder="Example: JavaScript"
                          value={fileLanguage}
                          maxLength={50}
                          onChange={(e) => setFileLanguage(e.target.value)}
                        />
                      </div>
                    </div>

                    <label>File Content</label>

                    <textarea
                      rows="8"
                      placeholder="Write your code here..."
                      value={fileContent}
                      onChange={(e) => setFileContent(e.target.value)}
                    ></textarea>

                    <div style={{ textAlign: "right", marginTop: "6px" }}>
                      <small
                        style={{
                          color:
                            fileContentSize > MAX_CONTENT_SIZE
                              ? "#ef4444"
                              : "#8e8a9e",
                        }}
                      >
                        {(fileContentSize / 1024).toFixed(2)} KB / 1024 KB
                      </small>
                    </div>

                    <label>Commit Message *</label>
                    <input
                      type="text"
                      required
                      maxLength={200}
                      placeholder="e.g. feat: add App.jsx component"
                      value={commitMessage}
                      onChange={(e) => setCommitMessage(e.target.value)}
                    />

                    <div className="file-form-buttons">
                      <button
                        type="button"
                        className="btn-cancel"
                        disabled={savingFile}
                        onClick={() => {
                          resetFileForm();
                          setShowAddFile(false);
                        }}
                      >
                        Cancel
                      </button>

                      <button
                        type="submit"
                        className="rs-linear-btn"
                        disabled={
                          savingFile || fileContentSize > MAX_CONTENT_SIZE
                        }
                      >
                        {savingFile
                          ? "Submitting..."
                          : isOwner
                            ? "Create & Commit File"
                            : "Submit for Admin Confirmation"}
                      </button>
                    </div>
                  </form>
                )}

                {filesLoading ? (
                  <div className="files-loading">Loading files...</div>
                ) : fileFetchError ? (
                  <div className="files-empty">
                    <h3>Unable to Load Files</h3>
                    <p>Use the retry button above to try again.</p>
                  </div>
                ) : files.length === 0 ? (
                  <div className="files-empty">
                    <div className="empty-folder-icon">📁</div>
                    <h3>No files yet</h3>
                    <p>
                      Add your first file to start building this repository.
                    </p>

                    <button
                      className="rs-linear-btn"
                      onClick={() => {
                        setShowAddFile(true);
                        setFileMessage("");
                        setFileError("");
                      }}
                    >
                      + Create First File
                    </button>
                  </div>
                ) : filteredFiles.length === 0 ? (
                  <div className="files-empty">
                    <div className="empty-folder-icon">🔍</div>
                    <h3>No matching files found</h3>
                    <p>
                      Try searching with another file name, path or language.
                    </p>
                  </div>
                ) : (
                  <div className="linear-files-table">
                    <div className="linear-table-head">
                      <span>Name</span>
                      <span>Type</span>
                      <span>File Size</span>
                      <span>Commit Message</span>
                      <span>Last Update</span>
                    </div>

                    {sortedFiles.map((file) => (
                      <div
                        className="linear-table-row"
                        key={file._id}
                        onClick={() =>
                          navigate(`/repository/${id}/file/${file._id}`)
                        }
                      >
                        <div className="file-name-cell">
                          <span className="file-type-icon doc">📄</span>
                          <strong>
                            {file.path
                              ? `${file.path}/${file.name}`
                              : file.name}
                          </strong>
                        </div>

                        <div>
                          <span className="lang-tag">
                            {file.language || "Plain Text"}
                          </span>
                        </div>

                        <span className="muted-cell">
                          {formatFileSize(file.content)}
                        </span>

                        <span className="muted-cell">
                          {commits[0]?.message || "initial commit"}
                        </span>

                        <span className="muted-cell">
                          {formatTimeAgo(file.updatedAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {activeTab === "Commits" && (
            <section className="commits-section">
              <div className="repo-panel commits-panel">
                <div className="commits-header">
                  <div>
                    <h2>Commit History</h2>
                    <p>All commits made in this repository.</p>
                  </div>

                  <span className="commit-count">
                    {commitsLoading
                      ? "Loading..."
                      : `${commits.length} ${
                          commits.length === 1 ? "Commit" : "Commits"
                        }`}
                  </span>
                </div>

                {commitFetchError && (
                  <div className="file-error">
                    <p>{commitFetchError}</p>
                    <button
                      className="rs-linear-btn"
                      onClick={fetchCommits}
                      disabled={commitsLoading}
                    >
                      {commitsLoading ? "Retrying..." : "Retry Loading Commits"}
                    </button>
                  </div>
                )}

                {commitsLoading ? (
                  <div className="commits-empty">
                    <p>Loading commit history...</p>
                  </div>
                ) : commitFetchError ? (
                  <div className="commits-empty">
                    <h3>Unable to Load Commits</h3>
                    <p>Use the retry button above to try again.</p>
                  </div>
                ) : commits.length === 0 ? (
                  <div className="commits-empty">
                    <div className="commits-empty-icon">✓</div>
                    <h3>No Commits Yet</h3>
                    <p>
                      Create your first commit to see the commit history here.
                    </p>
                  </div>
                ) : (
                  <div className="commits-list">
                    {commits.map((commit) => (
                      <div
                        className="commit-card"
                        key={commit._id}
                        onClick={() => setSelectedCommit(commit)}
                      >
                        <div className="commit-card-icon">✓</div>

                        <div className="commit-card-content">
                          <h3>{commit.message}</h3>

                          <div className="commit-card-meta">
                            <span>
                              👤{" "}
                              {commit.author?.username ||
                                commit.author ||
                                displayName}
                            </span>

                            <span>
                              📅{" "}
                              {new Date(
                                commit.createdAt || commit.updatedAt,
                              ).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {activeTab === "Branches" && (
            <section className="repo-panel">
              <div className="repo-panel-heading">
                <div>
                  <h2>Branches</h2>
                  <p>Create, switch, and manage branches in {repository.name}</p>
                </div>
                <span className="commit-count">Active: {activeBranch}</span>
              </div>

              {isOwner && (
                <form
                  onSubmit={handleCreateBranch}
                  style={{
                    display: "flex",
                    gap: "10px",
                    marginBottom: "18px",
                    flexWrap: "wrap",
                  }}
                >
                  <input
                    type="text"
                    className="file-search-input"
                    style={{ flex: 1, minWidth: "220px" }}
                    placeholder="New branch name (e.g. dev or feature-ui)"
                    value={newBranchName}
                    onChange={(e) => setNewBranchName(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="rs-linear-btn"
                    disabled={branchSaving}
                  >
                    {branchSaving ? "Creating..." : "+ Create Branch"}
                  </button>
                </form>
              )}

              <div className="linear-files-table">
                {branchesList.map((branchName) => (
                  <div className="linear-table-row" key={branchName}>
                    <div className="file-name-cell">
                      <span>⑂</span>
                      <strong>{branchName}</strong>
                      {branchName === "main" && (
                        <span className="badge-active">Default</span>
                      )}
                      {activeBranch === branchName && (
                        <span className="lang-tag">Current</span>
                      )}
                    </div>

                    <span className="muted-cell">
                      {commits.length} commits
                    </span>

                    <span className="muted-cell">
                      {commits[0]?.message || "initial commit"}
                    </span>

                    <span className="muted-cell">Updated {createdDate}</span>

                    <div
                      style={{
                        display: "flex",
                        gap: "8px",
                        justifyContent: "flex-end",
                      }}
                    >
                      {activeBranch !== branchName && (
                        <button
                          type="button"
                          className="glass-btn"
                          onClick={() => {
                            setActiveBranch(branchName);
                            showToast(`Switched to branch "${branchName}"`);
                          }}
                        >
                          Switch
                        </button>
                      )}

                      {isOwner && branchName !== "main" && (
                        <button
                          type="button"
                          className="btn-danger"
                          style={{ padding: "5px 10px", fontSize: "12px" }}
                          onClick={() => handleDeleteBranch(branchName)}
                          disabled={branchSaving}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeTab === "Collaborators" && (
            <section className="repo-panel">
              <div className="repo-panel-heading">
                <div>
                  <h2>Collaborators</h2>
                  <p>Invite team members and manage repository access</p>
                </div>
                <span className="commit-count">
                  {collaboratorsList.length + 1} Members
                </span>
              </div>

              {isOwner && (
                <form
                  onSubmit={handleAddCollaborator}
                  style={{
                    display: "flex",
                    gap: "10px",
                    marginBottom: "18px",
                    flexWrap: "wrap",
                  }}
                >
                  <input
                    type="email"
                    className="file-search-input"
                    style={{ flex: 1, minWidth: "240px" }}
                    placeholder="Enter collaborator email (e.g. peer@gmail.com)"
                    value={collabEmail}
                    onChange={(e) => setCollabEmail(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="rs-linear-btn"
                    disabled={collabSaving}
                  >
                    {collabSaving ? "Inviting..." : "+ Add Collaborator"}
                  </button>
                </form>
              )}

              <div className="linear-files-table">
                <div className="linear-table-row">
                  <div className="file-name-cell">
                    <div className="repo-avatar">{userInitial}</div>
                    <div>
                      <strong>{displayName}</strong>
                      <small
                        style={{
                          display: "block",
                          color: "#8e8a9e",
                          fontSize: "11px",
                        }}
                      >
                        {currentUser?.email || ""}
                      </small>
                    </div>
                  </div>
                  <span className="lang-tag">Owner</span>
                  <span className="muted-cell">Admin</span>
                  <span className="muted-cell">Full Access</span>
                  <span className="muted-cell">{createdDate}</span>
                </div>

                {collaboratorsList.map((collab) => {
                  const cEmail =
                    typeof collab === "string" ? collab : collab.email;
                  const cName =
                    typeof collab === "string"
                      ? collab
                      : collab.name || collab.email;
                  const cStatus =
                    typeof collab === "string"
                      ? "accepted"
                      : collab.status || "pending";

                  return (
                    <div className="linear-table-row" key={cEmail}>
                      <div className="file-name-cell">
                        <div
                          className="repo-avatar"
                          style={{ background: "#a855f7" }}
                        >
                          {String(cName).charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <strong>{cName}</strong>
                          <small
                            style={{
                              display: "block",
                              color: "#8e8a9e",
                              fontSize: "11px",
                            }}
                          >
                            {cEmail}
                          </small>
                        </div>
                      </div>
                      <span className="lang-tag">Collaborator</span>
                      <span>
                        {cStatus === "accepted" ? (
                          <span className="badge-active">✓ Accepted</span>
                        ) : (
                          <span className="badge-outline">
                            ⏳ Pending Request
                          </span>
                        )}
                      </span>
                      <span className="muted-cell">
                        {cStatus === "accepted"
                          ? "Write & Push"
                          : "Awaiting response"}
                      </span>
                      <div style={{ textAlign: "right" }}>
                        {isOwner && (
                          <button
                            type="button"
                            className="btn-danger"
                            style={{ padding: "5px 10px", fontSize: "12px" }}
                            onClick={() => handleRemoveCollaborator(cEmail)}
                            disabled={collabSaving}
                          >
                            {cStatus === "pending" ? "Cancel Invite" : "Remove"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {activeTab === "Pending Approvals" && isOwner && (
            <section className="repo-panel">
              <div className="repo-panel-heading">
                <div>
                  <h2>Pending File Approvals</h2>
                  <p>
                    Review files uploaded by collaborators before adding them to{" "}
                    {repository.name}
                  </p>
                </div>
                <span className="commit-count">
                  {pendingFiles.length} Pending
                </span>
              </div>

              {pendingFiles.length === 0 ? (
                <div className="files-empty">
                  <div className="empty-folder-icon">✅</div>
                  <h3>No pending files</h3>
                  <p>All collaborator uploads have been reviewed.</p>
                </div>
              ) : (
                <div className="linear-files-table">
                  <div className="linear-table-head">
                    <span>File Name</span>
                    <span>Uploaded By</span>
                    <span>File Size</span>
                    <span>Submitted</span>
                    <span>Actions</span>
                  </div>

                  {pendingFiles.map((pFile) => (
                    <div className="linear-table-row" key={pFile._id}>
                      <div className="file-name-cell">
                        <span className="file-type-icon doc">📄</span>
                        <strong>
                          {pFile.path && pFile.path !== pFile.name
                            ? `${pFile.path}/${pFile.name}`
                            : pFile.name}
                        </strong>
                      </div>

                      <div>
                        <strong style={{ display: "block", fontSize: "13px" }}>
                          {pFile.uploadedByName || "Collaborator"}
                        </strong>
                        <small style={{ color: "#8e8a9e", fontSize: "11px" }}>
                          {pFile.uploadedByEmail}
                        </small>
                      </div>

                      <span className="muted-cell">
                        {formatFileSize(pFile.content)}
                      </span>

                      <span className="muted-cell">
                        {formatTimeAgo(pFile.uploadedAt)}
                      </span>

                      <div
                        style={{
                          display: "flex",
                          gap: "6px",
                          justifyContent: "flex-end",
                          flexWrap: "wrap",
                        }}
                      >
                        <button
                          type="button"
                          className="glass-btn"
                          style={{ padding: "5px 10px", fontSize: "12px" }}
                          onClick={() => setSelectedPendingFile(pFile)}
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          className="rs-linear-btn"
                          style={{ padding: "5px 10px", fontSize: "12px" }}
                          disabled={Boolean(pendingActionLoading)}
                          onClick={() =>
                            handleRespondPendingFile(pFile, "confirm")
                          }
                        >
                          {pendingActionLoading === `${pFile._id}_confirm`
                            ? "..."
                            : "Confirm"}
                        </button>
                        <button
                          type="button"
                          className="btn-danger"
                          style={{ padding: "5px 10px", fontSize: "12px" }}
                          disabled={Boolean(pendingActionLoading)}
                          onClick={() =>
                            handleRespondPendingFile(pFile, "reject")
                          }
                        >
                          {pendingActionLoading === `${pFile._id}_reject`
                            ? "..."
                            : "Reject"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {activeTab === "Settings" && (
            <section className="repo-panel">
              <h2>Repository Settings</h2>
              <p className="repo-about">
                Update repository details, visibility, or manage access.
              </p>

              <form className="add-file-form" onSubmit={handleUpdateRepository}>
                <div className="form-grid">
                  <div>
                    <label>Repository Name</label>
                    <input
                      type="text"
                      value={editForm.name}
                      onChange={(e) =>
                        setEditForm({ ...editForm, name: e.target.value })
                      }
                      required
                    />
                  </div>

                  <div>
                    <label>Primary Language</label>
                    <input
                      type="text"
                      value={editForm.language}
                      onChange={(e) =>
                        setEditForm({ ...editForm, language: e.target.value })
                      }
                    />
                  </div>

                  <div>
                    <label>Visibility</label>
                    <select
                      className="file-sort-select"
                      style={{ width: "100%" }}
                      value={editForm.visibility}
                      onChange={(e) =>
                        setEditForm({ ...editForm, visibility: e.target.value })
                      }
                    >
                      <option value="Public">Public</option>
                      <option value="Private">Private</option>
                    </select>
                  </div>
                </div>

                <label>Description</label>
                <textarea
                  rows="3"
                  value={editForm.description}
                  onChange={(e) =>
                    setEditForm({ ...editForm, description: e.target.value })
                  }
                />

                <div
                  className="file-form-buttons"
                  style={{ justifyContent: "space-between" }}
                >
                  {isOwner ? (
                    <button
                      type="button"
                      className="btn-danger"
                      onClick={handleDeleteRepository}
                    >
                      Delete Repository
                    </button>
                  ) : (
                    <div></div>
                  )}

                  <button
                    type="submit"
                    className="rs-linear-btn"
                    disabled={updatingRepo}
                  >
                    {updatingRepo ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </section>
          )}

          {selectedPendingFile && (
            <div
              className="commit-modal-overlay"
              onClick={() => setSelectedPendingFile(null)}
            >
              <div
                className="commit-modal"
                onClick={(e) => e.stopPropagation()}
                style={{ maxWidth: "680px", width: "92%" }}
              >
                <div className="commit-modal-header">
                  <div>
                    <h2>{selectedPendingFile.name}</h2>
                    <p>
                      Uploaded by{" "}
                      {selectedPendingFile.uploadedByName ||
                        selectedPendingFile.uploadedByEmail}
                    </p>
                  </div>

                  <button
                    className="commit-modal-close"
                    onClick={() => setSelectedPendingFile(null)}
                  >
                    ×
                  </button>
                </div>

                <div className="commit-detail-box">
                  <span className="commit-detail-label">File Preview</span>
                  <pre
                    className="readme-preview-box"
                    style={{
                      maxHeight: "340px",
                      overflowY: "auto",
                      marginTop: "8px",
                    }}
                  >
                    {selectedPendingFile.content || "(Empty file)"}
                  </pre>
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: "10px",
                    justifyContent: "flex-end",
                    marginTop: "14px",
                  }}
                >
                  <button
                    className="btn-danger"
                    disabled={Boolean(pendingActionLoading)}
                    onClick={() =>
                      handleRespondPendingFile(selectedPendingFile, "reject")
                    }
                  >
                    Reject
                  </button>
                  <button
                    className="rs-linear-btn"
                    disabled={Boolean(pendingActionLoading)}
                    onClick={() =>
                      handleRespondPendingFile(selectedPendingFile, "confirm")
                    }
                  >
                    Confirm &amp; Add to Repository
                  </button>
                </div>
              </div>
            </div>
          )}

          {selectedCommit && (
            <div
              className="commit-modal-overlay"
              onClick={() => setSelectedCommit(null)}
            >
              <div
                className="commit-modal"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="commit-modal-header">
                  <div>
                    <h2>Commit Details</h2>
                    <p>Commit information</p>
                  </div>

                  <button
                    className="commit-modal-close"
                    onClick={() => setSelectedCommit(null)}
                  >
                    ×
                  </button>
                </div>

                <div className="commit-detail-box">
                  <span className="commit-detail-label">Commit Message</span>
                  <h3>{selectedCommit.message}</h3>
                </div>

                <div className="commit-detail-box">
                  <span className="commit-detail-label">Files</span>

                  {selectedCommit.files?.length > 0 ? (
                    <div className="commit-files-list">
                      {selectedCommit.files.map((file) => (
                        <div
                          className="commit-file-item"
                          key={file._id}
                          onClick={() => {
                            setSelectedCommit(null);
                            navigate(`/repository/${id}/file/${file._id}`);
                          }}
                        >
                          <div className="commit-file-left">
                            <span>📄</span>
                            <strong>
                              {file.path
                                ? `${file.path}/${file.name}`
                                : file.name}
                            </strong>
                          </div>

                          <small>{file.language || "Plain Text"}</small>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="no-files-text">
                      No files attached to this commit.
                    </p>
                  )}
                </div>

                <div className="commit-detail-row">
                  <div>
                    <span className="commit-detail-label">Author</span>
                    <p>
                      👤{" "}
                      {selectedCommit.author?.username ||
                        selectedCommit.author ||
                        displayName}
                    </p>
                  </div>

                  <div>
                    <span className="commit-detail-label">Date</span>
                    <p>
                      📅{" "}
                      {new Date(
                        selectedCommit.createdAt || selectedCommit.updatedAt,
                      ).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>

                <div className="commit-detail-box">
                  <span className="commit-detail-label">Commit ID</span>
                  <p className="commit-id">{selectedCommit._id}</p>
                </div>

                <button
                  className="commit-modal-button"
                  onClick={() => setSelectedCommit(null)}
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
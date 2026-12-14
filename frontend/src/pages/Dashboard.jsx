import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabase";
import logo from "../assets/Logo.png";
import "./Dashboard.css";

const API_URL = "https://reposphere-backend.onrender.com](https://reposphere-backend.onrender.com/api";

const navigation = [
  { name: "Dashboard", icon: "⌂" },
  { name: "My Repositories", icon: "▰" },
  { name: "Shared with me", icon: "⇄" },
  { name: "Starred", icon: "☆" },
  { name: "Project Showcase", icon: "▦" },
  { name: "Health Score", icon: "♡" },
  { name: "Collaborations", icon: "⚇" },
  { name: "Settings", icon: "⚙" },
  { name: "Profile", icon: "👤" },
];

const allowedLanguages = [
  "JavaScript",
  "TypeScript",
  "React",
  "Node.js",
  "Python",
  "Java",
  "PHP",
  "Kotlin",
  "HTML/CSS",
  "Other",
];

const allowedVisibility = ["Private", "Public"];

const getLanguageBadgeStyle = (language) => {
  const lang = (language || "JS").toLowerCase();
  if (lang.includes("python")) {
    return {
      background: "rgba(59, 130, 246, 0.16)",
      borderColor: "rgba(59, 130, 246, 0.35)",
      color: "#60a5fa",
    };
  }
  if (lang.includes("react") || lang.includes("typescript")) {
    return {
      background: "rgba(168, 85, 247, 0.18)",
      borderColor: "rgba(168, 85, 247, 0.4)",
      color: "#d8b4fe",
    };
  }
  if (lang.includes("node")) {
    return {
      background: "rgba(34, 197, 94, 0.16)",
      borderColor: "rgba(34, 197, 94, 0.35)",
      color: "#4ade80",
    };
  }
  if (lang.includes("java") && !lang.includes("script")) {
    return {
      background: "rgba(239, 68, 68, 0.16)",
      borderColor: "rgba(239, 68, 68, 0.35)",
      color: "#f87171",
    };
  }
  if (lang.includes("php") || lang.includes("kotlin")) {
    return {
      background: "rgba(168, 85, 247, 0.16)",
      borderColor: "rgba(168, 85, 247, 0.35)",
      color: "#c084fc",
    };
  }
  return {};
};

function Dashboard() {
  const navigate = useNavigate();

  const [activePage, setActivePage] = useState("Dashboard");
  const [activeTab, setActiveTab] = useState("Overview");
  const [repoFilter, setRepoFilter] = useState("Active");
  const [timeframe, setTimeframe] = useState("6M");
  const [repositories, setRepositories] = useState([]);
  const [sharedRepositories, setSharedRepositories] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [savedAvatar, setSavedAvatar] = useState("");
  const [healthScores, setHealthScores] = useState([]);
  const [healthLoading, setHealthLoading] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [editingRepo, setEditingRepo] = useState(null);
  const [menuRepository, setMenuRepository] = useState(null);

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  const [selectedAiRepoId, setSelectedAiRepoId] = useState("");
  const [generatedReadme, setGeneratedReadme] = useState("");
  const [codeSnippet, setCodeSnippet] = useState(
    `function fetchUserData(id) {\n  var url = "http://localhost:5000/api/users/" + id;\n  console.log("Fetching:", url);\n  return fetch(url).then(res => res.json());\n}`
  );
  const [codeReviewResult, setCodeReviewResult] = useState(null);

  const [stats, setStats] = useState({
    metrics: {
      totalRepos: 0,
      recentReposCount: 0,
      collaboratorsCount: 0,
      totalCommits: 0,
      showcasedCount: 0,
      totalStars: 0,
    },
    chart: {
      points: [
        { label: "Jul", value: 0 },
        { label: "Aug", value: 0 },
        { label: "Sep", value: 0 },
        { label: "Oct", value: 0 },
        { label: "Nov", value: 0 },
        { label: "Dec", value: 0 },
      ],
      totalRangeActivity: 0,
      growthPercent: 0,
      latestDate: new Date().toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
    },
  });

  const [form, setForm] = useState({
    name: "",
    description: "",
    language: "JavaScript",
    visibility: "Private",
  });

  const allWorkspaceRepos = [
    ...repositories,
    ...sharedRepositories.filter(
      (shared) => !repositories.some((owned) => owned._id === shared._id)
    ),
  ];

  useEffect(() => {
    loadUser();
  }, []);

  useEffect(() => {
    if (currentUser) {
      fetchDashboardStats(currentUser, timeframe);
    }
  }, [timeframe]);

  useEffect(() => {
    if (allWorkspaceRepos.length > 0 && !selectedAiRepoId) {
      setSelectedAiRepoId(allWorkspaceRepos[0]._id);
      buildReadmeForRepo(allWorkspaceRepos[0]);
    }
  }, [repositories, sharedRepositories]);

  const showNotice = (message) => {
    setNotice(message);
    setTimeout(() => {
      setNotice("");
    }, 3000);
  };

  const displayName =
    currentUser?.user_metadata?.full_name ||
    currentUser?.user_metadata?.name ||
    "User";

  const avatarUrl = savedAvatar || currentUser?.user_metadata?.avatar_url || "";
  const userInitial = displayName.charAt(0).toUpperCase();

  const buildReadmeForRepo = (repo) => {
    if (!repo) return;
    const desc =
      repo.description && repo.description !== "No description added yet."
        ? repo.description
        : `A modern ${repo.language || "software"} project built and hosted on RepoSphere.`;

    const template = `# ${repo.name}

> ${desc}

## Tech Stack
- **Primary Language:** ${repo.language || "JavaScript"}
- **Visibility:** ${repo.visibility || "Public"}
- **Platform:** RepoSphere Workspace

## Getting Started

\`\`\`bash
# Clone the repository
git clone https://reposphere.dev/${repo.name}.git

# Navigate to project directory
cd ${repo.name}

# Install dependencies
npm install
\`\`\`

## Features
- Clean modular architecture
- Automated RepoSphere Health Score tracking
- Version-controlled commits & collaboration ready

## License
MIT © ${new Date().getFullYear()} ${displayName}`;

    setGeneratedReadme(template);
  };

  const analyzeCodeSnippet = () => {
    const code = codeSnippet.trim();
    if (!code) {
      showNotice("Please paste some code to analyze.");
      return;
    }

    const suggestions = [];
    let score = 95;

    if (code.includes("var ")) {
      suggestions.push(
        "Replace 'var' with 'const' or 'let' for block-scoped safety."
      );
      score -= 12;
    }
    if (code.includes("console.log")) {
      suggestions.push(
        "Remove 'console.log' debug statements before production deployment."
      );
      score -= 8;
    }
    if (code.includes("http://")) {
      suggestions.push(
        "Use environment variables (import.meta.env) instead of hardcoded localhost URLs."
      );
      score -= 10;
    }
    if (!code.includes("try") && !code.includes("catch")) {
      suggestions.push(
        "Add try/catch or .catch() error handling for async network calls."
      );
      score -= 15;
    }
    if (suggestions.length === 0) {
      suggestions.push(
        "Code looks clean, modular, and follows modern best practices."
      );
    }

    const suggestedCommit = code.includes("fetch")
      ? "feat(api): add data fetching handler with validation"
      : code.includes("fix") || code.includes("error")
        ? "fix(core): resolve edge-case handling in logic"
        : "refactor(module): improve code readability and structure";

    setCodeReviewResult({
      qualityScore: Math.max(score, 40),
      suggestions,
      suggestedCommit,
    });
  };

  const loadUser = async () => {
    try {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (error) throw error;

      if (!user) {
        navigate("/login");
        return;
      }

      setCurrentUser(user);
      fetch(`${API_URL}/user-avatar/${encodeURIComponent(user.id)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.avatarUrl) setSavedAvatar(data.avatarUrl);
        })
        .catch(() => {});
      await Promise.all([
        fetchRepositories(user),
        fetchDashboardStats(user, timeframe),
      ]);
    } catch (error) {
      console.error(error);
      showNotice("Unable to load user.");
      setLoading(false);
    }
  };

  const getOwner = (user) => {
    if (!user) return "";
    return user.id;
  };

  const fetchDashboardStats = async (user = currentUser, tf = timeframe) => {
    try {
      if (!user) return;
      const owner = getOwner(user);
      const response = await fetch(
        `${API_URL}/repositories/dashboard-stats?owner=${encodeURIComponent(
          owner
        )}&timeframe=${encodeURIComponent(tf)}`
      );

      if (!response.ok) return;
      const data = await response.json();
      setStats(data);
    } catch (error) {
      console.error("Dashboard stats fetch error:", error);
    }
  };

  const fetchHealthScores = async (repoList, user) => {
    try {
      setHealthLoading(true);

      const {
        data: { session },
        error,
      } = await supabase.auth.getSession();

      if (error) throw error;
      if (!session?.access_token) throw new Error("User session not found.");

      const scores = await Promise.all(
        repoList.map(async (repository) => {
          try {
            const response = await fetch(
              `${API_URL}/health-score/${repository._id}?userId=${encodeURIComponent(user.id)}`,
              {
                headers: {
                  Authorization: `Bearer ${session.access_token}`,
                },
              }
            );

            const data = await response.json();
            if (!response.ok) {
              throw new Error(data.message || "Health score failed");
            }
            return data;
          } catch {
            return {
              repositoryId: repository._id,
              repositoryName: repository.name,
              score: null,
              error: true,
            };
          }
        })
      );

      setHealthScores(scores);
    } catch (error) {
      console.error("Health score loading error:", error);
      setHealthScores([]);
    } finally {
      setHealthLoading(false);
    }
  };

  const fetchRepositories = async (user = currentUser) => {
    try {
      setLoading(true);
      if (!user) return;

      const owner = getOwner(user);
      const [myRes, allRes] = await Promise.all([
        fetch(`${API_URL}/repositories?owner=${encodeURIComponent(owner)}`),
        fetch(`${API_URL}/repositories`).catch(() => null),
      ]);

      const data = await myRes.json();
      if (!myRes.ok) {
        throw new Error(data.message || "Failed to load repositories");
      }

      const repoList = data.repositories || [];
      setRepositories(repoList);

      let acceptedShared = [];
      if (allRes && allRes.ok) {
        const allData = await allRes.json();
        const allRepos = allData.repositories || [];
        const userEmail = (user.email || "").trim().toLowerCase();

        acceptedShared = allRepos.filter(
          (r) =>
            String(r.owner) !== String(owner) &&
            Array.isArray(r.collaborators) &&
            r.collaborators.some((c) => {
              if (typeof c === "string") {
                return (
                  c.trim().toLowerCase() === userEmail ||
                  c.trim().toLowerCase() === owner.toLowerCase()
                );
              }
              return (
                c &&
                c.status === "accepted" &&
                ((c.email || "").trim().toLowerCase() === userEmail ||
                  String(c.userId || "") === String(owner))
              );
            })
        );

        setSharedRepositories(acceptedShared);
      }

      const combinedForHealth = [
        ...repoList,
        ...acceptedShared.filter(
          (s) => !repoList.some((r) => r._id === s._id)
        ),
      ];
      await fetchHealthScores(combinedForHealth, user);
    } catch (error) {
      console.error(error);
      showNotice("Failed to load repositories.");
    } finally {
      setLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditingRepo(null);
    setForm({
      name: "",
      description: "",
      language: "JavaScript",
      visibility: "Private",
    });
    setFormError("");
    setShowModal(true);
  };

  const openEditModal = (repo) => {
    setEditingRepo(repo);
    setForm({
      name: repo.name || "",
      description: repo.description || "",
      language: allowedLanguages.includes(repo.language)
        ? repo.language
        : "JavaScript",
      visibility: allowedVisibility.includes(repo.visibility)
        ? repo.visibility
        : "Private",
    });
    setFormError("");
    setMenuRepository(null);
    setShowModal(true);
  };

  const handleSaveRepository = async (event) => {
    event.preventDefault();
    setFormError("");

    const repositoryName = form.name.trim();

    if (!repositoryName) {
      setFormError("Repository name is required.");
      return;
    }

    if (repositoryName.length < 3 || repositoryName.length > 80) {
      setFormError("Repository name must be between 3 and 80 characters.");
      return;
    }

    if (!/^[a-zA-Z0-9._-]+$/.test(repositoryName)) {
      setFormError(
        "Only letters, numbers, dots, hyphens and underscores are allowed in repository name."
      );
      return;
    }

    if (form.description.length > 300) {
      setFormError("Description cannot exceed 300 characters.");
      return;
    }

    if (!allowedLanguages.includes(form.language)) {
      setFormError("Please select a valid programming language.");
      return;
    }

    if (!allowedVisibility.includes(form.visibility)) {
      setFormError("Please select a valid repository visibility.");
      return;
    }

    if (!currentUser) {
      setFormError("User session not found. Please login again.");
      return;
    }

    try {
      setFormLoading(true);
      const owner = getOwner(currentUser);

      const url = editingRepo
        ? `${API_URL}/repositories/${editingRepo._id}`
        : `${API_URL}/repositories`;

      const response = await fetch(url, {
        method: editingRepo ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: repositoryName,
          description: form.description.trim() || "No description added yet.",
          language: form.language,
          visibility: form.visibility,
          initializeReadme: false,
          owner,
        }),
      });

      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error("Invalid response from server.");
      }

      if (!response.ok) {
        const serverMessage =
          data.message ||
          (editingRepo
            ? "Repository update failed."
            : "Repository creation failed.");
        if (
          serverMessage.toLowerCase().includes("duplicate") ||
          serverMessage.toLowerCase().includes("already exists") ||
          serverMessage.includes("E11000")
        ) {
          throw new Error("Repository with this name already exists.");
        }
        throw new Error(serverMessage);
      }

      setForm({
        name: "",
        description: "",
        language: "JavaScript",
        visibility: "Private",
      });

      setShowModal(false);
      setEditingRepo(null);
      showNotice(
        editingRepo
          ? "Repository updated successfully."
          : "Repository created successfully."
      );

      await Promise.all([
        fetchRepositories(currentUser),
        fetchDashboardStats(currentUser, timeframe),
      ]);
    } catch (error) {
      console.error("Repository save error:", error);
      if (error instanceof TypeError) {
        setFormError(
          "Unable to connect to server. Please check your backend connection."
        );
      } else {
        setFormError(error.message || "Something went wrong.");
      }
    } finally {
      setFormLoading(false);
    }
  };

  const deleteRepository = async (id) => {
    try {
      const response = await fetch(`${API_URL}/repositories/${id}`, {
        method: "DELETE",
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Repository deletion failed.");
      }

      setRepositories((current) =>
        current.filter((repository) => repository._id !== id)
      );
      setHealthScores((current) =>
        current.filter((item) => item.repositoryId !== id)
      );
      setMenuRepository(null);
      showNotice("Repository deleted successfully.");
      await fetchDashboardStats(currentUser, timeframe);
    } catch (error) {
      console.error(error);
      showNotice(error.message);
    }
  };

  const logout = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      navigate("/login");
    } catch (error) {
      console.error(error);
      showNotice("Logout failed.");
    }
  };

  const ownedWithCollabs = repositories.filter(
    (r) => Array.isArray(r.collaborators) && r.collaborators.length > 0
  );

  const sourceRepos =
    activePage === "Shared with me"
      ? sharedRepositories
      : activePage === "Collaborations"
        ? [...ownedWithCollabs, ...sharedRepositories]
        : allWorkspaceRepos;

  const filteredRepositories = sourceRepos.filter((repository) => {
    const name = repository.name || "";
    const description = repository.description || "";

    const matchesSearch =
      name.toLowerCase().includes(search.toLowerCase()) ||
      description.toLowerCase().includes(search.toLowerCase());

    if (activePage === "Dashboard" && repoFilter === "Public") {
      return matchesSearch && repository.visibility === "Public";
    }

    if (activePage === "Starred") {
      return (
        matchesSearch &&
        Array.isArray(repository.stars) &&
        repository.stars.includes(currentUser?.id)
      );
    }

    return matchesSearch;
  });

  const pageTitle = {
    Dashboard: "Recent Repositories",
    "My Repositories": "My Repositories",
    "Shared with me": "Shared Repositories",
    Starred: "Starred Repositories",
    "Project Showcase": "Project Showcase",
    "Health Score": "Repository Health",
    "AI Tools": "RepoSphere AI Developer Studio",
    Collaborations: "Collaborations",
    Settings: "Workspace Settings",
  };

  const validHealthScores = healthScores.filter(
    (item) => typeof item.score === "number"
  );

  const averageHealthScore =
    validHealthScores.length > 0
      ? Math.round(
          validHealthScores.reduce((total, item) => total + item.score, 0) /
            validHealthScores.length
        )
      : 0;

  const healthStatus =
    averageHealthScore >= 80
      ? "Healthy"
      : averageHealthScore >= 50
        ? "Needs Improvement"
        : "At Risk";

  const metrics = [
    {
      tag: "REPO",
      label: "Repositories",
      value: allWorkspaceRepos.length,
      trend:
        sharedRepositories.length > 0
          ? `${sharedRepositories.length} shared with you`
          : stats.metrics.recentReposCount > 0
            ? `+${stats.metrics.recentReposCount} this week`
            : "All active",
      trendType: "positive",
    },
    {
      tag: "TEAM",
      label: "Contributors",
      value: Math.max(
        stats.metrics.collaboratorsCount,
        sharedRepositories.length
      ),
      trend:
        stats.metrics.collaboratorsCount > 0 || sharedRepositories.length > 0
          ? "Active peers"
          : "Invite team",
      trendType:
        stats.metrics.collaboratorsCount > 0 || sharedRepositories.length > 0
          ? "positive"
          : "neutral",
    },
    {
      tag: "GIT",
      label: "Total Commits",
      value: stats.metrics.totalCommits,
      trend:
        stats.metrics.totalCommits > 0 ? "Synced with repo" : "Ready to push",
      trendType: stats.metrics.totalCommits > 0 ? "positive" : "neutral",
    },
    {
      tag: "STAR",
      label: "Showcase & Stars",
      value: stats.metrics.showcasedCount,
      trend: `${stats.metrics.totalStars} total stars`,
      trendType: "accent",
    },
  ];

  const chartPoints = stats.chart?.points || [];
  const maxVal = Math.max(...chartPoints.map((p) => p.value), 1);

  const coords = chartPoints.map((p, index) => {
    const x =
      chartPoints.length > 1 ? (index / (chartPoints.length - 1)) * 800 : 400;
    const y = 135 - (p.value / maxVal) * 105;
    return { x, y, value: p.value, label: p.label };
  });

  const buildSmoothLine = (pts) => {
    if (pts.length === 0) return "M0,135 L800,135";
    if (pts.length === 1) return `M0,${pts[0].y} L800,${pts[0].y}`;

    let path = `M ${pts[0].x},${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const curr = pts[i];
      const next = pts[i + 1];
      const midX = (curr.x + next.x) / 2;
      path += ` C ${midX},${curr.y} ${midX},${next.y} ${next.x},${next.y}`;
    }
    return path;
  };

  const linePath = buildSmoothLine(coords);
  const areaPath = `${linePath} L 800,170 L 0,170 Z`;

  const focusIndex =
    coords.length >= 2 ? coords.length - 2 : Math.max(0, coords.length - 1);
  const focusPoint = coords[focusIndex] || {
    x: 480,
    y: 100,
    value: 0,
    label: "",
  };

  return (
    <div className="rs-app">
      <aside className="rs-sidebar">
        <div className="rs-sidebar-top">
          <button
            className="rs-brand"
            onClick={() => {
              setActivePage("Dashboard");
              setActiveTab("Overview");
            }}
          >
            <img src={logo} alt="RepoSphere" className="rs-brand-logo" />
            <span className="rs-brand-text">
              Repo<span>Sphere</span>
            </span>
          </button>

          <div className="rs-nav-heading">WORKSPACE</div>

          <nav className="rs-navigation">
            {navigation.map((item) => (
              <button
                key={item.name}
                className={`rs-nav-item ${
                  activePage === item.name ? "active" : ""
                }`}
                onClick={() => {
                  if (item.name === "Profile") {
                    navigate("/profile");
                  } else if (item.name === "Project Showcase") {
                    navigate("/showcase");
                  } else {
                    setActivePage(item.name);
                    if (item.name === "Dashboard") setActiveTab("Overview");
                    if (item.name === "My Repositories")
                      setActiveTab("Repositories");
                  }
                }}
              >
                <span className="rs-nav-icon">{item.icon}</span>
                <span style={{ flex: 1 }}>{item.name}</span>
                {item.name === "Shared with me" &&
                  sharedRepositories.length > 0 && (
                    <span
                      style={{
                        background: "#a855f7",
                        color: "#fff",
                        fontSize: "10.5px",
                        fontWeight: 700,
                        padding: "2px 7px",
                        borderRadius: "999px",
                      }}
                    >
                      {sharedRepositories.length}
                    </span>
                  )}
              </button>
            ))}
          </nav>
        </div>

        <div className="rs-sidebar-bottom">
          <button className="rs-logout" onClick={logout}>
            <span>⇥</span> Logout
          </button>
        </div>
      </aside>

      <main className="rs-main">
        <header className="rs-topbar">
          <div className="rs-welcome-header">
            <h1>
              Welcome, <span>{displayName}</span>
            </h1>
            <p>Here's your workspace &amp; repository overview</p>
          </div>

          <div className="rs-topbar-right">
            <span className="rs-secure">
              <span className="rs-status-dot" />
              Secure Workspace
            </span>

            <button
              className="rs-icon-circle"
              aria-label="Notifications"
              onClick={() => {
                if (sharedRepositories.length > 0) {
                  setActivePage("Shared with me");
                } else {
                  showNotice("You are all caught up.");
                }
              }}
            >
              🔔
              <span className="rs-notif-dot" />
            </button>

            <button
              className="rs-icon-circle"
              aria-label="Settings"
              onClick={() => setActivePage("Settings")}
            >
              ⚙
            </button>

            <div
              className="rs-user-pill"
              onClick={() => navigate("/profile")}
              style={{ cursor: "pointer" }}
            >
              <div className="rs-top-avatar">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Profile"
                    className="rs-avatar-image"
                  />
                ) : (
                  userInitial
                )}
              </div>

              <div className="rs-user-meta">
                <strong>{displayName}</strong>
                <span>{currentUser?.email || ""}</span>
              </div>
            </div>
          </div>
        </header>

        <div className="rs-subbar">
          <div className="rs-pill-tabs">
            {["Overview", "Repositories", "AI Tools"].map((tab) => (
              <button
                key={tab}
                className={`rs-pill-tab ${activeTab === tab ? "active" : ""}`}
                onClick={() => {
                  setActiveTab(tab);
                  if (tab === "Repositories") {
                    setActivePage("My Repositories");
                  }
                  if (tab === "Overview") {
                    setActivePage("Dashboard");
                  }
                  if (tab === "AI Tools") {
                    setActivePage("AI Tools");
                  }
                }}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="rs-subbar-actions">
            <div className="rs-search-pill">
              <span className="rs-sparkle">✦</span>
              <input
                type="search"
                placeholder="Search repositories or ask RepoSphere..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>

            <button
              className="rs-glow-button rs-new-repo-btn"
              onClick={openCreateModal}
            >
              ＋ New Repository
            </button>
          </div>
        </div>

        {notice && <div className="rs-toast">{notice}</div>}

        {activePage === "Dashboard" ? (
          <>
            <div className="rs-bento-grid">
              <div className="rs-card rs-watchlist-card">
                <div className="rs-card-header">
                  <h3>Recent Repositories</h3>

                  <div className="rs-filter-pills">
                    {["Active", "Public"].map((filter) => (
                      <span
                        key={filter}
                        className={repoFilter === filter ? "active" : ""}
                        style={{ cursor: "pointer" }}
                        onClick={() => setRepoFilter(filter)}
                      >
                        {filter}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rs-repo-items">
                  {loading ? (
                    <p className="rs-muted-text">Loading repositories...</p>
                  ) : filteredRepositories.length === 0 ? (
                    <div className="rs-mini-empty">
                      <p>
                        {repoFilter === "Public"
                          ? "No public repositories found"
                          : "No repositories found"}
                      </p>
                      <button
                        className="rs-glow-button"
                        onClick={openCreateModal}
                      >
                        ＋ New Repository
                      </button>
                    </div>
                  ) : (
                    filteredRepositories.slice(0, 3).map((repository) => {
                      const isSharedItem =
                        String(repository.owner) !== String(currentUser?.id);
                      return (
                        <div className="rs-watchlist-item" key={repository._id}>
                          <div
                            className="rs-watchlist-left"
                            onClick={() =>
                              navigate(`/repository/${repository._id}`)
                            }
                          >
                            <div
                              className="rs-lang-badge"
                              style={getLanguageBadgeStyle(repository.language)}
                            >
                              {(repository.language || "JS")
                                .slice(0, 2)
                                .toUpperCase()}
                            </div>

                            <div>
                              <strong>
                                {repository.name}{" "}
                                {isSharedItem && (
                                  <span
                                    style={{
                                      fontSize: "10.5px",
                                      padding: "2px 7px",
                                      borderRadius: "999px",
                                      background: "rgba(168,85,247,0.2)",
                                      color: "#d8b4fe",
                                      marginLeft: "6px",
                                    }}
                                  >
                                    Shared
                                  </span>
                                )}
                              </strong>
                              <span>
                                {repository.description} ·{" "}
                                {repository.createdAt
                                  ? new Date(
                                      repository.createdAt
                                    ).toLocaleDateString("en-IN")
                                  : "Recently"}
                              </span>
                            </div>
                          </div>

                          <div className="rs-watchlist-right">
                            <button
                              className="rs-see-all-pill"
                              onClick={() =>
                                navigate(`/repository/${repository._id}/ide`)
                              }
                            >
                              IDE ↗
                            </button>

                            <span className="rs-vis-tag">
                              {repository.visibility || "Public"}
                            </span>

                            <div className="rs-repo-menu-wrap">
                              <button
                                className="rs-repo-menu"
                                aria-label={`Options for ${repository.name}`}
                                onClick={() =>
                                  setMenuRepository(
                                    menuRepository === repository._id
                                      ? null
                                      : repository._id
                                  )
                                }
                              >
                                ⋮
                              </button>

                              {menuRepository === repository._id && (
                                <div className="rs-dropdown">
                                  <button
                                    onClick={() =>
                                      navigate(`/repository/${repository._id}`)
                                    }
                                  >
                                    View repository
                                  </button>

                                  {!isSharedItem && (
                                    <>
                                      <button
                                        onClick={() =>
                                          openEditModal(repository)
                                        }
                                      >
                                        Edit details
                                      </button>

                                      <button
                                        className="rs-delete-action"
                                        onClick={() =>
                                          deleteRepository(repository._id)
                                        }
                                      >
                                        Remove
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}

                  <button className="rs-add-dashed" onClick={openCreateModal}>
                    <span>＋</span> Add another project
                  </button>
                </div>

                <button
                  className="rs-card-footer-btn"
                  onClick={() => {
                    setActivePage("My Repositories");
                    setActiveTab("Repositories");
                  }}
                >
                  View All Repositories →
                </button>
              </div>

              <div className="rs-card rs-metrics-card">
                <div className="rs-card-header">
                  <div className="rs-metrics-title-wrap">
                    <h3>Workspace Metrics</h3>
                    <span className="rs-pill-badge">
                      {healthLoading
                        ? "Calculating..."
                        : allWorkspaceRepos.length === 0
                          ? "No Repos"
                          : validHealthScores.length === 0
                            ? "Unavailable"
                            : `${averageHealthScore}% ${healthStatus}`}
                    </span>
                  </div>

                  <button
                    className="rs-see-all-pill"
                    onClick={() => setActivePage("Health Score")}
                  >
                    Health details ↗
                  </button>
                </div>

                <div className="rs-metrics-grid">
                  {metrics.map((m) => (
                    <div className="rs-metric-box" key={m.label}>
                      <div>
                        <strong>{m.value}</strong>
                        <span className={`rs-metric-sub ${m.trendType}`}>
                          {m.trend}
                        </span>
                      </div>

                      <div className="rs-metric-bottom">
                        <span className="rs-metric-tag">{m.tag}</span>
                        <span className="rs-metric-name">{m.label}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <section className="rs-card rs-chart-card">
              <div className="rs-card-header">
                <div>
                  <h3>Commit &amp; Contribution Activity</h3>
                  <p className="rs-card-sub">
                    {stats.chart.totalRangeActivity} contributions across{" "}
                    {allWorkspaceRepos.length} repositories ({timeframe})
                  </p>
                </div>

                <div className="rs-time-pills">
                  {["1D", "1W", "1M", "6M", "1Y"].map((tf) => (
                    <button
                      key={tf}
                      className={timeframe === tf ? "active" : ""}
                      onClick={() => setTimeframe(tf)}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rs-svg-chart-wrap">
                <svg
                  viewBox="0 0 800 170"
                  className="rs-svg-chart"
                  preserveAspectRatio="none"
                >
                  <defs>
                    <linearGradient
                      id="heliosPurpleGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#a855f7"
                        stopOpacity="0.35"
                      />
                      <stop
                        offset="100%"
                        stopColor="#a855f7"
                        stopOpacity="0.0"
                      />
                    </linearGradient>
                  </defs>

                  <path d={areaPath} fill="url(#heliosPurpleGrad)" />

                  <path
                    d={linePath}
                    fill="none"
                    stroke="#c084fc"
                    strokeWidth="2.5"
                  />

                  <line
                    x1={focusPoint.x}
                    y1={focusPoint.y}
                    x2={focusPoint.x}
                    y2="170"
                    stroke="#a855f7"
                    strokeDasharray="4 4"
                    strokeOpacity="0.5"
                  />

                  {coords.map((pt, i) => (
                    <circle
                      key={i}
                      cx={pt.x}
                      cy={pt.y}
                      r={i === focusIndex ? "5.5" : "3"}
                      fill={i === focusIndex ? "#f3e8ff" : "#a855f7"}
                      stroke="#a855f7"
                      strokeWidth={i === focusIndex ? "3" : "1.5"}
                    />
                  ))}
                </svg>

                <div
                  className="rs-chart-tooltip"
                  style={{
                    left: `${Math.min(
                      Math.max((focusPoint.x / 800) * 100, 15),
                      85
                    )}%`,
                  }}
                >
                  <span>
                    {focusPoint.label} · {stats.chart.latestDate}
                  </span>
                  <div>
                    <strong>
                      {focusPoint.value}{" "}
                      {focusPoint.value === 1 ? "Activity" : "Activities"}
                    </strong>
                    <em>
                      {stats.chart.growthPercent >= 0
                        ? `+${stats.chart.growthPercent}%`
                        : `${stats.chart.growthPercent}%`}
                    </em>
                  </div>
                </div>
              </div>

              <div className="rs-chart-axis">
                {chartPoints.map((pt, idx) => (
                  <span key={idx}>{pt.label}</span>
                ))}
              </div>
            </section>
          </>
        ) : (
          <section className="rs-card rs-subpage-panel">
            <div className="rs-card-header">
              <div>
                <h2>{pageTitle[activePage] || activePage}</h2>
                <p className="rs-card-sub">
                  {activePage === "AI Tools"
                    ? "Generate documentation, review code quality, and optimize repository health."
                    : "Explore and manage your repositories in one place."}
                </p>
              </div>

              <button className="rs-glow-button" onClick={openCreateModal}>
                ＋ Create Repository
              </button>
            </div>

            {activePage === "AI Tools" ? (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "18px",
                }}
              >
                <div className="rs-bento-grid">
                  <div
                    className="rs-card"
                    style={{
                      background: "#131119",
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                    }}
                  >
                    <div className="rs-card-header" style={{ marginBottom: 0 }}>
                      <div>
                        <h3>✦ AI README.md Generator</h3>
                        <p className="rs-card-sub">
                          Auto-create structured documentation for your project
                        </p>
                      </div>
                      <button
                        className="rs-see-all-pill"
                        onClick={() => {
                          if (!generatedReadme) return;
                          navigator.clipboard.writeText(generatedReadme);
                          showNotice("README.md copied to clipboard!");
                        }}
                      >
                        Copy Markdown
                      </button>
                    </div>

                    <label className="rs-form-label">
                      Select Repository
                      <select
                        value={selectedAiRepoId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setSelectedAiRepoId(id);
                          const found = allWorkspaceRepos.find(
                            (r) => r._id === id
                          );
                          buildReadmeForRepo(found);
                        }}
                      >
                        {allWorkspaceRepos.length === 0 ? (
                          <option value="">No repositories available</option>
                        ) : (
                          allWorkspaceRepos.map((repo) => (
                            <option key={repo._id} value={repo._id}>
                              {repo.name} ({repo.language || "JS"})
                            </option>
                          ))
                        )}
                      </select>
                    </label>

                    <textarea
                      rows={11}
                      value={generatedReadme}
                      onChange={(e) => setGeneratedReadme(e.target.value)}
                      style={{
                        background: "#08070b",
                        border: "1px solid rgba(255,255,255,0.08)",
                        borderRadius: "14px",
                        padding: "12px",
                        color: "#e9d5ff",
                        fontFamily: "monospace",
                        fontSize: "12px",
                        lineHeight: "1.5",
                        outline: "none",
                      }}
                    />
                  </div>

                  <div
                    className="rs-card"
                    style={{
                      background: "#131119",
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                    }}
                  >
                    <div className="rs-card-header" style={{ marginBottom: 0 }}>
                      <div>
                        <h3>✦ AI Code &amp; Commit Reviewer</h3>
                        <p className="rs-card-sub">
                          Detect bugs, security issues &amp; generate commit
                          message
                        </p>
                      </div>
                      <button
                        className="rs-glow-button"
                        style={{
                          width: "auto",
                          padding: "7px 14px",
                          fontSize: "12px",
                        }}
                        onClick={analyzeCodeSnippet}
                      >
                        Analyze Code
                      </button>
                    </div>

                    <textarea
                      rows={6}
                      placeholder="Paste your JavaScript, Python, or React snippet here..."
                      value={codeSnippet}
                      onChange={(e) => setCodeSnippet(e.target.value)}
                      style={{
                        background: "#08070b",
                        border: "1px solid rgba(255,255,255,0.08)",
                        borderRadius: "14px",
                        padding: "12px",
                        color: "#f4f4f6",
                        fontFamily: "monospace",
                        fontSize: "12px",
                        outline: "none",
                      }}
                    />

                    {codeReviewResult ? (
                      <div
                        style={{
                          background: "#08070b",
                          border: "1px solid rgba(192,132,252,0.25)",
                          borderRadius: "14px",
                          padding: "12px",
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <strong
                            style={{ fontSize: "13px", color: "#d8b4fe" }}
                          >
                            AI Review Summary
                          </strong>
                          <span className="rs-pill-badge">
                            Score: {codeReviewResult.qualityScore}/100
                          </span>
                        </div>

                        <ul
                          style={{
                            paddingLeft: "18px",
                            fontSize: "12px",
                            color: "#cfc8dc",
                            display: "flex",
                            flexDirection: "column",
                            gap: "4px",
                          }}
                        >
                          {codeReviewResult.suggestions.map((s, idx) => (
                            <li key={idx}>{s}</li>
                          ))}
                        </ul>

                        <div
                          style={{
                            marginTop: "4px",
                            paddingTop: "8px",
                            borderTop: "1px solid rgba(255,255,255,0.06)",
                            fontSize: "11.5px",
                          }}
                        >
                          <span style={{ color: "#8e8a9e" }}>
                            Suggested Commit:{" "}
                          </span>
                          <code style={{ color: "#34d399" }}>
                            {codeReviewResult.suggestedCommit}
                          </code>
                        </div>
                      </div>
                    ) : (
                      <div
                        style={{
                          fontSize: "12px",
                          color: "#8e8a9e",
                          padding: "10px",
                          background: "#08070b",
                          borderRadius: "12px",
                        }}
                      >
                        Click <strong>Analyze Code</strong> to run automated
                        static checks and generate a conventional Git commit
                        message.
                      </div>
                    )}
                  </div>
                </div>

                <div className="rs-card" style={{ background: "#131119" }}>
                  <div className="rs-card-header">
                    <div>
                      <h3>✦ AI Workspace Health Advisor</h3>
                      <p className="rs-card-sub">
                        Actionable recommendations to improve your{" "}
                        {averageHealthScore}% workspace score
                      </p>
                    </div>
                    <button
                      className="rs-see-all-pill"
                      onClick={() => setActivePage("Health Score")}
                    >
                      View Full Report ↗
                    </button>
                  </div>

                  <div className="rs-repo-items">
                    {allWorkspaceRepos.length === 0 ? (
                      <p className="rs-muted-text">
                        Create a repository to get AI recommendations.
                      </p>
                    ) : (
                      allWorkspaceRepos.map((repo) => {
                        const missingDesc =
                          !repo.description ||
                          repo.description === "No description added yet.";
                        const isPrivate = repo.visibility === "Private";
                        return (
                          <div
                            className="rs-watchlist-item"
                            key={repo._id}
                            style={{ background: "#08070b" }}
                          >
                            <div className="rs-watchlist-left">
                              <div
                                className="rs-lang-badge"
                                style={getLanguageBadgeStyle(repo.language)}
                              >
                                {(repo.language || "JS")
                                  .slice(0, 2)
                                  .toUpperCase()}
                              </div>
                              <div>
                                <strong>{repo.name}</strong>
                                <span>
                                  {missingDesc
                                    ? "Suggestion: Add a project description (+15% health boost)"
                                    : !repo.isShowcased && !isPrivate
                                      ? "Suggestion: Feature this public project in Showcase"
                                      : "Suggestion: Initialize README.md & push initial commits"}
                                </span>
                              </div>
                            </div>

                            <button
                              className="rs-see-all-pill"
                              onClick={() => {
                                setSelectedAiRepoId(repo._id);
                                buildReadmeForRepo(repo);
                                showNotice(`Generated README for ${repo.name}`);
                              }}
                            >
                              Generate README
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            ) : activePage === "Health Score" ? (
              <div className="rs-empty-state">
                <div className="rs-health-circle">
                  <strong>
                    {healthLoading
                      ? "..."
                      : allWorkspaceRepos.length === 0
                        ? "0%"
                        : validHealthScores.length === 0
                          ? "--"
                          : `${averageHealthScore}%`}
                  </strong>
                  <span>/ 100</span>
                </div>

                <h3>Repository Health Score</h3>

                <p>
                  Your workspace health is calculated based on README,
                  descriptions, activity, stars, and profile completion.
                </p>

                <div className="rs-repo-items" style={{ width: "100%" }}>
                  {healthLoading ? (
                    <p className="rs-muted-text">
                      Calculating repository scores...
                    </p>
                  ) : healthScores.length === 0 ? (
                    <p className="rs-muted-text">
                      No repository health data available.
                    </p>
                  ) : (
                    healthScores.map((item) => (
                      <div
                        className="rs-watchlist-item"
                        key={item.repositoryId}
                      >
                        <div
                          className="rs-watchlist-left"
                          onClick={() =>
                            navigate(`/repository/${item.repositoryId}`)
                          }
                        >
                          <div className="rs-lang-badge">HS</div>

                          <div>
                            <strong>{item.repositoryName}</strong>
                            <span>
                              {item.error
                                ? "Score unavailable"
                                : "Repository Health"}
                            </span>
                          </div>
                        </div>

                        <div className="rs-watchlist-right">
                          <strong>
                            {item.score === null ? "--" : `${item.score}/100`}
                          </strong>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : activePage === "Settings" ? (
              <div className="rs-settings-content">
                <div className="rs-settings-avatar">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt="Profile"
                      className="rs-avatar-image"
                    />
                  ) : (
                    userInitial
                  )}
                </div>

                <h3>Workspace Profile</h3>

                <label className="rs-form-label">
                  Display name
                  <input value={displayName} readOnly />
                </label>

                <label className="rs-form-label">
                  Email address
                  <input value={currentUser?.email || ""} readOnly />
                </label>
              </div>
            ) : (
              <div className="rs-repo-items">
                {loading ? (
                  <p className="rs-muted-text">Loading repositories...</p>
                ) : filteredRepositories.length === 0 ? (
                  <div className="rs-empty-state">
                    <h3>
                      {activePage === "Starred"
                        ? "No starred repositories"
                        : activePage === "Shared with me"
                          ? "No shared repositories yet"
                          : activePage === "Collaborations"
                            ? "No active collaborations"
                            : "No repositories found"}
                    </h3>
                    <p>
                      {activePage === "Starred"
                        ? "Repositories you star will appear here."
                        : "Create a repository or try another search."}
                    </p>
                    <button
                      className="rs-glow-button"
                      onClick={openCreateModal}
                    >
                      ＋ New Repository
                    </button>
                  </div>
                ) : (
                  filteredRepositories.map((repository) => {
                    const isSharedItem =
                      String(repository.owner) !== String(currentUser?.id);
                    return (
                      <div className="rs-watchlist-item" key={repository._id}>
                        <div
                          className="rs-watchlist-left"
                          onClick={() =>
                            navigate(`/repository/${repository._id}`)
                          }
                        >
                          <div
                            className="rs-lang-badge"
                            style={getLanguageBadgeStyle(repository.language)}
                          >
                            {(repository.language || "JS")
                              .slice(0, 2)
                              .toUpperCase()}
                          </div>

                          <div>
                            <strong>
                              {repository.name}{" "}
                              {isSharedItem && (
                                <span
                                  style={{
                                    fontSize: "10.5px",
                                    padding: "2px 7px",
                                    borderRadius: "999px",
                                    background: "rgba(168,85,247,0.2)",
                                    color: "#d8b4fe",
                                    marginLeft: "6px",
                                  }}
                                >
                                  Shared
                                </span>
                              )}
                            </strong>
                            <span>
                              {repository.description} ·{" "}
                              {repository.language || "Other"} ·{" "}
                              {repository.createdAt
                                ? new Date(
                                    repository.createdAt
                                  ).toLocaleDateString("en-IN")
                                : "Recently"}
                            </span>
                          </div>
                        </div>

                        <div className="rs-watchlist-right">
                          <button
                            className="rs-see-all-pill"
                            onClick={() =>
                              navigate(`/repository/${repository._id}/ide`)
                            }
                          >
                            IDE ↗
                          </button>

                          <span className="rs-vis-tag">
                            {repository.visibility || "Public"}
                          </span>

                          <div className="rs-repo-menu-wrap">
                            <button
                              className="rs-repo-menu"
                              onClick={() =>
                                setMenuRepository(
                                  menuRepository === repository._id
                                    ? null
                                    : repository._id
                                )
                              }
                            >
                              ⋮
                            </button>

                            {menuRepository === repository._id && (
                              <div className="rs-dropdown">
                                <button
                                  onClick={() =>
                                    navigate(`/repository/${repository._id}`)
                                  }
                                >
                                  View repository
                                </button>

                                {!isSharedItem && (
                                  <>
                                    <button
                                      onClick={() => openEditModal(repository)}
                                    >
                                      Edit details
                                    </button>

                                    <button
                                      className="rs-delete-action"
                                      onClick={() =>
                                        deleteRepository(repository._id)
                                      }
                                    >
                                      Remove
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </section>
        )}

        <footer className="rs-footer">
          <span>© 2026 RepoSphere</span>
          <span>
            Built for developers <b>♥</b>
          </span>
        </footer>
      </main>

      {showModal && (
        <div
          className="rs-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowModal(false);
              setEditingRepo(null);
            }
          }}
        >
          <form className="rs-modal" onSubmit={handleSaveRepository}>
            <div className="rs-modal-heading">
              <div>
                <div className="rs-eyebrow">
                  {editingRepo ? "UPDATE PROJECT" : "NEW PROJECT"}
                </div>
                <h2>
                  {editingRepo ? "Edit Repository" : "Create Repository"}
                </h2>
                <p>
                  {editingRepo
                    ? "Update repository metadata and visibility."
                    : "Set up a home for your project and code."}
                </p>
              </div>

              <button
                type="button"
                className="rs-modal-close"
                onClick={() => {
                  setShowModal(false);
                  setEditingRepo(null);
                }}
              >
                ×
              </button>
            </div>

            {formError && <div className="rs-form-error">{formError}</div>}

            <label className="rs-form-label">
              Repository name
              <input
                autoFocus
                required
                minLength={3}
                maxLength={80}
                placeholder="e.g. my-awesome-project"
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
              />
            </label>

            <label className="rs-form-label">
              Description
              <textarea
                rows={3}
                maxLength={300}
                placeholder="What are you building?"
                value={form.description}
                onChange={(event) =>
                  setForm({ ...form, description: event.target.value })
                }
              />
            </label>

            <label className="rs-form-label">
              Primary language
              <select
                value={form.language}
                onChange={(event) =>
                  setForm({ ...form, language: event.target.value })
                }
              >
                <option>JavaScript</option>
                <option>TypeScript</option>
                <option>React</option>
                <option>Node.js</option>
                <option>Python</option>
                <option>Java</option>
                <option>PHP</option>
                <option>Kotlin</option>
                <option>HTML/CSS</option>
                <option>Other</option>
              </select>
            </label>

            <div className="rs-form-label">
              Visibility
              <div className="rs-visibility-options">
                {["Private", "Public"].map((visibility) => (
                  <button
                    type="button"
                    key={visibility}
                    className={`rs-visibility-option ${
                      form.visibility === visibility ? "selected" : ""
                    }`}
                    onClick={() => setForm({ ...form, visibility })}
                  >
                    <span>{visibility === "Private" ? "♙" : "◎"}</span>

                    <span>
                      <strong>{visibility}</strong>
                      <small>
                        {visibility === "Private"
                          ? "Only you can access"
                          : "Visible to everyone"}
                      </small>
                    </span>

                    <span className="rs-radio-mark">
                      {form.visibility === visibility ? "●" : "○"}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rs-modal-actions">
              <button
                type="button"
                className="rs-cancel-button"
                onClick={() => {
                  setShowModal(false);
                  setEditingRepo(null);
                }}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="rs-glow-button"
                disabled={formLoading}
              >
                {formLoading
                  ? "Saving..."
                  : editingRepo
                    ? "Save Changes →"
                    : "Create Repository →"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default Dashboard;
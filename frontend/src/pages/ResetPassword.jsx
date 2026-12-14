import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabase";
import logo from "../assets/Logo.png";
import "./Showcase.css";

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

export default function Showcase() {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [projects, setProjects] = useState([]);
  const [myRepositories, setMyRepositories] = useState([]);
  const [search, setSearch] = useState("");
  const [languageFilter, setLanguageFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [selectedProject, setSelectedProject] = useState(null);

  useEffect(() => {
    fetchShowcaseData();
  }, []);

  const fetchShowcaseData = async () => {
    try {
      setLoading(true);
      setError("");

      const {
        data: { user: loggedInUser },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw new Error(authError.message);

      if (!loggedInUser) {
        navigate("/login");
        return;
      }

      setUser(loggedInUser);

      const [showcaseResponse, repositoryResponse] = await Promise.all([
        fetch(`${API_URL}/showcase`),
        fetch(`${API_URL}?owner=${encodeURIComponent(loggedInUser.id)}`),
      ]);

      const showcaseData = await showcaseResponse.json();
      const repositoryData = await repositoryResponse.json();

      if (!showcaseResponse.ok) {
        throw new Error(
          showcaseData.message || "Failed to load Showcase projects"
        );
      }

      if (!repositoryResponse.ok) {
        throw new Error(
          repositoryData.message || "Failed to load repositories"
        );
      }

      setProjects(showcaseData.repositories || []);
      setMyRepositories(repositoryData.repositories || []);
    } catch (err) {
      setError(err.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const addToShowcase = async (repositoryId) => {
    try {
      setSavingId(repositoryId);
      setError("");
      setSuccess("");

      const response = await fetch(`${API_URL}/${repositoryId}/showcase`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Failed to add project");
      }

      setSuccess("Project added to Showcase successfully!");
      await fetchShowcaseData();
    } catch (err) {
      setError(err.message || "Failed to add project");
    } finally {
      setSavingId("");
    }
  };

  const removeFromShowcase = async (repositoryId) => {
    const confirmRemove = window.confirm(
      "Are you sure you want to remove this project from Showcase?"
    );
    if (!confirmRemove) return;

    try {
      setSavingId(repositoryId);
      setError("");
      setSuccess("");

      const response = await fetch(`${API_URL}/${repositoryId}/showcase`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Failed to remove project");
      }

      setSelectedProject(null);
      setSuccess("Project removed from Showcase successfully!");
      await fetchShowcaseData();
    } catch (err) {
      setError(err.message || "Failed to remove project");
    } finally {
      setSavingId("");
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
    navigate("/login");
  };

  const availableLanguages = [
    "All",
    ...Array.from(
      new Set(projects.map((p) => p.language).filter(Boolean))
    ),
  ];

  const filteredProjects = projects.filter((project) => {
    const searchText = search.toLowerCase();
    const matchesSearch =
      project.name?.toLowerCase().includes(searchText) ||
      project.description?.toLowerCase().includes(searchText) ||
      project.language?.toLowerCase().includes(searchText) ||
      project.owner?.toLowerCase().includes(searchText);

    const matchesLang =
      languageFilter === "All" || project.language === languageFilter;

    return matchesSearch && matchesLang;
  });

  const availableRepositories = myRepositories.filter(
    (repository) =>
      repository.visibility === "Public" && !repository.isShowcased
  );

  const isMyProject = (project) => project.owner === user?.id;

  const displayName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    "Nishit Patel";
  const avatarUrl = user?.user_metadata?.avatar_url || "";
  const userInitial = displayName.charAt(0).toUpperCase();

  return (
    <div className="sc-shell">
      <aside className="sc-sidebar">
        <div className="sc-sidebar-top">
          <button
            className="sc-brand"
            onClick={() => navigate("/dashboard")}
          >
            <img src={logo} alt="RepoSphere" className="sc-brand-logo" />
            <span className="sc-brand-text">
              Repo<span>Sphere</span>
            </span>
          </button>

          <div className="sc-nav-heading">WORKSPACE</div>

          <nav className="sc-navigation">
            {navigation.map((item) => (
              <button
                key={item.name}
                className={`sc-nav-item ${
                  item.name === "Project Showcase" ? "active" : ""
                }`}
                onClick={() => navigate(item.path)}
              >
                <span className="sc-nav-icon">{item.icon}</span>
                <span>{item.name}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="sc-sidebar-bottom">
          <button className="sc-logout" onClick={logout}>
            <span>⇥</span> Logout
          </button>
        </div>
      </aside>

      <div className="showcase-page">
        <header className="sc-topbar">
          <div className="sc-breadcrumb">
            <span onClick={() => navigate("/dashboard")}>Workspace</span>
            <span>/</span>
            <strong>Project Showcase</strong>
          </div>

          <div className="sc-top-actions">
            <div className="sc-secure-badge">
              <span className="sc-pulse-dot"></span>
              Secure Workspace
            </div>

            <div
              className="sc-user-pill"
              onClick={() => navigate("/profile")}
              style={{ cursor: "pointer" }}
            >
              <div className="sc-avatar">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Profile"
                    className="sc-avatar-img"
                  />
                ) : (
                  userInitial
                )}
              </div>
              <div className="sc-user-meta">
                <strong>{displayName}</strong>
                <span>{user?.email || ""}</span>
              </div>
            </div>
          </div>
        </header>

        {/* Showcase Hero Header */}
        <div className="showcase-header">
          <div>
            <button
              className="showcase-back-btn"
              onClick={() => navigate("/dashboard")}
            >
              ← Back to Dashboard
            </button>

            <h1>Student Project Showcase</h1>

            <p>
              Discover public projects built by developers and feature your own
              best work on RepoSphere.
            </p>
          </div>

          <div className="showcase-header-icon">▦</div>
        </div>

        {error && (
          <div className="showcase-message showcase-error">
            <span>{error}</span>
            <button onClick={() => setError("")}>×</button>
          </div>
        )}

        {success && (
          <div className="showcase-message showcase-success">
            <span>{success}</span>
            <button onClick={() => setSuccess("")}>×</button>
          </div>
        )}

        {/* Publish Your Project Section */}
        <section className="showcase-add-section">
          <div className="showcase-section-heading">
            <div>
              <h2>Publish Your Project</h2>
              <p>
                Select one of your public repositories to feature it in the
                community Showcase.
              </p>
            </div>

            <span className="showcase-count">
              {availableRepositories.length} Available
            </span>
          </div>

          {loading ? (
            <p className="showcase-muted">Loading your repositories...</p>
          ) : availableRepositories.length === 0 ? (
            <div className="showcase-no-available">
              <span>📁</span>
              <p>No public repositories available to showcase.</p>
              <small>
                Make a repository Public or remove an existing one from Showcase
                first.
              </small>
            </div>
          ) : (
            <div className="showcase-publish-list">
              {availableRepositories.map((repository) => (
                <div className="showcase-publish-item" key={repository._id}>
                  <div className="showcase-publish-info">
                    <h3>{repository.name}</h3>
                    <p>
                      {repository.description || "No description added yet."}
                    </p>
                    <span>
                      {repository.language || "Other"} · Public
                    </span>
                  </div>

                  <button
                    className="showcase-add-btn"
                    onClick={() => addToShowcase(repository._id)}
                    disabled={savingId === repository._id}
                  >
                    {savingId === repository._id
                      ? "Adding..."
                      : "＋ Add to Showcase"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Public Projects Gallery */}
        <section className="showcase-projects-section">
          <div className="showcase-section-heading">
            <div>
              <h2>Explore Featured Projects</h2>
              <p>Public projects showcased by the RepoSphere community.</p>
            </div>

            <span className="showcase-count">{projects.length} Projects</span>
          </div>

          {/* Search & Language Filter Bar */}
          <div className="showcase-filter-row">
            <div className="showcase-search">
              <span>⌕</span>
              <input
                type="text"
                placeholder="Search projects by name, language or description..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="showcase-lang-pills">
              {availableLanguages.map((lang) => (
                <button
                  key={lang}
                  className={languageFilter === lang ? "active" : ""}
                  onClick={() => setLanguageFilter(lang)}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="showcase-loading">
              Loading Showcase projects...
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="showcase-empty">
              <div className="showcase-empty-icon">▦</div>
              <h3>
                {search || languageFilter !== "All"
                  ? "No matching projects found"
                  : "No Projects in Showcase Yet"}
              </h3>
              <p>
                {search || languageFilter !== "All"
                  ? "Try clearing your search or selecting All languages."
                  : "Be the first to feature your project in the Showcase!"}
              </p>
            </div>
          ) : (
            <div className="showcase-project-grid">
              {filteredProjects.map((project) => (
                <div className="showcase-project-card" key={project._id}>
                  <div className="showcase-card-top">
                    <div className="showcase-project-icon">{"</>"}</div>
                    <span className="showcase-public-label">Public</span>
                  </div>

                  <h3
                    className="showcase-card-title-link"
                    onClick={() => navigate(`/repository/${project._id}`)}
                  >
                    {project.name}
                  </h3>

                  <p className="showcase-project-description">
                    {project.description || "No description added yet."}
                  </p>

                  <div className="showcase-project-meta">
                    <span>
                      <span className="showcase-meta-dot"></span>
                      {project.language || "Other"}
                    </span>

                    <span>★ {project.stars?.length || 0} Stars</span>
                    <span>⑂ {project.forks?.length || 0} Forks</span>
                  </div>

                  <div className="showcase-owner">
                    <span className="showcase-owner-avatar">
                      {isMyProject(project)
                        ? userInitial
                        : project.owner?.charAt(0).toUpperCase() || "D"}
                    </span>

                    <span>
                      {isMyProject(project)
                        ? `${displayName} (You)`
                        : `Developer ${project.owner?.slice(0, 8) || ""}`}
                    </span>
                  </div>

                  <div className="showcase-card-actions">
                    <button
                      className="showcase-details-btn"
                      onClick={() => setSelectedProject(project)}
                    >
                      Details
                    </button>

                    <button
                      className="showcase-open-btn"
                      onClick={() => navigate(`/repository/${project._id}`)}
                    >
                      Open Repo ↗
                    </button>

                    {isMyProject(project) && (
                      <button
                        className="showcase-remove-btn"
                        onClick={() => removeFromShowcase(project._id)}
                        disabled={savingId === project._id}
                      >
                        {savingId === project._id ? "..." : "Remove"}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Project Details Modal */}
        {selectedProject && (
          <div
            className="showcase-modal-overlay"
            onClick={() => setSelectedProject(null)}
          >
            <div
              className="showcase-details-modal"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                className="showcase-modal-close"
                onClick={() => setSelectedProject(null)}
              >
                ×
              </button>

              <div className="showcase-project-icon showcase-modal-icon">
                {"</>"}
              </div>

              <h2>{selectedProject.name}</h2>

              <p className="showcase-modal-description">
                {selectedProject.description || "No description added yet."}
              </p>

              <div className="showcase-modal-info">
                <div>
                  <span>Language</span>
                  <strong>{selectedProject.language || "Other"}</strong>
                </div>

                <div>
                  <span>Visibility</span>
                  <strong>{selectedProject.visibility}</strong>
                </div>

                <div>
                  <span>Stars</span>
                  <strong>{selectedProject.stars?.length || 0}</strong>
                </div>

                <div>
                  <span>Forks</span>
                  <strong>{selectedProject.forks?.length || 0}</strong>
                </div>

                <div>
                  <span>Owner</span>
                  <strong>
                    {isMyProject(selectedProject)
                      ? displayName
                      : selectedProject.owner}
                  </strong>
                </div>

                <div>
                  <span>Showcased On</span>
                  <strong>
                    {selectedProject.showcasedAt
                      ? new Date(
                          selectedProject.showcasedAt
                        ).toLocaleDateString("en-IN")
                      : "Recently"}
                  </strong>
                </div>
              </div>

              <div className="showcase-modal-footer-btns">
                <button
                  className="showcase-add-btn"
                  style={{ flex: 1 }}
                  onClick={() =>
                    navigate(`/repository/${selectedProject._id}`)
                  }
                >
                  Open Repository ↗
                </button>

                <button
                  className="showcase-details-btn"
                  style={{ flex: 1 }}
                  onClick={() =>
                    navigate(`/repository/${selectedProject._id}/ide`)
                  }
                >
                  Launch Web IDE ↗
                </button>
              </div>

              {isMyProject(selectedProject) && (
                <button
                  className="showcase-modal-remove"
                  onClick={() => removeFromShowcase(selectedProject._id)}
                  disabled={savingId === selectedProject._id}
                >
                  {savingId === selectedProject._id
                    ? "Removing..."
                    : "Remove from Showcase"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
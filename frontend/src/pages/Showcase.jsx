
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabase";
import "./Showcase.css";

const API_URL = "https://reposphere-backend.onrender.com](https://reposphere-backend.onrender.com/api/repositories";

export default function Showcase() {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [projects, setProjects] = useState([]);
  const [myRepositories, setMyRepositories] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [selectedProject, setSelectedProject] = useState(null);

  // Fetch Current User and Showcase Projects
  useEffect(() => {
    fetchShowcaseData();
  }, []);

  // Fetch Showcase and User Repositories
  const fetchShowcaseData = async () => {
    try {
      setLoading(true);
      setError("");

      const {
        data: { user: loggedInUser },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) {
        throw new Error(authError.message);
      }

      if (!loggedInUser) {
        navigate("/login");
        return;
      }

      setUser(loggedInUser);

      const [showcaseResponse, repositoryResponse] =
        await Promise.all([
          fetch(`${API_URL}/showcase`),
          fetch(
            `${API_URL}?owner=${encodeURIComponent(loggedInUser.id)}`
          ),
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

  // Add Repository to Showcase
  const addToShowcase = async (repositoryId) => {
    try {
      setSavingId(repositoryId);
      setError("");
      setSuccess("");

      const response = await fetch(
        `${API_URL}/${repositoryId}/showcase`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            userId: user.id,
          }),
        }
      );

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

  // Remove Repository from Showcase
  const removeFromShowcase = async (repositoryId) => {
    const confirmRemove = window.confirm(
      "Are you sure you want to remove this project from Showcase?"
    );

    if (!confirmRemove) return;

    try {
      setSavingId(repositoryId);
      setError("");
      setSuccess("");

      const response = await fetch(
        `${API_URL}/${repositoryId}/showcase`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            userId: user.id,
          }),
        }
      );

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

  // Filter Projects Based on Search
  const filteredProjects = projects.filter((project) => {
    const searchText = search.toLowerCase();

    return (
      project.name?.toLowerCase().includes(searchText) ||
      project.description?.toLowerCase().includes(searchText) ||
      project.language?.toLowerCase().includes(searchText) ||
      project.owner?.toLowerCase().includes(searchText)
    );
  });

  // Get Current User's Public Repositories Not Yet Showcased
  const availableRepositories = myRepositories.filter(
    (repository) =>
      repository.visibility === "Public" &&
      !repository.isShowcased
  );

  // Check Whether Repository Belongs to Current User
  const isMyProject = (project) => {
    return project.owner === user?.id;
  };

  return (
    <div className="showcase-page">
      {/* Showcase Header */}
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
            Discover projects created by developers and showcase your
            own best work.
          </p>
        </div>

        <div className="showcase-header-icon">▦</div>
      </div>

      {/* Showcase Messages */}
      {error && (
        <div className="showcase-message showcase-error">
          {error}
          <button onClick={() => setError("")}>×</button>
        </div>
      )}

      {success && (
        <div className="showcase-message showcase-success">
          {success}
          <button onClick={() => setSuccess("")}>×</button>
        </div>
      )}

      {/* Add Project Section */}
      <section className="showcase-add-section">
        <div className="showcase-section-heading">
          <div>
            <h2>Publish Your Project</h2>
            <p>
              Select one of your public repositories to feature it
              in the Showcase.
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
              Create a public repository or remove an existing one
              from Showcase first.
            </small>
          </div>
        ) : (
          <div className="showcase-publish-list">
            {availableRepositories.map((repository) => (
              <div
                className="showcase-publish-item"
                key={repository._id}
              >
                <div className="showcase-publish-info">
                  <h3>{repository.name}</h3>
                  <p>
                    {repository.description ||
                      "No description added yet."}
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
                    : "+ Add to Showcase"}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Public Projects Section */}
      <section className="showcase-projects-section">
        <div className="showcase-section-heading">
          <div>
            <h2>Explore Projects</h2>
            <p>
              Public projects featured by the RepoSphere community.
            </p>
          </div>

          <span className="showcase-count">
            {projects.length} Projects
          </span>
        </div>

        {/* Search Projects */}
        <div className="showcase-search">
          <span>⌕</span>
          <input
            type="text"
            placeholder="Search projects by name, language or description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {loading ? (
          <div className="showcase-loading">
            Loading Showcase projects...
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="showcase-empty">
            <div className="showcase-empty-icon">▦</div>
            <h3>
              {search
                ? "No matching projects found"
                : "No Projects in Showcase Yet"}
            </h3>
            <p>
              {search
                ? "Try searching with a different keyword."
                : "Be the first to feature your project in the Showcase!"}
            </p>
          </div>
        ) : (
          <div className="showcase-project-grid">
            {filteredProjects.map((project) => (
              <div
                className="showcase-project-card"
                key={project._id}
              >
                <div className="showcase-card-top">
                  <div className="showcase-project-icon">{"</>"}</div>

                  <span className="showcase-public-label">
                    Public
                  </span>
                </div>

                <h3>{project.name}</h3>

                <p className="showcase-project-description">
                  {project.description ||
                    "No description added yet."}
                </p>

                <div className="showcase-project-meta">
                  <span>
                    <span className="showcase-meta-dot"></span>
                    {project.language || "Other"}
                  </span>

                  <span>☆ {project.stars?.length || 0} Stars</span>
                  <span>⑂ {project.forks?.length || 0} Forks</span>
                </div>

                <div className="showcase-owner">
                  <span className="showcase-owner-avatar">
                    {project.owner?.charAt(0).toUpperCase() || "U"}
                  </span>

                  <span>
                    {isMyProject(project)
                      ? "Your Project"
                      : `Developer ${project.owner?.slice(0, 8) || ""}`}
                  </span>
                </div>

                <div className="showcase-card-actions">
                  <button
                    className="showcase-details-btn"
                    onClick={() => setSelectedProject(project)}
                  >
                    View Details
                  </button>

                  {isMyProject(project) && (
                    <button
                      className="showcase-remove-btn"
                      onClick={() =>
                        removeFromShowcase(project._id)
                      }
                      disabled={savingId === project._id}
                    >
                      {savingId === project._id
                        ? "Removing..."
                        : "Remove"}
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
              {selectedProject.description ||
                "No description added yet."}
            </p>

            <div className="showcase-modal-info">
              <div>
                <span>Language</span>
                <strong>
                  {selectedProject.language || "Other"}
                </strong>
              </div>

              <div>
                <span>Visibility</span>
                <strong>{selectedProject.visibility}</strong>
              </div>

              <div>
                <span>Stars</span>
                <strong>
                  {selectedProject.stars?.length || 0}
                </strong>
              </div>

              <div>
                <span>Forks</span>
                <strong>
                  {selectedProject.forks?.length || 0}
                </strong>
              </div>

              <div>
                <span>Owner ID</span>
                <strong>{selectedProject.owner}</strong>
              </div>

              <div>
                <span>Added to Showcase</span>
                <strong>
                  {selectedProject.showcasedAt
                    ? new Date(
                        selectedProject.showcasedAt
                      ).toLocaleDateString()
                    : "Not available"}
                </strong>
              </div>
            </div>

            {isMyProject(selectedProject) && (
              <button
                className="showcase-modal-remove"
                onClick={() =>
                  removeFromShowcase(selectedProject._id)
                }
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
  );
}

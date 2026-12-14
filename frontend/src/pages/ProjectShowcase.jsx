
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabase";
import "./ProjectShowcase.css";

function ProjectShowcase() {
  const navigate = useNavigate();

  const [currentUser, setCurrentUser] = useState(null);
  const [showcaseProjects, setShowcaseProjects] = useState([]);
  const [myRepositories, setMyRepositories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState("");
  const [activeTab, setActiveTab] = useState("Explore Projects");
  const [notice, setNotice] = useState("");

const API_URL = "https://reposphere-backend.onrender.com](https://reposphere-backend.onrender.com/api";

  useEffect(() => {
    loadShowcase();
  }, []);

  // Show Notification
  const showNotice = (message) => {
    setNotice(message);
    setTimeout(() => {
      setNotice("");
    }, 3000);
  };

  // Load Logged-in User and Showcase Projects
  const loadShowcase = async () => {
    try {
      setLoading(true);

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

      await Promise.all([
        fetchShowcaseProjects(),
        fetchMyRepositories(user),
      ]);
    } catch (error) {
      console.error("Showcase loading error:", error);
      showNotice("Unable to load Project Showcase.");
    } finally {
      setLoading(false);
    }
  };

  // Fetch Public Showcase Projects
  const fetchShowcaseProjects = async () => {
    const response = await fetch(`${API_URL}/showcase`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Failed to load showcase projects.");
    }

    setShowcaseProjects(data.repositories || []);
  };

  // Fetch Current User Repositories
  const fetchMyRepositories = async (user) => {
    const response = await fetch(
      `${API_URL}?owner=${encodeURIComponent(user.id)}`,
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Failed to load your repositories.");
    }

    setMyRepositories(data.repositories || []);
  };

  // Add Repository to Showcase
  const addToShowcase = async (repository) => {
    try {
      setActionLoading(repository._id);

      const response = await fetch(
        `${API_URL}/${repository._id}/showcase`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            userId: currentUser.id,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to add project.");
      }

      showNotice("Project added to Showcase successfully.");

      await Promise.all([
        fetchShowcaseProjects(),
        fetchMyRepositories(currentUser),
      ]);
    } catch (error) {
      console.error("Add showcase error:", error);
      showNotice(error.message);
    } finally {
      setActionLoading("");
    }
  };

  // Remove Repository from Showcase
  const removeFromShowcase = async (repository) => {
    try {
      setActionLoading(repository._id);

      const response = await fetch(
        `${API_URL}/${repository._id}/showcase`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            userId: currentUser.id,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to remove project.");
      }

      showNotice("Project removed from Showcase.");

      await Promise.all([
        fetchShowcaseProjects(),
        fetchMyRepositories(currentUser),
      ]);
    } catch (error) {
      console.error("Remove showcase error:", error);
      showNotice(error.message);
    } finally {
      setActionLoading("");
    }
  };

  // Get Current User Display Name
  const displayName =
    currentUser?.user_metadata?.full_name ||
    currentUser?.user_metadata?.name ||
    "Student";

  // Get Current User Profile Photo
  const avatarUrl = currentUser?.user_metadata?.avatar_url || "";

  // Format Project Date
  const formatDate = (date) => {
    if (!date) return "Recently added";

    return new Date(date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <div className="showcase-page">
      {/* Showcase Header */}
      <header className="showcase-header">
        <div className="showcase-brand">
          <button
            className="showcase-back-button"
            onClick={() => navigate("/dashboard")}
          >
            ← Dashboard
          </button>

          <h1>
            Student Project <span>Showcase</span>
          </h1>

          <p>
            Discover creative projects and share your development journey.
          </p>
        </div>

        <div className="showcase-user">
          <div className="showcase-avatar">
            {avatarUrl ? (
              <img src={avatarUrl} alt="Profile" />
            ) : (
              displayName.charAt(0).toUpperCase()
            )}
          </div>

          <div>
            <strong>{displayName}</strong>
            <span>Student Developer</span>
          </div>
        </div>
      </header>

      {/* Notification */}
      {notice && <div className="showcase-notice">{notice}</div>}

      {/* Showcase Statistics */}
      <section className="showcase-stats">
        <div className="showcase-stat-card">
          <span>PROJECTS SHOWCASED</span>
          <strong>{showcaseProjects.length}</strong>
        </div>

        <div className="showcase-stat-card">
          <span>MY REPOSITORIES</span>
          <strong>{myRepositories.length}</strong>
        </div>

        <div className="showcase-stat-card">
          <span>MY FEATURED PROJECTS</span>
          <strong>
            {myRepositories.filter((repo) => repo.isShowcased).length}
          </strong>
        </div>
      </section>

      {/* Showcase Tabs */}
      <section className="showcase-content">
        <div className="showcase-tabs">
          {["Explore Projects", "My Projects"].map((tab) => (
            <button
              key={tab}
              className={activeTab === tab ? "active" : ""}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Explore Projects */}
        {activeTab === "Explore Projects" && (
          <div className="showcase-section">
            <div className="showcase-section-heading">
              <div>
                <h2>Explore Student Projects</h2>
                <p>Projects shared by the RepoSphere community.</p>
              </div>

              <span>{showcaseProjects.length} Projects</span>
            </div>

            {loading ? (
              <div className="showcase-empty">
                Loading showcase projects...
              </div>
            ) : showcaseProjects.length === 0 ? (
              <div className="showcase-empty">
                <div className="showcase-empty-icon">▦</div>
                <h3>No Projects Showcased Yet</h3>
                <p>
                  Be the first student to feature a project in the Showcase.
                </p>

                <button onClick={() => setActiveTab("My Projects")}>
                  Add Your Project
                </button>
              </div>
            ) : (
              <div className="showcase-grid">
                {showcaseProjects.map((repository) => (
                  <article
                    className="showcase-project-card"
                    key={repository._id}
                  >
                    <div className="showcase-project-top">
                      <div className="showcase-project-icon">{"</>"}</div>
                      <span className="showcase-featured-tag">
                        ✦ Featured
                      </span>
                    </div>

                    <h3>{repository.name}</h3>

                    <p className="showcase-project-description">
                      {repository.description || "No description available."}
                    </p>

                    <div className="showcase-project-details">
                      <span>⌘ {repository.language || "Other"}</span>
                      <span>☆ {repository.stars?.length || 0} Stars</span>
                    </div>

                    <div className="showcase-project-footer">
                      <span>
                        Added {formatDate(repository.showcasedAt)}
                      </span>

                      <button
                        onClick={() =>
                          navigate(`/repository/${repository._id}`)
                        }
                      >
                        View Project →
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* My Projects */}
        {activeTab === "My Projects" && (
          <div className="showcase-section">
            <div className="showcase-section-heading">
              <div>
                <h2>My Repositories</h2>
                <p>
                  Select your Public repositories to feature them in Showcase.
                </p>
              </div>

              <span>{myRepositories.length} Repositories</span>
            </div>

            {loading ? (
              <div className="showcase-empty">
                Loading your repositories...
              </div>
            ) : myRepositories.length === 0 ? (
              <div className="showcase-empty">
                <div className="showcase-empty-icon">▰</div>
                <h3>No Repositories Found</h3>
                <p>Create your first repository to showcase your project.</p>

                <button onClick={() => navigate("/dashboard")}>
                  Go to Dashboard
                </button>
              </div>
            ) : (
              <div className="showcase-my-list">
                {myRepositories.map((repository) => (
                  <div
                    className="showcase-my-project"
                    key={repository._id}
                  >
                    <div className="showcase-my-project-info">
                      <div className="showcase-project-icon">{"</>"}</div>

                      <div>
                        <h3>{repository.name}</h3>
                        <p>
                          {repository.description || "No description added."}
                        </p>

                        <div className="showcase-project-details">
                          <span>{repository.language || "Other"}</span>
                          <span>{repository.visibility}</span>
                        </div>
                      </div>
                    </div>

                    <div className="showcase-my-project-action">
                      {repository.visibility !== "Public" ? (
                        <span className="showcase-private-label">
                          Private Repository
                        </span>
                      ) : repository.isShowcased ? (
                        <button
                          className="showcase-remove-button"
                          disabled={actionLoading === repository._id}
                          onClick={() => removeFromShowcase(repository)}
                        >
                          {actionLoading === repository._id
                            ? "Please wait..."
                            : "Remove from Showcase"}
                        </button>
                      ) : (
                        <button
                          className="showcase-add-button"
                          disabled={actionLoading === repository._id}
                          onClick={() => addToShowcase(repository)}
                        >
                          {actionLoading === repository._id
                            ? "Please wait..."
                            : "+ Add to Showcase"}
                        </button>
                      )}

                      <button
                        className="showcase-view-button"
                        onClick={() =>
                          navigate(`/repository/${repository._id}`)
                        }
                      >
                        View →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Showcase Footer */}
      <footer className="showcase-footer">
        <span>© 2026 RepoSphere</span>
        <span>Built for Student Developers ♥</span>
      </footer>
    </div>
  );
}

export default ProjectShowcase;

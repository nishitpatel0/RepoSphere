import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabase";
import logo from "../assets/Logo.png";
import "./UserProfile.css";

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

const createCompressedAvatarDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const size = 200;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;

        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = () => reject(new Error("Invalid image file."));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });

function UserProfile() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [user, setUser] = useState(null);
  const [savedAvatar, setSavedAvatar] = useState("");
  const [repositories, setRepositories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState("");

  useEffect(() => {
    const loadProfile = async () => {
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

        setUser(user);

        setFullName(
          user.user_metadata?.full_name || user.user_metadata?.name || ""
        );
        setUsername(
          user.user_metadata?.username || user.email?.split("@")[0] || ""
        );
        setBio(user.user_metadata?.bio || "");
        setGithubUrl(user.user_metadata?.github_url || "");
        setPortfolioUrl(user.user_metadata?.portfolio_url || "");

        const [repoRes, avatarRes] = await Promise.all([
          fetch(
            `${API_URL}/repositories?owner=${encodeURIComponent(user.id)}`
          ),
          fetch(`${API_URL}/user-avatar/${encodeURIComponent(user.id)}`).catch(
            () => null
          ),
        ]);

        const data = await repoRes.json();
        if (!repoRes.ok) {
          throw new Error(data.message || "Failed to load repositories");
        }
        setRepositories(data.repositories || []);

        if (avatarRes && avatarRes.ok) {
          const avatarData = await avatarRes.json();
          if (avatarData.avatarUrl) {
            setSavedAvatar(avatarData.avatarUrl);
          }
        }
      } catch (err) {
        console.error(err);
        setError(err.message || "Unable to load profile.");
      } finally {
        setLoading(false);
      }
    };

    loadProfile();
  }, [navigate]);

  const displayName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split("@")[0] ||
    "User";

  const avatarUrl = savedAvatar || user?.user_metadata?.avatar_url || "";
  const userInitial = displayName.charAt(0).toUpperCase();

  const createdDate = user?.created_at
    ? new Date(user.created_at).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : "Not available";

  const totalStars = repositories.reduce(
    (sum, repo) => sum + (Array.isArray(repo.stars) ? repo.stars.length : 0),
    0
  );

  const handlePhotoUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setError("");
    setSuccess("");

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      setError("Only JPG, PNG and WEBP images are allowed.");
      event.target.value = "";
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError("Photo size must be less than 2 MB.");
      event.target.value = "";
      return;
    }

    try {
      setUploading(true);
      const compressedDataUrl = await createCompressedAvatarDataUrl(file);

      const response = await fetch(`${API_URL}/user-avatar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          avatarUrl: compressedDataUrl,
        }),
      });

      const resData = await response.json();
      if (!response.ok) {
        throw new Error(resData.message || "Failed to save photo in database.");
      }

      setSavedAvatar(resData.avatarUrl);
      setSuccess("Profile photo saved permanently!");
    } catch (err) {
      console.error(err);
      setError(err.message || "Photo upload failed.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const handleProfileUpdate = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!fullName.trim() || !username.trim()) {
      setError("Full Name and Username are required.");
      return;
    }

    try {
      setSaving(true);
      const { data, error } = await supabase.auth.updateUser({
        data: {
          full_name: fullName.trim(),
          username: username.trim(),
          bio: bio.trim(),
          github_url: githubUrl.trim(),
          portfolio_url: portfolioUrl.trim(),
        },
      });

      if (error) throw error;

      setUser(data.user);
      setSuccess("Profile updated successfully!");
    } catch (err) {
      console.error(err);
      setError(err.message || "Profile update failed.");
    } finally {
      setSaving(false);
    }
  };

  const logout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      setError("Logout failed.");
      return;
    }
    navigate("/login");
  };

  if (loading) {
    return (
      <div className="up-loading">
        <div className="up-spinner"></div>
        <p>Loading Developer Profile...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="up-loading">
        <p>{error || "Unable to load profile."}</p>
        <button
          className="up-primary-btn"
          onClick={() => navigate("/dashboard")}
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="up-shell">
      <aside className="up-sidebar">
        <div className="up-sidebar-top">
          <button className="up-brand" onClick={() => navigate("/dashboard")}>
            <img src={logo} alt="RepoSphere" className="up-brand-logo" />
            <span className="up-brand-text">
              Repo<span>Sphere</span>
            </span>
          </button>

          <div className="up-nav-heading">WORKSPACE</div>

          <nav className="up-navigation">
            {navigation.map((item) => (
              <button
                key={item.name}
                className={`up-nav-item ${
                  item.name === "Profile" ? "active" : ""
                }`}
                onClick={() => navigate(item.path)}
              >
                <span className="up-nav-icon">{item.icon}</span>
                <span>{item.name}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="up-sidebar-bottom">
          <button className="up-logout" onClick={logout}>
            <span>⇥</span> Logout
          </button>
        </div>
      </aside>

      <div className="profile-page">
        <header className="up-topbar">
          <div className="up-breadcrumb">
            <span onClick={() => navigate("/dashboard")}>Workspace</span>
            <span>/</span>
            <strong>Profile</strong>
          </div>

          <div className="up-top-actions">
            <span className="up-secure-badge">
              <span className="up-pulse-dot"></span>
              Secure Workspace
            </span>

            <button
              className="profile-back-button"
              onClick={() => navigate("/dashboard")}
            >
              ← Dashboard
            </button>
          </div>
        </header>

        <main className="profile-container">
          {error && <div className="profile-message error">{error}</div>}
          {success && <div className="profile-message success">{success}</div>}

          <section className="profile-card">
            <div className="profile-hero-row">
              <div className="profile-avatar-section">
                <div className="profile-avatar">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="Profile" />
                  ) : (
                    userInitial
                  )}
                </div>

                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  ref={fileInputRef}
                  onChange={handlePhotoUpload}
                  hidden
                />

                <button
                  type="button"
                  className="profile-photo-button"
                  onClick={() => fileInputRef.current.click()}
                  disabled={uploading}
                >
                  {uploading ? "Uploading..." : "Change Photo"}
                </button>
                <span className="profile-photo-info">
                  JPG, PNG, WEBP · Max 2 MB
                </span>
              </div>

              <div className="profile-hero-info">
                <div className="profile-name-row">
                  <h1>{displayName}</h1>
                  <span className="profile-status">
                    <span className="up-pulse-dot"></span> Active Developer
                  </span>
                </div>

                <p className="profile-username-tag">@{username}</p>
                <p className="profile-email">{user.email}</p>

                {bio && <p className="profile-bio-text">{bio}</p>}

                {(githubUrl || portfolioUrl) && (
                  <div className="profile-social-links">
                    {githubUrl && (
                      <a href={githubUrl} target="_blank" rel="noreferrer">
                        GitHub ↗
                      </a>
                    )}
                    {portfolioUrl && (
                      <a href={portfolioUrl} target="_blank" rel="noreferrer">
                        Portfolio ↗
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="profile-details">
              <div className="profile-detail-item">
                <span>Full Name</span>
                <strong>{displayName}</strong>
              </div>

              <div className="profile-detail-item">
                <span>Username</span>
                <strong>@{username}</strong>
              </div>

              <div className="profile-detail-item">
                <span>Email Address</span>
                <strong>{user.email}</strong>
              </div>

              <div className="profile-detail-item">
                <span>Member Since</span>
                <strong>{createdDate}</strong>
              </div>
            </div>
          </section>

          <section className="profile-stats">
            <div className="profile-stat-card">
              <span>Total Repositories</span>
              <h2>{repositories.length}</h2>
            </div>

            <div className="profile-stat-card">
              <span>Public Projects</span>
              <h2>
                {
                  repositories.filter((repo) => repo.visibility === "Public")
                    .length
                }
              </h2>
            </div>

            <div className="profile-stat-card">
              <span>Private Projects</span>
              <h2>
                {
                  repositories.filter((repo) => repo.visibility === "Private")
                    .length
                }
              </h2>
            </div>

            <div className="profile-stat-card">
              <span>Total Stars</span>
              <h2>{totalStars}</h2>
            </div>
          </section>

          <div className="profile-bottom-grid">
            <form className="profile-edit-form" onSubmit={handleProfileUpdate}>
              <h2>Edit Developer Profile</h2>

              <label>Full Name *</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                required
              />

              <label>Username *</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                required
              />

              <label>Developer Bio</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Full-stack developer building with React & Node.js..."
              />

              <label>GitHub Profile URL</label>
              <input
                type="url"
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/username"
              />

              <label>Portfolio / Website URL</label>
              <input
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://yourportfolio.dev"
              />

              <button type="submit" disabled={saving}>
                {saving ? "Saving Changes..." : "Save Profile Changes"}
              </button>
            </form>

            <section className="profile-repositories">
              <div className="profile-section-heading">
                <h2>My Repositories</h2>
                <span>{repositories.length} Projects</span>
              </div>

              {repositories.length === 0 ? (
                <div className="profile-empty">
                  <h3>No repositories yet</h3>
                  <p>Create your first repository to get started.</p>
                  <button onClick={() => navigate("/dashboard")}>
                    Go to Dashboard
                  </button>
                </div>
              ) : (
                <div className="profile-repo-list">
                  {repositories.map((repository) => (
                    <div
                      className="profile-repository-item"
                      key={repository._id}
                      onClick={() =>
                        navigate(`/repository/${repository._id}`)
                      }
                    >
                      <div className="profile-repo-info">
                        <h3>{repository.name}</h3>
                        <p>
                          {repository.description || "No description added"}
                        </p>
                      </div>

                      <div className="profile-repo-actions">
                        <span className="profile-lang-pill">
                          {repository.language || "Other"}
                        </span>
                        <button
                          type="button"
                          className="profile-ide-mini-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/repository/${repository._id}/ide`);
                          }}
                        >
                          IDE ↗
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}

export default UserProfile;
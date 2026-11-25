
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabase";
import "./UserProfile.css";

function UserProfile() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [user, setUser] = useState(null);
  const [repositories, setRepositories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");

  // Load Logged-in User Profile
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
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          ""
        );

        setUsername(user.user_metadata?.username || "");

        // Fetch User Repositories
        const response = await fetch(
          `http://localhost:5000/api/repositories?owner=${encodeURIComponent(
            user.id
          )}`
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Failed to load repositories"
          );
        }

        setRepositories(data.repositories || []);
      } catch (error) {
        console.error(error);
        setError(error.message || "Unable to load profile.");
      } finally {
        setLoading(false);
      }
    };

    loadProfile();
  }, [navigate]);

  // Get User Display Name
  const displayName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split("@")[0] ||
    "User";

  // Get User Profile Photo
  const avatarUrl = user?.user_metadata?.avatar_url;

  // Format Account Creation Date
  const createdDate = user?.created_at
    ? new Date(user.created_at).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : "Not available";

  // Upload Profile Photo
  const handlePhotoUpload = async (event) => {
    const file = event.target.files[0];

    if (!file) return;

    setError("");
    setSuccess("");

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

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

      // Create Unique File Path
      const filePath = `${user.id}/${Date.now()}-${file.name}`;

      // Upload Photo to Supabase Storage
      const { data: uploadData, error: uploadError } =
        await supabase.storage
          .from("profile-photos")
          .upload(filePath, file);

      console.log("Upload Data:", uploadData);
      console.log("Upload Error:", uploadError);

      if (uploadError) throw uploadError;

      // Get Public Photo URL
      const { data } = supabase.storage
        .from("profile-photos")
        .getPublicUrl(filePath);

      const photoUrl = data.publicUrl;

      // Save Photo URL in User Metadata
      const { data: updatedData, error: updateError } =
        await supabase.auth.updateUser({
          data: {
            avatar_url: photoUrl,
          },
        });

      if (updateError) throw updateError;

      setUser(updatedData.user);
      setSuccess("Profile photo updated successfully!");
    } catch (error) {
      console.error(error);
      setError(error.message || "Photo upload failed.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  // Update Profile Name and Username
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

      // Update Supabase User Metadata
      const { data, error } = await supabase.auth.updateUser({
        data: {
          full_name: fullName.trim(),
          username: username.trim(),
        },
      });

      if (error) throw error;

      setUser(data.user);
      setSuccess("Profile updated successfully!");
    } catch (error) {
      console.error(error);
      setError(error.message || "Profile update failed.");
    } finally {
      setSaving(false);
    }
  };

  // Logout User
  const logout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setError("Logout failed.");
      return;
    }

    navigate("/login");
  };

  // Loading Screen
  if (loading) {
    return (
      <div className="profile-page">
        <p>Loading profile...</p>
      </div>
    );
  }

  // Error Screen
  if (!user) {
    return (
      <div className="profile-page">
        <p>{error || "Unable to load profile."}</p>

        <button onClick={() => navigate("/dashboard")}>
          Back to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="profile-page">

      {/* Profile Header */}
      <header className="profile-header">
        <button
          className="profile-back-button"
          onClick={() => navigate("/dashboard")}
        >
          ← Back to Dashboard
        </button>

        <button
          className="profile-logout-button"
          onClick={logout}
        >
          Logout
        </button>
      </header>

      <main className="profile-container">

        {/* User Profile Card */}
        <section className="profile-card">

          {/* Profile Photo Section */}
          <div className="profile-avatar-section">

            <div className="profile-avatar">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt="Profile"
                />
              ) : (
                displayName.charAt(0).toUpperCase()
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
              className="profile-photo-button"
              onClick={() => fileInputRef.current.click()}
              disabled={uploading}
            >
              {uploading ? "Uploading..." : "Change Photo"}
            </button>

            <p className="profile-photo-info">
              JPG, PNG or WEBP. Maximum 2 MB.
            </p>
          </div>

          {/* User Information */}
          <h1>{displayName}</h1>

          <p className="profile-email">
            {user.email}
          </p>

          <span className="profile-status">
            Active Account
          </span>

          {/* Edit Profile Form */}
          <form
            className="profile-edit-form"
            onSubmit={handleProfileUpdate}
          >
            <h2>Edit Profile</h2>

            <label>Full Name</label>

            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Enter your full name"
              required
            />

            <label>Username</label>

            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username"
              required
            />

            <button
              type="submit"
              disabled={saving}
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </form>

          {/* Success and Error Messages */}
          {error && (
            <p className="profile-message error">
              {error}
            </p>
          )}

          {success && (
            <p className="profile-message success">
              {success}
            </p>
          )}

          {/* Account Details */}
          <div className="profile-details">

            <div className="profile-detail-item">
              <span>Full Name</span>
              <strong>{displayName}</strong>
            </div>

            <div className="profile-detail-item">
              <span>Username</span>
              <strong>
                {user.user_metadata?.username ||
                  user.email?.split("@")[0] ||
                  "Not available"}
              </strong>
            </div>

            <div className="profile-detail-item">
              <span>Email Address</span>
              <strong>{user.email}</strong>
            </div>

            <div className="profile-detail-item">
              <span>User ID</span>
              <strong className="profile-user-id">
                {user.id}
              </strong>
            </div>

            <div className="profile-detail-item">
              <span>Account Created</span>
              <strong>{createdDate}</strong>
            </div>

          </div>
        </section>

        {/* Repository Statistics */}
        <section className="profile-stats">

          <div className="profile-stat-card">
            <span>Total Repositories</span>
            <h2>{repositories.length}</h2>
          </div>

          <div className="profile-stat-card">
            <span>Public Repositories</span>
            <h2>
              {repositories.filter(
                (repository) =>
                  repository.visibility === "Public"
              ).length}
            </h2>
          </div>

          <div className="profile-stat-card">
            <span>Private Repositories</span>
            <h2>
              {repositories.filter(
                (repository) =>
                  repository.visibility === "Private"
              ).length}
            </h2>
          </div>

        </section>

        {/* My Repositories */}
        <section className="profile-repositories">

          <div className="profile-section-heading">
            <h2>My Repositories</h2>
            <span>{repositories.length} Projects</span>
          </div>

          {repositories.length === 0 ? (
            <div className="profile-empty">
              <h3>No repositories yet</h3>

              <p>
                Create your first repository to get started.
              </p>

              <button onClick={() => navigate("/dashboard")}>
                Go to Dashboard
              </button>
            </div>
          ) : (
            repositories.map((repository) => (
              <div
                className="profile-repository-item"
                key={repository._id}
                onClick={() =>
                  navigate(`/repository/${repository._id}`)
                }
              >
                <div>
                  <h3>{repository.name}</h3>

                  <p>
                    {repository.description ||
                      "No description added"}
                  </p>
                </div>

                <span>
                  {repository.language || "Other"}
                </span>
              </div>
            ))
          )}

        </section>
      </main>
    </div>
  );
}

export default UserProfile;


import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Signup from "./pages/Signup";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Landing from "./pages/Landing";
import RepositoryOverview from "./pages/RepositoryOverview";
import FileView from "./pages/FileView";
import CodeEditor from "./pages/CodeEditor";
import UserProfile from "./pages/UserProfile";
import ProjectShowcase from "./pages/ProjectShowcase";
import ResetPassword from "./pages/ResetPassword";
import Showcase from "./pages/Showcase";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Landing Page */}
        <Route path="/" element={<Landing />} />

        {/* Authentication Pages */}
        <Route path="/signup" element={<Signup />} />
        <Route path="/login" element={<Login />} />

        {/* Dashboard Page */}
        <Route path="/dashboard" element={<Dashboard />} />

        {/* User Profile Page */}
        <Route path="/profile" element={<UserProfile />} />

        {/* Student Project Showcase Page */}
        <Route path="/showcase" element={<ProjectShowcase />} />

        {/* Repository Pages */}
        <Route path="/repository/:id" element={<RepositoryOverview />} />
        <Route path="/repository/:id/file/:fileId" element={<FileView />} />
        <Route path="/repository/:id/ide" element={<CodeEditor />} />
        <Route path="/showcase" element={<Showcase />} />

        <Route path="/reset-password" element={<ResetPassword />} />

        {/* Redirect Unknown Routes */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;

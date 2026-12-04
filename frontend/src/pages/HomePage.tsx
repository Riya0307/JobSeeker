import { Link } from "react-router-dom";
import WorkspaceIcon, { type WorkspaceIconName } from "../components/WorkspaceIcon";
import { useAuth } from "../features/auth/AuthContext";

const features: { icon: WorkspaceIconName; title: string; description: string }[] = [
  { icon: "search", title: "Find relevant jobs", description: "Search by location, skills, and work mode, or explore roles matched to your profile." },
  { icon: "briefcase", title: "Track your applications", description: "Manage resumes, keep a shortlist, and see where each application stands." },
  { icon: "calendar", title: "Prepare for interviews", description: "Keep interview rounds and schedules in one place and request a practice guide when you need one." },
];

export default function HomePage() {
  const { isAuthenticated } = useAuth();

  return (
    <>
      <section className="ws-card ws-welcome px-5 py-10 sm:px-10 sm:py-14 lg:px-14 lg:py-20">
        <h1 className="max-w-[18ch] text-4xl leading-tight font-bold tracking-tight sm:text-5xl lg:text-6xl">
          A workspace for your next role
        </h1>
        <p className="ws-muted mt-4 max-w-[54ch] text-base leading-relaxed sm:text-lg">
          Find jobs that fit, manage your applications, and prepare for interviews in one place.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to={isAuthenticated ? "/dashboard" : "/register"} className="ws-button ws-button-primary">
            {isAuthenticated ? "Open your dashboard" : "Create an account"} <WorkspaceIcon name="arrow" size={17} />
          </Link>
          <Link to={isAuthenticated ? "/jobs" : "/login"} className="ws-button">
            {isAuthenticated ? "Find jobs" : "Sign in"}
          </Link>
        </div>
      </section>
      <section aria-label="What you can do with JobSeeker" className="mt-5 grid gap-3 md:grid-cols-3">
        {features.map(({ icon, title, description }) => (
          <article key={title} className="ws-card p-4 sm:p-5">
            <span className="ws-avatar grid size-9 place-items-center rounded-lg"><WorkspaceIcon name={icon} size={18} /></span>
            <h2 className="ws-heading mt-3">{title}</h2>
            <p className="ws-muted mt-1 text-sm leading-relaxed">{description}</p>
          </article>
        ))}
      </section>
    </>
  );
}

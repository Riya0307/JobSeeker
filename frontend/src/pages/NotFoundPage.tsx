import { Link } from "react-router-dom";

function NotFoundPage() {
  return (
    <section className="space-y-4 text-center">
      <h1 className="ws-title">Page not found</h1>
      <Link to="/" className="ws-link">
        Return home
      </Link>
    </section>
  );
}

export default NotFoundPage;
